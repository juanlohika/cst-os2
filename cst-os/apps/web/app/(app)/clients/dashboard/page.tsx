"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Building2, HeartPulse, AlertTriangle, UserCheck,
  TrendingUp, Circle, ArrowRight,
} from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { cn } from "@/lib/utils";

interface HealthSummary {
  healthy: number;
  atRisk: number;
  critical: number;
  total: number;
}

interface StageCount {
  stage: string;
  count: number;
}

interface UnassignedClient {
  id: string;
  companyName: string;
  lifecycleStage: string | null;
  clientHealthScore: number;
}

interface TierCount { tier: string; count: number; }

interface DashboardData {
  health: HealthSummary;
  stages: StageCount[];
  tiers: TierCount[];
  unassigned: UnassignedClient[];
  totalActive: number;
}

const STAGE_LABELS: Record<string, string> = {
  prospect: "Prospect", qualified: "Qualified", proposal: "Proposal",
  negotiation: "Negotiation", won: "Won", onboarding: "Onboarding",
  active: "Active", hypercare: "Hypercare", at_risk: "At Risk",
  churned: "Churned", inactive: "Inactive",
  // Legacy values (map to closest equivalent)
  acquisition: "Onboarding", implementation: "Active", go_live: "Active",
  turnover: "Active", bau: "Active", renewal: "Active", expansion: "Active",
  closure: "Inactive", closed: "Inactive",
};

const STAGE_COLORS: Record<string, string> = {
  active: "bg-green-100 text-green-700 border-green-200",
  onboarding: "bg-blue-100 text-blue-700 border-blue-200",
  hypercare: "bg-violet-100 text-violet-700 border-violet-200",
  at_risk: "bg-amber-100 text-amber-700 border-amber-200",
  churned: "bg-red-100 text-red-700 border-red-200",
  prospect: "bg-gray-100 text-gray-600 border-gray-200",
  qualified: "bg-sky-100 text-sky-700 border-sky-200",
  proposal: "bg-indigo-100 text-indigo-700 border-indigo-200",
  negotiation: "bg-orange-100 text-orange-700 border-orange-200",
  won: "bg-emerald-100 text-emerald-700 border-emerald-200",
  inactive: "bg-gray-100 text-gray-500 border-gray-200",
};

function HealthDot({ score }: { score: number }) {
  if (score >= 80) return <Circle className="w-2 h-2 fill-green-500 text-green-500" />;
  if (score >= 60) return <Circle className="w-2 h-2 fill-amber-500 text-amber-500" />;
  return <Circle className="w-2 h-2 fill-red-500 text-red-500" />;
}

