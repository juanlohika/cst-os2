"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { Clock, Plus, Trash2, Loader2, X, Check, Download } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";

interface TimeLogEntry {
  id: string;
  date: string;
  hours: number;
  description: string | null;
  user: { id: string; fullName: string; profilePhotoUrl: string | null };
  task: { id: string; title: string; project: { id: string; projectName: string } | null } | null;
}

interface Summary { weekHours: number; monthHours: number }

const PERIOD_OPTIONS = [
  { label: "This Week",  value: "week" },
  { label: "This Month", value: "month" },
  { label: "Last Month", value: "last_month" },
  { label: "All Time",   value: "all" },
];

function dateRange(period: string): { from?: string; to?: string } {
  const now = new Date();
  if (period === "week") {
    const mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7)); mon.setHours(0,0,0,0);
    const sun = new Date(mon); sun.setDate(mon.getDate() + 6); sun.setHours(23,59,59,999);
    return { from: mon.toISOString(), to: sun.toISOString() };
  }
  if (period === "month") {
    return { from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(), to: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).toISOString() };
  }
  if (period === "last_month") {
    return { from: new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString(), to: new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59).toISOString() };
  }
  return {};
}

function LogModal({ onClose, onCreate }: { onClose: () => void; onCreate: (l: TimeLogEntry) => void }) {
  const { token } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({ date: new Date().toISOString().split("T")[0], hours: "1", description: "", taskId: "" });
  const [tasks, setTasks] = useState<{ id: string; title: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    if (!token || !user) return;
    api.get<any[]>(`/tasks/my-tasks/${user.id}`, token)
      .then((r) => setTasks(Array.isArray(r) ? r.map((t: any) => ({ id: t.id, title: t.title })) : []))
      .catch(() => {});
  }, [token, user]);

  async function handleSubmit() {
    if (!form.date || !form.hours || !form.taskId || !token) return;
    setSaving(true);
    try {
      const log = await api.post<TimeLogEntry>("/workforce/time-logs", {
        taskId: form.taskId,
        date: new Date(form.date).toISOString(),
        hours: parseFloat(form.hours),
        description: form.description || undefined,
      }, token);
      onCreate(log);
      onClose();
      toast("Time logged", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to log time", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-border shadow-modal w-full max-w-md">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="text-sm font-semibold">Log Time</h2>
          <button onClick={onClose}><X className="w-4 h-4" strokeWidth={2} /></button>
        </div>
        <div className="p-5 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">Date *</label>
              <input type="date" value={form.date} onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                className="h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">Hours *</label>
              <input type="number" min="0.25" max="24" step="0.25" value={form.hours}
                onChange={(e) => setForm((p) => ({ ...p, hours: e.target.value }))}
                className="h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Task *</label>
            <select value={form.taskId} onChange={(e) => setForm((p) => ({ ...p, taskId: e.target.value }))}
              className="h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring">
              <option value="">Select task…</option>
              {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Description</label>
            <input value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="What did you work on?"
              className="h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-border">
          <button onClick={onClose} className="h-8 px-4 text-sm rounded border border-input hover:bg-gray-50 transition-colors">Cancel</button>
          <button onClick={handleSubmit} disabled={!form.date || !form.hours || !form.taskId || saving}
            className="h-8 px-4 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 transition-colors flex items-center gap-1.5">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} /> : <Check className="w-3.5 h-3.5" strokeWidth={2} />}
            Log Time
          </button>
        </div>
      </div>
    </div>
  );
}

