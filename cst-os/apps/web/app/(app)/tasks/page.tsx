"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  CheckCircle2, Circle, Plus, ChevronDown, ChevronRight, Loader2, Check,
  MoreHorizontal, SlidersHorizontal, ArrowUp, ArrowDown, ArrowUpDown,
} from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Avatar } from "@/components/ui/avatar";
import { Drawer, DrawerField, DrawerSection } from "@/components/ui/drawer";
import { CustomFieldDef, CustomFieldValue, FieldValueEditor } from "@/components/ui/notion-table";
import { cn } from "@/lib/utils";
import { DateInput } from "@/components/ui/date-input";

// ── Types ──────────────────────────────────────────────────────────────────

interface Task {
  id: string;
  taskRef?: string | null;
  title: string;
  status: string;
  priority: string | null;
  startDate: string | null;
  dueDate: string | null;
  description: string | null;
  type: string | null;
  projectId: string | null;
  estimatedHours: number | null;
  actualHours: number | null;
  project: { id: string; projectName: string; client: { companyName: string } | null } | null;
  assignedTo: { id: string; fullName: string; profilePhotoUrl: string | null } | null;
  subtasks: { id: string }[];
}

interface ProjectOption { id: string; projectName: string; }
interface UserOption { id: string; fullName: string; profilePhotoUrl: string | null; }

type TaskView = "today" | "week" | "overdue" | "inbox";

const VIEWS: { id: TaskView; label: string }[] = [
  { id: "today",   label: "Today" },
  { id: "week",    label: "This Week" },
  { id: "overdue", label: "Overdue" },
  { id: "inbox",   label: "Inbox" },
];

const STATUS_CONFIG: Record<string, { icon: React.ReactNode; label: string; color: string }> = {
  todo:        { icon: <Circle className="w-4 h-4" strokeWidth={1.5} />,       label: "To Do",       color: "text-gray-400" },
  in_progress: { icon: <Circle className="w-4 h-4" strokeWidth={2.5} />,       label: "In Progress", color: "text-blue-500" },
  for_review:  { icon: <Circle className="w-4 h-4" strokeWidth={1.5} />,       label: "For Review",  color: "text-purple-500" },
  blocked:     { icon: <Circle className="w-4 h-4" strokeWidth={1.5} />,       label: "Blocked",     color: "text-red-500" },
  done:        { icon: <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />, label: "Done",        color: "text-green-500" },
};

const PRIORITY_CONFIG: Record<string, { label: string; color: string; dot: string }> = {
  low:      { label: "Low",      color: "text-gray-500 bg-gray-50 border-gray-200",       dot: "bg-gray-400" },
  medium:   { label: "Medium",   color: "text-amber-600 bg-amber-50 border-amber-200",    dot: "bg-amber-400" },
  high:     { label: "High",     color: "text-orange-600 bg-orange-50 border-orange-200", dot: "bg-orange-500" },
  critical: { label: "Critical", color: "text-red-600 bg-red-50 border-red-200",          dot: "bg-red-500" },
};

const MAX_DEPTH = 2;

// Fixed column widths (px)
const W_EXPAND  = 28;
const W_STATUS  = 32;
const W_ACTIONS = 40;

// ── Subtask completion chip ────────────────────────────────────────────────

function SubtaskChip({ count, stats, onClick }: {
  count: number;
  stats: { done: number; total: number } | null;
  onClick: (e: React.MouseEvent) => void;
}) {
  const allDone  = stats && stats.done === stats.total && stats.total > 0;
  const someDone = stats && stats.done > 0 && stats.done < stats.total;
  return (
    <button
      onClick={onClick}
      className={cn(
        "ml-1.5 inline-flex items-center gap-1 text-[10px] font-medium border rounded px-1.5 py-0.5 transition-colors hover:opacity-80",
        allDone  && "text-green-700 bg-green-50 border-green-200",
        someDone && "text-amber-700 bg-amber-50 border-amber-200",
        !allDone && !someDone && "text-muted-foreground bg-gray-50 border-border",
      )}
      title={stats ? `${stats.done} of ${stats.total} subtasks done` : `${count} subtask${count !== 1 ? "s" : ""}`}
    >
      {stats ? `${stats.done}/${stats.total}` : count}
    </button>
  );
}

// ── Column system ──────────────────────────────────────────────────────────

interface ColDef { id: string; label: string; defaultWidth: number; minWidth: number; }

const COL_DEFS: ColDef[] = [
  { id: "project",        label: "Project",    defaultWidth: 180, minWidth: 100 },
  { id: "priority",       label: "Priority",   defaultWidth: 90,  minWidth: 70  },
  { id: "dueDate",        label: "Due Date",   defaultWidth: 110, minWidth: 90  },
  { id: "assignee",       label: "Assignee",   defaultWidth: 140, minWidth: 90  },
  { id: "startDate",      label: "Start Date", defaultWidth: 110, minWidth: 90  },
  { id: "estimatedHours", label: "Est. Hrs",   defaultWidth: 80,  minWidth: 60  },
];

const HIDDEN_BY_DEFAULT = new Set(["startDate", "estimatedHours"]);
const COL_STORAGE_KEY = "tasks-cols-v2";

interface ColState { id: string; width: number; visible: boolean; }

