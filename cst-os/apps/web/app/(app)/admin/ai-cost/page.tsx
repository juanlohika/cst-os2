"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { cn } from "@/lib/utils";
import { DollarSign, TrendingUp, AlertTriangle, Cpu, Info, Bot, RefreshCw, Loader2, Settings } from "lucide-react";
import Link from "next/link";

interface AiApp {
  id: string;
  name: string;
  category: string;
  isSystemApp: boolean;
  disabledAt: string | null;
  costThisMonth: number;
  lastUsedAt: string | null;
  _count?: { sessions: number };
  createdBy?: { fullName: string } | null;
}

const CATEGORY_COLORS: Record<string, string> = {
  document_generation: "bg-blue-100 text-blue-700",
  planning:            "bg-violet-100 text-violet-700",
  analysis:            "bg-amber-100 text-amber-700",
  validation:          "bg-green-100 text-green-700",
  design:              "bg-indigo-100 text-indigo-700",
};

const CATEGORY_LABELS: Record<string, string> = {
  document_generation: "Documentation",
  planning: "Planning",
  analysis: "Analysis",
  validation: "Data",
  design: "Design",
};

export default function AiCostMonitorPage() {
  const { token } = useAuth();
  const [apps, setApps] = useState<AiApp[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.get<AiApp[]>("/ai-apps", token);
      setApps(Array.isArray(res) ? res : []);
    } catch {
      setApps([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const totalCost = apps.reduce((s, a) => s + (a.costThisMonth ?? 0), 0);
  const totalSessions = apps.reduce((s, a) => s + (a._count?.sessions ?? 0), 0);
  const activeApps = apps.filter((a) => !a.disabledAt).length;

  // Group by category
  const byCategory = Object.entries(
    apps.reduce((acc, a) => {
      const cat = a.category;
      acc[cat] = (acc[cat] ?? 0) + (a.costThisMonth ?? 0);
      return acc;
    }, {} as Record<string, number>),
  ).sort((a, b) => b[1] - a[1]);

  const maxCost = Math.max(...apps.map((a) => a.costThisMonth ?? 0), 0.01);

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <DollarSign className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-3">AI Cost Monitor</span>
        <span className="text-xs bg-amber-100 text-amber-700 border border-amber-200 px-2 py-0.5 rounded font-medium">
          All costs are Estimated
        </span>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={fetchData} disabled={loading}
            className="h-7 w-7 flex items-center justify-center rounded border border-input hover:bg-gray-50 transition-colors disabled:opacity-50">
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} strokeWidth={2} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* Summary cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Est. This Month",   value: `$${totalCost.toFixed(2)}`,        icon: DollarSign,    color: "text-blue-600" },
            { label: "Total Sessions",    value: totalSessions.toString(),           icon: Cpu,           color: "text-violet-600" },
            { label: "Active Apps",       value: activeApps.toString(),              icon: Bot,           color: "text-green-600" },
            { label: "Budget Remaining",  value: totalCost === 0 ? "No limit set" : "—", icon: AlertTriangle, color: "text-amber-600" },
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

        {loading ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
            <span className="text-sm">Loading...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Cost by App */}
            <div className="lg:col-span-2 bg-white rounded-lg border border-border shadow-card overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <h2 className="text-sm font-semibold">Cost by App</h2>
                <span className="text-xs text-muted-foreground">{apps.length} apps · {totalSessions} total sessions</span>
              </div>
              <div className="p-4 flex flex-col gap-2">
                {apps.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">No apps found.</p>
                ) : (
                  apps.map((app) => {
                    const pct = maxCost > 0 ? ((app.costThisMonth ?? 0) / maxCost) * 100 : 0;
                    return (
                      <div key={app.id} className="flex items-center gap-3">
                        <div className="w-36 text-xs font-medium text-foreground truncate flex-shrink-0">{app.name}</div>
                        <div className="flex-1 h-5 bg-gray-100 rounded overflow-hidden">
                          <div
                            className={cn("h-full rounded transition-all", app.disabledAt ? "bg-gray-300" : "bg-blue-500")}
                            style={{ width: `${Math.max(pct, app.costThisMonth > 0 ? 2 : 0)}%` }}
                          />
                        </div>
                        <div className="w-20 text-right flex-shrink-0">
                          <span className="text-xs font-semibold text-foreground">
                            ${(app.costThisMonth ?? 0).toFixed(4)}
                          </span>
                        </div>
                        <div className="w-12 text-right flex-shrink-0">
                          <span className="text-xs text-muted-foreground">{app._count?.sessions ?? 0} sess</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right column */}
            <div className="flex flex-col gap-4">
              {/* Cost by Category */}
              <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
                <div className="px-4 py-3 border-b border-border">
                  <h2 className="text-sm font-semibold">Cost by Category</h2>
                </div>
                <div className="p-4 flex flex-col gap-2">
                  {byCategory.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-3">No data yet.</p>
                  ) : (
                    byCategory.map(([cat, cost]) => (
                      <div key={cat} className="flex items-center justify-between gap-2">
                        <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-medium", CATEGORY_COLORS[cat] ?? "bg-gray-100 text-gray-600")}>
                          {CATEGORY_LABELS[cat] ?? cat}
                        </span>
                        <span className="text-xs font-semibold">${cost.toFixed(4)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Budget notice */}
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-amber-600 flex-shrink-0" strokeWidth={2} />
                  <span className="text-xs font-semibold text-amber-900">Budget Management</span>
                </div>
                <p className="text-xs text-amber-800">
                  Per-app and system-wide monthly budget caps, alert thresholds, and auto-disable rules will be configurable once AI App sessions are active (Phase 7).
                </p>
                <Link href="/admin/settings" className="text-xs text-amber-700 underline font-medium">
                  Configure in System Settings →
                </Link>
              </div>

              {/* Last used */}
              <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
                <div className="px-4 py-3 border-b border-border">
                  <h2 className="text-sm font-semibold">Recently Used</h2>
                </div>
                <div className="p-3 flex flex-col gap-1">
                  {apps
                    .filter((a) => a.lastUsedAt)
                    .sort((a, b) => new Date(b.lastUsedAt!).getTime() - new Date(a.lastUsedAt!).getTime())
                    .slice(0, 5)
                    .map((app) => (
                      <div key={app.id} className="flex items-center justify-between gap-2 py-1">
                        <span className="text-xs font-medium truncate">{app.name}</span>
                        <span className="text-[10px] text-muted-foreground flex-shrink-0">
                          {new Date(app.lastUsedAt!).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        </span>
                      </div>
                    ))
                  }
                  {!apps.some((a) => a.lastUsedAt) && (
                    <p className="text-xs text-muted-foreground text-center py-3">No usage recorded yet.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