export default function TimeLogsPage() {
  const { token, user } = useAuth();
  const { toast } = useToast();
  const [logs, setLogs] = useState<TimeLogEntry[]>([]);
  const [summary, setSummary] = useState<Summary>({ weekHours: 0, monthHours: 0 });
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState("month");
  const [myOnly, setMyOnly] = useState(true);
  const [newModal, setNewModal] = useState(false);

  const fetchLogs = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const { from, to } = dateRange(period);
      const params = new URLSearchParams();
      if (myOnly && user) params.set("userId", user.id);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      params.set("limit", "100");

      const [logsRes, sumRes] = await Promise.all([
        api.get<{ data: TimeLogEntry[]; total: number }>(`/workforce/time-logs?${params}`, token),
        api.get<Summary>(`/workforce/time-logs/my-summary`, token),
      ]);
      setLogs(logsRes?.data ?? []);
      setSummary(sumRes ?? { weekHours: 0, monthHours: 0 });
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [token, period, myOnly, user]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  async function handleDelete(id: string) {
    if (!token) return;
    try {
      await api.delete?.(`/workforce/time-logs/${id}`, token) ?? await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/workforce/time-logs/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      setLogs((prev) => prev.filter((l) => l.id !== id));
      toast("Entry deleted", "success");
    } catch {
      toast("Failed to delete", "error");
    }
  }

  const totalHours = logs.reduce((s, l) => s + Number(l.hours), 0);

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <Clock className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Time Logs</span>

        {PERIOD_OPTIONS.map((p) => (
          <button key={p.value} onClick={() => setPeriod(p.value)}
            className={cn("h-full px-4 text-sm font-medium border-b-2 transition-colors",
              period === p.value ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {p.label}
          </button>
        ))}

        <div className="ml-auto flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
            <input type="checkbox" checked={myOnly} onChange={(e) => setMyOnly(e.target.checked)} className="rounded" />
            My logs only
          </label>
          <button onClick={() => setNewModal(true)}
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors">
            <Plus className="w-3.5 h-3.5" strokeWidth={2} /> Log Time
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* Summary cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: "This Week", value: `${summary.weekHours.toFixed(1)}h`, color: "text-blue-600" },
            { label: "This Month", value: `${summary.monthHours.toFixed(1)}h`, color: "text-green-600" },
            { label: "Period Total", value: `${totalHours.toFixed(1)}h`, color: "text-violet-600" },
            { label: "Entries", value: logs.length.toString(), color: "text-foreground" },
          ].map((m) => (
            <div key={m.label} className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{m.label}</span>
              <span className={cn("text-2xl font-bold", m.color)}>{m.value}</span>
            </div>
          ))}
        </div>

        {/* Log table */}
        <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <h2 className="text-sm font-semibold">{PERIOD_OPTIONS.find((p) => p.value === period)?.label} Logs</h2>
            <span className="text-xs text-muted-foreground">{logs.length} entries · {totalHours.toFixed(1)}h total</span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
              <span className="text-sm">Loading...</span>
            </div>
          ) : logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 gap-2 text-muted-foreground">
              <Clock className="w-6 h-6" strokeWidth={1.5} />
              <p className="text-sm">No time logs for this period.</p>
              <button onClick={() => setNewModal(true)} className="text-xs text-blue-600 hover:underline">Log your first entry</button>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-gray-50/50">
                  {["Date", "Team Member", "Task", "Project", "Hours", "Description", ""].map((h) => (
                    <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id} className="border-b border-border last:border-0 hover:bg-gray-50/40 transition-colors">
                    <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(l.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Avatar name={l.user.fullName} src={l.user.profilePhotoUrl} size="xs" />
                        <span className="text-xs font-medium">{l.user.fullName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-foreground max-w-[180px] truncate">{l.task?.title ?? "—"}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{l.task?.project?.projectName ?? "—"}</td>
                    <td className="px-4 py-2.5">
                      <span className="text-sm font-semibold text-foreground">{Number(l.hours).toFixed(1)}h</span>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground max-w-[200px] truncate">{l.description ?? "—"}</td>
                    <td className="px-4 py-2.5">
                      <button onClick={() => handleDelete(l.id)}
                        className="p-1 rounded hover:bg-red-50 text-muted-foreground hover:text-red-500 transition-colors">
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {newModal && <LogModal onClose={() => setNewModal(false)} onCreate={(l) => setLogs((p) => [l, ...p])} />}
    </div>
  );
}
