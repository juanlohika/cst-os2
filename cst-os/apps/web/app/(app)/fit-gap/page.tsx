"use client";

import { useState, useEffect } from "react";
import { Search, Plus, Layers, Trash2, Save, ChevronDown } from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { cn, formatDate, STATUS_COLORS } from "@/lib/utils";

// ── Types ──────────────────────────────────────────────────────────────────────

interface FitGapRow {
  id?: string;
  processArea: string;
  clientCurrentProcess?: string;
  tarkieStandardCapability?: string;
  gapDescription?: string;
  gapType: "fit" | "partial_fit" | "gap";
  recommendation?: string;
  effortEstimate?: "low" | "medium" | "high";
  priority?: "critical" | "high" | "medium" | "low";
  rfaRequired?: boolean;
}

interface FitGap {
  id: string;
  status: string;
  rows: FitGapRow[];
  createdAt: string;
  project: { id: string; projectName: string } | null;
  client: { id: string; companyName: string } | null;
  meeting: { id: string; title: string; meetingDate: string } | null;
  createdBy: { id: string; fullName: string } | null;
}

interface ClientOption { id: string; companyName: string }
interface ProjectOption { id: string; projectName: string }

// ── Constants ──────────────────────────────────────────────────────────────────

const GAP_TYPE_LABELS: Record<string, string> = {
  fit: "Fit", partial_fit: "Partial Fit", gap: "Gap",
};

const GAP_TYPE_COLORS: Record<string, string> = {
  fit: "text-green-700 bg-green-50 border-green-200",
  partial_fit: "text-yellow-700 bg-yellow-50 border-yellow-200",
  gap: "text-red-700 bg-red-50 border-red-200",
};

const EFFORT_LABELS: Record<string, string> = { low: "Low", medium: "Medium", high: "High" };
const EFFORT_COLORS: Record<string, string> = {
  low: "text-green-600 bg-green-50 border-green-200",
  medium: "text-yellow-600 bg-yellow-50 border-yellow-200",
  high: "text-red-600 bg-red-50 border-red-200",
};

const PRIORITY_COLORS: Record<string, string> = {
  critical: "text-red-700 bg-red-50 border-red-200",
  high: "text-orange-600 bg-orange-50 border-orange-200",
  medium: "text-yellow-600 bg-yellow-50 border-yellow-200",
  low: "text-blue-600 bg-blue-50 border-blue-200",
};

const FITGAP_STATUS_COLORS: Record<string, string> = {
  draft: "text-gray-600 bg-gray-50 border-gray-200",
  in_review: "text-blue-600 bg-blue-50 border-blue-200",
  approved: "text-green-600 bg-green-50 border-green-200",
};

const EMPTY_ROW: () => FitGapRow = () => ({
  processArea: "",
  gapType: "gap",
  clientCurrentProcess: "",
  tarkieStandardCapability: "",
  gapDescription: "",
  recommendation: "",
  effortEstimate: "medium",
  priority: "medium",
  rfaRequired: false,
});

// ── Page ───────────────────────────────────────────────────────────────────────

