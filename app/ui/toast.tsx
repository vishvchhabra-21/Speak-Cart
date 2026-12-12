import css from "./toast.module.css";

export interface ToastData {
  id: number;
  text: string;
  undo?: () => void;
}

export function Toast({ toast, onClose }: { toast: ToastData | null; onClose: () => void }) {
  return (
    <div className={css.wrap} role="status" aria-live="polite">
      {toast ? (
        <div key={toast.id} className={css.toast}>
          <span className={css.text}>{toast.text}</span>
          {toast.undo ? (
            <button
              type="button"
              className={css.undo}
              onClick={() => {
                toast.undo?.();
                onClose();
              }}
            >
              Undo
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
