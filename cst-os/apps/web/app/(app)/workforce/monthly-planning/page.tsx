"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { cn } from "@/lib/utils";
import { CalendarClock, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";

interface Task {
  id: string;
  title: string;
  status: string;
  priority: string | null;
  dueDate: string | null;
  scheduledDate: string | null;
  assignedTo: { id: string; fullName: string } | null;
  project: { id: string; projectName: string } | null;
}

const STATUS_COLORS: Record<string, string> = {
  todo:        "bg-gray-100 text-gray-700 border-gray-200",
  in_progress: "bg-blue-100 text-blue-700 border-blue-200",
  for_review:  "bg-purple-100 text-purple-700 border-purple-200",
  blocked:     "bg-red-100 text-red-700 border-red-200",
  done:        "bg-green-100 text-green-700 border-green-200",
};

const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DAY_LABELS  = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];

const PH_HOLIDAYS_2025: Record<string, string> = {
  "2025-01-01": "New Year's Day", "2025-04-09": "Araw ng Kagitingan",
  "2025-04-17": "Holy Thursday",  "2025-04-18": "Good Friday",
  "2025-05-01": "Labor Day",      "2025-06-12": "Independence Day",
  "2025-08-25": "National Heroes Day", "2025-11-01": "All Saints Day",
  "2025-11-30": "Bonifacio Day",  "2025-12-25": "Christmas Day",
  "2025-12-30": "Rizal Day",
};

function toKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

function getDays(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const last  = new Date(year, month + 1, 0);
  const days: Date[] = [];
  const startDow = (first.getDay() + 6) % 7;
  for (let i = 0; i < startDow; i++) days.push(new Date(year, month, 1 - startDow + i));
  for (let d = 1; d <= last.getDate(); d++) days.push(new Date(year, month, d));
  while (days.length % 7 !== 0) days.push(new Date(days[days.length-1].getTime() + 86400000));
  return days;
}

export default function MonthlyPlanningPage() {
  const { token, user } = useAuth();
  const [current, setCurrent] = useState(new Date());
  const [tasks, setTasks]     = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [myOnly, setMyOnly]   = useState(true);

  const year  = current.getFullYear();
  const month = current.getMonth();

  const fetchTasks = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const from = new Date(year, month, 1).toISOString();
      const to   = new Date(year, month + 1, 0, 23, 59, 59).toISOString();
      const endpoint = myOnly && user
        ? `/tasks/my-tasks/${user.id}?from=${from}&to=${to}&limit=200`
        : `/tasks?from=${from}&to=${to}&limit=200`;
      const res = await api.get<any>(endpoint, token);
      const list = Array.isArray(res) ? res : (res?.data ?? []);
      setTasks(list);
    } catch {
      setTasks([]);
    } finally {
      setLoading(false);
    }
  }, [token, user, year, month, myOnly]);

  useEffect(() => { fetchTasks(); }, [fetchTasks]);

  function navigate(dir: -1 | 1) {
    setCurrent((c) => { const d = new Date(c); d.setMonth(d.getMonth() + dir); return d; });
  }

  const days  = getDays(year, month);
  const today = toKey(new Date());

  // Group tasks by date (use scheduledDate, fall back to dueDate)
  const tasksByDate: Record<string, Task[]> = {};
  for (const t of tasks) {
    const key = t.scheduledDate?.split("T")[0] ?? t.dueDate?.split("T")[0];
    if (!key) continue;
    if (!tasksByDate[key]) tasksByDate[key] = [];
    tasksByDate[key].push(t);
  }

  const totalScheduled = Object.values(tasksByDate).flat().length;
  const totalDone = Object.values(tasksByDate).flat().filter((t) => t.status === "done").length;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <CalendarClock className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Monthly Planning</span>

        <div className="ml-auto flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
            <input type="checkbox" checked={myOnly} onChange={(e) => setMyOnly(e.target.checked)} className="rounded" />
            My tasks only
          </label>
          <button onClick={() => navigate(-1)} className="h-7 w-7 rounded border border-input flex items-center justify-center hover:bg-gray-50 transition-colors">
            <ChevronLeft className="w-4 h-4" strokeWidth={2} />
          </button>
          <span className="text-sm font-medium w-36 text-center">{MONTH_NAMES[month]} {year}</span>
          <button onClick={() => navigate(1)} className="h-7 w-7 rounded border border-input flex items-center justify-center hover:bg-gray-50 transition-colors">
            <ChevronRight className="w-4 h-4" strokeWidth={2} />
          </button>
          <button onClick={() => setCurrent(new Date())} className="h-7 px-3 text-xs border border-input rounded hover:bg-gray-50 transition-colors">
            Today
          </button>
        </div>
      </div>

      {/* Summary bar */}
      <div className="px-4 py-2 border-b border-border bg-gray-50/50 flex items-center gap-6 text-xs text-muted-foreground">
        <span>{totalScheduled} tasks scheduled this month</span>
        <span className="text-green-600">{totalDone} done</span>
        <span>{totalScheduled - totalDone} remaining</span>
      </div>

      <div className="flex-1 overflow-auto p-4">
        {loading ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
            <span className="text-sm">Loading tasks...</span>
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
            {/* Day headers */}
            <div className="grid grid-cols-7 border-b border-border">
              {DAY_LABELS.map((d) => (
                <div key={d} className={cn("text-center py-2 text-xs font-semibold text-muted-foreground",
                  (d === "Sat" || d === "Sun") && "bg-gray-50 text-gray-400")}>
                  {d}
                </div>
              ))}
            </div>

            {/* Day cells */}
            <div className="grid grid-cols-7">
              {days.map((day, i) => {
                const key = toKey(day);
                const isCurrentMonth = day.getMonth() === month;
                const isToday = key === today;
                const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                const holiday = PH_HOLIDAYS_2025[key];
                const dayTasks = tasksByDate[key] ?? [];

                return (
                  <div key={i} className={cn(
                    "min-h-[90px] p-1.5 border-b border-r border-border last:border-r-0",
                    !isCurrentMonth && "bg-gray-50/60",
                    isWeekend && "bg-gray-50",
                    holiday && "bg-amber-50/60",
                  )}>
                    <div className="flex items-center gap-1 mb-1">
                      <span className={cn(
                        "w-5 h-5 rounded-full flex items-center justify-center text-xs font-medium",
                        isToday ? "bg-blue-600 text-white" : isCurrentMonth ? "text-foreground" : "text-muted-foreground/40",
                        isWeekend && !isToday && "text-gray-400",
                      )}>
                        {day.getDate()}
                      </span>
                      {holiday && <span className="text-[9px] text-amber-700 truncate leading-tight">{holiday}</span>}
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {dayTasks.slice(0, 3).map((t) => (
                        <div key={t.id} className={cn(
                          "text-[10px] px-1 py-0.5 rounded border truncate leading-tight font-medium",
                          STATUS_COLORS[t.status] ?? "bg-gray-100 text-gray-700 border-gray-200",
                        )} title={t.title}>
                          {t.title}
                        </div>
                      ))}
                      {dayTasks.length > 3 && (
                        <span className="text-[9px] text-muted-foreground px-1">+{dayTasks.length - 3} more</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
