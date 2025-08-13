package websocket

import (
	"context"
	"log"
	"net/http"
	"sync"
	"time"
	"wplacebe/internal/store"

	"github.com/coder/websocket"
	"github.com/labstack/echo/v4"
)

// Manager quản lý toàn bộ hệ thống WebSocket
type Manager struct {
	hub    *Hub
	store  *store.Store
	config *Config

	// Performance metrics
	metrics *Metrics

	// Rate limiting
	rateLimiter *RateLimiter
}

// Config cấu hình cho WebSocket Manager
type Config struct {
	// Connection settings
	ReadBufferSize   int
	WriteBufferSize  int
	HandshakeTimeout time.Duration

	// Rate limiting
	MaxConnections  int
	MaxPixelsPerMin int
	MaxAreaSize     int
	MaxCanvasSize   int

	// Performance
	BroadcastBuffer int
	ClientBuffer    int
	CleanupInterval time.Duration
}

// DefaultConfig trả về cấu hình mặc định
func DefaultConfig() *Config {
	return &Config{
		ReadBufferSize:   1024,
		WriteBufferSize:  1024,
		HandshakeTimeout: 10 * time.Second,
		MaxConnections:   10000,
		MaxPixelsPerMin:  60,
		MaxAreaSize:      1000,
		MaxCanvasSize:    10000,
		BroadcastBuffer:  1000,
		ClientBuffer:     256,
		CleanupInterval:  30 * time.Second,
	}
}

// Metrics thu thập metrics hệ thống
type Metrics struct {
	mutex sync.RWMutex

	// Connection metrics
	TotalConnections     int64
	ActiveConnections    int64
	ConnectionsPerSecond float64

	// Message metrics
	TotalMessages     int64
	MessagesPerSecond float64

	// Pixel metrics
	TotalPixels     int64
	PixelsPerSecond float64

	// Performance metrics
	AverageLatency  time.Duration
	PeakConnections int64

	// Error metrics
	TotalErrors int64
	ErrorRate   float64

	// Last update time
	LastUpdate time.Time
}

// RateLimiter quản lý rate limiting
type RateLimiter struct {
	mutex sync.RWMutex

	// Client rate limits (client_id -> rate info)
	clientRates map[string]*ClientRateInfo

	// Global rate limits
	globalPixelRate *RateInfo

	config *Config
}

// ClientRateInfo thông tin rate limiting cho từng client
type ClientRateInfo struct {
	PixelCount   int
	LastReset    time.Time
	Blocked      bool
	BlockedUntil time.Time
}

// RateInfo thông tin rate limiting chung
type RateInfo struct {
	Count     int
	LastReset time.Time
}

// NewManager tạo WebSocket Manager mới
func NewManager(store *store.Store, config *Config) *Manager {
	if config == nil {
		config = DefaultConfig()
	}

	hub := NewHub(store)

	manager := &Manager{
		hub:         hub,
		store:       store,
		config:      config,
		metrics:     &Metrics{},
		rateLimiter: NewRateLimiter(config),
	}

	return manager
}

// NewRateLimiter tạo rate limiter mới
func NewRateLimiter(config *Config) *RateLimiter {
	return &RateLimiter{
		clientRates:     make(map[string]*ClientRateInfo),
		globalPixelRate: &RateInfo{},
		config:          config,
	}
}

// Start khởi chạy WebSocket Manager
func (m *Manager) Start() {
	log.Println("Starting WebSocket Manager...")

	// Start hub
	go m.hub.Run()

	// Start metrics collector
	go m.runMetricsCollector()

	// Start rate limiter cleanup
	go m.rateLimiter.runCleanup()

	log.Println("WebSocket Manager started successfully")
}

// HandleWebSocket xử lý WebSocket connection
func (m *Manager) HandleWebSocket(c echo.Context) error {
	// Check rate limiting
	if !m.rateLimiter.allowConnection(c.RealIP()) {
		return c.JSON(http.StatusTooManyRequests, map[string]string{
			"error": "Too many connections from this IP",
		})
	}

	// Upgrade to WebSocket
	conn, err := websocket.Accept(c.Response(), c.Request(), &websocket.AcceptOptions{
		InsecureSkipVerify: true,
		CompressionMode:    websocket.CompressionDisabled, // Tắt compression để tăng performance
	})
	if err != nil {
		log.Printf("WebSocket accept error: %v", err)
		return err
	}

	// Create and start client
	client := m.hub.NewClient(conn)
	client.StartClient()

	// Update metrics
	m.metrics.mutex.Lock()
	m.metrics.TotalConnections++
	m.metrics.ActiveConnections++
	if m.metrics.ActiveConnections > m.metrics.PeakConnections {
		m.metrics.PeakConnections = m.metrics.ActiveConnections
	}
	m.metrics.mutex.Unlock()

	log.Printf("WebSocket connection established for client %s from %s", client.ID, c.RealIP())

	return nil
}

