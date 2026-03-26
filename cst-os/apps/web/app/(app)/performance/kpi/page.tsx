"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { cn } from "@/lib/utils";
import { BarChart3, ChevronDown, RefreshCw, Lock, Loader2, Trophy, User } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";

// ── Types ──────────────────────────────────────────────────────────────────────

interface KpiPeriod {
  id: string;
  year: number;
  month: number;
  label: string;
  status: "open" | "locked" | "finalized";
  _count: { scorecardInstances: number };
}

interface MetricScore {
  id: string;
  rawScore: number | null;
  weightedScore: number | null;
  metric: {
    id: string;
    name: string;
    weight: number;
    target: number | null;
    category: { id: string; name: string; weight: number };
  };
}

interface Scorecard {
  id: string;
  totalScore: number | null;
  status: string;
  lastCalcAt: string | null;
  user: { id: string; fullName: string; role: string; profilePhotoUrl: string | null };
  period: { id: string; label: string; year: number; month: number };
  template: { id: string; name: string; targetRole: string };
  metricScores: MetricScore[];
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function scoreBand(score: number | null): { label: string; color: string; bg: string } {
  if (score === null) return { label: "—", color: "text-muted-foreground", bg: "bg-gray-100" };
  if (score >= 90) return { label: "Excellent", color: "text-green-700", bg: "bg-green-100" };
  if (score >= 75) return { label: "Good", color: "text-blue-700", bg: "bg-blue-100" };
  if (score >= 60) return { label: "Fair", color: "text-amber-700", bg: "bg-amber-100" };
  return { label: "Needs Improvement", color: "text-red-700", bg: "bg-red-100" };
}

function ScoreBar({ value }: { value: number | null }) {
  const pct = value !== null ? Math.min(100, value) : 0;
  const band = scoreBand(value);
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div
          className={cn("h-full rounded-full transition-all", {
            "bg-green-500": pct >= 90,
            "bg-blue-500": pct >= 75 && pct < 90,
            "bg-amber-400": pct >= 60 && pct < 75,
            "bg-red-400": pct < 60 && value !== null,
          })}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={cn("text-xs font-semibold w-8 text-right", band.color)}>
        {value !== null ? Math.round(value) : "—"}
      </span>
    </div>
  );
}

// ── Scorecard detail drawer ────────────────────────────────────────────────────

