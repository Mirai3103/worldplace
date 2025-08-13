package websocket

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/coder/websocket"
	"github.com/google/uuid"
)

// DemoClient là client demo để test WebSocket
type DemoClient struct {
	ID        string
	ServerURL string
	Conn      *websocket.Conn
	Done      chan struct{}
}

// NewDemoClient tạo demo client mới
func NewDemoClient(serverURL string) *DemoClient {
	return &DemoClient{
		ID:        uuid.New().String(),
		ServerURL: serverURL,
		Done:      make(chan struct{}),
	}
}

// Connect kết nối đến WebSocket server
func (dc *DemoClient) Connect(ctx context.Context) error {
	log.Printf("Demo client %s connecting to %s", dc.ID, dc.ServerURL)

	conn, _, err := websocket.Dial(ctx, dc.ServerURL, &websocket.DialOptions{
		HTTPHeader: http.Header{
			"User-Agent": []string{"WorldPlace Demo Client"},
		},
	})
	if err != nil {
		return fmt.Errorf("failed to connect: %w", err)
	}

	dc.Conn = conn
	log.Printf("Demo client %s connected successfully", dc.ID)
	return nil
}

// Run chạy demo client
func (dc *DemoClient) Run(ctx context.Context) error {
	if err := dc.Connect(ctx); err != nil {
		return err
	}
	defer dc.Conn.Close(websocket.StatusNormalClosure, "")

	// Start message reader
	go dc.readMessages(ctx)

	// Demo scenarios
	go dc.runDemoScenarios(ctx)

	// Wait for done or context cancellation
	select {
	case <-dc.Done:
		log.Printf("Demo client %s finished", dc.ID)
	case <-ctx.Done():
		log.Printf("Demo client %s cancelled", dc.ID)
	}

	return nil
}

// readMessages đọc messages từ server
func (dc *DemoClient) readMessages(ctx context.Context) {
	for {
		select {
		case <-ctx.Done():
			return
		default:
			_, data, err := dc.Conn.Read(ctx)
			if err != nil {
				log.Printf("Demo client %s read error: %v", dc.ID, err)
				return
			}

			var msg Message
			if err := json.Unmarshal(data, &msg); err != nil {
				log.Printf("Demo client %s unmarshal error: %v", dc.ID, err)
				continue
			}

			dc.handleMessage(msg)
		}
	}
}

// handleMessage xử lý message từ server
func (dc *DemoClient) handleMessage(msg Message) {
	switch msg.Type {
	case MessageTypeConnectionInfo:
		var info ConnectionInfoData
		json.Unmarshal(msg.Data, &info)
		log.Printf("Demo client %s received connection info: %+v", dc.ID, info)

	case MessageTypePixelUpdate:
		var update PixelUpdateData
		json.Unmarshal(msg.Data, &update)
		log.Printf("Demo client %s received pixel update: (%d,%d) = %d",
			dc.ID, update.X, update.Y, update.Color)

	case MessageTypeCanvasData:
		var canvas CanvasData
		json.Unmarshal(msg.Data, &canvas)
		log.Printf("Demo client %s received canvas data: %d pixels in area (%d,%d) to (%d,%d)",
			dc.ID, len(canvas.Pixels), canvas.XMin, canvas.YMin, canvas.XMax, canvas.YMax)

	case MessageTypeError:
		var errorData ErrorData
		json.Unmarshal(msg.Data, &errorData)
		log.Printf("Demo client %s received error: %s - %s", dc.ID, errorData.Code, errorData.Message)

	case MessageTypePing:
		dc.sendPong()

	default:
		log.Printf("Demo client %s received unknown message type: %s", dc.ID, msg.Type)
	}
}

// sendMessage gửi message đến server
func (dc *DemoClient) sendMessage(msgType MessageType, data interface{}) error {
	jsonData, err := json.Marshal(data)
	if err != nil {
		return err
	}

	msg := Message{
		Type:      msgType,
		Data:      jsonData,
		Timestamp: time.Now().Unix(),
		ID:        uuid.New().String(),
	}

	msgBytes, err := json.Marshal(msg)
	if err != nil {
		return err
	}

	return dc.Conn.Write(context.Background(), websocket.MessageText, msgBytes)
}

// sendPong gửi pong response
func (dc *DemoClient) sendPong() {
	pongMsg := Message{
		Type:      MessageTypePong,
		Timestamp: time.Now().Unix(),
	}

	data, _ := json.Marshal(pongMsg)
	dc.Conn.Write(context.Background(), websocket.MessageText, data)
}

// runDemoScenarios chạy các demo scenarios
func (dc *DemoClient) runDemoScenarios(ctx context.Context) {
	// Wait a bit for connection to stabilize
	time.Sleep(2 * time.Second)

	// Scenario 1: Subscribe to an area
	log.Printf("Demo client %s: Subscribing to area", dc.ID)
	subscribeArea := SubscribeAreaData{
		XMin: 0,
		XMax: 100,
		YMin: 0,
		YMax: 100,
	}
	if err := dc.sendMessage(MessageTypeSubscribeArea, subscribeArea); err != nil {
		log.Printf("Demo client %s subscribe error: %v", dc.ID, err)
	}

	time.Sleep(1 * time.Second)

	// Scenario 2: Get canvas data
	log.Printf("Demo client %s: Requesting canvas data", dc.ID)
	if err := dc.sendMessage(MessageTypeGetCanvas, subscribeArea); err != nil {
		log.Printf("Demo client %s get canvas error: %v", dc.ID, err)
	}

	time.Sleep(2 * time.Second)

	// Scenario 3: Place some pixels
	log.Printf("Demo client %s: Placing pixels", dc.ID)
	for i := 0; i < 5; i++ {
		pixelData := PlacePixelData{
			X:     int32(10 + i),
			Y:     int32(10 + i),
			Color: int32(0xFF0000 + i*0x001100), // Different colors
		}

		if err := dc.sendMessage(MessageTypePlacePixel, pixelData); err != nil {
			log.Printf("Demo client %s place pixel error: %v", dc.ID, err)
		}

		time.Sleep(500 * time.Millisecond)
	}

	// Keep running for a while to receive updates
	time.Sleep(10 * time.Second)

	// Scenario 4: Unsubscribe
	log.Printf("Demo client %s: Unsubscribing from area", dc.ID)
	if err := dc.sendMessage(MessageTypeUnsubscribeArea, subscribeArea); err != nil {
		log.Printf("Demo client %s unsubscribe error: %v", dc.ID, err)
	}

	time.Sleep(2 * time.Second)

	// Signal completion
	close(dc.Done)
}

// RunMultipleDemoClients chạy nhiều demo clients đồng thời
func RunMultipleDemoClients(serverURL string, numClients int, duration time.Duration) {
	ctx, cancel := context.WithTimeout(context.Background(), duration)
	defer cancel()

	log.Printf("Starting %d demo clients for %v", numClients, duration)

	for i := 0; i < numClients; i++ {
		go func(clientNum int) {
			client := NewDemoClient(serverURL)
			client.ID = fmt.Sprintf("demo-client-%d", clientNum)

			if err := client.Run(ctx); err != nil {
				log.Printf("Demo client %d error: %v", clientNum, err)
			}
		}(i)

		// Stagger client connections
		time.Sleep(100 * time.Millisecond)
	}

	// Wait for all clients to finish
	<-ctx.Done()
	log.Printf("All demo clients finished")
}
