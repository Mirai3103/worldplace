/**
 * Optimized map rendering with hybrid vector/canvas approach
 */
import type { Pixel, Bounds } from './PixelManager';

export interface MapRendererConfig {
  pixelAreaM2: number;
  canvasThreshold: {
    zoom: number;
    pixelCount: number;
  };
}

// Object pool for GeoJSON features
class FeaturePool {
  private pool: any[] = [];
  private maxSize: number;

  constructor(maxSize = 1000) {
    this.maxSize = maxSize;
  }

  get(): any {
    const feature = this.pool.pop() || {
      type: "Feature",
      properties: { color: "" },
      geometry: { type: "Polygon", coordinates: [[]] },
    };
    return feature;
  }

  return(feature: any): void {
    if (this.pool.length < this.maxSize) {
      // Reset feature properties
      feature.properties.color = "";
      feature.geometry.coordinates = [[]];
      this.pool.push(feature);
    }
  }

  clear(): void {
    this.pool.length = 0;
  }

  size(): number {
    return this.pool.length;
  }
}

// Web Mercator projection utilities
export class ProjectionUtils {
  private static readonly R = 6378137;

  static deg2rad(d: number): number {
    return (d * Math.PI) / 180;
  }

  static rad2deg(r: number): number {
    return (r * 180) / Math.PI;
  }

  static lngLatToMeters(lng: number, lat: number): { x: number; y: number } {
    const x = ProjectionUtils.R * ProjectionUtils.deg2rad(lng);
    const y = ProjectionUtils.R * Math.log(Math.tan(Math.PI / 4 + ProjectionUtils.deg2rad(lat) / 2));
    return { x, y };
  }

  static metersToLngLat(x: number, y: number): { lng: number; lat: number } {
    const lng = ProjectionUtils.rad2deg(x / ProjectionUtils.R);
    const lat = ProjectionUtils.rad2deg(2 * Math.atan(Math.exp(y / ProjectionUtils.R)) - Math.PI / 2);
    return { lng, lat };
  }
}

// Main MapRenderer class
export class MapRenderer {
  private map: any;
  private canvas: HTMLCanvasElement;
  private canvasCtx: CanvasRenderingContext2D;
  private config: MapRendererConfig;
  private featurePool: FeaturePool;
  private useCanvasMode = false;
  private fc = { type: "FeatureCollection", features: [] as any[] };
  
  private readonly SRC_ID = "pixels";
  private readonly LYR_ID = "pixels-fill";
  private readonly SIDE_M: number;

  constructor(map: any, mapContainer: HTMLElement, config: MapRendererConfig) {
    this.map = map;
    this.config = config;
    this.SIDE_M = Math.sqrt(config.pixelAreaM2);
    this.featurePool = new FeaturePool();
    
    this.initCanvasOverlay(mapContainer);
    this.setupMapLayers();
    this.setupEventHandlers();
  }

  private initCanvasOverlay(container: HTMLElement): void {
    this.canvas = document.createElement('canvas');
    this.canvas.style.position = 'absolute';
    this.canvas.style.top = '0';
    this.canvas.style.left = '0';
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.zIndex = '10';
    this.canvas.style.display = 'none';
    
    this.canvasCtx = this.canvas.getContext('2d')!;
    container.appendChild(this.canvas);
    
    this.resizeCanvas();
  }

  private resizeCanvas(): void {
    const container = this.map.getContainer();
    const dpr = window.devicePixelRatio;
    
    this.canvas.width = container.offsetWidth * dpr;
    this.canvas.height = container.offsetHeight * dpr;
    this.canvas.style.width = container.offsetWidth + 'px';
    this.canvas.style.height = container.offsetHeight + 'px';
    
    this.canvasCtx.scale(dpr, dpr);
  }

  private setupMapLayers(): void {
    if (!this.map.getSource(this.SRC_ID)) {
      this.map.addSource(this.SRC_ID, {
        type: "geojson",
        data: this.fc,
        buffer: 128,
        tolerance: 0.5,
      });
    }

    if (!this.map.getLayer(this.LYR_ID)) {
      this.map.addLayer({
        id: this.LYR_ID,
        type: "fill",
        source: this.SRC_ID,
        paint: {
          "fill-color": ["get", "color"],
          "fill-opacity": 1,
          "fill-antialias": true,
        },
      });
    }
  }

  private setupEventHandlers(): void {
    this.map.on('resize', () => this.resizeCanvas());
    
    this.map.on('zoom', () => {
      const zoom = this.map.getZoom();
      const pixelCount = this.fc.features.length;
      
      const shouldUseCanvas = zoom > this.config.canvasThreshold.zoom && 
                             pixelCount > this.config.canvasThreshold.pixelCount;
      
      if (shouldUseCanvas !== this.useCanvasMode) {
        this.switchRenderingMode(shouldUseCanvas);
      }
    });

    this.map.on('move', () => {
      if (this.useCanvasMode) {
        requestAnimationFrame(() => this.renderCanvas());
      }
    });
  }

  private switchRenderingMode(useCanvas: boolean): void {
    this.useCanvasMode = useCanvas;
    
    if (useCanvas) {
      this.map.setLayoutProperty(this.LYR_ID, "visibility", "none");
      this.canvas.style.display = 'block';
      this.renderCanvas();
    } else {
      this.map.setLayoutProperty(this.LYR_ID, "visibility", "visible");
      this.canvas.style.display = 'none';
    }
    
    console.log(`Switched to ${useCanvas ? 'Canvas' : 'Vector'} mode at zoom ${this.map.getZoom().toFixed(1)}`);
  }