function ScorecardDrawer({ scorecard, onClose }: { scorecard: Scorecard; onClose: () => void }) {
  const byCategory: Record<string, { catName: string; catWeight: number; scores: MetricScore[] }> = {};
  for (const ms of scorecard.metricScores) {
    const catId = ms.metric.category.id;
    if (!byCategory[catId]) {
      byCategory[catId] = { catName: ms.metric.category.name, catWeight: Number(ms.metric.category.weight), scores: [] };
    }
    byCategory[catId].scores.push(ms);
  }

  const band = scoreBand(scorecard.totalScore !== null ? Number(scorecard.totalScore) : null);

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex justify-end">
      <div className="bg-white w-full max-w-lg flex flex-col h-full shadow-modal">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <h2 className="text-sm font-semibold">{scorecard.user.fullName}</h2>
            <p className="text-xs text-muted-foreground">{scorecard.period.label} · {scorecard.template.name}</p>
          </div>
          <button onClick={onClose} className="text-xs text-blue-600 hover:underline">Close</button>
        </div>

        <div className="px-5 py-4 border-b border-border bg-gray-50 flex items-center gap-4">
          <div className="text-center">
            <div className={cn("text-3xl font-bold", band.color)}>
              {scorecard.totalScore !== null ? Math.round(Number(scorecard.totalScore)) : "—"}
            </div>
            <div className="text-xs text-muted-foreground">Total Score</div>
          </div>
          <span className={cn("px-3 py-1 rounded-full text-sm font-medium", band.bg, band.color)}>
            {band.label}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-4">
          {Object.entries(byCategory).length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No metric scores recorded yet for this period.</p>
          ) : (
            Object.entries(byCategory).map(([catId, cat]) => (
              <div key={catId} className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{cat.catName}</h3>
                  <span className="text-xs text-muted-foreground">Weight: {Math.round(cat.catWeight * 100)}%</span>
                </div>
                {cat.scores.map((ms) => (
                  <div key={ms.id} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-foreground">{ms.metric.name}</span>
                      {ms.metric.target !== null && (
                        <span className="text-muted-foreground">Target: {ms.metric.target}</span>
                      )}
                    </div>
                    <ScoreBar value={ms.rawScore !== null ? Number(ms.rawScore) : null} />
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function KpiScorecardsPage() {
  const { token } = useAuth();
  const [periods, setPeriods] = useState<KpiPeriod[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<KpiPeriod | null>(null);
  const [scorecards, setScorecards] = useState<Scorecard[]>([]);
  const [loadingPeriods, setLoadingPeriods] = useState(true);
  const [loadingScores, setLoadingScores] = useState(false);
  const [selected, setSelected] = useState<Scorecard | null>(null);

  const fetchPeriods = useCallback(async () => {
    if (!token) return;
    setLoadingPeriods(true);
    try {
      const res = await api.get<KpiPeriod[]>("/kpi/periods", token);
      const list = Array.isArray(res) ? res : [];
      setPeriods(list);
      if (list.length > 0 && !selectedPeriod) setSelectedPeriod(list[0]);
    } catch {
      setPeriods([]);
    } finally {
      setLoadingPeriods(false);
    }
  }, [token]);

  useEffect(() => { fetchPeriods(); }, [fetchPeriods]);

  useEffect(() => {
    if (!token || !selectedPeriod) return;
    setLoadingScores(true);
    api.get<Scorecard[]>(`/kpi/scorecards?periodId=${selectedPeriod.id}`, token)
      .then((res) => setScorecards(Array.isArray(res) ? res : []))
      .catch(() => setScorecards([]))
      .finally(() => setLoadingScores(false));
  }, [token, selectedPeriod]);

  async function createCurrentPeriod() {
    if (!token) return;
    const now = new Date();
    try {
      const p = await api.post<KpiPeriod>("/kpi/periods", { year: now.getFullYear(), month: now.getMonth() + 1 }, token);
      setPeriods((prev) => [p, ...prev.filter((x) => x.id !== p.id)]);
      setSelectedPeriod(p);
    } catch { /* ignore */ }
  }

  const avgScore = scorecards.length
    ? scorecards.reduce((s, c) => s + (c.totalScore !== null ? Number(c.totalScore) : 0), 0) / scorecards.length
    : null;

  const topScore = scorecards.length > 0 && scorecards[0].totalScore !== null
    ? Math.round(Number(scorecards[0].totalScore))
    : null;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <BarChart3 className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">KPI Scorecards</span>

        <div className="relative ml-2">
          <select
            value={selectedPeriod?.id ?? ""}
            onChange={(e) => setSelectedPeriod(periods.find((p) => p.id === e.target.value) ?? null)}
            className="h-7 pl-2 pr-7 text-xs border border-input rounded bg-white focus:outline-none appearance-none cursor-pointer"
          >
            {periods.length === 0 && <option value="">No periods</option>}
            {periods.map((p) => (
              <option key={p.id} value={p.id}>{p.label}{p.status !== "open" ? ` (${p.status})` : ""}</option>
            ))}
          </select>
          <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground pointer-events-none" strokeWidth={2} />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <button onClick={createCurrentPeriod} className="h-7 px-3 text-xs border border-input rounded hover:bg-gray-50 transition-colors">
            Open Current Month
          </button>
          <button onClick={fetchPeriods} className="h-7 w-7 flex items-center justify-center rounded border border-input hover:bg-gray-50 transition-colors">
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {loadingPeriods ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
            <span className="text-sm">Loading...</span>
          </div>
        ) : periods.length === 0 ? (
          <div className="bg-white rounded-lg border border-border p-8 shadow-card flex flex-col items-center gap-3 text-center">
            <BarChart3 className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
            <h2 className="text-sm font-semibold">No KPI Periods Yet</h2>
            <p className="text-sm text-muted-foreground max-w-sm">
              Open a period to start tracking KPI scores for the team.
            </p>
            <button onClick={createCurrentPeriod} className="mt-2 h-8 px-4 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
              Open Current Month
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {[
                { label: "Team Members", value: scorecards.length.toString(), icon: User, color: "text-blue-600" },
                { label: "Team Avg Score", value: avgScore !== null ? Math.round(avgScore).toString() : "—", icon: BarChart3, color: scoreBand(avgScore).color },
                { label: "Period Status", value: selectedPeriod?.status ?? "—", icon: Lock, color: "text-muted-foreground" },
                { label: "Top Score", value: topScore !== null ? topScore.toString() : "—", icon: Trophy, color: "text-amber-500" },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <div key={m.label} className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">{m.label}</span>
                      <Icon className={cn("w-4 h-4", m.color)} strokeWidth={2} />
                    </div>
                    <span className={cn("text-2xl font-bold capitalize", m.color)}>{m.value}</span>
                  </div>
                );
              })}
            </div>

            <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <h2 className="text-sm font-semibold">
                  {selectedPeriod?.label} Scorecards
                  {selectedPeriod?.status === "locked" && (
                    <span className="ml-2 text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded font-medium">Locked</span>
                  )}
                </h2>
                <span className="text-xs text-muted-foreground">{scorecards.length} member{scorecards.length !== 1 ? "s" : ""}</span>
              </div>

              {loadingScores ? (
                <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
                  <span className="text-sm">Loading scorecards...</span>
                </div>
              ) : scorecards.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 gap-2 text-muted-foreground">
                  <BarChart3 className="w-6 h-6" strokeWidth={1.5} />
                  <p className="text-sm">No scorecards for this period yet.</p>
                  <p className="text-xs">Scorecards are created when team members are assigned a KPI template.</p>
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-gray-50/50">
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Rank</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Team Member</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Role</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground w-44">Score</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Band</th>
                      <th className="px-4 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {scorecards.map((sc, i) => {
                      const band = scoreBand(sc.totalScore !== null ? Number(sc.totalScore) : null);
                      return (
                        <tr key={sc.id} className={cn("border-b border-border last:border-0 hover:bg-gray-50/40 transition-colors", i === 0 && "bg-amber-50/20")}>
                          <td className="px-4 py-3">
                            {i === 0 ? <Trophy className="w-4 h-4 text-amber-500" strokeWidth={2} /> : <span className="text-xs text-muted-foreground">#{i + 1}</span>}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <Avatar name={sc.user.fullName} src={sc.user.profilePhotoUrl} size="xs" />
                              <span className="font-medium text-foreground">{sc.user.fullName}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground capitalize">
                            {sc.user.role.replace(/_/g, " ")}
                          </td>
                          <td className="px-4 py-3 w-44">
                            <ScoreBar value={sc.totalScore !== null ? Number(sc.totalScore) : null} />
                          </td>
                          <td className="px-4 py-3">
                            <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium", band.bg, band.color)}>
                              {band.label}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <button onClick={() => setSelected(sc)} className="text-xs text-blue-600 hover:underline">
                              View
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>

      {selected && <ScorecardDrawer scorecard={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
