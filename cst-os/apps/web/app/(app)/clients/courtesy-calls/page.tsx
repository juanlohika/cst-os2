"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { cn } from "@/lib/utils";
import { PhoneCall, CheckCircle2, Clock, AlertTriangle, Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";

const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];

// Tier-driven call frequency (calls per month)
// VIP: 4×/month, Tier 1: 2×/month, Tier 2: 1×/month, Tier 3–5: 1×/month
const TIER_FREQUENCY: Record<string, number> = { VIP: 4, "1": 2, "2": 1, "3": 1, "4": 1, "5": 0 };
const TIER_LABEL: Record<string, string> = { VIP: "VIP", "1": "Tier 1", "2": "Tier 2", "3": "Tier 3", "4": "Tier 4", "5": "Tier 5" };
const TIER_COLORS: Record<string, string> = {
  VIP: "bg-purple-100 text-purple-700 border-purple-200",
  "1": "bg-red-100 text-red-700 border-red-200",
  "2": "bg-orange-100 text-orange-700 border-orange-200",
  "3": "bg-amber-100 text-amber-700 border-amber-200",
  "4": "bg-blue-100 text-blue-700 border-blue-200",
  "5": "bg-gray-100 text-gray-600 border-gray-200",
};

interface ClientRow {
  id: string;
  companyName: string;
  tier: string | null;
  assignedAccountManagerId: string | null;
  accountMgr: { id: string; fullName: string; profilePhotoUrl: string | null } | null;
  courtesyCalls?: any[];
}

export default function CourtesyCallsPage() {
  const { token } = useAuth();
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [current, setCurrent] = useState(new Date());

  const year = current.getFullYear();
  const month = current.getMonth(); // 0-indexed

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

  function navigate(dir: -1 | 1) {
    setCurrent((c) => { const d = new Date(c); d.setMonth(d.getMonth() + dir); return d; });
  }

  const periodStart = new Date(year, month, 1);
  const periodEnd   = new Date(year, month + 1, 0, 23, 59, 59);

  const rows = clients
    .filter((c) => c.tier && TIER_FREQUENCY[c.tier] !== undefined)
    .map((c) => {
      const required = TIER_FREQUENCY[c.tier!] ?? 0;
      const done = (c.courtesyCalls ?? []).filter((cc: any) => {
        const d = new Date(cc.completedAt ?? cc.callDate ?? cc.createdAt);
        return d >= periodStart && d <= periodEnd;
      }).length;
      const status = done >= required ? "done" : done > 0 ? "partial" : "pending";
      return { ...c, required, done, status };
    })
    .filter((r) => r.required > 0); // Tier 5 (not required) excluded

  const done    = rows.filter((r) => r.status === "done").length;
  const partial = rows.filter((r) => r.status === "partial").length;
  const pending = rows.filter((r) => r.status === "pending").length;
  const compliance = rows.length ? Math.round((done / rows.length) * 100) : 0;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <PhoneCall className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Courtesy Calls</span>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={() => navigate(-1)} className="h-7 w-7 rounded border border-input flex items-center justify-center hover:bg-gray-50 transition-colors">
            <ChevronLeft className="w-4 h-4" strokeWidth={2} />
          </button>
          <span className="text-sm font-medium w-32 text-center">{MONTH_NAMES[month]} {year}</span>
          <button onClick={() => navigate(1)} className="h-7 w-7 rounded border border-input flex items-center justify-center hover:bg-gray-50 transition-colors">
            <ChevronRight className="w-4 h-4" strokeWidth={2} />
          </button>
          <button onClick={() => setCurrent(new Date())} className="h-7 px-3 text-xs border border-input rounded hover:bg-gray-50 transition-colors">
            This Month
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Compliance Rate",  value: `${compliance}%`, color: compliance >= 80 ? "text-green-600" : compliance >= 60 ? "text-amber-600" : "text-red-600" },
            { label: "Completed",        value: done,             color: "text-green-600" },
            { label: "Partial",          value: partial,          color: "text-amber-600" },
            { label: "Not Started",      value: pending,          color: "text-red-600" },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <span className={cn("text-2xl font-bold", s.color)}>{s.value}</span>
            </div>
          ))}
        </div>

        {/* Tier frequency legend */}
        <div className="bg-gray-50 border border-border rounded-lg px-4 py-2.5 mb-4 flex items-center gap-6 text-xs text-muted-foreground flex-wrap">
          <span className="font-medium text-foreground">Call frequency by tier:</span>
          <span><span className="font-semibold text-purple-700">VIP</span> — 4× / month</span>
          <span><span className="font-semibold text-red-700">Tier 1</span> — 2× / month</span>
          <span><span className="font-semibold text-orange-700">Tier 2</span> — 1× / month</span>
          <span><span className="font-semibold text-amber-700">Tier 3</span> — 1× / month</span>
          <span><span className="font-semibold text-blue-700">Tier 4</span> — 1× / month</span>
          <span><span className="font-semibold text-gray-600">Tier 5</span> — not required</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
            <span className="text-sm">Loading...</span>
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-gray-50/50">
                  {["Account", "Tier", "Account Manager", "Required", "Done", "Status"].map((h) => (
                    <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0 hover:bg-gray-50/40">
                    <td className="px-4 py-2.5">
                      <Link href={`/clients/${r.id}`} className="text-sm font-medium hover:text-blue-600">{r.companyName}</Link>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={cn("text-xs px-1.5 py-0.5 rounded border font-semibold",
                        TIER_COLORS[r.tier!] ?? "bg-gray-100 text-gray-600 border-gray-200"
                      )}>
                        {TIER_LABEL[r.tier!] ?? r.tier}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      {r.accountMgr ? (
                        <div className="flex items-center gap-1.5">
                          <Avatar name={r.accountMgr.fullName} src={r.accountMgr.profilePhotoUrl} size="xs" />
                          <span className="text-xs">{r.accountMgr.fullName}</span>
                        </div>
                      ) : <span className="text-xs text-muted-foreground">Unassigned</span>}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{r.required}×</td>
                    <td className="px-4 py-2.5 text-xs font-semibold">{r.done}</td>
                    <td className="px-4 py-2.5">
                      {r.status === "done" ? (
                        <span className="flex items-center gap-1 text-xs text-green-700">
                          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} /> Completed
                        </span>
                      ) : r.status === "partial" ? (
                        <span className="flex items-center gap-1 text-xs text-amber-700">
                          <Clock className="w-3.5 h-3.5" strokeWidth={2} /> Partial
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-xs text-red-600">
                          <AlertTriangle className="w-3.5 h-3.5" strokeWidth={2} /> Pending
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-sm text-muted-foreground">
                      No accounts with required courtesy calls this period.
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
