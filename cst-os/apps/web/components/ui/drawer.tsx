"use client";

import { useEffect, ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: "md" | "lg" | "xl";
}

const WIDTHS = { md: "w-[520px]", lg: "w-[680px]", xl: "w-[860px]" };

export function Drawer({ open, onClose, title, subtitle, children, footer, width = "lg" }: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);

  return (
    <>
      {/* Backdrop */}
      <div
        className={cn(
          "fixed inset-0 bg-black/25 z-40 transition-opacity duration-200",
          open ? "opacity-100" : "opacity-0 pointer-events-none",
        )}
        onClick={onClose}
      />

      {/* Panel */}
      <div
        className={cn(
          "fixed right-0 top-0 h-full bg-white z-50 flex flex-col shadow-2xl",
          "transition-transform duration-300 ease-out",
          WIDTHS[width],
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        {/* Header */}
        <div className="flex items-start gap-3 px-6 py-5 border-b border-border flex-shrink-0">
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-foreground leading-snug">{title}</h2>
            {subtitle && <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-gray-100 transition-colors flex-shrink-0"
          >
            <X className="w-4 h-4 text-muted-foreground" strokeWidth={2} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto">{children}</div>

        {/* Footer */}
        {footer && (
          <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-border flex-shrink-0 bg-gray-50">
            {footer}
          </div>
        )}
      </div>
    </>
  );
}

// Reusable property row inside Drawer
export function DrawerField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-0 border-b border-border/50 hover:bg-gray-50/50 transition-colors group">
      <div className="w-44 flex-shrink-0 px-6 py-2.5 text-xs font-medium text-muted-foreground select-none">
        {label}
      </div>
      <div className="flex-1 px-4 py-2.5 text-sm text-foreground min-h-[36px] flex items-center">
        {children}
      </div>
    </div>
  );
}

// Section header inside Drawer
export function DrawerSection({ title }: { title: string }) {
  return (
    <div className="px-6 pt-5 pb-1">
      <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{title}</span>
    </div>
  );
}
