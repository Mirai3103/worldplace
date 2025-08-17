package websocket

import (
	"context"
	"encoding/json"
	"time"

	"github.com/coder/websocket"
)

// MessageType định nghĩa các loại message
type MessageType string

const (
	// Client -> Server messages
	MessageTypePlacePixel      MessageType = "place_pixel"
	MessageTypeSubscribeArea   MessageType = "subscribe_area"
	MessageTypeUnsubscribeArea MessageType = "unsubscribe_area"
	MessageTypePing            MessageType = "ping"
	MessageTypeBulkPlacePixels MessageType = "bulk_place_pixels"
	MessageTypeGetTiles        MessageType = "get_tiles"

	// Server -> Client messages
	MessageTypePixelUpdate MessageType = "pixel_update"

	MessageTypeError            MessageType = "error"
	MessageTypePong             MessageType = "pong"
	MessageTypeConnectionInfo   MessageType = "connection_info"
	MessageTypeGetTilesResponse MessageType = "get_tiles_response"
)

// Message là cấu trúc chung cho tất cả messages
type Message struct {
	Type      MessageType     `json:"type"`
	Data      json.RawMessage `json:"data,omitempty"`
	Timestamp int64           `json:"timestamp"`
	ID        string          `json:"id,omitempty"`
}

// PlacePixelData - data cho việc đặt pixel
type PlacePixelData struct {
	X        int32  `json:"x"`
	Y        int32  `json:"y"`
	Color256 []byte `json:"color"`
}

// PixelUpdateData - data cho việc cập nhật pixel
type PixelUpdateData struct {
	TileID string `json:"tile_id"`
	X      int32  `json:"x"`
	Y      int32  `json:"y"`
	Color  int32  `json:"color"`
	Time   int64  `json:"time"`
}

// SubscribeAreaData - data cho việc subscribe một vùng
type SubscribeTileData = []string

// CanvasData - data canvas
type CanvasData struct {
	Pixels []PixelData `json:"pixels"`
	XMin   int32       `json:"x_min"`
	XMax   int32       `json:"x_max"`
	YMin   int32       `json:"y_min"`
	YMax   int32       `json:"y_max"`
}

// PixelData - thông tin pixel
type PixelData struct {
	X     int32 `json:"x"`
	Y     int32 `json:"y"`
	Color int32 `json:"color"`
}

// ErrorData - data lỗi
type ErrorData struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

// ConnectionInfoData - thông tin kết nối
type ConnectionInfoData struct {
	ClientID    string `json:"client_id"`
	ConnectedAt int64  `json:"connected_at"`
	ServerInfo  string `json:"server_info"`
}

// Client đại diện cho một WebSocket connection
type Client struct {
	ID              string
	Conn            *websocket.Conn
	Send            chan Message
	Hub             *Hub
	SubscribedTiles map[string]bool
	LastActivity    time.Time
	Context         context.Context
	Cancel          context.CancelFunc
}

type GetTilesData struct {
	IXMin int16 `json:"ix_min"`
	IXMax int16 `json:"ix_max"`
	IYMin int16 `json:"iy_min"`
	IYMax int16 `json:"iy_max"`
}

type GetTilesResponse struct {
	TileIDs []string `json:"tile_ids"`
}
