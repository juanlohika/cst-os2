"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { cn } from "@/lib/utils";
import { HeartPulse, Loader2, Search, RefreshCw } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";

interface ClientHealth {
  id: string;
  companyName: string;
  tier: string | null;
  healthStatus: string | null;
  healthScore: number | null;
  lifecycleStage: string | null;
  accountMgr: { id: string; fullName: string; profilePhotoUrl?: string | null } | null;
  _count?: { projects?: number; rfas?: number };
}

type HealthFilter = "" | "healthy" | "at_risk" | "critical";

const LIFECYCLE_LABELS: Record<string, string> = {
  acquisition:    "Acquisition",
  onboarding:     "Onboarding",
  implementation: "Implementation",
  go_live:        "Go-Live",
  hypercare:      "Hypercare",
  turnover:       "Turnover",
  bau:            "BAU",
  renewal:        "Renewal",
  expansion:      "Expansion",
  closure:        "Closure",
};

function HealthDot({ status }: { status: string | null }) {
  if (status === "healthy")  return <span className="w-2.5 h-2.5 rounded-full bg-green-500 flex-shrink-0 inline-block" />;
  if (status === "at_risk")  return <span className="w-2.5 h-2.5 rounded-full bg-amber-400 flex-shrink-0 inline-block" />;
  if (status === "critical") return <span className="w-2.5 h-2.5 rounded-full bg-red-500 flex-shrink-0 inline-block" />;
  return <span className="w-2.5 h-2.5 rounded-full bg-gray-300 flex-shrink-0 inline-block" />;
}

function HealthBadge({ status }: { status: string | null }) {
  const styles: Record<string, string> = {
    healthy:  "bg-green-100 text-green-700 border-green-200",
    at_risk:  "bg-amber-100 text-amber-700 border-amber-200",
    critical: "bg-red-100 text-red-700 border-red-200",
  };
  const label = status === "at_risk" ? "At Risk" : status ? status.charAt(0).toUpperCase() + status.slice(1) : "Unknown";
  return (
    <span className={cn("text-xs px-2 py-0.5 rounded-full border font-medium", styles[status ?? ""] ?? "bg-gray-100 text-gray-500 border-gray-200")}>
      {label}
    </span>
  );
}

function ScoreBar({ score }: { score: number | null }) {
  if (score === null) return <span className="text-xs text-muted-foreground">—</span>;
  const color = score >= 70 ? "bg-green-500" : score >= 50 ? "bg-amber-400" : "bg-red-400";
  return (
    <div className="flex items-center gap-2">
      <div className="w-20 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div className={cn("h-full rounded-full", color)} style={{ width: `${Math.min(100, score)}%` }} />
      </div>
      <span className="text-xs font-medium">{score}</span>
    </div>
  );
}

