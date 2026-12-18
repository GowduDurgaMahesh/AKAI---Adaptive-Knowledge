import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";

export function Inspector({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  const loc = useLocation(),
    nav = useNavigate(),
    dialog = useRef<HTMLDialogElement>(null);
  const address = loc.pathname + loc.search;
  const open = loc.hash === "#" + id;
  const close = () =>
    loc.state?.inspector === id ? nav(-1) : nav(address, { replace: true });
  useLayoutEffect(() => {
    if (open) dialog.current?.showModal();
    else if (dialog.current?.open) dialog.current.close();
  }, [open]);
  return (
    <>
      <button
        type="button"
        className="quiet"
        aria-haspopup="dialog"
        onClick={() => nav(address + "#" + id, { state: { inspector: id } })}
      >
        {title}
      </button>
      <dialog
        ref={dialog}
        className="drawer inspector"
        aria-label={title}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
      >
        {open && (
          <div>
            <div className="drawer-top">
              <h2>{title}</h2>
              <button type="button" onClick={close}>
                Close
              </button>
            </div>
            {children}
          </div>
        )}
      </dialog>
    </>
  );
}
