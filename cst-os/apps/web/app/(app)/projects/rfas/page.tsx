"use client";

import { useState, useEffect, useCallback } from "react";
import { Search, Plus, FileText, Clock, AlertCircle, CheckCircle2, UserCheck, Link2 } from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerField, DrawerSection } from "@/components/ui/drawer";
import { cn, formatDate, PRIORITY_COLORS, PRIORITY_LABELS } from "@/lib/utils";
import { Pagination } from "@/components/ui/pagination";

// ── Types ──────────────────────────────────────────────────────────────────────

interface Rfa {
  id: string;
  title: string;
  requestType: string;
  relatedDocumentType: string | null;
  description: string | null;
  priority: string;
  status: string;
  slaDays: number | null;
  estimatedEffortHours: number | null;
  approvalNotes: string | null;
  driveLink: string | null;
  tags: string[];
  submittedAt: string | null;
  completionDate: string | null;
  createdAt: string;
  client: { id: string; companyName: string };
  project: { id: string; projectName: string };
  requestedBy: { id: string; fullName: string } | null;
  approvedBy: { id: string; fullName: string } | null;
  assignedApprover: { id: string; fullName: string } | null;
}

interface UserOption { id: string; fullName: string; role: string }

interface ClientOption { id: string; companyName: string }
interface ProjectOption { id: string; projectName: string }

// ── Constants ──────────────────────────────────────────────────────────────────

const REQUEST_TYPE_LABELS: Record<string, string> = {
  customization: "Customization", scope_change: "Scope Change",
  timeline_extension: "Timeline Extension", budget_exception: "Budget Exception",
  technical_exception: "Technical Exception", other: "Other",
};

const RELATED_DOC_TYPE_LABELS: Record<string, string> = {
  brd: "BRD", timeline: "Timeline", recommendation: "Recommendation",
  meeting_minutes: "Meeting Minutes", process_flow: "Process Flow", other: "Other",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft", submitted: "Submitted", under_review: "Under Review",
  approved: "Approved", rejected: "Rejected", cancelled: "Cancelled",
};

const STATUS_COLORS: Record<string, string> = {
  draft: "text-gray-500 bg-gray-50 border-gray-200",
  submitted: "text-blue-600 bg-blue-50 border-blue-200",
  under_review: "text-purple-600 bg-purple-50 border-purple-200",
  approved: "text-green-600 bg-green-50 border-green-200",
  rejected: "text-red-600 bg-red-50 border-red-200",
  cancelled: "text-gray-400 bg-gray-50 border-gray-200",
};

