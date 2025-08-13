# WorldPlace WebSocket Implementation

## Tổng quan

Đây là implementation WebSocket hiệu năng cao cho dự án r/place clone, hỗ trợ xử lý đồng thời hàng nghìn kết nối và real-time pixel updates.

## Tính năng chính

### 🚀 Hiệu năng cao
- **Concurrent connections**: Hỗ trợ hàng nghìn kết nối đồng thời
- **Efficient broadcasting**: Chỉ gửi updates đến clients quan tâm
- **Goroutine-based**: Mỗi client chạy trên goroutine riêng
- **Channel-based communication**: Sử dụng channels để trao đổi messages
- **Connection pooling**: Quản lý kết nối hiệu quả

### 📡 Real-time Features
- **Live pixel updates**: Broadcast pixel changes real-time
- **Area subscription**: Client có thể subscribe vùng quan tâm
- **Canvas data sync**: Đồng bộ canvas data khi cần
- **Connection management**: Tự động cleanup kết nối inactive

### 🛡️ Reliability & Security
- **Rate limiting**: Giới hạn số pixel/phút per client
- **Input validation**: Validate tất cả input từ client
- **Error handling**: Xử lý lỗi graceful
- **Graceful shutdown**: Đóng kết nối một cách an toàn

## Kiến trúc

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   HTTP Client   │    │  WebSocket Hub  │    │   Database      │
│                 │    │                 │    │                 │
│  POST /pixels   │───▶│  Pixel Update   │───▶│  Store Pixel    │
│                 │    │                 │    │                 │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                              │
                              ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│ WebSocket       │◄───│   Broadcast     │───▶│ WebSocket       │
│ Client 1        │    │   Manager       │    │ Client N        │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

## Message Protocol

### Client → Server Messages

#### 1. Place Pixel
```json
{
  "type": "place_pixel",
  "data": {
    "x": 100,
    "y": 200,
    "color": 16711680
  },
  "timestamp": 1703123456,
  "id": "unique-message-id"
}
```

#### 2. Subscribe Area
```json
{
  "type": "subscribe_area",
  "data": {
    "x_min": 0,
    "x_max": 500,
    "y_min": 0,
    "y_max": 500
  },
  "timestamp": 1703123456
}
```

#### 3. Get Canvas Data
```json
{
  "type": "get_canvas",
  "data": {
    "x_min": 0,
    "x_max": 100,
    "y_min": 0,
    "y_max": 100
  },
  "timestamp": 1703123456
}
```

#### 4. Unsubscribe Area
```json
{
  "type": "unsubscribe_area",
  "data": {
    "x_min": 0,
    "x_max": 500,
    "y_min": 0,
    "y_max": 500
  },
  "timestamp": 1703123456
}
```

### Server → Client Messages

#### 1. Pixel Update
```json
{
  "type": "pixel_update",
  "data": {
    "x": 100,
    "y": 200,
    "color": 16711680,
    "time": 1703123456
  },
  "timestamp": 1703123456
}
```

#### 2. Canvas Data
```json
{
  "type": "canvas_data",
  "data": {
    "pixels": [
      {"x": 10, "y": 10, "color": 16711680},
      {"x": 11, "y": 10, "color": 65280}
    ],
    "x_min": 0,
    "x_max": 100,
    "y_min": 0,
    "y_max": 100
  },
  "timestamp": 1703123456
}
```

#### 3. Connection Info
```json
{
  "type": "connection_info",
  "data": {
    "client_id": "uuid-client-id",
    "connected_at": 1703123456,
    "server_info": "WorldPlace WebSocket Server v1.0"
  },
  "timestamp": 1703123456
}
```

#### 4. Error
```json
{
  "type": "error",
  "data": {
    "code": "RATE_LIMITED",
    "message": "Too many pixels placed"
  },
  "timestamp": 1703123456
}
```

## API Endpoints

### WebSocket
- `GET /ws` - WebSocket endpoint

### HTTP API
- `GET /api/pixels?ix_min=0&ix_max=100&iy_min=0&iy_max=100` - Lấy pixels trong vùng
- `POST /api/pixels?ix=100&iy=200&color_rgb=16711680` - Đặt pixel (cũng broadcast qua WS)
- `GET /api/stats` - Xem thống kê WebSocket

