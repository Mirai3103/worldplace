import { createSignal, Show } from "solid-js";
import type { ConnectionState } from "../websocket/types";

interface Props {
  connectionState: ConnectionState;
  clientId: string;
  lastError: string;
  onReconnect: () => void;
  onDisconnect: () => void;
  stats?: {
    messagesReceived: number;
    messagesSent: number;
    pixelUpdatesReceived: number;
    reconnections: number;
    latency: number;
  };
}

export default function ConnectionStatus(props: Props) {
  const [expanded, setExpanded] = createSignal(false);

  const getStatusColor = () => {
    switch (props.connectionState) {
      case "connected": return "#0d7";
      case "connecting": return "#fa0";
      case "reconnecting": return "#fa0";
      case "error": return "#d70";
      case "disconnected": return "#999";
      default: return "#999";
    }
  };

  const getStatusIcon = () => {
    switch (props.connectionState) {
      case "connected": return "🟢";
      case "connecting": return "🟡";
      case "reconnecting": return "🔄";
      case "error": return "🔴";
      case "disconnected": return "⚫";
      default: return "⚫";
    }
  };

  const getStatusText = () => {
    switch (props.connectionState) {
      case "connected": return "Connected";
      case "connecting": return "Connecting...";
      case "reconnecting": return "Reconnecting...";
      case "error": return "Error";
      case "disconnected": return "Disconnected";
      default: return "Unknown";
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        "z-index": 1000,
        bottom: "10px",
        right: "10px",
        background: "rgba(0,0,0,0.8)",
        color: "#fff",
        padding: "10px",
        "border-radius": "8px",
        "min-width": "200px",
        "backdrop-filter": "blur(8px)",
        border: `2px solid ${getStatusColor()}`,
      }}
    >
      {/* Main status bar */}
      <div 
        style={{ 
          display: "flex", 
          "align-items": "center", 
          gap: "8px",
          cursor: "pointer" 
        }}
        onClick={() => setExpanded(!expanded())}
      >
        <span style={{ "font-size": "16px" }}>{getStatusIcon()}</span>
        <span style={{ color: getStatusColor(), "font-weight": "bold" }}>
          {getStatusText()}
        </span>
        <span style={{ "margin-left": "auto", "font-size": "12px" }}>
          {expanded() ? "▼" : "▶"}
        </span>
      </div>

      {/* Client ID (always visible) */}
      <Show when={props.clientId}>
        <div style={{ "font-size": "11px", color: "#aaa", "margin-top": "4px" }}>
          ID: {props.clientId.slice(0, 8)}...
        </div>
      </Show>

      {/* Error message */}
      <Show when={props.lastError}>
        <div style={{ 
          "font-size": "11px", 
          color: "#d70", 
          "margin-top": "4px",
          "word-break": "break-word"
        }}>
          Error: {props.lastError}
        </div>
      </Show>

      {/* Expanded details */}
      <Show when={expanded()}>
        <div style={{ "margin-top": "10px", "border-top": "1px solid #444", "padding-top": "8px" }}>
          {/* Connection controls */}
          <div style={{ display: "flex", gap: "8px", "margin-bottom": "8px" }}>
            <Show when={props.connectionState === "connected"}>
              <button
                onClick={props.onDisconnect}
                style={{
                  padding: "4px 8px",
                  "border-radius": "4px",
                  border: "none",
                  background: "#d70",
                  color: "#fff",
                  cursor: "pointer",
                  "font-size": "11px",
                }}
              >
                Disconnect
              </button>
            </Show>
            
            <Show when={props.connectionState !== "connected" && props.connectionState !== "connecting"}>
              <button
                onClick={props.onReconnect}
                style={{
                  padding: "4px 8px",
                  "border-radius": "4px",
                  border: "none",
                  background: "#0d7",
                  color: "#fff",
                  cursor: "pointer",
                  "font-size": "11px",
                }}
              >
                Reconnect
              </button>
            </Show>
          </div>

          {/* Statistics */}
          <Show when={props.stats}>
            <div style={{ "font-size": "11px", "line-height": "1.4" }}>
              <div style={{ color: "#aaa", "margin-bottom": "4px" }}>
                <strong>Statistics:</strong>
              </div>
              <div>Messages: ↓{props.stats?.messagesReceived || 0} ↑{props.stats?.messagesSent || 0}</div>
              <div>Pixel Updates: {props.stats?.pixelUpdatesReceived || 0}</div>
              <div>Reconnections: {props.stats?.reconnections || 0}</div>
              <Show when={(props.stats?.latency || 0) > 0}>
                <div>Latency: {props.stats?.latency}ms</div>
              </Show>
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
}
