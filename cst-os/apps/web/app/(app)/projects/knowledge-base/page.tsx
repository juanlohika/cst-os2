"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { BookOpen, Plus, Search, Loader2, X, Trash2, Edit2, ChevronDown, ChevronRight } from "lucide-react";

interface KbArticle {
  id: string;
  title: string;
  category: string;
  content: string | null;
  tags: string[];
  productArea: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  owner: { id: string; fullName: string } | null;
}

const CATEGORIES = ["sop", "playbook", "troubleshooting", "faq", "best_practice"];
const CATEGORY_LABELS: Record<string, string> = {
  sop: "SOP", playbook: "Playbook", troubleshooting: "Troubleshooting", faq: "FAQ", best_practice: "Best Practice",
};
const CATEGORY_COLORS: Record<string, string> = {
  sop:             "bg-blue-100 text-blue-700 border-blue-200",
  playbook:        "bg-violet-100 text-violet-700 border-violet-200",
  troubleshooting: "bg-red-100 text-red-700 border-red-200",
  faq:             "bg-green-100 text-green-700 border-green-200",
  best_practice:   "bg-amber-100 text-amber-700 border-amber-200",
};

function ArticleModal({ article, onClose, onSaved }: {
  article: Partial<KbArticle> | null;
  onClose: () => void;
  onSaved: (a: KbArticle) => void;
}) {
  const { token } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({
    title: article?.title ?? "",
    category: article?.category ?? "sop",
    content: article?.content ?? "",
    tags: article?.tags?.join(", ") ?? "",
    productArea: article?.productArea ?? "",
  });
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!form.title.trim() || !token) return;
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        category: form.category,
        content: form.content || undefined,
        tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
        productArea: form.productArea || undefined,
      };
      const saved = article?.id
        ? await api.patch<KbArticle>(`/knowledge-base/${article.id}`, payload, token)
        : await api.post<KbArticle>("/knowledge-base", payload, token);
      toast("Article saved", "success");
      onSaved(saved);
      onClose();
    } catch (err: any) {
      toast(err?.message ?? "Failed to save", "error");
    } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-border shadow-modal w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0">
          <h2 className="text-sm font-semibold">{article?.id ? "Edit Article" : "New Article"}</h2>
          <button onClick={onClose}><X className="w-4 h-4" strokeWidth={2} /></button>
        </div>
        <div className="p-5 flex flex-col gap-3 overflow-y-auto flex-1">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Title *</label>
            <input autoFocus value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Article title" className="h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">Category</label>
              <select value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="h-8 px-2 text-sm border border-input rounded focus:outline-none">
                {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">Product Area</label>
              <input value={form.productArea} onChange={(e) => setForm((p) => ({ ...p, productArea: e.target.value }))}
                placeholder="e.g. Field App, Meetings" className="h-8 px-3 text-sm border border-input rounded focus:outline-none" />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Tags (comma-separated)</label>
            <input value={form.tags} onChange={(e) => setForm((p) => ({ ...p, tags: e.target.value }))}
              placeholder="onboarding, tarkie, configuration" className="h-8 px-3 text-sm border border-input rounded focus:outline-none" />
          </div>
          <div className="flex flex-col gap-1 flex-1">
            <label className="text-xs font-medium text-muted-foreground">Content</label>
            <textarea value={form.content} onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
              placeholder="Write the article content here..." rows={12}
              className="px-3 py-2 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring resize-none flex-1" />
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-border flex-shrink-0">
          <button onClick={onClose} className="h-8 px-4 text-sm rounded border border-input hover:bg-gray-50">Cancel</button>
          <button onClick={handleSave} disabled={!form.title.trim() || saving}
            className="h-8 px-4 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} /> : null}
            Save Article
          </button>
        </div>
      </div>
    </div>
  );
}

