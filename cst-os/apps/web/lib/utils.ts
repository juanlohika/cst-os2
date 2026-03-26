import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: string | Date | null | undefined, opts?: Intl.DateTimeFormatOptions): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...opts,
  }).format(new Date(date));
}

export function formatRelativeDate(date: string | Date): string {
  const d = new Date(date);
  const now = new Date();
  const diff = Math.floor((now.getTime() - d.getTime()) / 1000);

  if (diff < 60)       return "just now";
  if (diff < 3600)     return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400)    return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800)   return `${Math.floor(diff / 86400)}d ago`;
  return formatDate(d);
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
}

export function formatHours(hours: number | null | undefined): string {
  if (hours == null) return "—";
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  return `${hours}h`;
}

export function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export const PRIORITY_LABELS: Record<string, string> = {
  critical: "Critical",
  high:     "High",
  medium:   "Medium",
  low:      "Low",
};

export const PRIORITY_COLORS: Record<string, string> = {
  critical: "text-red-600 bg-red-50 border-red-200",
  high:     "text-orange-600 bg-orange-50 border-orange-200",
  medium:   "text-yellow-600 bg-yellow-50 border-yellow-200",
  low:      "text-gray-500 bg-gray-50 border-gray-200",
};

export const STATUS_COLORS: Record<string, string> = {
  todo:        "text-gray-500 bg-gray-50 border-gray-200",
  in_progress: "text-blue-600 bg-blue-50 border-blue-200",
  for_review:  "text-purple-600 bg-purple-50 border-purple-200",
  blocked:     "text-red-600 bg-red-50 border-red-200",
  done:        "text-green-600 bg-green-50 border-green-200",
  cancelled:   "text-gray-400 bg-gray-50 border-gray-200",
  // project statuses
  draft:       "text-gray-500 bg-gray-50 border-gray-200",
  active:      "text-green-600 bg-green-50 border-green-200",
  on_hold:     "text-amber-600 bg-amber-50 border-amber-200",
  completed:   "text-green-700 bg-green-100 border-green-300",
  // client statuses
  prospect:    "text-gray-500 bg-gray-50 border-gray-200",
  onboarding:  "text-blue-600 bg-blue-50 border-blue-200",
  at_risk:     "text-amber-600 bg-amber-50 border-amber-200",
  churned:     "text-red-600 bg-red-50 border-red-200",
};
