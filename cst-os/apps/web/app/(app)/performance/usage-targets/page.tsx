"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { Target, Loader2, Edit2, Check, X, RefreshCw, Smartphone, Monitor } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";

interface KpiPeriod { id: string; label: string; month: number; year: number; isLocked: boolean }

interface UsageRow {
  user: { id: string; fullName: string; role: string; profilePhotoUrl: string | null };
  targetId: string | null;
  actualId: string | null;
  fieldAppTarget: number;
  managerAppTarget: number;
  fieldAppActual: number;
  managerAppActual: number;
  fieldPct: number | null;
  managerPct: number | null;
  lastSyncedAt: string | null;
}

function statusColor(pct: number | null) {
  if (pct === null) return "text-muted-foreground bg-gray-50";
  if (pct >= 100) return "text-green-700 bg-green-50";
  if (pct >= 80) return "text-amber-700 bg-amber-50";
  return "text-red-700 bg-red-50";
}

function PctBadge({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span className={cn("text-xs px-2 py-0.5 rounded-full font-semibold", statusColor(pct))}>
      {pct}%
    </span>
  );
}

function EditableCell({
  value,
  onSave,
  suffix = "",
}: {
  value: number;
  onSave: (v: number) => Promise<void>;
  suffix?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value.toString());
  const [saving, setSaving] = useState(false);

  async function save() {
    const num = parseInt(draft, 10);
    if (isNaN(num) || num < 0) return;
    setSaving(true);
    try {
      await onSave(num);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <button
        onClick={() => { setDraft(value.toString()); setEditing(true); }}
        className="flex items-center gap-1 group"
      >
        <span className="text-sm font-medium">{value.toLocaleString()}{suffix}</span>
        <Edit2 className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" strokeWidth={2} />
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <input
        autoFocus
        type="number"
        min="0"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }}
        className="w-20 h-6 px-1 text-xs border border-input rounded focus:outline-none"
      />
      {saving
        ? <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" strokeWidth={2} />
        : <>
            <button onClick={save} className="p-0.5 rounded hover:bg-green-50"><Check className="w-3 h-3 text-green-600" strokeWidth={2} /></button>
            <button onClick={() => setEditing(false)} className="p-0.5 rounded hover:bg-red-50"><X className="w-3 h-3 text-red-400" strokeWidth={2} /></button>
          </>
      }
    </div>
  );
}

