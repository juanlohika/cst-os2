"use client";

import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown, ChevronRight, Flag, Eye, EyeOff, Plus,
  MoreHorizontal, CheckCircle2, Circle, Loader2,
} from "lucide-react";
import { api } from "@/lib/api/client";
import { cn, formatDate } from "@/lib/utils";
import { DateInput } from "@/components/ui/date-input";
import { Task, UserOption, TASK_STATUS_COLORS, TASK_STATUS_LABELS } from "./types";
import { SubtaskInlineAdd } from "./SubtaskInlineAdd";
import { Drawer, DrawerField, DrawerSection } from "@/components/ui/drawer";
import { useToast } from "@/components/ui/toast";

const MAX_DEPTH = 2;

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
      title={stats ? `${stats.done}/${stats.total} subtasks done` : `${count} subtask${count !== 1 ? 's' : ''}`}
    >
      {stats ? `${stats.done}/${stats.total}` : count}
    </button>
  );
}

const STATUS_ORDER = ["todo", "in_progress", "for_review", "done"];

const PRIORITY_CONFIG: Record<string, { label: string; dot: string; color: string }> = {
  low:      { label: "Low",      dot: "bg-gray-400",   color: "text-gray-500" },
  medium:   { label: "Medium",   dot: "bg-amber-400",  color: "text-amber-600" },
  high:     { label: "High",     dot: "bg-orange-500", color: "text-orange-600" },
  critical: { label: "Critical", dot: "bg-red-500",    color: "text-red-600" },
};

// ── Inline pickers ─────────────────────────────────────────────────────────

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
      {Object.entries(TASK_STATUS_LABELS).map(([key, label]) => (
        <button key={key} onClick={() => { onChange(key); onClose(); }}
          className={cn("w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-gray-50", value === key && "bg-gray-50 font-medium")}>
          <span className={cn("w-2 h-2 rounded-full flex-shrink-0",
            key === "done" ? "bg-green-500" : key === "in_progress" ? "bg-blue-500" : key === "for_review" ? "bg-purple-500" : key === "blocked" ? "bg-red-500" : "bg-gray-300"
          )} />
          {label}
        </button>
      ))}
    </div>
  );
}

function PriorityPicker({ value, onChange, onClose }: {
  value: string; onChange: (v: string) => void; onClose: () => void;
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
          <span className={cn("w-2 h-2 rounded-full flex-shrink-0", cfg.dot)} />
          {cfg.label}
        </button>
      ))}
    </div>
  );
}

// ── Task row ───────────────────────────────────────────────────────────────

interface Props {
  task: Task;
  projectId: string;
  token: string;
  users: UserOption[];
  depth: number;
  onSubtaskAdded: (parentId: string, child: Task) => void;
  onTaskUpdated?: (id: string, patch: Partial<Task>) => void;
}

