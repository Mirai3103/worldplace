package websocket

import (
	"context"
	"encoding/json"
	"log"
	"sync"
	"time"
	"wplacebe/internal/store"

	"github.com/coder/websocket"
	"github.com/google/uuid"
)

// Hub quản lý tất cả WebSocket connections
type Hub struct {
	// Registered clients
	clients map[*Client]bool

	// Inbound messages from clients
	broadcast chan Message

	// Register requests from clients
	register chan *Client

	// Unregister requests from clients
	unregister chan *Client

	// Store để tương tác với database
	store *store.Store

	// Mutex để bảo vệ concurrent access
	mutex sync.RWMutex

	// Pixel update channel
	pixelUpdates chan PixelUpdateData

	// Context để quản lý shutdown
	ctx    context.Context
	cancel context.CancelFunc

	// Metrics
	totalConnections     int64
	activeConnections    int64
	totalPixelsPlaced    int64
	totalMessagesHandled int64
}

// NewHub tạo một Hub mới
func NewHub(store *store.Store) *Hub {
	ctx, cancel := context.WithCancel(context.Background())

	return &Hub{
		clients:      make(map[*Client]bool),
		broadcast:    make(chan Message, 1000),
		register:     make(chan *Client, 100),
		unregister:   make(chan *Client, 100),
		store:        store,
		pixelUpdates: make(chan PixelUpdateData, 1000),
		ctx:          ctx,
		cancel:       cancel,
	}
}

// Run khởi chạy Hub
func (h *Hub) Run() {
	// Start pixel broadcaster
	go h.runPixelBroadcaster()

	// Start cleanup routine
	go h.runCleanup()

	log.Println("WebSocket Hub started")

	for {
		select {
		case <-h.ctx.Done():
			log.Println("Hub shutting down...")
			return

		case client := <-h.register:
			h.registerClient(client)

		case client := <-h.unregister:
			h.unregisterClient(client)

		case message := <-h.broadcast:
			h.broadcastMessage(message)
		}
	}
}

// registerClient đăng ký client mới
func (h *Hub) registerClient(client *Client) {
	h.mutex.Lock()
	defer h.mutex.Unlock()

	h.clients[client] = true
	h.activeConnections++
	h.totalConnections++

	log.Printf("Client %s connected. Active connections: %d", client.ID, h.activeConnections)

	// Gửi thông tin kết nối
	connectionInfo := ConnectionInfoData{
		ClientID:    client.ID,
		ConnectedAt: time.Now().Unix(),
		ServerInfo:  "WorldPlace WebSocket Server v1.0",
	}

	data, _ := json.Marshal(connectionInfo)
	message := Message{
		Type:      MessageTypeConnectionInfo,
		Data:      data,
		Timestamp: time.Now().Unix(),
	}

	select {
	case client.Send <- message:
	default:
		// Client channel đầy, đóng kết nối
		h.forceUnregisterClient(client)
	}
}

// unregisterClient hủy đăng ký client
func (h *Hub) unregisterClient(client *Client) {
	h.mutex.Lock()
	defer h.mutex.Unlock()

	if _, ok := h.clients[client]; ok {
		delete(h.clients, client)
		close(client.Send)
		h.activeConnections--

		if client.Cancel != nil {
			client.Cancel()
		}

		log.Printf("Client %s disconnected. Active connections: %d", client.ID, h.activeConnections)
	}
}

// forceUnregisterClient buộc hủy đăng ký client (không cần lock)
func (h *Hub) forceUnregisterClient(client *Client) {
	if _, ok := h.clients[client]; ok {
		delete(h.clients, client)
		close(client.Send)
		h.activeConnections--

		if client.Cancel != nil {
			client.Cancel()
		}

		log.Printf("Client %s force disconnected. Active connections: %d", client.ID, h.activeConnections)
	}
}

// broadcastMessage gửi message đến tất cả clients
func (h *Hub) broadcastMessage(message Message) {
	h.mutex.RLock()
	defer h.mutex.RUnlock()

	h.totalMessagesHandled++

	for client := range h.clients {
		select {
		case client.Send <- message:
		default:
			// Client không thể nhận message, đóng kết nối
			go func(c *Client) {
				h.unregister <- c
			}(client)
		}
	}
}

// BroadcastPixelUpdate gửi pixel update đến clients quan tâm
func (h *Hub) BroadcastPixelUpdate(x, y, color int32) {
	update := PixelUpdateData{
		X:     x,
		Y:     y,
		Color: color,
		Time:  time.Now().Unix(),
	}

	select {
	case h.pixelUpdates <- update:
		h.totalPixelsPlaced++
	default:
		log.Println("Pixel update channel full, dropping update")
	}
}

