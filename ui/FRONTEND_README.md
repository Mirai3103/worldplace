# WorldPlace Frontend - Real-time Collaborative Canvas

Frontend React/SolidJS cho dự án r/place clone với tích hợp WebSocket real-time.

## 🚀 Tính năng

### 🎨 Interactive Canvas
- **MapLibre GL** cho rendering map và pixels hiệu năng cao
- **Zoom-based rendering**: Vector mode cho zoom thấp, Canvas mode cho zoom cao
- **Real-time painting**: Drag & drop để vẽ pixels
- **Multi-color support**: Color picker với hex colors
- **Erase mode**: Xóa pixels với Shift key

### 🔗 Real-time Connectivity  
- **WebSocket integration**: Kết nối real-time với backend
- **Auto-reconnection**: Tự động kết nối lại khi mất kết nối
- **Area subscription**: Chỉ nhận updates từ vùng đang xem
- **Fallback to HTTP**: Sử dụng HTTP API khi WebSocket không khả dụng
- **Connection status**: Hiển thị trạng thái kết nối real-time

### 📊 Performance & Monitoring
- **FPS counter**: Monitor performance real-time
- **Pixel statistics**: Đếm pixels local và server
- **WebSocket metrics**: Messages, latency, reconnections
- **Smart viewport culling**: Chỉ render pixels trong viewport
- **Object pooling**: Tái sử dụng GeoJSON features

### 🔔 User Experience
- **Toast notifications**: Thông báo lỗi và trạng thái
- **Keyboard shortcuts**: Hotkeys cho các chức năng
- **Responsive design**: Hoạt động trên desktop và mobile
- **Visual feedback**: Icons và colors cho trạng thái

## 🏗️ Kiến trúc

```
src/
├── components/
│   ├── WorldPlaceGL.tsx       # Main canvas component
│   ├── ConnectionStatus.tsx   # WebSocket status display
│   └── NotificationToast.tsx  # Toast notifications
├── websocket/
│   ├── types.ts              # WebSocket message types
│   └── client.ts             # WebSocket client implementation
├── api/
│   └── client.ts             # HTTP API client
├── utils/
│   └── notifications.ts      # Notification utilities
└── App.tsx                   # Main app component
```

## 📡 WebSocket Integration

### Message Types
- **Client → Server**: `place_pixel`, `get_canvas`, `subscribe_area`, `unsubscribe_area`
- **Server → Client**: `pixel_update`, `canvas_data`, `connection_info`, `error`

### Connection Management
- Auto-connect on component mount
- Auto-reconnect with exponential backoff
- Graceful degradation to HTTP API
- Connection state monitoring

### Area Subscription
- Subscribe to viewport area for efficient updates
- Auto-subscribe when viewport changes
- Debounced subscription updates

## 🎮 Controls

### Keyboard Shortcuts
- **D**: Toggle draw mode
- **E**: Toggle erase mode  
- **C**: Clear all pixels
- **Shift**: Hold to erase while drawing

### Mouse/Touch
- **Click/Tap**: Place single pixel
- **Drag**: Paint stroke
- **Zoom**: Mouse wheel or pinch
- **Pan**: Drag map (when drawing disabled)

### UI Controls
- **Color Picker**: Select pixel color
- **Draw Toggle**: Enable/disable drawing
- **Erase Toggle**: Toggle erase mode
- **Connect Button**: Manual WebSocket connect/disconnect
- **Sync Button**: Refresh viewport data

## 🛠️ API Integration

### WebSocket API
```typescript
// Place pixel
wsClient.placePixel(x, y, "#ff0000");

// Subscribe to area
wsClient.subscribeToArea(0, 100, 0, 100);

// Request canvas data
wsClient.requestCanvasData(0, 100, 0, 100);
```

