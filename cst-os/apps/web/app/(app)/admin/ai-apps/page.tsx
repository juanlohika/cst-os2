"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  Bot, Search, Plus, Cpu, FileCode2, Users, Network, CheckSquare,
  MessageSquare, BarChart3, Calendar, FileText, Layers, Eye, EyeOff,
  ExternalLink, Loader2, X, Globe, Lock, UserCheck, Share2, Trash2,
} from "lucide-react";

// Icon map for system app icons stored as strings
const ICON_MAP: Record<string, React.ElementType> = {
  FileCode2, Calendar, Layers, CheckSquare, Network, BarChart3,
  FileText, MessageSquare, Users, Bot,
};

interface AiApp {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  category: string;
  status: string;
  isSystemApp: boolean;
  canBeDeleted: boolean;
  sharedWith: string;
  disabledAt: string | null;
  disabledReason: string | null;
  maxContextTokens: number;
  costThisMonth: number;
  lastUsedAt: string | null;
  createdAt: string;
  createdBy: { id: string; fullName: string } | null;
  shareGrants: { user: { id: string; fullName: string }; permission: string }[];
  _count?: { sessions: number };
}

const CATEGORY_COLORS: Record<string, string> = {
  document_generation: "bg-blue-100 text-blue-700 border-blue-200",
  planning:            "bg-violet-100 text-violet-700 border-violet-200",
  analysis:            "bg-amber-100 text-amber-700 border-amber-200",
  validation:          "bg-green-100 text-green-700 border-green-200",
  design:              "bg-indigo-100 text-indigo-700 border-indigo-200",
};

const CATEGORY_LABELS: Record<string, string> = {
  document_generation: "Documentation",
  planning:            "Planning",
  analysis:            "Analysis",
  validation:          "Data",
  design:              "Design",
};

type FilterTab = "all" | "system" | "my_apps" | "shared";

function SharedWithIcon({ value }: { value: string }) {
  if (value === "all")     return <Globe className="w-3 h-3 text-green-500" strokeWidth={2} />;
  if (value === "private") return <Lock className="w-3 h-3 text-red-400" strokeWidth={2} />;
  return <UserCheck className="w-3 h-3 text-blue-500" strokeWidth={2} />;
}

function SharedWithLabel({ value }: { value: string }) {
  if (value === "all") return <>All members</>;
  if (value === "private") return <>Private</>;
  if (value === "team") return <>Team</>;
  return <>Specific users</>;
}

