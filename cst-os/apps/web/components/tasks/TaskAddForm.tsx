"use client";

import { useState } from "react";
import { Flag, Eye, Loader2 } from "lucide-react";
import { api } from "@/lib/api/client";
import { useToast } from "@/components/ui/toast";
import { Task, UserOption, INTERNAL_ROLES, TASK_TYPES } from "./types";
import { DateInput } from "@/components/ui/date-input";

interface Props {
  projectId: string;
  token: string;
  users: UserOption[];
  parentTaskId?: string;
  onAdded: (t: Task) => void;
  onCancel: () => void;
  depth?: number;
}

export function TaskAddForm({ projectId, token, users, parentTaskId, onAdded, onCancel, depth = 0 }: Props) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "", type: "implementation", isMilestone: false,
    isExternal: false, priority: "medium", dueDate: "", assignedToId: "",
  });

  function handleAssigneeChange(userId: string) {
    const user = users.find((u) => u.id === userId);
    const autoExternal = user ? !INTERNAL_ROLES.includes(user.role) : false;
    setForm((p) => ({ ...p, assignedToId: userId, isExternal: autoExternal }));
  }

  async function handleAdd() {
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      const created = await api.post<Task>("/tasks", {
        projectId,
        parentTaskId,
        title: form.title,
        type: form.type,
        isMilestone: form.isMilestone,
        isExternal: form.isExternal,
        priority: form.priority,
        dueDate: form.dueDate || undefined,
        assignedToId: form.assignedToId || undefined,
      }, token);
      onAdded({ ...created, subtasks: created.subtasks ?? [] });
      toast(parentTaskId ? "Subtask added" : "Task created", "success");
      setForm({ title: "", type: "implementation", isMilestone: false, isExternal: false, priority: "medium", dueDate: "", assignedToId: "" });
    } catch (err: any) {
      toast(err?.message ?? "Failed to create", "error");
    } finally {
      setSaving(false);
    }
  }

  const indent = depth > 0 ? { marginLeft: `${depth * 24}px` } : {};

  return (
    <div style={indent} className="mb-2 bg-blue-50 border border-blue-200 rounded-lg p-3 flex flex-col gap-2">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <input
          autoFocus
          value={form.title}
          onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
          onKeyDown={(e) => { if (e.key === "Enter") handleAdd(); if (e.key === "Escape") onCancel(); }}
          placeholder={parentTaskId ? "Subtask title..." : "Task title..."}
          className="col-span-2 sm:col-span-4 h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring bg-white"
        />
        <select
          value={form.assignedToId}
          onChange={(e) => handleAssigneeChange(e.target.value)}
          className="h-8 px-2 text-sm border border-input rounded focus:outline-none bg-white"
        >
          <option value="">Assign to...</option>
          {users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
        </select>
        <select
          value={form.type}
          onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
          className="h-8 px-2 text-sm border border-input rounded focus:outline-none bg-white"
        >
          {TASK_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <select
          value={form.priority}
          onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
          className="h-8 px-2 text-sm border border-input rounded focus:outline-none bg-white"
        >
          {["low", "medium", "high", "critical"].map((v) => (
            <option key={v} value={v}>{v.charAt(0).toUpperCase() + v.slice(1)}</option>
          ))}
        </select>
        <div className="h-8 px-3 flex items-center border border-input rounded bg-white">
          <DateInput value={form.dueDate} onChange={v => setForm(p => ({ ...p, dueDate: v }))} placeholder="Set due date" />
        </div>
      </div>
      <div className="flex items-center gap-4">
        <label className="flex items-center gap-1.5 cursor-pointer text-xs">
          <input type="checkbox" checked={form.isMilestone} onChange={(e) => setForm((p) => ({ ...p, isMilestone: e.target.checked }))} />
          <Flag className="w-3 h-3 text-amber-500" strokeWidth={2} /> Milestone
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer text-xs">
          <input type="checkbox" checked={form.isExternal} onChange={(e) => setForm((p) => ({ ...p, isExternal: e.target.checked }))} />
          <Eye className="w-3 h-3 text-blue-500" strokeWidth={2} /> Client-visible
          {form.assignedToId && (
            <span className="text-[10px] text-muted-foreground italic ml-1">(auto-set by assignee)</span>
          )}
        </label>
        <div className="flex gap-2 ml-auto">
          <button onClick={onCancel} className="h-6 px-2 text-xs rounded border border-input hover:bg-white/80">Cancel</button>
          <button
            onClick={handleAdd}
            disabled={!form.title.trim() || saving}
            className="h-6 px-2 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
          >
            {saving ? <Loader2 className="w-2.5 h-2.5 animate-spin" strokeWidth={2} /> : null}
            {parentTaskId ? "Add Subtask" : "Add Task"}
          </button>
        </div>
      </div>
    </div>
  );
}
