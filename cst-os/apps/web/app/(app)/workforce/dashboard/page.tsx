"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Users, Activity, UserPlus, AlertTriangle,
  ArrowRight, Clock, Network, CalendarClock, ClipboardList,
} from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

interface UserSummary {
  id: string;
  fullName: string;
  role: string;
  department: string | null;
  capacityHoursPerWeek: number;
  profilePhotoUrl: string | null;
  status: string;
}

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Admin", manager: "Manager", supervisor: "Supervisor", ba: "Business Analyst",
};

export default function WorkforceDashboardPage() {
  const { token } = useAuth();
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.get<{ data: UserSummary[] }>("/users?limit=100&status=active", token ?? undefined);
      setUsers(res.data ?? []);
    } catch {
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const total = users.length;
  const byRole = users.reduce<Record<string, number>>((acc, u) => {
    acc[u.role] = (acc[u.role] ?? 0) + 1;
    return acc;
  }, {});

  const QUICK_LINKS = [
    { href: "/workforce/workload",          icon: Activity,      label: "Workload View",         desc: "Team utilization heatmap by day",        color: "text-blue-600" },
    { href: "/workforce/time-logs",         icon: Clock,         label: "Time Logs",             desc: "Log and review hours per task",          color: "text-green-600" },
    { href: "/workforce/monthly-planning",  icon: CalendarClock, label: "Monthly Planning",      desc: "Calendar view of team assignments",       color: "text-violet-600" },
    { href: "/workforce/manpower-planning", icon: AlertTriangle, label: "Manpower Planning (AI)", desc: "AI-powered hiring recommendations",      color: "text-amber-600" },
    { href: "/workforce/org-chart",         icon: Network,       label: "Org Chart",             desc: "Team reporting structure visualization",  color: "text-teal-600" },
    { href: "/workforce/onboarding",        icon: UserPlus,      label: "Onboarding Tracker",    desc: "New hire checklists and progress",        color: "text-pink-600" },
    { href: "/workforce/department-goals",  icon: ClipboardList, label: "Department Goals",      desc: "KPI targets per role and metric",         color: "text-indigo-600" },
  ];

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar">
        <span className="text-sm font-semibold text-foreground">Workforce Management</span>
        <div className="ml-auto">
          <Link
            href="/workforce/team"
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
          >
            Team Members <ArrowRight className="w-3 h-3" />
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
                  <span className="text-xs text-muted-foreground">Total Team Members</span>
                  <Users className="w-4 h-4 text-blue-600" strokeWidth={2} />
                </div>
                <span className="text-2xl font-bold">{total}</span>
              </div>
              {Object.entries(byRole).slice(0, 3).map(([role, count]) => (
                <div key={role} className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">{ROLE_LABELS[role] ?? role}</span>
                    <Users className="w-4 h-4 text-violet-600" strokeWidth={2} />
                  </div>
                  <span className="text-2xl font-bold">{count}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Team list */}
              <div className="bg-white rounded-lg border border-border p-5 shadow-card">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-600" strokeWidth={2} />
                    <h3 className="text-sm font-semibold">Active Team Members</h3>
                  </div>
                  <Link href="/workforce/team" className="text-xs text-blue-600 hover:underline">View all</Link>
                </div>
                <div className="flex flex-col gap-1">
                  {users.slice(0, 10).map((u) => (
                    <div key={u.id} className="flex items-center gap-3 py-1.5 px-1 rounded hover:bg-gray-50">
                      <Avatar name={u.fullName} src={u.profilePhotoUrl} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">{u.fullName}</div>
                        <div className="text-xs text-muted-foreground">
                          {ROLE_LABELS[u.role] ?? u.role}
                          {u.department ? ` · ${u.department}` : ""}
                        </div>
                      </div>
                      <span className="text-xs text-muted-foreground flex-shrink-0">{u.capacityHoursPerWeek}h/wk</span>
                    </div>
                  ))}
                  {users.length > 10 && (
                    <Link href="/workforce/team" className="text-xs text-blue-600 hover:underline pt-1 px-1">
                      +{users.length - 10} more members
                    </Link>
                  )}
                  {users.length === 0 && (
                    <p className="text-sm text-muted-foreground py-4 text-center">No active team members found.</p>
                  )}
                </div>
              </div>

              {/* Quick nav links */}
              <div className="flex flex-col gap-2">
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
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