function NewAppModal({ onClose, onCreate }: { onClose: () => void; onCreate: (app: AiApp) => void }) {
  const { token } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({
    name: "",
    description: "",
    category: "document_generation",
    sharedWith: "private",
    claudeMdInstruction: "",
  });
  const [saving, setSaving] = useState(false);

  async function handleCreate() {
    if (!form.name.trim() || !token) return;
    setSaving(true);
    try {
      const app = await api.post<AiApp>("/ai-apps", form, token);
      toast("App created", "success");
      onCreate(app);
      onClose();
    } catch (err: any) {
      toast(err?.message ?? "Failed to create app", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-border shadow-modal w-full max-w-lg">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="text-sm font-semibold">New AI App</h2>
          <button onClick={onClose}><X className="w-4 h-4" strokeWidth={2} /></button>
        </div>
        <div className="p-5 flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">App Name *</label>
            <input
              autoFocus
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. RFA Review Assistant"
              className="h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Description</label>
            <input
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="What does this app do?"
              className="h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="h-8 px-2 text-sm border border-input rounded focus:outline-none"
              >
                {Object.entries(CATEGORY_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">Visibility</label>
              <select
                value={form.sharedWith}
                onChange={(e) => setForm((p) => ({ ...p, sharedWith: e.target.value }))}
                className="h-8 px-2 text-sm border border-input rounded focus:outline-none"
              >
                <option value="private">Private (only me)</option>
                <option value="team">Team</option>
                <option value="all">All members</option>
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">System Prompt (CLAUDE.md)</label>
            <textarea
              value={form.claudeMdInstruction}
              onChange={(e) => setForm((p) => ({ ...p, claudeMdInstruction: e.target.value }))}
              placeholder="You are an AI assistant for CST OS..."
              rows={5}
              className="px-3 py-2 text-xs border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring resize-none font-mono"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-border">
          <button onClick={onClose} className="h-8 px-4 text-sm rounded border border-input hover:bg-gray-50 transition-colors">Cancel</button>
          <button
            onClick={handleCreate}
            disabled={!form.name.trim() || saving}
            className="h-8 px-4 text-sm font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 transition-colors flex items-center gap-1.5"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} /> : <Plus className="w-3.5 h-3.5" strokeWidth={2} />}
            Create App
          </button>
        </div>
      </div>
    </div>
  );
}

function ShareModal({ app, onClose, onUpdated }: { app: AiApp; onClose: () => void; onUpdated: () => void }) {
  const { token } = useAuth();
  const { toast } = useToast();
  const [sharedWith, setSharedWith] = useState(app.sharedWith);
  const [grants, setGrants] = useState<{ user: { id: string; fullName: string; role: string }; permission: string }[]>([]);
  const [allUsers, setAllUsers] = useState<{ id: string; fullName: string; role: string }[]>([]);
  const [addUserId, setAddUserId] = useState("");
  const [addPermission, setAddPermission] = useState("view_only");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    api.get<{ user: { id: string; fullName: string; role: string }; permission: string }[]>(`/ai-apps/${app.id}/grants`, token)
      .then((r) => setGrants(Array.isArray(r) ? r : [])).catch(() => {});
    api.get<any>("/users?limit=100&status=active", token)
      .then((r) => setAllUsers(Array.isArray(r?.data) ? r.data : Array.isArray(r) ? r : [])).catch(() => {});
  }, [token, app.id]);

  async function saveSharedWith() {
    if (!token) return;
    setSaving(true);
    try {
      await api.patch(`/ai-apps/${app.id}`, { sharedWith }, token);
      toast("Visibility updated", "success");
      onUpdated();
    } catch (err: any) {
      toast(err?.message ?? "Failed", "error");
    } finally { setSaving(false); }
  }

  async function addGrant() {
    if (!token || !addUserId) return;
    try {
      await api.post(`/ai-apps/${app.id}/grants`, { userId: addUserId, permission: addPermission }, token);
      const u = allUsers.find((u) => u.id === addUserId);
      if (u) setGrants((prev) => [...prev.filter((g) => g.user.id !== addUserId), { user: u, permission: addPermission }]);
      setAddUserId("");
      toast("Access granted", "success");
    } catch (err: any) { toast(err?.message ?? "Failed", "error"); }
  }

  async function removeGrant(userId: string) {
    if (!token) return;
    try {
      await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/ai-apps/${app.id}/grants/${userId}`, {
        method: "DELETE", headers: { Authorization: `Bearer ${token}` },
      });
      setGrants((prev) => prev.filter((g) => g.user.id !== userId));
      toast("Access revoked", "success");
    } catch { toast("Failed", "error"); }
  }

  const availableToAdd = allUsers.filter((u) => !grants.find((g) => g.user.id === u.id));

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-border shadow-modal w-full max-w-md">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <h2 className="text-sm font-semibold">Manage Sharing</h2>
            <p className="text-xs text-muted-foreground">{app.name}</p>
          </div>
          <button onClick={onClose}><X className="w-4 h-4" strokeWidth={2} /></button>
        </div>

        <div className="p-5 flex flex-col gap-5">
          {/* General visibility */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-semibold text-foreground">General Visibility</label>
            <div className="flex flex-col gap-1.5">
              {[
                { value: "all",     label: "All members", desc: "Anyone in the team can run this app", icon: Globe },
                { value: "team",    label: "Team",         desc: "Members on the same team",           icon: Users },
                { value: "private", label: "Private",      desc: "Only you (and specific people below)", icon: Lock },
              ].map(({ value, label, desc, icon: Icon }) => (
                <label key={value} className={cn(
                  "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
                  sharedWith === value ? "border-blue-500 bg-blue-50" : "border-border hover:bg-gray-50",
                )}>
                  <input type="radio" name="sharedWith" value={value} checked={sharedWith === value}
                    onChange={() => setSharedWith(value)} className="sr-only" />
                  <Icon className={cn("w-4 h-4 flex-shrink-0", sharedWith === value ? "text-blue-600" : "text-muted-foreground")} strokeWidth={2} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium">{label}</p>
                    <p className="text-[11px] text-muted-foreground">{desc}</p>
                  </div>
                </label>
              ))}
            </div>
            <button onClick={saveSharedWith} disabled={saving || sharedWith === app.sharedWith}
              className="h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 transition-colors self-start">
              {saving ? "Saving…" : "Save Visibility"}
            </button>
          </div>

          {/* Specific user grants */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-semibold text-foreground">Specific Access</label>
            <p className="text-[11px] text-muted-foreground">Grant specific people access regardless of general visibility.</p>

            {grants.length > 0 && (
              <div className="flex flex-col gap-1">
                {grants.map((g) => (
                  <div key={g.user.id} className="flex items-center justify-between p-2 rounded-lg bg-gray-50 border border-border">
                    <div>
                      <span className="text-xs font-medium">{g.user.fullName}</span>
                      <span className="text-[10px] text-muted-foreground ml-2 capitalize">{g.user.role.replace(/_/g, " ")}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] px-1.5 py-0.5 bg-white border border-border rounded text-muted-foreground capitalize">
                        {g.permission === "view_only" ? "Can run" : "Can edit"}
                      </span>
                      <button onClick={() => removeGrant(g.user.id)} className="p-0.5 rounded hover:bg-red-50">
                        <X className="w-3 h-3 text-red-400" strokeWidth={2} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {availableToAdd.length > 0 && (
              <div className="flex items-center gap-2">
                <select value={addUserId} onChange={(e) => setAddUserId(e.target.value)}
                  className="flex-1 h-7 px-2 text-xs border border-input rounded focus:outline-none">
                  <option value="">Select person…</option>
                  {availableToAdd.map((u) => (
                    <option key={u.id} value={u.id}>{u.fullName}</option>
                  ))}
                </select>
                <select value={addPermission} onChange={(e) => setAddPermission(e.target.value)}
                  className="h-7 px-2 text-xs border border-input rounded focus:outline-none">
                  <option value="view_only">Can run</option>
                  <option value="edit">Can edit</option>
                </select>
                <button onClick={addGrant} disabled={!addUserId}
                  className="h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 transition-colors">
                  Add
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AiAppsPage() {
  const { token, user } = useAuth();
  const { toast } = useToast();
  const [apps, setApps] = useState<AiApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [showNewModal, setShowNewModal] = useState(false);
  const [sharingApp, setSharingApp] = useState<AiApp | null>(null);

  const fetchApps = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      let endpoint = "/ai-apps";
      if (activeTab === "my_apps") endpoint = "/ai-apps/my";
      else if (activeTab === "shared") endpoint = "/ai-apps/shared-with-me";
      const res = await api.get<AiApp[]>(endpoint, token);
      setApps(Array.isArray(res) ? res : []);
    } catch {
      setApps([]);
    } finally {
      setLoading(false);
    }
  }, [token, activeTab]);

  useEffect(() => { fetchApps(); }, [fetchApps]);

  async function toggleDisable(app: AiApp) {
    if (!token) return;
    try {
      const isDisabling = !app.disabledAt;
      let reason: string | undefined;
      if (isDisabling) {
        reason = window.prompt("Reason for disabling (optional):") ?? undefined;
        if (reason === null) return; // cancelled
      }
      await api.patch(`/ai-apps/${app.id}`, { disabled: isDisabling, disabledReason: reason }, token);
      toast(isDisabling ? "App disabled" : "App enabled", "success");
      fetchApps();
    } catch (err: any) {
      toast(err?.message ?? "Failed", "error");
    }
  }

  const categories = Array.from(new Set(apps.map((a) => a.category))).sort();

  const filtered = apps.filter((app) => {
    const matchSearch = !search ||
      app.name.toLowerCase().includes(search.toLowerCase()) ||
      (app.description ?? "").toLowerCase().includes(search.toLowerCase());
    const matchCategory = !categoryFilter || app.category === categoryFilter;
    return matchSearch && matchCategory;
  });

  const systemCount = apps.filter((a) => a.isSystemApp).length;
  const activeCount = apps.filter((a) => !a.disabledAt).length;
  const myCount = apps.filter((a) => a.createdBy?.id === user?.id && !a.isSystemApp).length;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <Bot className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">AI Apps &amp; Skills</span>

        {(["all", "system", "my_apps", "shared"] as FilterTab[]).map((t) => (
          <button
            key={t}
            onClick={() => setActiveTab(t)}
            className={cn(
              "h-full px-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap",
              activeTab === t ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t === "my_apps" ? "My Apps" : t === "shared" ? "Shared With Me" : t === "system" ? "System" : "All"}
          </button>
        ))}

        <div className="ml-auto flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search apps..."
              className="pl-7 pr-3 h-7 text-xs border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-44"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-7 px-2 text-xs border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
          >
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c] ?? c}</option>)}
          </select>
          <button
            onClick={() => setShowNewModal(true)}
            className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
            New App
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[
            { label: "System Apps",   value: systemCount, color: "text-foreground" },
            { label: "Active",        value: activeCount, color: "text-green-600" },
            { label: "My Apps",       value: myCount,     color: "text-blue-600" },
            { label: "Total",         value: apps.length, color: "text-muted-foreground" },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <span className={cn("text-xl font-bold", s.color)}>{s.value}</span>
            </div>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-40 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
            <span className="text-sm">Loading apps...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((app) => {
              const Icon = ICON_MAP[app.icon ?? ""] ?? Bot;
              const isDisabled = !!app.disabledAt;
              const isOwner = app.createdBy?.id === user?.id || !app.createdBy;

              return (
                <div
                  key={app.id}
                  className={cn(
                    "bg-white rounded-lg border border-border p-4 shadow-card flex flex-col gap-3",
                    isDisabled && "opacity-60",
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center flex-shrink-0">
                      <Icon className="w-4 h-4 text-blue-600" strokeWidth={2} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-semibold">{app.name}</span>
                        {app.isSystemApp && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded border border-gray-200 font-medium">System</span>
                        )}
                        {isDisabled && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-red-100 text-red-500 rounded border border-red-200 font-medium">Disabled</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium", CATEGORY_COLORS[app.category] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
                          {CATEGORY_LABELS[app.category] ?? app.category}
                        </span>
                      </div>
                    </div>
                    <div className="flex-shrink-0">
                      {isDisabled
                        ? <EyeOff className="w-3.5 h-3.5 text-gray-300" strokeWidth={2} />
                        : <Eye className="w-3.5 h-3.5 text-green-500" strokeWidth={2} />}
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed flex-1">{app.description ?? "No description."}</p>

                  {/* Sharing info */}
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <SharedWithIcon value={app.sharedWith} />
                    <SharedWithLabel value={app.sharedWith} />
                    {app.shareGrants.length > 0 && (
                      <span className="ml-1 text-blue-600">+{app.shareGrants.length} specific</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border">
                    <div className="text-xs text-muted-foreground">
                      {app.createdBy
                        ? `By ${app.createdBy.fullName}`
                        : "System"
                      }
                      {app._count?.sessions ? ` · ${app._count.sessions} sessions` : ""}
                    </div>
                    <div className="flex items-center gap-1">
                      {isOwner && (
                        <button
                          onClick={() => setSharingApp(app)}
                          title="Manage sharing"
                          className="p-1 rounded hover:bg-blue-50 transition-colors"
                        >
                          <Share2 className="w-3 h-3 text-blue-500" strokeWidth={2} />
                        </button>
                      )}
                      {isOwner && !app.isSystemApp && (
                        <button
                          onClick={() => toggleDisable(app)}
                          title={isDisabled ? "Enable app" : "Disable app"}
                          className="p-1 rounded hover:bg-gray-100 transition-colors"
                        >
                          {isDisabled
                            ? <Eye className="w-3 h-3 text-green-500" strokeWidth={2} />
                            : <EyeOff className="w-3 h-3 text-gray-400" strokeWidth={2} />}
                        </button>
                      )}
                      <Link
                        href={`/admin/ai-apps/${app.id}`}
                        className={cn(
                          "flex items-center gap-1 h-6 px-2 text-xs font-medium rounded transition-colors",
                          isDisabled
                            ? "bg-gray-100 text-gray-400 cursor-not-allowed pointer-events-none"
                            : "bg-blue-600 text-white hover:bg-blue-700",
                        )}
                      >
                        <ExternalLink className="w-3 h-3" strokeWidth={2} />
                        Launch
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && !loading && (
              <div className="col-span-full flex flex-col items-center justify-center py-12 gap-3 text-muted-foreground">
                <Cpu className="w-8 h-8" strokeWidth={1.5} />
                <p className="text-sm">No apps found.</p>
                {activeTab === "my_apps" && (
                  <button
                    onClick={() => setShowNewModal(true)}
                    className="text-xs text-blue-600 hover:underline"
                  >
                    Create your first app
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {showNewModal && (
        <NewAppModal
          onClose={() => setShowNewModal(false)}
          onCreate={(app) => setApps((prev) => [app, ...prev])}
        />
      )}

      {sharingApp && (
        <ShareModal
          app={sharingApp}
          onClose={() => setSharingApp(null)}
          onUpdated={() => { fetchApps(); setSharingApp(null); }}
        />
      )}
    </div>
  );
}