export default function ClientDashboardPage() {
  const { token } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      // Fetch clients to compute metrics client-side
      const res = await api.get<{ data: any[]; total: number }>("/clients?limit=500", token ?? undefined);
      const clients: any[] = Array.isArray(res) ? res : (res.data ?? []);

      const healthy = clients.filter((c) => c.clientHealthScore >= 80).length;
      const atRisk = clients.filter((c) => c.clientHealthScore >= 60 && c.clientHealthScore < 80).length;
      const critical = clients.filter((c) => c.clientHealthScore < 60).length;
      const totalActive = clients.filter((c) => ["active", "hypercare", "onboarding"].includes(c.lifecycleStage ?? c.status ?? "")).length;

      // Stage counts
      const stageCounts: Record<string, number> = {};
      for (const c of clients) {
        const s = c.lifecycleStage ?? c.status ?? "unknown";
        stageCounts[s] = (stageCounts[s] ?? 0) + 1;
      }
      const stages = Object.entries(stageCounts)
        .map(([stage, count]) => ({ stage, count }))
        .sort((a, b) => b.count - a.count);

      // Tier distribution
      const TIER_ORDER = ["VIP", "1", "2", "3", "4", "5"];
      const tierMap: Record<string, number> = {};
      for (const c of clients) { const t = c.tier ?? ""; if (t) tierMap[t] = (tierMap[t] ?? 0) + 1; }
      const tiers = TIER_ORDER.map((t) => ({ tier: t, count: tierMap[t] ?? 0 }));

      // Unassigned (no accountMgr)
      const unassigned = clients
        .filter((c) => !c.accountMgr && ["active", "onboarding", "hypercare"].includes(c.lifecycleStage ?? ""))
        .slice(0, 8)
        .map((c) => ({
          id: c.id,
          companyName: c.companyName,
          lifecycleStage: c.lifecycleStage,
          clientHealthScore: c.clientHealthScore ?? 0,
        }));

      setData({
        health: { healthy, atRisk, critical, total: clients.length },
        stages,
        tiers,
        unassigned,
        totalActive,
      });
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchData(); }, [fetchData]);

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar">
        <span className="text-sm font-semibold text-foreground">Client Management</span>
        <div className="ml-auto">
          <Link
            href="/clients"
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
          >
            All Accounts <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">Loading...</div>
        ) : !data ? (
          <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">Failed to load dashboard.</div>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Top metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Total Clients</span>
                  <Building2 className="w-4 h-4 text-blue-600" strokeWidth={2} />
                </div>
                <span className="text-2xl font-bold">{data.health.total}</span>
              </div>
              <div className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Active Clients</span>
                  <TrendingUp className="w-4 h-4 text-green-600" strokeWidth={2} />
                </div>
                <span className="text-2xl font-bold text-green-600">{data.totalActive}</span>
              </div>
              <div className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">At Risk</span>
                  <AlertTriangle className="w-4 h-4 text-amber-500" strokeWidth={2} />
                </div>
                <span className="text-2xl font-bold text-amber-500">{data.health.atRisk}</span>
              </div>
              <div className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Critical Health</span>
                  <HeartPulse className="w-4 h-4 text-red-500" strokeWidth={2} />
                </div>
                <span className="text-2xl font-bold text-red-500">{data.health.critical}</span>
              </div>
            </div>

            {/* Tier distribution */}
            {data.tiers && (
              <div className="grid grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { tier: "VIP",   color: "bg-purple-50 border-purple-200", badge: "bg-purple-100 text-purple-700 border-purple-200", label: "VIP" },
                  { tier: "1",     color: "bg-red-50 border-red-200",        badge: "bg-red-100 text-red-700 border-red-200",        label: "Tier 1" },
                  { tier: "2",     color: "bg-orange-50 border-orange-200",  badge: "bg-orange-100 text-orange-700 border-orange-200", label: "Tier 2" },
                  { tier: "3",     color: "bg-amber-50 border-amber-200",    badge: "bg-amber-100 text-amber-700 border-amber-200",  label: "Tier 3" },
                  { tier: "4",     color: "bg-blue-50 border-blue-200",      badge: "bg-blue-100 text-blue-700 border-blue-200",     label: "Tier 4" },
                  { tier: "5",     color: "bg-gray-50 border-gray-200",      badge: "bg-gray-100 text-gray-600 border-gray-200",     label: "Tier 5" },
                ].map((t) => {
                  const count = data.tiers.find((x) => x.tier === t.tier)?.count ?? 0;
                  return (
                    <div key={t.tier} className={cn("rounded-lg border p-3 flex flex-col gap-1", t.color)}>
                      <span className={cn("self-start text-xs px-1.5 py-0.5 rounded border font-semibold", t.badge)}>{t.label}</span>
                      <span className="text-2xl font-bold text-foreground">{count}</span>
                      <span className="text-[10px] text-muted-foreground">accounts</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Health distribution */}
              <div className="bg-white rounded-lg border border-border p-5 shadow-card">
                <div className="flex items-center gap-2 mb-4">
                  <HeartPulse className="w-4 h-4 text-blue-600" strokeWidth={2} />
                  <h3 className="text-sm font-semibold">Health Distribution</h3>
                </div>
                <div className="flex flex-col gap-3">
                  {[
                    { label: "Healthy", count: data.health.healthy, color: "bg-green-500", textColor: "text-green-700" },
                    { label: "At Risk", count: data.health.atRisk, color: "bg-amber-400", textColor: "text-amber-700" },
                    { label: "Critical", count: data.health.critical, color: "bg-red-500", textColor: "text-red-700" },
                  ].map((h) => (
                    <div key={h.label}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className={cn("font-medium", h.textColor)}>{h.label}</span>
                        <span className="text-muted-foreground">{h.count} / {data.health.total}</span>
                      </div>
                      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className={cn("h-full rounded-full", h.color)}
                          style={{ width: `${data.health.total ? (h.count / data.health.total) * 100 : 0}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* By lifecycle stage */}
              <div className="bg-white rounded-lg border border-border p-5 shadow-card lg:col-span-2">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-violet-600" strokeWidth={2} />
                    <h3 className="text-sm font-semibold">By Lifecycle Stage</h3>
                  </div>
                  <Link href="/clients" className="text-xs text-blue-600 hover:underline">View all</Link>
                </div>
                <div className="flex flex-wrap gap-2">
                  {data.stages.map((s) => (
                    <div
                      key={s.stage}
                      className={cn(
                        "flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium",
                        STAGE_COLORS[s.stage] ?? "bg-gray-100 text-gray-600 border-gray-200",
                      )}
                    >
                      <span>{STAGE_LABELS[s.stage] ?? s.stage}</span>
                      <span className="font-bold">{s.count}</span>
                    </div>
                  ))}
                  {data.stages.length === 0 && (
                    <p className="text-xs text-muted-foreground">No client data yet.</p>
                  )}
                </div>
              </div>
            </div>

            {/* Unassigned accounts */}
            {data.unassigned.length > 0 && (
              <div className="bg-white rounded-lg border border-amber-200 p-5 shadow-card">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-amber-600" strokeWidth={2} />
                    <h3 className="text-sm font-semibold">Unassigned Active Accounts</h3>
                    <span className="text-xs bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded font-medium border border-amber-200">
                      {data.unassigned.length}
                    </span>
                  </div>
                  <Link href="/clients/assignment" className="text-xs text-blue-600 hover:underline">Assign accounts</Link>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                  {data.unassigned.map((c) => (
                    <Link
                      key={c.id}
                      href={`/clients/${c.id}`}
                      className="flex items-center gap-2 p-2 rounded border border-border hover:border-blue-300 hover:bg-blue-50/30 transition-colors"
                    >
                      <HealthDot score={c.clientHealthScore} />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium truncate">{c.companyName}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {STAGE_LABELS[c.lifecycleStage ?? ""] ?? c.lifecycleStage ?? "—"}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
