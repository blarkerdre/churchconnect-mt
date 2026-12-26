import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const ConfirmContext = createContext(null);

/**
 * App-wide "are you sure?" box for actions that are not deletes
 * (deletes use useConfirmDelete, which also asks for the password).
 *
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title: "Close this meeting?", description: "...", confirmLabel: "Close meeting" }))) return;
 */
export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null);
  const resolverRef = useRef(null);

  const settle = useCallback((value) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setRequest(null);
    resolve?.(value);
  }, []);

  const confirm = useCallback((options = {}) => {
    if (resolverRef.current) { resolverRef.current(false); resolverRef.current = null; }
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setRequest({
        title: options.title || "Are you sure?",
        description: options.description || "",
        confirmLabel: options.confirmLabel || "Continue",
        cancelLabel: options.cancelLabel || "Cancel",
      });
    });
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AlertDialog open={!!request} onOpenChange={(next) => { if (!next) settle(false); }}>
        <AlertDialogContent className="max-h-[85vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">{request?.title}</AlertDialogTitle>
            {request?.description
              ? <AlertDialogDescription>{request.description}</AlertDialogDescription>
              : <AlertDialogDescription className="sr-only">Confirm to continue.</AlertDialogDescription>}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => settle(false)}>{request?.cancelLabel}</AlertDialogCancel>
            <AlertDialogAction onClick={() => settle(true)}>{request?.confirmLabel}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used inside <ConfirmProvider>");
  return ctx;
}

export default ConfirmProvider;
