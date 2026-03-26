"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api/client";
import { Task } from "./types";

interface Props {
  parentTaskId: string;
  projectId?: string | null;
  token: string;
  depth: number;
  onAdded: (t: Task) => void;
  onCancel: () => void;
}

export function SubtaskInlineAdd({ parentTaskId, projectId, token, depth, onAdded, onCancel }: Props) {
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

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
      onAdded({ ...created, subtasks: created.subtasks ?? [] });
      setTitle("");
      // Stay open for rapid entry — focus back
      setTimeout(() => inputRef.current?.focus(), 0);
    } catch { /* silent — toast handled by parent if needed */ } finally {
      setSaving(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") { e.preventDefault(); submit(); }
    if (e.key === "Escape") { e.preventDefault(); onCancel(); }
  }

  return (
    <div className="flex items-center gap-2 px-2 py-1 rounded-md bg-white border border-blue-300 focus-within:border-blue-500 transition-colors">
      {saving
        ? <Loader2 className="w-3 h-3 text-muted-foreground animate-spin flex-shrink-0" strokeWidth={2} />
        : <span className="w-3 h-3 rounded-full border border-gray-300 flex-shrink-0" />}
      <input
        ref={inputRef}
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => { if (!title.trim()) onCancel(); }}
        placeholder="Subtask name..."
        className="flex-1 text-sm bg-transparent focus:outline-none placeholder:text-muted-foreground/50 min-w-0"
      />
      <span className="text-[10px] text-muted-foreground/50 flex-shrink-0 hidden sm:block">↵ add · esc cancel</span>
    </div>
  );
}