// BroadcastPixelUpdate broadcast pixel update (called from HTTP API)
func (m *Manager) BroadcastPixelUpdate(x, y, color int32) {
	m.hub.BroadcastPixelUpdate(x, y, color)

	// Update metrics
	m.metrics.mutex.Lock()
	m.metrics.TotalPixels++
	m.metrics.mutex.Unlock()
}

// GetStats trả về thống kê hệ thống
func (m *Manager) GetStats() map[string]interface{} {
	hubStats := m.hub.GetStats()

	m.metrics.mutex.RLock()
	metrics := map[string]interface{}{
		"total_connections":      m.metrics.TotalConnections,
		"active_connections":     m.metrics.ActiveConnections,
		"connections_per_second": m.metrics.ConnectionsPerSecond,
		"total_messages":         m.metrics.TotalMessages,
		"messages_per_second":    m.metrics.MessagesPerSecond,
		"total_pixels":           m.metrics.TotalPixels,
		"pixels_per_second":      m.metrics.PixelsPerSecond,
		"average_latency_ms":     m.metrics.AverageLatency.Milliseconds(),
		"peak_connections":       m.metrics.PeakConnections,
		"total_errors":           m.metrics.TotalErrors,
		"error_rate":             m.metrics.ErrorRate,
		"last_update":            m.metrics.LastUpdate,
	}
	m.metrics.mutex.RUnlock()

	// Merge with hub stats
	for k, v := range hubStats {
		metrics["hub_"+k] = v
	}

	return metrics
}

// runMetricsCollector thu thập metrics định kỳ
func (m *Manager) runMetricsCollector() {
	ticker := time.NewTicker(1 * time.Second)
	defer ticker.Stop()

	var lastMessages, lastPixels int64
	lastTime := time.Now()

	for range ticker.C {
		now := time.Now()
		duration := now.Sub(lastTime).Seconds()

		m.metrics.mutex.Lock()

		// Calculate rates
		currentMessages := m.metrics.TotalMessages
		currentPixels := m.metrics.TotalPixels

		m.metrics.MessagesPerSecond = float64(currentMessages-lastMessages) / duration
		m.metrics.PixelsPerSecond = float64(currentPixels-lastPixels) / duration

		m.metrics.LastUpdate = now

		lastMessages = currentMessages
		lastPixels = currentPixels
		lastTime = now

		m.metrics.mutex.Unlock()
	}
}

// allowConnection kiểm tra có cho phép kết nối mới không
func (rl *RateLimiter) allowConnection(ip string) bool {
	rl.mutex.Lock()
	defer rl.mutex.Unlock()

	// TODO: Implement IP-based connection limiting
	// For now, always allow
	return true
}

// allowPixel kiểm tra có cho phép đặt pixel không
func (rl *RateLimiter) allowPixel(clientID string) bool {
	rl.mutex.Lock()
	defer rl.mutex.Unlock()

	now := time.Now()

	// Get or create client rate info
	clientRate, exists := rl.clientRates[clientID]
	if !exists {
		clientRate = &ClientRateInfo{
			PixelCount: 0,
			LastReset:  now,
			Blocked:    false,
		}
		rl.clientRates[clientID] = clientRate
	}

	// Check if blocked
	if clientRate.Blocked && now.Before(clientRate.BlockedUntil) {
		return false
	}

	// Reset if minute passed
	if now.Sub(clientRate.LastReset) > time.Minute {
		clientRate.PixelCount = 0
		clientRate.LastReset = now
		clientRate.Blocked = false
	}

	// Check rate limit
	if clientRate.PixelCount >= rl.config.MaxPixelsPerMin {
		clientRate.Blocked = true
		clientRate.BlockedUntil = now.Add(time.Minute)
		return false
	}

	// Allow pixel
	clientRate.PixelCount++
	return true
}

// runCleanup dọn dẹp rate limiter
func (rl *RateLimiter) runCleanup() {
	ticker := time.NewTicker(5 * time.Minute)
	defer ticker.Stop()

	for range ticker.C {
		rl.mutex.Lock()

		now := time.Now()
		for clientID, clientRate := range rl.clientRates {
			// Remove old entries
			if now.Sub(clientRate.LastReset) > 10*time.Minute {
				delete(rl.clientRates, clientID)
			}
		}

		rl.mutex.Unlock()
	}
}

// Shutdown gracefully shuts down the manager
func (m *Manager) Shutdown(ctx context.Context) error {
	log.Println("Shutting down WebSocket Manager...")

	done := make(chan struct{})

	go func() {
		m.hub.Shutdown()
		close(done)
	}()

	select {
	case <-done:
		log.Println("WebSocket Manager shutdown completed")
		return nil
	case <-ctx.Done():
		log.Println("WebSocket Manager shutdown timeout")
		return ctx.Err()
	}
}
