"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { cn, formatDate } from "@/lib/utils";
import { Search, Plus, GraduationCap, X, Loader2, Lightbulb, ChevronDown } from "lucide-react";
import { Pagination } from "@/components/ui/pagination";

// ── Types ──────────────────────────────────────────────────────────────────────

interface Learning {
  id: string;
  category: string;
  title: string;
  whatHappened: string | null;
  rootCause: string | null;
  resolution: string | null;
  recommendation: string | null;
  impactLevel: string;
  tags: string[];
  createdAt: string;
  project: { id: string; projectName: string } | null;
  client: { id: string; companyName: string } | null;
  createdBy: { id: string; fullName: string } | null;
}

interface ClientOption  { id: string; companyName: string }
interface ProjectOption { id: string; projectName: string }

// ── Constants ──────────────────────────────────────────────────────────────────

const CATEGORY_LABELS: Record<string, string> = {
  process:           "Process",
  technical:         "Technical",
  client_handling:   "Client Handling",
  configuration:     "Configuration",
  change_management: "Change Management",
  communication:     "Communication",
  estimation:        "Estimation",
};

const CATEGORY_COLORS: Record<string, string> = {
  process:           "bg-blue-50 text-blue-700 border-blue-200",
  technical:         "bg-purple-50 text-purple-700 border-purple-200",
  client_handling:   "bg-emerald-50 text-emerald-700 border-emerald-200",
  configuration:     "bg-cyan-50 text-cyan-700 border-cyan-200",
  change_management: "bg-amber-50 text-amber-700 border-amber-200",
  communication:     "bg-pink-50 text-pink-700 border-pink-200",
  estimation:        "bg-indigo-50 text-indigo-700 border-indigo-200",
};

const IMPACT_COLORS: Record<string, string> = {
  low:    "text-gray-500  bg-gray-50   border-gray-200",
  medium: "text-amber-600 bg-amber-50  border-amber-200",
  high:   "text-red-600   bg-red-50    border-red-200",
};

// ── New Learning Modal ─────────────────────────────────────────────────────────

interface NewLearningModalProps {
  clients: ClientOption[];
  token: string;
  onClose: () => void;
  onCreated: (l: Learning) => void;
}

