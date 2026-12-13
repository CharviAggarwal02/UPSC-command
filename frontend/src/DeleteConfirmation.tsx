import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
import "./delete-confirmation.css";

type DeleteRequest = {
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
};

const DeleteConfirmationContext = createContext<(request: DeleteRequest) => void>(() => {});

export function useDeleteConfirmation() {
  return useContext(DeleteConfirmationContext);
}

export function DeleteConfirmationProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<DeleteRequest | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  function dismiss() {
    dialogRef.current?.close();
    setRequest(null);
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!request || !dialog) return;
    dialog.showModal();
    cancelRef.current?.focus();
    return () => dialog.close();
  }, [request]);

  return (
    <DeleteConfirmationContext.Provider value={setRequest}>
      {children}
      {request && (
        <dialog
          ref={dialogRef}
          className="delete-confirmation"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          onCancel={(event) => {
            event.preventDefault();
            dismiss();
          }}
        >
          <span className="delete-confirmation-icon"><Trash2 size={21} aria-hidden="true" /></span>
          <h2 id={titleId}>{request.title}</h2>
          <p id={descriptionId}>{request.description}</p>
          <div className="delete-confirmation-actions">
            <button ref={cancelRef} type="button" onClick={dismiss}>Cancel</button>
            <button type="button" onClick={() => {
              dismiss();
              request.onConfirm();
            }}>{request.confirmLabel ?? "Delete"}</button>
          </div>
        </dialog>
      )}
    </DeleteConfirmationContext.Provider>
  );
}
