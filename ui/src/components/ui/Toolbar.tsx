export interface ToolbarProps {
  drawEnabled: boolean;
  erasing: boolean;
  color: string;
  wsConnected: boolean;
  pixelAreaM2: number;
  onToggleDraw: () => void;
  onToggleErase: () => void;
  onColorChange: (color: string) => void;
  onEraseOne: () => void;
  onSave: () => void;
  onLoad: () => void;
  onToggleWebSocket: () => void;
  onSync: () => void;
}

export default function Toolbar(props: ToolbarProps) {
  const sideM = Math.round(Math.sqrt(props.pixelAreaM2));

  return (
    <div class="fixed top-4 left-4 z-50 bg-base-300/90 backdrop-blur-lg rounded-2xl shadow-2xl border border-base-content/10">
      <div class="flex items-center gap-2 p-4">
        {/* Drawing Controls Group */}
        <div class="flex items-center gap-2 bg-base-100/50 rounded-xl p-2">
          {/* Draw Toggle */}
          <button
            onClick={props.onToggleDraw}
            class={`btn btn-sm ${props.drawEnabled ? 'btn-success' : 'btn-ghost'} gap-2 transition-all`}
            title="Toggle drawing mode (D key)"
          >
            <span class="text-lg">🎨</span>
            <span class="hidden sm:inline">{props.drawEnabled ? "ON" : "OFF"}</span>
          </button>

          {/* Color Picker */}
          <div class="flex items-center gap-2">
            <span class="text-sm font-medium text-base-content/70 hidden sm:inline">Color:</span>
            <input
              type="color"
              value={props.color}
              onInput={(e) => props.onColorChange((e.target as HTMLInputElement).value)}
              class="w-10 h-10 rounded-lg border-2 border-base-content/20 cursor-pointer hover:border-primary transition-colors"
              title="Select pixel color"
            />
          </div>

          {/* Erase Toggle */}
          <button
            onClick={props.onToggleErase}
            class={`btn btn-sm ${props.erasing ? 'btn-warning' : 'btn-ghost'} gap-2 transition-all`}
            title="Toggle eraser mode (E key)"
          >
            <span class="text-lg">🧽</span>
            <span class="hidden sm:inline">{props.erasing ? "ON" : "OFF"}</span>
          </button>

          {/* Single Erase */}
          <button
            onClick={props.onEraseOne}
            class="btn btn-sm btn-ghost gap-2 hover:btn-error transition-all"
            title="Click to erase single pixel"
          >
            <span class="text-lg">🎯</span>
            <span class="hidden md:inline">Erase</span>
          </button>
        </div>

        {/* Divider */}
        <div class="divider divider-horizontal mx-0"></div>

        {/* File Operations Group */}
        <div class="flex items-center gap-2 bg-base-100/50 rounded-xl p-2">
          <button
            onClick={props.onSave}
            class="btn btn-sm btn-ghost gap-2 hover:btn-info transition-all"
            title="Save pixels to clipboard"
          >
            <span class="text-lg">💾</span>
            <span class="hidden md:inline">Save</span>
          </button>

          <button
            onClick={props.onLoad}
            class="btn btn-sm btn-ghost gap-2 hover:btn-info transition-all"
            title="Load pixels from clipboard"
          >
            <span class="text-lg">📁</span>
            <span class="hidden md:inline">Load</span>
          </button>
        </div>

        {/* Divider */}
        <div class="divider divider-horizontal mx-0"></div>

        {/* Network Controls Group */}
        <div class="flex items-center gap-2 bg-base-100/50 rounded-xl p-2">
          <button
            onClick={props.onToggleWebSocket}
            class={`btn btn-sm gap-2 font-bold transition-all ${
              props.wsConnected 
                ? 'btn-success animate-pulse' 
                : 'btn-warning hover:btn-error'
            }`}
            title={props.wsConnected ? "Disconnect from server" : "Connect to server"}
          >
            <span class="text-lg">{props.wsConnected ? "🔗" : "🔌"}</span>
            <span class="hidden sm:inline">
              {props.wsConnected ? "Connected" : "Connect"}
            </span>
          </button>

          <button
            onClick={props.onSync}
            disabled={!props.wsConnected}
            class="btn btn-sm btn-ghost gap-2 disabled:opacity-50 hover:btn-primary transition-all"
            title="Sync current viewport with server"
          >
            <span class="text-lg">🔄</span>
            <span class="hidden md:inline">Sync</span>
          </button>
        </div>

        {/* Pixel Info Badge */}
        <div class="hidden lg:flex">
          <div class="divider divider-horizontal mx-0"></div>
          <div 
            class="badge badge-outline badge-lg gap-2 px-3 py-4 bg-base-100/30"
            title={`Each pixel represents ${props.pixelAreaM2.toLocaleString()} square meters`}
          >
            <span class="text-xs font-mono">📏</span>
            <span class="text-xs font-bold">{sideM}m × {sideM}m</span>
          </div>
        </div>
      </div>
    </div>
  );
}