export default function ClientHealthPage() {
  const { token } = useAuth();
  const [clients, setClients] = useState<ClientHealth[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<HealthFilter>("");

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.get<any>("/clients?limit=200", token);
      const list: any[] = Array.isArray(res) ? res : (res?.data ?? []);
      setClients(list);
    } catch {
      setClients([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = clients.filter((c) => {
    const matchSearch = !search || c.companyName.toLowerCase().includes(search.toLowerCase());
    const matchStatus = !statusFilter || c.healthStatus === statusFilter;
    return matchSearch && matchStatus;
  });

  const healthy  = clients.filter((c) => c.healthStatus === "healthy").length;
  const atRisk   = clients.filter((c) => c.healthStatus === "at_risk").length;
  const critical = clients.filter((c) => c.healthStatus === "critical").length;
  const unknown  = clients.filter((c) => !c.healthStatus).length;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <HeartPulse className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Client Health Monitor</span>

        {([
          { value: "" as HealthFilter,         label: "All" },
          { value: "healthy" as HealthFilter,  label: "🟢 Healthy" },
          { value: "at_risk" as HealthFilter,  label: "🟡 At Risk" },
          { value: "critical" as HealthFilter, label: "🔴 Critical" },
        ]).map((f) => (
          <button key={f.value} onClick={() => setStatusFilter(f.value)}
            className={cn("h-full px-4 text-sm font-medium border-b-2 transition-colors",
              statusFilter === f.value ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {f.label}
          </button>
        ))}

        <div className="ml-auto flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search accounts..."
              className="pl-7 pr-3 h-7 text-xs border border-input rounded bg-white focus:outline-none w-44"
            />
          </div>
          <button onClick={fetchData} className="h-7 w-7 flex items-center justify-center rounded border border-input hover:bg-gray-50">
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: "🟢 Healthy",  value: healthy,  color: "text-green-600" },
            { label: "🟡 At Risk",  value: atRisk,   color: "text-amber-600" },
            { label: "🔴 Critical", value: critical, color: "text-red-600" },
            { label: "⚪ Unknown",  value: unknown,  color: "text-muted-foreground" },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <span className={cn("text-2xl font-bold", s.color)}>{s.value}</span>
            </div>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
            <span className="text-sm">Loading...</span>
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-semibold">All Accounts — Health Overview</h2>
              <span className="text-xs text-muted-foreground">{filtered.length} accounts</span>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-gray-50/50">
                  {["Account", "Tier", "Stage", "Health Score", "Status", "Account Manager", "Open RFAs"].map((h) => (
                    <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id} className={cn(
                    "border-b border-border last:border-0 hover:bg-gray-50/40 transition-colors",
                    c.healthStatus === "critical" && "bg-red-50/30",
                    c.healthStatus === "at_risk"  && "bg-amber-50/20",
                  )}>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <HealthDot status={c.healthStatus} />
                        <Link href={`/clients/${c.id}`} className="text-sm font-medium hover:text-blue-600">{c.companyName}</Link>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      {c.tier
                        ? <span className={cn("text-xs px-1.5 py-0.5 rounded border font-semibold",
                            c.tier === "VIP" ? "bg-purple-100 text-purple-700 border-purple-200" :
                            c.tier === "1"   ? "bg-red-100 text-red-700 border-red-200" :
                            c.tier === "2"   ? "bg-orange-100 text-orange-700 border-orange-200" :
                            c.tier === "3"   ? "bg-amber-100 text-amber-700 border-amber-200" :
                            c.tier === "4"   ? "bg-blue-100 text-blue-700 border-blue-200" :
                            "bg-gray-100 text-gray-600 border-gray-200")}>
                            {c.tier === "VIP" ? "VIP" : `Tier ${c.tier}`}
                          </span>
                        : <span className="text-xs text-muted-foreground">—</span>}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {c.lifecycleStage ? (LIFECYCLE_LABELS[c.lifecycleStage] ?? c.lifecycleStage.replace(/_/g, " ")) : "—"}
                    </td>
                    <td className="px-4 py-2.5"><ScoreBar score={c.healthScore} /></td>
                    <td className="px-4 py-2.5"><HealthBadge status={c.healthStatus} /></td>
                    <td className="px-4 py-2.5">
                      {c.accountMgr ? (
                        <div className="flex items-center gap-1.5">
                          <Avatar name={c.accountMgr.fullName} src={c.accountMgr.profilePhotoUrl ?? null} size="xs" />
                          <span className="text-xs">{c.accountMgr.fullName}</span>
                        </div>
                      ) : <span className="text-xs text-red-500 font-medium">Unassigned</span>}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {c._count?.rfas != null
                        ? <span className={cn("font-medium", c._count.rfas > 0 ? "text-amber-600" : "text-muted-foreground")}>{c._count.rfas}</span>
                        : <span className="text-muted-foreground">—</span>}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-10 text-sm text-muted-foreground">
                      {search || statusFilter ? "No accounts match your filters." : "No client accounts found."}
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
