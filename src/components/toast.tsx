"use client";

import { AlertTriangle, Check, Info } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

/**
 * Transient feedback. Saves, failures and confirmations all land here so the
 * app never has to interrupt with a modal to say "done".
 */

type Tone = "success" | "error" | "info";

interface Toast {
  id: number;
  message: string;
  tone: Tone;
}

interface ToastApi {
  show: (message: string, tone?: Tone) => void;
  success: (message: string) => void;
  error: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>.");
  return ctx;
}

const TONE_STYLES: Record<Tone, { cls: string; icon: ReactNode }> = {
  success: { cls: "bg-slate-900 text-white", icon: <Check size={13} className="text-emerald-400" /> },
  error: { cls: "bg-red-700 text-white", icon: <AlertTriangle size={13} /> },
  info: { cls: "bg-slate-900 text-white", icon: <Info size={13} className="text-slate-300" /> },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const show = useCallback((message: string, tone: Tone = "success") => {
    const id = nextId.current++;
    setToasts((t) => [...t, { id, message, tone }]);
    // Errors linger: they usually carry an instruction worth reading.
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" ? 5200 : 2600);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (m: string) => show(m, "success"),
      error: (m: string) => show(m, "error"),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="no-print pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-8"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex max-w-md items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold shadow-lg ${TONE_STYLES[t.tone].cls}`}
          >
            {TONE_STYLES[t.tone].icon}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