export default function FitGapPage() {
  const { token } = useAuth();
  const { toast } = useToast();

  const [fitGaps, setFitGaps] = useState<FitGap[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [clientFilter, setClientFilter] = useState("");
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);

  // Selected analysis for inline editing
  const [selected, setSelected] = useState<FitGap | null>(null);
  const [editRows, setEditRows] = useState<FitGapRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ projectId: "", clientId: "" });
  const [creating, setCreating] = useState(false);

  // ── Data loading ─────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    Promise.all([
      api.get<any>("/fit-gap", token),
      api.get<any>("/clients", token),
    ]).then(([fg, cl]) => {
      setFitGaps(fg.data ?? []);
      setClients(cl.data ?? []);
    }).catch(() => toast("Failed to load data", "error"))
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    if (!token || !createForm.clientId) { setProjects([]); return; }
    api.get<any>(`/projects?clientId=${createForm.clientId}`, token)
      .then(r => setProjects(r.data ?? []))
      .catch(() => {});
  }, [token, createForm.clientId]);

  // ── Filtered list ─────────────────────────────────────────────────────────────

  const filtered = fitGaps.filter(fg => {
    if (clientFilter && fg.client?.id !== clientFilter) return false;
    const q = search.toLowerCase();
    return !q || fg.project?.projectName.toLowerCase().includes(q) || fg.client?.companyName.toLowerCase().includes(q);
  });

  // ── Select analysis ───────────────────────────────────────────────────────────

  function selectFitGap(fg: FitGap) {
    setSelected(fg);
    setEditRows(JSON.parse(JSON.stringify(fg.rows ?? [])));
    setDirty(false);
  }

  // ── Row editing ───────────────────────────────────────────────────────────────

  function updateRow(idx: number, field: keyof FitGapRow, value: any) {
    setEditRows(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
    setDirty(true);
  }

  function addRow() {
    setEditRows(prev => [...prev, EMPTY_ROW()]);
    setDirty(true);
  }

  function removeRow(idx: number) {
    setEditRows(prev => prev.filter((_, i) => i !== idx));
    setDirty(true);
  }

  async function saveRows() {
    if (!selected || !token) return;
    setSaving(true);
    try {
      const updated = await api.patch<FitGap>(`/fit-gap/${selected.id}`, { rows: editRows }, token);
      setFitGaps(prev => prev.map(fg => fg.id === updated.id ? updated : fg));
      setSelected(updated);
      setDirty(false);
      toast("Saved successfully", "success");
    } catch (err: any) {
      toast(err?.message ?? "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  // ── Create new analysis ───────────────────────────────────────────────────────

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !createForm.projectId || !createForm.clientId) return;
    setCreating(true);
    try {
      const created = await api.post<FitGap>("/fit-gap", { ...createForm, rows: [] }, token);
      setFitGaps(prev => [created, ...prev]);
      setShowCreate(false);
      setCreateForm({ projectId: "", clientId: "" });
      selectFitGap(created);
      toast("Fit-Gap analysis created", "success");
    } catch (err: any) {
      toast(err?.message ?? "Create failed", "error");
    } finally {
      setCreating(false);
    }
  }

  // ── Gap summary ───────────────────────────────────────────────────────────────

  function gapSummary(rows: FitGapRow[]) {
    const fits = rows.filter(r => r.gapType === "fit").length;
    const partials = rows.filter(r => r.gapType === "partial_fit").length;
    const gaps = rows.filter(r => r.gapType === "gap").length;
    return { fits, partials, gaps, total: rows.length };
  }

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full">
      {/* Filter bar */}
      <div className="filter-bar">
        <span className="text-sm font-semibold text-foreground">Fit-Gap Analysis</span>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <input
            className="h-8 pl-8 pr-3 text-sm border border-input rounded bg-white w-48"
            placeholder="Search…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select
          className="h-8 px-2 text-sm border border-input rounded bg-white"
          value={clientFilter}
          onChange={e => setClientFilter(e.target.value)}
        >
          <option value="">All Clients</option>
          {clients.map(c => <option key={c.id} value={c.id}>{c.companyName}</option>)}
        </select>
        <Button size="sm" onClick={() => setShowCreate(true)}>
          <Plus className="w-3.5 h-3.5 mr-1" /> New Analysis
        </Button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Left sidebar — analysis list */}
        <div className="w-72 flex-shrink-0 border-r border-border overflow-y-auto bg-white">
          {loading ? (
            <div className="p-4 text-sm text-muted-foreground">Loading…</div>
          ) : filtered.length === 0 ? (
            <div className="p-6 flex flex-col items-center gap-2 text-center">
              <Layers className="w-7 h-7 text-muted-foreground" strokeWidth={1.5} />
              <p className="text-sm text-muted-foreground">No analyses yet</p>
            </div>
          ) : (
            filtered.map(fg => {
              const { fits, partials, gaps, total } = gapSummary(fg.rows);
              return (
                <button
                  key={fg.id}
                  onClick={() => selectFitGap(fg)}
                  className={cn(
                    "w-full text-left px-4 py-3 border-b border-border hover:bg-muted/40 transition-colors",
                    selected?.id === fg.id && "bg-blue-50 border-l-2 border-l-blue-500"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">
                        {fg.project?.projectName ?? "No project"}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">{fg.client?.companyName}</p>
                    </div>
                    <span className={cn("text-xs px-1.5 py-0.5 rounded border shrink-0", FITGAP_STATUS_COLORS[fg.status] ?? "text-gray-600 bg-gray-50 border-gray-200")}>
                      {fg.status}
                    </span>
                  </div>
                  {total > 0 && (
                    <div className="flex gap-2 mt-1.5">
                      <span className="text-xs text-green-600">{fits} fit</span>
                      <span className="text-xs text-yellow-600">{partials} partial</span>
                      <span className="text-xs text-red-600">{gaps} gap</span>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground mt-1">{formatDate(fg.createdAt)}</p>
                </button>
              );
            })
          )}
        </div>

        {/* Main content — inline editable table */}
        <div className="flex-1 overflow-auto p-6">
          {!selected ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
              <Layers className="w-10 h-10 text-muted-foreground" strokeWidth={1.5} />
              <p className="text-sm text-muted-foreground">Select an analysis or create a new one</p>
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-border shadow-card">
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    {selected.project?.projectName ?? "Unnamed"} — Fit-Gap
                  </h2>
                  <p className="text-xs text-muted-foreground">{selected.client?.companyName} · {formatDate(selected.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  {dirty && (
                    <span className="text-xs text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">Unsaved changes</span>
                  )}
                  <Button size="sm" variant="outline" onClick={addRow}>
                    <Plus className="w-3.5 h-3.5 mr-1" /> Add Row
                  </Button>
                  <Button size="sm" onClick={saveRows} disabled={!dirty || saving}>
                    <Save className="w-3.5 h-3.5 mr-1" /> {saving ? "Saving…" : "Save"}
                  </Button>
                </div>
              </div>

              {/* Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/30">
                      <th className="px-3 py-2 text-left font-medium text-muted-foreground w-36">Process Area</th>
                      <th className="px-3 py-2 text-left font-medium text-muted-foreground w-32">Gap Type</th>
                      <th className="px-3 py-2 text-left font-medium text-muted-foreground w-44">Current Process</th>
                      <th className="px-3 py-2 text-left font-medium text-muted-foreground w-44">Standard Capability</th>
                      <th className="px-3 py-2 text-left font-medium text-muted-foreground w-44">Gap Description</th>
                      <th className="px-3 py-2 text-left font-medium text-muted-foreground w-44">Recommendation</th>
                      <th className="px-3 py-2 text-left font-medium text-muted-foreground w-24">Effort</th>
                      <th className="px-3 py-2 text-left font-medium text-muted-foreground w-24">Priority</th>
                      <th className="px-3 py-2 text-center font-medium text-muted-foreground w-16">RFA?</th>
                      <th className="px-2 py-2 w-8" />
                    </tr>
                  </thead>
                  <tbody>
                    {editRows.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-4 py-8 text-center text-muted-foreground">
                          No rows yet — click "Add Row" to start
                        </td>
                      </tr>
                    ) : (
                      editRows.map((row, idx) => (
                        <tr key={idx} className="border-b border-border hover:bg-muted/20">
                          <td className="px-2 py-1.5">
                            <input
                              className="w-full h-7 px-2 text-xs border border-input rounded bg-white"
                              value={row.processArea}
                              onChange={e => updateRow(idx, "processArea", e.target.value)}
                              placeholder="Process area"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <select
                              className={cn("w-full h-7 px-1.5 text-xs border rounded", GAP_TYPE_COLORS[row.gapType])}
                              value={row.gapType}
                              onChange={e => updateRow(idx, "gapType", e.target.value)}
                            >
                              <option value="fit">Fit</option>
                              <option value="partial_fit">Partial Fit</option>
                              <option value="gap">Gap</option>
                            </select>
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              className="w-full h-7 px-2 text-xs border border-input rounded bg-white"
                              value={row.clientCurrentProcess ?? ""}
                              onChange={e => updateRow(idx, "clientCurrentProcess", e.target.value)}
                              placeholder="Client's current process"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              className="w-full h-7 px-2 text-xs border border-input rounded bg-white"
                              value={row.tarkieStandardCapability ?? ""}
                              onChange={e => updateRow(idx, "tarkieStandardCapability", e.target.value)}
                              placeholder="Standard capability"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              className="w-full h-7 px-2 text-xs border border-input rounded bg-white"
                              value={row.gapDescription ?? ""}
                              onChange={e => updateRow(idx, "gapDescription", e.target.value)}
                              placeholder="Describe the gap"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              className="w-full h-7 px-2 text-xs border border-input rounded bg-white"
                              value={row.recommendation ?? ""}
                              onChange={e => updateRow(idx, "recommendation", e.target.value)}
                              placeholder="Recommendation"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <select
                              className={cn("w-full h-7 px-1.5 text-xs border rounded", EFFORT_COLORS[row.effortEstimate ?? "medium"])}
                              value={row.effortEstimate ?? "medium"}
                              onChange={e => updateRow(idx, "effortEstimate", e.target.value)}
                            >
                              <option value="low">Low</option>
                              <option value="medium">Medium</option>
                              <option value="high">High</option>
                            </select>
                          </td>
                          <td className="px-2 py-1.5">
                            <select
                              className={cn("w-full h-7 px-1.5 text-xs border rounded", PRIORITY_COLORS[row.priority ?? "medium"])}
                              value={row.priority ?? "medium"}
                              onChange={e => updateRow(idx, "priority", e.target.value)}
                            >
                              <option value="critical">Critical</option>
                              <option value="high">High</option>
                              <option value="medium">Medium</option>
                              <option value="low">Low</option>
                            </select>
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <input
                              type="checkbox"
                              checked={row.rfaRequired ?? false}
                              onChange={e => updateRow(idx, "rfaRequired", e.target.checked)}
                              className="w-4 h-4 rounded border-input accent-blue-600"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <button
                              onClick={() => removeRow(idx)}
                              className="w-6 h-6 flex items-center justify-center rounded hover:bg-red-50 text-muted-foreground hover:text-red-600 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Summary footer */}
              {editRows.length > 0 && (() => {
                const { fits, partials, gaps } = gapSummary(editRows);
                const rfaCount = editRows.filter(r => r.rfaRequired).length;
                return (
                  <div className="flex items-center gap-4 px-4 py-2 bg-muted/20 border-t border-border text-xs text-muted-foreground">
                    <span>{editRows.length} row{editRows.length !== 1 ? "s" : ""}</span>
                    <span className="text-green-600">{fits} fit</span>
                    <span className="text-yellow-600">{partials} partial</span>
                    <span className="text-red-600">{gaps} gap</span>
                    {rfaCount > 0 && <span className="text-orange-600">{rfaCount} RFA required</span>}
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <form onSubmit={handleCreate} className="bg-white rounded-lg shadow-xl w-96 p-6 flex flex-col gap-4">
            <h2 className="text-sm font-semibold">New Fit-Gap Analysis</h2>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Client *</label>
              <select
                className="h-8 px-2 text-sm border border-input rounded bg-white"
                value={createForm.clientId}
                onChange={e => setCreateForm(f => ({ ...f, clientId: e.target.value, projectId: "" }))}
                required
              >
                <option value="">Select client…</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.companyName}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Project *</label>
              <select
                className="h-8 px-2 text-sm border border-input rounded bg-white"
                value={createForm.projectId}
                onChange={e => setCreateForm(f => ({ ...f, projectId: e.target.value }))}
                required
                disabled={!createForm.clientId}
              >
                <option value="">Select project…</option>
                {projects.map(p => <option key={p.id} value={p.id}>{p.projectName}</option>)}
              </select>
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={creating}>
                {creating ? "Creating…" : "Create"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
