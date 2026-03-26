"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  TrendingUp, Trophy, Gauge, Target, PieChart, ArrowRight,
  CheckCircle2, AlertTriangle, Clock,
} from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { cn, formatDate } from "@/lib/utils";

interface Milestone {
  id: string;
  title: string;
  status: string;
  dueDate: string | null;
  project: { id: string; projectName: string; client: { companyName: string } } | null;
}

const QUICK_LINKS = [
  { href: "/performance/kpi",            icon: Trophy,   label: "KPI Scorecards",       desc: "Period scores per team member",          color: "text-blue-600" },
  { href: "/performance/milestones",     icon: Gauge,    label: "Milestone Tracker",    desc: "On-time vs late milestone leaderboard",  color: "text-violet-600" },
  { href: "/performance/usage-targets",  icon: Target,   label: "Usage & Targets",      desc: "Field app & manager app usage vs goals", color: "text-green-600" },
  { href: "/clients/pipeline",           icon: PieChart, label: "Acquisition Pipeline", desc: "Deal stages and pipeline wins",          color: "text-amber-600" },
];

export default function PerformanceDashboardPage() {
  const { token } = useAuth();
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [projectCount, setProjectCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [projRes] = await Promise.all([
        api.get<{ data: any[]; total: number }>("/projects?limit=200&status=active", token ?? undefined),
      ]);
      const projects: any[] = Array.isArray(projRes) ? projRes : (projRes.data ?? []);
      setProjectCount(projects.length);

      // Collect all milestones across projects
      const ms: Milestone[] = [];
      for (const p of projects) {
        for (const m of (p.milestones ?? [])) {
          ms.push({ ...m, project: { id: p.id, projectName: p.projectName, client: p.client } });
        }
      }
      setMilestones(ms);
    } catch {
      setMilestones([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const doneMilestones = milestones.filter((m) => m.status === "completed").length;
  const overdueMilestones = milestones.filter((m) =>
    m.dueDate && new Date(m.dueDate) < new Date() && m.status !== "completed",
  );
  const completionRate = milestones.length ? Math.round((doneMilestones / milestones.length) * 100) : 0;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar">
        <span className="text-sm font-semibold text-foreground">Performance</span>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">Loading...</div>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Active Projects</span>
                  <TrendingUp className="w-4 h-4 text-blue-600" strokeWidth={2} />
                </div>
                <span className="text-2xl font-bold">{projectCount}</span>
              </div>
              <div className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Milestone Completion</span>
                  <CheckCircle2 className="w-4 h-4 text-green-600" strokeWidth={2} />
                </div>
                <span className="text-2xl font-bold text-green-600">{completionRate}%</span>
              </div>
              <div className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Total Milestones</span>
                  <Gauge className="w-4 h-4 text-violet-600" strokeWidth={2} />
                </div>
                <span className="text-2xl font-bold">{milestones.length}</span>
              </div>
              <div className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Overdue Milestones</span>
                  <AlertTriangle className="w-4 h-4 text-red-500" strokeWidth={2} />
                </div>
                <span className="text-2xl font-bold text-red-500">{overdueMilestones.length}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Quick nav */}
              <div className="flex flex-col gap-2 lg:col-span-1">
                {QUICK_LINKS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="flex items-center gap-3 bg-white rounded-lg border border-border px-3.5 py-2.5 shadow-card hover:border-blue-300 hover:bg-blue-50/30 transition-colors"
                    >
                      <Icon className={cn("w-4 h-4 flex-shrink-0", item.color)} strokeWidth={2} />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium">{item.label}</div>
                        <div className="text-xs text-muted-foreground">{item.desc}</div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" strokeWidth={2} />
                    </Link>
                  );
                })}
              </div>

              {/* Overdue milestones */}
              <div className="bg-white rounded-lg border border-border p-5 shadow-card lg:col-span-2">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-red-500" strokeWidth={2} />
                    <h3 className="text-sm font-semibold">Overdue Milestones</h3>
                    {overdueMilestones.length > 0 && (
                      <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded font-medium border border-red-200">
                        {overdueMilestones.length}
                      </span>
                    )}
                  </div>
                  <Link href="/performance/milestones" className="text-xs text-blue-600 hover:underline flex items-center gap-1">
                    View all <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
                {overdueMilestones.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 gap-2 text-center">
                    <CheckCircle2 className="w-8 h-8 text-green-500" strokeWidth={1.5} />
                    <p className="text-sm font-medium text-foreground">No overdue milestones</p>
                    <p className="text-xs text-muted-foreground">All milestones are on track.</p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {overdueMilestones.slice(0, 6).map((m) => {
                      const days = Math.ceil((Date.now() - new Date(m.dueDate!).getTime()) / 86400000);
                      return (
                        <div key={m.id} className="flex items-center gap-3 p-2 rounded border border-red-100 bg-red-50/50">
                          <AlertTriangle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" strokeWidth={2} />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium truncate">{m.title}</div>
                            {m.project && (
                              <div className="text-xs text-muted-foreground truncate">
                                {m.project.client.companyName} · {m.project.projectName}
                              </div>
                            )}
                          </div>
                          <div className="text-right flex-shrink-0">
                            <div className="text-xs font-bold text-red-600">{days}d overdue</div>
                            {m.dueDate && (
                              <div className="text-[10px] text-muted-foreground">
                                {formatDate(m.dueDate, { month: "short", day: "numeric" })}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
