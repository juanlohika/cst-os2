"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { cn } from "@/lib/utils";
import { BarChart3, Loader2, RefreshCw, ChevronLeft, ChevronRight, User2, Layers, Building2 } from "lucide-react";

interface Project {
  id: string;
  projectName: string;
  projectType: string;
  phase: string;
  status: string;
  startDate: string | null;
  targetGoLiveDate: string | null;
  client: { id: string; companyName: string } | null;
  pm: { id: string; fullName: string } | null;
}

const PHASE_COLORS: Record<string, string> = {
  pre_sales_handover: "bg-gray-400",
  kickoff: "bg-blue-400",
  discovery: "bg-cyan-400",
  design: "bg-violet-400",
  development: "bg-indigo-400",
  testing: "bg-amber-400",
  training: "bg-orange-400",
  uat: "bg-yellow-400",
  go_live: "bg-green-500",
  hypercare: "bg-emerald-400",
  turnover_to_maintenance: "bg-teal-400",
  bau: "bg-slate-400",
};

const PHASE_LABELS: Record<string, string> = {
  pre_sales_handover: "Pre-Sales",
  kickoff: "Kickoff",
  discovery: "Discovery",
  design: "Design",
  development: "Development",
  testing: "Testing",
  training: "Training",
  uat: "UAT",
  go_live: "Go-Live",
  hypercare: "Hypercare",
  turnover_to_maintenance: "Turnover",
  bau: "BAU",
};

type GroupBy = "phase" | "person" | "client";

function getMonths(baseYear: number, baseMonth: number, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(baseYear, baseMonth + i, 1);
    return { label: d.toLocaleString("en-US", { month: "short", year: "2-digit" }), year: d.getFullYear(), month: d.getMonth() };
  });
}

function calcBar(startDate: string | null, endDate: string | null, months: ReturnType<typeof getMonths>) {
  if (!startDate || !endDate) return null;
  const s = new Date(startDate);
  const e = new Date(endDate);
  const rangeStart = new Date(months[0].year, months[0].month, 1);
  const rangeEnd = new Date(months[months.length - 1].year, months[months.length - 1].month + 1, 0);
  if (e < rangeStart || s > rangeEnd) return null;
  const total = rangeEnd.getTime() - rangeStart.getTime();
  const left = Math.max(0, (s.getTime() - rangeStart.getTime()) / total) * 100;
  const right = Math.max(0, (rangeEnd.getTime() - e.getTime()) / total) * 100;
  return { left: `${left.toFixed(1)}%`, width: `${Math.max(1, 100 - left - right).toFixed(1)}%` };
}

