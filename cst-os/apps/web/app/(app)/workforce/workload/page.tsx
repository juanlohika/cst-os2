"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

interface UserWorkload {
  id: string;
  fullName: string;
  role: string;
  profilePhotoUrl: string | null;
  capacityHoursPerWeek: number;
  openTaskCount: number;
}

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Admin", manager: "Manager", supervisor: "Supervisor", ba: "BA",
};

// Derive a rough utilization % from open task count vs capacity
// Assumes avg 2h per task. This will be replaced when time-log API is built.
function calcUtil(tasks: number, capacity: number): number {
  const estimated = tasks * 2;
  return Math.min(Math.round((estimated / (capacity || 40)) * 100), 120);
}

function UtilCell({ pct }: { pct: number }) {
  const bg =
    pct >= 90 ? "bg-red-500" :
    pct >= 70 ? "bg-amber-400" :
    pct > 0  ? "bg-green-400" :
    "bg-gray-100";
  const text =
    pct >= 90 ? "text-white" :
    pct >= 70 ? "text-amber-900" :
    pct > 0  ? "text-green-900" :
    "text-muted-foreground";
  return (
    <div className={cn("h-8 rounded flex items-center justify-center text-xs font-semibold w-full", bg, text)}>
      {pct > 0 ? `${pct}%` : "—"}
    </div>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export default function WorkloadPage() {
  const { token } = useAuth();
  const [users, setUsers] = useState<UserWorkload[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [usersRes, tasksRes] = await Promise.all([
        api.get<{ data: any[] }>("/users?limit=100&status=active", token ?? undefined),
        api.get<any[]>("/tasks?limit=500&status=in_progress,todo", token ?? undefined),
      ]);
      const userList: any[] = usersRes.data ?? [];
      const taskList: any[] = Array.isArray(tasksRes) ? tasksRes : (tasksRes as any).data ?? [];

      // Count open tasks per user
      const countByUser: Record<string, number> = {};
      for (const t of taskList) {
        if (t.assignedToId) countByUser[t.assignedToId] = (countByUser[t.assignedToId] ?? 0) + 1;
      }

      setUsers(userList.map((u: any) => ({
        id: u.id,
        fullName: u.fullName,
        role: u.role,
        profilePhotoUrl: u.profilePhotoUrl ?? null,
        capacityHoursPerWeek: u.capacityHoursPerWeek ?? 40,
        openTaskCount: countByUser[u.id] ?? 0,
      })));
    } catch {
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchData(); }, [fetchData]);

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar">
        <span className="text-sm font-semibold text-foreground">Workload View</span>
        <div className="ml-4 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-green-400 inline-block" /> &lt;70%</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-amber-400 inline-block" /> 70–90%</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-500 inline-block" /> &gt;90%</span>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">Loading...</div>
        ) : (
          <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-border">
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground w-56 sticky left-0 bg-gray-50">
                      Team Member
                    </th>
                    <th className="text-left px-3 py-2.5 text-xs font-semibold text-muted-foreground w-20">Capacity</th>
                    <th className="text-left px-3 py-2.5 text-xs font-semibold text-muted-foreground w-20">Open Tasks</th>
                    <th className="text-left px-3 py-2.5 text-xs font-semibold text-muted-foreground w-24">Utilization</th>
                    {DAYS.map((d) => (
                      <th key={d} className="text-center px-2 py-2.5 text-xs font-semibold text-muted-foreground w-20">{d}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {users.map((u, i) => {
                    const pct = calcUtil(u.openTaskCount, u.capacityHoursPerWeek);
                    return (
                      <tr key={u.id} className={cn("border-b border-border last:border-0", i % 2 === 0 ? "" : "bg-gray-50/50")}>
                        <td className="px-4 py-2.5 sticky left-0 bg-inherit">
                          <div className="flex items-center gap-2">
                            <Avatar name={u.fullName} src={u.profilePhotoUrl} size="xs" />
                            <div>
                              <div className="font-medium text-xs leading-tight">{u.fullName}</div>
                              <div className="text-[10px] text-muted-foreground">{ROLE_LABELS[u.role] ?? u.role}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-muted-foreground">{u.capacityHoursPerWeek}h/wk</td>
                        <td className="px-3 py-2.5 text-xs font-medium">{u.openTaskCount}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <div className="h-1.5 w-16 bg-gray-100 rounded-full overflow-hidden">
                              <div
                                className={cn("h-full rounded-full", pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-400" : "bg-green-400")}
                                style={{ width: `${Math.min(pct, 100)}%` }}
                              />
                            </div>
                            <span className={cn("text-xs font-semibold", pct >= 90 ? "text-red-600" : pct >= 70 ? "text-amber-600" : "text-green-600")}>
                              {pct}%
                            </span>
                          </div>
                        </td>
                        {DAYS.map((d) => (
                          <td key={d} className="px-2 py-1.5">
                            <UtilCell pct={pct} />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                  {users.length === 0 && (
                    <tr>
                      <td colSpan={4 + DAYS.length} className="px-4 py-8 text-center text-sm text-muted-foreground">
                        No active team members found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 border-t border-border bg-gray-50">
              <p className="text-xs text-muted-foreground">
                Utilization estimated from open task count (2h avg per task) ÷ weekly capacity. Accurate time-log data coming in Phase 4F.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