// runPixelBroadcaster xử lý broadcast pixel updates
func (h *Hub) runPixelBroadcaster() {
	for {
		select {
		case <-h.ctx.Done():
			return

		case update := <-h.pixelUpdates:
			h.broadcastPixelUpdate(update)
		}
	}
}

// broadcastPixelUpdate gửi pixel update đến clients quan tâm
func (h *Hub) broadcastPixelUpdate(update PixelUpdateData) {
	h.mutex.RLock()
	defer h.mutex.RUnlock()

	data, err := json.Marshal(update)
	if err != nil {
		log.Printf("Error marshaling pixel update: %v", err)
		return
	}

	message := Message{
		Type:      MessageTypePixelUpdate,
		Data:      data,
		Timestamp: update.Time,
	}

	// Chỉ gửi đến clients đang subscribe vùng chứa pixel này
	for client := range h.clients {
		if h.isClientInterestedInPixel(client, update.X, update.Y) {
			select {
			case client.Send <- message:
			default:
				// Client không thể nhận message, đánh dấu để disconnect
				go func(c *Client) {
					h.unregister <- c
				}(client)
			}
		}
	}
}

// isClientInterestedInPixel kiểm tra client có quan tâm pixel này không
func (h *Hub) isClientInterestedInPixel(client *Client, x, y int32) bool {
	// Nếu client không subscribe area nào, mặc định quan tâm tất cả
	if len(client.SubscribedAreas) == 0 {
		return true
	}

	// Kiểm tra pixel có trong area nào client subscribe không
	for _, area := range client.SubscribedAreas {
		if x >= area.XMin && x <= area.XMax && y >= area.YMin && y <= area.YMax {
			return true
		}
	}

	return false
}

// runCleanup định kỳ dọn dẹp các kết nối không hoạt động
func (h *Hub) runCleanup() {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-h.ctx.Done():
			return

		case <-ticker.C:
			h.cleanupInactiveClients()
		}
	}
}

// cleanupInactiveClients dọn dẹp clients không hoạt động
func (h *Hub) cleanupInactiveClients() {
	h.mutex.Lock()
	defer h.mutex.Unlock()

	now := time.Now()
	inactiveThreshold := 5 * time.Minute

	var inactiveClients []*Client
	for client := range h.clients {
		if now.Sub(client.LastActivity) > inactiveThreshold {
			inactiveClients = append(inactiveClients, client)
		}
	}

	// Disconnect inactive clients
	for _, client := range inactiveClients {
		log.Printf("Disconnecting inactive client %s", client.ID)
		h.forceUnregisterClient(client)
	}

	if len(inactiveClients) > 0 {
		log.Printf("Cleaned up %d inactive clients", len(inactiveClients))
	}
}

// GetStats trả về thống kê Hub
func (h *Hub) GetStats() map[string]interface{} {
	h.mutex.RLock()
	defer h.mutex.RUnlock()

	return map[string]interface{}{
		"active_connections":     h.activeConnections,
		"total_connections":      h.totalConnections,
		"total_pixels_placed":    h.totalPixelsPlaced,
		"total_messages_handled": h.totalMessagesHandled,
		"broadcast_queue_size":   len(h.broadcast),
		"pixel_queue_size":       len(h.pixelUpdates),
	}
}

// Shutdown gracefully shuts down the hub
func (h *Hub) Shutdown() {
	log.Println("Shutting down WebSocket Hub...")

	h.cancel()

	// Close all client connections
	h.mutex.Lock()
	for client := range h.clients {
		if client.Cancel != nil {
			client.Cancel()
		}
		close(client.Send)
	}
	h.mutex.Unlock()

	// Close channels
	close(h.broadcast)
	close(h.register)
	close(h.unregister)
	close(h.pixelUpdates)
}

// NewClient tạo một client mới
func (h *Hub) NewClient(conn *websocket.Conn) *Client {
	ctx, cancel := context.WithCancel(h.ctx)

	client := &Client{
		ID:              uuid.New().String(),
		Conn:            conn,
		Send:            make(chan Message, 256),
		Hub:             h,
		SubscribedAreas: make([]SubscribeAreaData, 0),
		LastActivity:    time.Now(),
		Context:         ctx,
		Cancel:          cancel,
	}

	return client
}
