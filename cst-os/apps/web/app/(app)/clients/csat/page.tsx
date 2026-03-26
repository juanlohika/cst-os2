"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { Star, Loader2, Plus, X } from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────────

interface CsatSurvey {
  id: string;
  surveyType: string;
  scoreOverallRecommendation: number | null;
  scoreImplementationManager: number | null;
  scoreAppAndDashboard: number | null;
  respondentName: string | null;
  respondentEmail: string | null;
  comments: string | null;
  createdAt: string;
  client: { id: string; companyName: string } | null;
  project: { id: string; projectName: string } | null;
  createdBy: { id: string; fullName: string } | null;
}

interface ClientOption  { id: string; companyName: string }
interface ProjectOption { id: string; projectName: string }

const SURVEY_TYPE_LABELS: Record<string, string> = {
  post_go_live:     "Post Go-Live",
  post_hypercare:   "Post Hypercare",
  periodic_check:   "Periodic Check",
  post_training:    "Post Training",
  ad_hoc:           "Ad Hoc",
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function ScoreBadge({ score, max = 10 }: { score: number | null; max?: number }) {
  if (score === null) return <span className="text-muted-foreground text-xs">—</span>;
  const pct = score / max;
  const color = pct >= 0.8 ? "text-green-700 bg-green-50 border-green-200"
    : pct >= 0.6 ? "text-amber-700 bg-amber-50 border-amber-200"
    : "text-red-700 bg-red-50 border-red-200";
  return <span className={cn("text-xs px-2 py-0.5 rounded-full border font-bold", color)}>{score}/{max}</span>;
}

// ── Log Survey Modal ───────────────────────────────────────────────────────────

interface LogModalProps {
  clients: ClientOption[];
  token: string;
  onClose: () => void;
  onCreated: (s: CsatSurvey) => void;
}

function LogSurveyModal({ clients, token, onClose, onCreated }: LogModalProps) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [form, setForm] = useState({
    clientId: "", projectId: "", surveyType: "post_go_live",
    respondentName: "", respondentEmail: "",
    scoreOverallRecommendation: "", scoreImplementationManager: "", scoreAppAndDashboard: "",
    comments: "",
  });

  useEffect(() => {
    if (!form.clientId) { setProjects([]); return; }
    api.get<{ data: ProjectOption[] }>(`/projects?clientId=${form.clientId}&limit=100`, token)
      .then((r) => setProjects(r?.data ?? []))
      .catch(() => {});
  }, [form.clientId, token]);

  function setF(key: string, val: string) {
    setForm((p) => ({ ...p, [key]: val }));
  }

  async function handleSave() {
    if (!form.clientId) {
      toast("Client is required", "error");
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        surveyType: form.surveyType,
        respondentName: form.respondentName || undefined,
        respondentEmail: form.respondentEmail || undefined,
        comments: form.comments || undefined,
        projectId: form.projectId || undefined,
      };
      if (form.scoreOverallRecommendation) payload.scoreOverallRecommendation = parseInt(form.scoreOverallRecommendation);
      if (form.scoreImplementationManager) payload.scoreImplementationManager = parseInt(form.scoreImplementationManager);
      if (form.scoreAppAndDashboard)       payload.scoreAppAndDashboard       = parseInt(form.scoreAppAndDashboard);

      const created = await api.post<CsatSurvey>(`/clients/${form.clientId}/csat`, payload, token);
      toast("CSAT survey logged", "success");
      onCreated(created);
    } catch (err: any) {
      toast(err?.message ?? "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-modal w-full max-w-lg flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0">
          <h2 className="text-sm font-semibold">Log CSAT Survey</h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100"><X className="w-4 h-4" /></button>
        </div>
        <div className="overflow-y-auto flex-1 px-5 py-4 flex flex-col gap-4">
          {/* Client + Project */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Client *</label>
              <select value={form.clientId} onChange={(e) => setF("clientId", e.target.value)}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
                <option value="">Select client...</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Project</label>
              <select value={form.projectId} onChange={(e) => setF("projectId", e.target.value)}
                disabled={!form.clientId}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50">
                <option value="">None</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.projectName}</option>)}
              </select>
            </div>
          </div>
          {/* Type */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Survey Type</label>
            <select value={form.surveyType} onChange={(e) => setF("surveyType", e.target.value)}
              className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
              {Object.entries(SURVEY_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          {/* Respondent */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Respondent Name</label>
              <input value={form.respondentName} onChange={(e) => setF("respondentName", e.target.value)}
                placeholder="e.g. Juan dela Cruz"
                className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Respondent Email</label>
              <input type="email" value={form.respondentEmail} onChange={(e) => setF("respondentEmail", e.target.value)}
                placeholder="juan@company.com"
                className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
            </div>
          </div>
          {/* Scores */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-2">Scores (1–10)</label>
            <div className="grid grid-cols-3 gap-3">
              {[
                { key: "scoreOverallRecommendation", label: "Overall / NPS" },
                { key: "scoreImplementationManager", label: "Implementation Manager" },
                { key: "scoreAppAndDashboard",       label: "App & Dashboard" },
              ].map(({ key, label }) => (
                <div key={key}>
                  <label className="block text-[10px] text-muted-foreground mb-1">{label}</label>
                  <input
                    type="number" min={1} max={10}
                    value={(form as any)[key]}
                    onChange={(e) => setF(key, e.target.value)}
                    placeholder="—"
                    className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
              ))}
            </div>
          </div>
          {/* Comments */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Comments / Feedback</label>
            <textarea rows={3} value={form.comments} onChange={(e) => setF("comments", e.target.value)}
              placeholder="Any additional feedback from the client..."
              className="w-full px-3 py-2 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring resize-none" />
          </div>
        </div>
        <div className="px-5 py-4 border-t border-border flex items-center justify-end gap-2 flex-shrink-0">
          <button onClick={onClose} className="h-8 px-4 text-sm border border-input rounded hover:bg-gray-50">Cancel</button>
          <button onClick={handleSave} disabled={saving}
            className="h-8 px-4 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5">
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Log Survey
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function CsatSurveysPage() {
  const { token } = useAuth();
  const { toast } = useToast();
  const [surveys, setSurveys] = useState<CsatSurvey[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState("");
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [showLog, setShowLog] = useState(false);

  useEffect(() => {
    if (!token) return;
    api.get<{ data: ClientOption[] }>("/clients?limit=200", token)
      .then((r) => setClients(r?.data ?? []))
      .catch(() => {});
  }, [token]);

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.get<CsatSurvey[]>("/clients/csat", token);
      setSurveys(Array.isArray(res) ? res : []);
    } catch {
      setSurveys([]);
      toast("Failed to load CSAT surveys", "error");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = typeFilter ? surveys.filter((s) => s.surveyType === typeFilter) : surveys;

  const withScore = surveys.filter((s) => s.scoreOverallRecommendation !== null);
  const avgScore = withScore.length
    ? (withScore.reduce((sum, s) => sum + (s.scoreOverallRecommendation ?? 0), 0) / withScore.length).toFixed(1)
    : "—";
  const promoters  = surveys.filter((s) => (s.scoreOverallRecommendation ?? 0) >= 9).length;
  const detractors = surveys.filter((s) => s.scoreOverallRecommendation !== null && (s.scoreOverallRecommendation ?? 0) <= 6).length;

  const types = Array.from(new Set(surveys.map((s) => s.surveyType))).sort();

  function handleCreated(s: CsatSurvey) {
    setSurveys((prev) => [s, ...prev]);
    setShowLog(false);
  }

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <Star className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">CSAT Surveys</span>

        <button onClick={() => setTypeFilter("")}
          className={cn("h-full px-4 text-sm font-medium border-b-2 transition-colors",
            !typeFilter ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
          All
        </button>
        {types.map((t) => (
          <button key={t} onClick={() => setTypeFilter(t)}
            className={cn("h-full px-4 text-sm font-medium border-b-2 transition-colors",
              typeFilter === t ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {SURVEY_TYPE_LABELS[t] ?? t.replace(/_/g, " ")}
          </button>
        ))}

        <button
          onClick={() => setShowLog(true)}
          className="ml-auto flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Log Survey
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Total Surveys",   value: surveys.length, color: "text-foreground" },
            { label: "Avg NPS",         value: avgScore,       color: "text-blue-600" },
            { label: "Promoters (9–10)", value: promoters,     color: "text-green-600" },
            { label: "Detractors (≤6)", value: detractors,     color: "text-red-600" },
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
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-lg border border-border p-10 shadow-card flex flex-col items-center gap-3 text-center">
            <Star className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
            <h2 className="text-sm font-semibold">No CSAT Surveys</h2>
            <p className="text-sm text-muted-foreground">Log CSAT surveys from client post-implementation check-ins.</p>
            <button onClick={() => setShowLog(true)} className="text-xs text-blue-600 hover:underline">Log first survey</button>
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-gray-50/50">
                  {["Client", "Project", "Type", "Overall", "Impl. Manager", "App & Dashboard", "Respondent", "Date"].map((h) => (
                    <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id} className="border-b border-border last:border-0 hover:bg-gray-50/40">
                    <td className="px-4 py-2.5">
                      {s.client
                        ? <Link href={`/clients/${s.client.id}`} className="text-xs font-medium hover:text-blue-600">{s.client.companyName}</Link>
                        : <span className="text-xs text-muted-foreground">—</span>}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground max-w-[140px] truncate">{s.project?.projectName ?? "—"}</td>
                    <td className="px-4 py-2.5">
                      <span className="text-xs px-1.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded">
                        {SURVEY_TYPE_LABELS[s.surveyType] ?? s.surveyType.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-4 py-2.5"><ScoreBadge score={s.scoreOverallRecommendation} /></td>
                    <td className="px-4 py-2.5"><ScoreBadge score={s.scoreImplementationManager} /></td>
                    <td className="px-4 py-2.5"><ScoreBadge score={s.scoreAppAndDashboard} /></td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{s.respondentName ?? "—"}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(s.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showLog && (
        <LogSurveyModal
          clients={clients}
          token={token!}
          onClose={() => setShowLog(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}
