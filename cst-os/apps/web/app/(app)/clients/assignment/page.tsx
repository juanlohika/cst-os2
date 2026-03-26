"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { UserCheck, Bot, ArrowRight, Loader2, Building2, Users, AlertTriangle, ChevronDown } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";

interface PMLoad {
  id: string;
  fullName: string;
  role: string;
  profilePhotoUrl: string | null;
  clientCount: number;
  tierVIP: number;
  tier1: number;
  tier2: number;
  tier3plus: number;
  clients: AssignedClient[];
}

interface AssignedClient {
  id: string;
  companyName: string;
  tier: string | null;
}

interface UnassignedClient {
  id: string;
  companyName: string;
  tier: string | null;
  lifecycleStage: string | null;
}

interface UserOption {
  id: string;
  fullName: string;
  role: string;
  profilePhotoUrl: string | null;
}

const AM_ROLES = new Set([
  "sr_business_analyst",
  "jr_business_analyst",
  "supervisor",
  "manager",
  "ceo",
  "super_admin",
]);

function TierBadge({ tier }: { tier: string | null }) {
  const colors: Record<string, string> = {
    VIP: "bg-purple-100 text-purple-700 border-purple-200",
    "1": "bg-red-100 text-red-700 border-red-200",
    "2": "bg-orange-100 text-orange-700 border-orange-200",
    "3": "bg-amber-100 text-amber-700 border-amber-200",
    "4": "bg-blue-100 text-blue-700 border-blue-200",
    "5": "bg-gray-100 text-gray-600 border-gray-200",
  };
  if (!tier) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span className={cn("text-xs px-1.5 py-0.5 rounded border font-semibold", colors[tier] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
      {tier === "VIP" ? "VIP" : `Tier ${tier}`}
    </span>
  );
}

function AssignDropdown({
  clientId,
  users,
  token,
  onAssigned,
  label = "Assign AM",
}: {
  clientId: string;
  users: UserOption[];
  token: string;
  onAssigned: (clientId: string, userId: string, userName: string) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    function h(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  async function handleSelect(userId: string) {
    setOpen(false);
    setSaving(true);
    try {
      await api.patch(`/clients/${clientId}`, { assignedAccountManagerId: userId }, token);
      const user = users.find((u) => u.id === userId);
      onAssigned(clientId, userId, user?.fullName ?? "");
      toast("Assigned successfully", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to assign", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        disabled={saving}
        className={cn(
          "flex items-center gap-1 h-6 px-2 text-[11px] font-medium rounded border transition-colors",
          label === "Assign AM"
            ? "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100"
            : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100",
          saving && "animate-pulse opacity-50"
        )}
      >
        {saving ? <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2} /> : null}
        {label}
        <ChevronDown className="w-3 h-3" strokeWidth={2} />
      </button>
      {open && (
        <div className="absolute z-50 top-full right-0 mt-1 bg-white border border-border rounded-lg shadow-lg py-1 w-44 max-h-48 overflow-y-auto">
          {users.map((u) => (
            <button
              key={u.id}
              onClick={() => handleSelect(u.id)}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-gray-50 text-left"
            >
              <Avatar name={u.fullName} src={u.profilePhotoUrl} size="xs" />
              <span className="truncate">{u.fullName}</span>
            </button>
          ))}
          {users.length === 0 && (
            <p className="px-3 py-2 text-xs text-muted-foreground">No team members found</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function AccountAssignmentPage() {
  const { token } = useAuth();
  const [loads, setLoads] = useState<PMLoad[]>([]);
  const [unassigned, setUnassigned] = useState<UnassignedClient[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [usersRes, clientsRes] = await Promise.all([
        api.get<any>("/users?limit=100&status=active", token),
        api.get<any>("/clients?limit=200", token),
      ]);
      const allUsers: any[] = Array.isArray(usersRes) ? usersRes : (usersRes?.data ?? []);
      const clients: any[] = Array.isArray(clientsRes) ? clientsRes : (clientsRes?.data ?? []);

      // Filter to team members with relevant roles
      const pmUsers: UserOption[] = allUsers
        .filter((u) => AM_ROLES.has(u.role))
        .map((u) => ({
          id: u.id,
          fullName: u.fullName,
          role: u.role,
          profilePhotoUrl: u.profilePhotoUrl ?? null,
        }));

      const pmMap = new Map<string, PMLoad>();
      for (const u of pmUsers) {
        pmMap.set(u.id, {
          id: u.id, fullName: u.fullName, role: u.role,
          profilePhotoUrl: u.profilePhotoUrl,
          clientCount: 0, tierVIP: 0, tier1: 0, tier2: 0, tier3plus: 0,
          clients: [],
        });
      }

      const unassignedList: UnassignedClient[] = [];
      for (const c of clients) {
        if (!c.assignedAccountManagerId) {
          unassignedList.push({ id: c.id, companyName: c.companyName, tier: c.tier, lifecycleStage: c.lifecycleStage });
          continue;
        }
        const pm = pmMap.get(c.assignedAccountManagerId);
        if (!pm) continue;
        pm.clientCount++;
        pm.clients.push({ id: c.id, companyName: c.companyName, tier: c.tier });
        if (c.tier === "VIP") pm.tierVIP++;
        else if (c.tier === "1") pm.tier1++;
        else if (c.tier === "2") pm.tier2++;
        else pm.tier3plus++;
      }

      setUsers(pmUsers);
      setLoads(Array.from(pmMap.values()).sort((a, b) => b.clientCount - a.clientCount));
      setUnassigned(unassignedList);
    } catch {
      setLoads([]); setUnassigned([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchData(); }, [fetchData]);

  function handleAssigned(clientId: string, userId: string, userName: string) {
    // Move from unassigned to the PM's load
    const client = unassigned.find((c) => c.id === clientId);
    if (client) {
      setUnassigned((prev) => prev.filter((c) => c.id !== clientId));
      setLoads((prev) =>
        prev.map((pm) => {
          if (pm.id !== userId) return pm;
          const updated: PMLoad = {
            ...pm,
            clientCount: pm.clientCount + 1,
            clients: [...pm.clients, { id: client.id, companyName: client.companyName, tier: client.tier }],
            tierVIP: pm.tierVIP + (client.tier === "VIP" ? 1 : 0),
            tier1: pm.tier1 + (client.tier === "1" ? 1 : 0),
            tier2: pm.tier2 + (client.tier === "2" ? 1 : 0),
            tier3plus: pm.tier3plus + (!["VIP","1","2"].includes(client.tier ?? "") ? 1 : 0),
          };
          return updated;
        })
      );
    } else {
      // Reassignment: find the client among all PM clients, remove from old PM, add to new
      setLoads((prev) => {
        let movedClient: AssignedClient | undefined;
        let movedTier: string | null = null;
        const removed = prev.map((pm) => {
          const idx = pm.clients.findIndex((c) => c.id === clientId);
          if (idx === -1) return pm;
          movedClient = pm.clients[idx];
          movedTier = movedClient.tier;
          return {
            ...pm,
            clientCount: pm.clientCount - 1,
            clients: pm.clients.filter((c) => c.id !== clientId),
            tierVIP: pm.tierVIP - (movedTier === "VIP" ? 1 : 0),
            tier1: pm.tier1 - (movedTier === "1" ? 1 : 0),
            tier2: pm.tier2 - (movedTier === "2" ? 1 : 0),
            tier3plus: pm.tier3plus - (!["VIP","1","2"].includes(movedTier ?? "") ? 1 : 0),
          };
        });
        if (!movedClient) return prev;
        return removed.map((pm) => {
          if (pm.id !== userId) return pm;
          return {
            ...pm,
            clientCount: pm.clientCount + 1,
            clients: [...pm.clients, movedClient!],
            tierVIP: pm.tierVIP + (movedTier === "VIP" ? 1 : 0),
            tier1: pm.tier1 + (movedTier === "1" ? 1 : 0),
            tier2: pm.tier2 + (movedTier === "2" ? 1 : 0),
            tier3plus: pm.tier3plus + (!["VIP","1","2"].includes(movedTier ?? "") ? 1 : 0),
          };
        });
      });
    }
  }

  const totalAssigned = loads.reduce((s, p) => s + p.clientCount, 0);
  const avgLoad = loads.length ? (totalAssigned / loads.length).toFixed(1) : "0";

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <UserCheck className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Account Assignment</span>
        <div className="ml-auto">
          <Link href="/admin/ai-apps/assignment-advisor"
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors">
            <Bot className="w-3.5 h-3.5" strokeWidth={2} />
            AI Assignment Advisor
            <ArrowRight className="w-3 h-3" strokeWidth={2} />
          </Link>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Total AMs",          value: loads.length,       color: "text-foreground" },
            { label: "Assigned Accounts", value: totalAssigned,      color: "text-blue-600" },
            { label: "Avg per AM",        value: avgLoad,            color: "text-violet-600" },
            { label: "Unassigned",        value: unassigned.length,  color: unassigned.length > 0 ? "text-red-600" : "text-green-600" },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <span className={cn("text-2xl font-bold", s.color)}>{s.value}</span>
            </div>
          ))}
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6 flex items-start gap-3">
          <Bot className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
          <div className="flex-1">
            <p className="text-sm font-medium text-blue-900">AI Assignment Advisor</p>
            <p className="text-xs text-blue-700 mt-0.5">
              Get AI-ranked account assignments based on workload balance, tier distribution, industry experience, and capacity thresholds.
            </p>
          </div>
          <Link href="/admin/ai-apps/assignment-advisor"
            className="flex items-center gap-1 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors flex-shrink-0">
            Launch <ArrowRight className="w-3 h-3" strokeWidth={2} />
          </Link>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
            <span className="text-sm">Loading...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-lg border border-border shadow-card overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <h2 className="text-sm font-semibold">Account Manager Load</h2>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-gray-50/50">
                    {["Team Member", "Role", "Accounts", "VIP", "Tier 1", "Tier 2-5", ""].map((h) => (
                      <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loads.map((pm) => (
                    <tr key={pm.id} className="border-b border-border last:border-0 hover:bg-gray-50/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Avatar name={pm.fullName} src={pm.profilePhotoUrl} size="xs" />
                          <span className="text-sm font-medium">{pm.fullName}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground capitalize">{pm.role.replace(/_/g, " ")}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold">{pm.clientCount}</span>
                          <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-500 rounded-full" style={{ width: `${Math.min(100, (pm.clientCount / 20) * 100)}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-purple-600">{pm.tierVIP || "—"}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-red-600">{pm.tier1 || "—"}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{pm.tier2 + pm.tier3plus || "—"}</td>
                      <td className="px-4 py-3">
                        {pm.clients.length > 0 && (
                          <div className="flex flex-col gap-1">
                            {pm.clients.map((c) => (
                              <div key={c.id} className="flex items-center gap-2">
                                <Link href={`/clients/${c.id}`} className="text-[11px] text-muted-foreground hover:text-blue-600 truncate max-w-[120px]">
                                  {c.companyName}
                                </Link>
                                <AssignDropdown
                                  clientId={c.id}
                                  users={users}
                                  token={token!}
                                  onAssigned={handleAssigned}
                                  label="Reassign"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {loads.length === 0 && (
                    <tr><td colSpan={7} className="text-center py-8 text-sm text-muted-foreground">No team members found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-border flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" strokeWidth={2} />
                <h2 className="text-sm font-semibold">Unassigned Accounts</h2>
                {unassigned.length > 0 && (
                  <span className="text-xs bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded border border-amber-200 font-medium">{unassigned.length}</span>
                )}
              </div>
              <div className="flex-1 overflow-y-auto">
                {unassigned.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 gap-2 text-center">
                    <Users className="w-6 h-6 text-green-500" strokeWidth={1.5} />
                    <p className="text-sm text-muted-foreground">All accounts assigned.</p>
                  </div>
                ) : (
                  <div className="flex flex-col divide-y divide-border">
                    {unassigned.map((c) => (
                      <div key={c.id} className="flex items-center gap-3 px-4 py-2.5">
                        <Building2 className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" strokeWidth={2} />
                        <div className="flex-1 min-w-0">
                          <Link href={`/clients/${c.id}`} className="text-xs font-medium hover:text-blue-600 truncate block">{c.companyName}</Link>
                          <span className="text-[10px] text-muted-foreground capitalize">{c.lifecycleStage?.replace(/_/g, " ") ?? "—"}</span>
                        </div>
                        <TierBadge tier={c.tier} />
                        <AssignDropdown
                          clientId={c.id}
                          users={users}
                          token={token!}
                          onAssigned={handleAssigned}
                          label="Assign AM"
                        />
                      </div>
                    ))}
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
