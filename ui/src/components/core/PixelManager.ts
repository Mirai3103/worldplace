/**
 * Efficient pixel storage and management with LRU cache and spatial indexing
 */
export interface Pixel {
  x: number;
  y: number;
  color: string;
}

export interface Bounds {
  minIx: number;
  maxIx: number;
  minIy: number;
  maxIy: number;
}

// Optimized LRU Cache for pixel data with better memory management
class LRUPixelCache {
  private maxSize: number;
  private cache = new Map<bigint, { color: number; lastAccess: number }>();
  private colorPalette = new Map<string, number>();
  private reverseColorPalette: string[] = [];
  private nextColorId = 0;

  constructor(maxSize = 50000) {
    this.maxSize = maxSize;
  }

  // Pack coordinates into BigInt for larger coordinate range
  private packCoords(x: number, y: number): bigint {
    return (BigInt(x) << 32n) | BigInt(y >>> 0);
  }

  private unpackCoords(packed: bigint): [number, number] {
    return [Number(packed >> 32n), Number(packed & 0xFFFFFFFFn)];
  }

  // Color palette compression to reduce memory usage
  private getColorId(color: string): number {
    let colorId = this.colorPalette.get(color);
    if (colorId === undefined) {
      colorId = this.nextColorId++;
      this.colorPalette.set(color, colorId);
      this.reverseColorPalette[colorId] = color;
    }
    return colorId;
  }

  private getColorFromId(colorId: number): string {
    return this.reverseColorPalette[colorId] || '#000000';
  }

  set(x: number, y: number, color: string): void {
    const key = this.packCoords(x, y);
    
    if (this.cache.size >= this.maxSize && !this.cache.has(key)) {
      this.evictOldest();
    }
    
    const colorId = this.getColorId(color);
    this.cache.set(key, { color: colorId, lastAccess: Date.now() });
  }

  get(x: number, y: number): string | undefined {
    const key = this.packCoords(x, y);
    const entry = this.cache.get(key);
    
    if (entry) {
      entry.lastAccess = Date.now();
      return this.getColorFromId(entry.color);
    }
    
    return undefined;
  }

  has(x: number, y: number): boolean {
    return this.cache.has(this.packCoords(x, y));
  }

  delete(x: number, y: number): boolean {
    return this.cache.delete(this.packCoords(x, y));
  }

  clear(): void {
    console.log("clear cache", this.cache.size);
    this.cache.clear();
  }

  size(): number {
    return this.cache.size;
  }

  // Get pixels in bounds efficiently with spatial indexing optimization
  getPixelsInBounds(bounds: Bounds): Pixel[] {
    const pixels: Pixel[] = [];
    const now = Date.now();
    
    // Pre-calculate bounds to avoid repeated comparisons
    const minX = bounds.minIx;
    const maxX = bounds.maxIx;
    const minY = bounds.minIy;
    const maxY = bounds.maxIy;
    
    for (const [packedKey, entry] of this.cache.entries()) {
      const [x, y] = this.unpackCoords(packedKey);
      
      if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
        pixels.push({ x, y, color: this.getColorFromId(entry.color) });
        entry.lastAccess = now; // Batch update access time
      }
    }
    
    return pixels;
  }

  private evictOldest(): void {
    let oldestKey: bigint | null = null;
    let oldestTime = Date.now();
    
    // Evict multiple entries at once for better performance
    const toEvict: bigint[] = [];
    
    for (const [key, entry] of this.cache.entries()) {
      if (entry.lastAccess < oldestTime) {
        oldestTime = entry.lastAccess;
        oldestKey = key;
      }
      
      // Collect very old entries for batch eviction
      if (Date.now() - entry.lastAccess > 300000) { // 5 minutes
        toEvict.push(key);
      }
    }
    
    // Batch evict very old entries
    for (const key of toEvict) {
      this.cache.delete(key);
    }
    
    // If we still need space, evict the oldest
    if (this.cache.size >= this.maxSize && oldestKey !== null) {
      this.cache.delete(oldestKey);
    }
  }

  // Get memory usage info with color palette stats
  getMemoryInfo() {
    return {
      size: this.cache.size,
      maxSize: this.maxSize,
      usage: (this.cache.size / this.maxSize) * 100,
      colorPaletteSize: this.colorPalette.size,
      memoryEstimate: this.cache.size * 16 + this.colorPalette.size * 20 // rough estimate in bytes
    };
  }
}

