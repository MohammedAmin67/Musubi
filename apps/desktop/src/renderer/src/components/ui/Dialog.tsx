import { useEffect, useId, useRef, type ReactNode } from 'react';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer: ReactNode;
}

/** Native <dialog>: focus trapping, Escape to close and focus restore come from the platform. */
export function Dialog({ open, onClose, title, description, children, footer }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      className="m-auto w-[30rem] max-w-[92vw] rounded-xl border border-line bg-surface p-0 shadow-2xl"
    >
      {open && (
        <div className="p-6">
          <h2 id={titleId} className="font-display text-2xl font-medium">
            {title}
          </h2>
          {description && (
            <p id={descId} className="mt-2 text-sm text-muted">
              {description}
            </p>
          )}
          {children && <div className="mt-4 text-sm">{children}</div>}
          <div className="mt-6 flex justify-end gap-2">{footer}</div>
        </div>
      )}
    </dialog>
  );
}
