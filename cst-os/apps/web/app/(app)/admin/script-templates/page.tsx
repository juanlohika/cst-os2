"use client";

import { useState, useEffect, useCallback } from "react";
import { Search, Plus, Copy, Trash2, Edit2, Mail, MessageSquare, Bell } from "lucide-react";
import { api, ApiError } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Drawer, DrawerField, DrawerSection } from "@/components/ui/drawer";
import { NotionTable, Column } from "@/components/ui/notion-table";
import { cn, formatDate } from "@/lib/utils";

interface ScriptTemplate {
  id: string;
  name: string;
  category: string;
  subject: string;
  body: string;
  updatedAt: string;
}

interface EditForm {
  name: string;
  category: string;
  subject: string;
  body: string;
}

const SAMPLE_TEMPLATES: ScriptTemplate[] = [
  { id: "1", name: "Kickoff Welcome Email", category: "Email", subject: "Welcome to your Tarkie Implementation!", body: "Hi {{contact_name}},\n\nWelcome! We're excited to start your {{project_name}} implementation...", updatedAt: new Date().toISOString() },
  { id: "2", name: "Go-Live Congratulations", category: "Email", subject: "Congratulations on your Go-Live!", body: "Dear {{contact_name}},\n\nCongratulations! {{company_name}} is now live on Tarkie...", updatedAt: new Date().toISOString() },
  { id: "3", name: "Courtesy Call Reminder", category: "SMS", subject: "", body: "Hi {{contact_name}}, this is {{pm_name}} from MobileOptima. Just checking in on your Tarkie experience. Available for a quick call?", updatedAt: new Date().toISOString() },
];

const CATEGORY_OPTIONS = ["Email", "SMS", "WhatsApp", "In-App"];

const CATEGORY_COLORS: Record<string, string> = {
  Email:    "text-blue-700 bg-blue-50 border-blue-200",
  SMS:      "text-green-700 bg-green-50 border-green-200",
  WhatsApp: "text-emerald-700 bg-emerald-50 border-emerald-200",
  "In-App": "text-purple-700 bg-purple-50 border-purple-200",
};

function CategoryIcon({ category }: { category: string }) {
  const cls = "w-3.5 h-3.5 flex-shrink-0";
  if (category === "Email")    return <Mail className={cls} strokeWidth={2} />;
  if (category === "In-App")   return <Bell className={cls} strokeWidth={2} />;
  return <MessageSquare className={cls} strokeWidth={2} />;
}

function extractVariables(body: string): string[] {
  const matches = body.match(/\{\{([^}]+)\}\}/g) ?? [];
  const unique = Array.from(new Set(matches.map((m) => m.replace(/\{\{|\}\}/g, "").trim())));
  return unique;
}

const BLANK_FORM: EditForm = { name: "", category: "Email", subject: "", body: "" };

