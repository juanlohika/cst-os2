"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { Flag, Plus, Trash2, Check, X, Loader2, Edit2 } from "lucide-react";

interface Goal {
  id: string;
  role: string;
  metric: string;
  target: number;
  unit: string | null;
  notes: string | null;
  effectiveFrom: string;
}

const ROLES = [
  { value: "jr_business_analyst", label: "Jr. BA" },
  { value: "sr_business_analyst", label: "Sr. BA" },
  { value: "supervisor",          label: "Supervisor" },
  { value: "manager",             label: "Manager" },
];

const METRICS = [
  "Milestone Completion Rate",
  "KYC Completion Rate",
  "Task Completion Rate",
  "Courtesy Call Compliance",
  "CSAT Score",
  "Go-Live On-Time Rate",
  "RFA Turnaround Days",
  "Project Health Score",
];

const ROLE_COLORS: Record<string, string> = {
  jr_business_analyst: "bg-blue-100 text-blue-700 border-blue-200",
  sr_business_analyst: "bg-violet-100 text-violet-700 border-violet-200",
  supervisor:          "bg-amber-100 text-amber-700 border-amber-200",
  manager:             "bg-green-100 text-green-700 border-green-200",
};

function GoalRow({ goal, onDelete, onEdit }: {
  goal: Goal;
  onDelete: (id: string) => void;
  onEdit: (goal: Goal) => void;
}) {
  return (
    <tr className="border-b border-border last:border-0 hover:bg-gray-50/40 transition-colors">
      <td className="px-4 py-3">
        <span className={cn("text-xs px-2 py-0.5 rounded border font-medium", ROLE_COLORS[goal.role] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
          {ROLES.find((r) => r.value === goal.role)?.label ?? goal.role}
        </span>
      </td>
      <td className="px-4 py-3 text-sm text-foreground font-medium">{goal.metric}</td>
      <td className="px-4 py-3">
        <span className="text-xl font-bold text-foreground">{Number(goal.target).toLocaleString()}</span>
        {goal.unit && <span className="text-xs text-muted-foreground ml-1">{goal.unit}</span>}
      </td>
      <td className="px-4 py-3 text-xs text-muted-foreground max-w-[180px] truncate">{goal.notes ?? "—"}</td>
      <td className="px-4 py-3 text-xs text-muted-foreground">
        {new Date(goal.effectiveFrom).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1">
          <button onClick={() => onEdit(goal)} className="p-1 rounded hover:bg-gray-100 transition-colors">
            <Edit2 className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
          </button>
          <button onClick={() => onDelete(goal.id)} className="p-1 rounded hover:bg-red-50 transition-colors">
            <Trash2 className="w-3.5 h-3.5 text-red-400" strokeWidth={2} />
          </button>
        </div>
      </td>
    </tr>
  );
}

function GoalForm({ initial, onSave, onCancel }: {
  initial?: Partial<Goal>;
  onSave: (data: { role: string; metric: string; target: number; unit?: string; notes?: string }) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({
    role: initial?.role ?? "jr_business_analyst",
    metric: initial?.metric ?? METRICS[0],
    target: initial?.target?.toString() ?? "80",
    unit: initial?.unit ?? "%",
    notes: initial?.notes ?? "",
  });

  return (
    <tr className="border-b border-border bg-blue-50/30">
      <td className="px-3 py-2">
        <select value={form.role} onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
          className="h-7 px-2 text-xs border border-input rounded focus:outline-none w-full">
          {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </td>
      <td className="px-3 py-2">
        <select value={form.metric} onChange={(e) => setForm((p) => ({ ...p, metric: e.target.value }))}
          className="h-7 px-2 text-xs border border-input rounded focus:outline-none w-full">
          {METRICS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </td>
      <td className="px-3 py-2">
        <div className="flex items-center gap-1">
          <input type="number" value={form.target} onChange={(e) => setForm((p) => ({ ...p, target: e.target.value }))}
            className="h-7 px-2 text-xs border border-input rounded focus:outline-none w-20" />
          <input value={form.unit} onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
            placeholder="%" className="h-7 px-2 text-xs border border-input rounded focus:outline-none w-14" />
        </div>
      </td>
      <td className="px-3 py-2">
        <input value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
          placeholder="Notes…" className="h-7 px-2 text-xs border border-input rounded focus:outline-none w-full" />
      </td>
      <td className="px-3 py-2 text-xs text-muted-foreground">Today</td>
      <td className="px-3 py-2">
        <div className="flex items-center gap-1">
          <button onClick={() => onSave({ role: form.role, metric: form.metric, target: parseFloat(form.target), unit: form.unit || undefined, notes: form.notes || undefined })}
            className="p-1 rounded hover:bg-green-50 transition-colors">
            <Check className="w-3.5 h-3.5 text-green-600" strokeWidth={2} />
          </button>
          <button onClick={onCancel} className="p-1 rounded hover:bg-red-50 transition-colors">
            <X className="w-3.5 h-3.5 text-red-400" strokeWidth={2} />
          </button>
        </div>
      </td>
    </tr>
  );
}

export default function DepartmentGoalsPage() {
  const { token } = useAuth();
  const { toast } = useToast();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [roleFilter, setRoleFilter] = useState("");

  const fetchGoals = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.get<Goal[]>("/workforce/department-goals", token);
      setGoals(Array.isArray(res) ? res : []);
    } catch {
      setGoals([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchGoals(); }, [fetchGoals]);

  async function handleSave(data: { role: string; metric: string; target: number; unit?: string; notes?: string }) {
    if (!token) return;
    try {
      const saved = await api.post<Goal>("/workforce/department-goals", data, token);
      setGoals((prev) => {
        const exists = prev.findIndex((g) => g.role === data.role && g.metric === data.metric);
        if (exists >= 0) { const n = [...prev]; n[exists] = saved; return n; }
        return [...prev, saved];
      });
      setAdding(false);
      setEditing(null);
      toast("Goal saved", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to save", "error");
    }
  }

  async function handleDelete(id: string) {
    if (!token) return;
    try {
      await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/workforce/department-goals/${id}`, {
        method: "DELETE", headers: { Authorization: `Bearer ${token}` },
      });
      setGoals((prev) => prev.filter((g) => g.id !== id));
      toast("Goal deleted", "success");
    } catch {
      toast("Failed to delete", "error");
    }
  }

  const filtered = roleFilter ? goals.filter((g) => g.role === roleFilter) : goals;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <Flag className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Department Goals</span>

        {[{ value: "", label: "All Roles" }, ...ROLES.map((r) => ({ value: r.value, label: r.label }))].map((r) => (
          <button key={r.value} onClick={() => setRoleFilter(r.value)}
            className={cn("h-full px-4 text-sm font-medium border-b-2 transition-colors",
              roleFilter === r.value ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {r.label}
          </button>
        ))}

        <div className="ml-auto">
          <button onClick={() => { setAdding(true); setEditing(null); }}
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors">
            <Plus className="w-3.5 h-3.5" strokeWidth={2} /> Add Goal
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <h2 className="text-sm font-semibold">KPI Targets by Role</h2>
            <span className="text-xs text-muted-foreground">{filtered.length} goals</span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
              <span className="text-sm">Loading...</span>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-gray-50/50">
                  {["Role", "Metric", "Target", "Notes", "Effective From", ""].map((h) => (
                    <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {adding && (
                  <GoalForm onSave={handleSave} onCancel={() => setAdding(false)} />
                )}
                {filtered.map((g) =>
                  editing?.id === g.id ? (
                    <GoalForm key={g.id} initial={g} onSave={handleSave} onCancel={() => setEditing(null)} />
                  ) : (
                    <GoalRow key={g.id} goal={g} onDelete={handleDelete} onEdit={setEditing} />
                  )
                )}
                {filtered.length === 0 && !adding && (
                  <tr>
                    <td colSpan={6} className="text-center py-12 text-sm text-muted-foreground">
                      No goals set. Click "Add Goal" to define targets by role.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