function useColumns() {
  const [cols, setCols] = useState<ColState[]>(() => {
    const defaults = COL_DEFS.map(c => ({
      id: c.id, width: c.defaultWidth, visible: !HIDDEN_BY_DEFAULT.has(c.id),
    }));
    if (typeof window === "undefined") return defaults;
    try {
      const s = localStorage.getItem(COL_STORAGE_KEY);
      if (s) {
        const saved: ColState[] = JSON.parse(s);
        return COL_DEFS
          .map(def => saved.find(c => c.id === def.id) ?? { id: def.id, width: def.defaultWidth, visible: !HIDDEN_BY_DEFAULT.has(def.id) })
          .sort((a, b) => {
            const ai = saved.findIndex(c => c.id === a.id);
            const bi = saved.findIndex(c => c.id === b.id);
            return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
          });
      }
    } catch { /* ignore */ }
    return defaults;
  });

  useEffect(() => {
    try { localStorage.setItem(COL_STORAGE_KEY, JSON.stringify(cols)); } catch { /* ignore */ }
  }, [cols]);

  const visibleCols = cols.filter(c => c.visible);

  function setWidth(id: string, w: number) {
    const minW = COL_DEFS.find(d => d.id === id)?.minWidth ?? 40;
    setCols(prev => prev.map(c => c.id === id ? { ...c, width: Math.max(minW, w) } : c));
  }
  function toggleVisible(id: string) {
    setCols(prev => prev.map(c => c.id === id ? { ...c, visible: !c.visible } : c));
  }
  function reorder(fromId: string, toId: string) {
    setCols(prev => {
      const next = [...prev];
      const fi = next.findIndex(c => c.id === fromId);
      const ti = next.findIndex(c => c.id === toId);
      if (fi < 0 || ti < 0 || fi === ti) return prev;
      const [item] = next.splice(fi, 1);
      next.splice(ti, 0, item);
      return next;
    });
  }
  function reset() {
    setCols(COL_DEFS.map(c => ({ id: c.id, width: c.defaultWidth, visible: !HIDDEN_BY_DEFAULT.has(c.id) })));
  }

  return { cols, visibleCols, setWidth, toggleVisible, reorder, reset };
}

// ── Pickers ────────────────────────────────────────────────────────────────

function PriorityPicker({ value, onChange, onClose }: {
  value: string | null; onChange: (v: string) => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function h(e: MouseEvent) { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); }
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onClose]);
  return (
    <div ref={ref} className="absolute z-50 top-full left-0 mt-1 bg-white border border-border rounded-lg shadow-lg py-1 w-36">
      {Object.entries(PRIORITY_CONFIG).map(([key, cfg]) => (
        <button key={key} onClick={() => { onChange(key); onClose(); }}
          className={cn("w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-gray-50", value === key && "bg-gray-50 font-medium")}>
          <span className={cn("w-2 h-2 rounded-full flex-shrink-0", cfg.dot)} />{cfg.label}
        </button>
      ))}
    </div>
  );
}

function StatusPicker({ value, onChange, onClose }: {
  value: string; onChange: (v: string) => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function h(e: MouseEvent) { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); }
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onClose]);
  return (
    <div ref={ref} className="absolute z-50 top-full left-0 mt-1 bg-white border border-border rounded-lg shadow-lg py-1 w-40">
      {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
        <button key={key} onClick={() => { onChange(key); onClose(); }}
          className={cn("w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-gray-50", value === key && "bg-gray-50 font-medium")}>
          <span className={cfg.color}>{cfg.icon}</span>{cfg.label}
        </button>
      ))}
    </div>
  );
}

// ── Column chooser ─────────────────────────────────────────────────────────

function ColumnChooser({ cols, onToggle, onReset, onClose }: {
  cols: ColState[]; onToggle: (id: string) => void; onReset: () => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function h(e: MouseEvent) { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); }
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onClose]);
  return (
    <div ref={ref} className="absolute z-50 top-full right-0 mt-1 bg-white border border-border rounded-lg shadow-lg w-44 py-1">
      <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Columns</div>
      {cols.map(col => {
        const def = COL_DEFS.find(d => d.id === col.id)!;
        return (
          <label key={col.id} className="flex items-center gap-2 px-3 py-1.5 hover:bg-gray-50 cursor-pointer select-none">
            <input type="checkbox" checked={col.visible} onChange={() => onToggle(col.id)}
              className="w-3 h-3 rounded accent-blue-600" />
            <span className="text-xs">{def.label}</span>
          </label>
        );
      })}
      <div className="border-t border-border mt-1 pt-1 px-3">
        <button onClick={onReset} className="text-xs text-blue-600 hover:underline">Reset to default</button>
      </div>
    </div>
  );
}

// ── Column header row ──────────────────────────────────────────────────────

const SORTABLE_COLS = new Set(["dueDate", "priority", "startDate", "estimatedHours"]);
const PRIORITY_ORDER: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

interface SortState { field: string; dir: "asc" | "desc"; }

interface ColHeadersProps {
  cols: ColState[];
  visibleCols: ColState[];
  onResize: (id: string, w: number) => void;
  onReorder: (fromId: string, toId: string) => void;
  showChooser: boolean;
  onToggleChooser: () => void;
  onCloseChooser: () => void;
  onToggleCol: (id: string) => void;
  onReset: () => void;
  sort: SortState | null;
  onSort: (field: string) => void;
}

