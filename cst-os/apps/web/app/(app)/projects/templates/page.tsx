"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  LayoutTemplate, Plus, ChevronDown, ChevronRight, Edit2, Loader2, X,
  Flag, Eye, EyeOff, Trash2, ArrowLeft, CheckCircle2, Archive, Clock,
} from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────

interface DefaultTask {
  id: string;
  code: string;
  title: string;
  taskType: string;
  estimatedHours: number;
  assignedToProjectRole: string | null;
  description: string | null;
  isMilestone: boolean;
  isExternal: boolean;
  sortOrder: number;
}

interface TemplateMilestone {
  id: string;
  phase: string;
  sortOrder: number;
  title: string;
  defaultTasks: DefaultTask[];
}

interface TemplatePhase {
  id: string;
  phase: string;
  sortOrder: number;
  normDays: number | null;
  minDays: number | null;
  maxDays: number | null;
  milestones: TemplateMilestone[];
}

interface ProjectTemplate {
  id: string;
  code: string;
  name: string;
  description: string | null;
  projectType: string;
  totalHours: number | null;
  status: string;
  version: number;
  publishedAt: string | null;
  parentTemplateId: string | null;
  phases: TemplatePhase[];
}

// ── Constants ──────────────────────────────────────────────────────────────

const PROJECT_TYPES = ["new_implementation", "re_implementation", "expansion", "customization"];
const TYPE_LABELS: Record<string, string> = {
  new_implementation: "New Implementation",
  re_implementation: "Re-Implementation",
  expansion: "Expansion",
  customization: "Customization",
};
const TYPE_COLORS: Record<string, string> = {
  new_implementation: "bg-blue-100 text-blue-700 border-blue-200",
  re_implementation: "bg-violet-100 text-violet-700 border-violet-200",
  expansion: "bg-emerald-100 text-emerald-700 border-emerald-200",
  customization: "bg-amber-100 text-amber-700 border-amber-200",
};
const PHASE_LABELS: Record<string, string> = {
  pre_sales_handover: "Pre-Sales Handover", kickoff: "Kickoff", discovery: "Discovery",
  design: "Design", development: "Development", testing: "Testing", training: "Training",
  uat: "UAT", go_live: "Go-Live", hypercare: "Hypercare", turnover_to_maintenance: "Turnover",
};
const TASK_TYPES = [
  "implementation", "customization", "training", "meeting", "admin", "rfa", "system_admin",
];
const PROJECT_ROLES = [
  { value: "project_manager", label: "Project Manager" },
  { value: "project_support", label: "Project Support" },
  { value: "unassigned", label: "Unassigned" },
];

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600 border-gray-200",
  published: "bg-green-100 text-green-700 border-green-200",
  archived: "bg-amber-100 text-amber-700 border-amber-200",
};
const STATUS_LABELS: Record<string, string> = {
  draft: "Draft", published: "Published", archived: "Archived",
};
const STATUS_ICONS: Record<string, React.ReactNode> = {
  draft: <Clock className="w-3 h-3" strokeWidth={2} />,
  published: <CheckCircle2 className="w-3 h-3" strokeWidth={2} />,
  archived: <Archive className="w-3 h-3" strokeWidth={2} />,
};

// ── TaskRow ────────────────────────────────────────────────────────────────

