import { 
  createSignal, 
  onMount, 
  onCleanup, 
  createEffect, 
  createMemo,
  batch,
  untrack
} from "solid-js";
import "maplibre-gl/dist/maplibre-gl.css";
// Core modules
import { PixelManager, type Pixel } from "./core/PixelManager";
import { MapRenderer } from "./core/MapRenderer";

// UI components
import { Paintbrush, X, Droplet } from "lucide-solid";

// External services
import { createWebSocket } from "../websocket/client";
import { worldPlaceAPI, WorldPlaceAPI } from "../api/client";
import type { PixelUpdateData, CanvasData } from "../websocket/types";
import { DaisyToast } from "../lib/toast";
import { MapStorageService, type MapPosition } from "../utils/mapStorage";

export type { Pixel };

type Props = {
  pixelAreaM2?: number;
  defaultView?: { lng: number; lat: number; zoom: number };
  onPlacePixel?: (pixels: Pixel[]) => void;
  onErasePixel?: (ix: number, iy: number) => void;
};
const COMMON_COLORS = [
  "#000000",
  "#3C3C3C",
  "#787878",
  "#D2D2D2",
  "#FFFFFF",
  "#600018",
  "#ED1C24",
  "#FF7F27",
  "#F6AA09",
  "#F9DD3B",
  "#FFFACE",
  "#0EB968",
  "#13E67B",
  "#87FF5E",
  "#0C816E",
  "#10AEA6",
  "#13E1BE",
  "#28509E",
  "#4093E4",
  "#60F7F2",
  "#6B50F6",
  "#99B1FB",
  "#780C99",
  "#AA38B9",
  "#E04FD6",
  "#F48FB1",
  "#6D4C41",
  "#A47539",
  "#F4A261",
];

