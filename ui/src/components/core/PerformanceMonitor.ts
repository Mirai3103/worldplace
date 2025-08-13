/**
 * Performance monitoring and metrics collection
 */
export interface PerformanceMetrics {
  fps: number;
  frameTime: number;
  memoryUsage: number;
  renderCalls: number;
  pixelUpdates: number;
  wsMessages: number;
  lastUpdate: number;
}

export interface MemoryInfo {
  usedJSHeapSize?: number;
  totalJSHeapSize?: number;
  jsHeapSizeLimit?: number;
}

export class PerformanceMonitor {
  private metrics: PerformanceMetrics;
  private frameCount = 0;
  private lastFrameTime = 0;
  private renderCallCount = 0;
  private pixelUpdateCount = 0;
  private wsMessageCount = 0;
  private lastResetTime = Date.now();
  
  private onUpdate?: (metrics: PerformanceMetrics) => void;
  private updateInterval: number;
  private isRunning = false;

  constructor(updateCallback?: (metrics: PerformanceMetrics) => void) {
    this.metrics = {
      fps: 0,
      frameTime: 0,
      memoryUsage: 0,
      renderCalls: 0,
      pixelUpdates: 0,
      wsMessages: 0,
      lastUpdate: Date.now()
    };
    
    this.onUpdate = updateCallback;
    this.updateInterval = 0;
  }

  start(): void {
    if (this.isRunning) return;
    
    this.isRunning = true;
    this.lastFrameTime = performance.now();
    this.updateFPS();
    
    // Update metrics every second
    this.updateInterval = setInterval(() => {
      this.updateMetrics();
    }, 1000);
  }

  stop(): void {
    if (!this.isRunning) return;
    
    this.isRunning = false;
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = 0;
    }
  }

  // Call this at the start of each frame
  startFrame(): number {
    return performance.now();
  }

  // Call this at the end of each frame
  endFrame(startTime: number): void {
    const frameTime = performance.now() - startTime;
    this.metrics.frameTime = frameTime;
    this.frameCount++;
  }

  // Track render operations
  recordRender(): void {
    this.renderCallCount++;
  }

  // Track pixel updates
  recordPixelUpdate(count = 1): void {
    this.pixelUpdateCount += count;
  }

  // Track WebSocket messages
  recordWebSocketMessage(): void {
    this.wsMessageCount++;
  }

  private updateFPS(): void {
    if (!this.isRunning) return;
    
    const now = performance.now();
    this.frameCount++;
    
    if (now - this.lastFrameTime >= 1000) {
      this.metrics.fps = Math.round((this.frameCount * 1000) / (now - this.lastFrameTime));
      this.frameCount = 0;
      this.lastFrameTime = now;
    }
    
    requestAnimationFrame(() => this.updateFPS());
  }

  private updateMetrics(): void {
    const now = Date.now();
    const timeDelta = (now - this.lastResetTime) / 1000;
    
    // Calculate rates per second
    this.metrics.renderCalls = Math.round(this.renderCallCount / timeDelta);
    this.metrics.pixelUpdates = Math.round(this.pixelUpdateCount / timeDelta);
    this.metrics.wsMessages = Math.round(this.wsMessageCount / timeDelta);
    
    // Get memory usage if available
    this.metrics.memoryUsage = this.getMemoryUsage();
    this.metrics.lastUpdate = now;
    
    // Reset counters
    this.renderCallCount = 0;
    this.pixelUpdateCount = 0;
    this.wsMessageCount = 0;
    this.lastResetTime = now;
    
    // Notify callback
    this.onUpdate?.(this.metrics);
  }

  private getMemoryUsage(): number {
    if (typeof performance !== 'undefined' && 'memory' in performance) {
      const memory = (performance as any).memory as MemoryInfo;
      return Math.round((memory.usedJSHeapSize || 0) / 1024 / 1024); // MB
    }
    return 0;
  }

  // Get current metrics
  getMetrics(): PerformanceMetrics {
    return { ...this.metrics };
  }

  // Check if performance is degraded
  isPerformanceDegraded(): boolean {
    return this.metrics.fps < 30 || this.metrics.frameTime > 33.33; // 30fps threshold
  }

  // Get performance warnings
  getWarnings(): string[] {
    const warnings: string[] = [];
    
    if (this.metrics.fps < 30) {
      warnings.push(`Low FPS: ${this.metrics.fps}`);
    }
    
    if (this.metrics.frameTime > 50) {
      warnings.push(`High frame time: ${this.metrics.frameTime.toFixed(1)}ms`);
    }
    
    if (this.metrics.memoryUsage > 100) {
      warnings.push(`High memory usage: ${this.metrics.memoryUsage}MB`);
    }
    
    if (this.metrics.renderCalls > 60) {
      warnings.push(`High render rate: ${this.metrics.renderCalls}/s`);
    }
    
    return warnings;
  }

  // Get performance summary
  getSummary(): string {
    const warnings = this.getWarnings();
    if (warnings.length === 0) {
      return "Performance: Good";
    }
    
    return `Performance Issues: ${warnings.join(', ')}`;
  }

  destroy(): void {
    this.stop();
    this.onUpdate = undefined;
  }
}

// Utility class for measuring specific operations
export class OperationTimer {
  private startTime: number;
  private name: string;

  constructor(name: string) {
    this.name = name;
    this.startTime = performance.now();
  }

  end(): number {
    const duration = performance.now() - this.startTime;
    console.log(`${this.name}: ${duration.toFixed(2)}ms`);
    return duration;
  }

  endIf(threshold: number): number {
    const duration = performance.now() - this.startTime;
    if (duration > threshold) {
      console.warn(`SLOW ${this.name}: ${duration.toFixed(2)}ms (threshold: ${threshold}ms)`);
    }
    return duration;
  }
}

// Global performance utilities
export const perf = {
  time: (name: string) => new OperationTimer(name),
  
  measure: <T>(name: string, fn: () => T): T => {
    const timer = new OperationTimer(name);
    const result = fn();
    timer.end();
    return result;
  },
  
  measureAsync: async <T>(name: string, fn: () => Promise<T>): Promise<T> => {
    const timer = new OperationTimer(name);
    const result = await fn();
    timer.end();
    return result;
  }
};
