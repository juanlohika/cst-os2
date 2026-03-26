"use client";

import { useState, useEffect, useCallback } from "react";
import { Search, Plus, Calendar, Edit2, X, Loader2, UserPlus, Users } from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerField, DrawerSection } from "@/components/ui/drawer";
import { cn, formatDate } from "@/lib/utils";
import { Pagination } from "@/components/ui/pagination";

// ── Types ──────────────────────────────────────────────────────────────────────

interface Meeting {
  id: string;
  title: string;
  meetingType: string;
  meetingDate: string;
  status: string;
  aiSummary: string | null;
  actionItems: any;
  decisions: any;
  requirements: any;
  participants: any[] | null;
  recordingUrl: string | null;
  transcriptRaw: string | null;
  client: { id: string; companyName: string };
  project: { id: string; projectName: string } | null;
  createdBy: { id: string; fullName: string } | null;
  meetingTasks?: MeetingTask[];
}

interface MeetingTask {
  id: string;
  title: string;
  status: string;
  assignedTo: { id: string; fullName: string } | null;
}

interface ClientOption  { id: string; companyName: string }
interface ProjectOption { id: string; projectName: string }
interface UserOption    { id: string; fullName: string; role: string }
interface ContactOption {
  id: string; fullName: string; position: string | null;
  email: string | null; contactType: string; isPrimary: boolean;
}

// ── Form state shape ───────────────────────────────────────────────────────────

interface MeetingFormState {
  title: string;
  clientId: string;
  projectId: string;
  meetingType: string;
  meetingDate: string;
  status: string;
  recordingUrl: string;
  attendeeIds: string[];         // internal team user IDs → tasks created
  externalContactIds: string[];  // client contact IDs → stored in participants
}

const EMPTY_FORM: MeetingFormState = {
  title: "", clientId: "", projectId: "", meetingType: "kickoff",
  meetingDate: "", status: "scheduled", recordingUrl: "",
  attendeeIds: [], externalContactIds: [],
};

// ── Constants ──────────────────────────────────────────────────────────────────

const MEETING_TYPE_LABELS: Record<string, string> = {
  kickoff: "Kickoff", fit_gap: "Fit-Gap", courtesy_call: "Courtesy Call",
  uat_walkthrough: "UAT Walkthrough", training: "Training", internal: "Internal",
  escalation: "Escalation", go_live_review: "Go-Live Review",
  hypercare_review: "Hypercare Review", external: "External",
};

const MEETING_STATUS_LABELS: Record<string, string> = {
  scheduled: "Scheduled", completed: "Completed", cancelled: "Cancelled", no_show: "No Show",
};

const MEETING_STATUS_COLORS: Record<string, string> = {
  scheduled:  "text-blue-600  bg-blue-50  border-blue-200",
  completed:  "text-green-600 bg-green-50 border-green-200",
  cancelled:  "text-gray-500  bg-gray-50  border-gray-200",
  no_show:    "text-red-600   bg-red-50   border-red-200",
};

const CONTACT_TYPE_LABELS: Record<string, string> = {
  decision_maker: "Decision Maker", admin: "Admin", influencer: "Influencer",
  end_user_lead: "End User Lead", it_contact: "IT Contact", executive_sponsor: "Executive Sponsor",
};

// ── Meeting Form Modal ─────────────────────────────────────────────────────────
// Shared for both Create and Edit

interface MeetingFormModalProps {
  mode: "create" | "edit";
  initial: MeetingFormState;
  clients: ClientOption[];
  users: UserOption[];
  onClose: () => void;
  onSaved: (meeting: Meeting) => void;
  token: string;
  editId?: string;
}

