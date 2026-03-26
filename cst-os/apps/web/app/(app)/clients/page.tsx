"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, Plus, ExternalLink, MoreHorizontal } from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Drawer, DrawerField, DrawerSection } from "@/components/ui/drawer";
import { NotionTable, CustomFieldDef, CustomFieldValue, FieldValueEditor, renderFieldValue } from "@/components/ui/notion-table";
import { cn, formatDate, STATUS_COLORS } from "@/lib/utils";
import { Pagination } from "@/components/ui/pagination";

// ── Types ──────────────────────────────────────────────────────────────────────

interface Client {
  id: string;
  companyName: string;
  industry: string | null;
  segment: string | null;
  clientHealthScore: number;
  status: string;
  lifecycleStage: string | null;
  subscriptionPlan: string | null;
  contractStartDate: string | null;
  contractEndDate: string | null;
  primaryContactName: string | null;
  primaryContactEmail: string | null;
  primaryContactPhone: string | null;
  notes: string | null;
  accountMgr: { id: string; fullName: string; profilePhotoUrl: string | null } | null;
  _count: { projects: number };
}

const SEGMENT_LABELS: Record<string, string> = {
  smb: "SMB", mid_market: "Mid-Market", enterprise: "Enterprise", strategic: "Strategic",
};
const STATUS_LABELS: Record<string, string> = {
  prospect: "Prospect", onboarding: "Onboarding", active: "Active", at_risk: "At Risk", churned: "Churned",
};

function HealthDot({ score }: { score: number }) {
  const color = score >= 80 ? "text-green-600" : score >= 60 ? "text-amber-500" : "text-red-500";
  return <span className={cn("font-semibold tabular-nums text-sm", color)}>{score}</span>;
}

