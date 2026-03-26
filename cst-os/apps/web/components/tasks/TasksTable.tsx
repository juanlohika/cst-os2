"use client";

import { useState, useEffect } from "react";
import { Plus } from "lucide-react";
import { api } from "@/lib/api/client";
import { useToast } from "@/components/ui/toast";
import { Task, UserOption } from "./types";
import { TaskAddForm } from "./TaskAddForm";
import { TaskRow } from "./TaskRow";

interface Props {
  initialTasks: Task[];
  projectId: string;
  token: string;
  /** If false, the "Add Task" button and form are hidden */
  editable?: boolean;
}

export function TasksTable({ initialTasks, projectId, token, editable = true }: Props) {
  const { toast } = useToast();
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [showForm, setShowForm] = useState(false);
  const [users, setUsers] = useState<UserOption[]>([]);

  useEffect(() => {
    if (!token) return;
    api.get<{ data: UserOption[] }>("/users?limit=200", token)
      .then((r) => setUsers(r.data ?? []))
      .catch(() => {});
  }, [token]);

  function handleTopLevelAdded(t: Task) {
    setTasks((prev) => [...prev, t]);
    setShowForm(false);
  }

  function handleSubtaskAdded(parentId: string, child: Task) {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === parentId
          ? { ...t, subtasks: [...(t.subtasks ?? []), { id: child.id }] }
          : t,
      ),
    );
  }

  function handleTaskUpdated(id: string, patch: Partial<Task>) {
    setTasks((prev) => prev.map((t) => t.id === id ? { ...t, ...patch } : t));
  }

  const topLevel = tasks.filter((t) => !t.parentTaskId && t.status !== "cancelled");

  return (
    <div className="flex flex-col gap-2">
      {editable && (
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">{topLevel.length} task{topLevel.length !== 1 ? "s" : ""}</span>
          {!showForm && (
            <button
              onClick={() => setShowForm(true)}
              className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2.5} /> New Task
            </button>
          )}
        </div>
      )}

      {showForm && (
        <TaskAddForm
          projectId={projectId}
          token={token}
          users={users}
          onAdded={handleTopLevelAdded}
          onCancel={() => setShowForm(false)}
          depth={0}
        />
      )}

      {topLevel.length === 0 && !showForm ? (
        <div className="py-10 flex flex-col items-center gap-2 text-muted-foreground">
          <span className="text-sm">No tasks yet.</span>
          {editable && (
            <button onClick={() => setShowForm(true)} className="text-sm text-blue-600 hover:underline">
              + Add the first task
            </button>
          )}
        </div>
      ) : (
        <div className="border border-border rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-border">
              <tr>
                <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground w-20">Ref</th>
                <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground">Task</th>
                <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground w-20">Flags</th>
                <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground w-32">Assignee</th>
                <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground w-24">Due</th>
                <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground w-20">Priority</th>
                <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground w-24">Status</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {topLevel.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  projectId={projectId}
                  token={token}
                  users={users}
                  depth={0}
                  onSubtaskAdded={handleSubtaskAdded}
                  onTaskUpdated={handleTaskUpdated}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
