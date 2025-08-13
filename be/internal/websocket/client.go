package websocket

import (
	"context"
	"encoding/json"
	"log"
	"time"
	"wplacebe/internal/database"

	"github.com/coder/websocket"
	"github.com/google/uuid"
)

// readPump đọc messages từ WebSocket connection
func (c *Client) readPump() {
	defer func() {
		c.Hub.unregister <- c
		c.Conn.Close(websocket.StatusNormalClosure, "")
	}()

	// Set read deadline

	for {
		select {
		case <-c.Context.Done():
			return
		default:
			// Read message from WebSocket
			_, messageData, err := c.Conn.Read(c.Context)
			if err != nil {
				if websocket.CloseStatus(err) != websocket.StatusNormalClosure {
					log.Printf("Client %s read error: %v", c.ID, err)
				}
				return
			}

			c.LastActivity = time.Now()

			// Parse message
			var msg Message
			if err := json.Unmarshal(messageData, &msg); err != nil {
				log.Printf("Client %s invalid message format: %v", c.ID, err)
				c.sendError("INVALID_FORMAT", "Invalid message format")
				continue
			}

			// Handle message
			c.handleMessage(msg)
		}
	}
}

// writePump ghi messages đến WebSocket connection
func (c *Client) writePump() {
	ticker := time.NewTicker(54 * time.Second)
	defer func() {
		ticker.Stop()
		c.Conn.Close(websocket.StatusNormalClosure, "")
	}()

	for {
		select {
		case <-c.Context.Done():
			return

		case message, ok := <-c.Send:
			if !ok {
				// Hub đã đóng channel
				c.Conn.Close(websocket.StatusNormalClosure, "")
				return
			}

			// Serialize message
			data, err := json.Marshal(message)
			if err != nil {
				log.Printf("Client %s marshal error: %v", c.ID, err)
				continue
			}

			// Write message
			if err := c.Conn.Write(c.Context, websocket.MessageText, data); err != nil {
				log.Printf("Client %s write error: %v", c.ID, err)
				return
			}

		case <-ticker.C:
			// Send ping
			pingMsg := Message{
				Type:      MessageTypePing,
				Timestamp: time.Now().Unix(),
			}

			data, _ := json.Marshal(pingMsg)
			if err := c.Conn.Write(c.Context, websocket.MessageText, data); err != nil {
				log.Printf("Client %s ping error: %v", c.ID, err)
				return
			}
		}
	}
}

// handleMessage xử lý message từ client
func (c *Client) handleMessage(msg Message) {
	c.LastActivity = time.Now()
	switch msg.Type {
	case MessageTypePlacePixel:
		c.handlePlacePixel(msg)
	case MessageTypeBulkPlacePixels:
		c.handleBulkPlacePixels(msg)
	case MessageTypeGetCanvas:
		c.handleGetCanvas(msg)
	case MessageTypeSubscribeArea:
		c.handleSubscribeArea(msg)
	case MessageTypeUnsubscribeArea:
		c.handleUnsubscribeArea(msg)
	case MessageTypePong:
		// Client responded to ping, update activity
		log.Printf("Client %s ponged", c.ID)
	case MessageTypePing:
		// Client pinged, update activity
		log.Printf("Client %s pinged", c.ID)

	default:
		log.Printf("Client %s unknown message type: %s", c.ID, msg.Type)
		c.sendError("UNKNOWN_MESSAGE_TYPE", "Unknown message type")
	}
}

