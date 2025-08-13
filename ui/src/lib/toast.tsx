import { JSX } from "solid-js";
import { toast } from "solid-sonner";

type BaseOpts = {
  duration?: number;
  id?: string;
};

export function notify(message: string, opts: BaseOpts = {}) {
  return toast(message, { duration: opts.duration ?? 3000, id: opts.id });
}

export function success(message: string, description?: string, opts: BaseOpts = {}) {
  return toast.success(message, { description, duration: opts.duration ?? 3000, id: opts.id });
}

export function error(message: string, description?: string, opts: BaseOpts = {}) {
  return toast.error(message, { description, duration: opts.duration ?? 4000, id: opts.id });
}

export function info(message: string, description?: string, opts: BaseOpts = {}) {
  return toast.message(message, { description, duration: opts.duration ?? 3000, id: opts.id });
}

/**
 * Toast dùng UI của DaisyUI (alert/card/btn...) qua toast.custom
 * Dùng khi bạn muốn đồng bộ hoàn toàn với theme Tailwind/DaisyUI.
 */
export function daisy(
  variant: "success" | "error" | "warning" | "info",
  title: string,
  description?: string,
  actions?: JSX.Element,
  opts: BaseOpts = {}
) {
  // map từ variant -> class DaisyUI
  const variantClass =
    variant === "success" ? "alert-success"
    : variant === "error"   ? "alert-error"
    : variant === "warning" ? "alert-warning"
    :                         "alert-info";

  return toast.custom(
    () => (
      <div class="w-full max-w-sm">
        <div class={`alert ${variantClass} shadow`}>
          <div>
            {/* icon tuỳ chọn theo variant */}
            <span class="font-bold">{title}</span>
            {description && <div class="text-sm opacity-90">{description}</div>}
          </div>

          {/* nút hành động (optional) */}
          {actions && <div class="ml-2">{actions}</div>}

          {/* nút close mặc định */}
          <button
            class="btn btn-ghost btn-xs ml-2"
            onClick={() => toast.dismiss(opts.id)}
            aria-label="Close"
          >
            ✕
          </button>
        </div>
      </div>
    ),
    {
      id: opts.id,
      duration: opts.duration ?? 3500,
    }
  );
}

/**
 * Ví dụ preset DaisyUI cho các loại phổ biến
 */
export const DaisyToast = {
  saved: (name = "Đã lưu", detail?: string, opts?: BaseOpts) =>
    daisy("success", name, detail, undefined, opts),
  failed: (detail = "Có lỗi xảy ra", opts?: BaseOpts) =>
    daisy("error", "Thất bại", detail, undefined, opts),
  undoable: (detail = "Hoàn tác?", onUndo?: () => void, opts?: BaseOpts) =>
    daisy(
      "warning",
      "Thay đổi đã áp dụng",
      detail,
      <button class="btn btn-sm" onClick={onUndo}>Hoàn tác</button>,
      opts
    ),
  info: (title: string, detail?: string, opts?: BaseOpts) =>
    daisy("info", title, detail, undefined, opts),
  error: (title: string, detail?: string, opts?: BaseOpts) =>
    daisy("error", title, detail, undefined, opts),
  warning: (title: string, detail?: string, opts?: BaseOpts) =>
    daisy("warning", title, detail, undefined, opts),
  success: (title: string, detail?: string, opts?: BaseOpts) =>
    daisy("success", title, detail, undefined, opts),
};
(window as any).DaisyToast = DaisyToast;