function NewLearningModal({ clients, token, onClose, onCreated }: NewLearningModalProps) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [form, setForm] = useState({
    clientId: "", projectId: "", category: "process",
    title: "", whatHappened: "", rootCause: "", resolution: "",
    recommendation: "", impactLevel: "medium", tags: "",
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
    if (!form.title.trim() || !form.clientId || !form.projectId) {
      toast("Title, client, and project are required", "error");
      return;
    }
    setSaving(true);
    try {
      const tags = form.tags.split(",").map((t) => t.trim()).filter(Boolean);
      const created = await api.post<Learning>("/learnings", {
        title: form.title.trim(),
        clientId: form.clientId,
        projectId: form.projectId,
        category: form.category,
        whatHappened: form.whatHappened || undefined,
        rootCause: form.rootCause || undefined,
        resolution: form.resolution || undefined,
        recommendation: form.recommendation || undefined,
        impactLevel: form.impactLevel,
        tags: tags.length > 0 ? tags : undefined,
      }, token);
      toast("Learning saved", "success");
      onCreated(created);
    } catch (err: any) {
      toast(err?.message ?? "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-modal w-full max-w-xl flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0">
          <h2 className="text-sm font-semibold">Log Learning</h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 px-5 py-4 flex flex-col gap-4">
          {/* Title */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Title *</label>
            <input
              autoFocus
              value={form.title}
              onChange={(e) => setF("title", e.target.value)}
              placeholder="e.g. Always verify UAT environment before go-live"
              className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
          {/* Client + Project */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Client *</label>
              <select
                value={form.clientId}
                onChange={(e) => setF("clientId", e.target.value)}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">Select client...</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Project *</label>
              <select
                value={form.projectId}
                onChange={(e) => setF("projectId", e.target.value)}
                disabled={!form.clientId}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
              >
                <option value="">Select project...</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.projectName}</option>)}
              </select>
            </div>
          </div>
          {/* Category + Impact */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setF("category", e.target.value)}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
              >
                {Object.entries(CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Impact</label>
              <select
                value={form.impactLevel}
                onChange={(e) => setF("impactLevel", e.target.value)}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          {/* What Happened */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">What Happened</label>
            <textarea
              rows={3}
              value={form.whatHappened}
              onChange={(e) => setF("whatHappened", e.target.value)}
              placeholder="Describe the situation or event..."
              className="w-full px-3 py-2 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring resize-none"
            />
          </div>
          {/* Root Cause */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Root Cause</label>
            <textarea
              rows={2}
              value={form.rootCause}
              onChange={(e) => setF("rootCause", e.target.value)}
              placeholder="Why did this happen?"
              className="w-full px-3 py-2 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring resize-none"
            />
          </div>
          {/* Resolution */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Resolution / What We Did</label>
            <textarea
              rows={2}
              value={form.resolution}
              onChange={(e) => setF("resolution", e.target.value)}
              placeholder="How was it resolved?"
              className="w-full px-3 py-2 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring resize-none"
            />
          </div>
          {/* Recommendation */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1">
              <Lightbulb className="w-3 h-3 text-amber-500" />
              Recommendation (for next time)
            </label>
            <textarea
              rows={2}
              value={form.recommendation}
              onChange={(e) => setF("recommendation", e.target.value)}
              placeholder="What should be done differently?"
              className="w-full px-3 py-2 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring resize-none"
            />
          </div>
          {/* Tags */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Tags (comma-separated)</label>
            <input
              value={form.tags}
              onChange={(e) => setF("tags", e.target.value)}
              placeholder="e.g. data migration, cutover, training"
              className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
        </div>
        <div className="px-5 py-4 border-t border-border flex items-center justify-end gap-2 flex-shrink-0">
          <button onClick={onClose} className="h-8 px-4 text-sm border border-input rounded hover:bg-gray-50">Cancel</button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="h-8 px-4 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Learning
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Learning Card ──────────────────────────────────────────────────────────────

function LearningCard({ learning }: { learning: Learning }) {
  const [expanded, setExpanded] = useState(false);
  const hasMeta = learning.whatHappened || learning.rootCause || learning.resolution || learning.recommendation;

  return (
    <div className="bg-white rounded-lg border border-border shadow-card p-4">
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center flex-shrink-0">
          <GraduationCap className="w-4 h-4 text-amber-600" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-2 flex-wrap mb-1">
            <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium", CATEGORY_COLORS[learning.category] ?? "bg-gray-50 text-gray-600 border-gray-200")}>
              {CATEGORY_LABELS[learning.category] ?? learning.category}
            </span>
            <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium capitalize", IMPACT_COLORS[learning.impactLevel])}>
              {learning.impactLevel} impact
            </span>
          </div>
          <p className="text-sm font-medium text-foreground leading-snug">{learning.title}</p>
          <div className="flex items-center gap-2 mt-1 text-[11px] text-muted-foreground flex-wrap">
            {learning.project && <span>{learning.project.projectName}</span>}
            {learning.project && learning.client && <span>·</span>}
            {learning.client && <span>{learning.client.companyName}</span>}
            <span>·</span>
            <span>{formatDate(learning.createdAt)}</span>
            {learning.createdBy && <><span>·</span><span>{learning.createdBy.fullName}</span></>}
          </div>
        </div>
        {hasMeta && (
          <button onClick={() => setExpanded((v) => !v)} className="flex-shrink-0 p-1 rounded hover:bg-gray-100">
            <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform", expanded && "rotate-180")} />
          </button>
        )}
      </div>

      {expanded && hasMeta && (
        <div className="mt-3 pl-11 flex flex-col gap-3 border-t border-border pt-3">
          {learning.whatHappened && (
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">What Happened</p>
              <p className="text-xs text-foreground leading-relaxed">{learning.whatHappened}</p>
            </div>
          )}
          {learning.rootCause && (
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">Root Cause</p>
              <p className="text-xs text-foreground leading-relaxed">{learning.rootCause}</p>
            </div>
          )}
          {learning.resolution && (
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">Resolution</p>
              <p className="text-xs text-foreground leading-relaxed">{learning.resolution}</p>
            </div>
          )}
          {learning.recommendation && (
            <div className="flex items-start gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">Recommendation</p>
                <p className="text-xs text-foreground leading-relaxed">{learning.recommendation}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {learning.tags.length > 0 && (
        <div className="mt-3 pl-11 flex flex-wrap gap-1">
          {learning.tags.map((tag) => (
            <span key={tag} className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded">#{tag}</span>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────

const PAGE_SIZE = 20;

export default function LearningsPage() {
  const { token } = useAuth();
  const { toast } = useToast();
  const [learnings, setLearnings] = useState<Learning[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [impactFilter, setImpactFilter] = useState("");
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [showNew, setShowNew] = useState(false);

  useEffect(() => {
    if (!token) return;
    api.get<{ data: ClientOption[] }>("/clients?limit=200", token)
      .then((r) => setClients(r?.data ?? []))
      .catch(() => {});
  }, [token]);

  const fetchLearnings = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (search)         params.set("search", search);
      if (categoryFilter) params.set("category", categoryFilter);
      if (impactFilter)   params.set("impactLevel", impactFilter);

      const res = await api.get<{ data: Learning[]; meta: { total: number } }>(`/learnings?${params}`, token);
      setLearnings(res?.data ?? []);
      setTotal(res?.meta?.total ?? 0);
    } catch {
      toast("Failed to load learnings", "error");
    } finally {
      setLoading(false);
    }
  }, [token, page, search, categoryFilter, impactFilter]);

  useEffect(() => { fetchLearnings(); }, [fetchLearnings]);

  function handleCreated(l: Learning) {
    setLearnings((prev) => [l, ...prev]);
    setTotal((t) => t + 1);
    setShowNew(false);
  }

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="filter-bar gap-2">
        <span className="text-sm font-semibold text-foreground">Project Learnings</span>
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search learnings..."
            className="w-full pl-7 pr-3 h-7 text-xs border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
          className="h-7 px-2 text-xs border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <option value="">All Categories</option>
          {Object.entries(CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select
          value={impactFilter}
          onChange={(e) => { setImpactFilter(e.target.value); setPage(1); }}
          className="h-7 px-2 text-xs border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <option value="">All Impacts</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <span className="text-xs text-muted-foreground ml-auto">{total} entries</span>
        <button
          onClick={() => setShowNew(true)}
          className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Log Learning
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm">Loading...</span>
          </div>
        ) : learnings.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-60 gap-3 text-muted-foreground">
            <GraduationCap className="w-8 h-8" strokeWidth={1.5} />
            <p className="text-sm">No learnings yet.</p>
            <button onClick={() => setShowNew(true)} className="text-xs text-blue-600 hover:underline">
              Log the first learning
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 max-w-6xl">
            {learnings.map((l) => <LearningCard key={l.id} learning={l} />)}
          </div>
        )}
        {total > PAGE_SIZE && (
          <div className="mt-6">
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
          </div>
        )}
      </div>

      {showNew && (
        <NewLearningModal
          clients={clients}
          token={token!}
          onClose={() => setShowNew(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}