export default function WorldPlaceGL(props: Props) {
  // UI State
  const [drawEnabled, setDrawEnabled] = createSignal(false);
  const [color, setColor] = createSignal("#000000");
  const [wsConnected, setWsConnected] = createSignal(false);
  const [paintOpen, setPaintOpen] = createSignal(false);
  const [totalPendingCount, setTotalPendingCount] = createSignal(0);

  
  // Use Map/Set for better performance than string keys
  const pending = new Map<bigint, { x: number; y: number; color: string }>();
  const pendingDeletes = new Set<bigint>();
  
 
  
 
  // Batched UI state updates for better performance
  const openPaintPanel = () => {
    batch(() => {
      setPaintOpen(true);
      setDrawEnabled(true);
    });
  };
  
  const closePaintPanel = () => {
    batch(() => {
      setPaintOpen(false);
      setDrawEnabled(false);
      pending.values().forEach((p) => {
        pixelManager.deletePixel(p.x, p.y);
      });
      pending.clear();
      pendingDeletes.clear();
      setTotalPendingCount(0);
    });
  };

  const pickColor = (c: string) => {
    batch(() => {
      setColor(c);
      setDrawEnabled(true); // auto enable drawing
    });
  };

  // Configuration with better defaults
  const PIXEL_AREA_M2 = props.pixelAreaM2 ?? 40_000;
  const RENDER_DEBOUNCE_MS = 16; // ~60fps
  const PAINT_DISTANCE_THRESHOLD = 0.0001;

  // Core instances
  let pixelManager: PixelManager;
  let mapRenderer: MapRenderer;

  // WebSocket integration
  const useSSL = import.meta.env.VITE_USE_SSL == "true";
  const host = import.meta.env.VITE_BACKEND_HOST || "localhost:8080";
  const wsClient = createWebSocket({
    url: `${useSSL ? "wss" : "ws"}://${host}/ws`,
    reconnectInterval: 3000,
    maxReconnectAttempts: 5,
    pingInterval: 30000,
  });

  // Map refs
  let mapEl!: HTMLDivElement;
  let maplibregl: any;
  let map: any;

  // Optimized interaction state
  let draggingStroke = false;
  let lastDragPoint: { lng: number; lat: number } | null = null;
  
  // Performance monitoring state
  let lastFpsUpdate = performance.now();

  // Viewport subscription
  let currentSubscription: {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
  } | null = null;

  // Initialize core systems
  function initializeCoreComponents() {
    // Initialize pixel manager
    pixelManager = new PixelManager(50000); // 50k pixel cache
    pixelManager.onPixelChange((pixels) => {
      scheduleRender();
      props.onPlacePixel?.(pixels);
    });


    // Initialize map renderer after map is ready
    if (map) {
      mapRenderer = new MapRenderer(map, mapEl, {
        pixelAreaM2: PIXEL_AREA_M2,
        canvasThreshold: {
          zoom: 16,
          pixelCount: 2000,
        },
      });
    }
  }

  // Optimized pixel display with render batching
  const updatePixelDisplay = (() => {
    let lastRenderCount = 0;
    
    return (pixels: Pixel[]) => {
      if (!mapRenderer) return;
      
      // Skip render if no pixels changed
      if (pixels.length === lastRenderCount && pixels.length === 0) return;
      lastRenderCount = pixels.length;

      mapRenderer.render(pixels);

    };
  })();

  // Handle painting with optimized throttling
  const paintAtLngLat = (() => {
    let lastPaintTime = 0;
    const THROTTLE = 33; // ~30fps for painting
    
    return (lng: number, lat: number, col: string) => {
      const now = performance.now();
      if (now - lastPaintTime < THROTTLE) return;
      lastPaintTime = now;

      const coords = mapRenderer.lngLatToPixelCoords(lng, lat);
      paintAtIndex(coords.x, coords.y, col);
    };
  })();

  const commitChanges = () => {
    if (!wsClient.isConnected()) {
      DaisyToast.error("Not connected", "Cannot commit while WebSocket is offline");
      return;
    }
    
    const updates = Array.from(pending.values());
 
    if (totalPendingCount() === 0) {
      DaisyToast.info("No changes", "No pixels to send");
      return;
    }

    // Use bulk operations for better performance
    if (updates.length > 0) {
      wsClient.ws.bulkPlacePixels(updates.map(u => ({
        x: u.x,
        y: u.y,
        color: WorldPlaceAPI.hexToRgb(u.color)
      })));
    }

    const total = totalPendingCount();
    
    // Batch clear operations
    batch(() => {
      pending.clear();
      pendingDeletes.clear();
      setTotalPendingCount(0);
    });
    
    DaisyToast.success("Committed", `Sent ${total} changes to server`);
  };

  // Helper for coordinate packing
  const packCoords = (x: number, y: number): bigint => 
    (BigInt(x) << 32n) | BigInt(y >>> 0);
  
  function paintAtIndex(ix: number, iy: number, col: string) {
    const currentColor = pixelManager.getPixel(ix, iy);

    if (currentColor === col) return;

    pixelManager.setPixel(ix, iy, col);
    const key = packCoords(ix, iy);
    
    // Batch state updates
    batch(() => {
      pending.set(key, { x: ix, y: iy, color: col });
      pendingDeletes.delete(key); // remove from delete queue if was marked for deletion
      setTotalPendingCount(pending.size + pendingDeletes.size);
    });

    scheduleRender();
  }

  // Optimized render scheduling with debouncing
  let renderTimer = 0;
  const scheduleRender = (() => {
    let isScheduled = false;
    
    return () => {
      if (isScheduled) return;
      isScheduled = true;

      renderTimer = requestAnimationFrame(() => {
        const bounds = mapRenderer?.getVisibleBounds();
        if (bounds) {
          const visiblePixels = pixelManager.getPixelsInBounds(bounds);
          updatePixelDisplay(visiblePixels);
        }
        isScheduled = false;
        renderTimer = 0;
      });
    };
  })();

  // Optimized WebSocket event handlers
  const handlePixelUpdate = (update: PixelUpdateData) => {
    const colorHex = WorldPlaceAPI.rgbToHex(update.color);
    pixelManager.setPixel(update.x, update.y, colorHex, true); // fromWebSocket = true

    scheduleRender(); // Ensure visual update
  };
  const handleCanvasData = (data: CanvasData) => {
    // Performance optimization: batch operations
    
    // 1) Fast clear: only clear pixels in bounds
    const bounds = {
      minIx: data.x_min,
      maxIx: data.x_max,
      minIy: data.y_min,
      maxIy: data.y_max,
    };
  
    const existing = pixelManager.getPixelsInBounds(bounds);
    for (const p of existing) {
      pixelManager.deletePixel(p.x, p.y);
    }
  
    // 2) Batch add new pixels with optimized color conversion
    for (const pixel of data.pixels) {
      const colorHex = WorldPlaceAPI.rgbToHex(pixel.color);
      pixelManager.setPixel(pixel.x, pixel.y, colorHex, true);
      // remove from pending if it exists
      pending.delete(packCoords(pixel.x, pixel.y));
      pendingDeletes.delete(packCoords(pixel.x, pixel.y));
    }
    // recover pending pixels
    pending.values().forEach((p) => {
      pixelManager.setPixel(p.x, p.y, p.color, false);
    });

    setTotalPendingCount(pending.size + pendingDeletes.size);
  
    
  
    
    scheduleRender();
  };
  

  // Viewport subscription management
  const subscribeToViewport = () => {
    if (!wsClient.isConnected() || !mapRenderer) return;

    const bounds = mapRenderer.getVisibleBounds();
    if (!bounds) return;

    // Unsubscribe from previous area
    if (currentSubscription) {
      wsClient.ws.unsubscribeFromArea(
        currentSubscription.xMin,
        currentSubscription.xMax,
        currentSubscription.yMin,
        currentSubscription.yMax
      );
    }

    // Subscribe to new area
    wsClient.subscribeToArea(
      bounds.minIx,
      bounds.maxIx,
      bounds.minIy,
      bounds.maxIy
    );
    wsClient.requestCanvasData(
      bounds.minIx,
      bounds.maxIx,
      bounds.minIy,
      bounds.maxIy
    );

    currentSubscription = {
      xMin: bounds.minIx,
      xMax: bounds.maxIx,
      yMin: bounds.minIy,
      yMax: bounds.maxIy,
    };

    console.log(
      `Subscribed to area: (${bounds.minIx}, ${bounds.minIy}) to (${bounds.maxIx}, ${bounds.maxIy})`
    );
  };

  // Optimized stats update helper with reduced object allocation

  // Setup WebSocket handlers
  wsClient.ws.onPixelUpdate = handlePixelUpdate;
  wsClient.ws.onCanvasData = handleCanvasData;
  wsClient.ws.onError = (error) => {
    DaisyToast.error("WebSocket error", error.message, {
      duration: 3000,
    });
  };
  wsClient.ws.onConnectionInfo = (info) => {
    console.log("WebSocket connected:", info);
    setWsConnected(true);
    DaisyToast.info(
      "WebSocket connected",
      `WebSocket connected with client ID ${info.client_id}`,
      {
        duration: 3000,
      }
    );
  };


  onMount(async () => {
    const ml = await import("maplibre-gl");
    maplibregl = (ml as any).default ?? ml;

    // Try to restore saved position, fallback to props or defaults
    const savedPosition = MapStorageService.restorePosition();
    const initialPosition = savedPosition || {
      lng: props.defaultView?.lng ?? 0,
      lat: props.defaultView?.lat ?? 20,
      zoom: props.defaultView?.zoom ?? 4
    };

    map = new maplibregl.Map({
      container: mapEl,
      style: "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",
      center: [initialPosition.lng, initialPosition.lat],
      zoom: initialPosition.zoom,
      maxZoom: 20,
      antialias: true,
    });

    map.addControl(
      new maplibregl.NavigationControl({ visualizePitch: false }),
      "top-right"
    );

    map.on("style.load", () => {
      // Hide labels
      for (const layer of map.getStyle().layers) {
        if (layer.type === "symbol") {
          map.setLayoutProperty(layer.id, "visibility", "none");
        }
      }

      // Initialize core components after map is ready
      initializeCoreComponents();

      // Initial render
      scheduleRender();
    });

    // Position saving with debouncing
    let savePositionTimer: number;
    const saveCurrentPosition = (() => {
      let isSaving = false;
      
      return () => {
        if (isSaving) return;
        isSaving = true;
        
        clearTimeout(savePositionTimer);
        savePositionTimer = setTimeout(() => {
          const center = map.getCenter();
          const zoom = map.getZoom();
          
          MapStorageService.savePosition({
            lng: center.lng,
            lat: center.lat,
            zoom: zoom
          });
          
          isSaving = false;
        }, 1000); // Save after 1 second of inactivity
      };
    })();

    // Optimized map event handlers with throttling
    let zoomTimer = 0;
    const handleZoom = () => {
      if (zoomTimer) return;
      
      zoomTimer = requestAnimationFrame(() => {
        scheduleRender();
        saveCurrentPosition(); // Save position on zoom
        zoomTimer = 0;
      });
    };
    
    let moveTimer = 0;
    const handleMove = () => {
      if (moveTimer) return;
      
      moveTimer = requestAnimationFrame(() => {
        scheduleRender();
        saveCurrentPosition(); // Save position on move
        moveTimer = 0;
      });
    };

    map.on("zoom", handleZoom);
    map.on("move", handleMove);

    // Optimized mouse interactions with better event handling
    const handleMouseDown = (e: any) => {
      if (!drawEnabled()) return;
      draggingStroke = true;
      lastDragPoint = e.lngLat;

      paintAtLngLat(e.lngLat.lng, e.lngLat.lat, color());
    };
    
    const handleMouseMove = (e: any) => {
      if (!drawEnabled() || !draggingStroke) return;

      // Optimized distance-based throttling
      if (lastDragPoint) {
        const dx = e.lngLat.lng - lastDragPoint.lng;
        const dy = e.lngLat.lat - lastDragPoint.lat;
        const distanceSquared = dx * dx + dy * dy; // avoid sqrt for performance

        const zoom = map.getZoom();
        const thresholdSquared = zoom > 10 ? PAINT_DISTANCE_THRESHOLD * PAINT_DISTANCE_THRESHOLD : (PAINT_DISTANCE_THRESHOLD * 10) * (PAINT_DISTANCE_THRESHOLD * 10); // squared threshold
        if (distanceSquared < thresholdSquared) return;
      }

      lastDragPoint = e.lngLat;
      paintAtLngLat(e.lngLat.lng, e.lngLat.lat, color());
    };

    map.on("mousedown", handleMouseDown);
    map.on("mousemove", handleMouseMove);

    const stopDragging = () => {
      draggingStroke = false;
      lastDragPoint = null;
    };

    // Use passive listeners for better performance
    window.addEventListener("mouseup", stopDragging, { passive: true });

    // Optimized touch events with better performance
    const handleTouchStart = (e: any) => {
      if (!drawEnabled()) return;
      e.preventDefault(); // Prevent scrolling during drawing
      draggingStroke = true;
      const p = e.lngLat || e.points?.[0]?.lngLat;
      if (!p) return;

      paintAtLngLat(p.lng, p.lat, color());
    };
    
    const handleTouchMove = (e: any) => {
      if (!drawEnabled() || !draggingStroke) return;
      e.preventDefault(); // Prevent scrolling during drawing
      const p = e.lngLat || e.points?.[0]?.lngLat;
      if (!p) return;

      paintAtLngLat(p.lng, p.lat, color());
    };

    map.on("touchstart", handleTouchStart);
    map.on("touchmove", handleTouchMove);
    map.on("touchend", stopDragging);

    // Optimized keyboard shortcuts
    const handleKeyDown = (ev: KeyboardEvent) => {
      // Prevent shortcuts if user is typing in an input
      if (ev.target instanceof HTMLInputElement || 
          ev.target instanceof HTMLTextAreaElement) return;
          
      switch (ev.key.toLowerCase()) {
        case 'd':
          ev.preventDefault();
          setDrawEnabled(!drawEnabled());
          break;
        case 'c':
          if (!ev.ctrlKey && !ev.metaKey) {
            ev.preventDefault();
            pixelManager?.clear();
          }
          break;
        case 'enter':
          if (totalPendingCount() > 0) {
            ev.preventDefault();
            commitChanges();
          }
          break;
      }
    };

    document.addEventListener("keydown", handleKeyDown, { passive: false });

    // Connect WebSocket after map is ready
    setTimeout(() => {
      wsClient.connect();
    }, 1000);

    // Optimized viewport change handling with debouncing
    let subscribeTimer: number;
    const handleViewportChange = (() => {
      let isThrottled = false;
      
      return () => {
        if (isThrottled) return;
        isThrottled = true;
        
        clearTimeout(subscribeTimer);
        subscribeTimer = setTimeout(() => {
          subscribeToViewport();
          isThrottled = false;
        }, 500); // Reduced delay for better responsiveness
        
        // Save position on viewport change
        saveCurrentPosition();
      };
    })();

    map.on("moveend", handleViewportChange);
    map.on("zoomend", handleViewportChange);

    // Initial subscription when WebSocket connects
    createEffect(() => {
      if (wsClient.isConnected()) {
        setTimeout(subscribeToViewport, 500);
      }
    });



    onCleanup(() => {
      // Cancel any pending operations
      if (renderTimer) cancelAnimationFrame(renderTimer);
      clearTimeout(subscribeTimer);
      clearTimeout(savePositionTimer);
      
      // Remove event listeners
      window.removeEventListener("mouseup", stopDragging);
      document.removeEventListener("keydown", handleKeyDown);
      
      // Remove map event listeners
      map?.off?.("mousedown", handleMouseDown);
      map?.off?.("mousemove", handleMouseMove);
      map?.off?.("touchstart", handleTouchStart);
      map?.off?.("touchmove", handleTouchMove);
      map?.off?.("touchend", stopDragging);
      map?.off?.("moveend", handleViewportChange);
      map?.off?.("zoomend", handleViewportChange);
      map?.off?.("zoom", handleZoom);
      map?.off?.("move", handleMove);
      
      // Cancel any pending timers
      if (zoomTimer) cancelAnimationFrame(zoomTimer);
      if (moveTimer) cancelAnimationFrame(moveTimer);

      // Cleanup core components
      pixelManager?.destroy();
      mapRenderer?.destroy();

      // Cleanup map and WebSocket
      map?.remove?.();
      wsClient.disconnect();
      
      // Clear pending operations
      pending.clear();
      pendingDeletes.clear();
      setTotalPendingCount(0);
    });
  });

  // Global debug functions
  (window as any).paintAtIndex = paintAtIndex;
  (window as any).commitChanges = commitChanges;
  (window as any).clearAllPixels = () => {
    pixelManager?.clear();
  };
  (window as any).connectWebSocket = () => wsClient.connect();
  (window as any).disconnectWebSocket = () => wsClient.disconnect();
  // end global debug functions

  // Optimized cursor effect with untracked map access
  createEffect(() => {
    const isDrawEnabled = drawEnabled();
    
    untrack(() => {
      if (!map) return;
      
      const canvas = map.getCanvas();
      canvas.style.cursor = isDrawEnabled ? "crosshair" : "default";
      
      if (isDrawEnabled) {
        map.dragPan.disable();
        map.doubleClickZoom.disable();
        map.touchZoomRotate.disable();
      } else {
        map.dragPan.enable();
        map.doubleClickZoom.enable();
        map.touchZoomRotate.enable();
      }
    });
  });
  // Removed debug log for production performance
  return (
    <div class="h-full relative">
      {/* Floating Paint button (bottom-center) */}
      <div class="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center">
        <button
          class="pointer-events-auto btn btn-primary gap-2 rounded-full shadow-lg"
          onClick={openPaintPanel}
        >
          <Paintbrush class="size-4" />
          Paint
        </button>
      </div>

      {/* Bottom sheet panel */}
      <div
        class={`fixed inset-x-0 bottom-0 z-40 transition-transform duration-200 ${
          paintOpen() ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div class="mx-auto mb-safe w-full max-w-5xl rounded-t-2xl border border-base-200 bg-base-100/95 backdrop-blur p-4 shadow-2xl">
          {/* Header */}
          <div class="mb-3 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <Paintbrush class="size-4 opacity-70" />
              <span class="font-semibold">Paint pixel</span>
            </div>
            <button class="btn btn-ghost btn-sm" onClick={closePaintPanel}>
              <X class="size-4" />
            </button>
          </div>

          {/* Color input row */}
          <div class="mb-3 flex items-center gap-3">
            <label class="flex items-center gap-2">
              <Droplet class="size-4 opacity-70" />
              <span class="text-sm opacity-70">Custom</span>
            </label>
            <input
              type="color"
              value={color()}
              onInput={(e: any) => setColor(e.currentTarget.value)}
              class="h-8 w-12 cursor-pointer rounded-md border border-base-300 bg-base-200"
            />
            <div class="badge">{color()}</div>
            <button
              class={`btn btn-sm ml-auto ${
                totalPendingCount() > 0 ? 'btn-primary' : 'btn-disabled'
              }`}
              onClick={commitChanges}
              disabled={totalPendingCount() === 0}
            >
              Commit ({totalPendingCount()})
            </button>
          </div>

          {/* Popular palette */}
          <div class="grid grid-cols-12 gap-2 sm:grid-cols-16 md:grid-cols-24">
            {COMMON_COLORS.map((c) => (
              <button
                title={c}
                class={`aspect-square rounded-xl ring-offset-2 transition
                  ${
                    color() === c
                      ? "ring-2 ring-primary"
                      : "ring-1 ring-base-300"
                  }`}
                style={{ background: c }}
                onClick={() => pickColor(c)}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Map container */}
      <div ref={mapEl} class="h-screen w-screen" />
    </div>
  );
}
