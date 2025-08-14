import { createSignal, createEffect, onCleanup } from "solid-js";
import type { 
  Message, 
  MessageType, 
  PixelUpdateData, 
  CanvasData, 
  ErrorData, 
  ConnectionInfoData,
  WebSocketConfig,
  SubscribeAreaData,
  PlacePixelData
} from "./types";
import { ConnectionState } from "./types";

export class WorldPlaceWebSocket {
  private ws: WebSocket | null = null;
  private config: WebSocketConfig;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private reconnectAttempts = 0;
  private messageQueue: Message[] = [];
  
  // Signals for reactive state
  public connectionState = createSignal<ConnectionState>(ConnectionState.DISCONNECTED);
  public isConnected = createSignal(false);
  public clientId = createSignal<string>("");
  public lastError = createSignal<string>("");
  public stats = createSignal({
    messagesReceived: 0,
    messagesSent: 0,
    pixelUpdatesReceived: 0,
    reconnections: 0,
    latency: 0
  });

  // Event callbacks
  public onPixelUpdate: ((update: PixelUpdateData) => void) | null = null;
  public onCanvasData: ((data: CanvasData) => void) | null = null;
  public onError: ((error: ErrorData) => void) | null = null;
  public onConnectionInfo: ((info: ConnectionInfoData) => void) | null = null;

  constructor(config: Partial<WebSocketConfig> = {}) {
    const useSSL = import.meta.env.VITE_USE_SSL == "true";  
    const host = import.meta.env.VITE_BACKEND_HOST || "localhost:8080";
    this.config = {
      url: `${useSSL ? "wss" : "ws"}://${host}/ws`,
      reconnectInterval: 5000,
      maxReconnectAttempts: 10,
      pingInterval: 30000,
      ...config
    };

    // Cleanup on page unload
    window.addEventListener('beforeunload', () => this.disconnect());
  }

  connect(): void {
    if (this.ws?.readyState === WebSocket.OPEN) return;
    
    this.connectionState[1](ConnectionState.CONNECTING);
    this.isConnected[1](false);
    
    console.log(`Connecting to WebSocket: ${this.config.url}`);
    
    try {
      this.ws = new WebSocket(this.config.url);
      this.setupEventHandlers();
    } catch (error) {
      console.error("Failed to create WebSocket:", error);
      this.handleConnectionError("Failed to create WebSocket connection");
    }
  }

  disconnect(): void {
    this.clearTimers();
    
    if (this.ws) {
      this.ws.close(1000, "Client disconnect");
      this.ws = null;
    }
    
    this.connectionState[1](ConnectionState.DISCONNECTED);
    this.isConnected[1](false);
    console.log("WebSocket disconnected");
  }

  private setupEventHandlers(): void {
    if (!this.ws) return;

    this.ws.onopen = () => {
      console.log("WebSocket connected successfully");
      this.connectionState[1](ConnectionState.CONNECTED);
      this.isConnected[1](true);
      this.reconnectAttempts = 0;
      
      // Send queued messages
      this.flushMessageQueue();
      
      // Start ping timer
      this.startPingTimer();
      
      // Update stats
      const currentStats = this.stats[0]();
      this.stats[1]({
        ...currentStats,
        reconnections: currentStats.reconnections + (this.reconnectAttempts > 0 ? 1 : 0)
      });
    };

    this.ws.onmessage = (event) => {
      try {
        const message: Message = JSON.parse(event.data);
        this.handleMessage(message);
        
        // Update stats
        const currentStats = this.stats[0]();
        this.stats[1]({
          ...currentStats,
          messagesReceived: currentStats.messagesReceived + 1
        });
      } catch (error) {
        console.error("Failed to parse WebSocket message:", error);
      }
    };

    this.ws.onclose = (event) => {
      console.log(`WebSocket closed: ${event.code} ${event.reason}`);
      this.isConnected[1](false);
      this.clearTimers();
      
      if (event.code !== 1000) { // Not normal closure
        this.handleConnectionError(`Connection closed: ${event.code} ${event.reason}`);
      } else {
        this.connectionState[1](ConnectionState.DISCONNECTED);
      }
    };

    this.ws.onerror = (error) => {
      console.error("WebSocket error:", error);
      this.handleConnectionError("WebSocket connection error");
    };
  }

  private handleMessage(message: Message): void {
    console.log("Received message:", message.type, message.data);
    
    switch (message.type) {
      case "pixel_update":
        const pixelUpdate = message.data as PixelUpdateData;
        this.onPixelUpdate?.(pixelUpdate);
        
        // Update stats
        this.stats[1]({
          ...this.stats[0](),
          pixelUpdatesReceived: this.stats[0]().pixelUpdatesReceived + 1
        });
        break;
        
      case "canvas_data":
        const canvasData = message.data as CanvasData;
        this.onCanvasData?.(canvasData);
        break;
        
      case "error":
        const errorData = message.data as ErrorData;
        console.error("Server error:", errorData);
        this.lastError[1](`${errorData.code}: ${errorData.message}`);
        this.onError?.(errorData);
        break;
        
      case "connection_info":
        const connectionInfo = message.data as ConnectionInfoData;
        console.log("Connection info:", connectionInfo);
        this.clientId[1](connectionInfo.client_id);
        this.onConnectionInfo?.(connectionInfo);
        break;
        
      case "ping":
        this.sendMessage("pong", null);
        break;
        
      case "pong":
        // Calculate latency
        const latency = Date.now() - message.timestamp;
        const currentStats = this.stats[0]();
        this.stats[1]({
          ...currentStats,
          latency: latency
        });
        break;
        
      default:
        console.log("Unknown message type:", message.type);
    }
  }

