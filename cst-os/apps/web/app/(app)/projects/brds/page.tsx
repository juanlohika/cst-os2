"use client";

import { useState, useEffect, useCallback } from "react";
import { Search, Plus, FileText, ExternalLink } from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerField, DrawerSection } from "@/components/ui/drawer";
import { cn, formatDate } from "@/lib/utils";

// ── Types ──────────────────────────────────────────────────────────────────────

interface Brd {
  id: string;
  title: string;
  version: string;
  status: string;
  googleDocUrl: string | null;
  content: any;
  linkedMeetingIds: string[];
  createdAt: string;
  approvedAt: string | null;
  submittedForReviewAt: string | null;
  client: { id: string; companyName: string };
  project: { id: string; projectName: string };
  createdBy: { id: string; fullName: string } | null;
  approvedBy: { id: string; fullName: string } | null;
}

interface ClientOption { id: string; companyName: string }
interface ProjectOption { id: string; projectName: string }

// ── Constants ──────────────────────────────────────────────────────────────────

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft", for_review: "For Review", approved: "Approved",
  rejected: "Rejected", superseded: "Superseded",
};

const STATUS_COLORS: Record<string, string> = {
  draft: "text-gray-500 bg-gray-50 border-gray-200",
  for_review: "text-blue-600 bg-blue-50 border-blue-200",
  approved: "text-green-600 bg-green-50 border-green-200",
  rejected: "text-red-600 bg-red-50 border-red-200",
  superseded: "text-gray-400 bg-gray-50 border-gray-200",
};

// ── Page ───────────────────────────────────────────────────────────────────────

