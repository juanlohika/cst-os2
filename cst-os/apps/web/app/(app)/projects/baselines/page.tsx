"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { cn, formatDate } from "@/lib/utils";
import { Plus, Layers, Check, Archive, AlertTriangle, Loader2, X, ChevronDown, ChevronRight } from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────────

interface PhaseNorm {
  phase: string;
  workingDays: number;
  description?: string;
}

interface BaselineVersion {
  id: string;
  projectType: string;
  versionLabel: string;
  isActive: boolean;
  totalWorkingDays: number;
  minDays: number;
  maxDays: number;
  phaseNorms: PhaseNorm[];
  notes: string | null;
  activatedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
}

// ── Constants ──────────────────────────────────────────────────────────────────

const PROJECT_TYPES = [
  "standard", "enterprise", "smb", "fast_track", "hypercare_extension",
] as const;

const PROJECT_TYPE_LABELS: Record<string, string> = {
  standard:             "Standard",
  enterprise:           "Enterprise",
  smb:                  "SMB",
  fast_track:           "Fast Track",
  hypercare_extension:  "Hypercare Extension",
};

const PHASE_LABELS: Record<string, string> = {
  pre_sales_handover: "Pre-Sales Handover",
  kickoff:            "Kickoff",
  discovery:          "Discovery",
  design:             "Design",
  development:        "Development",
  testing:            "Testing",
  training:           "Training",
  uat:                "UAT",
  go_live:            "Go Live",
  hypercare:          "Hypercare",
  closed:             "Closed",
};

const DEFAULT_PHASE_NORMS: PhaseNorm[] = [
  { phase: "pre_sales_handover", workingDays: 2 },
  { phase: "kickoff",            workingDays: 3 },
  { phase: "discovery",          workingDays: 10 },
  { phase: "design",             workingDays: 10 },
  { phase: "development",        workingDays: 20 },
  { phase: "testing",            workingDays: 10 },
  { phase: "training",           workingDays: 5 },
  { phase: "uat",                workingDays: 10 },
  { phase: "go_live",            workingDays: 3 },
  { phase: "hypercare",          workingDays: 30 },
];

// ── Create Modal ───────────────────────────────────────────────────────────────

interface CreateModalProps {
  token: string;
  onClose: () => void;
  onCreated: (v: BaselineVersion) => void;
}