export default function KnowledgeBasePage() {
  const { token } = useAuth();
  const { toast } = useToast();
  const [articles, setArticles] = useState<KbArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [editing, setEditing] = useState<Partial<KbArticle> | null | "new">(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.get<KbArticle[]>(`/knowledge-base?limit=100${search ? `&search=${encodeURIComponent(search)}` : ""}${categoryFilter ? `&category=${categoryFilter}` : ""}`, token);
      setArticles(Array.isArray(res) ? res : []);
    } catch { setArticles([]); } finally { setLoading(false); }
  }, [token, search, categoryFilter]);

  useEffect(() => { const t = setTimeout(fetchData, 300); return () => clearTimeout(t); }, [fetchData]);

  async function handleDelete(id: string) {
    if (!token || !confirm("Delete this article?")) return;
    try {
      await api.delete?.(`/knowledge-base/${id}`, token) ?? await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/knowledge-base/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      setArticles((prev) => prev.filter((a) => a.id !== id));
      toast("Article deleted", "success");
    } catch { toast("Failed to delete", "error"); }
  }

  function handleSaved(a: KbArticle) {
    setArticles((prev) => {
      const idx = prev.findIndex((x) => x.id === a.id);
      if (idx >= 0) { const n = [...prev]; n[idx] = a; return n; }
      return [a, ...prev];
    });
  }

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <BookOpen className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Knowledge Base</span>

        <button onClick={() => setCategoryFilter("")}
          className={cn("h-full px-3 text-xs font-medium border-b-2 transition-colors",
            !categoryFilter ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
          All
        </button>
        {CATEGORIES.map((c) => (
          <button key={c} onClick={() => setCategoryFilter(c)}
            className={cn("h-full px-3 text-xs font-medium border-b-2 transition-colors",
              categoryFilter === c ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {CATEGORY_LABELS[c]}
          </button>
        ))}

        <div className="ml-auto flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search articles..."
              className="pl-7 pr-3 h-7 text-xs border border-input rounded bg-white focus:outline-none w-44" />
          </div>
          <button onClick={() => setEditing("new")}
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors">
            <Plus className="w-3.5 h-3.5" strokeWidth={2} /> New Article
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} /><span className="text-sm">Loading...</span>
          </div>
        ) : articles.length === 0 ? (
          <div className="bg-white rounded-lg border border-border p-10 shadow-card flex flex-col items-center gap-3 text-center">
            <BookOpen className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
            <h2 className="text-sm font-semibold">No Articles Found</h2>
            <p className="text-sm text-muted-foreground">Create your first knowledge base article.</p>
            <button onClick={() => setEditing("new")} className="text-xs text-blue-600 hover:underline">Create Article</button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {articles.map((a) => (
              <div key={a.id} className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
                <div
                  className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-gray-50/50"
                  onClick={() => setExpanded(expanded === a.id ? null : a.id)}
                >
                  {expanded === a.id
                    ? <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" strokeWidth={2} />
                    : <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" strokeWidth={2} />}
                  <span className="text-sm font-medium flex-1">{a.title}</span>
                  <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium", CATEGORY_COLORS[a.category] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
                    {CATEGORY_LABELS[a.category] ?? a.category}
                  </span>
                  {a.productArea && <span className="text-xs text-muted-foreground hidden sm:block">{a.productArea}</span>}
                  <span className="text-xs text-muted-foreground hidden md:block">
                    {new Date(a.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  </span>
                  <div className="flex items-center gap-1 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => setEditing(a)} className="p-1 rounded hover:bg-gray-100">
                      <Edit2 className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
                    </button>
                    <button onClick={() => handleDelete(a.id)} className="p-1 rounded hover:bg-red-50">
                      <Trash2 className="w-3.5 h-3.5 text-red-400" strokeWidth={2} />
                    </button>
                  </div>
                </div>
                {expanded === a.id && a.content && (
                  <div className="px-4 pb-4 pt-0 border-t border-border">
                    <pre className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed font-sans">{a.content}</pre>
                    {a.tags.length > 0 && (
                      <div className="flex items-center gap-1.5 mt-3 flex-wrap">
                        {a.tags.map((t) => (
                          <span key={t} className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-600 border border-gray-200 rounded">{t}</span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {(editing === "new" || (editing && typeof editing === "object")) && (
        <ArticleModal
          article={editing === "new" ? {} : editing}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
