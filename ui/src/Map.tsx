import { onCleanup, onMount, createSignal } from "solid-js";
import maplibregl from "maplibre-gl";
import * as pmtiles from "pmtiles";
import MapboxDraw from "maplibre-gl-draw";

const STORAGE_KEY = "my-map-drawings-v1"; // đổi nếu muốn reset schema

export default function Map() {
  let mapContainer!: HTMLDivElement;
  let map: maplibregl.Map | null = null;
  let draw: MapboxDraw | null = null;

  const [count, setCount] = createSignal(0); // số feature hiện có

  const saveToLocal = () => {
    if (!draw) return;
    const fc = draw.getAll(); // GeoJSON FeatureCollection
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fc));
    setCount(fc.features.length);
  };

  const loadFromLocal = () => {
    if (!draw) return;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    try {
      const fc = JSON.parse(raw);
      // Xóa cũ rồi add mới cho gọn
      const current = draw.getAll();
      if (current.features.length) {
        draw.delete(current.features.map(f => f.id as string));
      }
      if (fc?.features?.length) {
        draw.add(fc);
        setCount(fc.features.length);
      }
    } catch { /* ignore */ }
  };

  const clearAll = () => {
    if (!draw) return;
    const current = draw.getAll();
    if (current.features.length) {
      draw.delete(current.features.map(f => f.id as string));
    }
    localStorage.removeItem(STORAGE_KEY);
    setCount(0);
  };

  onMount(async () => {
    // (A) Free tier nhanh: MapTiler style
    const styleMapTiler = `https://api.maptiler.com/maps/bright/style.json?key=${import.meta.env.VITE_MAPTILER_KEY}`;

    // (B) Free thật sự: PMTiles (đặt file .pmtiles vào public/)
    const pmtilesURL = "/vietnam.pmtiles";
    const protocol = new pmtiles.Protocol();
    maplibregl.addProtocol("pmtiles", protocol.tile);

    const stylePMTiles: any = {
      version: 8,
      sources: { osm: { type: "vector", url: `pmtiles://${pmtilesURL}` } },
      layers: [
        { id: "landcover", type: "fill", source: "osm", "source-layer": "landcover",
          paint: { "fill-color": "#e8f0e6" } },
        { id: "water", type: "fill", source: "osm", "source-layer": "water",
          paint: { "fill-color": "#9bd3f7" } },
        { id: "roads", type: "line", source: "osm", "source-layer": "transportation",
          paint: {
            "line-color": ["match", ["get","class"], "motorway","#ff6600","primary","#ffaa00","#999"],
            "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.5, 15, 4]
          } },
        { id: "place", type: "symbol", source: "osm", "source-layer": "place",
          layout: {
            "text-field": ["coalesce", ["get","name:vi"], ["get","name"], ""],
            "text-size": ["interpolate", ["linear"], ["zoom"], 6, 10, 14, 16]
          },
          paint: { "text-halo-color":"#fff","text-halo-width":1 } }
      ]
    };

    const usePMTiles = false; // true nếu bạn không dùng key, muốn free thật sự

    map = new maplibregl.Map({
      container: mapContainer,
      style: usePMTiles ? stylePMTiles : styleMapTiler,
      center: [105.8342, 21.0278], // Hà Nội
      zoom: 12,
      hash: true
    });

    // Controls
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }));

    // Draw control (Point/Line/Polygon + Trash)
    draw = new MapboxDraw({
      displayControlsDefault: false,
      controls: { point: true, line_string: true, polygon: true, trash: true },
      defaultMode: "simple_select"
    });
    map.addControl(draw, "top-left");

    // Auto-load drawings từ localStorage khi map sẵn sàng
    map.on("load", () => {
      loadFromLocal();
      // Đếm ban đầu nếu có
      const fc = draw!.getAll();
      setCount(fc.features.length);
    });

    // Mỗi khi tạo/sửa/xoá thì lưu lại
    const handler = () => saveToLocal();
    map.on("draw.create", handler);
    map.on("draw.update", handler);
    map.on("draw.delete", handler);

    onCleanup(() => {
      if (map) {
        map.off("draw.create", handler);
        map.off("draw.update", handler);
        map.off("draw.delete", handler);
        map.remove();
      }
      map = null;
      draw = null;
    });
  });

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <div ref={mapContainer!} style={{ position: "absolute", inset: 0 }} />
      <div style={{
        position: "absolute", left: 12, bottom: 12,
        background: "rgba(255,255,255,.9)", padding: "8px 10px",
        borderRadius: "6px", display: "flex", gap: "8px",
        alignItems: "center", font: "12px/1.2 system-ui, sans-serif"
      }}>
        <button onClick={saveToLocal}>Save</button>
        <button onClick={loadFromLocal}>Load</button>
        <button onClick={clearAll}>Clear</button>
        <span>Features: {count()}</span>
      </div>
    </div>
  );
}
