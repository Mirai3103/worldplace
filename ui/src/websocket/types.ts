// WebSocket message types - mirror from backend
export type MessageType = 
  | "place_pixel"
  | "get_canvas" 
  | "subscribe_area"
  | "unsubscribe_area"
  | "ping"
  | "pixel_update"
  | "canvas_data"
  | "error"
  | "pong"
  | "connection_info"
  | "bulk_place_pixels"
  | "bulk_pixels_update"
  | "get_tiles"
  | "get_tiles_response";

export interface Message {
  type: MessageType;
  data?: any;
  timestamp: number;
  id?: string;
}




export interface SubscribeAreaData {
  x_min: number;
  x_max: number;
  y_min: number;
  y_max: number;
}

export interface CanvasData {
  pixels: PixelData[];
  x_min: number;
  x_max: number;
  y_min: number;
  y_max: number;
}

export interface PixelData {
  x: number;
  y: number;
  color: number;
}

export interface ErrorData {
  code: string;
  message: string;
}

export interface ConnectionInfoData {
  client_id: string;
  connected_at: number;
  server_info: string;
}

export interface WebSocketConfig {
  url: string;
  reconnectInterval: number;
  maxReconnectAttempts: number;
  pingInterval: number;
}

export enum ConnectionState {
  CONNECTING = "connecting",
  CONNECTED = "connected", 
  DISCONNECTED = "disconnected",
  RECONNECTING = "reconnecting",
  ERROR = "error"
}


export type SubscribeTileData = string[]

export type PlacePixelData = {
  x: number
  y: number
  color: number
}

export type PixelUpdateData = {
  tileId: string
  x: number
  y: number
  color: number
}

export type GetTilesData = {
  ix_min: number
  ix_max: number
  iy_min: number
  iy_max: number
}

export type GetTilesResponse = string[]