export default function BrdsPage() {
  const { token, user } = useAuth();
  const { toast } = useToast();

  const [brds, setBrds] = useState<Brd[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [selected, setSelected] = useState<Brd | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({ title: "", clientId: "", projectId: "", version: "v1.0" });
  const [saving, setSaving] = useState(false);
  const [clientOptions, setClientOptions] = useState<ClientOption[]>([]);
  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);

  const canApprove = user?.role === "super_admin" || user?.role === "manager" || user?.role === "supervisor";

  const fetchBrds = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (search) params.set("search", search);
      if (statusFilter) params.set("status", statusFilter);
      const res = await api.get<{ data: Brd[]; meta: any }>(`/brds?${params}`, token ?? undefined);
      setBrds(res.data);
      setTotal(res.meta?.total ?? 0);
    } catch (err: any) {
      toast(err?.message ?? "Failed to load BRDs", "error");
    } finally {
      setLoading(false);
    }
  }, [token, search, statusFilter, toast]);

  useEffect(() => {
    const t = setTimeout(fetchBrds, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [fetchBrds]);

  async function loadDropdowns() {
    if (!token || clientOptions.length > 0) return;
    try {
      const [c, p] = await Promise.all([
        api.get<{ data: ClientOption[] }>("/clients?limit=200", token ?? undefined),
        api.get<{ data: ProjectOption[] }>("/projects?limit=200", token ?? undefined),
      ]);
      setClientOptions(c.data);
      setProjectOptions(p.data);
    } catch { /* silent */ }
  }

  async function submitAddBrd() {
    if (!token || !addForm.title || !addForm.clientId || !addForm.projectId) {
      toast("Title, client, and project are required", "error");
      return;
    }
    setSaving(true);
    try {
      await api.post("/brds", {
        title: addForm.title,
        clientId: addForm.clientId,
        projectId: addForm.projectId,
        version: addForm.version || "v1.0",
      }, token ?? undefined);
      toast("BRD created", "success");
      setShowAddModal(false);
      setAddForm({ title: "", clientId: "", projectId: "", version: "v1.0" });
      fetchBrds();
    } catch (err: any) {
      toast(err?.message ?? "Failed to create BRD", "error");
    } finally {
      setSaving(false);
    }
  }

  async function doAction(action: "submit" | "approve") {
    if (!token || !selected) return;
    setActionLoading(true);
    try {
      await api.patch(`/brds/${selected.id}/${action}`, {}, token);
      toast(`BRD ${action === "submit" ? "submitted for review" : "approved"}`, "success");
      fetchBrds();
      setSelected(null);
    } catch (err: any) {
      toast(err?.message ?? `Failed to ${action}`, "error");
    } finally {
      setActionLoading(false);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-2">
        <span className="text-sm font-semibold text-foreground">BRDs</span>
        <span className="text-xs text-muted-foreground">({total})</span>

        <div className="relative ml-3">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" strokeWidth={2} />
          <input type="text" placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)}
            className="pl-8 pr-3 h-7 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-44" />
        </div>

        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          className="h-7 text-sm border border-input rounded bg-white px-2 focus:outline-none focus:ring-1 focus:ring-ring">
          <option value="">All Status</option>
          {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>

        {user && (
          <Button variant="primary" size="sm" className="ml-auto"
            onClick={() => { loadDropdowns(); setShowAddModal(true); }}>
            <Plus className="w-3.5 h-3.5 mr-1" strokeWidth={2} /> New BRD
          </Button>
        )}
      </div>

      {/* Add modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-modal w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="text-sm font-semibold">New BRD</h2>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Title *</label>
              <input autoFocus type="text" value={addForm.title} onChange={(e) => setAddForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
                placeholder="e.g. Acme NCI BRD v1.0" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Client *</label>
                <select value={addForm.clientId} onChange={(e) => setAddForm((p) => ({ ...p, clientId: e.target.value }))}
                  className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
                  <option value="">Select client...</option>
                  {clientOptions.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Project *</label>
                <select value={addForm.projectId} onChange={(e) => setAddForm((p) => ({ ...p, projectId: e.target.value }))}
                  className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
                  <option value="">Select project...</option>
                  {projectOptions.map((p) => <option key={p.id} value={p.id}>{p.projectName}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Version</label>
              <input type="text" value={addForm.version} onChange={(e) => setAddForm((p) => ({ ...p, version: e.target.value }))}
                className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" placeholder="v1.0" />
            </div>
            <div className="flex gap-2 justify-end pt-2 border-t border-border">
              <Button variant="ghost" size="sm" onClick={() => setShowAddModal(false)}>Cancel</Button>
              <Button variant="primary" size="sm" loading={saving} onClick={submitAddBrd}>Create BRD</Button>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="flex-1 min-h-0 overflow-auto bg-white">
        {loading ? (
          <div className="flex items-center justify-center h-32 text-sm text-muted-foreground">Loading...</div>
        ) : brds.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 h-40">
            <FileText className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
            <p className="text-sm text-muted-foreground">No BRDs yet. Click "+ New BRD" to create one.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-border sticky top-0 z-10">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">BRD</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Client / Project</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Version</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Created</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Docs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {brds.map((b) => (
                <tr key={b.id} onClick={() => setSelected(b)}
                  className="hover:bg-gray-50 transition-colors cursor-pointer">
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground">{b.title}</div>
                    {b.createdBy && <div className="text-xs text-muted-foreground">by {b.createdBy.fullName}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-sm text-muted-foreground">{b.client.companyName}</div>
                    <div className="text-xs text-muted-foreground/70">{b.project.projectName}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{b.version}</td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", STATUS_COLORS[b.status])}>
                      {STATUS_LABELS[b.status] ?? b.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(b.createdAt)}</td>
                  <td className="px-4 py-3">
                    {b.googleDocUrl ? (
                      <a href={b.googleDocUrl} target="_blank" rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1 text-xs text-blue-600 hover:underline">
                        <ExternalLink className="w-3 h-3" strokeWidth={2} /> Google Doc
                      </a>
                    ) : (
                      <span className="text-xs text-muted-foreground/40">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Detail Drawer */}
      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.title ?? ""}
        subtitle={selected ? `${selected.client.companyName} · ${selected.project.projectName} · ${selected.version}` : ""}
        footer={
          <>
            {selected?.status === "draft" && (
              <Button variant="outline" size="sm" loading={actionLoading} onClick={() => doAction("submit")}>
                Submit for Review
              </Button>
            )}
            {canApprove && selected?.status === "for_review" && (
              <Button variant="primary" size="sm" loading={actionLoading} onClick={() => doAction("approve")}>
                Approve
              </Button>
            )}
            {selected?.googleDocUrl && (
              <a href={selected.googleDocUrl} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1 h-8 px-3 text-sm rounded border border-input hover:bg-gray-50 transition-colors text-blue-600">
                <ExternalLink className="w-3.5 h-3.5" strokeWidth={2} /> Open in Google Docs
              </a>
            )}
            <button onClick={() => setSelected(null)} className="h-8 px-3 text-sm rounded border border-input hover:bg-gray-50 transition-colors ml-auto">
              Close
            </button>
          </>
        }
      >
        {selected && (
          <>
            <DrawerSection title="BRD Details" />
            <DrawerField label="Status">
              <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", STATUS_COLORS[selected.status])}>
                {STATUS_LABELS[selected.status] ?? selected.status}
              </span>
            </DrawerField>
            <DrawerField label="Version">{selected.version}</DrawerField>
            <DrawerField label="Client">{selected.client.companyName}</DrawerField>
            <DrawerField label="Project">{selected.project.projectName}</DrawerField>
            {selected.createdBy && <DrawerField label="Author">{selected.createdBy.fullName}</DrawerField>}
            <DrawerField label="Created">{formatDate(selected.createdAt)}</DrawerField>
            {selected.submittedForReviewAt && <DrawerField label="Submitted">{formatDate(selected.submittedForReviewAt)}</DrawerField>}
            {selected.approvedBy && <DrawerField label="Approved By">{selected.approvedBy.fullName}</DrawerField>}
            {selected.approvedAt && <DrawerField label="Approved">{formatDate(selected.approvedAt)}</DrawerField>}

            {selected.content && (
              <>
                <DrawerSection title="Content Preview" />
                <div className="px-6 pb-4">
                  {selected.content.executive_summary && (
                    <div className="mb-3">
                      <p className="text-xs font-medium text-muted-foreground mb-1">Executive Summary</p>
                      <p className="text-sm text-foreground">{selected.content.executive_summary}</p>
                    </div>
                  )}
                  {selected.content.objectives?.length > 0 && (
                    <div className="mb-3">
                      <p className="text-xs font-medium text-muted-foreground mb-1">Objectives</p>
                      <ul className="list-disc list-inside text-sm text-muted-foreground space-y-0.5">
                        {selected.content.objectives.map((o: string, i: number) => <li key={i}>{o}</li>)}
                      </ul>
                    </div>
                  )}
                  {!selected.content.executive_summary && !selected.content.objectives && (
                    <p className="text-sm text-muted-foreground">BRD content will be filled via the AI BRD Maker (Phase 4).</p>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </Drawer>
    </div>
  );
}
