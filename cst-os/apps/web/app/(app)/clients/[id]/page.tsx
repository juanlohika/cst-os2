"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Edit2, Check, X, Mail, Phone, User, MapPin, Calendar, FileText, Layers, Plus, Pencil, Trash2, Star, Building2, ChevronDown, ChevronRight, Download, MessageSquare, Lightbulb, AlertCircle, Activity, ClipboardList, BarChart2, Sparkles } from "lucide-react";
import { TasksTable } from "@/components/tasks";
import type { Task } from "@/components/tasks";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn, formatDate, STATUS_COLORS } from "@/lib/utils";

// ── Types ──────────────────────────────────────────────────────────────────────

interface Contact {
  id: string;
  clientId: string;
  fullName: string;
  position: string | null;
  department: string | null;
  email: string | null;
  mobile: string | null;
  contactType: string;
  isPrimary: boolean;
  isActive: boolean;
  source: string | null;
}

interface ProjectSummary {
  id: string;
  projectName: string;
  status: string;
  phase: string;
  assignedPmId: string | null;
}

interface ClientDetail {
  id: string;
  companyName: string;
  industry: string | null;
  companySize: string | null;
  segment: string | null;
  tier: string | null;
  subscriptionPlan: string | null;
  contractStartDate: string | null;
  contractEndDate: string | null;
  status: string;
  lifecycleStage: string | null;
  clientHealthScore: number;
  primaryContactName: string | null;
  primaryContactEmail: string | null;
  primaryContactPhone: string | null;
  notes: string | null;
  tags: string[];
  parentClientId: string | null;
  parentClient: { id: string; companyName: string } | null;
  childClients: { id: string; companyName: string; status: string; lifecycleStage: string | null }[];
  accountMgr: { id: string; fullName: string; email: string; profilePhotoUrl?: string | null } | null;
  teamMembers: { user: { id: string; fullName: string; role: string; profilePhotoUrl?: string | null } }[];
  contacts: Contact[];
  projects: ProjectSummary[];
  _count: { projects: number; contacts: number; meetings: number; rfas: number; csatSurveys: number };
}

// ── Additional types ──────────────────────────────────────────────────────────

interface MeetingSummary {
  id: string;
  title: string;
  meetingType: string;
  meetingDate: string;
  status: string;
  project: { id: string; projectName: string } | null;
}

interface BrdSummary {
  id: string;
  title: string;
  version: string;
  status: string;
  createdAt: string;
  project: { id: string; projectName: string } | null;
}

interface RfaSummary {
  id: string;
  title: string;
  requestType: string;
  priority: string;
  status: string;
  createdAt: string;
  project: { id: string; projectName: string } | null;
}

// ── Constants ──────────────────────────────────────────────────────────────────

const TABS = [
  "Overview", "Projects", "Contacts", "KYC",
  "Courtesy Calls", "CSAT", "Meetings", "BRDs",
  "RFAs", "Tasks", "Documents", "Communications",
  "Learnings", "Hypercare", "Activity", "Closure",
] as const;
type Tab = typeof TABS[number];

const SEGMENT_LABELS: Record<string, string> = {
  smb: "SMB", mid_market: "Mid-Market", enterprise: "Enterprise", strategic: "Strategic",
};
const STATUS_LABELS: Record<string, string> = {
  prospect: "Prospect", onboarding: "Onboarding", active: "Active", at_risk: "At Risk", churned: "Churned",
};
const LIFECYCLE_LABELS: Record<string, string> = {
  prospect: "Prospect", qualified: "Qualified", proposal: "Proposal",
  negotiation: "Negotiation", won: "Won", onboarding: "Onboarding",
  active: "Active", hypercare: "Hypercare", at_risk: "At Risk",
  churned: "Churned", inactive: "Inactive",
};
const PHASE_LABELS: Record<string, string> = {
  discovery: "Discovery", analysis: "Analysis", development: "Development",
  uat: "UAT", go_live: "Go-Live", hypercare: "Hypercare",
  completed: "Completed", turnover_to_maintenance: "Maintenance",
};

// ── Page ───────────────────────────────────────────────────────────────────────

