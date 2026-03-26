"use client";

import { useRef } from "react";
import { Calendar } from "lucide-react";
import { cn } from "@/lib/utils";

interface DateInputProps {
  value: string; // YYYY-MM-DD or ""
  onChange: (v: string) => void;
  className?: string;
  placeholder?: string;
  isOverdue?: boolean;
  onClick?: (e: React.MouseEvent) => void;
}

/**
 * Global date input. Clicking anywhere on it opens the native date picker.
 * Shows formatted date when set, or a dim placeholder when empty.
 */
export function DateInput({
  value,
  onChange,
  className,
  placeholder = "Set date",
  isOverdue,
  onClick,
}: DateInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const displayDate = value
    ? new Date(value + "T00:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  function handleClick(e: React.MouseEvent) {
    e.stopPropagation();
    onClick?.(e);
    try { inputRef.current?.showPicker?.(); } catch { /* unsupported */ }
  }

  return (
    <div
      className={cn(
        "relative inline-flex items-center gap-1 cursor-pointer select-none",
        className,
      )}
      onClick={handleClick}
    >
      <Calendar
        className={cn(
          "w-3 h-3 flex-shrink-0",
          value
            ? isOverdue ? "text-red-500" : "text-muted-foreground/60"
            : "text-muted-foreground/30",
        )}
        strokeWidth={2}
      />
      <span
        className={cn(
          "text-xs",
          value
            ? isOverdue ? "text-red-600 font-medium" : "text-muted-foreground"
            : "text-muted-foreground/30 italic",
        )}
      >
        {displayDate ?? placeholder}
      </span>
      <input
        ref={inputRef}
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        tabIndex={-1}
        className="absolute inset-0 opacity-0 pointer-events-none w-full h-full"
      />
    </div>
  );
}
