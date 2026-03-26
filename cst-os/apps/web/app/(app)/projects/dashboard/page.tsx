"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  FolderKanban, AlertTriangle, CheckCircle2,
  ArrowRight, Calendar, TrendingUp,
} from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { cn, formatDate } from "@/lib/utils";

interface ProjectSummary {
  id: string;
  projectName: string;
  phase: string;
  status: string;
  riskLevel: string | null;
  targetGoLiveDate: string | null;
  client: { companyName: string };
  pm: { fullName: string } | null;
}

const PHASE_LABELS: Record<string, string> = {
  pre_sales: "Pre-Sales", kickoff: "Kickoff", discovery: "Discovery",
  design: "Design", development: "Development", testing: "Testing",
  training: "Training", uat: "UAT", go_live: "Go-Live",
  hypercare: "Hypercare", closed: "Closed",
  // legacy
  analysis: "Analysis", completed: "Completed", turnover_to_maintenance: "Maintenance",
};

const RISK_COLORS: Record<string, string> = {
  low: "bg-green-100 text-green-700 border-green-200",
  medium: "bg-amber-100 text-amber-700 border-amber-200",
  high: "bg-red-100 text-red-700 border-red-200",
};

const PHASE_ORDER = [
  "pre_sales", "kickoff", "discovery", "design", "development",
  "testing", "training", "uat", "go_live", "hypercare",
];

export default function ProjectDashboardPage() {
  const { token } = useAuth();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchProjects = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.get<{ data: ProjectSummary[]; total: number }>(
        "/projects?limit=200&status=active",
        token ?? undefined,
      );
      const list: ProjectSummary[] = Array.isArray(res) ? res : (res.data ?? []);
      setProjects(list);
    } catch {
      setProjects([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchProjects(); }, [fetchProjects]);

  // Computed
  const activeProjects = projects.filter((p) => p.status === "active");
  const highRisk = projects.filter((p) => p.riskLevel === "high");
  const goLiveSoon = projects
    .filter((p) => {
      if (!p.targetGoLiveDate) return false;
      const days = Math.ceil((new Date(p.targetGoLiveDate).getTime() - Date.now()) / 86400000);
      return days >= 0 && days <= 30;
    })
    .sort((a, b) => new Date(a.targetGoLiveDate!).getTime() - new Date(b.targetGoLiveDate!).getTime());

  // Group by phase
  const byPhase: Record<string, ProjectSummary[]> = {};
  for (const p of projects) {
    if (!byPhase[p.phase]) byPhase[p.phase] = [];
    byPhase[p.phase].push(p);
  }
  const phases = PHASE_ORDER.filter((ph) => byPhase[ph]?.length > 0);

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar">
        <span className="text-sm font-semibold text-foreground">Project Management</span>
        <div className="ml-auto">
          <Link
            href="/projects"
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
          >
            All Projects <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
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
                  <FolderKanban className="w-4 h-4 text-blue-600" strokeWidth={2} />
                </div>
                <span className="text-2xl font-bold">{activeProjects.length}</span>
              </div>
              <div className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">High Risk</span>
                  <AlertTriangle className="w-4 h-4 text-red-500" strokeWidth={2} />
                </div>
                <span className="text-2xl font-bold text-red-500">{highRisk.length}</span>
              </div>
              <div className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Go-Live Next 30d</span>
                  <Calendar className="w-4 h-4 text-green-600" strokeWidth={2} />
                </div>
                <span className="text-2xl font-bold text-green-600">{goLiveSoon.length}</span>
              </div>
              <div className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">In UAT / Go-Live</span>
                  <CheckCircle2 className="w-4 h-4 text-violet-600" strokeWidth={2} />
                </div>
                <span className="text-2xl font-bold text-violet-600">
                  {projects.filter((p) => ["uat", "go_live"].includes(p.phase)).length}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Projects by phase */}
              <div className="bg-white rounded-lg border border-border p-5 shadow-card lg:col-span-2">
                <div className="flex items-center gap-2 mb-4">
                  <TrendingUp className="w-4 h-4 text-blue-600" strokeWidth={2} />
                  <h3 className="text-sm font-semibold">Projects by Phase</h3>
                </div>
                {phases.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No active projects.</p>
                ) : (
                  <div className="flex flex-col gap-4">
                    {phases.map((phase) => (
                      <div key={phase}>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            {PHASE_LABELS[phase] ?? phase}
                          </span>
                          <span className="text-xs text-muted-foreground">{byPhase[phase].length}</span>
                        </div>
                        <div className="flex flex-col gap-1">
                          {byPhase[phase].slice(0, 4).map((p) => (
                            <Link
                              key={p.id}
                              href={`/projects/${p.id}`}
                              className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-gray-50 border border-transparent hover:border-border transition-colors"
                            >
                              <span className="flex-1 text-sm font-medium truncate">{p.projectName}</span>
                              <span className="text-xs text-muted-foreground truncate hidden sm:block">{p.client.companyName}</span>
                              {p.riskLevel && p.riskLevel !== "low" && (
                                <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium flex-shrink-0", RISK_COLORS[p.riskLevel])}>
                                  {p.riskLevel}
                                </span>
                              )}
                            </Link>
                          ))}
                          {byPhase[phase].length > 4 && (
                            <Link href="/projects" className="text-xs text-blue-600 hover:underline px-2">
                              +{byPhase[phase].length - 4} more
                            </Link>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Upcoming go-lives */}
              <div className="bg-white rounded-lg border border-border p-5 shadow-card">
                <div className="flex items-center gap-2 mb-4">
                  <Calendar className="w-4 h-4 text-green-600" strokeWidth={2} />
                  <h3 className="text-sm font-semibold">Upcoming Go-Lives</h3>
                </div>
                {goLiveSoon.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No go-lives in the next 30 days.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {goLiveSoon.map((p) => {
                      const days = Math.ceil((new Date(p.targetGoLiveDate!).getTime() - Date.now()) / 86400000);
                      return (
                        <Link
                          key={p.id}
                          href={`/projects/${p.id}`}
                          className="flex items-start gap-2 p-2 rounded border border-border hover:border-blue-300 hover:bg-blue-50/30 transition-colors"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-medium truncate">{p.projectName}</div>
                            <div className="text-[10px] text-muted-foreground truncate">{p.client.companyName}</div>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <div className={cn(
                              "text-xs font-bold",
                              days <= 7 ? "text-red-600" : days <= 14 ? "text-amber-600" : "text-green-600",
                            )}>
                              {days}d
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {formatDate(p.targetGoLiveDate!, { month: "short", day: "numeric" })}
                            </div>
                          </div>
                        </Link>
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