// Optimized batch update system for WebSocket messages
export class PixelUpdateBatcher {
  private updates = new Map<bigint, string>();
  private batchTimer: number = 0;
  private onFlush: (updates: Map<bigint, string>) => void;
  private readonly BATCH_DELAY = 16; // ~60fps

  constructor(onFlush: (updates: Map<bigint, string>) => void) {
    this.onFlush = onFlush;
  }

  private packCoords(x: number, y: number): bigint {
    return (BigInt(x) << 32n) | BigInt(y >>> 0);
  }

  addUpdate(x: number, y: number, color: string): void {
    const key = this.packCoords(x, y);
    this.updates.set(key, color);
    
    if (!this.batchTimer) {
      this.batchTimer = window.setTimeout(() => {
        this.flushUpdates();
        this.batchTimer = 0;
      }, this.BATCH_DELAY);
    }
  }

  private flushUpdates(): void {
    if (this.updates.size > 0) {
      this.onFlush(new Map(this.updates));
      this.updates.clear();
    }
  }

  destroy(): void {
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = 0;
    }
    this.updates.clear();
  }
}

// Main PixelManager class
export class PixelManager {
  private cache: LRUPixelCache;
  private updateBatcher: PixelUpdateBatcher;
  private onPixelUpdate?: (pixels: Pixel[]) => void;

  constructor(maxCacheSize = 50000) {
    this.cache = new LRUPixelCache(maxCacheSize);
    this.updateBatcher = new PixelUpdateBatcher(this.handleBatchedUpdates.bind(this));
  }

  setPixel(x: number, y: number, color: string, fromWebSocket = false): void {
    const currentColor = this.cache.get(x, y);
    
    // Only update if color changed
    if (currentColor !== color) {
      this.cache.set(x, y, color);
      
      if (fromWebSocket) {
        // Batch WebSocket updates for better performance
        this.updateBatcher.addUpdate(x, y, color);
      } else {
        // Immediate update for user actions
        this.onPixelUpdate?.([{ x, y, color }]);
      }
    }
  }


  getPixel(x: number, y: number): string | undefined {
    return this.cache.get(x, y);
  }

  hasPixel(x: number, y: number): boolean {
    return this.cache.has(x, y);
  }

  deletePixel(x: number, y: number): boolean {
    let ok= this.cache.delete(x, y);
    if (ok) {
      this.onPixelUpdate?.([{ x, y, color: "transparent" }]);
    }
    return ok;
  }

  getPixelsInBounds(bounds: Bounds): Pixel[] {

    return this.cache.getPixelsInBounds(bounds);
  }

  clear(): void {
    this.cache.clear();
    this.onPixelUpdate?.([]);
  }

  getPixelCount(): number {
    return this.cache.size();
  }

  getMemoryInfo() {
    return this.cache.getMemoryInfo();
  }

  onPixelChange(callback: (pixels: Pixel[]) => void): void {
    this.onPixelUpdate = callback;
  }

  private handleBatchedUpdates(updates: Map<bigint, string>): void {
    const pixels: Pixel[] = [];
    
    for (const [packedKey, color] of updates.entries()) {
      const x = Number(packedKey >> 32n);
      const y = Number(packedKey & 0xFFFFFFFFn);
      pixels.push({ x, y, color });
    }
    
    this.onPixelUpdate?.(pixels);
  }

  destroy(): void {
    this.updateBatcher.destroy();
    this.cache.clear();
  }
}
