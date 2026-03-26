"use client";

import { createContext, useContext, useState, useCallback, ReactNode } from "react";
import { CheckCircle2, XCircle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastType = "success" | "error" | "info";

interface ToastItem { id: string; type: ToastType; message: string; }

interface ToastCtx { toast: (message: string, type?: ToastType) => void; }

const Ctx = createContext<ToastCtx>({ toast: () => {} });

const ICONS = { success: CheckCircle2, error: XCircle, info: Info };
const STYLES = {
  success: "bg-white border-green-200 text-green-800",
  error:   "bg-white border-red-200   text-red-800",
  info:    "bg-white border-blue-200  text-blue-800",
};
const ICON_COLORS = { success: "text-green-500", error: "text-red-500", info: "text-blue-500" };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, type: ToastType = "info") => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 5000);
  }, []);

  const dismiss = useCallback((id: string) => setToasts((p) => p.filter((t) => t.id !== id)), []);

  return (
    <Ctx.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-5 right-5 z-[200] flex flex-col gap-2 pointer-events-none min-w-[320px]">
        {toasts.map((t) => {
          const Icon = ICONS[t.type];
          return (
            <div
              key={t.id}
              className={cn(
                "flex items-start gap-3 px-4 py-3 rounded-lg border shadow-modal",
                "pointer-events-auto w-full animate-fade-in",
                STYLES[t.type],
              )}
            >
              <Icon className={cn("w-4 h-4 flex-shrink-0 mt-0.5", ICON_COLORS[t.type])} strokeWidth={2} />
              <span className="text-sm flex-1 text-foreground">{t.message}</span>
              <button onClick={() => dismiss(t.id)} className="flex-shrink-0 text-muted-foreground hover:text-foreground transition-colors">
                <X className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