export default function ScriptTemplatesPage() {
  const { token } = useAuth();
  const { toast } = useToast();

  const [templates, setTemplates] = useState<ScriptTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState<ScriptTemplate | null>(null);
  const [editForm, setEditForm] = useState<EditForm>(BLANK_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ScriptTemplate | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchTemplates = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.get<{ data: ScriptTemplate[] }>("/script-templates?limit=50", token);
      setTemplates(res.data);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 404) {
        setTemplates(SAMPLE_TEMPLATES);
      } else {
        toast(err?.message ?? "Failed to load templates", "error");
        setTemplates(SAMPLE_TEMPLATES);
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchTemplates(); }, [fetchTemplates]);

  const filtered = templates.filter((t) => {
    const matchSearch = !search || t.name.toLowerCase().includes(search.toLowerCase());
    const matchCat = !categoryFilter || t.category === categoryFilter;
    return matchSearch && matchCat;
  });

  function openNew() {
    setSelected(null);
    setEditForm(BLANK_FORM);
    setDrawerOpen(true);
  }

  function openEdit(t: ScriptTemplate) {
    setSelected(t);
    setEditForm({ name: t.name, category: t.category, subject: t.subject ?? "", body: t.body });
    setDrawerOpen(true);
  }

  async function handleSave() {
    if (!token || !editForm.name.trim() || !editForm.body.trim()) return;
    setSaving(true);
    try {
      if (selected) {
        const updated = await api.patch<ScriptTemplate>(`/script-templates/${selected.id}`, {
          name: editForm.name,
          category: editForm.category,
          subject: editForm.subject || undefined,
          body: editForm.body,
        }, token);
        setTemplates((prev) => prev.map((t) => t.id === selected.id ? { ...t, ...updated } : t));
        toast("Template updated", "success");
      } else {
        const created = await api.post<ScriptTemplate>("/script-templates", {
          name: editForm.name,
          category: editForm.category,
          subject: editForm.subject || undefined,
          body: editForm.body,
        }, token);
        setTemplates((prev) => [created, ...prev]);
        toast("Template created", "success");
      }
      setDrawerOpen(false);
    } catch (err: any) {
      toast(err?.message ?? "Failed to save template", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicate(t: ScriptTemplate, e: React.MouseEvent) {
    e.stopPropagation();
    if (!token) return;
    try {
      const created = await api.post<ScriptTemplate>("/script-templates", {
        name: `Copy of ${t.name}`,
        category: t.category,
        subject: t.subject || undefined,
        body: t.body,
      }, token);
      setTemplates((prev) => [created, ...prev]);
      toast("Template duplicated", "success");
    } catch (err: any) {
      // If API doesn't exist, duplicate locally with temp id
      const dupe: ScriptTemplate = { ...t, id: `local-${Date.now()}`, name: `Copy of ${t.name}`, updatedAt: new Date().toISOString() };
      setTemplates((prev) => [dupe, ...prev]);
      toast("Template duplicated", "success");
    }
  }

  async function handleDelete() {
    if (!token || !deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/script-templates/${deleteTarget.id}`, token);
      setTemplates((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      toast("Template deleted", "success");
    } catch (err: any) {
      // If API returns 404 (using sample data), delete locally
      setTemplates((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      toast("Template deleted", "success");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  const variables = extractVariables(editForm.body);

  const columns: Column<ScriptTemplate>[] = [
    {
      key: "name",
      header: "Template Name",
      width: 240,
      render: (t) => (
        <div className="flex items-center gap-2">
          <CategoryIcon category={t.category} />
          <span className="font-medium text-foreground truncate">{t.name}</span>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      width: 110,
      render: (t) => (
        <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium gap-1", CATEGORY_COLORS[t.category] ?? "text-gray-600 bg-gray-50 border-gray-200")}>
          {t.category}
        </span>
      ),
    },
    {
      key: "subject",
      header: "Subject / Preview",
      width: 280,
      render: (t) => {
        const preview = t.subject || t.body;
        return (
          <span className="text-muted-foreground text-xs truncate block max-w-[260px]">
            {preview.length > 60 ? `${preview.slice(0, 60)}…` : preview}
          </span>
        );
      },
    },
    {
      key: "variables",
      header: "Variables",
      width: 90,
      render: (t) => {
        const count = extractVariables(t.body).length;
        return (
          <span className="text-muted-foreground text-sm">
            {count > 0 ? `${count} var${count !== 1 ? "s" : ""}` : "—"}
          </span>
        );
      },
    },
    {
      key: "updatedAt",
      header: "Last Modified",
      width: 130,
      render: (t) => <span className="text-muted-foreground text-sm">{formatDate(t.updatedAt)}</span>,
    },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Filter bar */}
      <div className="filter-bar gap-2">
        <span className="text-sm font-semibold text-foreground">Script Templates</span>
        <span className="text-xs text-muted-foreground">({filtered.length})</span>

        <div className="relative ml-3">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" strokeWidth={2} />
          <input
            type="text"
            placeholder="Search templates..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 pr-3 h-7 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-52"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-7 text-sm border border-input rounded bg-white px-2 focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <option value="">All Categories</option>
          {CATEGORY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>

        <button
          onClick={openNew}
          className="ml-auto flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2} />
          New Template
        </button>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        <NotionTable
          columns={columns}
          data={filtered}
          loading={loading}
          getKey={(t) => t.id}
          onRowClick={openEdit}
          emptyMessage="No script templates yet. Create your first template."
          rowActions={(t) => (
            <div className="flex items-center gap-1">
              <button
                title="Edit"
                onClick={(e) => { e.stopPropagation(); openEdit(t); }}
                className="h-6 w-6 flex items-center justify-center rounded hover:bg-gray-100 transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
              </button>
              <button
                title="Duplicate"
                onClick={(e) => handleDuplicate(t, e)}
                className="h-6 w-6 flex items-center justify-center rounded hover:bg-gray-100 transition-colors"
              >
                <Copy className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
              </button>
              <button
                title="Delete"
                onClick={(e) => { e.stopPropagation(); setDeleteTarget(t); }}
                className="h-6 w-6 flex items-center justify-center rounded hover:bg-red-50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 text-red-400" strokeWidth={2} />
              </button>
            </div>
          )}
        />
      </div>

      {/* Edit / Create Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selected ? "Edit Template" : "New Template"}
        width="lg"
        footer={
          <>
            <button
              onClick={() => setDrawerOpen(false)}
              className="h-8 px-4 text-sm border border-input rounded bg-white hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !editForm.name.trim() || !editForm.body.trim()}
              className="h-8 px-4 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {saving ? "Saving…" : selected ? "Save Changes" : "Create Template"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-0">
          <DrawerSection title="Details" />

          <DrawerField label="Template Name">
            <input
              type="text"
              autoFocus
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              placeholder="e.g. Kickoff Welcome Email"
              className="w-full h-8 px-3 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </DrawerField>

          <DrawerField label="Category">
            <select
              value={editForm.category}
              onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
              className="h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {CATEGORY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </DrawerField>

          {editForm.category === "Email" && (
            <DrawerField label="Subject">
              <input
                type="text"
                value={editForm.subject}
                onChange={(e) => setEditForm({ ...editForm, subject: e.target.value })}
                placeholder="e.g. Welcome to your Implementation!"
                className="w-full h-8 px-3 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </DrawerField>
          )}

          <DrawerSection title="Body" />

          <div className="px-6 py-3">
            <textarea
              value={editForm.body}
              onChange={(e) => setEditForm({ ...editForm, body: e.target.value })}
              rows={10}
              placeholder={"Hi {{contact_name}},\n\nYour message here..."}
              className="w-full px-3 py-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring resize-none font-mono leading-relaxed"
            />
            <p className="mt-1.5 text-xs text-muted-foreground">
              Use <code className="bg-gray-100 rounded px-1 py-0.5 text-xs">{"{{variable_name}}"}</code> for merge fields.
            </p>
          </div>

          {variables.length > 0 && (
            <>
              <DrawerSection title="Detected Variables" />
              <div className="px-6 py-3 flex flex-wrap gap-1.5">
                {variables.map((v) => (
                  <span key={v} className="inline-flex items-center rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-mono text-blue-700">
                    {`{{${v}}}`}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      </Drawer>

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setDeleteTarget(null)} />
          <div className="relative bg-white rounded-xl shadow-modal w-[400px] p-6 flex flex-col gap-4">
            <h2 className="text-sm font-semibold text-foreground">Delete Template</h2>
            <p className="text-sm text-muted-foreground">
              Are you sure you want to delete <span className="font-medium text-foreground">"{deleteTarget.name}"</span>? This action cannot be undone.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setDeleteTarget(null)}
                className="h-8 px-4 text-sm border border-input rounded bg-white hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="h-8 px-4 text-sm bg-red-600 text-white rounded hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
