"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  TrendingUp, Plus, Search, Loader2, X, Check,
  ChevronRight, Calendar, User,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";

// ── Types ──────────────────────────────────────────────────────────────────────

type DealStage =
  | "initial_contact" | "demo_scheduled" | "demo_done"
  | "proposal_sent" | "negotiation" | "verbal_agreement"
  | "contract_pending" | "won" | "lost";

interface Deal {
  id: string;
  pipelineRef: string;
  companyName: string;
  dealStage: DealStage;
  probability: number;
  estimatedGoLiveDate: string | null;
  contactName: string | null;
  contactEmail: string | null;
  industry: string | null;
  notes: string | null;
  requiresPoc: boolean;
  createdAt: string;
  projectedAssignedTo: { id: string; fullName: string; profilePhotoUrl: string | null } | null;
}

const STAGE_ORDER: DealStage[] = [
  "initial_contact", "demo_scheduled", "demo_done",
  "proposal_sent", "negotiation", "verbal_agreement",
  "contract_pending", "won", "lost",
];

const STAGE_LABELS: Record<DealStage, string> = {
  initial_contact:  "Initial Contact",
  demo_scheduled:   "Demo Scheduled",
  demo_done:        "Demo Done",
  proposal_sent:    "Proposal Sent",
  negotiation:      "Negotiation",
  verbal_agreement: "Verbal Agreement",
  contract_pending: "Contract Pending",
  won:              "Won",
  lost:             "Lost",
};

const STAGE_COLORS: Record<DealStage, string> = {
  initial_contact:  "bg-gray-100 text-gray-700 border-gray-200",
  demo_scheduled:   "bg-blue-100 text-blue-700 border-blue-200",
  demo_done:        "bg-sky-100 text-sky-700 border-sky-200",
  proposal_sent:    "bg-violet-100 text-violet-700 border-violet-200",
  negotiation:      "bg-amber-100 text-amber-700 border-amber-200",
  verbal_agreement: "bg-orange-100 text-orange-700 border-orange-200",
  contract_pending: "bg-yellow-100 text-yellow-700 border-yellow-200",
  won:              "bg-green-100 text-green-700 border-green-200",
  lost:             "bg-red-100 text-red-700 border-red-200",
};

const STAGE_BAR_WIDTHS: Record<DealStage, string> = {
  initial_contact:  "w-[11%]",
  demo_scheduled:   "w-[22%]",
  demo_done:        "w-[33%]",
  proposal_sent:    "w-[44%]",
  negotiation:      "w-[55%]",
  verbal_agreement: "w-[66%]",
  contract_pending: "w-[77%]",
  won:              "w-full",
  lost:             "w-0",
};

type ViewMode = "list" | "kanban";

// ── New deal modal ─────────────────────────────────────────────────────────────