function SlaCountdown({ submittedAt, slaDays, status }: { submittedAt: string | null; slaDays: number | null; status: string }) {
  if (!submittedAt || !slaDays || ["approved", "rejected", "cancelled"].includes(status)) {
    return <span className="text-xs text-muted-foreground">{slaDays ? `${slaDays}d` : "—"}</span>;
  }
  const dueDate = new Date(new Date(submittedAt).getTime() + slaDays * 24 * 60 * 60 * 1000);
  const daysLeft = Math.ceil((dueDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
  const overdue = daysLeft < 0;
  const urgent = daysLeft >= 0 && daysLeft <= 1;
  return (
    <div className={cn("flex items-center gap-1 text-xs font-medium",
      overdue ? "text-red-600" : urgent ? "text-amber-600" : "text-green-600")}>
      {overdue ? <AlertCircle className="w-3 h-3" strokeWidth={2} /> : <Clock className="w-3 h-3" strokeWidth={2} />}
      {overdue ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d left`}
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function RfasPage() {
  const { token, user } = useAuth();
  const { toast } = useToast();

  const [rfas, setRfas] = useState<Rfa[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [selected, setSelected] = useState<Rfa | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [rejectionNotes, setRejectionNotes] = useState("");
  const [showRejectModal, setShowRejectModal] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({
    title: "", clientId: "", projectId: "", requestType: "customization",
    relatedDocumentType: "", priority: "medium", description: "", slaDays: "",
    assignedApproverId: "", driveLink: "",
  });
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [clientOptions, setClientOptions] = useState<ClientOption[]>([]);
  const [projectOptions, setProjectOptions] = useState<ProjectOption[]>([]);

  const canApprove = user?.role === "super_admin" || user?.role === "manager" || user?.role === "supervisor";

  const PAGE_SIZE = 25;
  const [page, setPage] = useState(1);

  const fetchRfas = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), page: String(page) });
      if (search) params.set("search", search);
      if (statusFilter) params.set("status", statusFilter);
      const res = await api.get<{ data: Rfa[]; meta: any }>(`/rfas?${params}`, token ?? undefined);
      setRfas(res.data);
      setTotal(res.meta?.total ?? 0);
    } catch (err: any) {
      toast(err?.message ?? "Failed to load RFAs", "error");
    } finally {
      setLoading(false);
    }
  }, [token, search, statusFilter, page, toast]);

  useEffect(() => {
    const t = setTimeout(fetchRfas, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [fetchRfas]);

  useEffect(() => { setPage(1); }, [search, statusFilter]);

  async function loadDropdowns() {
    if (!token || clientOptions.length > 0) return;
    try {
      const [c, p, u] = await Promise.all([
        api.get<{ data: ClientOption[] }>("/clients?limit=200", token ?? undefined),
        api.get<{ data: ProjectOption[] }>("/projects?limit=200", token ?? undefined),
        api.get<{ data: UserOption[] }>("/users?limit=200", token ?? undefined),
      ]);
      setClientOptions(c.data);
      setProjectOptions(p.data);
      setUserOptions(u.data ?? []);
    } catch { /* silent */ }
  }

  async function submitAddRfa() {
    if (!token || !addForm.title || !addForm.clientId || !addForm.projectId) {
      toast("Title, client, and project are required", "error");
      return;
    }
    setSaving(true);
    try {
      await api.post("/rfas", {
        title: addForm.title,
        clientId: addForm.clientId,
        projectId: addForm.projectId,
        requestType: addForm.requestType,
        relatedDocumentType: addForm.relatedDocumentType || undefined,
        priority: addForm.priority,
        description: addForm.description || undefined,
        slaDays: addForm.slaDays ? parseInt(addForm.slaDays) : undefined,
        assignedApproverId: addForm.assignedApproverId || undefined,
        driveLink: addForm.driveLink || undefined,
      }, token ?? undefined);
      toast("RFA created", "success");
      setShowAddModal(false);
      setAddForm({ title: "", clientId: "", projectId: "", requestType: "customization", relatedDocumentType: "", priority: "medium", description: "", slaDays: "", assignedApproverId: "", driveLink: "" });
      fetchRfas();
    } catch (err: any) {
      toast(err?.message ?? "Failed to create RFA", "error");
    } finally {
      setSaving(false);
    }
  }

  async function doAction(action: "submit" | "approve" | "cancel", notes?: string) {
    if (!token || !selected) return;
    setActionLoading(true);
    try {
      const url = action === "approve" || action === "cancel"
        ? `/rfas/${selected.id}/${action}`
        : `/rfas/${selected.id}/${action}`;
      await api.patch(url, action === "approve" ? { notes } : {}, token);
      toast(`RFA ${action}d`, "success");
      setShowRejectModal(false);
      setRejectionNotes("");
      fetchRfas();
      setSelected(null);
    } catch (err: any) {
      toast(err?.message ?? `Failed to ${action}`, "error");
    } finally {
      setActionLoading(false);
    }
  }

  async function doReject() {
    if (!token || !selected) return;
    setActionLoading(true);
    try {
      await api.patch(`/rfas/${selected.id}/reject`, { notes: rejectionNotes }, token);
      toast("RFA rejected", "success");
      setShowRejectModal(false);
      setRejectionNotes("");
      fetchRfas();
      setSelected(null);
    } catch (err: any) {
      toast(err?.message ?? "Failed to reject", "error");
    } finally {
      setActionLoading(false);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-2">
        <span className="text-sm font-semibold text-foreground">RFAs</span>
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
            <Plus className="w-3.5 h-3.5 mr-1" strokeWidth={2} /> New RFA
          </Button>
        )}
      </div>

      {/* Add modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-modal w-full max-w-md p-6 flex flex-col gap-4">
            <h2 className="text-sm font-semibold">New RFA</h2>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Title *</label>
              <input autoFocus type="text" value={addForm.title} onChange={(e) => setAddForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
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
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Request Type *</label>
                <select value={addForm.requestType} onChange={(e) => setAddForm((p) => ({ ...p, requestType: e.target.value }))}
                  className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
                  {Object.entries(REQUEST_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Priority</label>
                <select value={addForm.priority} onChange={(e) => setAddForm((p) => ({ ...p, priority: e.target.value }))}
                  className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
                  {Object.entries(PRIORITY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Related Document Type</label>
              <select value={addForm.relatedDocumentType} onChange={(e) => setAddForm((p) => ({ ...p, relatedDocumentType: e.target.value }))}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
                <option value="">None</option>
                {Object.entries(RELATED_DOC_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Document Link (Google Drive)</label>
              <input type="url" value={addForm.driveLink} onChange={(e) => setAddForm((p) => ({ ...p, driveLink: e.target.value }))}
                className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
                placeholder="https://drive.google.com/..." />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Description</label>
              <textarea value={addForm.description} onChange={(e) => setAddForm((p) => ({ ...p, description: e.target.value }))}
                rows={3} className="w-full px-3 py-2 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring resize-none"
                placeholder="Describe what you need..." />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">SLA Days</label>
                <input type="number" value={addForm.slaDays} onChange={(e) => setAddForm((p) => ({ ...p, slaDays: e.target.value }))}
                  className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" placeholder="e.g. 7" />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Assigned Approver</label>
                <select value={addForm.assignedApproverId} onChange={(e) => setAddForm((p) => ({ ...p, assignedApproverId: e.target.value }))}
                  className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
                  <option value="">Select approver...</option>
                  {userOptions
                    .filter((u) => ["supervisor", "manager", "super_admin"].includes(u.role))
                    .map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
                </select>
              </div>
            </div>
            <div className="flex gap-2 justify-end pt-2 border-t border-border">
              <Button variant="ghost" size="sm" onClick={() => setShowAddModal(false)}>Cancel</Button>
              <Button variant="primary" size="sm" loading={saving} onClick={submitAddRfa}>Create RFA</Button>
            </div>
          </div>
        </div>
      )}

      {/* Reject modal */}
      {showRejectModal && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-modal w-full max-w-sm p-6 flex flex-col gap-4">
            <h2 className="text-sm font-semibold">Reject RFA</h2>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Rejection Notes</label>
              <textarea value={rejectionNotes} onChange={(e) => setRejectionNotes(e.target.value)} rows={3}
                className="w-full px-3 py-2 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring resize-none"
                placeholder="Reason for rejection..." autoFocus />
            </div>
            <div className="flex gap-2 justify-end pt-2 border-t border-border">
              <Button variant="ghost" size="sm" onClick={() => setShowRejectModal(false)}>Cancel</Button>
              <Button variant="danger" size="sm" loading={actionLoading} onClick={doReject}>Reject</Button>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="flex-1 min-h-0 overflow-auto bg-white">
        {loading ? (
          <div className="flex items-center justify-center h-32 text-sm text-muted-foreground">Loading...</div>
        ) : rfas.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 h-40">
            <FileText className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
            <p className="text-sm text-muted-foreground">No RFAs yet. Click "+ New RFA" to create one.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-border sticky top-0 z-10">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Title</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Client / Project</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Type</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Doc Type</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Priority</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Document</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Approver</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">SLA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rfas.map((r) => (
                <tr key={r.id} onClick={() => setSelected(r)}
                  className="hover:bg-gray-50 transition-colors cursor-pointer">
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground">{r.title}</div>
                    {r.requestedBy && <div className="text-xs text-muted-foreground">by {r.requestedBy.fullName}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-sm text-muted-foreground">{r.client.companyName}</div>
                    <div className="text-xs text-muted-foreground/70">{r.project.projectName}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{REQUEST_TYPE_LABELS[r.requestType] ?? r.requestType}</td>
                  <td className="px-4 py-3 text-muted-foreground text-xs">{r.relatedDocumentType ? (RELATED_DOC_TYPE_LABELS[r.relatedDocumentType] ?? r.relatedDocumentType) : "—"}</td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", PRIORITY_COLORS[r.priority])}>
                      {PRIORITY_LABELS[r.priority]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", STATUS_COLORS[r.status])}>
                      {STATUS_LABELS[r.status] ?? r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {r.driveLink ? (
                      <a href={r.driveLink} target="_blank" rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 transition-colors"
                        title="Open in Google Drive">
                        <Link2 className="w-3.5 h-3.5" strokeWidth={2} />
                      </a>
                    ) : <span className="text-xs text-muted-foreground">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    {r.assignedApprover ? (
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <UserCheck className="w-3 h-3 text-blue-500 flex-shrink-0" strokeWidth={2} />
                        {r.assignedApprover.fullName}
                      </div>
                    ) : <span className="text-xs text-muted-foreground">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    <SlaCountdown submittedAt={r.submittedAt} slaDays={r.slaDays} status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      </div>

      {/* Detail Drawer */}
      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.title ?? ""}
        subtitle={selected ? `${selected.client.companyName} · ${REQUEST_TYPE_LABELS[selected.requestType] ?? selected.requestType}` : ""}
        footer={
          <>
            {selected?.status === "draft" && (
              <Button variant="primary" size="sm" loading={actionLoading} onClick={() => doAction("submit")}>
                Submit for Review
              </Button>
            )}
            {canApprove && selected && ["submitted", "under_review"].includes(selected.status) && (
              <>
                <Button variant="primary" size="sm" loading={actionLoading} onClick={() => doAction("approve")}>
                  Approve
                </Button>
                <Button variant="danger" size="sm" onClick={() => setShowRejectModal(true)}>
                  Reject
                </Button>
              </>
            )}
            {selected && ["draft", "submitted"].includes(selected.status) && (
              <Button variant="ghost" size="sm" loading={actionLoading} onClick={() => doAction("cancel")}>
                Cancel
              </Button>
            )}
            <button onClick={() => setSelected(null)} className="h-8 px-3 text-sm rounded border border-input hover:bg-gray-50 transition-colors ml-auto">
              Close
            </button>
          </>
        }
      >
        {selected && (
          <>
            <DrawerSection title="RFA Details" />
            <DrawerField label="Status">
              <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", STATUS_COLORS[selected.status])}>
                {STATUS_LABELS[selected.status] ?? selected.status}
              </span>
            </DrawerField>
            <DrawerField label="Client">{selected.client.companyName}</DrawerField>
            <DrawerField label="Project">{selected.project.projectName}</DrawerField>
            <DrawerField label="Type">{REQUEST_TYPE_LABELS[selected.requestType] ?? selected.requestType}</DrawerField>
            {selected.relatedDocumentType && (
              <DrawerField label="Related Doc Type">{RELATED_DOC_TYPE_LABELS[selected.relatedDocumentType] ?? selected.relatedDocumentType}</DrawerField>
            )}
            {selected.driveLink && (
              <DrawerField label="Document">
                <a href={selected.driveLink} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-blue-600 hover:underline text-sm">
                  <Link2 className="w-3.5 h-3.5" strokeWidth={2} />
                  Open in Google Drive
                </a>
              </DrawerField>
            )}
            <DrawerField label="Priority">
              <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", PRIORITY_COLORS[selected.priority])}>
                {PRIORITY_LABELS[selected.priority]}
              </span>
            </DrawerField>
            {selected.estimatedEffortHours != null && (
              <DrawerField label="Estimated Effort">{selected.estimatedEffortHours}h</DrawerField>
            )}
            {selected.requestedBy && <DrawerField label="Requested By">{selected.requestedBy.fullName}</DrawerField>}
            {selected.assignedApprover && (
              <DrawerField label="Assigned Approver">
                <div className="flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-blue-500" strokeWidth={2} />
                  {selected.assignedApprover.fullName}
                  {selected.approvedBy && selected.status === "approved" && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-green-500 ml-1" strokeWidth={2} />
                  )}
                </div>
              </DrawerField>
            )}
            {selected.slaDays && (
              <DrawerField label="SLA">
                <div className="flex items-center gap-2">
                  <span>{selected.slaDays} days</span>
                  <SlaCountdown submittedAt={selected.submittedAt} slaDays={selected.slaDays} status={selected.status} />
                </div>
              </DrawerField>
            )}
            {selected.submittedAt && <DrawerField label="Submitted">{formatDate(selected.submittedAt)}</DrawerField>}
            {selected.approvedBy && <DrawerField label="Reviewed By">{selected.approvedBy.fullName}</DrawerField>}
            {selected.completionDate && <DrawerField label="Completed">{formatDate(selected.completionDate)}</DrawerField>}

            {selected.description && (
              <>
                <DrawerSection title="Description" />
                <div className="px-6 pb-4">
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{selected.description}</p>
                </div>
              </>
            )}

            {selected.approvalNotes && (
              <>
                <DrawerSection title="Approval Notes" />
                <div className="px-6 pb-4">
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{selected.approvalNotes}</p>
                </div>
              </>
            )}

            {selected.tags.length > 0 && (
              <>
                <DrawerSection title="Tags" />
                <div className="px-6 pb-4 flex flex-wrap gap-1">
                  {selected.tags.map((t) => (
                    <span key={t} className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200">{t}</span>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </Drawer>
    </div>
  );
}