export default function UsageTargetsPage() {
  const { token } = useAuth();
  const { toast } = useToast();
  const [periods, setPeriods] = useState<KpiPeriod[]>([]);
  const [periodId, setPeriodId] = useState("");
  const [rows, setRows] = useState<UsageRow[]>([]);
  const [loading, setLoading] = useState(false);

  // Load periods — auto-create current month if none exist
  useEffect(() => {
    if (!token) return;
    api.get<KpiPeriod[]>("/kpi/periods", token).then(async (res) => {
      let list = Array.isArray(res) ? res : [];
      if (list.length === 0) {
        // Auto-create current month period
        const now = new Date();
        try {
          const created = await api.post<KpiPeriod>("/kpi/periods", {
            month: now.getMonth() + 1,
            year: now.getFullYear(),
          }, token);
          list = [created];
        } catch {}
      }
      setPeriods(list);
      if (list.length) setPeriodId(list[list.length - 1].id);
    }).catch(() => {});
  }, [token]);

  const fetchData = useCallback(async () => {
    if (!token || !periodId) return;
    setLoading(true);
    try {
      const res = await api.get<UsageRow[]>(`/workforce/usage-targets?periodId=${periodId}`, token);
      setRows(Array.isArray(res) ? res : []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [token, periodId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  async function saveTarget(userId: string, field: "fieldAppTarget" | "managerAppTarget", value: number) {
    if (!token || !periodId) return;
    const row = rows.find((r) => r.user.id === userId);
    try {
      await api.post("/workforce/usage-targets", {
        userId,
        periodId,
        fieldAppTarget: field === "fieldAppTarget" ? value : row?.fieldAppTarget ?? 0,
        managerAppTarget: field === "managerAppTarget" ? value : row?.managerAppTarget ?? 0,
      }, token);
      toast("Target updated", "success");
      fetchData();
    } catch (err: any) {
      toast(err?.message ?? "Failed to update", "error");
    }
  }

  async function saveActual(userId: string, field: "fieldAppActual" | "managerAppActual", value: number) {
    if (!token || !periodId) return;
    const row = rows.find((r) => r.user.id === userId);
    try {
      await api.post("/workforce/usage-actuals", {
        userId,
        periodId,
        fieldAppActual: field === "fieldAppActual" ? value : row?.fieldAppActual ?? 0,
        managerAppActual: field === "managerAppActual" ? value : row?.managerAppActual ?? 0,
      }, token);
      toast("Actual updated", "success");
      fetchData();
    } catch (err: any) {
      toast(err?.message ?? "Failed to update", "error");
    }
  }

  const selectedPeriod = periods.find((p) => p.id === periodId);

  // Summary stats
  const metTarget = rows.filter((r) => (r.fieldPct ?? 0) >= 100 || (r.managerPct ?? 0) >= 100).length;
  const atRisk    = rows.filter((r) => {
    const fp = r.fieldPct ?? 0; const mp = r.managerPct ?? 0;
    return (fp >= 80 && fp < 100) || (mp >= 80 && mp < 100);
  }).length;
  const missed = rows.filter((r) => (r.fieldPct !== null && r.fieldPct < 80) || (r.managerPct !== null && r.managerPct < 80)).length;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <Target className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Usage &amp; Targets</span>

        <div className="ml-auto flex items-center gap-2">
          <select
            value={periodId}
            onChange={(e) => setPeriodId(e.target.value)}
            className="h-7 px-2 text-xs border border-input rounded bg-white focus:outline-none"
          >
            {periods.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
          <button onClick={fetchData} className="h-7 w-7 flex items-center justify-center rounded border border-input hover:bg-gray-50 transition-colors">
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* Legend + stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Team Members", value: rows.length, color: "text-foreground" },
            { label: "Met Target", value: metTarget, color: "text-green-600" },
            { label: "At Risk (80–99%)", value: atRisk, color: "text-amber-600" },
            { label: "Missed (<80%)", value: missed, color: "text-red-600" },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <span className={cn("text-2xl font-bold", s.color)}>{s.value}</span>
            </div>
          ))}
        </div>

        {/* Info banner */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 mb-4 text-xs text-blue-700 flex items-center gap-2">
          <RefreshCw className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={2} />
          <span>Actuals sourced from Tarkie API (manual input available). Click any target or actual value to edit inline.</span>
        </div>

        {/* Table */}
        <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              {selectedPeriod ? `${selectedPeriod.label} — Field App & Manager App Usage` : "Usage & Targets"}
            </h2>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-500 inline-block" /> ≥100%</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500 inline-block" /> 80–99%</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-400 inline-block" /> &lt;80%</span>
            </div>
          </div>

          {!periodId ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
              Select a period to view usage data.
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
              <span className="text-sm">Loading...</span>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-gray-50/50">
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Team Member</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Role</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    <div className="flex items-center gap-1"><Smartphone className="w-3 h-3" strokeWidth={2} /> Field App Target</div>
                  </th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Field Actual</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Field %</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">
                    <div className="flex items-center gap-1"><Monitor className="w-3 h-3" strokeWidth={2} /> Manager App Target</div>
                  </th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Mgr Actual</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Mgr %</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Last Sync</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.user.id} className="border-b border-border last:border-0 hover:bg-gray-50/40 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Avatar name={row.user.fullName} src={row.user.profilePhotoUrl} size="xs" />
                        <span className="text-sm font-medium">{row.user.fullName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground capitalize">
                      {row.user.role.replace(/_/g, " ")}
                    </td>
                    <td className="px-4 py-3">
                      <EditableCell
                        value={row.fieldAppTarget}
                        onSave={(v) => saveTarget(row.user.id, "fieldAppTarget", v)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <EditableCell
                        value={row.fieldAppActual}
                        onSave={(v) => saveActual(row.user.id, "fieldAppActual", v)}
                      />
                    </td>
                    <td className="px-4 py-3"><PctBadge pct={row.fieldPct} /></td>
                    <td className="px-4 py-3">
                      <EditableCell
                        value={row.managerAppTarget}
                        onSave={(v) => saveTarget(row.user.id, "managerAppTarget", v)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <EditableCell
                        value={row.managerAppActual}
                        onSave={(v) => saveActual(row.user.id, "managerAppActual", v)}
                      />
                    </td>
                    <td className="px-4 py-3"><PctBadge pct={row.managerPct} /></td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {row.lastSyncedAt
                        ? new Date(row.lastSyncedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
                        : "—"}
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={9} className="text-center py-12 text-sm text-muted-foreground">
                      No team members found for this period.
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