function NewDealModal({ onClose, onCreate }: { onClose: () => void; onCreate: (d: Deal) => void }) {
  const { token } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({ companyName: "", contactName: "", contactEmail: "", industry: "", notes: "" });
  const [saving, setSaving] = useState(false);

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((p) => ({ ...p, [k]: e.target.value }));

  async function handleSubmit() {
    if (!form.companyName.trim() || !token) return;
    setSaving(true);
    try {
      const deal = await api.post<Deal>("/pipeline", form, token);
      onCreate(deal);
      onClose();
      toast("Deal created", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to create deal", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-border shadow-modal w-full max-w-md flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="text-sm font-semibold">New Pipeline Deal</h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100"><X className="w-4 h-4" strokeWidth={2} /></button>
        </div>
        <div className="p-5 flex flex-col gap-3">
          {[
            { label: "Company Name *", key: "companyName", placeholder: "Acme Corp" },
            { label: "Contact Name", key: "contactName", placeholder: "Juan dela Cruz" },
            { label: "Contact Email", key: "contactEmail", placeholder: "juan@acme.com" },
            { label: "Industry", key: "industry", placeholder: "Retail, FMCG, Logistics…" },
          ].map(({ label, key, placeholder }) => (
            <div key={key} className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">{label}</label>
              <input
                value={(form as any)[key]}
                onChange={set(key)}
                placeholder={placeholder}
                className="h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
          ))}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Notes</label>
            <textarea
              value={form.notes}
              onChange={set("notes")}
              rows={2}
              className="px-3 py-2 text-sm border border-input rounded resize-none focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-border">
          <button onClick={onClose} className="h-8 px-4 text-sm rounded border border-input hover:bg-gray-50 transition-colors">Cancel</button>
          <button
            onClick={handleSubmit}
            disabled={!form.companyName.trim() || saving}
            className="h-8 px-4 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 transition-colors flex items-center gap-1.5"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} /> : <Check className="w-3.5 h-3.5" strokeWidth={2} />}
            Create Deal
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Deal row (list view) ───────────────────────────────────────────────────────

function DealRow({ deal, onStageChange }: { deal: Deal; onStageChange: (id: string, stage: DealStage) => void }) {
  return (
    <tr className="border-b border-border last:border-0 hover:bg-gray-50/40 transition-colors">
      <td className="px-4 py-3">
        <div className="font-medium text-sm text-foreground">{deal.companyName}</div>
        <div className="text-xs text-muted-foreground">{deal.pipelineRef}</div>
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5 mb-1">
          <select
            value={deal.dealStage}
            onChange={(e) => onStageChange(deal.id, e.target.value as DealStage)}
            className={cn("text-xs px-1.5 py-0.5 rounded border font-medium appearance-none cursor-pointer focus:outline-none", STAGE_COLORS[deal.dealStage])}
          >
            {STAGE_ORDER.map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
          </select>
        </div>
        <div className={cn("h-1 rounded-full bg-gray-100 overflow-hidden w-32")}>
          <div className={cn("h-full bg-blue-500 rounded-full", deal.dealStage === "won" && "bg-green-500", deal.dealStage === "lost" && "bg-red-300", STAGE_BAR_WIDTHS[deal.dealStage])} />
        </div>
      </td>
      <td className="px-4 py-3 text-xs text-muted-foreground">
        {deal.contactName ?? "—"}
      </td>
      <td className="px-4 py-3 text-xs text-muted-foreground">
        {deal.industry ?? "—"}
      </td>
      <td className="px-4 py-3">
        {deal.projectedAssignedTo ? (
          <div className="flex items-center gap-1.5">
            <Avatar name={deal.projectedAssignedTo.fullName} src={deal.projectedAssignedTo.profilePhotoUrl} size="xs" />
            <span className="text-xs text-foreground">{deal.projectedAssignedTo.fullName}</span>
          </div>
        ) : <span className="text-xs text-muted-foreground">Unassigned</span>}
      </td>
      <td className="px-4 py-3 text-xs text-muted-foreground">
        {deal.estimatedGoLiveDate ? new Date(deal.estimatedGoLiveDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"}
      </td>
      <td className="px-4 py-3">
        <span className="text-xs font-medium text-blue-600">{deal.probability}%</span>
      </td>
    </tr>
  );
}

// ── Kanban card ────────────────────────────────────────────────────────────────

function KanbanCard({ deal }: { deal: Deal }) {
  return (
    <div className="bg-white rounded-lg border border-border p-3 flex flex-col gap-2 shadow-sm hover:shadow transition-shadow">
      <div className="text-sm font-medium text-foreground leading-snug">{deal.companyName}</div>
      {deal.contactName && (
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <User className="w-3 h-3" strokeWidth={2} />
          <span>{deal.contactName}</span>
        </div>
      )}
      {deal.estimatedGoLiveDate && (
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <Calendar className="w-3 h-3" strokeWidth={2} />
          <span>{new Date(deal.estimatedGoLiveDate).toLocaleDateString("en-US", { month: "short", year: "numeric" })}</span>
        </div>
      )}
      <div className="flex items-center justify-between pt-1 border-t border-border">
        <span className="text-xs text-muted-foreground">{deal.pipelineRef}</span>
        <span className="text-xs font-medium text-blue-600">{deal.probability}%</span>
      </div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function PipelinePage() {
  const { token } = useAuth();
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<DealStage | "">("");
  const [view, setView] = useState<ViewMode>("list");
  const [newModal, setNewModal] = useState(false);
  const [stats, setStats] = useState<{ stage: DealStage; count: number }[]>([]);

  const fetchDeals = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (stageFilter) params.set("stage", stageFilter);
      const res = await api.get<{ data: Deal[]; total: number }>(`/pipeline?${params}`, token);
      setDeals(res?.data ?? []);
    } catch {
      setDeals([]);
    } finally {
      setLoading(false);
    }
  }, [token, search, stageFilter]);

  useEffect(() => { fetchDeals(); }, [fetchDeals]);

  useEffect(() => {
    if (!token) return;
    api.get<{ stage: DealStage; count: number }[]>("/pipeline/stats", token)
      .then(setStats)
      .catch(() => {});
  }, [token]);

  async function handleStageChange(id: string, stage: DealStage) {
    if (!token) return;
    setDeals((prev) => prev.map((d) => d.id === id ? { ...d, dealStage: stage } : d));
    await api.patch(`/pipeline/${id}`, { dealStage: stage }, token).catch(() => fetchDeals());
  }

  const totalDeals = stats.reduce((s, x) => s + x.count, 0);
  const wonDeals = stats.find((s) => s.stage === "won")?.count ?? 0;
  const activeDeals = stats.filter((s) => s.stage !== "won" && s.stage !== "lost").reduce((s, x) => s + x.count, 0);

  // Kanban columns — active stages only (no won/lost in kanban)
  const kanbanStages = STAGE_ORDER.filter((s) => s !== "won" && s !== "lost");
  const dealsByStage = (stage: DealStage) => deals.filter((d) => d.dealStage === stage);

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <TrendingUp className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Acquisition Pipeline</span>

        {(["list", "kanban"] as ViewMode[]).map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={cn(
              "h-full px-4 text-sm font-medium border-b-2 transition-colors capitalize",
              view === v ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {v}
          </button>
        ))}

        <div className="ml-auto flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search deals..."
              className="pl-7 pr-3 h-7 text-xs border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-40"
            />
          </div>
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as DealStage | "")}
            className="h-7 px-2 text-xs border border-input rounded bg-white focus:outline-none"
          >
            <option value="">All Stages</option>
            {STAGE_ORDER.map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
          </select>
          <button
            onClick={() => setNewModal(true)}
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
            New Deal
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col">
        {/* Summary bar */}
        <div className="px-6 py-3 border-b border-border bg-gray-50/50 flex items-center gap-6 text-sm flex-shrink-0">
          {[
            { label: "Total Deals", value: totalDeals, color: "text-foreground" },
            { label: "Active", value: activeDeals, color: "text-blue-600" },
            { label: "Won", value: wonDeals, color: "text-green-600" },
            { label: "Lost", value: stats.find((s) => s.stage === "lost")?.count ?? 0, color: "text-red-500" },
          ].map((m) => (
            <div key={m.label} className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">{m.label}</span>
              <span className={cn("text-sm font-bold", m.color)}>{m.value}</span>
            </div>
          ))}

          {/* Stage pipeline mini bar */}
          <div className="ml-auto hidden lg:flex items-center gap-0.5">
            {STAGE_ORDER.filter((s) => s !== "lost").map((s, i) => {
              const count = stats.find((x) => x.stage === s)?.count ?? 0;
              return (
                <div key={s} className="flex items-center gap-0.5">
                  {i > 0 && <ChevronRight className="w-2.5 h-2.5 text-gray-300" strokeWidth={2} />}
                  <span className={cn(
                    "text-[10px] px-1.5 py-0.5 rounded font-medium",
                    count > 0 ? STAGE_COLORS[s] : "bg-gray-50 text-gray-300 border border-gray-100",
                  )}>
                    {STAGE_LABELS[s].split(" ")[0]} {count > 0 && `(${count})`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
              <span className="text-sm">Loading pipeline...</span>
            </div>
          ) : view === "list" ? (
            <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
              {deals.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
                  <TrendingUp className="w-8 h-8" strokeWidth={1.5} />
                  <p className="text-sm">No deals yet. Add your first prospect.</p>
                  <button onClick={() => setNewModal(true)} className="flex items-center gap-1.5 h-8 px-4 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors">
                    <Plus className="w-3.5 h-3.5" strokeWidth={2} /> New Deal
                  </button>
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-gray-50/50">
                      {["Company", "Stage", "Contact", "Industry", "Assigned BA", "Est. Go-Live", "Prob."].map((h) => (
                        <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {deals.map((d) => (
                      <DealRow key={d.id} deal={d} onStageChange={handleStageChange} />
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ) : (
            // Kanban view
            <div className="flex gap-4 h-full overflow-x-auto pb-2">
              {kanbanStages.map((stage) => {
                const stageDeals = dealsByStage(stage);
                return (
                  <div key={stage} className="flex-shrink-0 w-60 flex flex-col gap-2">
                    <div className="flex items-center justify-between px-1">
                      <span className={cn("text-xs font-semibold px-2 py-0.5 rounded border", STAGE_COLORS[stage])}>
                        {STAGE_LABELS[stage]}
                      </span>
                      <span className="text-xs text-muted-foreground">{stageDeals.length}</span>
                    </div>
                    <div className="flex flex-col gap-2 min-h-[120px]">
                      {stageDeals.map((d) => <KanbanCard key={d.id} deal={d} />)}
                      {stageDeals.length === 0 && (
                        <div className="border-2 border-dashed border-gray-200 rounded-lg h-20 flex items-center justify-center">
                          <span className="text-xs text-gray-300">Empty</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {newModal && (
        <NewDealModal
          onClose={() => setNewModal(false)}
          onCreate={(d) => setDeals((prev) => [d, ...prev])}
        />
      )}
    </div>
  );
}
