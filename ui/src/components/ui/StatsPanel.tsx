export interface StatsData {
  fps: number;
  pixelCount: number;
  zoom: number;
  renderMode: string;
  visiblePixels: number;
  wsConnected: boolean;
  clientId: string;
  serverStats?: {
    total_pixels?: number;
    active_connections?: number;
    latency?: number;
  };
  memoryInfo?: {
    pixelCache: {
      size: number;
      maxSize: number;
      usage: number;
    };
    renderer: {
      featurePoolSize: number;
      activeFeatures: number;
    };
  };
}

export interface StatsPanelProps {
  stats: StatsData;
}

function StatCard(props: { title: string; color: string; children: any }) {
  return (
    <div class="mb-4 last:mb-0">
      <div
        class={`text-xs font-bold mb-2 ${props.color} flex items-center gap-2`}
      >
        {props.title}
      </div>
      <div class="space-y-1">{props.children}</div>
    </div>
  );
}

function StatRow(props: {
  label: string;
  value: string | number;
  color?: string;
}) {
  return (
    <div class="flex justify-between items-center text-xs">
      <span class="text-base-content/70">{props.label}:</span>
      <span
        class={`font-mono font-semibold ${props.color || "text-base-content"}`}
      >
        {props.value}
      </span>
    </div>
  );
}

export default function StatsPanel(props: StatsPanelProps) {
  const getFpsColor = () => {
    if (props.stats.fps >= 60) return "text-success";
    if (props.stats.fps >= 30) return "text-warning";
    return "text-error";
  };

  const getLatencyColor = () => {
    const latency = props.stats.serverStats?.latency || 0;
    if (latency <= 50) return "text-success";
    if (latency <= 100) return "text-warning";
    return "text-error";
  };

  return (
    <div class="fixed top-4 left-4 z-50 bg-base-300/95 backdrop-blur-lg rounded-2xl shadow-2xl border border-base-content/10 min-w-48 max-w-64">
      <div class="p-4 collapse collapse-arrow ">
        <input type="radio" name="my-accordion-2" />
        {/* Header */}
        <div class="flex collapse-title  items-center gap-2 mb-4 pb-2 border-b border-base-content/10">
          <span class="text-lg">📊</span>
          <h3 class="text-sm font-bold text-base-content">System Stats</h3>
        </div>
        <div class="collapse-content">
          {/* Performance Metrics */}
          <StatCard title="⚡ Performance" color="text-success">
            <StatRow
              label="FPS"
              value={props.stats.fps}
              color={getFpsColor()}
            />
            <StatRow label="Zoom" value={props.stats.zoom.toFixed(1)} />
            <StatRow label="Mode" value={props.stats.renderMode} />
          </StatCard>

          {/* Pixel Metrics */}
          <StatCard title="🎨 Pixels" color="text-info">
            <StatRow
              label="Total"
              value={props.stats.pixelCount.toLocaleString()}
            />
            <StatRow
              label="Visible"
              value={props.stats.visiblePixels.toLocaleString()}
            />
          </StatCard>

          {/* Connection Status */}
          <StatCard title="🌐 Connection" color="text-warning">
            <div class="flex justify-between items-center text-xs">
              <span class="text-base-content/70">Status:</span>
              <div class="flex items-center gap-2">
                <div
                  class={`w-2 h-2 rounded-full ${
                    props.stats.wsConnected
                      ? "bg-success animate-pulse"
                      : "bg-error"
                  }`}
                ></div>
                <span
                  class={`font-mono font-semibold ${
                    props.stats.wsConnected ? "text-success" : "text-error"
                  }`}
                >
                  {props.stats.wsConnected ? "Online" : "Offline"}
                </span>
              </div>
            </div>
            <StatRow
              label="Client"
              value={props.stats.clientId.slice(0, 8) || "N/A"}
            />
          </StatCard>

          {/* Server Stats */}
          {props.stats.serverStats && (
            <StatCard title="🖥️ Server" color="text-secondary">
              <StatRow
                label="Pixels"
                value={
                  props.stats.serverStats.total_pixels?.toLocaleString() || 0
                }
              />
              <StatRow
                label="Connections"
                value={props.stats.serverStats.active_connections || 0}
              />
              <StatRow
                label="Latency"
                value={`${props.stats.serverStats.latency || 0}ms`}
                color={getLatencyColor()}
              />
            </StatCard>
          )}

          {/* Memory Info */}
          {props.stats.memoryInfo && (
            <StatCard title="💾 Memory" color="text-accent">
              <div class="flex justify-between items-center text-xs">
                <span class="text-base-content/70">Cache:</span>
                <div class="flex items-center gap-2">
                  <progress
                    class="progress progress-accent w-12 h-2"
                    value={props.stats.memoryInfo.pixelCache.usage}
                    max="100"
                  ></progress>
                  <span class="font-mono text-xs">
                    {props.stats.memoryInfo.pixelCache.usage.toFixed(1)}%
                  </span>
                </div>
              </div>
              <StatRow
                label="Pool"
                value={props.stats.memoryInfo.renderer.featurePoolSize}
              />
              <StatRow
                label="Active"
                value={props.stats.memoryInfo.renderer.activeFeatures}
              />
            </StatCard>
          )}

          {/* Performance Warnings */}
          {(props.stats.fps < 30 ||
            (props.stats.serverStats?.latency || 0) > 100) && (
            <div class="mt-4 pt-2 border-t border-base-content/10">
              <div class="alert alert-warning alert-sm">
                <span class="text-xs">⚠️ Performance issues detected</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