function CreateModal({ token, onClose, onCreated }: CreateModalProps) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    projectType: "standard",
    versionLabel: `v${new Date().getFullYear()}.1`,
    minDays: 60,
    maxDays: 120,
    notes: "",
  });
  const [phases, setPhases] = useState<PhaseNorm[]>(DEFAULT_PHASE_NORMS);

  const total = phases.reduce((s, p) => s + (p.workingDays || 0), 0);

  function setF(key: string, val: string | number) {
    setForm((p) => ({ ...p, [key]: val }));
  }

  function updatePhase(idx: number, days: number) {
    setPhases((prev) => prev.map((p, i) => i === idx ? { ...p, workingDays: days } : p));
  }

  async function handleSave() {
    if (!form.versionLabel.trim()) {
      toast("Version label is required", "error");
      return;
    }
    setSaving(true);
    try {
      const created = await api.post<BaselineVersion>("/timeline-baselines", {
        projectType: form.projectType,
        versionLabel: form.versionLabel,
        totalWorkingDays: total,
        minDays: Number(form.minDays),
        maxDays: Number(form.maxDays),
        phaseNorms: phases,
        notes: form.notes || undefined,
      }, token);
      toast("Baseline version created", "success");
      onCreated(created);
    } catch (err: any) {
      toast(err?.message ?? "Failed to create", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-modal w-full max-w-lg flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0">
          <h2 className="text-sm font-semibold">New Baseline Version</h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100"><X className="w-4 h-4" /></button>
        </div>
        <div className="overflow-y-auto flex-1 px-5 py-4 flex flex-col gap-4">
          {/* Project Type + Label */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Project Type</label>
              <select
                value={form.projectType}
                onChange={(e) => setF("projectType", e.target.value)}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
              >
                {PROJECT_TYPES.map((t) => <option key={t} value={t}>{PROJECT_TYPE_LABELS[t] ?? t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Version Label</label>
              <input
                value={form.versionLabel}
                onChange={(e) => setF("versionLabel", e.target.value)}
                placeholder="e.g. v2025.1"
                className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
          </div>
          {/* Min / Max days */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Min Days</label>
              <input type="number" min={1} value={form.minDays} onChange={(e) => setF("minDays", parseInt(e.target.value))}
                className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Max Days</label>
              <input type="number" min={1} value={form.maxDays} onChange={(e) => setF("maxDays", parseInt(e.target.value))}
                className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
            </div>
          </div>
          {/* Phase norms table */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-muted-foreground">Phase Working Days</label>
              <span className="text-xs font-semibold text-blue-600">Total: {total} days</span>
            </div>
            <div className="border border-input rounded overflow-hidden">
              {phases.map((p, i) => (
                <div key={p.phase} className="flex items-center gap-3 px-3 py-2 border-b border-border last:border-0">
                  <span className="flex-1 text-xs text-foreground">{PHASE_LABELS[p.phase] ?? p.phase}</span>
                  <input
                    type="number"
                    min={0}
                    value={p.workingDays}
                    onChange={(e) => updatePhase(i, parseInt(e.target.value) || 0)}
                    className="w-16 h-6 px-2 text-xs border border-input rounded text-right focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                  <span className="text-xs text-muted-foreground w-6">days</span>
                </div>
              ))}
            </div>
          </div>
          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Notes</label>
            <textarea rows={2} value={form.notes} onChange={(e) => setF("notes", e.target.value)}
              placeholder="Optional notes about this version..."
              className="w-full px-3 py-2 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring resize-none" />
          </div>
          {/* Warning */}
          <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
            <span>Changes are non-retroactive. This version will only affect new timelines created after activation.</span>
          </div>
        </div>
        <div className="px-5 py-4 border-t border-border flex items-center justify-end gap-2 flex-shrink-0">
          <button onClick={onClose} className="h-8 px-4 text-sm border border-input rounded hover:bg-gray-50">Cancel</button>
          <button onClick={handleSave} disabled={saving}
            className="h-8 px-4 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5">
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Create Version
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Baseline Row ───────────────────────────────────────────────────────────────

function BaselineRow({ version, onActivate, onArchive }: {
  version: BaselineVersion;
  onActivate: (id: string) => void;
  onArchive: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const phases: PhaseNorm[] = Array.isArray(version.phaseNorms) ? version.phaseNorms : [];

  return (
    <div className={cn("bg-white rounded-lg border shadow-card", version.isActive ? "border-green-300" : "border-border", version.archivedAt && "opacity-60")}>
      <div className="flex items-center gap-3 px-4 py-3">
        <button onClick={() => setExpanded((v) => !v)} className="p-0.5 rounded hover:bg-gray-100">
          {expanded ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold">{version.versionLabel}</span>
            <span className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-600 border border-gray-200 rounded font-medium">
              {PROJECT_TYPE_LABELS[version.projectType] ?? version.projectType}
            </span>
            {version.isActive && (
              <span className="text-[10px] px-1.5 py-0.5 bg-green-100 text-green-700 border border-green-200 rounded font-medium flex items-center gap-0.5">
                <Check className="w-2.5 h-2.5" /> Active
              </span>
            )}
            {version.archivedAt && (
              <span className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-500 border border-gray-200 rounded font-medium">Archived</span>
            )}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {version.totalWorkingDays} working days · {version.minDays}–{version.maxDays} day range
            {version.activatedAt && ` · Activated ${formatDate(version.activatedAt)}`}
            {version.notes && ` · ${version.notes}`}
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {!version.isActive && !version.archivedAt && (
            <button
              onClick={() => onActivate(version.id)}
              className="h-7 px-2.5 text-xs bg-green-600 text-white rounded hover:bg-green-700 transition-colors flex items-center gap-1"
            >
              <Check className="w-3 h-3" /> Activate
            </button>
          )}
          {!version.archivedAt && (
            <button
              onClick={() => onArchive(version.id)}
              className="h-7 px-2.5 text-xs border border-input rounded hover:bg-gray-50 transition-colors flex items-center gap-1 text-muted-foreground"
            >
              <Archive className="w-3 h-3" /> Archive
            </button>
          )}
        </div>
      </div>
      {expanded && phases.length > 0 && (
        <div className="px-4 pb-3 border-t border-border">
          <div className="mt-3 grid grid-cols-2 gap-1">
            {phases.map((p) => (
              <div key={p.phase} className="flex items-center justify-between py-1 px-2 rounded bg-gray-50 text-xs">
                <span className="text-muted-foreground">{PHASE_LABELS[p.phase] ?? p.phase}</span>
                <span className="font-medium">{p.workingDays}d</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function TimelineBaselinesPage() {
  const { token } = useAuth();
  const { toast } = useToast();
  const [versions, setVersions] = useState<BaselineVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [typeFilter, setTypeFilter] = useState("");

  const fetchVersions = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = typeFilter ? `?projectType=${typeFilter}` : "";
      const data = await api.get<BaselineVersion[]>(`/timeline-baselines${params}`, token);
      setVersions(Array.isArray(data) ? data : []);
    } catch {
      toast("Failed to load baselines", "error");
    } finally {
      setLoading(false);
    }
  }, [token, typeFilter]);

  useEffect(() => { fetchVersions(); }, [fetchVersions]);

  async function handleActivate(id: string) {
    try {
      const updated = await api.post<BaselineVersion>(`/timeline-baselines/${id}/activate`, {}, token!);
      setVersions((prev) => prev.map((v) => {
        if (v.projectType === updated.projectType) return { ...v, isActive: v.id === id, archivedAt: v.id !== id && v.isActive ? new Date().toISOString() : v.archivedAt };
        return v;
      }));
      toast("Baseline activated", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to activate", "error");
    }
  }

  async function handleArchive(id: string) {
    try {
      await api.post<BaselineVersion>(`/timeline-baselines/${id}/archive`, {}, token!);
      setVersions((prev) => prev.map((v) => v.id === id ? { ...v, isActive: false, archivedAt: new Date().toISOString() } : v));
      toast("Baseline archived", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to archive", "error");
    }
  }

  function handleCreated(v: BaselineVersion) {
    setVersions((prev) => [v, ...prev]);
    setShowCreate(false);
  }

  // Group by project type
  const grouped: Record<string, BaselineVersion[]> = {};
  for (const v of versions) {
    if (!grouped[v.projectType]) grouped[v.projectType] = [];
    grouped[v.projectType].push(v);
  }

  const displayTypes = typeFilter ? [typeFilter] : Object.keys(grouped).sort();

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="filter-bar gap-2">
        <span className="text-sm font-semibold">Timeline Baselines</span>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-7 px-2 text-xs border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <option value="">All Project Types</option>
          {PROJECT_TYPES.map((t) => <option key={t} value={t}>{PROJECT_TYPE_LABELS[t]}</option>)}
        </select>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex items-start gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1">
            <AlertTriangle className="w-3 h-3 flex-shrink-0 mt-0.5" />
            <span>Changes are non-retroactive — only affects new timelines</span>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            New Version
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm">Loading...</span>
          </div>
        ) : versions.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-60 gap-3 text-muted-foreground">
            <Layers className="w-8 h-8" strokeWidth={1.5} />
            <p className="text-sm">No baseline versions yet.</p>
            <button onClick={() => setShowCreate(true)} className="text-xs text-blue-600 hover:underline">
              Create the first baseline
            </button>
          </div>
        ) : (
          <div className="max-w-3xl flex flex-col gap-8">
            {displayTypes.map((type) => (
              <div key={type}>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
                  {PROJECT_TYPE_LABELS[type] ?? type}
                </h3>
                <div className="flex flex-col gap-3">
                  {(grouped[type] ?? []).map((v) => (
                    <BaselineRow
                      key={v.id}
                      version={v}
                      onActivate={handleActivate}
                      onArchive={handleArchive}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showCreate && (
        <CreateModal
          token={token!}
          onClose={() => setShowCreate(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}