function ColHeaders({ cols, visibleCols, onResize, onReorder, showChooser, onToggleChooser, onCloseChooser, onToggleCol, onReset, sort, onSort }: ColHeadersProps) {

  function startResize(e: React.MouseEvent, colId: string, startWidth: number) {
    e.preventDefault();
    const startX = e.clientX;
    function onMove(ev: MouseEvent) { onResize(colId, startWidth + (ev.clientX - startX)); }
    function onUp() {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    }
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }

  function SortIcon({ field }: { field: string }) {
    if (!SORTABLE_COLS.has(field)) return null;
    if (sort?.field !== field) return <ArrowUpDown className="w-2.5 h-2.5 opacity-30 ml-0.5" strokeWidth={2} />;
    return sort.dir === "asc"
      ? <ArrowUp className="w-2.5 h-2.5 text-blue-500 ml-0.5" strokeWidth={2.5} />
      : <ArrowDown className="w-2.5 h-2.5 text-blue-500 ml-0.5" strokeWidth={2.5} />;
  }

  return (
    <div className="flex items-center border-b border-border bg-gray-50/80 text-[11px] font-medium text-muted-foreground/70 uppercase tracking-wide flex-shrink-0 select-none">
      <div style={{ width: W_EXPAND }} className="flex-shrink-0" />
      <div style={{ width: W_STATUS }} className="flex-shrink-0" />
      <div className="flex-1 min-w-[150px] px-3 py-1.5">Task</div>

      {visibleCols.map(col => {
        const def = COL_DEFS.find(d => d.id === col.id)!;
        const sortable = SORTABLE_COLS.has(col.id);
        return (
          <div
            key={col.id}
            style={{ width: col.width, minWidth: def.minWidth, flexShrink: 0 }}
            className="relative px-3 py-1.5 group/col cursor-grab active:cursor-grabbing"
            draggable
            onDragStart={e => e.dataTransfer.setData("colId", col.id)}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              const fromId = e.dataTransfer.getData("colId");
              if (fromId && fromId !== col.id) onReorder(fromId, col.id);
            }}
          >
            <button
              onClick={() => sortable && onSort(col.id)}
              className={cn("flex items-center gap-0.5 truncate", sortable && "hover:text-foreground cursor-pointer")}
              style={{ cursor: sortable ? "pointer" : "grab" }}
            >
              {def.label}
              <SortIcon field={col.id} />
            </button>
            <div
              className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize z-10 opacity-0 group-hover/col:opacity-100 hover:bg-blue-400 transition-opacity"
              onMouseDown={e => { e.stopPropagation(); startResize(e, col.id, col.width); }}
            />
          </div>
        );
      })}

      <div style={{ width: W_ACTIONS }} className="flex-shrink-0 relative flex items-center justify-center">
        <button onClick={onToggleChooser} title="Configure columns"
          className="p-1 rounded hover:bg-gray-200 transition-colors">
          <SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
        </button>
        {showChooser && (
          <ColumnChooser cols={cols} onToggle={onToggleCol} onReset={onReset} onClose={onCloseChooser} />
        )}
      </div>
    </div>
  );
}

// ── Task cell for a configurable column ───────────────────────────────────

function TaskCell({ colId, task, savingField, picker, users, onPatch, onOpenPicker }: {
  colId: string;
  task: Task;
  savingField: string | null;
  picker: "status" | "priority" | null;
  users: UserOption[];
  onPatch: (field: string, val: unknown) => void;
  onOpenPicker: (p: "status" | "priority" | null) => void;
}) {
  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== "done";
  switch (colId) {
    case "project":
      return task.project ? (
        <div className="flex flex-col min-w-0">
          <div className="text-[10px] text-muted-foreground/60 truncate">{task.project.client?.companyName}</div>
          <div className="text-xs text-muted-foreground truncate">{task.project.projectName}</div>
        </div>
      ) : <span className="text-xs text-muted-foreground/30">—</span>;

    case "priority": {
      const pcfg = task.priority ? PRIORITY_CONFIG[task.priority] : null;
      return (
        <div className="relative">
          <button
            onClick={e => { e.stopPropagation(); onOpenPicker(picker === "priority" ? null : "priority"); }}
            className={cn(
              "inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-xs font-medium hover:opacity-80 w-full justify-center transition-colors",
              pcfg?.color ?? "text-muted-foreground/40 bg-transparent border-transparent",
              savingField === "priority" && "animate-pulse",
            )}
          >
            {pcfg && <span className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", pcfg.dot)} />}
            <span>{pcfg?.label ?? "—"}</span>
          </button>
          {picker === "priority" && (
            <PriorityPicker value={task.priority} onClose={() => onOpenPicker(null)}
              onChange={v => { onOpenPicker(null); onPatch("priority", v); }} />
          )}
        </div>
      );
    }

    case "dueDate":
      return (
        <DateInput
          value={task.dueDate?.split("T")[0] ?? ""}
          onChange={v => onPatch("dueDate", v || null)}
          isOverdue={!!isOverdue}
          placeholder="Set due date"
        />
      );

    case "startDate":
      return (
        <DateInput
          value={task.startDate?.split("T")[0] ?? ""}
          onChange={v => onPatch("startDate", v || null)}
          placeholder="Set start date"
        />
      );

    case "assignee":
      return (
        <select
          value={task.assignedTo?.id ?? ""}
          onChange={e => onPatch("assignedToId", e.target.value || null)}
          onClick={e => e.stopPropagation()}
          className="w-full text-xs text-muted-foreground bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-400 py-0.5 cursor-pointer"
        >
          <option value="">— unassigned —</option>
          {users.map(u => (
            <option key={u.id} value={u.id}>{u.fullName}</option>
          ))}
        </select>
      );

    case "estimatedHours":
      return (
        <input
          type="number" min="0" step="0.5" value={task.estimatedHours ?? ""}
          onChange={e => onPatch("estimatedHours", e.target.value ? Number(e.target.value) : null)}
          onClick={e => e.stopPropagation()}
          placeholder="—"
          className="w-full text-xs text-muted-foreground bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-400 py-0.5"
        />
      );

    default: return null;
  }
}

// ── Subtask inline add row ─────────────────────────────────────────────────

function SubtaskAddRow({ parentTaskId, projectId, token, onAdded, indent }: {
  parentTaskId: string;
  projectId?: string | null;
  token: string;
  onAdded: (t: Task) => void;
  indent: number;
}) {
  const [active, setActive] = useState(false);
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  async function submit() {
    const trimmed = title.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      const created = await api.post<Task>("/tasks", {
        title: trimmed,
        parentTaskId,
        ...(projectId ? { projectId } : {}),
        status: "todo",
        priority: "medium",
      }, token);
      onAdded({ ...created, subtasks: [] });
      setTitle("");
    } catch (err: any) {
      toast(err?.message ?? "Failed to add subtask", "error");
    } finally { setSaving(false); }
  }

  if (!active) {
    return (
      <div
        style={{ paddingLeft: `${indent}px` }}
        onClick={() => setActive(true)}
        className="flex items-center gap-2 py-1.5 px-3 text-xs text-muted-foreground/50 hover:text-muted-foreground cursor-pointer transition-colors group select-none"
      >
        <Plus className="w-3 h-3" strokeWidth={2} />
        <span className="group-hover:text-blue-500 transition-colors">Add subtask</span>
      </div>
    );
  }

  return (
    <div style={{ paddingLeft: `${indent}px` }} className="flex items-center gap-2 py-1 px-3 border-t border-border/40">
      <div className="w-3.5 h-3.5 rounded-full border border-gray-300 flex-shrink-0" />
      <input
        autoFocus
        value={title}
        onChange={e => setTitle(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); submit(); }
          if (e.key === "Escape") { setActive(false); setTitle(""); }
        }}
        onBlur={() => { if (!title.trim() && !saving) setActive(false); }}
        placeholder="Subtask name…"
        className="flex-1 text-sm bg-transparent focus:outline-none placeholder:text-muted-foreground/40"
      />
      {saving
        ? <Loader2 className="w-3 h-3 animate-spin text-muted-foreground flex-shrink-0" strokeWidth={2} />
        : title.trim() && <span className="text-[10px] text-muted-foreground/50 flex-shrink-0">↵</span>}
    </div>
  );
}

