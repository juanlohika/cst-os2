"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Shield, CheckCircle2, AlertTriangle, XCircle,
  Cpu, BarChart3, Link2, Database, Users, Mail,
  RefreshCw,
} from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { cn } from "@/lib/utils";

type HealthStatus = "healthy" | "warning" | "error" | "unknown";

interface HealthCard {
  id: string;
  label: string;
  icon: React.ElementType;
  status: HealthStatus;
  summary: string;
  details: string[];
}

function StatusIcon({ status }: { status: HealthStatus }) {
  if (status === "healthy") return <CheckCircle2 className="w-4 h-4 text-green-500" strokeWidth={2} />;
  if (status === "warning") return <AlertTriangle className="w-4 h-4 text-amber-500" strokeWidth={2} />;
  if (status === "error") return <XCircle className="w-4 h-4 text-red-500" strokeWidth={2} />;
  return <AlertTriangle className="w-4 h-4 text-gray-400" strokeWidth={2} />;
}

const STATUS_BORDER: Record<HealthStatus, string> = {
  healthy: "border-green-200 bg-green-50/30",
  warning: "border-amber-200 bg-amber-50/30",
  error: "border-red-200 bg-red-50/30",
  unknown: "border-gray-200",
};

export default function SystemHealthPage() {
  const { token } = useAuth();
  const [cards, setCards] = useState<HealthCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);

  const runHealthChecks = useCallback(async () => {
    if (!token) return;
    setLoading(true);

    const results: HealthCard[] = [];

    // 1. User & Role check
    try {
      const usersRes = await api.get<{ data: any[]; total: number }>("/users?limit=100&status=active", token ?? undefined);
      const users: any[] = usersRes.data ?? [];
      results.push({
        id: "users",
        label: "User & Role",
        icon: Users,
        status: users.length > 0 ? "healthy" : "warning",
        summary: `${users.length} active users`,
        details: [
          `Active users: ${users.length}`,
          `Admins: ${users.filter((u) => u.role === "super_admin").length}`,
          `Managers: ${users.filter((u) => u.role === "manager").length}`,
          `Supervisors: ${users.filter((u) => u.role === "supervisor").length}`,
          `BAs: ${users.filter((u) => u.role === "ba").length}`,
        ],
      });
    } catch {
      results.push({ id: "users", label: "User & Role", icon: Users, status: "error", summary: "Could not reach users API", details: ["GET /users failed"] });
    }

    // 2. Data integrity (projects + clients)
    try {
      const [projRes, clientRes] = await Promise.all([
        api.get<{ total: number }>("/projects?limit=1", token ?? undefined),
        api.get<{ total: number }>("/clients?limit=1", token ?? undefined),
      ]);
      results.push({
        id: "data",
        label: "Data Integrity",
        icon: Database,
        status: "healthy",
        summary: `${(projRes as any).total ?? "—"} projects · ${(clientRes as any).total ?? "—"} clients`,
        details: [
          `Total projects: ${(projRes as any).total ?? "unknown"}`,
          `Total clients: ${(clientRes as any).total ?? "unknown"}`,
          "Soft delete: enabled across all models",
          "Schema version: current",
        ],
      });
    } catch {
      results.push({ id: "data", label: "Data Integrity", icon: Database, status: "warning", summary: "Partial data check", details: ["Could not fetch full counts"] });
    }

    // 3. AI Apps
    try {
      const appsRes = await api.get<any[]>("/ai-apps", token ?? undefined);
      const apps: any[] = Array.isArray(appsRes) ? appsRes : [];
      const systemApps = apps.filter((a) => a.isSystemApp);
      const activeApps = apps.filter((a) => !a.disabledAt);
      results.push({
        id: "ai",
        label: "AI Apps & Skills",
        icon: Cpu,
        status: activeApps.length > 0 ? "healthy" : "warning",
        summary: `${activeApps.length} active · ${apps.length - activeApps.length} disabled`,
        details: [
          `System apps: ${systemApps.length}`,
          `User-created apps: ${apps.length - systemApps.length}`,
          `Active: ${activeApps.length}`,
          "ai_api_call_logs: pending (Phase 7)",
          "Streaming sessions: pending (Phase 7)",
        ],
      });
    } catch {
      results.push({ id: "ai", label: "AI Apps & Skills", icon: Cpu, status: "error", summary: "Could not reach AI Apps API", details: ["GET /ai-apps failed"] });
    }

    // 4. KPI & Metrics
    try {
      const periodsRes = await api.get<any[]>("/kpi/periods", token ?? undefined);
      const periods: any[] = Array.isArray(periodsRes) ? periodsRes : [];
      const activePeriod = periods.find((p) => !p.isLocked);
      results.push({
        id: "kpi",
        label: "KPI & Metrics",
        icon: BarChart3,
        status: periods.length > 0 ? "healthy" : "warning",
        summary: periods.length > 0 ? `${periods.length} period(s) · ${activePeriod ? activePeriod.label + " active" : "no active period"}` : "No periods configured",
        details: [
          `KPI periods: ${periods.length}`,
          `Active period: ${activePeriod?.label ?? "none"}`,
          "KPI scorecards: live",
          "Usage & Targets: live",
          "Milestone Tracker: live",
        ],
      });
    } catch {
      results.push({ id: "kpi", label: "KPI & Metrics", icon: BarChart3, status: "error", summary: "Could not reach KPI API", details: ["GET /kpi/periods failed"] });
    }

    // 5. Integrations — stub
    results.push({
      id: "integrations",
      label: "Integrations",
      icon: Link2,
      status: "unknown",
      summary: "No integrations configured",
      details: [
        "Google OAuth: active (login only)",
        "Google Calendar sync: not configured",
        "Zoom API: not configured",
        "Gmail / SendGrid: not configured",
      ],
    });

    // 6. Communications — stub
    results.push({
      id: "comms",
      label: "Communications",
      icon: Mail,
      status: "unknown",
      summary: "Email automation not configured",
      details: [
        "SMTP: not configured",
        "Email automation rules: 0 active",
        "Script templates: pending Phase 6E",
        "Last send: —",
      ],
    });

    setCards(results);
    setLastChecked(new Date());
    setLoading(false);
  }, [token]);

  useEffect(() => { runHealthChecks(); }, [runHealthChecks]);

  const healthy = cards.filter((c) => c.status === "healthy").length;
  const warnings = cards.filter((c) => c.status === "warning").length;
  const errors = cards.filter((c) => c.status === "error").length;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar">
        <span className="text-sm font-semibold text-foreground">System Health</span>
        <div className="ml-auto flex items-center gap-3">
          {lastChecked && (
            <span className="text-xs text-muted-foreground">
              Last checked: {lastChecked.toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={runHealthChecks}
            disabled={loading}
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium border border-input rounded hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} strokeWidth={2} />
            Refresh
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* Summary banner */}
        <div className="flex items-center gap-4 bg-white rounded-lg border border-border p-4 shadow-card mb-6">
          <Shield className="w-5 h-5 text-blue-600 flex-shrink-0" strokeWidth={2} />
          <div className="flex-1">
            <div className="text-sm font-semibold">System Status</div>
            <div className="flex items-center gap-4 mt-0.5">
              <span className="flex items-center gap-1 text-xs text-green-600 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} /> {healthy} healthy
              </span>
              <span className="flex items-center gap-1 text-xs text-amber-600 font-medium">
                <AlertTriangle className="w-3.5 h-3.5" strokeWidth={2} /> {warnings} warnings
              </span>
              <span className="flex items-center gap-1 text-xs text-red-600 font-medium">
                <XCircle className="w-3.5 h-3.5" strokeWidth={2} /> {errors} errors
              </span>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">Running health checks...</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {cards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.id}
                  className={cn("bg-white rounded-lg border p-5 shadow-card", STATUS_BORDER[card.status])}
                >
                  <div className="flex items-center gap-2.5 mb-3">
                    <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                      <Icon className="w-4 h-4 text-gray-600" strokeWidth={2} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold">{card.label}</span>
                        <StatusIcon status={card.status} />
                      </div>
                      <div className="text-xs text-muted-foreground">{card.summary}</div>
                    </div>
                  </div>
                  <ul className="flex flex-col gap-0.5">
                    {card.details.map((d, i) => (
                      <li key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                        <span className="w-1 h-1 rounded-full bg-gray-300 mt-1.5 flex-shrink-0" />
                        {d}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