function InlineStatusCell({ client, token, onUpdated }: { client: Client; token: string; onUpdated: (id: string, status: string) => void }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function h(e: MouseEvent) { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  async function pick(status: string) {
    setOpen(false);
    setSaving(true);
    try {
      await api.patch(`/clients/${client.id}`, { status }, token);
      onUpdated(client.id, status);
    } catch { /* silent */ } finally { setSaving(false); }
  }
  return (
    <div className="relative" ref={ref}>
      <button onClick={e => { e.stopPropagation(); setOpen(v => !v); }}
        className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium hover:opacity-80 transition-opacity", STATUS_COLORS[client.status], saving && "animate-pulse")}>
        {STATUS_LABELS[client.status] ?? client.status}
      </button>
      {open && (
        <div className="absolute z-50 top-full left-0 mt-1 bg-white border border-border rounded-lg shadow-lg py-1 w-36">
          {Object.entries(STATUS_LABELS).map(([k, v]) => (
            <button key={k} onClick={() => pick(k)}
              className={cn("w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-gray-50", client.status === k && "bg-gray-50 font-medium")}>
              <span className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0",
                k === "active" ? "bg-green-500" : k === "onboarding" ? "bg-blue-500" : k === "at_risk" ? "bg-amber-500" : k === "churned" ? "bg-red-500" : "bg-gray-400"
              )} />
              {v}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function ClientsPage() {
  const { token, user } = useAuth();
  const { toast } = useToast();

  // Data
  const [clients, setClients] = useState<Client[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Drawer
  const [selected, setSelected] = useState<Client | null>(null);
  const [editValues, setEditValues] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addClientName, setAddClientName] = useState("");

  // Custom fields
  const [customFields, setCustomFields] = useState<CustomFieldDef[]>([]);
  const [customValues, setCustomValues] = useState<Record<string, CustomFieldValue[]>>({});

  const router = useRouter();
  const canManage = user?.role === "super_admin" || user?.role === "manager";
  const isAdmin = user?.role === "super_admin";

  // ── Fetch ────────────────────────────────────────────────────────────────────

  const PAGE_SIZE = 25;
  const [page, setPage] = useState(1);

  const fetchClients = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), page: String(page) });
      if (search) params.set("search", search);
      if (statusFilter) params.set("status", statusFilter);
      const res = await api.get<{ data: Client[]; total: number }>(`/clients?${params}`, token ?? undefined);
      setClients(res.data);
      setTotal(res.total);
    } catch (err: any) {
      toast(err?.message ?? "Failed to load clients", "error");
    } finally {
      setLoading(false);
    }
  }, [token, search, statusFilter, page, toast]);

  const fetchCustomFields = useCallback(async () => {
    if (!token) return;
    try {
      const fields = await api.get<CustomFieldDef[]>("/custom-fields?entityType=client", token ?? undefined);
      setCustomFields(fields);
    } catch { /* silent */ }
  }, [token]);

  useEffect(() => {
    const t = setTimeout(fetchClients, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [fetchClients, search]);

  useEffect(() => { setPage(1); }, [search, statusFilter]);

  useEffect(() => { fetchCustomFields(); }, [fetchCustomFields]);

  // Fetch custom values for visible rows
  useEffect(() => {
    if (!token || clients.length === 0 || customFields.length === 0) return;
    clients.forEach(async (c) => {
      if (customValues[c.id]) return;
      try {
        const vals = await api.get<CustomFieldValue[]>(`/custom-fields/values/${c.id}`, token ?? undefined);
        setCustomValues((prev) => ({ ...prev, [c.id]: vals }));
      } catch { /* silent */ }
    });
  }, [clients, customFields, token]);

  // ── Inline add (from table "New" row) ────────────────────────────────────────

  async function handleInlineAdd(companyName: string) {
    try {
      await api.post("/clients", { companyName, status: "active" }, token ?? undefined);
      toast(`"${companyName}" added`, "success");
      fetchClients();
    } catch (err: any) {
      toast(err?.message ?? "Failed to add client", "error");
      throw err; // re-throw so NotionTable knows to keep row open
    }
  }

  async function submitAddClient() {
    if (!addClientName.trim()) return;
    try {
      await handleInlineAdd(addClientName.trim());
      setShowAddModal(false);
      setAddClientName("");
    } catch { /* handleInlineAdd already shows the toast */ }
  }

  // ── Drawer: open with a client ────────────────────────────────────────────────

  function openClient(client: Client) {
    setSelected(client);
    setEditValues({
      companyName: client.companyName,
      industry: client.industry ?? "",
      segment: client.segment ?? "",
      status: client.status,
      subscriptionPlan: client.subscriptionPlan ?? "",
      lifecycleStage: client.lifecycleStage ?? "",
      primaryContactName: client.primaryContactName ?? "",
      primaryContactEmail: client.primaryContactEmail ?? "",
      primaryContactPhone: client.primaryContactPhone ?? "",
      notes: client.notes ?? "",
    });
  }

  async function handleSave() {
    if (!token || !selected) return;
    setSaving(true);
    try {
      await api.patch(`/clients/${selected.id}`, {
        companyName: editValues.companyName,
        industry: (editValues.industry as string) || undefined,
        segment: (editValues.segment as string) || undefined,
        status: editValues.status,
        subscriptionPlan: (editValues.subscriptionPlan as string) || undefined,
        lifecycleStage: (editValues.lifecycleStage as string) || undefined,
        primaryContactName: (editValues.primaryContactName as string) || undefined,
        primaryContactEmail: (editValues.primaryContactEmail as string) || undefined,
        primaryContactPhone: (editValues.primaryContactPhone as string) || undefined,
        notes: (editValues.notes as string) || undefined,
      }, token);
      toast("Client saved", "success");
      setSelected(null);
      fetchClients();
    } catch (err: any) {
      toast(err?.message ?? "Failed to save client", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleCustomFieldSave(fieldId: string, value: unknown) {
    if (!token || !selected) return;
    try {
      await api.post("/custom-fields/values", { fieldId, entityId: selected.id, value }, token ?? undefined);
      setCustomValues((prev) => ({
        ...prev,
        [selected.id]: [
          ...(prev[selected.id] ?? []).filter((v) => v.fieldId !== fieldId),
          { fieldId, entityId: selected.id, value, field: customFields.find((f) => f.id === fieldId)! },
        ],
      }));
    } catch (err: any) {
      toast(err?.message ?? "Failed to save field", "error");
    }
  }

  function patchClientInState(id: string, status: string) {
    setClients(prev => prev.map(c => c.id === id ? { ...c, status } : c));
  }

  async function handleAddCustomField(label: string, fieldType: string, options: any[]) {
    try {
      const field = await api.post<CustomFieldDef>("/custom-fields", { entityType: "client", label, fieldType, options }, token ?? undefined);
      setCustomFields((prev) => [...prev, field]);
      toast(`"${label}" field added`, "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to add field", "error");
      throw err;
    }
  }

  // ── Table columns ─────────────────────────────────────────────────────────────

  const columns = [
    {
      key: "company",
      header: "Company Name",
      width: 240,
      render: (c: Client) => (
        <Link
          href={`/clients/${c.id}`}
          onClick={e => e.stopPropagation()}
          className="block group/name"
        >
          <div className="font-medium text-foreground truncate group-hover/name:text-blue-600 transition-colors">{c.companyName}</div>
          {c.industry && <div className="text-xs text-muted-foreground">{c.industry}</div>}
        </Link>
      ),
    },
    {
      key: "segment",
      header: "Segment",
      width: 120,
      render: (c: Client) => (
        <span className="text-sm text-muted-foreground">{c.segment ? (SEGMENT_LABELS[c.segment] ?? c.segment) : "—"}</span>
      ),
    },
    {
      key: "health",
      header: "Health",
      width: 70,
      render: (c: Client) => <HealthDot score={c.clientHealthScore} />,
    },
    {
      key: "accountMgr",
      header: "Account Manager",
      width: 160,
      render: (c: Client) =>
        c.accountMgr ? (
          <div className="flex items-center gap-1.5">
            <Avatar name={c.accountMgr.fullName} src={c.accountMgr.profilePhotoUrl} size="xs" />
            <span className="text-sm truncate">{c.accountMgr.fullName}</span>
          </div>
        ) : <span className="text-muted-foreground/40 text-sm">—</span>,
    },
    {
      key: "status",
      header: "Status",
      width: 110,
      render: (c: Client) => (
        <InlineStatusCell client={c} token={token ?? ""} onUpdated={patchClientInState} />
      ),
    },
    {
      key: "projects",
      header: "Projects",
      width: 80,
      render: (c: Client) => <span className="text-sm text-muted-foreground">{c._count.projects}</span>,
    },
  ];

  // ── Render ────────────────────────────────────────────────────────────────────

  const selectedVals = selected ? (customValues[selected.id] ?? []) : [];

  return (
    <div className="flex flex-col h-full">
      {/* Filter bar */}
      <div className="filter-bar gap-2">
        <span className="text-sm font-semibold text-foreground">Clients</span>
        <span className="text-xs text-muted-foreground">({total})</span>

        <div className="relative ml-3">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" strokeWidth={2} />
          <input
            type="text"
            placeholder="Search..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 pr-3 h-7 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-48"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-7 text-sm border border-input rounded bg-white px-2 focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <option value="">All Status</option>
          {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>

        {user && (
          <button
            onClick={() => setShowAddModal(true)}
            className="ml-auto flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
            New Client
          </button>
        )}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-modal w-full max-w-sm p-6 flex flex-col gap-4">
            <h2 className="text-sm font-semibold">New Client</h2>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Company Name *</label>
              <input
                autoFocus
                type="text"
                value={addClientName}
                onChange={(e) => setAddClientName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitAddClient();
                  if (e.key === "Escape") { setShowAddModal(false); setAddClientName(""); }
                }}
                className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
                placeholder="e.g. Acme Corp"
              />
            </div>
            <div className="flex gap-2 justify-end pt-2 border-t border-border">
              <Button variant="ghost" size="sm" onClick={() => { setShowAddModal(false); setAddClientName(""); }}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={submitAddClient} disabled={!addClientName.trim()}>
                Create Client
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Notion Table */}
      <div className="flex-1 min-h-0 overflow-hidden bg-white flex flex-col">
        <NotionTable
          columns={columns}
          data={clients}
          loading={loading}
          getKey={(c) => c.id}
          rowActions={(c) => (
            <button
              onClick={() => openClient(c)}
              className="p-1 rounded hover:bg-gray-200 transition-colors"
              title="Edit client"
            >
              <MoreHorizontal className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
            </button>
          )}
          customFields={customFields}
          getCustomValues={(c) => customValues[c.id] ?? []}
          onAddField={isAdmin ? handleAddCustomField : undefined}
          canManageFields={isAdmin}
          emptyMessage="No clients yet. Click '+ New Client' to add one."
        />
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      </div>

      {/* Detail Drawer */}
      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={editValues.companyName as string || selected?.companyName || ""}
        subtitle={selected ? `${SEGMENT_LABELS[selected.segment ?? ""] ?? selected?.segment ?? ""} · ${STATUS_LABELS[selected.status] ?? selected?.status}` : ""}
        footer={
          <>
            <button
              onClick={() => { setSelected(null); router.push(`/clients/${selected?.id}`); }}
              className="flex items-center gap-1 h-8 px-3 text-sm rounded border border-input hover:bg-gray-50 transition-colors text-blue-600"
            >
              <ExternalLink className="w-3.5 h-3.5" strokeWidth={2} />
              Full profile
            </button>
            <button onClick={() => setSelected(null)} className="h-8 px-3 text-sm rounded border border-input hover:bg-gray-50 transition-colors ml-auto">
              Discard
            </button>
            <Button variant="primary" size="sm" loading={saving} onClick={handleSave}>
              Save changes
            </Button>
          </>
        }
      >
        {selected && (
          <>
            <DrawerSection title="Core Info" />
            <DrawerField label="Company Name">
              <input
                type="text"
                value={editValues.companyName as string}
                onChange={(e) => setEditValues((p) => ({ ...p, companyName: e.target.value }))}
                className="w-full text-sm bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-500 transition-colors py-0.5"
              />
            </DrawerField>
            <DrawerField label="Industry">
              <input
                type="text"
                value={editValues.industry as string}
                onChange={(e) => setEditValues((p) => ({ ...p, industry: e.target.value }))}
                placeholder="e.g. Healthcare"
                className="w-full text-sm bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-500 transition-colors py-0.5"
              />
            </DrawerField>
            <DrawerField label="Segment">
              <select
                value={editValues.segment as string}
                onChange={(e) => setEditValues((p) => ({ ...p, segment: e.target.value }))}
                className="text-sm bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-500 transition-colors py-0.5 cursor-pointer"
              >
                <option value="">—</option>
                {Object.entries(SEGMENT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </DrawerField>
            <DrawerField label="Status">
              <select
                value={editValues.status as string}
                onChange={(e) => setEditValues((p) => ({ ...p, status: e.target.value }))}
                className="text-sm bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-500 transition-colors py-0.5 cursor-pointer"
              >
                {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </DrawerField>
            <DrawerField label="Subscription Plan">
              <input
                type="text"
                value={editValues.subscriptionPlan as string}
                onChange={(e) => setEditValues((p) => ({ ...p, subscriptionPlan: e.target.value }))}
                placeholder="e.g. Enterprise"
                className="w-full text-sm bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-500 transition-colors py-0.5"
              />
            </DrawerField>
            <DrawerField label="Health Score">
              <span className={cn("font-semibold", selected.clientHealthScore >= 80 ? "text-green-600" : selected.clientHealthScore >= 60 ? "text-amber-500" : "text-red-500")}>
                {selected.clientHealthScore} / 100
              </span>
            </DrawerField>
            <DrawerField label="Account Manager">
              {selected.accountMgr ? (
                <div className="flex items-center gap-2">
                  <Avatar name={selected.accountMgr.fullName} src={selected.accountMgr.profilePhotoUrl} size="xs" />
                  <span className="text-sm">{selected.accountMgr.fullName}</span>
                </div>
              ) : <span className="text-muted-foreground/40 text-sm">—</span>}
            </DrawerField>
            <DrawerField label="Contract End">
              <span className="text-sm text-muted-foreground">{formatDate(selected.contractEndDate)}</span>
            </DrawerField>

            <DrawerSection title="Primary Contact" />
            <DrawerField label="Name">
              <input type="text" value={editValues.primaryContactName as string} onChange={(e) => setEditValues((p) => ({ ...p, primaryContactName: e.target.value }))}
                placeholder="Contact name" className="w-full text-sm bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-500 transition-colors py-0.5" />
            </DrawerField>
            <DrawerField label="Email">
              <input type="email" value={editValues.primaryContactEmail as string} onChange={(e) => setEditValues((p) => ({ ...p, primaryContactEmail: e.target.value }))}
                placeholder="email@company.com" className="w-full text-sm bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-500 transition-colors py-0.5" />
            </DrawerField>
            <DrawerField label="Phone">
              <input type="text" value={editValues.primaryContactPhone as string} onChange={(e) => setEditValues((p) => ({ ...p, primaryContactPhone: e.target.value }))}
                placeholder="+63..." className="w-full text-sm bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-500 transition-colors py-0.5" />
            </DrawerField>

            <DrawerSection title="Notes" />
            <DrawerField label="Notes">
              <textarea value={editValues.notes as string} onChange={(e) => setEditValues((p) => ({ ...p, notes: e.target.value }))}
                rows={3} placeholder="Add notes..."
                className="w-full text-sm bg-transparent focus:outline-none border border-transparent hover:border-border focus:border-blue-500 rounded transition-colors resize-none" />
            </DrawerField>

            {/* Custom fields */}
            {(customFields.length > 0 || canManage) && (
              <>
                <DrawerSection title="Custom Properties" />
                {customFields.map((cf) => {
                  const existing = selectedVals.find((v) => v.fieldId === cf.id);
                  return (
                    <DrawerField key={cf.id} label={cf.label}>
                      <FieldValueEditor
                        field={cf}
                        value={existing?.value}
                        onChange={(val) => handleCustomFieldSave(cf.id, val)}
                      />
                    </DrawerField>
                  );
                })}
                {customFields.length === 0 && (
                  <div className="px-6 py-3 text-xs text-muted-foreground">
                    No custom properties yet. Use "+ Add field" in the table header to add one.
                  </div>
                )}
              </>
            )}
          </>
        )}
      </Drawer>
    </div>
  );
}
