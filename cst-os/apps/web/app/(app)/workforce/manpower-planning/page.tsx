"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { cn } from "@/lib/utils";
import { ClipboardList, Bot, ArrowRight, Loader2, Users, Briefcase, AlertTriangle } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";

interface TeamMember {
  id: string;
  fullName: string;
  role: string;
  profilePhotoUrl: string | null;
  capacityHoursPerWeek: number;
  _count?: { assignedTasks?: number; managedProjects?: number };
}

function utilizationColor(pct: number) {
  if (pct >= 90) return "text-red-600 bg-red-50";
  if (pct >= 70) return "text-amber-600 bg-amber-50";
  return "text-green-600 bg-green-50";
}

function UtilBar({ pct }: { pct: number }) {
  return (
    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden w-full">
      <div className={cn("h-full rounded-full", pct >= 90 ? "bg-red-400" : pct >= 70 ? "bg-amber-400" : "bg-green-500")}
        style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

export default function ManpowerPlanningPage() {
  const { token } = useAuth();
  const [team, setTeam]     = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchTeam = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.get<{ data: TeamMember[] }>("/users?limit=100&status=active", token);
      setTeam(res?.data ?? []);
    } catch {
      setTeam([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchTeam(); }, [fetchTeam]);

  // Estimate utilization from open task count × 2h avg ÷ capacity
  function utilPct(member: TeamMember) {
    const tasks = member._count?.assignedTasks ?? 0;
    const cap   = member.capacityHoursPerWeek || 40;
    return Math.round((tasks * 2 / cap) * 100);
  }

  const overCapacity = team.filter((m) => utilPct(m) >= 90).length;
  const atRisk       = team.filter((m) => utilPct(m) >= 70 && utilPct(m) < 90).length;
  const available    = team.filter((m) => utilPct(m) < 70).length;
  const avgUtil      = team.length ? Math.round(team.reduce((s, m) => s + utilPct(m), 0) / team.length) : 0;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <ClipboardList className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Manpower Planning</span>
        <div className="ml-auto">
          <Link href="/admin/ai-apps/manpower-advisor"
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors">
            <Bot className="w-3.5 h-3.5" strokeWidth={2} />
            AI Manpower Advisor
            <ArrowRight className="w-3 h-3" strokeWidth={2} />
          </Link>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Total Members", value: team.length, icon: Users, color: "text-foreground" },
            { label: "Avg Utilization", value: `${avgUtil}%`, icon: ClipboardList, color: avgUtil >= 90 ? "text-red-600" : avgUtil >= 70 ? "text-amber-600" : "text-green-600" },
            { label: "Over Capacity", value: overCapacity, icon: AlertTriangle, color: "text-red-600" },
            { label: "Available", value: available, icon: Briefcase, color: "text-green-600" },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.label} className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{m.label}</span>
                  <Icon className={cn("w-4 h-4", m.color)} strokeWidth={2} />
                </div>
                <span className={cn("text-2xl font-bold", m.color)}>{m.value}</span>
              </div>
            );
          })}
        </div>

        {/* AI prompt card */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6 flex items-start gap-3">
          <Bot className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
          <div className="flex-1">
            <p className="text-sm font-medium text-blue-900">Manpower Planning Advisor</p>
            <p className="text-xs text-blue-700 mt-0.5">
              Get AI-generated capacity analysis with Current Load, Team Capacity, Pipeline Projection, Utilization Assessment, and Hiring Recommendations.
            </p>
          </div>
          <Link href="/admin/ai-apps/manpower-advisor"
            className="flex items-center gap-1 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors flex-shrink-0">
            Launch <ArrowRight className="w-3 h-3" strokeWidth={2} />
          </Link>
        </div>

        {/* Team capacity table */}
        <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <h2 className="text-sm font-semibold">Team Capacity Overview</h2>
            <p className="text-xs text-muted-foreground">Utilization estimated from open task count × 2h avg</p>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
              <span className="text-sm">Loading team data...</span>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-gray-50/50">
                  {["Team Member", "Role", "Capacity", "Open Tasks", "Utilization", "Status"].map((h) => (
                    <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {team.map((m) => {
                  const pct = utilPct(m);
                  const tasks = m._count?.assignedTasks ?? 0;
                  return (
                    <tr key={m.id} className="border-b border-border last:border-0 hover:bg-gray-50/40 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Avatar name={m.fullName} src={m.profilePhotoUrl} size="xs" />
                          <span className="text-sm font-medium">{m.fullName}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground capitalize">
                        {m.role.replace(/_/g, " ")}
                      </td>
                      <td className="px-4 py-3 text-xs text-foreground">
                        {m.capacityHoursPerWeek ?? 40}h/wk
                      </td>
                      <td className="px-4 py-3 text-xs text-foreground">{tasks}</td>
                      <td className="px-4 py-3 w-36">
                        <div className="flex flex-col gap-1">
                          <UtilBar pct={pct} />
                          <span className="text-xs font-medium text-muted-foreground">{pct}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium", utilizationColor(pct))}>
                          {pct >= 90 ? "Over Capacity" : pct >= 70 ? "At Risk" : "Available"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
