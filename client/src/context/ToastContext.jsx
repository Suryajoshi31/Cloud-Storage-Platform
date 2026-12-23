import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message, type = 'success', duration = 3600) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
      setTimeout(() => remove(id), duration);
    },
    [remove]
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => {
          const Icon = t.type === 'error' ? AlertCircle : t.type === 'info' ? Info : CheckCircle2;
          const color =
            t.type === 'error'
              ? 'text-red-500'
              : t.type === 'info'
              ? 'text-[var(--indigo)]'
              : 'text-[var(--sage)]';
          return (
            <div
              key={t.id}
              className="pointer-events-auto surface-card rounded-xl px-4 py-3 flex items-center gap-3 animate-modal-in"
              style={{ boxShadow: 'var(--shadow-modal)' }}
            >
              <Icon className={`w-4 h-4 shrink-0 ${color}`} />
              <p className="text-sm font-medium flex-1 leading-snug">{t.message}</p>
              <button
                onClick={() => remove(t.id)}
                className="p-1 rounded-md opacity-60 hover:opacity-100 transition"
                aria-label="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
