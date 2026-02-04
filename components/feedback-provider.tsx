"use client";

import { createContext, useContext, useMemo, useState } from "react";

type ToastLevel = "success" | "error" | "info";

type Toast = {
  id: number;
  level: ToastLevel;
  message: string;
};

type FeedbackContextValue = {
  pushToast: (message: string, level?: ToastLevel) => void;
};

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const value = useMemo<FeedbackContextValue>(
    () => ({
      pushToast(message, level = "info") {
        const id = Date.now() + Math.floor(Math.random() * 1000);
        setToasts((prev) => [...prev, { id, level, message }]);
        setTimeout(() => {
          setToasts((prev) => prev.filter((toast) => toast.id !== id));
        }, 4600);
      }
    }),
    []
  );

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <div className="snackbar-stack" aria-live="polite" aria-atomic="true">
        {toasts.map((toast) => (
          <div key={toast.id} className={`snackbar snackbar-${toast.level}`}>
            {toast.message}
          </div>
        ))}
      </div>
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error("useFeedback must be used within FeedbackProvider");
  }
  return ctx;
}
