"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, AlertTriangle, Search } from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { cn, formatDate } from "@/lib/utils";

interface MilestoneRow {
  id: string;
  title: string;
  status: string;
  dueDate: string | null;
  projectId: string;
  projectName: string;
  clientName: string;
  phase: string | null;
}

const STATUS_COLORS: Record<string, string> = {
  completed: "bg-green-100 text-green-700 border-green-200",
  in_progress: "bg-blue-100 text-blue-700 border-blue-200",
  pending: "bg-gray-100 text-gray-600 border-gray-200",
  overdue: "bg-red-100 text-red-700 border-red-200",
};

export default function MilestoneTrackerPage() {
  const { token } = useAuth();
  const [milestones, setMilestones] = useState<MilestoneRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.get<{ data: any[] }>("/projects?limit=200", token ?? undefined);
      const projects: any[] = Array.isArray(res) ? res : (res.data ?? []);
      const rows: MilestoneRow[] = [];
      for (const p of projects) {
        for (const m of (p.milestones ?? [])) {
          const isOverdue = m.dueDate && new Date(m.dueDate) < new Date() && m.status !== "completed";
          rows.push({
            id: m.id,
            title: m.title,
            status: isOverdue ? "overdue" : m.status,
            dueDate: m.dueDate,
            projectId: p.id,
            projectName: p.projectName,
            clientName: p.client?.companyName ?? "—",
            phase: m.phase ?? p.phase,
          });
        }
      }
      setMilestones(rows);
    } catch {
      setMilestones([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = milestones.filter((m) => {
    const matchSearch = !search || m.title.toLowerCase().includes(search.toLowerCase()) ||
      m.projectName.toLowerCase().includes(search.toLowerCase()) ||
      m.clientName.toLowerCase().includes(search.toLowerCase());
    const matchStatus = !statusFilter || m.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const stats = {
    total: milestones.length,
    completed: milestones.filter((m) => m.status === "completed").length,
    overdue: milestones.filter((m) => m.status === "overdue").length,
    inProgress: milestones.filter((m) => m.status === "in_progress").length,
  };
  const completionRate = stats.total ? Math.round((stats.completed / stats.total) * 100) : 0;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-3">
        <span className="text-sm font-semibold text-foreground">Milestone Tracker</span>
        <div className="ml-auto flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className="pl-7 pr-3 h-7 text-xs border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-48"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-7 px-2 text-xs border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
          >
            <option value="">All Status</option>
            <option value="overdue">Overdue</option>
            <option value="in_progress">In Progress</option>
            <option value="pending">Pending</option>
            <option value="completed">Completed</option>
          </select>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* Summary row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Total",       value: stats.total,       color: "text-foreground" },
            { label: "Completed",   value: `${stats.completed} (${completionRate}%)`, color: "text-green-600" },
            { label: "In Progress", value: stats.inProgress,  color: "text-blue-600" },
            { label: "Overdue",     value: stats.overdue,     color: "text-red-500" },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <span className={cn("text-xl font-bold", s.color)}>{s.value}</span>
            </div>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">Loading...</div>
        ) : (
          <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-border">
                <tr>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Milestone</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Project</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Client</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Phase</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Due Date</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => (
                  <tr key={m.id} className="border-b border-border last:border-0 hover:bg-gray-50">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        {m.status === "completed"
                          ? <CheckCircle2 className="w-3.5 h-3.5 text-green-500 flex-shrink-0" strokeWidth={2} />
                          : m.status === "overdue"
                          ? <AlertTriangle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" strokeWidth={2} />
                          : <Circle className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" strokeWidth={2} />}
                        <span className="font-medium truncate max-w-xs">{m.title}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <Link href={`/projects/${m.projectId}`} className="text-blue-600 hover:underline text-xs">
                        {m.projectName}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground text-xs">{m.clientName}</td>
                    <td className="px-4 py-2.5 text-muted-foreground text-xs capitalize">{m.phase ?? "—"}</td>
                    <td className="px-4 py-2.5">
                      {m.dueDate ? (
                        <span className={cn("text-xs", m.status === "overdue" ? "text-red-600 font-medium" : "text-muted-foreground")}>
                          {formatDate(m.dueDate, { month: "short", day: "numeric", year: "numeric" })}
                        </span>
                      ) : (
                        <span className="text-muted-foreground/40 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={cn("text-xs px-1.5 py-0.5 rounded border font-medium capitalize", STATUS_COLORS[m.status] ?? STATUS_COLORS.pending)}>
                        {m.status.replace("_", " ")}
                      </span>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-muted-foreground">
                      {search || statusFilter ? "No milestones match your filters." : "No milestones found across active projects."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