export default function TeamGanttPage() {
  const { token } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [groupBy, setGroupBy] = useState<GroupBy>("phase");
  const [offset, setOffset] = useState(0);
  const MONTHS = 6;

  const now = new Date();
  const months = getMonths(now.getFullYear(), now.getMonth() - 1 + offset, MONTHS);

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.get<any>("/projects?limit=100", token);
      setProjects(Array.isArray(res?.data) ? res.data : []);
    } catch { setProjects([]); } finally { setLoading(false); }
  }, [token]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const groups: Record<string, Project[]> = {};
  for (const p of projects) {
    const key = groupBy === "phase" ? (PHASE_LABELS[p.phase] ?? p.phase)
      : groupBy === "person" ? (p.pm?.fullName ?? "Unassigned")
      : (p.client?.companyName ?? "No Client");
    if (!groups[key]) groups[key] = [];
    groups[key].push(p);
  }

  const rangeStart = new Date(months[0].year, months[0].month, 1);
  const rangeEnd = new Date(months[months.length - 1].year, months[months.length - 1].month + 1, 0);
  const todayPct = ((now.getTime() - rangeStart.getTime()) / (rangeEnd.getTime() - rangeStart.getTime())) * 100;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <BarChart3 className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Team Gantt</span>
        {(["phase", "person", "client"] as GroupBy[]).map((g) => (
          <button key={g} onClick={() => setGroupBy(g)}
            className={cn("h-full px-3 text-xs font-medium border-b-2 transition-colors flex items-center gap-1",
              groupBy === g ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {g === "phase" && <Layers className="w-3 h-3" />}
            {g === "person" && <User2 className="w-3 h-3" />}
            {g === "client" && <Building2 className="w-3 h-3" />}
            {g.charAt(0).toUpperCase() + g.slice(1)}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1">
          <button onClick={() => setOffset((o) => o - 1)} className="p-1 rounded hover:bg-gray-100">
            <ChevronLeft className="w-4 h-4" strokeWidth={2} />
          </button>
          <span className="text-xs font-medium text-muted-foreground w-40 text-center">
            {months[0].label} – {months[MONTHS - 1].label}
          </span>
          <button onClick={() => setOffset((o) => o + 1)} className="p-1 rounded hover:bg-gray-100">
            <ChevronRight className="w-4 h-4" strokeWidth={2} />
          </button>
          <button onClick={fetchData} className="p-1 rounded hover:bg-gray-100 ml-1">
            <RefreshCw className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4">
        {loading ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} /><span className="text-sm">Loading...</span>
          </div>
        ) : projects.length === 0 ? (
          <div className="bg-white rounded-lg border border-border p-10 shadow-card flex flex-col items-center gap-3 text-center">
            <BarChart3 className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
            <h2 className="text-sm font-semibold">No Projects Found</h2>
            <p className="text-sm text-muted-foreground">Projects with start and target go-live dates will appear here.</p>
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
            {/* Header row */}
            <div className="flex border-b border-border">
              <div className="w-52 flex-shrink-0 px-3 py-2 bg-gray-50 border-r border-border">
                <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Project</span>
              </div>
              <div className="flex-1 grid" style={{ gridTemplateColumns: `repeat(${MONTHS}, 1fr)` }}>
                {months.map((m) => (
                  <div key={`${m.year}-${m.month}`} className="px-2 py-2 text-center border-r border-border last:border-r-0 bg-gray-50">
                    <span className="text-xs font-medium text-muted-foreground">{m.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Groups */}
            {Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)).map(([group, rows]) => (
              <div key={group}>
                <div className="flex bg-gray-50/60 border-b border-border">
                  <div className="w-52 flex-shrink-0 px-3 py-1.5 border-r border-border">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{group}</span>
                  </div>
                  <div className="flex-1 py-1.5" />
                </div>
                {rows.map((p) => {
                  const bar = calcBar(p.startDate, p.targetGoLiveDate, months);
                  const color = PHASE_COLORS[p.phase] ?? "bg-blue-400";
                  return (
                    <div key={p.id} className="flex border-b border-border last:border-b-0 hover:bg-gray-50/50" style={{ minHeight: 38 }}>
                      <div className="w-52 flex-shrink-0 px-3 py-2 border-r border-border flex flex-col justify-center">
                        <span className="text-xs font-medium text-foreground truncate">{p.projectName}</span>
                        <span className="text-[10px] text-muted-foreground truncate">
                          {groupBy !== "client" ? (p.client?.companyName ?? "—") : (p.pm?.fullName ?? "Unassigned")}
                        </span>
                      </div>
                      <div className="flex-1 relative py-2 px-0">
                        {/* Grid lines */}
                        <div className="absolute inset-0 grid pointer-events-none" style={{ gridTemplateColumns: `repeat(${MONTHS}, 1fr)` }}>
                          {months.map((m) => <div key={`${m.year}-${m.month}`} className="border-r border-border/40 last:border-r-0" />)}
                        </div>
                        {/* Today line */}
                        {todayPct >= 0 && todayPct <= 100 && (
                          <div className="absolute top-0 bottom-0 w-px bg-red-400/70 z-10" style={{ left: `${todayPct.toFixed(1)}%` }} />
                        )}
                        {/* Bar */}
                        {bar ? (
                          <div
                            className={cn("absolute top-1/2 -translate-y-1/2 h-5 rounded flex items-center px-1.5 overflow-hidden z-20", color)}
                            style={{ left: bar.left, width: bar.width }}
                          >
                            <span className="text-[9px] font-semibold text-white truncate leading-none">
                              {PHASE_LABELS[p.phase] ?? p.phase}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[10px] text-muted-foreground/40 italic ml-2 leading-9">no dates</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        {/* Legend */}
        {projects.length > 0 && (
          <div className="mt-3 flex items-center gap-3 flex-wrap">
            <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wide">Phases:</span>
            {Object.entries(PHASE_LABELS).map(([k, v]) => (
              <div key={k} className="flex items-center gap-1">
                <div className={cn("w-2.5 h-2.5 rounded-sm", PHASE_COLORS[k])} />
                <span className="text-[10px] text-muted-foreground">{v}</span>
              </div>
            ))}
            <div className="flex items-center gap-1 ml-2 border-l border-border pl-3">
              <div className="w-px h-3 bg-red-400/70" />
              <span className="text-[10px] text-muted-foreground">Today</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