// ── Task row ───────────────────────────────────────────────────────────────

function TaskRow({ task, token, depth, visibleCols, users, onUpdate, onOpenDetail }: {
  task: Task;
  token: string;
  depth: number;
  visibleCols: ColState[];
  users: UserOption[];
  onUpdate: (id: string, patch: Partial<Task>) => void;
  onOpenDetail: (t: Task) => void;
}) {
  const { toast } = useToast();
  const [expanded, setExpanded] = useState(false);
  const [subtasks, setSubtasks] = useState<Task[]>([]);
  const [loadingSubtasks, setLoadingSubtasks] = useState(false);
  const [subStats, setSubStats] = useState<{ done: number; total: number } | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(task.title);
  const [picker, setPicker] = useState<"status" | "priority" | null>(null);
  const [savingField, setSavingField] = useState<string | null>(null);
  const indent = depth * 24;

  // Eagerly fetch subtask list on mount so the chip shows done/total immediately
  useEffect(() => {
    api.get<{ data: Task[] }>(`/tasks?parentTaskId=${task.id}&limit=50`, token)
      .then(res => {
        const loaded = Array.isArray(res.data) ? res.data.map(t => ({ ...t, subtasks: t.subtasks ?? [] })) : [];
        if (loaded.length > 0) {
          setSubtasks(loaded);
          setSubStats({ done: loaded.filter(s => s.status === "done").length, total: loaded.length });
        }
      })
      .catch(() => {});
  }, [task.id, token]); // eslint-disable-line react-hooks/exhaustive-deps

  // Recompute subStats whenever subtasks list changes (e.g. status updated inline)
  useEffect(() => {
    if (subtasks.length > 0) {
      setSubStats({ done: subtasks.filter(s => s.status === "done").length, total: subtasks.length });
    }
  }, [subtasks]);

  async function loadSubtasks() {
    // Already loaded eagerly; skip if subtasks are present
    if (subtasks.length > 0 && !loadingSubtasks) return;
    setLoadingSubtasks(true);
    try {
      const res = await api.get<{ data: Task[] }>(`/tasks?parentTaskId=${task.id}&limit=50`, token);
      const loaded = Array.isArray(res.data) ? res.data.map(t => ({ ...t, subtasks: t.subtasks ?? [] })) : [];
      setSubtasks(loaded);
      setSubStats({ done: loaded.filter(s => s.status === "done").length, total: loaded.length });
    } catch { /* silent */ } finally { setLoadingSubtasks(false); }
  }

  function toggleExpand(e: React.MouseEvent) {
    e.stopPropagation();
    setExpanded(v => { if (!v) loadSubtasks(); return !v; });
  }

  async function patchTask(field: string, value: unknown) {
    setSavingField(field);
    try {
      await api.patch(`/tasks/${task.id}`, { [field]: value }, token);
      if (field === "assignedToId") {
        // Update the assignedTo object in state from the users list
        const user = value ? (users.find(u => u.id === value) ?? null) : null;
        onUpdate(task.id, { assignedTo: user });
      } else {
        onUpdate(task.id, { [field]: value } as Partial<Task>);
      }
    } catch (err: any) {
      toast(err?.message ?? "Failed to update", "error");
    } finally { setSavingField(null); }
  }

  async function saveTitle() {
    const trimmed = titleDraft.trim();
    if (!trimmed || trimmed === task.title) { setEditingTitle(false); setTitleDraft(task.title); return; }
    setEditingTitle(false);
    await patchTask("title", trimmed);
  }

  const cfg = STATUS_CONFIG[task.status] ?? STATUS_CONFIG.todo;
  const isDone = task.status === "done";

  return (
    <>
      <div
        className={cn(
          "flex items-center border-b border-border/60 hover:bg-gray-50/70 group transition-colors",
          isDone && "opacity-60",
          expanded && "bg-blue-50/20",
          depth > 0 && "border-l-2 border-l-blue-100 bg-gray-50/20",
        )}
        style={depth > 0 ? { marginLeft: `${indent}px` } : undefined}
      >
        {/* Expand */}
        <div
          style={{ width: W_EXPAND, flexShrink: 0 }}
          className="flex items-center justify-center"
        >
          <button
            onClick={toggleExpand}
            className="p-0.5 rounded hover:bg-gray-200 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
            style={{ opacity: expanded ? 1 : undefined }}
          >
            {expanded
              ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
              : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />}
          </button>
        </div>

        {/* Status */}
        <div style={{ width: W_STATUS, flexShrink: 0 }} className="flex items-center justify-center relative">
          <button
            onClick={e => { e.stopPropagation(); setPicker(picker === "status" ? null : "status"); }}
            className={cn("transition-colors hover:opacity-70", cfg.color, savingField === "status" && "animate-pulse")}
            title={cfg.label}
          >
            {cfg.icon}
          </button>
          {picker === "status" && (
            <StatusPicker value={task.status} onClose={() => setPicker(null)}
              onChange={v => { setPicker(null); patchTask("status", v); }} />
          )}
        </div>

        {/* Title */}
        <div className="flex-1 min-w-[150px] px-3 py-2">
          {editingTitle ? (
            <input
              autoFocus value={titleDraft}
              onChange={e => setTitleDraft(e.target.value)}
              onBlur={saveTitle}
              onKeyDown={e => {
                if (e.key === "Enter") { e.preventDefault(); saveTitle(); }
                if (e.key === "Escape") { setEditingTitle(false); setTitleDraft(task.title); }
              }}
              onClick={e => e.stopPropagation()}
              className="w-full text-sm font-medium bg-transparent focus:outline-none border-b border-blue-400"
            />
          ) : (
            <div onClick={e => { e.stopPropagation(); setEditingTitle(true); setTitleDraft(task.title); }} className="cursor-text">
              <span className={cn("text-sm font-medium", isDone && "line-through text-muted-foreground")}>
                {task.title}
              </span>
            </div>
          )}
          {!editingTitle && (
            <div className="flex items-center gap-1.5 mt-0.5">
              {task.taskRef && (
                <span className="text-[10px] font-mono text-muted-foreground/40 select-none leading-none">{task.taskRef}</span>
              )}
              {task.taskRef && task.type && <span className="text-muted-foreground/30 text-[10px] leading-none">·</span>}
              {task.type && (
                <span className="text-[10px] text-muted-foreground/60 capitalize leading-none">
                  {task.type.replace(/_/g, " ")}
                </span>
              )}
              {((task.subtasks?.length ?? 0) > 0 || subStats) && (
                <SubtaskChip
                  count={subStats?.total ?? task.subtasks?.length ?? 0}
                  stats={subStats}
                  onClick={e => { e.stopPropagation(); if (!expanded) { setExpanded(true); } else setExpanded(false); }}
                />
              )}
            </div>
          )}
        </div>

        {/* Configurable columns — no overflow-hidden so pickers can escape */}
        {visibleCols.map(col => (
          <div key={col.id} style={{ width: col.width, flexShrink: 0 }} className="px-3 py-2 relative">
            <TaskCell
              colId={col.id} task={task} savingField={savingField}
              picker={picker} users={users} onPatch={patchTask} onOpenPicker={setPicker}
            />
          </div>
        ))}

        {/* Actions */}
        <div style={{ width: W_ACTIONS, flexShrink: 0 }} className="flex items-center justify-center">
          <button
            onClick={e => { e.stopPropagation(); onOpenDetail(task); }}
            className="p-1 rounded hover:bg-gray-200 opacity-0 group-hover:opacity-100 transition-opacity"
            title="Open detail"
          >
            <MoreHorizontal className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* Subtask expansion */}
      {expanded && (
        <div className="border-b border-border/60 bg-gray-50/30">
          {loadingSubtasks && (
            <div
              className="flex items-center gap-2 py-2 text-xs text-muted-foreground"
              style={{ paddingLeft: `${indent + W_EXPAND + W_STATUS + 12}px` }}
            >
              <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2} /> Loading…
            </div>
          )}
          {subtasks.map(sub => (
            <TaskRow
              key={sub.id} task={sub} token={token} depth={depth + 1}
              visibleCols={visibleCols} users={users}
              onUpdate={(id, patch) => {
                setSubtasks(prev => prev.map(s => s.id === id ? { ...s, ...patch } : s));
              }}
              onOpenDetail={onOpenDetail}
            />
          ))}
          {depth < MAX_DEPTH && (
            <SubtaskAddRow
              parentTaskId={task.id} projectId={task.projectId} token={token}
              indent={indent + W_EXPAND + W_STATUS + 12}
              onAdded={child => {
                // Augment with parent project so it shows correctly
                const withProject = { ...child, project: child.project ?? task.project };
                setSubtasks(prev => [...prev, withProject]);
              }}
            />
          )}
        </div>
      )}
    </>
  );
}