export default function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { token, user } = useAuth();
  const { toast } = useToast();

  const [client, setClient] = useState<ClientDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("Overview");
  const [editing, setEditing] = useState(false);
  const [editValues, setEditValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Related data for tabs
  const [meetings, setMeetings] = useState<MeetingSummary[]>([]);
  const [brds, setBrds] = useState<BrdSummary[]>([]);
  const [rfas, setRfas] = useState<RfaSummary[]>([]);
  const [clientTasks, setClientTasks] = useState<Task[]>([]);
  const [tabLoading, setTabLoading] = useState(false);

  const canEdit = user?.role === "super_admin" || user?.role === "manager" || user?.role === "supervisor";

  function fetchClient() {
    if (!token || !id) return;
    setLoading(true);
    api.get<ClientDetail>(`/clients/${id}`, token ?? undefined)
      .then(setClient)
      .catch((err: any) => toast(err?.message ?? "Failed to load client", "error"))
      .finally(() => setLoading(false));
  }

  useEffect(() => { fetchClient(); }, [token, id]);

  useEffect(() => {
    if (!token || !id) return;
    if (activeTab === "Meetings" && meetings.length === 0) {
      setTabLoading(true);
      api.get<any>(`/meetings?clientId=${id}`, token)
        .then(r => setMeetings(r.data ?? []))
        .catch(() => {})
        .finally(() => setTabLoading(false));
    } else if (activeTab === "BRDs" && brds.length === 0) {
      setTabLoading(true);
      api.get<any>(`/brds?clientId=${id}`, token)
        .then(r => setBrds(r.data ?? []))
        .catch(() => {})
        .finally(() => setTabLoading(false));
    } else if (activeTab === "RFAs" && rfas.length === 0) {
      setTabLoading(true);
      api.get<any>(`/rfas?clientId=${id}`, token)
        .then(r => setRfas(r.data ?? []))
        .catch(() => {})
        .finally(() => setTabLoading(false));
    } else if (activeTab === "Tasks" && clientTasks.length === 0) {
      setTabLoading(true);
      // Load all tasks across all projects for this client
      api.get<any>(`/tasks?clientId=${id}&limit=200`, token)
        .then(r => setClientTasks((r.data ?? []).map((t: any) => ({ ...t, subtasks: t.subtasks ?? [] }))))
        .catch(() => {})
        .finally(() => setTabLoading(false));
    }
  }, [token, id, activeTab]);

  function startEdit() {
    if (!client) return;
    setEditValues({
      companyName: client.companyName,
      industry: client.industry ?? "",
      companySize: client.companySize ?? "",
      segment: client.segment ?? "",
      tier: client.tier ?? "",
      status: client.status,
      subscriptionPlan: client.subscriptionPlan ?? "",
      lifecycleStage: client.lifecycleStage ?? "",
      parentClientId: client.parentClientId ?? "",
      primaryContactName: client.primaryContactName ?? "",
      primaryContactEmail: client.primaryContactEmail ?? "",
      primaryContactPhone: client.primaryContactPhone ?? "",
      notes: client.notes ?? "",
    });
    setEditing(true);
  }

  async function handleSave() {
    if (!token || !client) return;
    setSaving(true);
    try {
      await api.patch(`/clients/${client.id}`, {
        companyName: editValues.companyName || undefined,
        industry: editValues.industry || undefined,
        companySize: editValues.companySize || undefined,
        segment: editValues.segment || undefined,
        tier: editValues.tier || undefined,
        status: editValues.status || undefined,
        subscriptionPlan: editValues.subscriptionPlan || undefined,
        lifecycleStage: editValues.lifecycleStage || undefined,
        parentClientId: editValues.parentClientId || undefined,
        primaryContactName: editValues.primaryContactName || undefined,
        primaryContactEmail: editValues.primaryContactEmail || undefined,
        primaryContactPhone: editValues.primaryContactPhone || undefined,
        notes: editValues.notes || undefined,
      }, token);
      setEditing(false);
      toast("Client saved", "success");
      fetchClient();
    } catch (err: any) {
      toast(err?.message ?? "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <span className="text-sm text-muted-foreground">Loading...</span>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <span className="text-sm text-muted-foreground">Client not found</span>
        <Button variant="outline" size="sm" onClick={() => router.push("/clients")}>Back to Clients</Button>
      </div>
    );
  }

  const healthColor = client.clientHealthScore >= 80 ? "text-green-600" : client.clientHealthScore >= 60 ? "text-amber-500" : "text-red-500";
  const healthBg = client.clientHealthScore >= 80 ? "bg-green-50 border-green-200" : client.clientHealthScore >= 60 ? "bg-amber-50 border-amber-200" : "bg-red-50 border-red-200";

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="border-b border-border bg-white px-6 py-4 flex-shrink-0">
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
          <Link href="/clients" className="hover:text-foreground flex items-center gap-1">
            <ArrowLeft className="w-3 h-3" strokeWidth={2} />
            Clients
          </Link>
          <span>/</span>
          <span className="text-foreground font-medium">{client.companyName}</span>
        </div>

        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            {editing ? (
              <input
                value={editValues.companyName}
                onChange={(e) => setEditValues((p) => ({ ...p, companyName: e.target.value }))}
                className="text-xl font-bold border-b-2 border-blue-500 bg-transparent focus:outline-none w-80"
                autoFocus
              />
            ) : (
              <h1 className="text-xl font-bold text-foreground">{client.companyName}</h1>
            )}
            <div className="flex items-center gap-2 flex-wrap">
              {client.industry && <span className="text-sm text-muted-foreground">{client.industry}</span>}
              {client.segment && (
                <span className="text-xs text-muted-foreground bg-gray-100 px-2 py-0.5 rounded-full">
                  {SEGMENT_LABELS[client.segment] ?? client.segment}
                </span>
              )}
              {client.tier && <TierBadge tier={client.tier} />}
              {client.parentClient && (
                <Link href={`/clients/${client.parentClient.id}`} className="text-xs text-blue-600 hover:underline flex items-center gap-0.5">
                  <Building2 className="w-3 h-3" strokeWidth={2} />
                  {client.parentClient.companyName}
                </Link>
              )}
              <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", STATUS_COLORS[client.status])}>
                {STATUS_LABELS[client.status] ?? client.status}
              </span>
              <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-semibold", healthBg, healthColor)}>
                Health {client.clientHealthScore}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {editing ? (
              <>
                <button onClick={() => setEditing(false)} className="flex items-center gap-1 h-8 px-3 text-sm rounded border border-input hover:bg-gray-50 transition-colors">
                  <X className="w-3.5 h-3.5" strokeWidth={2} /> Cancel
                </button>
                <Button variant="primary" size="sm" loading={saving} onClick={handleSave}>
                  <Check className="w-3.5 h-3.5 mr-1" strokeWidth={2} /> Save
                </Button>
              </>
            ) : canEdit ? (
              <button onClick={startEdit} className="flex items-center gap-1 h-8 px-3 text-sm rounded border border-input hover:bg-gray-50 transition-colors">
                <Edit2 className="w-3.5 h-3.5" strokeWidth={2} /> Edit
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Stats bar */}
      <div className="border-b border-border bg-white px-6 py-2 flex gap-6 flex-shrink-0">
        <StatItem label="Projects" value={client._count.projects} />
        <StatItem label="Contacts" value={client._count.contacts} />
        <StatItem label="Meetings" value={client._count.meetings} />
        <StatItem label="RFAs" value={client._count.rfas} />
        <StatItem label="CSAT" value={client._count.csatSurveys} />
      </div>

      {/* Tabs */}
      <div className="border-b border-border bg-white px-6 flex gap-0 flex-shrink-0 overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              "px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap",
              activeTab === tab
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-gray-300",
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === "Overview" && (
          <OverviewTab client={client} editing={editing} editValues={editValues} setEditValues={setEditValues} token={token} />
        )}
        {activeTab === "Projects" && <ProjectsTab projects={client.projects} />}
        {activeTab === "Contacts" && <ContactsTab clientId={client.id} initialContacts={client.contacts} token={token!} />}
        {activeTab === "Meetings" && <MeetingsTab meetings={meetings} loading={tabLoading} />}
        {activeTab === "BRDs" && <BrdsTab brds={brds} loading={tabLoading} />}
        {activeTab === "RFAs" && <RfasTab rfas={rfas} loading={tabLoading} />}
        {activeTab === "Tasks" && token && (
          <div className="p-6">
            {tabLoading ? (
              <div className="text-sm text-muted-foreground">Loading tasks…</div>
            ) : (
              <TasksTable initialTasks={clientTasks} projectId={""} token={token} editable={false} />
            )}
          </div>
        )}
        {activeTab === "KYC" && <KycTab client={client} />}
        {activeTab === "Courtesy Calls" && <CourtesyCallsTab clientId={client.id} token={token!} />}
        {activeTab === "CSAT" && <CsatTab clientId={client.id} token={token!} />}
        {activeTab === "Documents" && <DocumentsTab clientId={client.id} token={token!} />}
        {activeTab === "Communications" && <CommunicationsTab clientId={client.id} token={token!} />}
        {activeTab === "Learnings" && <LearningsTab clientId={client.id} token={token!} />}
        {activeTab === "Hypercare" && <HypercareTab clientId={client.id} token={token!} />}
        {activeTab === "Activity" && <ActivityTab clientId={client.id} token={token!} />}
        {activeTab === "Closure" && <ClosureTab clientId={client.id} />}
      </div>
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function StatItem({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-base font-bold text-foreground">{value}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 py-2 border-b border-border last:border-0">
      <span className="text-sm text-muted-foreground w-40 flex-shrink-0">{label}</span>
      <div className="text-sm text-foreground flex-1">{children}</div>
    </div>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg border border-border p-5">
      <h3 className="text-sm font-semibold text-foreground mb-3">{title}</h3>
      {children}
    </div>
  );
}

const TIER_STYLES: Record<string, string> = {
  VIP: "bg-purple-100 text-purple-700 border-purple-200",
  "1": "bg-red-100 text-red-700 border-red-200",
  "2": "bg-orange-100 text-orange-700 border-orange-200",
  "3": "bg-amber-100 text-amber-700 border-amber-200",
  "4": "bg-blue-100 text-blue-700 border-blue-200",
  "5": "bg-gray-100 text-gray-600 border-gray-200",
};

function TierBadge({ tier }: { tier: string }) {
  return (
    <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-semibold", TIER_STYLES[tier] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
      {tier === "VIP" ? "VIP" : `Tier ${tier}`}
    </span>
  );
}

function OverviewTab({
  client,
  editing,
  editValues,
  setEditValues,
  token,
}: {
  client: ClientDetail;
  editing: boolean;
  editValues: Record<string, string>;
  setEditValues: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  token: string | null;
}) {
  const field = (key: string) => editValues[key] ?? "";
  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setEditValues((p) => ({ ...p, [key]: e.target.value }));

  const [allClients, setAllClients] = useState<{ id: string; companyName: string }[]>([]);
  useEffect(() => {
    if (!editing || !token) return;
    api.get<{ data: any[] }>("/clients?limit=500", token)
      .then((r) => setAllClients((r.data ?? []).filter((c: any) => c.id !== client.id).map((c: any) => ({ id: c.id, companyName: c.companyName }))))
      .catch(() => {});
  }, [editing, token]);

  return (
    <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Left column */}
      <div className="lg:col-span-2 flex flex-col gap-4">
        <SectionCard title="Account Details">
          <InfoRow label="Industry">
            {editing ? (
              <input value={field("industry")} onChange={set("industry")} placeholder="e.g. Logistics"
                className="w-full border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm" />
            ) : (client.industry || <Dash />)}
          </InfoRow>
          <InfoRow label="Company Size">
            {editing ? (
              <select value={field("companySize")} onChange={set("companySize")}
                className="border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm cursor-pointer">
                <option value="">—</option>
                {["sme", "mid_market", "enterprise"].map((v) => (
                  <option key={v} value={v}>{v === "sme" ? "SME" : v === "mid_market" ? "Mid-Market" : "Enterprise"}</option>
                ))}
              </select>
            ) : (client.companySize || <Dash />)}
          </InfoRow>
          <InfoRow label="Segment">
            {editing ? (
              <select value={field("segment")} onChange={set("segment")}
                className="border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm cursor-pointer">
                <option value="">—</option>
                {Object.entries({ smb: "SMB", mid_market: "Mid-Market", enterprise: "Enterprise", strategic: "Strategic" }).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            ) : (client.segment ? (({ smb: "SMB", mid_market: "Mid-Market", enterprise: "Enterprise", strategic: "Strategic" })[client.segment] ?? client.segment) : <Dash />)}
          </InfoRow>
          <InfoRow label="Tier">
            {editing ? (
              <select value={field("tier")} onChange={set("tier")}
                className="border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm cursor-pointer">
                <option value="">—</option>
                {["VIP", "1", "2", "3", "4", "5"].map((v) => (
                  <option key={v} value={v}>{v === "VIP" ? "VIP" : `Tier ${v}`}</option>
                ))}
              </select>
            ) : client.tier ? <TierBadge tier={client.tier} /> : <Dash />}
          </InfoRow>
          <InfoRow label="Parent Account">
            {editing ? (
              <select value={field("parentClientId")} onChange={set("parentClientId")}
                className="border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm cursor-pointer">
                <option value="">— None —</option>
                {allClients.map((c) => (
                  <option key={c.id} value={c.id}>{c.companyName}</option>
                ))}
              </select>
            ) : client.parentClient ? (
              <Link href={`/clients/${client.parentClient.id}`} className="text-blue-600 hover:underline text-sm">
                {client.parentClient.companyName}
              </Link>
            ) : <Dash />}
          </InfoRow>
          <InfoRow label="Status">
            {editing ? (
              <select value={field("status")} onChange={set("status")}
                className="border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm cursor-pointer">
                {Object.entries({ prospect: "Prospect", onboarding: "Onboarding", active: "Active", at_risk: "At Risk", churned: "Churned" }).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            ) : (client.status ? ({ prospect: "Prospect", onboarding: "Onboarding", active: "Active", at_risk: "At Risk", churned: "Churned" }[client.status] ?? client.status) : <Dash />)}
          </InfoRow>
          <InfoRow label="Lifecycle Stage">
            {editing ? (
              <select value={field("lifecycleStage")} onChange={set("lifecycleStage")}
                className="border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm cursor-pointer">
                <option value="">—</option>
                {Object.entries({ prospect: "Prospect", qualified: "Qualified", proposal: "Proposal", negotiation: "Negotiation", won: "Won", onboarding: "Onboarding", active: "Active", hypercare: "Hypercare", at_risk: "At Risk", churned: "Churned", inactive: "Inactive" }).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            ) : (client.lifecycleStage || <Dash />)}
          </InfoRow>
          <InfoRow label="Subscription Plan">
            {editing ? (
              <input value={field("subscriptionPlan")} onChange={set("subscriptionPlan")} placeholder="e.g. Enterprise"
                className="w-full border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm" />
            ) : (client.subscriptionPlan || <Dash />)}
          </InfoRow>
          <InfoRow label="Contract Start">{formatDate(client.contractStartDate) || <Dash />}</InfoRow>
          <InfoRow label="Contract End">{formatDate(client.contractEndDate) || <Dash />}</InfoRow>
          {client.tags.length > 0 && (
            <InfoRow label="Tags">
              <div className="flex flex-wrap gap-1">
                {client.tags.map((tag) => (
                  <span key={tag} className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200">{tag}</span>
                ))}
              </div>
            </InfoRow>
          )}
        </SectionCard>

        <SectionCard title="Primary Contact">
          <InfoRow label="Name">
            {editing ? (
              <input value={field("primaryContactName")} onChange={set("primaryContactName")} placeholder="Contact name"
                className="w-full border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm" />
            ) : (client.primaryContactName || <Dash />)}
          </InfoRow>
          <InfoRow label="Email">
            {editing ? (
              <input value={field("primaryContactEmail")} onChange={set("primaryContactEmail")} type="email" placeholder="email@company.com"
                className="w-full border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm" />
            ) : client.primaryContactEmail ? (
              <a href={`mailto:${client.primaryContactEmail}`} className="flex items-center gap-1 text-blue-600 hover:underline">
                <Mail className="w-3.5 h-3.5" strokeWidth={2} />
                {client.primaryContactEmail}
              </a>
            ) : <Dash />}
          </InfoRow>
          <InfoRow label="Phone">
            {editing ? (
              <input value={field("primaryContactPhone")} onChange={set("primaryContactPhone")} placeholder="+63..."
                className="w-full border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm" />
            ) : client.primaryContactPhone ? (
              <div className="flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
                {client.primaryContactPhone}
              </div>
            ) : <Dash />}
          </InfoRow>
        </SectionCard>

        {(editing || client.notes) && (
          <SectionCard title="Notes">
            {editing ? (
              <textarea
                value={field("notes")}
                onChange={set("notes")}
                rows={4}
                placeholder="Add notes about this client..."
                className="w-full text-sm border border-input rounded p-2 focus:outline-none focus:ring-1 focus:ring-ring resize-none"
              />
            ) : (
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">{client.notes}</p>
            )}
          </SectionCard>
        )}
      </div>

      {/* Right column */}
      <div className="flex flex-col gap-4">
        <SectionCard title="Account Manager">
          {client.accountMgr ? (
            <div className="flex items-center gap-2.5">
              <Avatar name={client.accountMgr.fullName} src={client.accountMgr.profilePhotoUrl} size="sm" />
              <div>
                <div className="text-sm font-medium">{client.accountMgr.fullName}</div>
                <div className="text-xs text-muted-foreground">{client.accountMgr.email}</div>
              </div>
            </div>
          ) : <Dash />}
        </SectionCard>

        <SectionCard title="Team Members">
          {client.teamMembers.length === 0 ? (
            <Dash />
          ) : (
            <div className="flex flex-col gap-2">
              {client.teamMembers.map(({ user: u }) => (
                <div key={u.id} className="flex items-center gap-2">
                  <Avatar name={u.fullName} src={u.profilePhotoUrl} size="xs" />
                  <div>
                    <div className="text-sm">{u.fullName}</div>
                    <div className="text-xs text-muted-foreground capitalize">{u.role?.replace(/_/g, " ")}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Health Score">
          <div className={cn("text-3xl font-bold", client.clientHealthScore >= 80 ? "text-green-600" : client.clientHealthScore >= 60 ? "text-amber-500" : "text-red-500")}>
            {client.clientHealthScore}
            <span className="text-base font-normal text-muted-foreground"> / 100</span>
          </div>
          <div className="mt-2 h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className={cn("h-full rounded-full transition-all", client.clientHealthScore >= 80 ? "bg-green-500" : client.clientHealthScore >= 60 ? "bg-amber-500" : "bg-red-500")}
              style={{ width: `${client.clientHealthScore}%` }}
            />
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            {client.clientHealthScore >= 80 ? "🟢 Healthy" : client.clientHealthScore >= 60 ? "🟡 At Risk" : "🔴 Critical"}
          </div>
        </SectionCard>

        {(client.childClients?.length > 0 || client.parentClient) && (
          <SectionCard title="Account Hierarchy">
            {client.parentClient && (
              <div className="mb-3 pb-3 border-b border-border">
                <span className="text-xs text-muted-foreground block mb-1">Parent Account</span>
                <Link href={`/clients/${client.parentClient.id}`} className="text-sm text-blue-600 hover:underline flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5" strokeWidth={2} />
                  {client.parentClient.companyName}
                </Link>
              </div>
            )}
            {client.childClients?.length > 0 && (
              <div>
                <span className="text-xs text-muted-foreground block mb-1.5">Sub-Accounts ({client.childClients.length})</span>
                <div className="flex flex-col gap-1.5">
                  {client.childClients.map((child) => (
                    <Link
                      key={child.id}
                      href={`/clients/${child.id}`}
                      className="flex items-center gap-1.5 text-sm text-blue-600 hover:underline"
                    >
                      <ChevronRight className="w-3 h-3 text-muted-foreground" strokeWidth={2} />
                      {child.companyName}
                      {child.lifecycleStage && (
                        <span className="text-[10px] text-muted-foreground ml-auto">{child.lifecycleStage}</span>
                      )}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </SectionCard>
        )}
      </div>
    </div>
  );
}

function ProjectsTab({ projects }: { projects: ProjectSummary[] }) {
  const PHASE_LABELS: Record<string, string> = {
    discovery: "Discovery", analysis: "Analysis", development: "Development",
    uat: "UAT", go_live: "Go-Live", hypercare: "Hypercare",
    completed: "Completed", turnover_to_maintenance: "Maintenance",
  };

  if (projects.length === 0) {
    return (
      <div className="p-6 flex items-center justify-center">
        <span className="text-sm text-muted-foreground">No projects yet.</span>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="bg-white rounded-lg border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-border">
            <tr>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Project</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Phase</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {projects.map((p) => (
              <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3">
                  <Link href={`/projects/${p.id}`} className="font-medium text-blue-600 hover:underline">
                    {p.projectName}
                  </Link>
                </td>
                <td className="px-4 py-3 text-muted-foreground">{PHASE_LABELS[p.phase] ?? p.phase}</td>
                <td className="px-4 py-3">
                  <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", STATUS_COLORS[p.status])}>
                    {p.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const CONTACT_TYPE_LABELS: Record<string, string> = {
  decision_maker: "Decision Maker",
  admin: "Admin",
  influencer: "Influencer",
  end_user_lead: "End-User Lead",
  it_contact: "IT Contact",
  executive_sponsor: "Executive Sponsor",
};

const CONTACT_TYPE_COLORS: Record<string, string> = {
  decision_maker: "text-purple-700 bg-purple-50 border-purple-200",
  admin: "text-blue-700 bg-blue-50 border-blue-200",
  influencer: "text-indigo-700 bg-indigo-50 border-indigo-200",
  end_user_lead: "text-teal-700 bg-teal-50 border-teal-200",
  it_contact: "text-orange-700 bg-orange-50 border-orange-200",
  executive_sponsor: "text-rose-700 bg-rose-50 border-rose-200",
};

const BLANK_CONTACT = { fullName: "", position: "", department: "", email: "", mobile: "", contactType: "end_user_lead", isPrimary: false, source: "" };

function ContactsTab({ clientId, initialContacts, token }: { clientId: string; initialContacts: Contact[]; token: string }) {
  const { toast } = useToast();
  const [contacts, setContacts] = useState<Contact[]>(initialContacts);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [form, setForm] = useState({ ...BLANK_CONTACT });
  const [saving, setSaving] = useState(false);

  function openAdd() { setForm({ ...BLANK_CONTACT }); setEditing(null); setShowForm(true); }
  function openEdit(c: Contact) {
    setForm({ fullName: c.fullName, position: c.position ?? "", department: c.department ?? "", email: c.email ?? "", mobile: c.mobile ?? "", contactType: c.contactType, isPrimary: c.isPrimary, source: c.source ?? "" });
    setEditing(c); setShowForm(true);
  }

  async function handleSave() {
    if (!form.fullName.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        const updated = await api.patch<Contact>(`/clients/${clientId}/contacts/${editing.id}`, form, token);
        setContacts((prev) => prev.map((c) => c.id === editing.id ? updated : (form.isPrimary ? { ...c, isPrimary: false } : c)));
      } else {
        const created = await api.post<Contact>(`/clients/${clientId}/contacts`, form, token);
        setContacts((prev) => form.isPrimary ? [...prev.map((c) => ({ ...c, isPrimary: false })), created] : [...prev, created]);
      }
      setShowForm(false);
      toast(editing ? "Contact updated" : "Contact added", "success");
    } catch { toast("Failed to save contact", "error"); }
    setSaving(false);
  }

  async function handleDelete(c: Contact) {
    if (!confirm(`Remove ${c.fullName}?`)) return;
    try {
      await api.delete(`/clients/${clientId}/contacts/${c.id}`, token);
      setContacts((prev) => prev.filter((x) => x.id !== c.id));
      toast("Contact removed", "success");
    } catch { toast("Failed to remove contact", "error"); }
  }

  const active = contacts.filter((c) => c.isActive);

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">{active.length} contact{active.length !== 1 ? "s" : ""}</div>
        <Button size="sm" onClick={openAdd} className="gap-1.5"><Plus className="w-3.5 h-3.5" strokeWidth={2.5} />Add Contact</Button>
      </div>

      {showForm && (
        <div className="border border-border rounded-lg p-4 bg-gray-50 space-y-3">
          <div className="text-sm font-medium">{editing ? "Edit Contact" : "New Contact"}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Full Name *</label>
              <input className="w-full h-8 px-3 text-sm border border-border rounded-md bg-white" value={form.fullName} onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))} placeholder="Full name" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Contact Type</label>
              <select className="w-full h-8 px-3 text-sm border border-border rounded-md bg-white" value={form.contactType} onChange={(e) => setForm((p) => ({ ...p, contactType: e.target.value }))}>
                {Object.entries(CONTACT_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Position / Title</label>
              <input className="w-full h-8 px-3 text-sm border border-border rounded-md bg-white" value={form.position} onChange={(e) => setForm((p) => ({ ...p, position: e.target.value }))} placeholder="e.g. IT Manager" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Department</label>
              <input className="w-full h-8 px-3 text-sm border border-border rounded-md bg-white" value={form.department} onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))} placeholder="e.g. Operations" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Email</label>
              <input type="email" className="w-full h-8 px-3 text-sm border border-border rounded-md bg-white" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} placeholder="email@company.com" />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Mobile</label>
              <input className="w-full h-8 px-3 text-sm border border-border rounded-md bg-white" value={form.mobile} onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))} placeholder="+63 9XX XXX XXXX" />
            </div>
          </div>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={form.isPrimary} onChange={(e) => setForm((p) => ({ ...p, isPrimary: e.target.checked }))} className="rounded" />
              Set as primary contact
            </label>
          </div>
          <div className="flex gap-2 pt-1">
            <Button size="sm" onClick={handleSave} disabled={saving || !form.fullName.trim()}>{saving ? "Saving…" : editing ? "Update" : "Add Contact"}</Button>
            <Button size="sm" variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
          </div>
        </div>
      )}

      {active.length === 0 && !showForm ? (
        <div className="py-12 flex flex-col items-center gap-2 text-muted-foreground">
          <User className="w-8 h-8 opacity-30" strokeWidth={1.5} />
          <span className="text-sm">No contacts yet. Click &quot;Add Contact&quot; to get started.</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {active.map((c) => (
            <div key={c.id} className="bg-white border border-border rounded-lg p-4 flex flex-col gap-2 group relative">
              <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => openEdit(c)} className="p-1 rounded hover:bg-gray-100 text-muted-foreground hover:text-foreground"><Pencil className="w-3 h-3" strokeWidth={2} /></button>
                <button onClick={() => handleDelete(c)} className="p-1 rounded hover:bg-red-50 text-muted-foreground hover:text-red-600"><Trash2 className="w-3 h-3" strokeWidth={2} /></button>
              </div>
              <div className="flex items-start gap-2 pr-14">
                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                  <User className="w-4 h-4 text-blue-600" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate flex items-center gap-1">
                    {c.fullName}
                    {c.isPrimary && <Star className="w-3 h-3 text-amber-500 fill-amber-400 flex-shrink-0" />}
                  </div>
                  <span className={cn("text-xs px-1.5 py-0.5 rounded border font-medium", CONTACT_TYPE_COLORS[c.contactType] ?? "text-gray-600 bg-gray-50 border-gray-200")}>
                    {CONTACT_TYPE_LABELS[c.contactType] ?? c.contactType}
                  </span>
                </div>
              </div>
              {(c.position || c.department) && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Building2 className="w-3 h-3 flex-shrink-0" strokeWidth={2} />
                  {[c.position, c.department].filter(Boolean).join(" · ")}
                </div>
              )}
              {c.email && (
                <a href={`mailto:${c.email}`} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-blue-600 transition-colors truncate">
                  <Mail className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={2} />{c.email}
                </a>
              )}
              {c.mobile && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Phone className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={2} />{c.mobile}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const MEETING_TYPE_LABELS: Record<string, string> = {
  kickoff: "Kickoff", fit_gap: "Fit-Gap", courtesy_call: "Courtesy Call",
  uat_walkthrough: "UAT Walkthrough", training: "Training", internal: "Internal",
  escalation: "Escalation", go_live_review: "Go-Live Review", external: "External",
};

const MEETING_STATUS_COLORS: Record<string, string> = {
  scheduled: "text-blue-600 bg-blue-50 border-blue-200",
  completed: "text-green-600 bg-green-50 border-green-200",
  cancelled: "text-gray-500 bg-gray-50 border-gray-200",
  no_show: "text-red-600 bg-red-50 border-red-200",
};

const BRD_STATUS_COLORS: Record<string, string> = {
  draft: "text-gray-600 bg-gray-50 border-gray-200",
  for_review: "text-blue-600 bg-blue-50 border-blue-200",
  approved: "text-green-600 bg-green-50 border-green-200",
  archived: "text-gray-400 bg-gray-50 border-gray-100",
};

const RFA_STATUS_COLORS: Record<string, string> = {
  draft: "text-gray-600 bg-gray-50 border-gray-200",
  submitted: "text-blue-600 bg-blue-50 border-blue-200",
  under_review: "text-yellow-600 bg-yellow-50 border-yellow-200",
  approved: "text-green-600 bg-green-50 border-green-200",
  rejected: "text-red-600 bg-red-50 border-red-200",
  cancelled: "text-gray-400 bg-gray-50 border-gray-100",
};

function TabEmptyState({ icon: Icon, message }: { icon: React.ElementType; message: string }) {
  return (
    <div className="p-6 flex flex-col items-center justify-center gap-2 pt-16">
      <Icon className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

function MeetingsTab({ meetings, loading }: { meetings: MeetingSummary[]; loading: boolean }) {
  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  if (meetings.length === 0) return <TabEmptyState icon={Calendar} message="No meetings recorded for this client." />;
  return (
    <div className="p-6">
      <div className="bg-white rounded-lg border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-border">
            <tr>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Title</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Type</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Date</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Project</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {meetings.map(m => (
              <tr key={m.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{m.title}</td>
                <td className="px-4 py-3 text-muted-foreground">{MEETING_TYPE_LABELS[m.meetingType] ?? m.meetingType}</td>
                <td className="px-4 py-3 text-muted-foreground">{formatDate(m.meetingDate)}</td>
                <td className="px-4 py-3 text-muted-foreground">{m.project?.projectName ?? "—"}</td>
                <td className="px-4 py-3">
                  <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", MEETING_STATUS_COLORS[m.status] ?? "text-gray-500 bg-gray-50 border-gray-200")}>
                    {m.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BrdsTab({ brds, loading }: { brds: BrdSummary[]; loading: boolean }) {
  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  if (brds.length === 0) return <TabEmptyState icon={FileText} message="No BRDs for this client." />;
  return (
    <div className="p-6">
      <div className="bg-white rounded-lg border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-border">
            <tr>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Title</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Version</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Project</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {brds.map(b => (
              <tr key={b.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{b.title}</td>
                <td className="px-4 py-3 text-muted-foreground">{b.version}</td>
                <td className="px-4 py-3 text-muted-foreground">{b.project?.projectName ?? "—"}</td>
                <td className="px-4 py-3">
                  <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", BRD_STATUS_COLORS[b.status] ?? "text-gray-600 bg-gray-50 border-gray-200")}>
                    {b.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-muted-foreground">{formatDate(b.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RfasTab({ rfas, loading }: { rfas: RfaSummary[]; loading: boolean }) {
  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  if (rfas.length === 0) return <TabEmptyState icon={Layers} message="No RFAs for this client." />;
  return (
    <div className="p-6">
      <div className="bg-white rounded-lg border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-border">
            <tr>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Title</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Type</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Priority</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Project</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rfas.map(r => (
              <tr key={r.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{r.title}</td>
                <td className="px-4 py-3 text-muted-foreground capitalize">{r.requestType?.replace(/_/g, " ")}</td>
                <td className="px-4 py-3 capitalize text-muted-foreground">{r.priority}</td>
                <td className="px-4 py-3 text-muted-foreground">{r.project?.projectName ?? "—"}</td>
                <td className="px-4 py-3">
                  <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", RFA_STATUS_COLORS[r.status] ?? "text-gray-600 bg-gray-50 border-gray-200")}>
                    {r.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-muted-foreground">{formatDate(r.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── KYC Tab ────────────────────────────────────────────────────────────────────

const KYC_SECTIONS = [
  "Company Profile",
  "Subscription Details",
  "Stakeholder Map",
  "Tarkie Configuration",
  "Relationship History",
  "Account Health",
  "Account Notes",
] as const;

function KycTab({ client }: { client: ClientDetail }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<Record<string, boolean>>({});
  const [content, setContent] = useState<Record<string, string>>(() =>
    Object.fromEntries(KYC_SECTIONS.map((s) => [s, ""]))
  );

  function toggleExpand(s: string) {
    setExpanded((p) => ({ ...p, [s]: !p[s] }));
  }
  function startEdit(s: string) {
    setEditing((p) => ({ ...p, [s]: true }));
    setExpanded((p) => ({ ...p, [s]: true }));
  }
  function saveEdit(s: string) {
    setEditing((p) => ({ ...p, [s]: false }));
  }

  return (
    <div className="p-6 space-y-4">
      {/* Status banner */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="text-sm font-medium text-muted-foreground">KYC Status:</div>
          <span className="inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium text-amber-700 bg-amber-50 border-amber-200">
            No KYC on file
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative group">
            <button
              disabled
              className="flex items-center gap-1.5 h-8 px-3 text-sm rounded border border-input bg-gray-50 text-muted-foreground cursor-not-allowed"
            >
              <Sparkles className="w-3.5 h-3.5" strokeWidth={2} />
              Generate with AI
            </button>
            <div className="absolute right-0 top-full mt-1 bg-gray-800 text-white text-xs rounded px-2 py-1 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none z-10">
              Connect AI Apps to enable
            </div>
          </div>
          <button className="flex items-center gap-1.5 h-8 px-3 text-sm rounded border border-blue-500 text-blue-600 hover:bg-blue-50 transition-colors">
            <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
            Start KYC
          </button>
        </div>
      </div>

      {/* Sections */}
      {KYC_SECTIONS.map((section) => (
        <div key={section} className="bg-white rounded-lg border border-border overflow-hidden">
          <div
            className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-gray-50 transition-colors"
            onClick={() => toggleExpand(section)}
          >
            <div className="flex items-center gap-2">
              {expanded[section] ? (
                <ChevronDown className="w-4 h-4 text-muted-foreground" strokeWidth={2} />
              ) : (
                <ChevronRight className="w-4 h-4 text-muted-foreground" strokeWidth={2} />
              )}
              <span className="text-sm font-medium">{section}</span>
            </div>
            {!editing[section] && (
              <button
                onClick={(e) => { e.stopPropagation(); startEdit(section); }}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground border border-input rounded px-2 py-1 hover:bg-gray-50 transition-colors"
              >
                <Pencil className="w-3 h-3" strokeWidth={2} />
                Edit
              </button>
            )}
          </div>
          {expanded[section] && (
            <div className="px-4 pb-4 border-t border-border">
              {editing[section] ? (
                <div className="pt-3 space-y-2">
                  <textarea
                    value={content[section]}
                    onChange={(e) => setContent((p) => ({ ...p, [section]: e.target.value }))}
                    rows={4}
                    placeholder={`Enter ${section} details...`}
                    className="w-full text-sm border border-input rounded p-2 focus:outline-none focus:ring-1 focus:ring-ring resize-none"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => saveEdit(section)}
                      className="flex items-center gap-1 h-7 px-3 text-xs rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                    >
                      <Check className="w-3 h-3" strokeWidth={2.5} />
                      Save
                    </button>
                    <button
                      onClick={() => setEditing((p) => ({ ...p, [section]: false }))}
                      className="h-7 px-3 text-xs rounded border border-input hover:bg-gray-50 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pt-3">
                  {content[section] ? (
                    <p className="text-sm text-foreground whitespace-pre-wrap">{content[section]}</p>
                  ) : (
                    <p className="text-sm text-muted-foreground italic">No content yet. Click Edit to add details.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Courtesy Calls Tab ─────────────────────────────────────────────────────────

interface CourtesynCall {
  id: string;
  period: string;
  type: string;
  status: string;
  dateCompleted: string | null;
  notes: string | null;
  assignedTo: string | null;
}

function CourtesyCallsTab({ clientId, token }: { clientId: string; token: string }) {
  const [records, setRecords] = useState<CourtesynCall[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ periodMonth: "", periodYear: new Date().getFullYear().toString(), type: "quarterly", notes: "", dateCompleted: "", assignedTo: "" });
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    api.get<any>(`/courtesy-calls?clientId=${clientId}`, token)
      .then((r) => setRecords(r?.data ?? r ?? []))
      .catch(() => setRecords([]))
      .finally(() => setLoading(false));
  }, [clientId, token]);

  const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const years = Array.from({ length: 5 }, (_, i) => (new Date().getFullYear() - 2 + i).toString());

  async function handleSave() {
    setSaving(true);
    try {
      const payload = {
        clientId,
        period: `${form.periodMonth} ${form.periodYear}`,
        type: form.type,
        notes: form.notes,
        dateCompleted: form.dateCompleted || null,
        assignedTo: form.assignedTo || null,
        status: form.dateCompleted ? "completed" : "pending",
      };
      const created = await api.post<CourtesynCall>("/courtesy-calls", payload, token);
      setRecords((p) => [created, ...p]);
      setShowForm(false);
      toast("Courtesy call logged", "success");
    } catch { toast("Failed to save", "error"); }
    setSaving(false);
  }

  const STATUS_COLORS_LOCAL: Record<string, string> = {
    completed: "text-green-600 bg-green-50 border-green-200",
    pending: "text-amber-600 bg-amber-50 border-amber-200",
    overdue: "text-red-600 bg-red-50 border-red-200",
  };

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">{records.length} record{records.length !== 1 ? "s" : ""}</div>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-1.5 h-8 px-3 text-sm rounded border border-blue-500 text-blue-600 hover:bg-blue-50 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
          Log Courtesy Call
        </button>
      </div>

      {showForm && (
        <div className="border border-border rounded-lg p-4 bg-gray-50 space-y-3">
          <div className="text-sm font-medium">Log Courtesy Call</div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Month</label>
              <select className="w-full h-8 px-2 text-sm border border-border rounded-md bg-white" value={form.periodMonth} onChange={(e) => setForm((p) => ({ ...p, periodMonth: e.target.value }))}>
                <option value="">Select month</option>
                {MONTHS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Year</label>
              <select className="w-full h-8 px-2 text-sm border border-border rounded-md bg-white" value={form.periodYear} onChange={(e) => setForm((p) => ({ ...p, periodYear: e.target.value }))}>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Type</label>
              <select className="w-full h-8 px-2 text-sm border border-border rounded-md bg-white" value={form.type} onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}>
                <option value="quarterly">Quarterly</option>
                <option value="monthly">Monthly</option>
                <option value="ad_hoc">Ad-hoc</option>
                <option value="onboarding">Onboarding</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Date Completed</label>
              <input type="date" className="w-full h-8 px-2 text-sm border border-border rounded-md bg-white" value={form.dateCompleted} onChange={(e) => setForm((p) => ({ ...p, dateCompleted: e.target.value }))} />
            </div>
            <div className="col-span-2 space-y-1">
              <label className="text-xs text-muted-foreground">Notes</label>
              <textarea rows={3} className="w-full text-sm border border-border rounded p-2 focus:outline-none focus:ring-1 focus:ring-ring resize-none" value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} placeholder="Call notes…" />
            </div>
            <div className="col-span-2 space-y-1">
              <label className="text-xs text-muted-foreground">Assigned To</label>
              <input className="w-full h-8 px-2 text-sm border border-border rounded-md bg-white" value={form.assignedTo} onChange={(e) => setForm((p) => ({ ...p, assignedTo: e.target.value }))} placeholder="Name or email" />
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={handleSave} disabled={saving || !form.periodMonth} className="h-7 px-3 text-xs rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors">
              {saving ? "Saving…" : "Save"}
            </button>
            <button onClick={() => setShowForm(false)} className="h-7 px-3 text-xs rounded border border-input hover:bg-gray-50 transition-colors">Cancel</button>
          </div>
        </div>
      )}

      {records.length === 0 ? (
        <div className="py-12 flex flex-col items-center gap-2 text-muted-foreground">
          <Phone className="w-8 h-8 opacity-30" strokeWidth={1.5} />
          <span className="text-sm">No courtesy call records yet.</span>
          <span className="text-xs text-center max-w-xs">Log courtesy calls to track regular client check-ins and stay on top of your relationship cadence.</span>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-border">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Period</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Type</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Date Completed</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Assigned To</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {records.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium">{r.period}</td>
                  <td className="px-4 py-3 text-muted-foreground capitalize">{r.type?.replace(/_/g, " ")}</td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", STATUS_COLORS_LOCAL[r.status] ?? "text-gray-600 bg-gray-50 border-gray-200")}>
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{r.dateCompleted ? formatDate(r.dateCompleted) : "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{r.assignedTo ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground max-w-xs truncate">{r.notes ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── CSAT Tab ───────────────────────────────────────────────────────────────────

interface CsatSurvey {
  id: string;
  createdAt: string;
  surveyType: string;
  scoreOverallRecommendation: number | null;
  scoreImplementationManager: number | null;
  scoreAppAndDashboard: number | null;
  respondentName: string | null;
  comments: string | null;
}

const CSAT_TYPE_LABELS: Record<string, string> = {
  post_go_live: "Post Go-Live", post_hypercare: "Post Hypercare",
  periodic_check: "Periodic Check", post_training: "Post Training", ad_hoc: "Ad Hoc",
};

function CsatTab({ clientId, token }: { clientId: string; token: string }) {
  const [surveys, setSurveys] = useState<CsatSurvey[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<CsatSurvey[]>(`/clients/${clientId}/csat`, token)
      .then((r) => setSurveys(Array.isArray(r) ? r : []))
      .catch(() => setSurveys([]))
      .finally(() => setLoading(false));
  }, [clientId, token]);

  function scoreColor(score: number | null) {
    if (score === null) return "text-muted-foreground";
    if (score >= 8) return "text-green-600 font-semibold";
    if (score >= 6) return "text-amber-600 font-semibold";
    return "text-red-600 font-semibold";
  }

  const withScore = surveys.filter((sv) => sv.scoreOverallRecommendation !== null);
  const avg = withScore.length > 0
    ? (withScore.reduce((s, sv) => s + (sv.scoreOverallRecommendation ?? 0), 0) / withScore.length).toFixed(1)
    : null;
  const latest = surveys[0]?.scoreOverallRecommendation ?? null;

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  return (
    <div className="p-6 space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Average NPS", value: avg ? `${avg} / 10` : "—" },
          { label: "Latest Score", value: latest !== null ? `${latest} / 10` : "—" },
          { label: "Total Surveys", value: surveys.length.toString() },
        ].map(({ label, value }) => (
          <div key={label} className="bg-white border border-border rounded-lg p-3 text-center">
            <div className="text-lg font-bold text-foreground">{value}</div>
            <div className="text-xs text-muted-foreground mt-0.5">{label}</div>
          </div>
        ))}
      </div>

      {surveys.length === 0 ? (
        <div className="py-12 flex flex-col items-center gap-2 text-muted-foreground">
          <BarChart2 className="w-8 h-8 opacity-30" strokeWidth={1.5} />
          <span className="text-sm">No CSAT surveys yet.</span>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-border">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Date</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Type</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Overall</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Impl. Mgr</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">App</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Respondent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {surveys.map((s) => (
                <tr key={s.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(s.createdAt)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{CSAT_TYPE_LABELS[s.surveyType] ?? s.surveyType?.replace(/_/g, " ")}</td>
                  <td className={cn("px-4 py-3", scoreColor(s.scoreOverallRecommendation))}>{s.scoreOverallRecommendation ?? "—"}</td>
                  <td className={cn("px-4 py-3", scoreColor(s.scoreImplementationManager))}>{s.scoreImplementationManager ?? "—"}</td>
                  <td className={cn("px-4 py-3", scoreColor(s.scoreAppAndDashboard))}>{s.scoreAppAndDashboard ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{s.respondentName ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Documents Tab ──────────────────────────────────────────────────────────────

interface DocumentRecord {
  id: string;
  name: string;
  type: string;
  version: string;
  createdAt: string;
  createdBy: string | null;
  downloadUrl: string | null;
}

function DocumentsTab({ clientId, token }: { clientId: string; token: string }) {
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<any>(`/documents?clientId=${clientId}`, token)
      .then((r) => setDocs(r?.data ?? r ?? []))
      .catch(() => setDocs([]))
      .finally(() => setLoading(false));
  }, [clientId, token]);

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  return (
    <div className="p-6 space-y-4">
      {docs.length === 0 ? (
        <div className="py-12 flex flex-col items-center gap-2 text-muted-foreground">
          <FileText className="w-8 h-8 opacity-30" strokeWidth={1.5} />
          <span className="text-sm">No documents generated yet.</span>
          <span className="text-xs text-muted-foreground">Generated documents like KYC, MOM, UAT reports and training materials will appear here.</span>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-border">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Document Name</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Type</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Version</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Created At</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Created By</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {docs.map((d) => (
                <tr key={d.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium">{d.name}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium text-blue-700 bg-blue-50 border-blue-200">
                      {d.type}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{d.version}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(d.createdAt)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{d.createdBy ?? "—"}</td>
                  <td className="px-4 py-3">
                    {d.downloadUrl ? (
                      <a href={d.downloadUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-blue-600 hover:underline">
                        <Download className="w-3 h-3" strokeWidth={2} />
                        Download
                      </a>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Communications Tab ─────────────────────────────────────────────────────────

interface CommRecord {
  id: string;
  date: string;
  channel: string;
  subject: string | null;
  message: string | null;
  sentBy: string | null;
  status: string;
}

function CommunicationsTab({ clientId, token }: { clientId: string; token: string }) {
  const [comms, setComms] = useState<CommRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ date: new Date().toISOString().slice(0, 10), channel: "email", subject: "", message: "", sentBy: "" });
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    api.get<any>(`/communications?clientId=${clientId}`, token)
      .then((r) => setComms(r?.data ?? r ?? []))
      .catch(() => setComms([]))
      .finally(() => setLoading(false));
  }, [clientId, token]);

  async function handleSave() {
    setSaving(true);
    try {
      const created = await api.post<CommRecord>("/communications", { clientId, ...form }, token);
      setComms((p) => [created, ...p]);
      setShowForm(false);
      toast("Communication logged", "success");
    } catch { toast("Failed to save", "error"); }
    setSaving(false);
  }

  const CHANNEL_COLORS: Record<string, string> = {
    email: "text-blue-700 bg-blue-50 border-blue-200",
    sms: "text-green-700 bg-green-50 border-green-200",
    whatsapp: "text-emerald-700 bg-emerald-50 border-emerald-200",
  };

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">{comms.length} record{comms.length !== 1 ? "s" : ""}</div>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 h-8 px-3 text-sm rounded border border-blue-500 text-blue-600 hover:bg-blue-50 transition-colors">
          <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
          Log Communication
        </button>
      </div>

      {showForm && (
        <div className="border border-border rounded-lg p-4 bg-gray-50 space-y-3">
          <div className="text-sm font-medium">Log Communication</div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Date</label>
              <input type="date" className="w-full h-8 px-2 text-sm border border-border rounded-md bg-white" value={form.date} onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Channel</label>
              <select className="w-full h-8 px-2 text-sm border border-border rounded-md bg-white" value={form.channel} onChange={(e) => setForm((p) => ({ ...p, channel: e.target.value }))}>
                <option value="email">Email</option>
                <option value="sms">SMS</option>
                <option value="whatsapp">WhatsApp</option>
              </select>
            </div>
            <div className="col-span-2 space-y-1">
              <label className="text-xs text-muted-foreground">Subject</label>
              <input className="w-full h-8 px-2 text-sm border border-border rounded-md bg-white" value={form.subject} onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))} placeholder="Subject line" />
            </div>
            <div className="col-span-2 space-y-1">
              <label className="text-xs text-muted-foreground">Message</label>
              <textarea rows={3} className="w-full text-sm border border-border rounded p-2 focus:outline-none focus:ring-1 focus:ring-ring resize-none" value={form.message} onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))} placeholder="Message content…" />
            </div>
            <div className="col-span-2 space-y-1">
              <label className="text-xs text-muted-foreground">Sent By</label>
              <input className="w-full h-8 px-2 text-sm border border-border rounded-md bg-white" value={form.sentBy} onChange={(e) => setForm((p) => ({ ...p, sentBy: e.target.value }))} placeholder="Name or email" />
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={handleSave} disabled={saving} className="h-7 px-3 text-xs rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors">{saving ? "Saving…" : "Save"}</button>
            <button onClick={() => setShowForm(false)} className="h-7 px-3 text-xs rounded border border-input hover:bg-gray-50 transition-colors">Cancel</button>
          </div>
        </div>
      )}

      {comms.length === 0 ? (
        <div className="py-12 flex flex-col items-center gap-2 text-muted-foreground">
          <MessageSquare className="w-8 h-8 opacity-30" strokeWidth={1.5} />
          <span className="text-sm">No communications logged.</span>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-border">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Date</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Channel</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Subject / Message</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Sent By</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {comms.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{formatDate(c.date)}</td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium capitalize", CHANNEL_COLORS[c.channel] ?? "text-gray-600 bg-gray-50 border-gray-200")}>
                      {c.channel}
                    </span>
                  </td>
                  <td className="px-4 py-3 max-w-xs">
                    {c.subject && <div className="font-medium text-foreground truncate">{c.subject}</div>}
                    {c.message && <div className="text-muted-foreground truncate text-xs">{c.message}</div>}
                    {!c.subject && !c.message && <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{c.sentBy ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground capitalize">{c.status ?? "sent"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Learnings Tab ──────────────────────────────────────────────────────────────

interface LearningRecord {
  id: string;
  title: string;
  category: string;
  description: string | null;
  projectLink: string | null;
  date: string;
}

const LEARNING_CATEGORY_COLORS: Record<string, string> = {
  what_worked: "text-green-700 bg-green-50 border-green-200",
  what_didnt: "text-red-700 bg-red-50 border-red-200",
  improvement: "text-blue-700 bg-blue-50 border-blue-200",
};
const LEARNING_CATEGORY_LABELS: Record<string, string> = {
  what_worked: "What Worked",
  what_didnt: "What Didn't",
  improvement: "Improvement",
};

function LearningsTab({ clientId, token }: { clientId: string; token: string }) {
  const [learnings, setLearnings] = useState<LearningRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ title: "", category: "what_worked", description: "", projectLink: "", date: new Date().toISOString().slice(0, 10) });
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    api.get<any>(`/learnings?clientId=${clientId}`, token)
      .then((r) => setLearnings(r?.data ?? r ?? []))
      .catch(() => setLearnings([]))
      .finally(() => setLoading(false));
  }, [clientId, token]);

  async function handleSave() {
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      const created = await api.post<LearningRecord>("/learnings", { clientId, ...form }, token);
      setLearnings((p) => [created, ...p]);
      setShowModal(false);
      toast("Learning added", "success");
    } catch { toast("Failed to save", "error"); }
    setSaving(false);
  }

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">{learnings.length} learning{learnings.length !== 1 ? "s" : ""}</div>
        <button onClick={() => setShowModal(true)} className="flex items-center gap-1.5 h-8 px-3 text-sm rounded border border-blue-500 text-blue-600 hover:bg-blue-50 transition-colors">
          <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
          Add Learning
        </button>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setShowModal(false)}>
          <div className="bg-white rounded-lg border border-border p-6 w-full max-w-md shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="text-sm font-semibold mb-4">Add Learning</div>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Title *</label>
                <input className="w-full h-8 px-3 text-sm border border-border rounded-md" value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} placeholder="Learning title" />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Category</label>
                <select className="w-full h-8 px-3 text-sm border border-border rounded-md bg-white" value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}>
                  {Object.entries(LEARNING_CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Description</label>
                <textarea rows={3} className="w-full text-sm border border-border rounded p-2 focus:outline-none focus:ring-1 focus:ring-ring resize-none" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="Describe the learning…" />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Project Link (optional)</label>
                <input className="w-full h-8 px-3 text-sm border border-border rounded-md" value={form.projectLink} onChange={(e) => setForm((p) => ({ ...p, projectLink: e.target.value }))} placeholder="/projects/..." />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Date</label>
                <input type="date" className="w-full h-8 px-3 text-sm border border-border rounded-md" value={form.date} onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))} />
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={handleSave} disabled={saving || !form.title.trim()} className="h-8 px-4 text-sm rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors">{saving ? "Saving…" : "Add Learning"}</button>
              <button onClick={() => setShowModal(false)} className="h-8 px-4 text-sm rounded border border-input hover:bg-gray-50 transition-colors">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {learnings.length === 0 ? (
        <div className="py-12 flex flex-col items-center gap-2 text-muted-foreground">
          <Lightbulb className="w-8 h-8 opacity-30" strokeWidth={1.5} />
          <span className="text-sm">No learnings recorded yet.</span>
          <span className="text-xs">Document what worked, what didn't, and areas for improvement.</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {learnings.map((l) => (
            <div key={l.id} className="bg-white border border-border rounded-lg p-4 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div className="text-sm font-medium">{l.title}</div>
                <span className={cn("flex-shrink-0 inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", LEARNING_CATEGORY_COLORS[l.category] ?? "text-gray-600 bg-gray-50 border-gray-200")}>
                  {LEARNING_CATEGORY_LABELS[l.category] ?? l.category}
                </span>
              </div>
              {l.description && <p className="text-xs text-muted-foreground">{l.description}</p>}
              <div className="flex items-center justify-between mt-auto pt-1">
                <span className="text-xs text-muted-foreground">{formatDate(l.date)}</span>
                {l.projectLink && (
                  <Link href={l.projectLink} className="text-xs text-blue-600 hover:underline">View project</Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Hypercare Tab ──────────────────────────────────────────────────────────────

interface HypercareCheckin {
  id: string;
  date: string;
  notes: string | null;
  issuesRaised: string | null;
  resolutionStatus: string;
}

function HypercareTab({ clientId, token }: { clientId: string; token: string }) {
  const [checkins, setCheckins] = useState<HypercareCheckin[]>([]);
  const [hypercareProjects, setHypercareProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get<any>(`/projects?clientId=${clientId}&phase=hypercare`, token)
        .then((r) => setHypercareProjects(r?.data ?? r ?? []))
        .catch(() => {}),
      api.get<any>(`/hypercare-checkins?clientId=${clientId}`, token)
        .then((r) => setCheckins(r?.data ?? r ?? []))
        .catch(() => {}),
    ]).finally(() => setLoading(false));
  }, [clientId, token]);

  const RESOLUTION_COLORS: Record<string, string> = {
    open: "text-red-600 bg-red-50 border-red-200",
    in_progress: "text-amber-600 bg-amber-50 border-amber-200",
    resolved: "text-green-600 bg-green-50 border-green-200",
  };

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  return (
    <div className="p-6 space-y-4">
      {/* Status banner */}
      {hypercareProjects.length > 0 ? (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0" strokeWidth={2} />
          <div>
            <div className="text-sm font-medium text-amber-800">Active Hypercare Period</div>
            <div className="text-xs text-amber-700 mt-0.5">
              {hypercareProjects.map((p) => p.projectName).join(", ")} — client is currently in hypercare phase
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-gray-50 border border-border rounded-lg p-4 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-muted-foreground flex-shrink-0" strokeWidth={2} />
          <div className="text-sm text-muted-foreground">No active hypercare period.</div>
        </div>
      )}

      {checkins.length === 0 ? (
        <div className="py-12 flex flex-col items-center gap-2 text-muted-foreground">
          <AlertCircle className="w-8 h-8 opacity-30" strokeWidth={1.5} />
          <span className="text-sm">No hypercare check-ins recorded.</span>
        </div>
      ) : (
        <>
          <div className="text-sm font-medium text-foreground">Check-in Log</div>
          <div className="bg-white rounded-lg border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-border">
                <tr>
                  <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Date</th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Notes</th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Issues Raised</th>
                  <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Resolution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {checkins.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{formatDate(c.date)}</td>
                    <td className="px-4 py-3 text-muted-foreground max-w-xs truncate">{c.notes ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground max-w-xs truncate">{c.issuesRaised ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium capitalize", RESOLUTION_COLORS[c.resolutionStatus] ?? "text-gray-600 bg-gray-50 border-gray-200")}>
                        {c.resolutionStatus?.replace(/_/g, " ")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

// ── Activity Tab ───────────────────────────────────────────────────────────────

interface ActivityEntry {
  id: string;
  actorName: string | null;
  actorPhoto: string | null;
  action: string;
  description: string | null;
  createdAt: string;
  entityType: string;
}

function ActivityTab({ clientId, token }: { clientId: string; token: string }) {
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<any>(`/activity?entityType=client&entityId=${clientId}`, token)
      .then((r) => setActivities(r?.data ?? r ?? []))
      .catch(() => setActivities([]))
      .finally(() => setLoading(false));
  }, [clientId, token]);

  function groupByDate(entries: ActivityEntry[]) {
    const now = new Date();
    const today = now.toDateString();
    const yesterday = new Date(now.getTime() - 86400000).toDateString();
    const weekAgo = new Date(now.getTime() - 7 * 86400000);

    const groups: Record<string, ActivityEntry[]> = { Today: [], Yesterday: [], "This Week": [], Earlier: [] };
    for (const entry of entries) {
      const d = new Date(entry.createdAt);
      const ds = d.toDateString();
      if (ds === today) groups["Today"].push(entry);
      else if (ds === yesterday) groups["Yesterday"].push(entry);
      else if (d > weekAgo) groups["This Week"].push(entry);
      else groups["Earlier"].push(entry);
    }
    return groups;
  }

  const ACTION_ICONS: Record<string, string> = {
    task_created: "📋", task_completed: "✅", meeting_scheduled: "📅",
    rfa_submitted: "📤", rfa_approved: "✓", status_changed: "🔄",
    contact_added: "👤",
  };

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  const groups = groupByDate(activities);
  const hasAny = activities.length > 0;

  return (
    <div className="p-6 space-y-6">
      {!hasAny ? (
        <div className="py-12 flex flex-col items-center gap-2 text-muted-foreground">
          <Activity className="w-8 h-8 opacity-30" strokeWidth={1.5} />
          <span className="text-sm">No activity recorded yet.</span>
        </div>
      ) : (
        Object.entries(groups).map(([group, entries]) =>
          entries.length > 0 ? (
            <div key={group}>
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">{group}</div>
              <div className="space-y-2">
                {entries.map((entry) => (
                  <div key={entry.id} className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 text-sm">
                      {entry.actorPhoto ? (
                        <img src={entry.actorPhoto} alt="" className="w-8 h-8 rounded-full object-cover" />
                      ) : (
                        ACTION_ICONS[entry.action] ?? <Activity className="w-4 h-4 text-muted-foreground" strokeWidth={1.5} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm">
                        {entry.actorName && <span className="font-medium">{entry.actorName} </span>}
                        <span className="text-muted-foreground">{entry.description ?? entry.action?.replace(/_/g, " ")}</span>
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {new Date(entry.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null
        )
      )}
    </div>
  );
}

// ── Closure Tab ────────────────────────────────────────────────────────────────

const CLOSURE_ITEMS = [
  "All tasks completed",
  "Go-live confirmed",
  "UAT sign-off received",
  "Training completed",
  "Handover documentation submitted",
  "Billing updated",
  "Client contacts updated in system",
  "Final MOM sent to client",
  "CSAT survey sent",
  "Account transitioned to maintenance mode",
] as const;

function ClosureTab({ clientId }: { clientId: string }) {
  const [checked, setChecked] = useState<Record<string, boolean>>(
    Object.fromEntries(CLOSURE_ITEMS.map((item) => [item, false]))
  );
  const [notes, setNotes] = useState<Record<string, string>>(
    Object.fromEntries(CLOSURE_ITEMS.map((item) => [item, ""]))
  );
  const [signature, setSignature] = useState({ cstName: "", date: "" });

  const allChecked = CLOSURE_ITEMS.every((item) => checked[item]);
  const checkedCount = CLOSURE_ITEMS.filter((item) => checked[item]).length;

  return (
    <div className="p-6 space-y-4 max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold text-foreground">Project Closure Checklist</div>
          <div className="text-xs text-muted-foreground mt-0.5">{checkedCount} of {CLOSURE_ITEMS.length} items completed</div>
        </div>
        <div className="h-2 w-40 bg-gray-100 rounded-full overflow-hidden">
          <div
            className={cn("h-full rounded-full transition-all", allChecked ? "bg-green-500" : "bg-blue-500")}
            style={{ width: `${(checkedCount / CLOSURE_ITEMS.length) * 100}%` }}
          />
        </div>
      </div>

      <div className="space-y-2">
        {CLOSURE_ITEMS.map((item) => (
          <div key={item} className={cn("bg-white border rounded-lg p-3 transition-colors", checked[item] ? "border-green-200 bg-green-50" : "border-border")}>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={checked[item]}
                onChange={(e) => setChecked((p) => ({ ...p, [item]: e.target.checked }))}
                className="mt-0.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <div className="flex-1 min-w-0">
                <div className={cn("text-sm", checked[item] ? "line-through text-muted-foreground" : "text-foreground")}>{item}</div>
                {checked[item] && (
                  <input
                    className="mt-1.5 w-full h-7 px-2 text-xs border border-border rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
                    value={notes[item]}
                    onChange={(e) => setNotes((p) => ({ ...p, [item]: e.target.value }))}
                    placeholder="Optional note…"
                    onClick={(e) => e.stopPropagation()}
                  />
                )}
              </div>
            </label>
          </div>
        ))}
      </div>

      <div className="bg-white border border-border rounded-lg p-4 space-y-3">
        <div className="text-sm font-medium">Sign Off</div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">CST Name</label>
            <input
              className="w-full h-8 px-3 text-sm border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-ring"
              value={signature.cstName}
              onChange={(e) => setSignature((p) => ({ ...p, cstName: e.target.value }))}
              placeholder="Your name"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Date</label>
            <input
              type="date"
              className="w-full h-8 px-3 text-sm border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-ring"
              value={signature.date}
              onChange={(e) => setSignature((p) => ({ ...p, date: e.target.value }))}
            />
          </div>
        </div>
        <div className="relative group inline-block">
          <button
            disabled={!allChecked || !signature.cstName || !signature.date}
            className={cn(
              "flex items-center gap-1.5 h-8 px-4 text-sm rounded transition-colors",
              allChecked && signature.cstName && signature.date
                ? "bg-green-600 text-white hover:bg-green-700"
                : "bg-gray-100 text-muted-foreground cursor-not-allowed border border-input"
            )}
          >
            <ClipboardList className="w-3.5 h-3.5" strokeWidth={2} />
            Sign Off Project
          </button>
          {!allChecked && (
            <div className="absolute left-0 top-full mt-1 bg-gray-800 text-white text-xs rounded px-2 py-1 whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none z-10">
              Complete all checklist items first
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ComingSoon({ module }: { module: string }) {
  return (
    <div className="p-6 flex flex-col items-center justify-center gap-2 pt-16">
      <div className="text-4xl">🚧</div>
      <p className="text-sm font-medium text-foreground">{module} — Coming in Phase 2</p>
      <p className="text-xs text-muted-foreground">This module is being built. Check back soon.</p>
    </div>
  );
}

function Dash() {
  return <span className="text-muted-foreground/40">—</span>;
}