### Stats Response
```json
{
  "active_connections": 1234,
  "total_connections": 5678,
  "connections_per_second": 12.5,
  "total_messages": 987654,
  "messages_per_second": 156.7,
  "total_pixels": 123456,
  "pixels_per_second": 23.4,
  "average_latency_ms": 45,
  "peak_connections": 2000,
  "total_errors": 12,
  "error_rate": 0.001,
  "hub_broadcast_queue_size": 10,
  "hub_pixel_queue_size": 5
}
```

## Cách chạy

### 1. Khởi chạy server
```bash
cd be
go run cmd/api/main.go
```

### 2. Test với demo client
```bash
# Chạy 5 demo clients trong 30 giây
go run cmd/demo_websocket/main.go -clients=5 -duration=30s

# Chạy với server khác
go run cmd/demo_websocket/main.go -server=ws://localhost:8080/ws -clients=10
```

### 3. Test với curl (HTTP API)
```bash
# Đặt pixel
curl -X POST "http://localhost:8080/api/pixels?ix=100&iy=200&color_rgb=16711680"

# Lấy pixels
curl "http://localhost:8080/api/pixels?ix_min=0&ix_max=100&iy_min=0&iy_max=100"

# Xem stats
curl "http://localhost:8080/api/stats"
```

## Cấu hình

### Default Config
```go
config := &websocket.Config{
    ReadBufferSize:    1024,
    WriteBufferSize:   1024,
    HandshakeTimeout:  10 * time.Second,
    MaxConnections:    10000,
    MaxPixelsPerMin:   60,
    MaxAreaSize:       1000,
    MaxCanvasSize:     10000,
    BroadcastBuffer:   1000,
    ClientBuffer:      256,
    CleanupInterval:   30 * time.Second,
}
```

### Environment Variables
```bash
PORT=8080  # Server port
```

## Performance Metrics

### Benchmarks (ước tính)
- **Concurrent connections**: 10,000+ connections
- **Messages per second**: 100,000+ messages/sec
- **Latency**: < 50ms average
- **Memory usage**: ~1MB per 1000 connections
- **CPU usage**: Optimized với goroutines

### Monitoring
- Real-time stats qua `/api/stats`
- Logs chi tiết connections và errors
- Metrics cho connections, messages, pixels
- Rate limiting và cleanup tự động

## Tối ưu Performance

### 1. Connection Management
- Automatic cleanup inactive connections (5 phút)
- Efficient channel-based communication
- Non-blocking message sending

### 2. Broadcasting
- Chỉ gửi updates đến clients quan tâm (area subscription)
- Batch processing pixel updates
- Separate goroutines cho read/write

### 3. Rate Limiting
- Per-client pixel rate limiting (60 pixels/phút)
- Global connection limits
- Automatic blocking và unblocking

### 4. Memory Management
- Channel buffers được tune cho performance
- Cleanup unused data structures
- Efficient JSON marshaling/unmarshaling

## Troubleshooting

### Common Issues

1. **Too many connections**
   - Tăng `MaxConnections` trong config
   - Check system file descriptor limits

2. **High latency**
   - Tăng buffer sizes
   - Check network conditions
   - Monitor CPU/memory usage

3. **Memory leaks**
   - Connections được cleanup tự động
   - Check cleanup interval settings

4. **Rate limiting**
   - Adjust `MaxPixelsPerMin`
   - Monitor client behavior

### Debug Mode
```bash
# Chạy với verbose logging
LOG_LEVEL=debug go run cmd/api/main.go
```

## Future Enhancements

1. **User Authentication**: Integrate user system
2. **Redis Integration**: Scale across multiple servers
3. **Message Persistence**: Store messages for replay
4. **Advanced Rate Limiting**: IP-based, user-based limits
5. **Compression**: Enable WebSocket compression for bandwidth
6. **Metrics Dashboard**: Web dashboard cho monitoring
7. **Load Balancing**: Support multiple server instances