function MeetingFormModal({ mode, initial, clients, users, onClose, onSaved, token, editId }: MeetingFormModalProps) {
  const { toast } = useToast();
  const [form, setForm] = useState<MeetingFormState>(initial);
  const [saving, setSaving] = useState(false);

  // Project options filtered by client
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);

  // Client contacts (external attendees)
  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);

  // Load projects + contacts when clientId changes
  useEffect(() => {
    if (!form.clientId) { setProjects([]); setContacts([]); return; }
    setLoadingProjects(true);
    api.get<{ data: ProjectOption[] }>(`/projects?clientId=${form.clientId}&limit=100`, token)
      .then((r) => setProjects(r?.data ?? []))
      .catch(() => {})
      .finally(() => setLoadingProjects(false));

    setLoadingContacts(true);
    api.get<any[]>(`/clients/${form.clientId}/contacts`, token)
      .then((r) => setContacts(Array.isArray(r) ? r : (r as any)?.data ?? []))
      .catch(() => {})
      .finally(() => setLoadingContacts(false));
  }, [form.clientId, token]);

  function setF<K extends keyof MeetingFormState>(key: K, val: MeetingFormState[K]) {
    setForm((p) => ({ ...p, [key]: val }));
  }

  function toggleId(key: "attendeeIds" | "externalContactIds", id: string) {
    setForm((p) => ({
      ...p,
      [key]: p[key].includes(id) ? p[key].filter((x) => x !== id) : [...p[key], id],
    }));
  }

  async function handleSave() {
    if (!form.title.trim() || !form.clientId || !form.meetingDate) {
      toast("Title, client, and date are required", "error");
      return;
    }
    setSaving(true);
    try {
      // Build participants list: selected external contacts as { contactId, fullName, position }
      const externalParticipants = form.externalContactIds.map((cid) => {
        const c = contacts.find((x) => x.id === cid);
        return { contactId: cid, fullName: c?.fullName ?? cid, position: c?.position ?? null, type: "external" };
      });

      const payload: Record<string, any> = {
        title: form.title.trim(),
        clientId: form.clientId,
        projectId: form.projectId || undefined,
        meetingType: form.meetingType,
        meetingDate: form.meetingDate,
        recordingUrl: form.recordingUrl || undefined,
        participants: externalParticipants.length > 0 ? externalParticipants : undefined,
      };

      if (mode === "edit") {
        payload.status = form.status;
      }

      // attendeeIds only on create (tasks are created on initial save)
      if (mode === "create" && form.attendeeIds.length > 0) {
        payload.attendeeIds = form.attendeeIds;
      }

      let saved: Meeting;
      if (mode === "create") {
        saved = await api.post<Meeting>("/meetings", payload, token);
      } else {
        saved = await api.patch<Meeting>(`/meetings/${editId}`, payload, token);
      }

      toast(mode === "create" ? "Meeting created" : "Meeting updated", "success");
      onSaved(saved);
    } catch (err: any) {
      toast(err?.message ?? "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  const isEdit = mode === "edit";

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-modal w-full max-w-lg flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0">
          <h2 className="text-sm font-semibold">{isEdit ? "Edit Meeting" : "New Meeting"}</h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100">
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 px-5 py-4 flex flex-col gap-4">

          {/* Title */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Title *</label>
            <input
              autoFocus
              value={form.title}
              onChange={(e) => setF("title", e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSave()}
              placeholder="e.g. Kickoff Meeting with Acme"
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
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Project {loadingProjects && <Loader2 className="w-3 h-3 animate-spin inline ml-1" />}
              </label>
              <select
                value={form.projectId}
                onChange={(e) => setF("projectId", e.target.value)}
                disabled={!form.clientId}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
              >
                <option value="">None</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.projectName}</option>)}
              </select>
            </div>
          </div>

          {/* Type + Date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Type *</label>
              <select
                value={form.meetingType}
                onChange={(e) => setF("meetingType", e.target.value)}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
              >
                {Object.entries(MEETING_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Date & Time *</label>
              <input
                type="datetime-local"
                value={form.meetingDate}
                onChange={(e) => setF("meetingDate", e.target.value)}
                className="w-full h-8 px-2 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
          </div>

          {/* Status (edit only) + Recording URL */}
          <div className="grid grid-cols-2 gap-3">
            {isEdit && (
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setF("status", e.target.value)}
                  className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  {Object.entries(MEETING_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            )}
            <div className={isEdit ? "" : "col-span-2"}>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Recording URL</label>
              <input
                type="url"
                value={form.recordingUrl}
                onChange={(e) => setF("recordingUrl", e.target.value)}
                placeholder="https://..."
                className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
          </div>

          {/* ── Internal Attendees (team) — create only, tasks created per attendee ── */}
          {!isEdit && (
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                <span className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" strokeWidth={2} />
                  Internal Attendees
                  <span className="font-normal text-muted-foreground/70 ml-1">· creates a task for each</span>
                </span>
              </label>
              <div className="max-h-32 overflow-y-auto border border-input rounded bg-white divide-y divide-border">
                {users.map((u) => (
                  <label key={u.id} className="flex items-center gap-2.5 px-3 py-2 hover:bg-gray-50 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={form.attendeeIds.includes(u.id)}
                      onChange={() => toggleId("attendeeIds", u.id)}
                      className="rounded flex-shrink-0"
                    />
                    <span className="text-sm text-foreground flex-1 truncate">{u.fullName}</span>
                    <span className="text-[10px] text-muted-foreground capitalize flex-shrink-0">{u.role}</span>
                  </label>
                ))}
              </div>
              {form.attendeeIds.length > 0 && (
                <p className="text-[10px] text-blue-600 mt-1">
                  {form.attendeeIds.length} selected · tasks will be auto-created
                </p>
              )}
            </div>
          )}

          {/* ── External Attendees (client contacts) ── */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              <span className="flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5" strokeWidth={2} />
                External Attendees
                <span className="font-normal text-muted-foreground/70 ml-1">· client contacts</span>
              </span>
            </label>
            {!form.clientId ? (
              <p className="text-xs text-muted-foreground italic py-2 px-3 border border-input rounded bg-gray-50">
                Select a client first to see contacts
              </p>
            ) : loadingContacts ? (
              <div className="flex items-center gap-2 py-2 px-3 border border-input rounded bg-gray-50">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Loading contacts...</span>
              </div>
            ) : contacts.length === 0 ? (
              <p className="text-xs text-muted-foreground italic py-2 px-3 border border-input rounded bg-gray-50">
                No contacts on file for this client
              </p>
            ) : (
              <div className="max-h-36 overflow-y-auto border border-input rounded bg-white divide-y divide-border">
                {contacts.map((c) => (
                  <label key={c.id} className="flex items-center gap-2.5 px-3 py-2 hover:bg-gray-50 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={form.externalContactIds.includes(c.id)}
                      onChange={() => toggleId("externalContactIds", c.id)}
                      className="rounded flex-shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-foreground truncate">
                        {c.fullName}
                        {c.isPrimary && (
                          <span className="ml-1.5 text-[9px] bg-amber-100 text-amber-700 px-1 py-0.5 rounded font-medium">PRIMARY</span>
                        )}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {c.position && `${c.position} · `}{CONTACT_TYPE_LABELS[c.contactType] ?? c.contactType}
                      </p>
                    </div>
                    {c.email && (
                      <span className="text-[10px] text-muted-foreground flex-shrink-0 truncate max-w-24">{c.email}</span>
                    )}
                  </label>
                ))}
              </div>
            )}
            {form.externalContactIds.length > 0 && (
              <p className="text-[10px] text-green-700 mt-1">
                {form.externalContactIds.length} external attendee{form.externalContactIds.length > 1 ? "s" : ""} selected
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-border flex-shrink-0">
          <button onClick={onClose} className="h-8 px-4 text-xs rounded border border-input hover:bg-gray-50">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !form.title.trim() || !form.clientId || !form.meetingDate}
            className="h-8 px-4 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5"
          >
            {saving && <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2} />}
            {isEdit ? "Save Changes" : "Create Meeting"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function MeetingsPage() {
  const { token, user } = useAuth();
  const { toast } = useToast();

  const [meetings, setMeetings]   = useState<Meeting[]>([]);
  const [total, setTotal]         = useState(0);
  const [loading, setLoading]     = useState(true);
  const [search, setSearch]       = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter]     = useState("");
  const PAGE_SIZE = 25;
  const [page, setPage] = useState(1);

  // Detail drawer
  const [selected, setSelected]     = useState<Meeting | null>(null);
  const [activeDetailTab, setActiveDetailTab] = useState<"summary" | "action_items" | "decisions" | "requirements">("summary");

  // Modal state
  const [modal, setModal] = useState<{ mode: "create" | "edit"; initial: MeetingFormState; editId?: string } | null>(null);

  // Shared dropdown data
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [users, setUsers]     = useState<UserOption[]>([]);
  const [dropsLoaded, setDropsLoaded] = useState(false);

  // ── Fetch meetings ──────────────────────────────────────────────────────────

  const fetchMeetings = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), page: String(page) });
      if (search)       params.set("search",      search);
      if (statusFilter) params.set("status",       statusFilter);
      if (typeFilter)   params.set("meetingType",  typeFilter);
      const res = await api.get<{ data: Meeting[]; meta: any }>(`/meetings?${params}`, token ?? undefined);
      setMeetings(res.data ?? []);
      setTotal(res.meta?.total ?? 0);
    } catch (err: any) {
      toast(err?.message ?? "Failed to load meetings", "error");
    } finally {
      setLoading(false);
    }
  }, [token, search, statusFilter, typeFilter, page, toast]);

  useEffect(() => {
    const t = setTimeout(fetchMeetings, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [fetchMeetings]);

  useEffect(() => { setPage(1); }, [search, statusFilter, typeFilter]);

  // ── Load shared dropdowns ───────────────────────────────────────────────────

  async function ensureDropdowns() {
    if (dropsLoaded || !token) return;
    try {
      const [c, u] = await Promise.all([
        api.get<{ data: ClientOption[] }>("/clients?limit=200", token),
        api.get<{ data: UserOption[] }>("/users?limit=200", token),
      ]);
      setClients(c?.data ?? []);
      setUsers(u?.data ?? []);
      setDropsLoaded(true);
    } catch { /* silent */ }
  }

  // ── Open create modal ───────────────────────────────────────────────────────

  function openCreate() {
    ensureDropdowns();
    setModal({ mode: "create", initial: EMPTY_FORM });
  }

  // ── Open edit modal ─────────────────────────────────────────────────────────

  function openEdit(m: Meeting) {
    ensureDropdowns();

    // Reconstruct externalContactIds from participants JSON
    const existingExternal: string[] = [];
    if (Array.isArray(m.participants)) {
      m.participants.forEach((p: any) => {
        if (p?.contactId) existingExternal.push(p.contactId);
      });
    }

    const initial: MeetingFormState = {
      title:              m.title,
      clientId:           m.client.id,
      projectId:          m.project?.id ?? "",
      meetingType:        m.meetingType,
      meetingDate:        m.meetingDate ? toDatetimeLocal(m.meetingDate) : "",
      status:             m.status,
      recordingUrl:       m.recordingUrl ?? "",
      attendeeIds:        [],   // tasks already created; not editable here
      externalContactIds: existingExternal,
    };
    setModal({ mode: "edit", initial, editId: m.id });
  }

  // ── Handle modal save ───────────────────────────────────────────────────────

  function handleSaved(saved: Meeting) {
    setModal(null);
    // Update list
    setMeetings((prev) => {
      const exists = prev.find((m) => m.id === saved.id);
      return exists
        ? prev.map((m) => (m.id === saved.id ? saved : m))
        : [saved, ...prev];
    });
    // Update drawer if open
    if (selected?.id === saved.id) setSelected(saved);
  }

  // ── Mark completed ──────────────────────────────────────────────────────────

  async function markCompleted(id: string) {
    if (!token) return;
    try {
      const updated = await api.patch<Meeting>(`/meetings/${id}`, { status: "completed" }, token);
      toast("Marked as completed", "success");
      handleSaved(updated);
    } catch (err: any) {
      toast(err?.message ?? "Failed to update", "error");
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full">
      {/* Filter bar */}
      <div className="filter-bar gap-2">
        <span className="text-sm font-semibold text-foreground">Meetings</span>
        <span className="text-xs text-muted-foreground">({total})</span>

        <div className="relative ml-3">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" strokeWidth={2} />
          <input
            type="text" placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)}
            className="pl-8 pr-3 h-7 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-44"
          />
        </div>

        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          className="h-7 text-sm border border-input rounded bg-white px-2 focus:outline-none focus:ring-1 focus:ring-ring">
          <option value="">All Status</option>
          {Object.entries(MEETING_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>

        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}
          className="h-7 text-sm border border-input rounded bg-white px-2 focus:outline-none focus:ring-1 focus:ring-ring">
          <option value="">All Types</option>
          {Object.entries(MEETING_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>

        {user && (
          <Button variant="primary" size="sm" className="ml-auto" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5 mr-1" strokeWidth={2} /> New Meeting
          </Button>
        )}
      </div>

      {/* Table */}
      <div className="flex-1 min-h-0 overflow-auto bg-white">
        {loading ? (
          <div className="flex items-center justify-center h-32 text-sm text-muted-foreground">Loading...</div>
        ) : meetings.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 h-40">
            <Calendar className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
            <p className="text-sm text-muted-foreground">No meetings yet. Click "+ New Meeting" to schedule one.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-border sticky top-0 z-10">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Meeting</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Client</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Type</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Date</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Attendees</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">AI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {meetings.map((m) => {
                const extCount = Array.isArray(m.participants) ? m.participants.filter((p: any) => p?.type === "external").length : 0;
                const intCount = m.meetingTasks?.length ?? 0;
                return (
                  <tr key={m.id}
                    onClick={() => { setSelected(m); setActiveDetailTab("summary"); }}
                    className="hover:bg-gray-50 transition-colors cursor-pointer">
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{m.title}</div>
                      {m.project && <div className="text-xs text-muted-foreground">{m.project.projectName}</div>}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{m.client.companyName}</td>
                    <td className="px-4 py-3 text-muted-foreground">{MEETING_TYPE_LABELS[m.meetingType] ?? m.meetingType}</td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDate(m.meetingDate)}</td>
                    <td className="px-4 py-3">
                      {(intCount > 0 || extCount > 0) ? (
                        <div className="flex flex-col gap-0.5">
                          {intCount > 0 && <span className="text-xs text-blue-600">{intCount} internal</span>}
                          {extCount > 0 && <span className="text-xs text-green-600">{extCount} external</span>}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground/40">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", MEETING_STATUS_COLORS[m.status] ?? "bg-gray-50 border-gray-200 text-gray-600")}>
                        {MEETING_STATUS_LABELS[m.status] ?? m.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {m.aiSummary
                        ? <span className="text-xs text-blue-600 font-medium">✓ Summary</span>
                        : <span className="text-xs text-muted-foreground/40">—</span>}
                    </td>
                  </tr>
                );
              })}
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
        subtitle={selected ? `${selected.client.companyName} · ${MEETING_TYPE_LABELS[selected.meetingType] ?? selected.meetingType} · ${formatDate(selected.meetingDate)}` : ""}
        footer={
          <>
            {selected?.status === "scheduled" && (
              <Button variant="outline" size="sm" onClick={() => selected && markCompleted(selected.id)}>
                Mark Completed
              </Button>
            )}
            <Button
              variant="outline" size="sm"
              onClick={() => selected && openEdit(selected)}
              className="flex items-center gap-1"
            >
              <Edit2 className="w-3.5 h-3.5" strokeWidth={2} /> Edit
            </Button>
            <button onClick={() => setSelected(null)} className="h-8 px-3 text-sm rounded border border-input hover:bg-gray-50 transition-colors ml-auto">
              Close
            </button>
          </>
        }
      >
        {selected && (
          <>
            <DrawerSection title="Details" />
            <DrawerField label="Client">{selected.client.companyName}</DrawerField>
            {selected.project && <DrawerField label="Project">{selected.project.projectName}</DrawerField>}
            <DrawerField label="Type">{MEETING_TYPE_LABELS[selected.meetingType] ?? selected.meetingType}</DrawerField>
            <DrawerField label="Date">{formatDate(selected.meetingDate)}</DrawerField>
            <DrawerField label="Status">
              <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", MEETING_STATUS_COLORS[selected.status])}>
                {MEETING_STATUS_LABELS[selected.status] ?? selected.status}
              </span>
            </DrawerField>
            {selected.recordingUrl && (
              <DrawerField label="Recording">
                <a href={selected.recordingUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline text-sm truncate">
                  View Recording
                </a>
              </DrawerField>
            )}
            {selected.createdBy && <DrawerField label="Created By">{selected.createdBy.fullName}</DrawerField>}

            {/* Internal attendee tasks */}
            {selected.meetingTasks && selected.meetingTasks.length > 0 && (
              <>
                <DrawerSection title={`Internal Attendees (${selected.meetingTasks.length})`} />
                <div className="px-6 flex flex-col gap-1.5 mb-2">
                  {selected.meetingTasks.map((task) => (
                    <div key={task.id} className="flex items-center gap-2.5 py-1.5 px-3 bg-gray-50 rounded border border-border text-xs">
                      <span className={cn(
                        "w-1.5 h-1.5 rounded-full flex-shrink-0",
                        task.status === "done" ? "bg-green-500" :
                        task.status === "cancelled" ? "bg-gray-300" :
                        task.status === "in_progress" ? "bg-blue-500" : "bg-gray-400",
                      )} />
                      <span className={cn("flex-1 truncate", task.status === "done" ? "line-through text-muted-foreground" : "text-foreground")}>
                        {task.assignedTo?.fullName ?? "Unassigned"}
                      </span>
                      <span className={cn(
                        "text-[10px] px-1.5 py-0.5 rounded border font-medium",
                        task.status === "done"      ? "bg-green-50 text-green-700 border-green-200" :
                        task.status === "cancelled" ? "bg-gray-50 text-gray-400 border-gray-200" :
                                                      "bg-blue-50 text-blue-700 border-blue-200",
                      )}>
                        {task.status.replace(/_/g, " ")}
                      </span>
                    </div>
                  ))}
                  {selected.meetingTasks.every((t) => t.status === "done") && (
                    <p className="text-xs text-green-600 font-medium mt-1">All attendees marked done ✓</p>
                  )}
                </div>
              </>
            )}

            {/* External attendees */}
            {Array.isArray(selected.participants) && selected.participants.some((p: any) => p?.type === "external") && (
              <>
                <DrawerSection title="External Attendees" />
                <div className="px-6 flex flex-col gap-1.5 mb-2">
                  {selected.participants.filter((p: any) => p?.type === "external").map((p: any, i: number) => (
                    <div key={p.contactId ?? i} className="flex items-center gap-2.5 py-1.5 px-3 bg-green-50 rounded border border-green-200 text-xs">
                      <UserPlus className="w-3.5 h-3.5 text-green-600 flex-shrink-0" strokeWidth={2} />
                      <span className="flex-1 text-foreground truncate">{p.fullName}</span>
                      {p.position && <span className="text-muted-foreground truncate">{p.position}</span>}
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* AI Output */}
            <DrawerSection title="AI Output" />
            <div className="flex border-b border-border mx-6 mb-3 gap-0">
              {[
                { key: "summary",      label: "Summary" },
                { key: "action_items", label: "Action Items" },
                { key: "decisions",    label: "Decisions" },
                { key: "requirements", label: "Requirements" },
              ].map(({ key, label }) => (
                <button key={key} onClick={() => setActiveDetailTab(key as any)}
                  className={cn("px-3 py-2 text-xs font-medium border-b-2 -mb-px transition-colors",
                    activeDetailTab === key ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
                  {label}
                </button>
              ))}
            </div>
            <div className="px-6">
              {activeDetailTab === "summary" && (
                selected.aiSummary
                  ? <p className="text-sm text-muted-foreground whitespace-pre-wrap">{selected.aiSummary}</p>
                  : <EmptyAiSection label="AI summary will appear here after processing the transcript." />
              )}
              {activeDetailTab === "action_items"  && <AiJsonList items={selected.actionItems}  label="action items" />}
              {activeDetailTab === "decisions"      && <AiJsonList items={selected.decisions}    label="decisions" />}
              {activeDetailTab === "requirements"   && <AiJsonList items={selected.requirements} label="requirements" />}
            </div>
          </>
        )}
      </Drawer>

      {/* Create / Edit Modal */}
      {modal && token && (
        <MeetingFormModal
          mode={modal.mode}
          initial={modal.initial}
          clients={clients}
          users={users}
          token={token}
          editId={modal.editId}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function toDatetimeLocal(iso: string): string {
  // Convert ISO datetime to "YYYY-MM-DDTHH:mm" for datetime-local input
  try {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return "";
  }
}

function EmptyAiSection({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-4 text-center">
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function AiJsonList({ items, label }: { items: any; label: string }) {
  if (!items) return <EmptyAiSection label={`No ${label} extracted yet.`} />;
  const list: { text?: string; description?: string; owner?: string }[] =
    Array.isArray(items) ? items : typeof items === "object" ? Object.values(items) : [];
  if (list.length === 0) return <EmptyAiSection label={`No ${label} extracted yet.`} />;
  return (
    <ul className="space-y-2">
      {list.map((item, i) => (
        <li key={i} className="flex items-start gap-2 text-sm">
          <span className="text-blue-500 mt-0.5 flex-shrink-0">•</span>
          <div>
            <span className="text-foreground">{item.text ?? item.description ?? JSON.stringify(item)}</span>
            {item.owner && <span className="text-xs text-muted-foreground ml-2">→ {item.owner}</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}