// handlePlacePixel xử lý đặt pixel
func (c *Client) handlePlacePixel(msg Message) {
	var data PlacePixelData
	log.Printf("Client %s place_pixel data: %v", c.ID, string(msg.Data))
	if err := json.Unmarshal(msg.Data, &data); err != nil {
		log.Printf("Client %s invalid place_pixel data: %v", c.ID, err)
		c.sendError("INVALID_DATA", "Invalid place_pixel data")
		return
	}

	// Validate pixel data
	// if !c.validatePixelData(data) {
	// 	c.sendError("INVALID_PIXEL", "Invalid pixel coordinates or color")
	// 	return
	// }

	// Rate limiting - simple check (có thể mở rộng thêm)
	// TODO: Implement proper rate limiting per client

	// Place pixel in database
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	err := c.Hub.store.PutPixelIntoIndex(ctx, data.X, data.Y, data.Color)
	if err != nil {
		log.Printf("Client %s place pixel error: %v", c.ID, err)
		c.sendError("DATABASE_ERROR", "Failed to place pixel")
		return
	}

	log.Printf("Client %s placed pixel at (%d, %d) with color %d", c.ID, data.X, data.Y, data.Color)

	// Broadcast pixel update
	c.Hub.BroadcastPixelUpdate(data.X, data.Y, data.Color)
}