function TaskRow({
  task,
  token,
  onUpdated,
  onDeleted,
}: {
  task: DefaultTask;
  token: string;
  onUpdated: (t: DefaultTask) => void;
  onDeleted: (id: string) => void;
}) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ ...task, estimatedHours: String(task.estimatedHours) });
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      const updated = await api.patch<DefaultTask>(`/projects/template-tasks/${task.id}`, {
        title: form.title,
        taskType: form.taskType,
        estimatedHours: parseFloat(form.estimatedHours) || 0,
        assignedToProjectRole: form.assignedToProjectRole || undefined,
        description: form.description || undefined,
        isMilestone: form.isMilestone,
        isExternal: form.isExternal,
      }, token);
      onUpdated(updated);
      setEditing(false);
      toast("Task updated", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to update", "error");
    } finally { setSaving(false); }
  }

  async function handleDelete() {
    if (!confirm("Delete this task?")) return;
    try {
      await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/projects/template-tasks/${task.id}`, {
        method: "DELETE", headers: { Authorization: `Bearer ${token}` }
      });
      onDeleted(task.id);
      toast("Task deleted", "success");
    } catch { toast("Failed to delete", "error"); }
  }

  if (editing) {
    return (
      <div className="px-3 py-3 bg-blue-50 border-b border-border flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <input value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="Task title" autoFocus
            className="col-span-2 h-7 px-2 text-xs border border-input rounded focus:outline-none bg-white" />
          <select value={form.taskType} onChange={(e) => setForm((p) => ({ ...p, taskType: e.target.value }))}
            className="h-7 px-1 text-xs border border-input rounded focus:outline-none bg-white">
            {TASK_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
          </select>
          <input type="number" value={form.estimatedHours} onChange={(e) => setForm((p) => ({ ...p, estimatedHours: e.target.value }))}
            placeholder="Est. hours"
            className="h-7 px-2 text-xs border border-input rounded focus:outline-none bg-white" />
          <select value={form.assignedToProjectRole ?? ""} onChange={(e) => setForm((p) => ({ ...p, assignedToProjectRole: e.target.value || null }))}
            className="h-7 px-1 text-xs border border-input rounded focus:outline-none bg-white">
            <option value="">Assign to role...</option>
            {PROJECT_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 cursor-pointer text-xs">
              <input type="checkbox" checked={form.isMilestone} onChange={(e) => setForm((p) => ({ ...p, isMilestone: e.target.checked }))} />
              <Flag className="w-3 h-3 text-amber-500" strokeWidth={2} /> Milestone
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer text-xs">
              <input type="checkbox" checked={form.isExternal} onChange={(e) => setForm((p) => ({ ...p, isExternal: e.target.checked }))} />
              <Eye className="w-3 h-3 text-blue-500" strokeWidth={2} /> Client-visible
            </label>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setEditing(false)} className="h-6 px-2 text-xs rounded border border-input hover:bg-white/80">Cancel</button>
          <button onClick={handleSave} disabled={saving}
            className="h-6 px-2 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1">
            {saving ? <Loader2 className="w-2.5 h-2.5 animate-spin" strokeWidth={2} /> : null} Save
          </button>
        </div>
      </div>
    );
  }

  const roleLabel = PROJECT_ROLES.find((r) => r.value === task.assignedToProjectRole)?.label;

  return (
    <div className={cn("flex items-center gap-2 px-3 py-2 border-b border-border last:border-b-0 group hover:bg-gray-50/50",
      task.isMilestone && "bg-amber-50/40")}>
      <div className="flex items-center gap-1.5 flex-shrink-0">
        {task.isMilestone && (
          <span title="Milestone"><Flag className="w-3 h-3 text-amber-500" strokeWidth={2} /></span>
        )}
        {task.isExternal ? (
          <span title="Visible to client"><Eye className="w-3 h-3 text-blue-500" strokeWidth={2} /></span>
        ) : (
          <span title="Internal only"><EyeOff className="w-3 h-3 text-gray-400" strokeWidth={2} /></span>
        )}
      </div>
      <span className="text-xs font-medium flex-1 truncate">{task.title}</span>
      <span className="text-[10px] text-muted-foreground hidden sm:block">{task.taskType.replace(/_/g, " ")}</span>
      {task.estimatedHours > 0 && (
        <span className="text-[10px] text-muted-foreground">{task.estimatedHours}h</span>
      )}
      {roleLabel && (
        <span className="text-[10px] text-muted-foreground hidden md:block bg-gray-100 px-1.5 py-0.5 rounded">{roleLabel}</span>
      )}
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button onClick={() => setEditing(true)} className="p-1 rounded hover:bg-gray-200">
          <Edit2 className="w-3 h-3 text-muted-foreground" strokeWidth={2} />
        </button>
        <button onClick={handleDelete} className="p-1 rounded hover:bg-red-100">
          <Trash2 className="w-3 h-3 text-red-400" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}

// ── AddTaskRow ─────────────────────────────────────────────────────────────

function AddTaskRow({
  milestoneId,
  token,
  onAdded,
  onCancel,
}: {
  milestoneId: string;
  token: string;
  onAdded: (t: DefaultTask) => void;
  onCancel: () => void;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState({
    title: "",
    taskType: "implementation",
    estimatedHours: "2",
    assignedToProjectRole: "",
    isMilestone: false,
    isExternal: false,
  });
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      const code = `TASK_${milestoneId.slice(0, 6)}_${Date.now()}`;
      const created = await api.post<DefaultTask>("/projects/template-tasks", {
        milestoneId,
        code,
        title: form.title,
        taskType: form.taskType,
        estimatedHours: parseFloat(form.estimatedHours) || 0,
        assignedToProjectRole: form.assignedToProjectRole || undefined,
        isMilestone: form.isMilestone,
        isExternal: form.isExternal,
      }, token);
      onAdded(created);
      toast("Task added", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to add task", "error");
    } finally { setSaving(false); }
  }

  return (
    <div className="px-3 py-3 bg-blue-50/60 border-b border-border flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <input value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
          onKeyDown={(e) => { if (e.key === "Enter") handleSave(); if (e.key === "Escape") onCancel(); }}
          placeholder="Task title" autoFocus
          className="col-span-2 h-7 px-2 text-xs border border-input rounded focus:outline-none bg-white" />
        <select value={form.taskType} onChange={(e) => setForm((p) => ({ ...p, taskType: e.target.value }))}
          className="h-7 px-1 text-xs border border-input rounded focus:outline-none bg-white">
          {TASK_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
        </select>
        <input type="number" value={form.estimatedHours} onChange={(e) => setForm((p) => ({ ...p, estimatedHours: e.target.value }))}
          placeholder="Est. hours"
          className="h-7 px-2 text-xs border border-input rounded focus:outline-none bg-white" />
        <select value={form.assignedToProjectRole} onChange={(e) => setForm((p) => ({ ...p, assignedToProjectRole: e.target.value }))}
          className="h-7 px-1 text-xs border border-input rounded focus:outline-none bg-white">
          <option value="">Assign to role...</option>
          {PROJECT_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-1.5 cursor-pointer text-xs">
            <input type="checkbox" checked={form.isMilestone} onChange={(e) => setForm((p) => ({ ...p, isMilestone: e.target.checked }))} />
            <Flag className="w-3 h-3 text-amber-500" strokeWidth={2} /> Milestone
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer text-xs">
            <input type="checkbox" checked={form.isExternal} onChange={(e) => setForm((p) => ({ ...p, isExternal: e.target.checked }))} />
            <Eye className="w-3 h-3 text-blue-500" strokeWidth={2} /> Visible to client
          </label>
        </div>
      </div>
      <div className="flex gap-2">
        <button onClick={onCancel} className="h-6 px-2 text-xs rounded border border-input hover:bg-white/80">Cancel</button>
        <button onClick={handleSave} disabled={!form.title.trim() || saving}
          className="h-6 px-2 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1">
          {saving ? <Loader2 className="w-2.5 h-2.5 animate-spin" strokeWidth={2} /> : null} Add Task
        </button>
      </div>
    </div>
  );
}

// ── PhaseNormsRow ──────────────────────────────────────────────────────────

function PhaseNormsRow({ phase, token, onUpdated }: {
  phase: TemplatePhase;
  token: string;
  onUpdated: (updated: Partial<TemplatePhase>) => void;
}) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    normDays: String(phase.normDays ?? ""),
    minDays: String(phase.minDays ?? ""),
    maxDays: String(phase.maxDays ?? ""),
  });
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      await api.patch(`/projects/template-phases/${phase.id}/norms`, {
        normDays: form.normDays ? parseInt(form.normDays) : undefined,
        minDays: form.minDays ? parseInt(form.minDays) : undefined,
        maxDays: form.maxDays ? parseInt(form.maxDays) : undefined,
      }, token);
      onUpdated({
        normDays: form.normDays ? parseInt(form.normDays) : null,
        minDays: form.minDays ? parseInt(form.minDays) : null,
        maxDays: form.maxDays ? parseInt(form.maxDays) : null,
      });
      setEditing(false);
      toast("Phase norms updated", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to update", "error");
    } finally { setSaving(false); }
  }

  if (editing) {
    return (
      <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 border-t border-border">
        <span className="text-[10px] text-muted-foreground uppercase tracking-wide w-24">Phase Days</span>
        <div className="flex items-center gap-1.5">
          <input type="number" value={form.minDays} onChange={(e) => setForm((p) => ({ ...p, minDays: e.target.value }))}
            placeholder="Min" className="w-14 h-6 px-2 text-xs border border-input rounded focus:outline-none bg-white" />
          <span className="text-[10px] text-muted-foreground">–</span>
          <input type="number" value={form.normDays} onChange={(e) => setForm((p) => ({ ...p, normDays: e.target.value }))}
            placeholder="Norm" className="w-16 h-6 px-2 text-xs border border-input rounded focus:outline-none bg-white font-medium" />
          <span className="text-[10px] text-muted-foreground">–</span>
          <input type="number" value={form.maxDays} onChange={(e) => setForm((p) => ({ ...p, maxDays: e.target.value }))}
            placeholder="Max" className="w-14 h-6 px-2 text-xs border border-input rounded focus:outline-none bg-white" />
          <span className="text-[10px] text-muted-foreground">working days</span>
        </div>
        <button onClick={() => setEditing(false)} className="h-6 px-2 text-xs rounded border border-input hover:bg-white/80 ml-2">Cancel</button>
        <button onClick={handleSave} disabled={saving}
          className="h-6 px-2 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1">
          {saving ? <Loader2 className="w-2.5 h-2.5 animate-spin" strokeWidth={2} /> : null} Save
        </button>
      </div>
    );
  }

  const hasNorms = phase.normDays || phase.minDays || phase.maxDays;
  return (
    <div className="flex items-center gap-2 px-4 py-1.5 bg-gray-50/60 border-t border-border group">
      <span className="text-[10px] text-muted-foreground uppercase tracking-wide">Norm:</span>
      {hasNorms ? (
        <span className="text-[10px] text-muted-foreground">
          {phase.minDays ?? "?"} – <strong>{phase.normDays ?? "?"}</strong> – {phase.maxDays ?? "?"} working days
        </span>
      ) : (
        <span className="text-[10px] text-muted-foreground/60 italic">No norm set</span>
      )}
      <button onClick={() => setEditing(true)}
        className="ml-1 opacity-0 group-hover:opacity-100 flex items-center gap-0.5 text-[10px] text-blue-600 hover:underline transition-opacity">
        <Edit2 className="w-2.5 h-2.5" strokeWidth={2} /> Edit
      </button>
    </div>
  );
}

// ── TemplateModal ─────────────────────────────────────────────────────────

function TemplateModal({ template, onClose, onSaved }: {
  template: Partial<ProjectTemplate> | null;
  onClose: () => void;
  onSaved: (t: ProjectTemplate) => void;
}) {
  const { token } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({
    code: template?.code ?? "",
    name: template?.name ?? "",
    description: template?.description ?? "",
    projectType: template?.projectType ?? "new_implementation",
    totalHours: template?.totalHours?.toString() ?? "",
  });
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!form.name.trim() || !form.code.trim() || !token) return;
    setSaving(true);
    try {
      const payload = {
        code: form.code,
        name: form.name,
        description: form.description || undefined,
        projectType: form.projectType,
        totalHours: form.totalHours ? parseFloat(form.totalHours) : undefined,
      };
      const saved = template?.id
        ? await api.patch<ProjectTemplate>(`/projects/templates/${template.id}`, payload, token)
        : await api.post<ProjectTemplate>("/projects/templates", payload, token);
      toast("Template saved", "success");
      onSaved(saved);
      onClose();
    } catch (err: any) {
      toast(err?.message ?? "Failed to save", "error");
    } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-border shadow-modal w-full max-w-lg flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="text-sm font-semibold">{template?.id ? "Edit Template" : "New Template"}</h2>
          <button onClick={onClose}><X className="w-4 h-4" strokeWidth={2} /></button>
        </div>
        <div className="p-5 flex flex-col gap-3">
          {!template?.id && (
            <p className="text-xs text-muted-foreground bg-blue-50 border border-blue-100 rounded px-3 py-2">
              A new version is created automatically if a template with the same code already exists.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">Code *</label>
              <input value={form.code} onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                disabled={!!template?.id}
                placeholder="e.g. NCI_STD"
                className="h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring disabled:bg-gray-50 disabled:text-muted-foreground" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">Project Type</label>
              <select value={form.projectType} onChange={(e) => setForm((p) => ({ ...p, projectType: e.target.value }))}
                className="h-8 px-2 text-sm border border-input rounded focus:outline-none">
                {PROJECT_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Name *</label>
            <input autoFocus value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Template name"
              className="h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Description</label>
            <textarea value={form.description ?? ""} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              rows={3} placeholder="Template description..."
              className="px-3 py-2 text-sm border border-input rounded focus:outline-none resize-none" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Total Hours (est.)</label>
            <input type="number" value={form.totalHours} onChange={(e) => setForm((p) => ({ ...p, totalHours: e.target.value }))}
              placeholder="e.g. 480"
              className="h-8 px-3 text-sm border border-input rounded focus:outline-none" />
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-border">
          <button onClick={onClose} className="h-8 px-4 text-sm rounded border border-input hover:bg-gray-50">Cancel</button>
          <button onClick={handleSave} disabled={!form.name.trim() || !form.code.trim() || saving}
            className="h-8 px-4 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} /> : null} Save Template
          </button>
        </div>
      </div>
    </div>
  );
}

// ── TemplateDetail ─────────────────────────────────────────────────────────

function TemplateDetail({
  templateId,
  token,
  onBack,
  onEditMeta,
  onStatusChange,
}: {
  templateId: string;
  token: string;
  onBack: () => void;
  onEditMeta: (t: ProjectTemplate) => void;
  onStatusChange: (id: string, status: string) => void;
}) {
  const { toast } = useToast();
  const [template, setTemplate] = useState<ProjectTemplate | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedPhases, setExpandedPhases] = useState<Record<string, boolean>>({});
  const [addingTaskFor, setAddingTaskFor] = useState<string | null>(null); // milestoneId
  const [actionLoading, setActionLoading] = useState<"publish" | "archive" | null>(null);

  const fetchTemplate = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<ProjectTemplate>(`/projects/templates/${templateId}/tasks`, token);
      setTemplate(res);
      if (res?.phases) {
        const expanded: Record<string, boolean> = {};
        res.phases.forEach((p) => { expanded[p.id] = true; });
        setExpandedPhases(expanded);
      }
    } catch { toast("Failed to load template", "error"); }
    finally { setLoading(false); }
  }, [templateId, token]);

  useEffect(() => { fetchTemplate(); }, [fetchTemplate]);

  async function handlePublish() {
    if (!template) return;
    if (!confirm(`Publish "${template.name} v${template.version}"? This will archive any other published version of this template.`)) return;
    setActionLoading("publish");
    try {
      await api.post(`/projects/templates/${template.id}/publish`, {}, token);
      setTemplate((prev) => prev ? { ...prev, status: "published", publishedAt: new Date().toISOString() } : prev);
      onStatusChange(template.id, "published");
      toast("Template published", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to publish", "error");
    } finally { setActionLoading(null); }
  }

  async function handleArchive() {
    if (!template) return;
    if (!confirm(`Archive "${template.name} v${template.version}"?`)) return;
    setActionLoading("archive");
    try {
      await api.post(`/projects/templates/${template.id}/archive`, {}, token);
      setTemplate((prev) => prev ? { ...prev, status: "archived" } : prev);
      onStatusChange(template.id, "archived");
      toast("Template archived", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to archive", "error");
    } finally { setActionLoading(null); }
  }

  function updateTask(phaseId: string, milestoneId: string, updated: DefaultTask) {
    setTemplate((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        phases: prev.phases.map((ph) => ph.id !== phaseId ? ph : {
          ...ph,
          milestones: ph.milestones.map((m) => m.id !== milestoneId ? m : {
            ...m,
            defaultTasks: m.defaultTasks.map((t) => t.id === updated.id ? updated : t),
          }),
        }),
      };
    });
  }

  function deleteTask(phaseId: string, milestoneId: string, taskId: string) {
    setTemplate((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        phases: prev.phases.map((ph) => ph.id !== phaseId ? ph : {
          ...ph,
          milestones: ph.milestones.map((m) => m.id !== milestoneId ? m : {
            ...m,
            defaultTasks: m.defaultTasks.filter((t) => t.id !== taskId),
          }),
        }),
      };
    });
  }

  function addTask(phaseId: string, milestoneId: string, task: DefaultTask) {
    setTemplate((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        phases: prev.phases.map((ph) => ph.id !== phaseId ? ph : {
          ...ph,
          milestones: ph.milestones.map((m) => m.id !== milestoneId ? m : {
            ...m,
            defaultTasks: [...m.defaultTasks, task],
          }),
        }),
      };
    });
    setAddingTaskFor(null);
  }

  function updatePhaseNorms(phaseId: string, updated: Partial<TemplatePhase>) {
    setTemplate((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        phases: prev.phases.map((ph) => ph.id !== phaseId ? ph : { ...ph, ...updated }),
      };
    });
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" strokeWidth={2} />
      </div>
    );
  }

  if (!template) return null;

  const totalTasks = template.phases.reduce((s, ph) =>
    s + ph.milestones.reduce((ms, m) => ms + m.defaultTasks.length, 0), 0);
  const milestoneTasks = template.phases.reduce((s, ph) =>
    s + ph.milestones.reduce((ms, m) => ms + m.defaultTasks.filter((t) => t.isMilestone).length, 0), 0);
  const externalTasks = template.phases.reduce((s, ph) =>
    s + ph.milestones.reduce((ms, m) => ms + m.defaultTasks.filter((t) => t.isExternal).length, 0), 0);

  return (
    <div className="flex-1 overflow-y-auto p-6">
      {/* Header */}
      <div className="flex items-start gap-3 mb-4">
        <button onClick={onBack} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mt-0.5">
          <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2} /> Templates
        </button>
        <span className="text-muted-foreground mt-0.5">/</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold">{template.name}</span>
            <span className="text-[10px] font-mono text-muted-foreground bg-gray-100 px-1.5 py-0.5 rounded">{template.code}</span>
            <span className="text-[10px] text-muted-foreground bg-gray-100 px-1.5 py-0.5 rounded">v{template.version}</span>
            <span className={cn("flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border font-medium",
              STATUS_COLORS[template.status] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
              {STATUS_ICONS[template.status]}
              {STATUS_LABELS[template.status] ?? template.status}
            </span>
            <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium",
              TYPE_COLORS[template.projectType] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
              {TYPE_LABELS[template.projectType] ?? template.projectType}
            </span>
          </div>
          {template.publishedAt && (
            <p className="text-[10px] text-muted-foreground mt-0.5">
              Published {new Date(template.publishedAt).toLocaleDateString()}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {template.status === "draft" && (
            <button onClick={handlePublish} disabled={actionLoading === "publish"}
              className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50">
              {actionLoading === "publish" ? <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2} /> : <CheckCircle2 className="w-3 h-3" strokeWidth={2} />}
              Publish
            </button>
          )}
          {template.status !== "archived" && (
            <button onClick={handleArchive} disabled={actionLoading === "archive"}
              className="flex items-center gap-1.5 h-7 px-3 text-xs border border-input rounded hover:bg-gray-50 disabled:opacity-50">
              {actionLoading === "archive" ? <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2} /> : <Archive className="w-3 h-3" strokeWidth={2} />}
              Archive
            </button>
          )}
          <button onClick={() => onEditMeta(template)} className="flex items-center gap-1 h-7 px-3 text-xs border border-input rounded hover:bg-gray-50">
            <Edit2 className="w-3 h-3" strokeWidth={2} /> Edit Info
          </button>
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        {[
          { label: "Total Tasks", value: totalTasks },
          { label: "Milestones", value: milestoneTasks },
          { label: "Client-Visible", value: externalTasks },
        ].map(({ label, value }) => (
          <div key={label} className="bg-white rounded-lg border border-border p-3 text-center">
            <div className="text-lg font-bold text-foreground">{value}</div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-wide">{label}</div>
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 mb-3 text-[10px] text-muted-foreground">
        <div className="flex items-center gap-1"><Flag className="w-3 h-3 text-amber-500" strokeWidth={2} /> Milestone task</div>
        <div className="flex items-center gap-1"><Eye className="w-3 h-3 text-blue-500" strokeWidth={2} /> Visible to client</div>
        <div className="flex items-center gap-1"><EyeOff className="w-3 h-3 text-gray-400" strokeWidth={2} /> Internal only</div>
        <div className="ml-auto text-[10px] text-muted-foreground">Hover phase row to edit norm days</div>
      </div>

      {/* Phases */}
      <div className="flex flex-col gap-2">
        {template.phases.map((phase) => (
          <div key={phase.id} className="bg-white rounded-lg border border-border overflow-hidden">
            <button
              onClick={() => setExpandedPhases((p) => ({ ...p, [phase.id]: !p[phase.id] }))}
              className="w-full flex items-center gap-2 px-4 py-2.5 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
            >
              {expandedPhases[phase.id]
                ? <ChevronDown className="w-4 h-4 text-muted-foreground" strokeWidth={2} />
                : <ChevronRight className="w-4 h-4 text-muted-foreground" strokeWidth={2} />}
              <span className="text-xs font-semibold text-foreground">{PHASE_LABELS[phase.phase] ?? phase.phase}</span>
              <span className="text-[10px] text-muted-foreground ml-1">
                ({phase.milestones.reduce((s, m) => s + m.defaultTasks.length, 0)} tasks)
              </span>
              {phase.normDays && (
                <span className="ml-auto text-[10px] text-muted-foreground pr-2">
                  {phase.normDays}d norm
                </span>
              )}
            </button>

            {expandedPhases[phase.id] && (
              <div>
                <PhaseNormsRow
                  phase={phase}
                  token={token}
                  onUpdated={(u) => updatePhaseNorms(phase.id, u)}
                />

                {phase.milestones.map((milestone) => (
                  <div key={milestone.id} className="border-t border-border">
                    <div className="flex items-center justify-between px-4 py-2 bg-gray-50/40">
                      <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
                        {milestone.title ?? milestone.phase}
                      </span>
                      <button
                        onClick={() => setAddingTaskFor(milestone.id)}
                        className="flex items-center gap-1 h-5 px-2 text-[10px] font-medium text-blue-600 border border-blue-200 rounded hover:bg-blue-50"
                      >
                        <Plus className="w-2.5 h-2.5" strokeWidth={2} /> Add Task
                      </button>
                    </div>

                    {addingTaskFor === milestone.id && (
                      <AddTaskRow
                        milestoneId={milestone.id}
                        token={token}
                        onAdded={(t) => addTask(phase.id, milestone.id, t)}
                        onCancel={() => setAddingTaskFor(null)}
                      />
                    )}

                    {milestone.defaultTasks.length === 0 && addingTaskFor !== milestone.id ? (
                      <div className="px-4 py-3 text-[10px] text-muted-foreground/60 italic">No tasks — click "Add Task" to add one.</div>
                    ) : (
                      milestone.defaultTasks.map((task) => (
                        <TaskRow
                          key={task.id}
                          task={task}
                          token={token}
                          onUpdated={(t) => updateTask(phase.id, milestone.id, t)}
                          onDeleted={(id) => deleteTask(phase.id, milestone.id, id)}
                        />
                      ))
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {template.phases.length === 0 && (
          <div className="bg-white rounded-lg border border-border p-8 text-center">
            <p className="text-sm text-muted-foreground">No phases defined for this template yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────

export default function ProjectTemplatesPage() {
  const { token } = useAuth();
  const [templates, setTemplates] = useState<ProjectTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("active"); // "active" | "all" | "archived"
  const [editing, setEditing] = useState<Partial<ProjectTemplate> | null | "new">(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const query = statusFilter === "archived" ? "?status=archived" : statusFilter === "all" ? "?status=all" : "";
      const res = await api.get<ProjectTemplate[]>(`/projects/templates${query}`, token);
      setTemplates(Array.isArray(res) ? res : []);
    } catch { setTemplates([]); } finally { setLoading(false); }
  }, [token, statusFilter]);

  useEffect(() => { fetchData(); }, [fetchData]);

  function handleSaved(t: ProjectTemplate) {
    setTemplates((prev) => {
      const idx = prev.findIndex((x) => x.id === t.id);
      if (idx >= 0) { const n = [...prev]; n[idx] = { ...n[idx], ...t }; return n; }
      return [t, ...prev];
    });
  }

  function handleStatusChange(id: string, status: string) {
    setTemplates((prev) => prev.map((t) => t.id === id ? { ...t, status } : t));
  }

  const filtered = templates.filter((t) => {
    if (typeFilter && t.projectType !== typeFilter) return false;
    return true;
  });

  // Group by code to show version families
  const grouped = filtered.reduce<Record<string, ProjectTemplate[]>>((acc, t) => {
    if (!acc[t.code]) acc[t.code] = [];
    acc[t.code].push(t);
    return acc;
  }, {});

  // Show detail view if a template is selected
  if (selectedId && token) {
    return (
      <div className="flex flex-col h-full">
        <div className="filter-bar gap-0">
          <LayoutTemplate className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
          <span className="text-sm font-semibold text-foreground">Project Templates</span>
        </div>
        <TemplateDetail
          templateId={selectedId}
          token={token}
          onBack={() => setSelectedId(null)}
          onEditMeta={(t) => setEditing(t)}
          onStatusChange={handleStatusChange}
        />
        {(editing === "new" || (editing && typeof editing === "object")) && (
          <TemplateModal
            template={editing === "new" ? {} : editing}
            onClose={() => setEditing(null)}
            onSaved={(t) => { handleSaved(t); setEditing(null); }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <LayoutTemplate className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Project Templates</span>
        {/* Status filter tabs */}
        {(["active", "all", "archived"] as const).map((s) => (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={cn("h-full px-3 text-xs font-medium border-b-2 transition-colors capitalize",
              statusFilter === s ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {s === "active" ? "Active" : s === "all" ? "All Versions" : "Archived"}
          </button>
        ))}
        <div className="w-px h-4 bg-border mx-1" />
        {/* Type filter tabs */}
        <button onClick={() => setTypeFilter("")}
          className={cn("h-full px-3 text-xs font-medium border-b-2 transition-colors",
            !typeFilter ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
          All Types
        </button>
        {PROJECT_TYPES.map((t) => (
          <button key={t} onClick={() => setTypeFilter(t)}
            className={cn("h-full px-3 text-xs font-medium border-b-2 transition-colors",
              typeFilter === t ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {TYPE_LABELS[t]}
          </button>
        ))}
        <div className="ml-auto">
          <button onClick={() => setEditing("new")}
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors">
            <Plus className="w-3.5 h-3.5" strokeWidth={2} /> New Template
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} /><span className="text-sm">Loading...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-lg border border-border p-10 shadow-card flex flex-col items-center gap-3 text-center">
            <LayoutTemplate className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
            <h2 className="text-sm font-semibold">No Templates Found</h2>
            <p className="text-sm text-muted-foreground">Create reusable project templates with default phases and tasks.</p>
            <button onClick={() => setEditing("new")} className="text-xs text-blue-600 hover:underline">Create Template</button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {Object.entries(grouped).map(([code, versions]) => {
              const published = versions.find((v) => v.status === "published");
              const latest = versions.sort((a, b) => b.version - a.version)[0];
              const primary = published ?? latest;
              const otherVersions = versions.filter((v) => v.id !== primary.id).sort((a, b) => b.version - a.version);

              return (
                <div key={code} className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
                  {/* Primary (published or latest) version */}
                  <div
                    onClick={() => setSelectedId(primary.id)}
                    className="px-4 py-3 flex items-center gap-3 cursor-pointer hover:bg-gray-50/60 transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium">{primary.name}</span>
                        <span className="text-[10px] font-mono text-muted-foreground bg-gray-100 px-1.5 py-0.5 rounded">{primary.code}</span>
                        <span className="text-[10px] text-muted-foreground bg-gray-100 px-1.5 py-0.5 rounded">v{primary.version}</span>
                        <span className={cn("flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border font-medium",
                          STATUS_COLORS[primary.status] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
                          {STATUS_ICONS[primary.status]}
                          {STATUS_LABELS[primary.status] ?? primary.status}
                        </span>
                      </div>
                      {primary.description && <p className="text-xs text-muted-foreground mt-0.5 truncate">{primary.description}</p>}
                    </div>
                    <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium flex-shrink-0",
                      TYPE_COLORS[primary.projectType] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
                      {TYPE_LABELS[primary.projectType] ?? primary.projectType}
                    </span>
                    {primary.totalHours && (
                      <span className="text-xs text-muted-foreground hidden sm:block flex-shrink-0">{primary.totalHours}h est.</span>
                    )}
                    <div className="flex items-center gap-1 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button onClick={() => setEditing(primary)} className="p-1.5 rounded hover:bg-gray-100">
                        <Edit2 className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
                      </button>
                      <ChevronRight className="w-4 h-4 text-muted-foreground" strokeWidth={2} />
                    </div>
                  </div>

                  {/* Other versions */}
                  {otherVersions.length > 0 && (
                    <div className="border-t border-border">
                      {otherVersions.map((v) => (
                        <div
                          key={v.id}
                          onClick={() => setSelectedId(v.id)}
                          className="px-4 py-2 flex items-center gap-2 cursor-pointer hover:bg-gray-50/40 border-b border-border last:border-b-0 bg-gray-50/20"
                        >
                          <span className="text-[10px] text-muted-foreground w-4">↳</span>
                          <span className="text-xs text-muted-foreground">{v.name}</span>
                          <span className="text-[10px] text-muted-foreground bg-gray-100 px-1 rounded">v{v.version}</span>
                          <span className={cn("flex items-center gap-0.5 text-[10px] px-1 py-0.5 rounded border",
                            STATUS_COLORS[v.status] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
                            {STATUS_ICONS[v.status]}
                            {STATUS_LABELS[v.status]}
                          </span>
                          {v.publishedAt && (
                            <span className="text-[10px] text-muted-foreground/60">
                              {new Date(v.publishedAt).toLocaleDateString()}
                            </span>
                          )}
                          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground ml-auto" strokeWidth={2} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {(editing === "new" || (editing && typeof editing === "object")) && (
        <TemplateModal
          template={editing === "new" ? {} : editing}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