  private handleConnectionError(errorMessage: string): void {
    this.connectionState[1](ConnectionState.ERROR);
    this.lastError[1](errorMessage);
    
    if (this.reconnectAttempts < this.config.maxReconnectAttempts) {
      this.scheduleReconnect();
    } else {
      console.error("Max reconnection attempts reached");
      this.connectionState[1](ConnectionState.DISCONNECTED);
    }
  }

  private scheduleReconnect(): void {
    this.reconnectAttempts++;
    this.connectionState[1](ConnectionState.RECONNECTING);
    
    const delay = this.config.reconnectInterval * Math.min(this.reconnectAttempts, 5);
    console.log(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.config.maxReconnectAttempts})`);
    
    this.reconnectTimer = window.setTimeout(() => {
      console.log(`Reconnection attempt ${this.reconnectAttempts}`);
      this.connect();
    }, delay);
  }

  private startPingTimer(): void {
    this.pingTimer = window.setInterval(() => {
      if (this.isConnected[0]()) {
        this.sendMessage("ping", null);
      }
    }, this.config.pingInterval);
  }

  private clearTimers(): void {
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private sendMessage(type: MessageType, data: any, id?: string): void {
    const message: Message = {
      type,
      data,
      timestamp: Date.now(),
      id
    };

    if (this.ws?.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(message));
        
        // Update stats
        const currentStats = this.stats[0]();
        this.stats[1]({
          ...currentStats,
          messagesSent: currentStats.messagesSent + 1
        });
        
        console.log("Sent message:", type, data);
      } catch (error) {
        console.error("Failed to send message:", error);
        this.messageQueue.push(message);
      }
    } else {
      // Queue message for later
      this.messageQueue.push(message);
      console.log("Message queued:", type);
    }
  }

  private flushMessageQueue(): void {
    while (this.messageQueue.length > 0) {
      const message = this.messageQueue.shift()!;
      this.sendMessage(message.type, message.data, message.id);
    }
  }

  // Public API methods
  public placePixel(x: number, y: number, colorHex: string): void {
    // Convert hex color to RGB integer
    const color = parseInt(colorHex.replace('#', ''), 16);
    
    const data: PlacePixelData = { x, y, color };
    this.sendMessage("place_pixel", data);
  }
  public bulkPlacePixels(pixels: PlacePixelData[]): void {
    const seen = new Set<string>();
    const out: PlacePixelData[] = [];
  
    // duyệt ngược để giữ pixel cuối
    for (let i = pixels.length - 1; i >= 0; i--) {
      const p = pixels[i];
      const key = `${p.x},${p.y}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(p);
      }
    }
  
    out.reverse(); // khôi phục thứ tự logic
  
    if (out.length !== pixels.length) {
      console.warn(`Dropped ${pixels.length - out.length} duplicate pixels`);
    }
    this.sendMessage("bulk_place_pixels", out);
  }
  

  public subscribeToArea(xMin: number, xMax: number, yMin: number, yMax: number): void {
    const data: SubscribeAreaData = {
      x_min: xMin,
      x_max: xMax,
      y_min: yMin,
      y_max: yMax
    };
    this.sendMessage("subscribe_area", data);
  }

  public unsubscribeFromArea(xMin: number, xMax: number, yMin: number, yMax: number): void {
    const data: SubscribeAreaData = {
      x_min: xMin,
      x_max: xMax,
      y_min: yMin,
      y_max: yMax
    };
    this.sendMessage("unsubscribe_area", data);
  }

  public requestCanvasData(xMin: number, xMax: number, yMin: number, yMax: number): void {
    const data: SubscribeAreaData = {
      x_min: xMin,
      x_max: xMax,
      y_min: yMin,
      y_max: yMax
    };
    this.sendMessage("get_canvas", data);
  }

  // Cleanup
  public destroy(): void {
    this.clearTimers();
    this.disconnect();
    window.removeEventListener('beforeunload', () => this.disconnect());
  }
}

// Create a composable for easy use in Solid components
export function createWebSocket(config?: Partial<WebSocketConfig>) {
  const ws = new WorldPlaceWebSocket(config);
  
  onCleanup(() => {
    ws.destroy();
  });
  
  return {
    ws,
    connectionState: ws.connectionState[0],
    isConnected: ws.isConnected[0],
    clientId: ws.clientId[0],
    lastError: ws.lastError[0],
    stats: ws.stats[0],
    connect: () => ws.connect(),
    disconnect: () => ws.disconnect(),
    placePixel: (x: number, y: number, color: string) => ws.placePixel(x, y, color),
    subscribeToArea: (xMin: number, xMax: number, yMin: number, yMax: number) => 
      ws.subscribeToArea(xMin, xMax, yMin, yMax),
    requestCanvasData: (xMin: number, xMax: number, yMin: number, yMax: number) => 
      ws.requestCanvasData(xMin, xMax, yMin, yMax),
    unsubscribeFromArea: (xMin: number, xMax: number, yMin: number, yMax: number) => 
      ws.unsubscribeFromArea(xMin, xMax, yMin, yMax),
    bulkPlacePixels: (pixels: PlacePixelData[]) => ws.bulkPlacePixels(pixels),
  };
}
