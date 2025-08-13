import { For, Show } from "solid-js";
  // import { useNotifications, type Notification } from "../utils/notifications";

// export default function NotificationToast() {
//   const { notifications, removeNotification } = useNotifications();

//   const getIcon = (type: Notification["type"]) => {
//     switch (type) {
//       case "success": return "✅";
//       case "error": return "❌";
//       case "warning": return "⚠️";
//       case "info": return "ℹ️";
//       default: return "📢";
//     }
//   };

//   const getColor = (type: Notification["type"]) => {
//     switch (type) {
//       case "success": return "#0d7";
//       case "error": return "#d70";
//       case "warning": return "#fa0";
//       case "info": return "#07d";
//       default: return "#666";
//     }
//   };

//   return (
//     <div
//       style={{
//         position: "fixed",
//         "z-index": 2000,
//         top: "20px",
//         right: "20px",
//         display: "flex",
//         "flex-direction": "column",
//         gap: "10px",
//         "pointer-events": "none",
//       }}
//     >
//       <For each={notifications()}>
//         {(notification) => (
//           <div
//             style={{
//               background: "rgba(0,0,0,0.9)",
//               color: "#fff",
//               padding: "12px 16px",
//               "border-radius": "8px",
//               "max-width": "300px",
//               "word-wrap": "break-word",
//               "backdrop-filter": "blur(8px)",
//               border: `2px solid ${getColor(notification.type)}`,
//               "box-shadow": "0 4px 20px rgba(0,0,0,0.3)",
//               "pointer-events": "auto",
//               cursor: "pointer",
//               animation: "slideInRight 0.3s ease-out",
//             }}
//             onClick={() => removeNotification(notification.id)}
//           >
//             <div style={{ display: "flex", "align-items": "flex-start", gap: "8px" }}>
//               <span style={{ "font-size": "16px", "flex-shrink": 0 }}>
//                 {getIcon(notification.type)}
//               </span>
//               <div style={{ flex: 1 }}>
//                 <div style={{ 
//                   "font-weight": "bold", 
//                   color: getColor(notification.type),
//                   "margin-bottom": notification.message ? "4px" : "0",
//                 }}>
//                   {notification.title}
//                 </div>
//                 <Show when={notification.message}>
//                   <div style={{ "font-size": "14px", "line-height": "1.4" }}>
//                     {notification.message}
//                   </div>
//                 </Show>
//               </div>
//               <button
//                 onClick={(e) => {
//                   e.stopPropagation();
//                   removeNotification(notification.id);
//                 }}
//                 style={{
//                   background: "none",
//                   border: "none",
//                   color: "#aaa",
//                   cursor: "pointer",
//                   "font-size": "14px",
//                   "line-height": "1",
//                   padding: "0",
//                   "margin-left": "8px",
//                 }}
//               >
//                 ×
//               </button>
//             </div>
//           </div>
//         )}
//       </For>

//       <style>
//         {`
//           @keyframes slideInRight {
//             from {
//               transform: translateX(100%);
//               opacity: 0;
//             }
//             to {
//               transform: translateX(0);
//               opacity: 1;
//             }
//           }
//         `}
//       </style>
//     </div>
//   );
// }