// ── Add task row — multi-column inline entry ───────────────────────────────

interface TaskDraft {
  title: string; status: string; priority: string;
  dueDate: string; startDate: string; estimatedHours: string;
  projectId: string; assignedToId: string;
}

function AddTaskRow({ token, userId, visibleCols, projects, users, onAdded }: {
  token: string; userId: string; visibleCols: ColState[];
  projects: ProjectOption[]; users: UserOption[];
  onAdded: (t: Task) => void;
}) {
  const [active, setActive] = useState(false);
  const [draft, setDraft] = useState<TaskDraft>({
    title: "", status: "todo", priority: "medium",
    dueDate: "", startDate: "", estimatedHours: "",
    projectId: "", assignedToId: userId,
  });
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<"status" | "priority" | null>(null);
  const { toast } = useToast();

  function set<K extends keyof TaskDraft>(k: K, v: TaskDraft[K]) {
    setDraft(prev => ({ ...prev, [k]: v }));
  }

  async function submit() {
    const trimmed = draft.title.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      const created = await api.post<Task>("/tasks", {
        title: trimmed,
        assignedToId: draft.assignedToId || userId,
        status: draft.status || "todo",
        priority: draft.priority || "medium",
        ...(draft.dueDate        ? { dueDate: draft.dueDate }                          : {}),
        ...(draft.startDate      ? { startDate: draft.startDate }                      : {}),
        ...(draft.estimatedHours ? { estimatedHours: Number(draft.estimatedHours) }    : {}),
        ...(draft.projectId      ? { projectId: draft.projectId }                      : {}),
      }, token);
      // Attach project object so project column shows immediately without a refresh
      const projectObj = draft.projectId
        ? (created.project ?? (() => {
            const p = projects.find(x => x.id === draft.projectId);
            return p ? { id: p.id, projectName: p.projectName, client: null } : null;
          })())
        : null;
      onAdded({ ...created, subtasks: [], project: projectObj });
      setDraft({ title: "", status: "todo", priority: "medium", dueDate: "", startDate: "", estimatedHours: "", projectId: "", assignedToId: userId });
    } catch (err: any) {
      toast(err?.message ?? "Failed to create task", "error");
    } finally { setSaving(false); }
  }

  if (!active) {
    return (
      <div
        onClick={() => setActive(true)}
        className="flex items-center border-b border-border/40 py-2.5 text-xs text-muted-foreground/40 hover:text-muted-foreground/70 cursor-pointer transition-colors group"
      >
        <div style={{ width: W_EXPAND, flexShrink: 0 }} />
        <div style={{ width: W_STATUS, flexShrink: 0 }} />
        <div className="flex items-center gap-1.5 px-3 flex-1">
          <Plus className="w-3.5 h-3.5" strokeWidth={2} />
          <span>New task</span>
        </div>
      </div>
    );
  }

  const statusCfg = STATUS_CONFIG[draft.status] ?? STATUS_CONFIG.todo;
  const priCfg = PRIORITY_CONFIG[draft.priority] ?? null;

  return (
    <div className="flex items-center border-b border-border/60 bg-blue-50/10">
      <div style={{ width: W_EXPAND, flexShrink: 0 }} />

      {/* Status */}
      <div style={{ width: W_STATUS, flexShrink: 0 }} className="flex items-center justify-center relative">
        <button onClick={e => { e.stopPropagation(); setPicker(picker === "status" ? null : "status"); }}
          className={cn("transition-colors hover:opacity-70", statusCfg.color)}>
          {statusCfg.icon}
        </button>
        {picker === "status" && (
          <StatusPicker value={draft.status} onClose={() => setPicker(null)}
            onChange={v => { setPicker(null); set("status", v); }} />
        )}
      </div>

      {/* Title */}
      <div className="flex-1 min-w-[150px] px-3 py-2">
        <input
          autoFocus value={draft.title}
          onChange={e => set("title", e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter") { e.preventDefault(); submit(); }
            if (e.key === "Escape") { setActive(false); }
          }}
          onBlur={() => { if (!draft.title.trim() && !saving) setActive(false); }}
          placeholder="Task name…"
          className="w-full text-sm font-medium bg-transparent focus:outline-none placeholder:text-muted-foreground/40"
        />
      </div>

      {/* Configurable column inputs — no overflow-hidden */}
      {visibleCols.map(col => (
        <div key={col.id} style={{ width: col.width, flexShrink: 0 }} className="px-3 py-2 relative">
          {col.id === "project" && (
            <select value={draft.projectId} onChange={e => set("projectId", e.target.value)}
              className="w-full text-xs bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-400 py-0.5 text-muted-foreground">
              <option value="">— none —</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.projectName}</option>)}
            </select>
          )}
          {col.id === "priority" && (
            <div className="relative">
              <button onClick={e => { e.stopPropagation(); setPicker(picker === "priority" ? null : "priority"); }}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-xs font-medium hover:opacity-80 w-full justify-center",
                  priCfg?.color ?? "text-muted-foreground/40 bg-transparent border-transparent",
                )}>
                {priCfg && <span className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", priCfg.dot)} />}
                <span>{priCfg?.label ?? "—"}</span>
              </button>
              {picker === "priority" && (
                <PriorityPicker value={draft.priority} onClose={() => setPicker(null)}
                  onChange={v => { setPicker(null); set("priority", v); }} />
              )}
            </div>
          )}
          {col.id === "dueDate" && (
            <DateInput value={draft.dueDate} onChange={v => set("dueDate", v)} placeholder="Set due date" />
          )}
          {col.id === "startDate" && (
            <DateInput value={draft.startDate} onChange={v => set("startDate", v)} placeholder="Set start date" />
          )}
          {col.id === "estimatedHours" && (
            <input type="number" min="0" step="0.5" value={draft.estimatedHours}
              onChange={e => set("estimatedHours", e.target.value)}
              placeholder="—"
              className="w-full text-xs text-muted-foreground bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-400 py-0.5" />
          )}
          {col.id === "assignee" && (
            <select value={draft.assignedToId} onChange={e => set("assignedToId", e.target.value)}
              className="w-full text-xs bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-400 py-0.5 text-muted-foreground">
              <option value="">— unassigned —</option>
              {users.map(u => <option key={u.id} value={u.id}>{u.fullName}</option>)}
            </select>
          )}
        </div>
      ))}

      <div style={{ width: W_ACTIONS, flexShrink: 0 }} className="flex items-center justify-center">
        {saving
          ? <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" strokeWidth={2} />
          : (
            <button
              onClick={submit}
              disabled={!draft.title.trim()}
              title="Save task (or press Enter in title field)"
              className="p-1 rounded hover:bg-green-100 text-green-600 disabled:opacity-20 disabled:cursor-not-allowed transition-colors"
            >
              <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
            </button>
          )}
      </div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function TasksPage() {
  const { token, user } = useAuth();
  const { toast } = useToast();
  const { cols, visibleCols, setWidth, toggleVisible, reorder, reset } = useColumns();

  const [view, setView]         = useState<TaskView>("today");
  const [tasks, setTasks]       = useState<Task[]>([]);
  const [loading, setLoading]   = useState(true);
  const [selected, setSelected] = useState<Task | null>(null);
  const [editValues, setEditValues] = useState<Record<string, unknown>>({});
  const [saving, setSaving]     = useState(false);

  const [customFields, setCustomFields]     = useState<CustomFieldDef[]>([]);
  const [customValues, setCustomValues]     = useState<Record<string, CustomFieldValue[]>>({});
  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);
  const [users, setUsers]                   = useState<UserOption[]>([]);
  const [showColChooser, setShowColChooser] = useState(false);
  const [sort, setSort] = useState<SortState | null>(null);

  function handleSort(field: string) {
    setSort(prev => prev?.field === field
      ? prev.dir === "asc" ? { field, dir: "desc" } : null
      : { field, dir: "asc" }
    );
  }

  function sortTasks(list: Task[]): Task[] {
    if (!sort) return list;
    return [...list].sort((a, b) => {
      let av: any, bv: any;
      if (sort.field === "priority") {
        av = PRIORITY_ORDER[a.priority ?? ""] ?? 99;
        bv = PRIORITY_ORDER[b.priority ?? ""] ?? 99;
      } else if (sort.field === "dueDate" || sort.field === "startDate") {
        av = a[sort.field as keyof Task] ?? "9999";
        bv = b[sort.field as keyof Task] ?? "9999";
      } else {
        av = (a as any)[sort.field] ?? 0;
        bv = (b as any)[sort.field] ?? 0;
      }
      if (av < bv) return sort.dir === "asc" ? -1 : 1;
      if (av > bv) return sort.dir === "asc" ? 1 : -1;
      return 0;
    });
  }

  const fetchTasks = useCallback(async () => {
    if (!token || !user) return;
    setLoading(true);
    try {
      const res = await api.get<Task[]>(`/tasks/my-tasks/${user.id}?view=${view}`, token ?? undefined);
      setTasks((Array.isArray(res) ? res : []).map(t => ({ ...t, subtasks: t.subtasks ?? [] })));
    } catch (err: any) {
      toast(err?.message ?? "Failed to load tasks", "error");
      setTasks([]);
    } finally { setLoading(false); }
  }, [token, user, view, toast]);

  const fetchCustomFields = useCallback(async () => {
    if (!token) return;
    try {
      const fields = await api.get<CustomFieldDef[]>("/custom-fields?entityType=task", token ?? undefined);
      setCustomFields(fields);
    } catch { /* ignore */ }
  }, [token]);

  useEffect(() => { fetchTasks(); }, [fetchTasks]);
  useEffect(() => { fetchCustomFields(); }, [fetchCustomFields]);

  // Load projects and users on mount so dropdowns are ready
  useEffect(() => {
    if (!token) return;
    api.get<{ data: ProjectOption[] }>("/projects?limit=200", token)
      .then(r => setProjectOptions(r.data ?? []))
      .catch(() => {});
    api.get<{ data: UserOption[] }>("/users?limit=200", token)
      .then(r => setUsers(r.data ?? []))
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!token || tasks.length === 0 || customFields.length === 0) return;
    tasks.forEach(async t => {
      if (customValues[t.id]) return;
      try {
        const vals = await api.get<CustomFieldValue[]>(`/custom-fields/values/${t.id}`, token ?? undefined);
        setCustomValues(prev => ({ ...prev, [t.id]: vals }));
      } catch { /* ignore */ }
    });
  }, [tasks, customFields, token]);

  function updateTask(id: string, patch: Partial<Task>) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, ...patch } : t));
  }

  function openDetail(task: Task) {
    setSelected(task);
    setEditValues({
      title: task.title,
      status: task.status,
      priority: task.priority ?? "",
      startDate: task.startDate?.split("T")[0] ?? "",
      dueDate: task.dueDate?.split("T")[0] ?? "",
      description: task.description ?? "",
      estimatedHours: task.estimatedHours ?? "",
      projectId: task.project?.id ?? "",
      assignedToId: task.assignedTo?.id ?? "",
    });
  }

  async function handleDrawerSave() {
    if (!token || !selected) return;
    setSaving(true);
    try {
      await api.patch(`/tasks/${selected.id}`, {
        title: editValues.title,
        status: editValues.status || undefined,
        priority: (editValues.priority as string) || undefined,
        startDate: (editValues.startDate as string) || undefined,
        dueDate: (editValues.dueDate as string) || undefined,
        description: (editValues.description as string) || undefined,
        estimatedHours: editValues.estimatedHours ? Number(editValues.estimatedHours) : undefined,
        projectId: (editValues.projectId as string) || undefined,
        assignedToId: (editValues.assignedToId as string) || undefined,
      }, token);
      const assignedTo = editValues.assignedToId
        ? (users.find(u => u.id === editValues.assignedToId) ?? selected.assignedTo)
        : null;
      updateTask(selected.id, { ...(editValues as Partial<Task>), assignedTo });
      toast("Task saved", "success");
      setSelected(null);
    } catch (err: any) { toast(err?.message ?? "Failed to save", "error"); }
    finally { setSaving(false); }
  }

  async function handleCustomFieldSave(fieldId: string, value: unknown) {
    if (!token || !selected) return;
    try {
      await api.post("/custom-fields/values", { fieldId, entityId: selected.id, value }, token ?? undefined);
      setCustomValues(prev => ({
        ...prev,
        [selected.id]: [
          ...(prev[selected.id] ?? []).filter(v => v.fieldId !== fieldId),
          { fieldId, entityId: selected.id, value, field: customFields.find(f => f.id === fieldId)! },
        ],
      }));
    } catch (err: any) { toast(err?.message ?? "Failed to save field", "error"); }
  }

  const done = tasks.filter(t => t.status === "done").length;
  const selectedVals = selected ? (customValues[selected.id] ?? []) : [];

  const STATUS_OPTIONS = [
    { value: "todo",        label: "To Do" },
    { value: "in_progress", label: "In Progress" },
    { value: "for_review",  label: "For Review" },
    { value: "blocked",     label: "Blocked" },
    { value: "done",        label: "Done" },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Tab bar */}
      <div className="filter-bar gap-0 pr-4">
        {VIEWS.map(v => (
          <button key={v.id} onClick={() => setView(v.id)}
            className={cn(
              "h-full px-4 text-sm font-medium border-b-2 transition-colors flex-shrink-0",
              view === v.id ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground",
            )}>
            {v.label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-3">
          {tasks.length > 0 && (
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-green-600" strokeWidth={2} />
              <span className="text-xs text-muted-foreground">{done}/{tasks.length}</span>
              <div className="w-24 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-green-500 rounded-full transition-all"
                  style={{ width: `${tasks.length ? (done / tasks.length) * 100 : 0}%` }} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Column headers */}
      <ColHeaders
        cols={cols} visibleCols={visibleCols}
        onResize={setWidth} onReorder={reorder}
        showChooser={showColChooser}
        onToggleChooser={() => setShowColChooser(v => !v)}
        onCloseChooser={() => setShowColChooser(false)}
        onToggleCol={toggleVisible}
        onReset={reset}
        sort={sort} onSort={handleSort}
      />

      {/* Task list */}
      <div className="flex-1 min-h-0 overflow-auto bg-white">
        {loading ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
            <span className="text-sm">Loading…</span>
          </div>
        ) : (
          <>
            {tasks.length === 0 && (
              <div className="flex flex-col items-center justify-center h-32">
                <p className="text-sm text-muted-foreground">
                  {view === "today"   ? "No tasks today." :
                   view === "week"    ? "No tasks this week." :
                   view === "overdue" ? "No overdue tasks — great work!" :
                   "Inbox is empty."}
                </p>
              </div>
            )}

            {sortTasks(tasks).map(task => (
              <TaskRow
                key={task.id} task={task} token={token ?? ""} depth={0}
                visibleCols={visibleCols} users={users}
                onUpdate={updateTask} onOpenDetail={openDetail}
              />
            ))}

            {user && token && (
              <AddTaskRow
                token={token} userId={user.id} visibleCols={visibleCols}
                projects={projectOptions} users={users}
                onAdded={t => setTasks(prev => [...prev, t])}
              />
            )}
          </>
        )}
      </div>

      {/* Detail drawer */}
      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={editValues.title as string || selected?.title || ""}
        subtitle={selected?.project
          ? `${selected.project.client?.companyName ?? ""} · ${selected.project.projectName}`
          : "Personal task"}
        footer={
          <>
            <button onClick={() => setSelected(null)}
              className="px-4 py-2 text-sm rounded-lg border border-border hover:bg-gray-50 transition-colors">
              Cancel
            </button>
            <button onClick={handleDrawerSave} disabled={saving}
              className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-50">
              {saving ? "Saving…" : "Save"}
            </button>
          </>
        }
      >
        <DrawerSection title="Details" />
        {selected?.taskRef && (
          <DrawerField label="Reference">
            <span className="font-mono text-sm text-muted-foreground select-all">{selected.taskRef}</span>
          </DrawerField>
        )}
        <DrawerField label="Title">
          <input value={editValues.title as string ?? ""} onChange={e => setEditValues(p => ({ ...p, title: e.target.value }))}
            className="w-full px-3 py-1.5 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </DrawerField>
        <DrawerField label="Status">
          <select value={editValues.status as string ?? "todo"} onChange={e => setEditValues(p => ({ ...p, status: e.target.value }))}
            className="w-full px-3 py-1.5 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
            {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </DrawerField>
        <DrawerField label="Priority">
          <select value={editValues.priority as string ?? ""} onChange={e => setEditValues(p => ({ ...p, priority: e.target.value }))}
            className="w-full px-3 py-1.5 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
            <option value="">—</option>
            {Object.entries(PRIORITY_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </DrawerField>
        <DrawerField label="Assignee">
          <select value={editValues.assignedToId as string ?? ""} onChange={e => setEditValues(p => ({ ...p, assignedToId: e.target.value }))}
            className="w-full px-3 py-1.5 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
            <option value="">— unassigned —</option>
            {users.map(u => <option key={u.id} value={u.id}>{u.fullName}</option>)}
          </select>
        </DrawerField>
        <DrawerField label="Project">
          <select value={editValues.projectId as string ?? ""} onChange={e => setEditValues(p => ({ ...p, projectId: e.target.value }))}
            className="w-full px-3 py-1.5 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
            <option value="">— none —</option>
            {projectOptions.map(p => <option key={p.id} value={p.id}>{p.projectName}</option>)}
          </select>
        </DrawerField>
        <DrawerField label="Start Date">
          <div className="px-3 py-1.5 border border-border rounded-lg bg-white">
            <DateInput value={editValues.startDate as string ?? ""} onChange={v => setEditValues(p => ({ ...p, startDate: v }))} placeholder="Set start date" />
          </div>
        </DrawerField>
        <DrawerField label="Due Date">
          <div className="px-3 py-1.5 border border-border rounded-lg bg-white">
            <DateInput value={editValues.dueDate as string ?? ""} onChange={v => setEditValues(p => ({ ...p, dueDate: v }))} placeholder="Set due date" />
          </div>
        </DrawerField>
        <DrawerField label="Est. Hours">
          <input type="number" min="0" step="0.5" value={editValues.estimatedHours as string ?? ""}
            onChange={e => setEditValues(p => ({ ...p, estimatedHours: e.target.value }))}
            className="w-full px-3 py-1.5 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </DrawerField>

        <DrawerSection title="Description" />
        <div className="px-6 py-3">
          <textarea value={editValues.description as string ?? ""}
            onChange={e => setEditValues(p => ({ ...p, description: e.target.value }))}
            rows={4} placeholder="Add a description…"
            className="w-full px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
        </div>

        {customFields.length > 0 && (
          <>
            <DrawerSection title="Custom Fields" />
            {customFields.map(field => (
              <DrawerField key={field.id} label={field.label}>
                <FieldValueEditor
                  field={field}
                  value={selectedVals.find(v => v.fieldId === field.id)?.value ?? null}
                  onChange={val => handleCustomFieldSave(field.id, val)}
                />
              </DrawerField>
            ))}
          </>
        )}
      </Drawer>
    </div>
  );
}