### HTTP API Fallback
```typescript
// Place pixel via HTTP
await worldPlaceAPI.placePixel(x, y, 0xff0000);

// Get pixels in area
const pixels = await worldPlaceAPI.getPixelsInWindow(0, 100, 0, 100);

// Get server stats
const stats = await worldPlaceAPI.getStats();
```

## ⚡ Performance Optimizations

### Rendering
- **Viewport culling**: Chỉ render pixels trong viewport
- **Batch updates**: Group pixel updates để tránh lag
- **Canvas fallback**: Sử dụng Canvas2D cho zoom cao
- **Object pooling**: Tái sử dụng GeoJSON features

### Network
- **Area subscription**: Chỉ nhận updates cần thiết
- **Debounced requests**: Throttle viewport changes
- **Connection pooling**: Tái sử dụng kết nối HTTP
- **Error recovery**: Automatic retry với backoff

### Memory
- **Efficient data structures**: Map cho O(1) pixel lookup
- **Cleanup timers**: Clear timers khi component unmount
- **WebSocket cleanup**: Proper connection closure

## 🔧 Configuration

### WebSocket Config
```typescript
const wsClient = createWebSocket({
  url: "ws://localhost:8080/ws",
  reconnectInterval: 3000,
  maxReconnectAttempts: 5,
  pingInterval: 30000
});
```

### Map Config
```typescript
<WorldPlaceGL
  pixelAreaM2={40_000}        // Size of each pixel in square meters
  defaultView={{              // Initial map view
    lng: 0, 
    lat: 20, 
    zoom: 4
  }}
  onPlacePixel={handlePlace}  // Pixel placement callback
  onErasePixel={handleErase}  // Pixel erase callback
/>
```

## 🐛 Error Handling

### WebSocket Errors
- Connection failures → Auto-reconnect
- Message errors → Error notifications
- Server errors → User notifications
- Network issues → Fallback to HTTP

### API Errors
- HTTP failures → Error notifications
- Invalid responses → Error handling
- Rate limiting → User feedback
- Network timeouts → Retry logic

### User Feedback
- Toast notifications cho tất cả errors
- Connection status indicator
- Visual feedback cho actions
- Console logging cho debugging

## 🚀 Quick Start

### 1. Install Dependencies
```bash
cd ui
npm install
```

### 2. Start Development Server
```bash
npm run dev
```

### 3. Ensure Backend Running
```bash
cd ../be
go run cmd/api/main.go
```

### 4. Open Browser
Navigate to `http://localhost:5173`

## 🔍 Debugging

### Console Commands
```javascript
// Manual WebSocket control
connectWebSocket()
disconnectWebSocket()

// Manual pixel placement
paintAtIndex(100, 100, "#ff0000")

// Clear all pixels
clearAllPixels()
```

### Debug Info
- Connection status in stats panel
- WebSocket messages in console
- Performance metrics display
- Error notifications

## 🎯 Usage Examples

### Basic Usage
1. Open application
2. Wait for WebSocket connection (green indicator)
3. Click "🎨 ON" to enable drawing
4. Select color and draw on map
5. See real-time updates from other users

### Advanced Features
1. Use keyboard shortcuts for efficiency
2. Subscribe to specific areas with Sync button
3. Monitor performance with stats panel
4. Handle disconnections gracefully

## 🔮 Future Enhancements

1. **User Authentication**: Login system
2. **Pixel History**: View pixel change history
3. **Collaborative Features**: User cursors, chat
4. **Mobile Optimization**: Better touch controls
5. **Offline Support**: Work offline with sync
6. **Pixel Art Tools**: Brushes, shapes, templates
7. **Social Features**: Pixel voting, communities

## 🤝 Integration Points

### Backend Communication
- WebSocket for real-time features
- HTTP API for fallback operations
- Consistent data format between protocols

### Data Synchronization
- Pixel coordinates mapping
- Color format conversion (hex ↔ RGB)
- Area-based subscription system

### Error Recovery
- Network failure handling
- Data consistency checks
- User notification system