func (c *Client) handleBulkPlacePixels(msg Message) {
	var data []PlacePixelData = make([]PlacePixelData, 0)
	if err := json.Unmarshal(msg.Data, &data); err != nil {
		log.Printf("Client %s invalid bulk_place_pixels data: %v", c.ID, err)
		c.sendError("INVALID_DATA", "Invalid bulk_place_pixels data")
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var params []database.PutPixelIntoIndexParams = make([]database.PutPixelIntoIndexParams, len(data))
	for i, pixel := range data {
		params[i] = database.PutPixelIntoIndexParams{
			Ix:       pixel.X,
			Iy:       pixel.Y,
			ColorRgb: pixel.Color,
		}
		err := c.Hub.store.BulkPlacePixels(ctx, params)
		if err != nil {
			log.Printf("Client %s bulk place pixels error: %v", c.ID, err)
			c.sendError("DATABASE_ERROR", "Failed to bulk place pixels")
			return
		}

		log.Printf("Client %s bulk placed %d pixels", c.ID, len(data))

		// Broadcast pixel update
		for _, pixel := range data {
			c.Hub.BroadcastPixelUpdate(pixel.X, pixel.Y, pixel.Color)
		}

		response := Message{
			Type:      MessageTypeBulkPlacePixels,
			Timestamp: time.Now().Unix(),
			ID:        msg.ID,
		}

		select {
		case c.Send <- response:
			log.Printf("Client %s sent bulk place pixels response", c.ID)
		default:
			log.Printf("Client %s send channel full", c.ID)
		}
	}
}

// handleGetCanvas xử lý lấy canvas data
func (c *Client) handleGetCanvas(msg Message) {
	var area SubscribeAreaData
	if err := json.Unmarshal(msg.Data, &area); err != nil {
		log.Printf("Client %s invalid get_canvas data: %v", c.ID, err)
		c.sendError("INVALID_DATA", "Invalid get_canvas data")
		return
	}

	// Validate area
	// if !c.validateArea(area) {
	// 	c.sendError("INVALID_AREA", "Invalid canvas area")
	// 	return
	// }

	// Get pixels from database
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	pixels, err := c.Hub.store.GetPixelsInWindow(ctx, area.XMin, area.XMax, area.YMin, area.YMax)
	if err != nil {
		log.Printf("Client %s get canvas error: %v", c.ID, err)
		c.sendError("DATABASE_ERROR", "Failed to get canvas data")
		return
	}

	// Convert to response format
	canvasData := CanvasData{
		XMin:   area.XMin,
		XMax:   area.XMax,
		YMin:   area.YMin,
		YMax:   area.YMax,
		Pixels: make([]PixelData, len(pixels)),
	}

	for i, pixel := range pixels {
		canvasData.Pixels[i] = PixelData{
			X:     pixel.Ix,
			Y:     pixel.Iy,
			Color: pixel.ColorRgb,
		}
	}

	// Send response
	data, _ := json.Marshal(canvasData)
	response := Message{
		Type:      MessageTypeCanvasData,
		Data:      data,
		Timestamp: time.Now().Unix(),
		ID:        msg.ID,
	}

	select {
	case c.Send <- response:
		log.Printf("Client %s sent canvas data for area (%d,%d) to (%d,%d)",
			c.ID, area.XMin, area.YMin, area.XMax, area.YMax)
	default:
		log.Printf("Client %s send channel full", c.ID)
	}
}

// handleSubscribeArea xử lý subscribe area
func (c *Client) handleSubscribeArea(msg Message) {
	var area SubscribeAreaData
	log.Printf("Client %s subscribe_area data: %v", c.ID, string(msg.Data))
	if err := json.Unmarshal(msg.Data, &area); err != nil {
		log.Printf("Client %s invalid subscribe_area data: %v", c.ID, err)
		c.sendError("INVALID_DATA", "Invalid subscribe_area data")
		return
	}

	// Validate area
	// if !c.validateArea(area) {
	// 	c.sendError("INVALID_AREA", "Invalid subscribe area")
	// 	return
	// }

	// Check if already subscribed
	for _, existing := range c.SubscribedAreas {
		if existing.XMin == area.XMin && existing.XMax == area.XMax &&
			existing.YMin == area.YMin && existing.YMax == area.YMax {
			return // Already subscribed
		}
	}

	// Add to subscribed areas
	c.SubscribedAreas = append(c.SubscribedAreas, area)

	log.Printf("Client %s subscribed to area (%d,%d) to (%d,%d)",
		c.ID, area.XMin, area.YMin, area.XMax, area.YMax)
}

// handleUnsubscribeArea xử lý unsubscribe area
func (c *Client) handleUnsubscribeArea(msg Message) {
	var area SubscribeAreaData
	if err := json.Unmarshal(msg.Data, &area); err != nil {
		log.Printf("Client %s invalid unsubscribe_area data: %v", c.ID, err)
		c.sendError("INVALID_DATA", "Invalid unsubscribe_area data")
		return
	}

	// Remove from subscribed areas
	for i, existing := range c.SubscribedAreas {
		if existing.XMin == area.XMin && existing.XMax == area.XMax &&
			existing.YMin == area.YMin && existing.YMax == area.YMax {
			// Remove this area
			c.SubscribedAreas = append(c.SubscribedAreas[:i], c.SubscribedAreas[i+1:]...)
			log.Printf("Client %s unsubscribed from area (%d,%d) to (%d,%d)",
				c.ID, area.XMin, area.YMin, area.XMax, area.YMax)
			return
		}
	}
}

// sendError gửi error message đến client
func (c *Client) sendError(code, message string) {
	errorData := ErrorData{
		Code:    code,
		Message: message,
	}

	data, _ := json.Marshal(errorData)
	errorMsg := Message{
		Type:      MessageTypeError,
		Data:      data,
		Timestamp: time.Now().Unix(),
		ID:        uuid.New().String(),
	}

	select {
	case c.Send <- errorMsg:
	default:
		log.Printf("Client %s send channel full, cannot send error", c.ID)
	}
}

// validatePixelData kiểm tra tính hợp lệ của pixel data
func (c *Client) validatePixelData(data PlacePixelData) bool {
	// Giới hạn canvas size (có thể config)
	const maxCanvasSize = 10000

	if data.X < -maxCanvasSize || data.X > maxCanvasSize {
		return false
	}
	if data.Y < -maxCanvasSize || data.Y > maxCanvasSize {
		return false
	}

	// Validate color (RGB 24-bit)
	if data.Color < 0 || data.Color > 0xFFFFFF {
		return false
	}

	return true
}

// validateArea kiểm tra tính hợp lệ của area
func (c *Client) validateArea(area SubscribeAreaData) bool {
	const maxCanvasSize = 10000
	const maxAreaSize = 1000

	// Check bounds
	if area.XMin < -maxCanvasSize || area.XMax > maxCanvasSize ||
		area.YMin < -maxCanvasSize || area.YMax > maxCanvasSize {
		return false
	}

	// Check area size
	if area.XMax-area.XMin > maxAreaSize || area.YMax-area.YMin > maxAreaSize {
		return false
	}

	// Check min <= max
	if area.XMin > area.XMax || area.YMin > area.YMax {
		return false
	}

	return true
}

// StartClient khởi chạy client pumps
func (c *Client) StartClient() {
	// Register client
	c.Hub.register <- c

	// Start read and write pumps
	go c.writePump()
	go c.readPump()
}