  getVisibleBounds(): Bounds | null {
    if (!this.map) return null;
    
    const bounds = this.map.getBounds();
    const zoom = this.map.getZoom();
    
    // Generous padding for better visibility
    const basePadding = zoom < 8 ? 2.0 : (zoom < 12 ? 1.0 : 0.5);
    
    const sw = ProjectionUtils.lngLatToMeters(bounds.getWest(), bounds.getSouth());
    const ne = ProjectionUtils.lngLatToMeters(bounds.getEast(), bounds.getNorth());
    
    const paddingX = (ne.x - sw.x) * basePadding;
    const paddingY = (ne.y - sw.y) * basePadding;
    
    return {
      minIx: this.meterToIndex(sw.x - paddingX),
      maxIx: this.meterToIndex(ne.x + paddingX),
      minIy: this.meterToIndex(sw.y - paddingY),
      maxIy: this.meterToIndex(ne.y + paddingY),
    };
  }

  private meterToIndex(m: number): number {
    return Math.floor(m / this.SIDE_M);
  }

  private indexToMeter(i: number): number {
    return i * this.SIDE_M;
  }

  private createPixelGeometry(x: number, y: number): number[][] {
    const x0 = this.indexToMeter(x);
    const y0 = this.indexToMeter(y);
    const x1 = x0 + this.SIDE_M;
    const y1 = y0 + this.SIDE_M;
    
    const sw = ProjectionUtils.metersToLngLat(x0, y0);
    const ne = ProjectionUtils.metersToLngLat(x1, y1);
    
    return [
      [sw.lng, sw.lat],
      [ne.lng, sw.lat],
      [ne.lng, ne.lat],
      [sw.lng, ne.lat],
      [sw.lng, sw.lat],
    ];
  }

  render(pixels: Pixel[]): void {
    const startTime = performance.now();
    
    if (this.useCanvasMode) {
      this.renderCanvas(pixels);
    } else {
      this.renderVector(pixels);
    }
    
    const endTime = performance.now();
    console.log(`Render: ${pixels.length} pixels, ${(endTime - startTime).toFixed(2)}ms, ${this.useCanvasMode ? 'Canvas' : 'Vector'} mode`);
  }

  private renderVector(pixels: Pixel[]): void {
    // Return old features to pool
    this.fc.features.forEach(feature => this.featurePool.return(feature));
    this.fc.features = [];
    
    // Create new features
    for (const pixel of pixels) {
      const feature = this.featurePool.get();
      feature.properties.color = pixel.color;
      feature.geometry.coordinates = [this.createPixelGeometry(pixel.x, pixel.y)];
      this.fc.features.push(feature);
    }
    
    // Update map source
    const src = this.map.getSource(this.SRC_ID);
    if (src) {
      src.setData(this.fc);
    }
  }

  private renderCanvas(pixels?: Pixel[]): void {
    if (!this.canvas || !this.canvasCtx) return;
    
    const dpr = window.devicePixelRatio;
    this.canvasCtx.clearRect(0, 0, this.canvas.width / dpr, this.canvas.height / dpr);
    
    const bounds = this.getVisibleBounds();
    if (!bounds) return;
    
    const pixelsToRender = pixels || this.fc.features.map(f => ({
      x: 0, y: 0, color: f.properties.color // This would need actual pixel data
    }));
    
    for (const pixel of pixelsToRender) {
      if (pixel.x < bounds.minIx || pixel.x > bounds.maxIx ||
          pixel.y < bounds.minIy || pixel.y > bounds.maxIy) continue;
      
      this.renderPixelOnCanvas(pixel);
    }
  }

  private renderPixelOnCanvas(pixel: Pixel): void {
    const x0 = this.indexToMeter(pixel.x);
    const y0 = this.indexToMeter(pixel.y);
    const x1 = x0 + this.SIDE_M;
    const y1 = y0 + this.SIDE_M;
    
    const sw = ProjectionUtils.metersToLngLat(x0, y0);
    const ne = ProjectionUtils.metersToLngLat(x1, y1);
    
    const topLeft = this.map.project([sw.lng, ne.lat]);
    const bottomRight = this.map.project([ne.lng, sw.lat]);
    
    const width = bottomRight.x - topLeft.x;
    const height = bottomRight.y - topLeft.y;
    
    // Don't render if too small
    if (width < 0.5 || height < 0.5) return;
    
    this.canvasCtx.fillStyle = pixel.color;
    this.canvasCtx.fillRect(topLeft.x, topLeft.y, width, height);
  }

  // Convert lng/lat to pixel coordinates
  lngLatToPixelCoords(lng: number, lat: number): { x: number; y: number } {
    const meters = ProjectionUtils.lngLatToMeters(lng, lat);
    return {
      x: this.meterToIndex(meters.x),
      y: this.meterToIndex(meters.y)
    };
  }

  getMemoryInfo() {
    return {
      featurePoolSize: this.featurePool.size(),
      activeFeatures: this.fc.features.length,
      renderMode: this.useCanvasMode ? 'canvas' : 'vector'
    };
  }

  destroy(): void {
    this.featurePool.clear();
    this.fc.features = [];
    
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
  }
}