export function TaskRow({ task, projectId, token, users, depth, onSubtaskAdded, onTaskUpdated }: Props) {
  const { toast } = useToast();
  const [expanded, setExpanded] = useState(false);
  const [subtasks, setSubtasks] = useState<Task[]>([]);
  const [loadingSubtasks, setLoadingSubtasks] = useState(false);
  const [subStats, setSubStats] = useState<{ done: number; total: number } | null>(null);
  const [addingSubtask, setAddingSubtask] = useState(false);

  // Inline editing state
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(task.title);
  const [picker, setPicker] = useState<"status" | "priority" | null>(null);
  const [savingField, setSavingField] = useState<string | null>(null);

  // Detail drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editValues, setEditValues] = useState<Record<string, unknown>>({});
  const [savingDrawer, setSavingDrawer] = useState(false);

  const indent = depth * 24;

  async function loadSubtasks() {
    if (subtasks.length > 0) return;
    setLoadingSubtasks(true);
    try {
      const res = await api.get<{ data: Task[] }>(`/tasks?parentTaskId=${task.id}&limit=50`, token);
      const loaded = Array.isArray(res.data) ? res.data.map(t => ({ ...t, subtasks: t.subtasks ?? [] })) : [];
      setSubtasks(loaded);
      setSubStats({ done: loaded.filter(s => s.status === "done").length, total: loaded.length });
    } catch { /* silent */ } finally { setLoadingSubtasks(false); }
  }

  // Eagerly load subtask stats on mount so chip shows done/total without expanding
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

  // Recompute stats when subtasks change
  useEffect(() => {
    if (subtasks.length > 0) {
      setSubStats({ done: subtasks.filter(s => s.status === "done").length, total: subtasks.length });
    }
  }, [subtasks]);

  function toggle() {
    setExpanded(v => { if (!v) loadSubtasks(); return !v; });
  }

  function handleSubtaskAdded(child: Task) {
    setSubtasks(prev => [...prev, child]);
    onSubtaskAdded(task.id, child);
    setAddingSubtask(false);
  }

  async function patchTask(field: string, value: unknown) {
    setSavingField(field);
    try {
      await api.patch(`/tasks/${task.id}`, { [field]: value }, token);
      onTaskUpdated?.(task.id, { [field]: value } as Partial<Task>);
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

  function openDrawer() {
    setEditValues({
      title: task.title,
      status: task.status,
      priority: task.priority ?? "medium",
      dueDate: task.dueDate?.split("T")[0] ?? "",
      description: "",
      assignedToId: task.assignedTo?.id ?? "",
    });
    setDrawerOpen(true);
  }

  async function handleDrawerSave() {
    setSavingDrawer(true);
    try {
      await api.patch(`/tasks/${task.id}`, {
        title: editValues.title,
        status: editValues.status || undefined,
        priority: (editValues.priority as string) || undefined,
        dueDate: (editValues.dueDate as string) || undefined,
        assignedToId: (editValues.assignedToId as string) || undefined,
      }, token);
      onTaskUpdated?.(task.id, editValues as Partial<Task>);
      toast("Task saved", "success");
      setDrawerOpen(false);
    } catch (err: any) { toast(err?.message ?? "Failed to save", "error"); }
    finally { setSavingDrawer(false); }
  }

  const isDone = task.status === "done";
  const pcfg = task.priority ? PRIORITY_CONFIG[task.priority] : null;

  return (
    <>
      <tr className={cn(
        "hover:bg-gray-50/80 transition-colors group",
        task.isMilestone && "bg-amber-50/30",
        expanded && "bg-blue-50/20",
        isDone && "opacity-60",
      )}>

        {/* Ref */}
        <td className="px-3 py-2 w-20">
          <span className="font-mono text-[10px] text-muted-foreground">{task.taskRef ?? "—"}</span>
        </td>

        {/* Chevron + title */}
        <td className="px-2 py-2" style={{ paddingLeft: `${indent + 8}px` }}>
          <div className="flex items-center gap-1.5">
            <button
              onClick={toggle}
              className="p-0.5 rounded hover:bg-gray-200 flex-shrink-0 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
              style={{ opacity: expanded ? 1 : undefined }}
              title={expanded ? "Collapse" : "Expand subtasks"}
            >
              {expanded
                ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
                : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />}
            </button>

            <div className="flex-1 min-w-0">
              {editingTitle ? (
                <input
                  autoFocus value={titleDraft}
                  onChange={e => setTitleDraft(e.target.value)}
                  onBlur={saveTitle}
                  onKeyDown={e => {
                    if (e.key === "Enter") { e.preventDefault(); saveTitle(); }
                    if (e.key === "Escape") { setEditingTitle(false); setTitleDraft(task.title); }
                  }}
                  className="w-full text-sm font-medium bg-transparent focus:outline-none border-b border-blue-400"
                />
              ) : (
                <div
                  onClick={() => { setEditingTitle(true); setTitleDraft(task.title); }}
                  className={cn("text-sm font-medium cursor-text", task.isMilestone && "text-amber-700", isDone && "line-through text-muted-foreground")}
                >
                  {task.title}
                </div>
              )}
              {!editingTitle && (
                <div className="flex items-center gap-1.5 mt-0.5">
                  {task.type && (
                    <span className="text-[10px] text-muted-foreground capitalize">{task.type.replace(/_/g, " ")}</span>
                  )}
                  {((task.subtasks?.length ?? 0) > 0 || subStats) && (
                    <SubtaskChip
                      count={subStats?.total ?? task.subtasks?.length ?? 0}
                      stats={subStats}
                      onClick={e => { e.stopPropagation(); if (!expanded) { setExpanded(true); loadSubtasks(); } else setExpanded(false); }}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </td>

        {/* Flags */}
        <td className="px-2 py-2">
          <div className="flex items-center gap-1">
            {task.isMilestone && (
              <span title="Milestone" className="text-[10px] font-medium text-amber-600 bg-amber-50 border border-amber-200 px-1 py-0.5 rounded flex items-center gap-0.5">
                <Flag className="w-2.5 h-2.5" strokeWidth={2} /> M
              </span>
            )}
            {task.isExternal ? (
              <span title="Client-visible" className="text-[10px] font-medium text-blue-600 bg-blue-50 border border-blue-200 px-1 py-0.5 rounded flex items-center gap-0.5">
                <Eye className="w-2.5 h-2.5" strokeWidth={2} /> Ext
              </span>
            ) : (
              <span title="Internal" className="text-[10px] font-medium text-gray-500 bg-gray-50 border border-gray-200 px-1 py-0.5 rounded flex items-center gap-0.5">
                <EyeOff className="w-2.5 h-2.5" strokeWidth={2} /> Int
              </span>
            )}
          </div>
        </td>

        {/* Assignee */}
        <td className="px-3 py-2">
          <select
            value={task.assignedTo?.id ?? ""}
            onChange={e => patchTask("assignedToId", e.target.value || null)}
            className={cn(
              "text-xs bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-400 py-0.5 w-full max-w-[120px]",
              savingField === "assignedToId" && "animate-pulse",
              !task.assignedTo ? "text-muted-foreground/40" : "text-muted-foreground",
            )}
          >
            <option value="">— Unassigned —</option>
            {users.map(u => <option key={u.id} value={u.id}>{u.fullName}</option>)}
          </select>
        </td>

        {/* Due date */}
        <td className="px-3 py-2">
          <DateInput
            value={task.dueDate?.split("T")[0] ?? ""}
            onChange={v => patchTask("dueDate", v || null)}
            isOverdue={!!(task.dueDate && new Date(task.dueDate) < new Date() && task.status !== "done")}
            placeholder="Set date"
            className={savingField === "dueDate" ? "animate-pulse" : undefined}
          />
        </td>

        {/* Priority */}
        <td className="px-3 py-2">
          <div className="relative">
            <button
              onClick={() => setPicker(picker === "priority" ? null : "priority")}
              className={cn("flex items-center gap-1 text-xs hover:opacity-70 transition-opacity", pcfg?.color ?? "text-muted-foreground/40", savingField === "priority" && "animate-pulse")}
            >
              {pcfg && <span className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", pcfg.dot)} />}
              <span>{pcfg?.label ?? "—"}</span>
            </button>
            {picker === "priority" && (
              <PriorityPicker value={task.priority ?? "medium"} onClose={() => setPicker(null)}
                onChange={v => { setPicker(null); patchTask("priority", v); }} />
            )}
          </div>
        </td>

        {/* Status */}
        <td className="px-3 py-2">
          <div className="relative">
            <button
              onClick={() => setPicker(picker === "status" ? null : "status")}
              className={cn("text-xs font-medium transition-colors hover:opacity-70", TASK_STATUS_COLORS[task.status], savingField === "status" && "animate-pulse")}
            >
              {TASK_STATUS_LABELS[task.status] ?? task.status}
            </button>
            {picker === "status" && (
              <StatusPicker value={task.status} onClose={() => setPicker(null)}
                onChange={v => { setPicker(null); patchTask("status", v); }} />
            )}
          </div>
        </td>

        {/* Actions */}
        <td className="px-2 py-2 w-8">
          <button
            onClick={openDrawer}
            className="p-1 rounded hover:bg-gray-200 opacity-0 group-hover:opacity-100 transition-opacity"
            title="Open detail"
          >
            <MoreHorizontal className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
          </button>
        </td>
      </tr>

      {/* Subtask expansion */}
      {expanded && (
        <tr>
          <td colSpan={7} className="p-0 border-b border-border bg-blue-50/10">
            <div className="flex flex-col">
              {loadingSubtasks && (
                <div className="flex items-center gap-2 px-4 py-2 text-xs text-muted-foreground" style={{ paddingLeft: `${indent + 48}px` }}>
                  <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2} /> Loading…
                </div>
              )}

              {subtasks.length > 0 && (
                <table className="w-full text-sm">
                  <tbody>
                    {subtasks.map(sub => (
                      <TaskRow
                        key={sub.id} task={sub} projectId={projectId}
                        token={token} users={users} depth={depth + 1}
                        onSubtaskAdded={onSubtaskAdded} onTaskUpdated={onTaskUpdated}
                      />
                    ))}
                  </tbody>
                </table>
              )}

              {depth < MAX_DEPTH && (
                addingSubtask ? (
                  <div style={{ paddingLeft: `${indent + 32}px` }} className="py-1 pr-4">
                    <SubtaskInlineAdd
                      parentTaskId={task.id} projectId={projectId} token={token}
                      depth={depth + 1} onAdded={handleSubtaskAdded}
                      onCancel={() => setAddingSubtask(false)}
                    />
                  </div>
                ) : (
                  <button
                    onClick={() => setAddingSubtask(true)}
                    className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-blue-600 py-1.5 transition-colors w-fit"
                    style={{ paddingLeft: `${indent + 40}px` }}
                  >
                    <Plus className="w-3 h-3" strokeWidth={2} /> Add subtask
                  </button>
                )
              )}
            </div>
          </td>
        </tr>
      )}

      {/* Detail drawer — rendered via portal to avoid invalid DOM nesting inside <tbody> */}
      {typeof window !== "undefined" && createPortal(
        <Drawer
          open={drawerOpen} onClose={() => setDrawerOpen(false)}
          title={task.title}
          subtitle={`Project task${task.type ? ` · ${task.type.replace(/_/g, " ")}` : ""}`}
          footer={
            <>
              <button onClick={() => setDrawerOpen(false)}
                className="px-4 py-2 text-sm rounded-lg border border-border hover:bg-gray-50 transition-colors">
                Cancel
              </button>
              <button onClick={handleDrawerSave} disabled={savingDrawer}
                className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-50">
                {savingDrawer ? "Saving…" : "Save"}
              </button>
            </>
          }
        >
          <DrawerSection title="Details" />
          <DrawerField label="Title">
            <input value={editValues.title as string ?? ""}
              onChange={e => setEditValues(p => ({ ...p, title: e.target.value }))}
              className="w-full px-3 py-1.5 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </DrawerField>
          <DrawerField label="Status">
            <select value={editValues.status as string ?? "todo"}
              onChange={e => setEditValues(p => ({ ...p, status: e.target.value }))}
              className="w-full px-3 py-1.5 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
              {Object.entries(TASK_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </DrawerField>
          <DrawerField label="Priority">
            <select value={editValues.priority as string ?? ""}
              onChange={e => setEditValues(p => ({ ...p, priority: e.target.value }))}
              className="w-full px-3 py-1.5 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">—</option>
              {Object.entries(PRIORITY_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </DrawerField>
          <DrawerField label="Assignee">
            <select value={editValues.assignedToId as string ?? ""}
              onChange={e => setEditValues(p => ({ ...p, assignedToId: e.target.value }))}
              className="w-full px-3 py-1.5 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">— Unassigned —</option>
              {users.map(u => <option key={u.id} value={u.id}>{u.fullName}</option>)}
            </select>
          </DrawerField>
          <DrawerField label="Due Date">
            <div className="px-3 py-1.5 border border-border rounded-lg bg-white">
              <DateInput value={editValues.dueDate as string ?? ""} onChange={v => setEditValues(p => ({ ...p, dueDate: v }))} placeholder="Set due date" />
            </div>
          </DrawerField>
        </Drawer>,
        document.body
      )}
    </>
  );
}
