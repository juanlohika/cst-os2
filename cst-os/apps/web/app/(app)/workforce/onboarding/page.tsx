"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { UserPlus, Loader2, CheckCircle2, Circle, X, Check, ChevronDown, RefreshCw } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";

interface ChecklistItem { id: string; title: string; done: boolean; doneAt?: string }
interface OnboardingRecord {
  id: string;
  role: string;
  status: string;
  startDate: string;
  targetDate: string | null;
  notes: string | null;
  checklist: ChecklistItem[];
  user: { id: string; fullName: string; role: string; profilePhotoUrl: string | null };
  supervisor: { id: string; fullName: string } | null;
}

const STATUS_COLORS: Record<string, string> = {
  in_progress: "bg-blue-100 text-blue-700 border-blue-200",
  completed:   "bg-green-100 text-green-700 border-green-200",
  on_hold:     "bg-amber-100 text-amber-700 border-amber-200",
};

function progressPct(checklist: ChecklistItem[]) {
  if (!checklist.length) return 0;
  return Math.round((checklist.filter((c) => c.done).length / checklist.length) * 100);
}

function OnboardingDrawer({ record, onClose, onUpdate }: {
  record: OnboardingRecord;
  onClose: () => void;
  onUpdate: (r: OnboardingRecord) => void;
}) {
  const { token } = useAuth();
  const { toast } = useToast();
  const [checklist, setChecklist] = useState<ChecklistItem[]>(record.checklist ?? []);
  const [saving, setSaving] = useState(false);

  async function toggleItem(itemId: string) {
    const updated = checklist.map((c) =>
      c.id === itemId ? { ...c, done: !c.done, doneAt: !c.done ? new Date().toISOString() : undefined } : c,
    );
    setChecklist(updated);
    setSaving(true);
    try {
      const allDone = updated.every((c) => c.done);
      const res = await api.patch<OnboardingRecord>(`/workforce/onboarding/${record.id}`, {
        checklist: updated,
        status: allDone ? "completed" : record.status === "completed" ? "in_progress" : record.status,
      }, token ?? undefined);
      onUpdate(res);
      toast("Saved", "success");
    } catch {
      setChecklist(record.checklist);
    } finally {
      setSaving(false);
    }
  }

  const pct = progressPct(checklist);

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex justify-end">
      <div className="bg-white w-full max-w-lg flex flex-col h-full shadow-modal">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <h2 className="text-sm font-semibold">{record.user.fullName}</h2>
            <p className="text-xs text-muted-foreground capitalize">{record.role.replace(/_/g, " ")} · Started {new Date(record.startDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</p>
          </div>
          <button onClick={onClose} className="text-xs text-blue-600 hover:underline">Close</button>
        </div>

        {/* Progress */}
        <div className="px-5 py-4 border-b border-border bg-gray-50">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-foreground">Checklist Progress</span>
            <span className="text-xs font-bold text-blue-600">{pct}%</span>
          </div>
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-xs text-muted-foreground mt-1.5">
            {checklist.filter((c) => c.done).length} of {checklist.length} items complete
            {saving && <span className="ml-2 text-blue-500">Saving…</span>}
          </p>
        </div>

        {/* Checklist */}
        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-1">
          {checklist.map((item) => (
            <button
              key={item.id}
              onClick={() => toggleItem(item.id)}
              className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-gray-50 transition-colors text-left"
            >
              {item.done
                ? <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" strokeWidth={2} />
                : <Circle className="w-4 h-4 text-gray-300 flex-shrink-0 mt-0.5" strokeWidth={2} />}
              <div className="flex-1 min-w-0">
                <span className={cn("text-sm", item.done ? "line-through text-muted-foreground" : "text-foreground")}>
                  {item.title}
                </span>
                {item.done && item.doneAt && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Done {new Date(item.doneAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </p>
                )}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function OnboardingTrackerPage() {
  const { token } = useAuth();
  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [selected, setSelected] = useState<OnboardingRecord | null>(null);

  const fetchRecords = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = statusFilter ? `?status=${statusFilter}` : "";
      const res = await api.get<OnboardingRecord[]>(`/workforce/onboarding${params}`, token);
      setRecords(Array.isArray(res) ? res : []);
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter]);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  function handleUpdate(updated: OnboardingRecord) {
    setRecords((prev) => prev.map((r) => r.id === updated.id ? updated : r));
    setSelected(updated);
  }

  const inProgress = records.filter((r) => r.status === "in_progress").length;
  const completed = records.filter((r) => r.status === "completed").length;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <UserPlus className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Onboarding Tracker</span>

        {[
          { label: "All", value: "" },
          { label: "In Progress", value: "in_progress" },
          { label: "Completed", value: "completed" },
          { label: "On Hold", value: "on_hold" },
        ].map((f) => (
          <button key={f.value} onClick={() => setStatusFilter(f.value)}
            className={cn("h-full px-4 text-sm font-medium border-b-2 transition-colors",
              statusFilter === f.value ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {f.label}
          </button>
        ))}

        <div className="ml-auto">
          <button onClick={fetchRecords} className="h-7 w-7 flex items-center justify-center rounded border border-input hover:bg-gray-50 transition-colors">
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* Summary */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[
            { label: "Total", value: records.length, color: "text-foreground" },
            { label: "In Progress", value: inProgress, color: "text-blue-600" },
            { label: "Completed", value: completed, color: "text-green-600" },
          ].map((m) => (
            <div key={m.label} className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{m.label}</span>
              <span className={cn("text-2xl font-bold", m.color)}>{m.value}</span>
            </div>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
            <span className="text-sm">Loading...</span>
          </div>
        ) : records.length === 0 ? (
          <div className="bg-white rounded-lg border border-border p-8 shadow-card flex flex-col items-center gap-3 text-center">
            <UserPlus className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
            <h2 className="text-sm font-semibold">No Onboarding Records</h2>
            <p className="text-sm text-muted-foreground">New team members&apos; onboarding progress will appear here.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {records.map((r) => {
              const pct = progressPct(r.checklist ?? []);
              return (
                <div key={r.id} className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <Avatar name={r.user.fullName} src={r.user.profilePhotoUrl} size="sm" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-foreground">{r.user.fullName}</div>
                      <div className="text-xs text-muted-foreground capitalize">{r.role.replace(/_/g, " ")}</div>
                    </div>
                    <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium capitalize flex-shrink-0", STATUS_COLORS[r.status] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
                      {r.status.replace(/_/g, " ")}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-muted-foreground">Progress</span>
                      <span className="text-xs font-semibold text-blue-600">{pct}%</span>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div className={cn("h-full rounded-full", pct === 100 ? "bg-green-500" : "bg-blue-500")} style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {(r.checklist ?? []).filter((c) => c.done).length}/{(r.checklist ?? []).length} items
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border">
                    <div className="text-xs text-muted-foreground">
                      Started {new Date(r.startDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      {r.supervisor && ` · ${r.supervisor.fullName}`}
                    </div>
                    <button onClick={() => setSelected(r)} className="text-xs text-blue-600 hover:underline font-medium">
                      Open
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {selected && <OnboardingDrawer record={selected} onClose={() => setSelected(null)} onUpdate={handleUpdate} />}
    </div>
  );
}
