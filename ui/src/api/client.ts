// HTTP API client for WorldPlace
const API_BASE_URL = "http://localhost:8080";

export interface PixelResponse {
  ix: number;
  iy: number;
  color_rgb: number;
  updated_at: string;
  updated_by?: string;
}

export interface StatsResponse {
  active_connections: number;
  total_connections: number;
  connections_per_second: number;
  total_messages: number;
  messages_per_second: number;
  total_pixels: number;
  pixels_per_second: number;
  average_latency_ms: number;
  peak_connections: number;
  total_errors: number;
  error_rate: number;
  last_update: string;
  hub_broadcast_queue_size: number;
  hub_pixel_queue_size: number;
}

export class WorldPlaceAPI {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  async placePixel(x: number, y: number, colorRgb: number): Promise<{ message: string }> {
    const response = await fetch(
      `${this.baseUrl}/api/pixels?ix=${x}&iy=${y}&color_rgb=${colorRgb}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
      }
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to place pixel");
    }

    return response.json();
  }

  async getPixelsInWindow(
    xMin: number,
    xMax: number,
    yMin: number,
    yMax: number
  ): Promise<PixelResponse[]> {
    const response = await fetch(
      `${this.baseUrl}/api/pixels?ix_min=${xMin}&ix_max=${xMax}&iy_min=${yMin}&iy_max=${yMax}`
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to get pixels");
    }

    return response.json();
  }

  async getStats(): Promise<StatsResponse> {
    const response = await fetch(`${this.baseUrl}/api/stats`);

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to get stats");
    }

    return response.json();
  }

  async checkHealth(): Promise<{ status: string }> {
    const response = await fetch(`${this.baseUrl}/health`);

    if (!response.ok) {
      throw new Error("Health check failed");
    }

    return response.json();
  }

  // Utility function to convert hex color to RGB integer
  static hexToRgb(hex: string): number {
    return parseInt(hex.replace('#', ''), 16);
  }

  // Utility function to convert RGB integer to hex
  static rgbToHex(rgb: number): string {
    return '#' + rgb.toString(16).padStart(6, '0');
  }
}

// Default instance
export const worldPlaceAPI = new WorldPlaceAPI();
