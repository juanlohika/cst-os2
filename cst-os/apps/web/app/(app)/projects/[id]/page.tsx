"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Edit2, Check, X, AlertTriangle, CheckCircle2, Clock, Circle, Calendar, FileText, Layers, Share2, Copy, ExternalLink, Shield, Plus, GitBranch, MessageSquare, BookOpen, Activity, Pencil, ChevronDown, Loader2 } from "lucide-react";
import { TasksTable } from "@/components/tasks";
import type { Task } from "@/components/tasks";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn, formatDate, STATUS_COLORS, PRIORITY_COLORS, PRIORITY_LABELS } from "@/lib/utils";

// ── Types ──────────────────────────────────────────────────────────────────────

interface TeamMember {
  projectRole: string;
  raciRole: string;
  user: { id: string; fullName: string; role: string; profilePhotoUrl: string | null; email?: string };
}

interface ExternalContact {
  contactId: string;
  raciRole: string;
  notes: string | null;
  contact: { id: string; fullName: string; position: string | null; email: string | null; mobile: string | null; contactType: string };
}

interface Milestone {
  id: string;
  title: string;
  dueDate: string | null;
  status: string;
  description: string | null;
}

// Task type imported from shared components

interface RiskItem {
  id: string;
  category: string | null;
  description: string;
  likelihood: string | null;
  impact: string | null;
  status: string;
  mitigationPlan: string | null;
}

interface ProjectDetail {
  id: string;
  projectName: string;
  projectType: string;
  phase: string;
  status: string;
  priority: string | null;
  planningStatus: string;
  riskLevel: string | null;
  startDate: string | null;
  targetGoLiveDate: string | null;
  actualGoLiveDate: string | null;
  estimatedManhours: number | null;
  actualManhours: number | null;
  scopeDescription: string | null;
  riskNotes: string | null;
  client: { id: string; companyName: string; status: string };
  pm: { id: string; fullName: string; email: string; profilePhotoUrl?: string | null } | null;
  assignedPmId: string | null;
  teamMembers: TeamMember[];
  externalContacts: ExternalContact[];
  milestones: Milestone[];
  tasks: Task[];
  riskItems: RiskItem[];
  _count: { tasks: number; milestones: number; rfas: number; brds: number; meetings: number };
}

// ── Constants ──────────────────────────────────────────────────────────────────

const TABS = [
  "Overview", "Timeline", "Recommendation", "Tasks",
  "Milestones", "Team", "Meetings", "BRD & Docs",
  "RFAs", "Risks & Issues", "Process Flows", "Turnover",
  "Communications", "Learnings", "Activity",
] as const;
type Tab = typeof TABS[number];

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft", active: "Active", on_hold: "On Hold", completed: "Completed", cancelled: "Cancelled",
};
const PHASE_LABELS: Record<string, string> = {
  discovery: "Discovery", analysis: "Analysis", development: "Development",
  uat: "UAT", go_live: "Go-Live", hypercare: "Hypercare",
  completed: "Completed", turnover_to_maintenance: "Maintenance",
};
const TYPE_LABELS: Record<string, string> = {
  new_implementation: "New Implementation", re_implementation: "Re-Implementation",
  expansion: "Expansion", customization: "Customization",
};
const TASK_STATUS_COLORS: Record<string, string> = {
  todo: "text-gray-500", in_progress: "text-blue-600", for_review: "text-purple-600",
  blocked: "text-red-600", done: "text-green-600", cancelled: "text-gray-400",
};
const TASK_STATUS_LABELS: Record<string, string> = {
  todo: "To Do", in_progress: "In Progress", for_review: "For Review",
  blocked: "Blocked", done: "Done", cancelled: "Cancelled",
};

// ── Page ───────────────────────────────────────────────────────────────────────

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { token, user } = useAuth();
  const { toast } = useToast();

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("Overview");
  const [editing, setEditing] = useState(false);
  const [editValues, setEditValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [portalModal, setPortalModal] = useState(false);
  const [portalTokens, setPortalTokens] = useState<any[]>([]);
  const [portalLoading, setPortalLoading] = useState(false);

  // Related data for tabs
  const [meetings, setMeetings] = useState<any[]>([]);
  const [brds, setBrds] = useState<any[]>([]);
  const [rfas, setRfas] = useState<any[]>([]);
  const [tabLoading, setTabLoading] = useState(false);

  // New tab data
  const [processFlows, setProcessFlows] = useState<any[]>([]);
  const [communications, setCommunications] = useState<any[]>([]);
  const [learnings, setLearnings] = useState<any[]>([]);
  const [activityLog, setActivityLog] = useState<any[]>([]);
  const [newTabLoading, setNewTabLoading] = useState(false);
  const [turnoverChecklist, setTurnoverChecklist] = useState<boolean[]>(Array(10).fill(false));

  const canEdit = user?.role === "super_admin" || user?.role === "manager" || user?.role === "supervisor";

  function fetchProject() {
    if (!token || !id) return;
    setLoading(true);
    api.get<ProjectDetail>(`/projects/${id}`, token ?? undefined)
      .then(setProject)
      .catch((err: any) => toast(err?.message ?? "Failed to load project", "error"))
      .finally(() => setLoading(false));
  }

  useEffect(() => { fetchProject(); }, [token, id]);

  useEffect(() => {
    if (!token || !id) return;
    if (activeTab === "Meetings" && meetings.length === 0) {
      setTabLoading(true);
      api.get<any>(`/meetings?projectId=${id}`, token)
        .then(r => setMeetings(r.data ?? []))
        .catch(() => {})
        .finally(() => setTabLoading(false));
    } else if (activeTab === "BRD & Docs" && brds.length === 0) {
      setTabLoading(true);
      api.get<any>(`/brds?projectId=${id}`, token)
        .then(r => setBrds(r.data ?? []))
        .catch(() => {})
        .finally(() => setTabLoading(false));
    } else if (activeTab === "RFAs" && rfas.length === 0) {
      setTabLoading(true);
      api.get<any>(`/rfas?projectId=${id}`, token)
        .then(r => setRfas(r.data ?? []))
        .catch(() => {})
        .finally(() => setTabLoading(false));
    } else if (activeTab === "Process Flows" && processFlows.length === 0) {
      setNewTabLoading(true);
      api.get<any>(`/process-flows?projectId=${id}`, token)
        .then(r => setProcessFlows(r.data ?? []))
        .catch(() => {})
        .finally(() => setNewTabLoading(false));
    } else if (activeTab === "Communications" && communications.length === 0) {
      setNewTabLoading(true);
      api.get<any>(`/communications?projectId=${id}`, token)
        .then(r => setCommunications(r.data ?? []))
        .catch(() => {})
        .finally(() => setNewTabLoading(false));
    } else if (activeTab === "Learnings" && learnings.length === 0) {
      setNewTabLoading(true);
      api.get<any>(`/learnings?projectId=${id}`, token)
        .then(r => setLearnings(r.data ?? []))
        .catch(() => {})
        .finally(() => setNewTabLoading(false));
    } else if (activeTab === "Activity" && activityLog.length === 0) {
      setNewTabLoading(true);
      api.get<any>(`/activity?entityType=project&entityId=${id}`, token)
        .then(r => setActivityLog(r.data ?? []))
        .catch(() => {})
        .finally(() => setNewTabLoading(false));
    }
  }, [token, id, activeTab]);

  function startEdit() {
    if (!project) return;
    setEditValues({
      projectName: project.projectName,
      status: project.status,
      priority: project.priority ?? "",
      phase: project.phase,
      riskLevel: project.riskLevel ?? "",
      scopeDescription: project.scopeDescription ?? "",
      riskNotes: project.riskNotes ?? "",
      startDate: project.startDate?.split("T")[0] ?? "",
      targetGoLiveDate: project.targetGoLiveDate?.split("T")[0] ?? "",
    });
    setEditing(true);
  }

  async function handleSave() {
    if (!token || !project) return;
    setSaving(true);
    try {
      await api.patch(`/projects/${project.id}`, {
        projectName: editValues.projectName || undefined,
        status: editValues.status || undefined,
        priority: editValues.priority || undefined,
        phase: editValues.phase || undefined,
        riskLevel: editValues.riskLevel || undefined,
        scopeDescription: editValues.scopeDescription || undefined,
        riskNotes: editValues.riskNotes || undefined,
        startDate: editValues.startDate || undefined,
        targetGoLiveDate: editValues.targetGoLiveDate || undefined,
      }, token);
      setEditing(false);
      toast("Project saved", "success");
      fetchProject();
    } catch (err: any) {
      toast(err?.message ?? "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  function loadPortalTokens() {
    if (!token || !id) return;
    setPortalLoading(true);
    api.get<any[]>(`/projects/${id}/portal-tokens`, token)
      .then(setPortalTokens)
      .catch(() => {})
      .finally(() => setPortalLoading(false));
  }

  async function createPortalToken() {
    if (!token || !id) return;
    setPortalLoading(true);
    try {
      const t = await api.post<any>(`/projects/${id}/portal-tokens`, {}, token);
      setPortalTokens((prev) => [t, ...prev]);
      toast("Portal link created", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to create link", "error");
    } finally {
      setPortalLoading(false);
    }
  }

  async function revokePortalToken(tokenId: string) {
    if (!token) return;
    try {
      await api.patch(`/portal-tokens/${tokenId}/revoke`, {}, token);
      setPortalTokens((prev) => prev.map((t) => t.id === tokenId ? { ...t, isActive: false } : t));
      toast("Link revoked", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to revoke", "error");
    }
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <span className="text-sm text-muted-foreground">Loading...</span>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <span className="text-sm text-muted-foreground">Project not found</span>
        <Button variant="outline" size="sm" onClick={() => router.push("/projects")}>Back to Projects</Button>
      </div>
    );
  }

  const riskColor = project.riskLevel === "critical" ? "text-red-600" : project.riskLevel === "high" ? "text-orange-500" : project.riskLevel === "medium" ? "text-amber-500" : "text-green-600";

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="border-b border-border bg-white px-6 py-4 flex-shrink-0">
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
          <Link href="/projects" className="hover:text-foreground flex items-center gap-1">
            <ArrowLeft className="w-3 h-3" strokeWidth={2} />
            Projects
          </Link>
          <span>/</span>
          <Link href={`/clients/${project.client.id}`} className="hover:text-foreground">{project.client.companyName}</Link>
          <span>/</span>
          <span className="text-foreground font-medium">{project.projectName}</span>
          {project.planningStatus === "projected" && (
            <span className="ml-1 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-violet-100 text-violet-700 border border-violet-200 uppercase tracking-wide">
              Projected
            </span>
          )}
        </div>

        {project.planningStatus === "projected" && (
          <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-lg bg-violet-50 border border-violet-200 text-xs text-violet-800">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-500 flex-shrink-0" />
            This is a <strong>projected project</strong> used for workforce planning. It is not an official engagement.
          </div>
        )}

        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            {editing ? (
              <input
                value={editValues.projectName}
                onChange={(e) => setEditValues((p) => ({ ...p, projectName: e.target.value }))}
                className="text-xl font-bold border-b-2 border-blue-500 bg-transparent focus:outline-none w-96"
                autoFocus
              />
            ) : (
              <h1 className="text-xl font-bold text-foreground">{project.projectName}</h1>
            )}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm text-muted-foreground">{TYPE_LABELS[project.projectType] ?? project.projectType}</span>
              <span className="text-muted-foreground">·</span>
              <span className="text-sm text-muted-foreground bg-gray-100 px-2 py-0.5 rounded-full">
                {PHASE_LABELS[project.phase] ?? project.phase}
              </span>
              <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", STATUS_COLORS[project.status])}>
                {STATUS_LABELS[project.status] ?? project.status}
              </span>
              {project.priority && (
                <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", PRIORITY_COLORS[project.priority])}>
                  {PRIORITY_LABELS[project.priority]}
                </span>
              )}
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
            <button
              onClick={() => { setPortalModal(true); loadPortalTokens(); }}
              className="flex items-center gap-1 h-8 px-3 text-sm rounded border border-input hover:bg-gray-50 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" strokeWidth={2} /> Share Portal
            </button>
          </div>
        </div>
      </div>

      {/* Stats bar */}
      <div className="border-b border-border bg-white px-6 py-2 flex gap-6 flex-shrink-0">
        <StatItem label="Tasks" value={project._count.tasks} />
        <StatItem label="Milestones" value={project._count.milestones} />
        <StatItem label="Team" value={project.teamMembers.length} />
        <StatItem label="RFAs" value={project._count.rfas} />
        <StatItem label="BRDs" value={project._count.brds} />
        <StatItem label="Meetings" value={project._count.meetings} />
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
          <OverviewTab project={project} editing={editing} editValues={editValues} setEditValues={setEditValues} />
        )}
        {activeTab === "Milestones" && <MilestonesTab milestones={project.milestones} />}
        {activeTab === "Tasks" && (
          <TasksTab
            tasks={project.tasks}
            projectId={project.id}
            token={token ?? undefined}
          />
        )}
        {activeTab === "Team" && token && (
          <TeamTab project={project} token={token} onRefresh={fetchProject} />
        )}
        {activeTab === "Risks & Issues" && <RisksTab riskItems={project.riskItems} />}
        {activeTab === "Meetings" && <ProjectMeetingsTab meetings={meetings} loading={tabLoading} />}
        {activeTab === "BRD & Docs" && <ProjectBrdsTab brds={brds} loading={tabLoading} />}
        {activeTab === "RFAs" && <ProjectRfasTab rfas={rfas} loading={tabLoading} />}
        {activeTab === "Timeline" && (
          <TimelineTab project={project} />
        )}
        {activeTab === "Recommendation" && (
          <RecommendationTab project={project} />
        )}
        {activeTab === "Process Flows" && (
          <ProcessFlowsTab
            flows={processFlows}
            loading={newTabLoading}
            token={token ?? undefined}
            projectId={id}
            clientId={project.client?.id}
            onFlowUpdated={(updated) =>
              setProcessFlows((prev) => prev.map((f) => (f.id === updated.id ? updated : f)))
            }
            onFlowAdded={(added) => setProcessFlows((prev) => [...prev, added])}
          />
        )}
        {activeTab === "Turnover" && (
          <TurnoverTab checklist={turnoverChecklist} setChecklist={setTurnoverChecklist} />
        )}
        {activeTab === "Communications" && (
          <CommunicationsTab
            communications={communications}
            setCommunications={setCommunications}
            loading={newTabLoading}
            projectId={project.id}
            token={token ?? undefined}
          />
        )}
        {activeTab === "Learnings" && (
          <LearningsTab
            learnings={learnings}
            setLearnings={setLearnings}
            loading={newTabLoading}
            projectId={project.id}
            clientId={project.client?.id}
            token={token ?? undefined}
          />
        )}
        {activeTab === "Activity" && (
          <ActivityTab activityLog={activityLog} loading={newTabLoading} />
        )}
      </div>

      {/* Share Portal Modal */}
      {portalModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-border shadow-modal w-full max-w-lg flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-600" strokeWidth={2} />
                <h2 className="text-sm font-semibold">Client Portal — Share Links</h2>
              </div>
              <button onClick={() => setPortalModal(false)} className="p-1 rounded hover:bg-gray-100 transition-colors">
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>

            <div className="p-5 flex flex-col gap-4">
              <p className="text-xs text-muted-foreground">
                Share a secure link with your client to give them a read-only view of project progress, milestones, and their action items. Internal data is never exposed.
              </p>

              <button
                onClick={createPortalToken}
                disabled={portalLoading}
                className="flex items-center gap-2 h-9 px-4 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors w-fit"
              >
                <Share2 className="w-3.5 h-3.5" strokeWidth={2} />
                Generate New Link
              </button>

              {portalTokens.length === 0 && !portalLoading && (
                <p className="text-xs text-muted-foreground text-center py-4">No portal links yet. Generate one above.</p>
              )}

              <div className="flex flex-col gap-2">
                {portalTokens.map((pt) => {
                  const url = `${typeof window !== "undefined" ? window.location.origin : ""}/portal/${pt.token}`;
                  return (
                    <div key={pt.id} className={cn(
                      "flex items-center gap-3 p-3 rounded-lg border text-xs",
                      pt.isActive ? "border-border bg-gray-50" : "border-dashed border-gray-200 bg-gray-50/50 opacity-60",
                    )}>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={cn("font-medium", pt.isActive ? "text-foreground" : "text-muted-foreground line-through")}>
                            {url.length > 48 ? url.slice(0, 48) + "…" : url}
                          </span>
                          {!pt.isActive && <span className="text-[10px] text-red-500 font-medium">Revoked</span>}
                        </div>
                        <span className="text-muted-foreground">
                          Created {new Date(pt.createdAt).toLocaleDateString()}
                          {pt.passcodeHash && " · Passcode protected"}
                        </span>
                      </div>
                      {pt.isActive && (
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <button
                            onClick={() => { navigator.clipboard.writeText(url); toast("Link copied!", "success"); }}
                            className="p-1.5 rounded hover:bg-gray-200 transition-colors"
                            title="Copy link"
                          >
                            <Copy className="w-3.5 h-3.5" strokeWidth={2} />
                          </button>
                          <a href={url} target="_blank" rel="noopener noreferrer" className="p-1.5 rounded hover:bg-gray-200 transition-colors" title="Open portal">
                            <ExternalLink className="w-3.5 h-3.5" strokeWidth={2} />
                          </a>
                          <button
                            onClick={() => revokePortalToken(pt.id)}
                            className="p-1.5 rounded hover:bg-red-100 text-red-500 transition-colors"
                            title="Revoke link"
                          >
                            <X className="w-3.5 h-3.5" strokeWidth={2} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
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
      <span className="text-sm text-muted-foreground w-36 flex-shrink-0">{label}</span>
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

function Dash() {
  return <span className="text-muted-foreground/40">—</span>;
}

function OverviewTab({
  project,
  editing,
  editValues,
  setEditValues,
}: {
  project: ProjectDetail;
  editing: boolean;
  editValues: Record<string, string>;
  setEditValues: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}) {
  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setEditValues((p) => ({ ...p, [key]: e.target.value }));

  return (
    <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 flex flex-col gap-4">
        <SectionCard title="Project Info">
          <InfoRow label="Client">
            <Link href={`/clients/${project.client.id}`} className="text-blue-600 hover:underline">{project.client.companyName}</Link>
          </InfoRow>
          <InfoRow label="Type">{TYPE_LABELS[project.projectType] ?? project.projectType}</InfoRow>
          <InfoRow label="Status">
            {editing ? (
              <select value={editValues.status} onChange={set("status")}
                className="border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm cursor-pointer">
                {Object.entries({ draft: "Draft", active: "Active", on_hold: "On Hold", completed: "Completed", cancelled: "Cancelled" }).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            ) : (STATUS_LABELS[project.status] ?? project.status)}
          </InfoRow>
          <InfoRow label="Phase">
            {editing ? (
              <select value={editValues.phase} onChange={set("phase")}
                className="border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm cursor-pointer">
                {Object.entries(PHASE_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            ) : (PHASE_LABELS[project.phase] ?? project.phase)}
          </InfoRow>
          <InfoRow label="Priority">
            {editing ? (
              <select value={editValues.priority} onChange={set("priority")}
                className="border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm cursor-pointer">
                <option value="">—</option>
                {Object.entries(PRIORITY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            ) : project.priority ? PRIORITY_LABELS[project.priority] ?? project.priority : <Dash />}
          </InfoRow>
          <InfoRow label="Risk Level">
            {editing ? (
              <select value={editValues.riskLevel} onChange={set("riskLevel")}
                className="border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm cursor-pointer">
                <option value="">—</option>
                {["low", "medium", "high", "critical"].map((v) => (
                  <option key={v} value={v}>{v.charAt(0).toUpperCase() + v.slice(1)}</option>
                ))}
              </select>
            ) : project.riskLevel ? (
              <span className={cn("font-medium", project.riskLevel === "critical" ? "text-red-600" : project.riskLevel === "high" ? "text-orange-500" : project.riskLevel === "medium" ? "text-amber-500" : "text-green-600")}>
                {project.riskLevel.charAt(0).toUpperCase() + project.riskLevel.slice(1)}
              </span>
            ) : <Dash />}
          </InfoRow>
        </SectionCard>

        <SectionCard title="Timeline">
          <InfoRow label="Start Date">
            {editing ? (
              <input type="date" value={editValues.startDate} onChange={set("startDate")}
                className="border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm" />
            ) : (formatDate(project.startDate) || <Dash />)}
          </InfoRow>
          <InfoRow label="Target Go-Live">
            {editing ? (
              <input type="date" value={editValues.targetGoLiveDate} onChange={set("targetGoLiveDate")}
                className="border-b border-input bg-transparent focus:outline-none focus:border-blue-500 text-sm" />
            ) : (formatDate(project.targetGoLiveDate) || <Dash />)}
          </InfoRow>
          <InfoRow label="Actual Go-Live">{formatDate(project.actualGoLiveDate) || <Dash />}</InfoRow>
          {(project.estimatedManhours != null || project.actualManhours != null) && (
            <InfoRow label="Manhours">
              <span>{project.actualManhours ?? 0}h actual / {project.estimatedManhours ?? 0}h estimated</span>
            </InfoRow>
          )}
        </SectionCard>

        <SectionCard title="Scope">
          {editing ? (
            <textarea value={editValues.scopeDescription} onChange={set("scopeDescription")} rows={4}
              placeholder="Scope description..."
              className="w-full text-sm border border-input rounded p-2 focus:outline-none focus:ring-1 focus:ring-ring resize-none" />
          ) : project.scopeDescription ? (
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{project.scopeDescription}</p>
          ) : <Dash />}
        </SectionCard>

        {(editing || project.riskNotes) && (
          <SectionCard title="Risk Notes">
            {editing ? (
              <textarea value={editValues.riskNotes} onChange={set("riskNotes")} rows={3}
                placeholder="Risk notes..."
                className="w-full text-sm border border-input rounded p-2 focus:outline-none focus:ring-1 focus:ring-ring resize-none" />
            ) : (
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">{project.riskNotes}</p>
            )}
          </SectionCard>
        )}
      </div>

      <div className="flex flex-col gap-4">
        <SectionCard title="Project Manager">
          {project.pm ? (
            <div className="flex items-center gap-2.5">
              <Avatar name={project.pm.fullName} src={project.pm.profilePhotoUrl} size="sm" />
              <div>
                <div className="text-sm font-medium">{project.pm.fullName}</div>
                <div className="text-xs text-muted-foreground">{project.pm.email}</div>
              </div>
            </div>
          ) : <Dash />}
        </SectionCard>

        <SectionCard title="Progress">
          {project.milestones.length > 0 ? (
            <div className="flex flex-col gap-2">
              {project.milestones.slice(0, 5).map((m) => (
                <div key={m.id} className="flex items-center gap-2">
                  {m.status === "completed" ? (
                    <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" strokeWidth={2} />
                  ) : (
                    <Circle className="w-4 h-4 text-gray-300 flex-shrink-0" strokeWidth={2} />
                  )}
                  <span className={cn("text-xs truncate", m.status === "completed" ? "line-through text-muted-foreground" : "text-foreground")}>
                    {m.title}
                  </span>
                </div>
              ))}
              {project.milestones.length > 5 && (
                <button className="text-xs text-blue-600 hover:underline text-left mt-1">
                  +{project.milestones.length - 5} more milestones
                </button>
              )}
            </div>
          ) : <Dash />}
        </SectionCard>

        {project.riskItems.length > 0 && (
          <SectionCard title="Open Risks">
            <div className="flex flex-col gap-2">
              {project.riskItems.slice(0, 3).map((r) => (
                <div key={r.id} className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" strokeWidth={2} />
                  <p className="text-xs text-muted-foreground line-clamp-2">{r.description}</p>
                </div>
              ))}
            </div>
          </SectionCard>
        )}
      </div>
    </div>
  );
}

function MilestonesTab({ milestones }: { milestones: Milestone[] }) {
  if (milestones.length === 0) {
    return (
      <div className="p-6 flex items-center justify-center">
        <span className="text-sm text-muted-foreground">No milestones defined yet.</span>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="bg-white rounded-lg border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-border">
            <tr>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Milestone</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Due Date</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {milestones.map((m) => (
              <tr key={m.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    {m.status === "completed" ? (
                      <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" strokeWidth={2} />
                    ) : (
                      <Clock className="w-4 h-4 text-gray-400 flex-shrink-0" strokeWidth={2} />
                    )}
                    <span className={cn("font-medium", m.status === "completed" ? "line-through text-muted-foreground" : "text-foreground")}>
                      {m.title}
                    </span>
                  </div>
                  {m.description && <p className="text-xs text-muted-foreground mt-0.5 ml-6">{m.description}</p>}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{formatDate(m.dueDate) || "—"}</td>
                <td className="px-4 py-3">
                  <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", STATUS_COLORS[m.status] ?? "bg-gray-50 text-gray-600 border-gray-200")}>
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

// TaskAddForm / TaskRow / TasksTab replaced with shared TasksTable component


function TasksTab({
  tasks,
  projectId,
  token,
}: {
  tasks: Task[];
  projectId: string;
  token?: string;
}) {
  if (!token) return null;
  return (
    <div className="p-6">
      <TasksTable initialTasks={tasks} projectId={projectId} token={token} editable={true} />
    </div>
  );
}


const PROJECT_ROLES = [
  { value: "project_manager", label: "Project Manager" },
  { value: "project_support", label: "Project Support" },
  { value: "consultant", label: "Consultant" },
  { value: "observer", label: "Observer" },
];
const RACI_ROLES = [
  { value: "responsible", label: "R - Responsible", desc: "Does the work" },
  { value: "accountable", label: "A - Accountable", desc: "Owns / approves" },
  { value: "consulted", label: "C - Consulted", desc: "Provides input" },
  { value: "informed", label: "I - Informed", desc: "Notified only" },
];
const RACI_COLORS: Record<string, string> = {
  responsible: "text-blue-700 bg-blue-50 border-blue-200",
  accountable: "text-purple-700 bg-purple-50 border-purple-200",
  consulted: "text-amber-700 bg-amber-50 border-amber-200",
  informed: "text-gray-600 bg-gray-50 border-gray-200",
};

function TeamTab({
  project,
  token,
  onRefresh,
}: {
  project: ProjectDetail;
  token: string;
  onRefresh: () => void;
}) {
  const { toast } = useToast();
  const [users, setUsers] = useState<{ id: string; fullName: string; role: string }[]>([]);
  const [clientContacts, setClientContacts] = useState<ExternalContact["contact"][]>([]);
  const [showAddMember, setShowAddMember] = useState(false);
  const [showAddExternal, setShowAddExternal] = useState(false);
  const [addMemberForm, setAddMemberForm] = useState({ userId: "", projectRole: "project_support", raciRole: "responsible" });
  const [addExternalForm, setAddExternalForm] = useState({ contactId: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [raciSelections, setRaciSelections] = useState<string[]>(["responsible"]);
  const [raciDropdownOpen, setRaciDropdownOpen] = useState(false);
  const [extRaciSelections, setExtRaciSelections] = useState<string[]>(["informed"]);
  const [extRaciDropdownOpen, setExtRaciDropdownOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editMemberForm, setEditMemberForm] = useState({ projectRole: "", raciSelections: ["R"] });
  const [editMemberRaciOpen, setEditMemberRaciOpen] = useState(false);

  useEffect(() => {
    if (!token) return;
    api.get<{ data: typeof users }>("/users?limit=200", token).then(r => setUsers(r.data ?? [])).catch(() => {});
    api.get<typeof clientContacts>(`/projects/${project.id}/client-contacts`, token).then(r => setClientContacts(Array.isArray(r) ? r : [])).catch(() => {});
  }, [token, project.id]);

  function toggleUserSelection(userId: string) {
    setSelectedUserIds(prev => prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]);
  }

  function toggleRaciSelection(value: string) {
    setRaciSelections(prev => prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value]);
  }

  async function handleAddMember() {
    if (selectedUserIds.length === 0) return;
    setSaving(true);
    const raciString = raciSelections.map(r => r.charAt(0).toUpperCase()).join(",") || "R";
    try {
      await Promise.all(selectedUserIds.map(userId =>
        api.post(`/projects/${project.id}/team`, {
          userId,
          projectRole: addMemberForm.projectRole,
          raciRole: raciString,
        }, token)
      ));
      toast(`${selectedUserIds.length > 1 ? `${selectedUserIds.length} members` : "Team member"} added`, "success");
      setShowAddMember(false);
      setSelectedUserIds([]);
      setRaciSelections(["responsible"]);
      onRefresh();
    } catch { toast("Failed to add member", "error"); } finally { setSaving(false); }
  }

  async function handleRemoveMember(userId: string) {
    if (!confirm("Remove this team member?")) return;
    try {
      await api.delete(`/projects/${project.id}/team/${userId}`, token);
      toast("Member removed", "success");
      onRefresh();
    } catch { toast("Failed to remove", "error"); }
  }

  async function handleAddExternal() {
    if (!addExternalForm.contactId) return;
    setSaving(true);
    const raciRoles = extRaciSelections.map(r => r.charAt(0).toUpperCase()).join(",") || "I";
    try {
      await api.post(`/projects/${project.id}/external-contacts`, { ...addExternalForm, raciRoles }, token);
      toast("External contact added", "success");
      setShowAddExternal(false);
      setExtRaciSelections(["informed"]);
      onRefresh();
    } catch { toast("Failed to add contact", "error"); } finally { setSaving(false); }
  }

  function startEditMember(m: typeof project.teamMembers[0]) {
    const rawRaci = (m as any).raciRoles ?? (m as any).raciRole ?? "R";
    setEditMemberForm({
      projectRole: m.projectRole ?? "project_support",
      raciSelections: rawRaci.split(",").map((s: string) => s.trim()),
    });
    setEditingMemberId(m.user.id);
    setEditMemberRaciOpen(false);
  }

  async function handleSaveEditMember(userId: string) {
    setSaving(true);
    const raciRoles = editMemberForm.raciSelections.map(r => r.charAt(0).toUpperCase()).join(",") || "R";
    try {
      await api.post(`/projects/${project.id}/team`, { userId, projectRole: editMemberForm.projectRole, raciRole: raciRoles }, token);
      toast("Updated", "success");
      setEditingMemberId(null);
      onRefresh();
    } catch { toast("Failed to update", "error"); } finally { setSaving(false); }
  }

  async function handleRemoveExternal(contactId: string) {
    if (!confirm("Remove this external contact?")) return;
    try {
      await api.delete(`/projects/${project.id}/external-contacts/${contactId}`, token);
      toast("Removed", "success");
      onRefresh();
    } catch { toast("Failed to remove", "error"); }
  }

  return (
    <div className="p-6 space-y-6">
      {/* Internal Team */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Internal Team</h3>
          <button onClick={() => setShowAddMember(v => !v)} className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700">
            <Plus className="w-3.5 h-3.5" strokeWidth={2.5} /> Add Member
          </button>
        </div>

        {showAddMember && (
          <div className="mb-3 bg-blue-50 border border-blue-200 rounded-lg p-3 flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Project Role</label>
                <select value={addMemberForm.projectRole} onChange={e => setAddMemberForm(p => ({ ...p, projectRole: e.target.value }))}
                  className="h-8 px-2 text-sm border border-input rounded bg-white w-full">
                  {PROJECT_ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </div>
              <div className="relative">
                <label className="text-xs text-muted-foreground block mb-1">RACI Roles</label>
                <button
                  type="button"
                  onClick={() => setRaciDropdownOpen(v => !v)}
                  className="h-8 px-2 text-sm border border-input rounded bg-white w-full text-left flex items-center justify-between"
                >
                  <span>{raciSelections.length > 0 ? raciSelections.map(r => r.charAt(0).toUpperCase()).join(", ") : "Select…"}</span>
                  <span className="text-muted-foreground text-xs">▾</span>
                </button>
                {raciDropdownOpen && (
                  <div className="absolute z-20 top-full mt-1 left-0 w-full bg-white border border-border rounded-lg shadow-lg p-1">
                    {RACI_ROLES.map(r => (
                      <label key={r.value} className="flex items-center gap-2 px-2 py-1.5 hover:bg-gray-50 rounded cursor-pointer">
                        <input
                          type="checkbox"
                          checked={raciSelections.includes(r.value)}
                          onChange={() => toggleRaciSelection(r.value)}
                          className="w-3.5 h-3.5 accent-blue-600"
                        />
                        <span className={cn("text-xs font-medium px-1 py-0.5 rounded border", RACI_COLORS[r.value])}>{r.label.split(" - ")[0]}</span>
                        <span className="text-xs text-muted-foreground">{r.desc}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {addMemberForm.projectRole === "project_manager" && (
              <p className="text-xs text-amber-600 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" strokeWidth={2} />
                This will replace the current PM assignment.
              </p>
            )}
            <div>
              <label className="text-xs text-muted-foreground block mb-1">
                Select Team Members
                {selectedUserIds.length > 0 && <span className="ml-2 text-blue-600 font-medium">{selectedUserIds.length} selected</span>}
              </label>
              <div className="max-h-40 overflow-y-auto border border-input rounded bg-white">
                {users.map(u => (
                  <label key={u.id} className="flex items-center gap-2 px-3 py-1.5 hover:bg-gray-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedUserIds.includes(u.id)}
                      onChange={() => toggleUserSelection(u.id)}
                      className="w-3.5 h-3.5 accent-blue-600"
                    />
                    <span className="text-sm text-foreground">{u.fullName}</span>
                    <span className="text-xs text-muted-foreground capitalize ml-auto">{u.role?.replace(/_/g, " ")}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={handleAddMember} disabled={selectedUserIds.length === 0 || saving}
                className="h-6 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50">
                {saving ? "Adding…" : selectedUserIds.length > 1 ? `Add ${selectedUserIds.length} Members` : "Add Member"}
              </button>
              <button onClick={() => { setShowAddMember(false); setSelectedUserIds([]); setRaciDropdownOpen(false); }} className="h-6 px-3 text-xs rounded border border-input hover:bg-white">Cancel</button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {project.pm && !project.teamMembers.find(m => m.user.id === project.pm!.id) && (
            <div className="bg-white border border-blue-200 rounded-lg p-4 flex items-start gap-3 group relative">
              <Avatar name={project.pm.fullName} src={project.pm.profilePhotoUrl} size="sm" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{project.pm.fullName}</div>
                <div className="text-xs text-blue-600 font-medium">Project Manager</div>
                <div className="flex gap-1 mt-1">
                  <span className={`text-[10px] px-1 py-0.5 rounded border font-medium ${RACI_COLORS.accountable}`}>A</span>
                </div>
              </div>
            </div>
          )}
          {project.teamMembers.map(m => {
            const rawRaci = (m as any).raciRoles ?? (m as any).raciRole ?? "R";
            const raciArr = rawRaci.split(",").map((s: string) => s.trim());
            const isEditing = editingMemberId === m.user.id;
            return (
              <div key={m.user.id} className="bg-white border border-border rounded-lg p-4 flex flex-col gap-2 group relative">
                {!isEditing && (
                  <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
                    <button onClick={() => startEditMember(m)}
                      className="p-1 rounded hover:bg-blue-50 text-muted-foreground hover:text-blue-600">
                      <Pencil className="w-3 h-3" strokeWidth={2} />
                    </button>
                    <button onClick={() => handleRemoveMember(m.user.id)}
                      className="p-1 rounded hover:bg-red-50 text-muted-foreground hover:text-red-600">
                      <Plus className="w-3 h-3 rotate-45" strokeWidth={2} />
                    </button>
                  </div>
                )}
                <div className="flex items-start gap-3">
                  <Avatar name={m.user.fullName} src={m.user.profilePhotoUrl} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{m.user.fullName}</div>
                    {!isEditing && (
                      <>
                        <div className="text-xs text-muted-foreground capitalize">{m.projectRole?.replace(/_/g, " ")}</div>
                        <div className="flex gap-1 mt-1 flex-wrap">
                          {raciArr.map((r: string) => {
                            const rInfo = RACI_ROLES.find(x => x.value === r || x.value.charAt(0).toUpperCase() === r);
                            return (
                              <span key={r} className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${rInfo ? RACI_COLORS[rInfo.value] : "text-gray-600 bg-gray-50 border-gray-200"}`} title={rInfo?.desc}>
                                {r.charAt(0).toUpperCase()}
                              </span>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                </div>
                {isEditing && (
                  <div className="flex flex-col gap-2 border-t border-border pt-2 mt-1">
                    <select value={editMemberForm.projectRole} onChange={e => setEditMemberForm(p => ({ ...p, projectRole: e.target.value }))}
                      className="h-7 px-2 text-xs border border-input rounded bg-white">
                      {PROJECT_ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                    <div className="relative">
                      <button onClick={() => setEditMemberRaciOpen(v => !v)}
                        className="h-7 px-2 text-xs border border-input rounded bg-white flex items-center justify-between w-full">
                        <span>{editMemberForm.raciSelections.length > 0 ? editMemberForm.raciSelections.map(r => r.charAt(0).toUpperCase()).join(", ") : "Select RACI…"}</span>
                        <ChevronDown className="w-3 h-3 ml-1 flex-shrink-0" strokeWidth={2} />
                      </button>
                      {editMemberRaciOpen && (
                        <div className="absolute z-50 top-full left-0 mt-1 bg-white border border-border rounded-lg shadow-lg py-1 w-full">
                          {RACI_ROLES.map(r => (
                            <label key={r.value} className="flex items-center gap-2 px-3 py-1.5 hover:bg-gray-50 cursor-pointer">
                              <input type="checkbox" checked={editMemberForm.raciSelections.includes(r.value) || editMemberForm.raciSelections.includes(r.value.charAt(0).toUpperCase())}
                                onChange={() => {
                                  setEditMemberForm(p => ({
                                    ...p,
                                    raciSelections: p.raciSelections.includes(r.value) || p.raciSelections.includes(r.value.charAt(0).toUpperCase())
                                      ? p.raciSelections.filter(v => v !== r.value && v !== r.value.charAt(0).toUpperCase())
                                      : [...p.raciSelections, r.value],
                                  }));
                                }} className="rounded" />
                              <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${RACI_COLORS[r.value]}`}>{r.value.charAt(0).toUpperCase()}</span>
                              <span className="text-xs text-muted-foreground">{r.desc}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-1.5">
                      <button onClick={() => handleSaveEditMember(m.user.id)} disabled={saving}
                        className="h-6 px-3 text-[10px] font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50">Save</button>
                      <button onClick={() => { setEditingMemberId(null); setEditMemberRaciOpen(false); }}
                        className="h-6 px-3 text-[10px] rounded border border-input hover:bg-gray-50">Cancel</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {project.teamMembers.length === 0 && !project.pm && (
            <p className="text-sm text-muted-foreground col-span-3">No team members yet.</p>
          )}
        </div>
      </div>

      {/* External Contacts */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">External Contacts (Client-Side)</h3>
          <button onClick={() => setShowAddExternal(v => !v)} className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium border border-border rounded hover:bg-gray-50">
            <Plus className="w-3.5 h-3.5" strokeWidth={2.5} /> Add Contact
          </button>
        </div>

        {showAddExternal && (
          <div className="mb-3 bg-gray-50 border border-border rounded-lg p-3 flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-2">
              <select value={addExternalForm.contactId} onChange={e => setAddExternalForm(p => ({ ...p, contactId: e.target.value }))}
                className="h-8 px-2 text-sm border border-input rounded bg-white col-span-2 sm:col-span-1">
                <option value="">Select client contact…</option>
                {clientContacts.map(c => <option key={c.id} value={c.id}>{c.fullName}{c.position ? ` · ${c.position}` : ""}</option>)}
              </select>
              <div className="relative">
                <button type="button" onClick={() => setExtRaciDropdownOpen(v => !v)}
                  className="h-8 px-2 text-sm border border-input rounded bg-white flex items-center justify-between w-full">
                  <span>{extRaciSelections.length > 0 ? extRaciSelections.map(r => r.charAt(0).toUpperCase()).join(", ") : "RACI…"}</span>
                  <ChevronDown className="w-3.5 h-3.5 ml-1 flex-shrink-0" strokeWidth={2} />
                </button>
                {extRaciDropdownOpen && (
                  <div className="absolute z-50 top-full left-0 mt-1 bg-white border border-border rounded-lg shadow-lg py-1 w-44">
                    {RACI_ROLES.map(r => (
                      <label key={r.value} className="flex items-center gap-2 px-3 py-1.5 hover:bg-gray-50 cursor-pointer">
                        <input type="checkbox" checked={extRaciSelections.includes(r.value)}
                          onChange={() => setExtRaciSelections(prev => prev.includes(r.value) ? prev.filter(v => v !== r.value) : [...prev, r.value])}
                          className="rounded" />
                        <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${RACI_COLORS[r.value]}`}>{r.value.charAt(0).toUpperCase()}</span>
                        <span className="text-xs text-muted-foreground">{r.desc}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <input value={addExternalForm.notes} onChange={e => setAddExternalForm(p => ({ ...p, notes: e.target.value }))}
              placeholder="Notes (e.g. UAT sign-off authority)" className="h-8 px-3 text-sm border border-input rounded bg-white" />
            <div className="flex gap-2">
              <button onClick={handleAddExternal} disabled={!addExternalForm.contactId || saving}
                className="h-6 px-3 text-xs font-medium bg-gray-800 text-white rounded hover:bg-gray-700 disabled:opacity-50">
                {saving ? "Adding…" : "Add"}
              </button>
              <button onClick={() => setShowAddExternal(false)} className="h-6 px-3 text-xs rounded border border-input hover:bg-white">Cancel</button>
            </div>
          </div>
        )}

        {project.externalContacts.length === 0 && !showAddExternal ? (
          <p className="text-sm text-muted-foreground">No external contacts added yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {project.externalContacts.map(ec => (
              <div key={ec.contactId} className="bg-white border border-border rounded-lg p-4 flex items-start gap-3 group relative">
                <button onClick={() => handleRemoveExternal(ec.contactId)}
                  className="absolute top-2 right-2 p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-red-50 text-muted-foreground hover:text-red-600">
                  <Plus className="w-3 h-3 rotate-45" strokeWidth={2} />
                </button>
                <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                  <Share2 className="w-4 h-4 text-gray-500" strokeWidth={2} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{ec.contact.fullName}</div>
                  <div className="text-xs text-muted-foreground">{ec.contact.position ?? "External"}</div>
                  {ec.notes && <div className="text-xs text-muted-foreground italic mt-0.5">{ec.notes}</div>}
                  <div className="flex gap-1 mt-1 flex-wrap">
                    {((ec as any).raciRoles ?? (ec as any).raciRole ?? "I").split(",").map((r: string) => {
                      const rVal = r.trim();
                      const rInfo = RACI_ROLES.find(x => x.value === rVal || x.value.charAt(0).toUpperCase() === rVal);
                      return (
                        <span key={rVal} className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${rInfo ? RACI_COLORS[rInfo.value] : "text-gray-600 bg-gray-50 border-gray-200"}`} title={rInfo?.desc}>
                          {rVal.charAt(0).toUpperCase()}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* RACI Legend */}
      <div className="border-t border-border pt-4">
        <p className="text-xs font-medium text-muted-foreground mb-2">RACI Legend</p>
        <div className="flex flex-wrap gap-2">
          {RACI_ROLES.map(r => (
            <div key={r.value} className={`flex items-center gap-1.5 text-xs px-2 py-1 rounded border ${RACI_COLORS[r.value]}`}>
              <span className="font-bold">{r.label.split(" - ")[0]}</span>
              <span>{r.desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RisksTab({ riskItems }: { riskItems: RiskItem[] }) {
  if (riskItems.length === 0) {
    return (
      <div className="p-6 flex flex-col items-center justify-center gap-2 pt-12">
        <CheckCircle2 className="w-8 h-8 text-green-500" strokeWidth={1.5} />
        <p className="text-sm text-muted-foreground">No open risks. Project is on track.</p>
      </div>
    );
  }

  return (
    <div className="p-6 flex flex-col gap-3">
      {riskItems.map((r) => (
        <div key={r.id} className="bg-white border border-border rounded-lg p-4">
          <div className="flex items-start justify-between gap-3 mb-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" strokeWidth={2} />
              <p className="text-sm font-medium text-foreground">{r.description}</p>
            </div>
            <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium flex-shrink-0",
              r.status === "open" ? "bg-red-50 text-red-700 border-red-200" : "bg-green-50 text-green-700 border-green-200"
            )}>
              {r.status}
            </span>
          </div>
          {r.category && <p className="text-xs text-muted-foreground ml-6">Category: {r.category}</p>}
          {r.mitigationPlan && (
            <p className="text-xs text-muted-foreground ml-6 mt-1">
              <span className="font-medium">Mitigation:</span> {r.mitigationPlan}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

const MEETING_TYPE_LABELS: Record<string, string> = {
  kickoff: "Kickoff", fit_gap: "Fit-Gap", courtesy_call: "Courtesy Call",
  uat_walkthrough: "UAT Walkthrough", training: "Training", internal: "Internal",
  escalation: "Escalation", go_live_review: "Go-Live Review", external: "External",
};

function TabEmptyState({ icon: Icon, message }: { icon: React.ElementType; message: string }) {
  return (
    <div className="p-6 flex flex-col items-center justify-center gap-2 pt-16">
      <Icon className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

function ProjectMeetingsTab({ meetings, loading }: { meetings: any[]; loading: boolean }) {
  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  if (meetings.length === 0) return <TabEmptyState icon={Calendar} message="No meetings recorded for this project." />;
  return (
    <div className="p-6">
      <div className="bg-white rounded-lg border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-border">
            <tr>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Title</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Type</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Date</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {meetings.map((m: any) => (
              <tr key={m.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{m.title}</td>
                <td className="px-4 py-3 text-muted-foreground">{MEETING_TYPE_LABELS[m.meetingType] ?? m.meetingType}</td>
                <td className="px-4 py-3 text-muted-foreground">{formatDate(m.meetingDate)}</td>
                <td className="px-4 py-3">
                  <span className={cn(
                    "inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium",
                    m.status === "completed" ? "text-green-600 bg-green-50 border-green-200" :
                    m.status === "scheduled" ? "text-blue-600 bg-blue-50 border-blue-200" :
                    "text-gray-500 bg-gray-50 border-gray-200"
                  )}>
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

function ProjectBrdsTab({ brds, loading }: { brds: any[]; loading: boolean }) {
  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  if (brds.length === 0) return <TabEmptyState icon={FileText} message="No BRDs for this project." />;
  return (
    <div className="p-6">
      <div className="bg-white rounded-lg border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-border">
            <tr>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Title</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Version</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {brds.map((b: any) => (
              <tr key={b.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{b.title}</td>
                <td className="px-4 py-3 text-muted-foreground">{b.version}</td>
                <td className="px-4 py-3">
                  <span className={cn(
                    "inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium",
                    b.status === "approved" ? "text-green-600 bg-green-50 border-green-200" :
                    b.status === "for_review" ? "text-blue-600 bg-blue-50 border-blue-200" :
                    "text-gray-600 bg-gray-50 border-gray-200"
                  )}>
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

function ProjectRfasTab({ rfas, loading }: { rfas: any[]; loading: boolean }) {
  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  if (rfas.length === 0) return <TabEmptyState icon={Layers} message="No RFAs for this project." />;
  return (
    <div className="p-6">
      <div className="bg-white rounded-lg border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-border">
            <tr>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Title</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Type</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Priority</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
              <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rfas.map((r: any) => (
              <tr key={r.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{r.title}</td>
                <td className="px-4 py-3 text-muted-foreground capitalize">{r.requestType?.replace(/_/g, " ")}</td>
                <td className="px-4 py-3 capitalize text-muted-foreground">{r.priority}</td>
                <td className="px-4 py-3">
                  <span className={cn(
                    "inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium",
                    r.status === "approved" ? "text-green-600 bg-green-50 border-green-200" :
                    r.status === "submitted" || r.status === "under_review" ? "text-blue-600 bg-blue-50 border-blue-200" :
                    r.status === "rejected" ? "text-red-600 bg-red-50 border-red-200" :
                    "text-gray-600 bg-gray-50 border-gray-200"
                  )}>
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

function ComingSoon({ module }: { module: string }) {
  return (
    <div className="p-6 flex flex-col items-center justify-center gap-2 pt-16">
      <div className="text-4xl">🚧</div>
      <p className="text-sm font-medium text-foreground">{module} — Coming in Phase 2</p>
      <p className="text-xs text-muted-foreground">This module is being built. Check back soon.</p>
    </div>
  );
}

// ── Timeline Tab ────────────────────────────────────────────────────────────────

const TIMELINE_PHASES = [
  { key: "kickoff", label: "Kickoff" },
  { key: "discovery", label: "Discovery" },
  { key: "design", label: "Design" },
  { key: "development_uat", label: "Development / UAT" },
  { key: "go_live", label: "Go-Live" },
  { key: "hypercare", label: "Hypercare" },
];

function PhaseStatusBadge({ status }: { status: "planned" | "active" | "completed" | "delayed" }) {
  const styles = {
    planned: "text-gray-500 bg-gray-50 border-gray-200",
    active: "text-blue-600 bg-blue-50 border-blue-200",
    completed: "text-green-600 bg-green-50 border-green-200",
    delayed: "text-red-600 bg-red-50 border-red-200",
  };
  return (
    <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", styles[status])}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function PhaseCircle({ status }: { status: "planned" | "active" | "completed" | "delayed" }) {
  if (status === "completed") return <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" strokeWidth={2} />;
  if (status === "active") return <Circle className="w-5 h-5 text-blue-500 fill-blue-100 flex-shrink-0" strokeWidth={2} />;
  if (status === "delayed") return <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0" strokeWidth={2} />;
  return <Circle className="w-5 h-5 text-gray-300 flex-shrink-0" strokeWidth={2} />;
}

const MANUAL_TIMELINE_PHASES = [
  { key: "kickoff", label: "Kickoff" },
  { key: "discovery", label: "Discovery" },
  { key: "design", label: "Design" },
  { key: "development", label: "Development" },
  { key: "uat", label: "UAT" },
  { key: "go_live", label: "Go-Live" },
];

function TimelineTab({ project }: { project: ProjectDetail }) {
  const router = useRouter();
  const { token } = useAuth();
  const { toast } = useToast();
  const currentPhaseIdx = TIMELINE_PHASES.findIndex(p =>
    p.key === project.phase || (project.phase === "development" && p.key === "development_uat") || (project.phase === "uat" && p.key === "development_uat")
  );

  function getPhaseStatus(idx: number): "planned" | "active" | "completed" | "delayed" {
    if (idx < currentPhaseIdx) return "completed";
    if (idx === currentPhaseIdx) return project.status === "on_hold" ? "delayed" : "active";
    return "planned";
  }

  const hasTimeline = project.startDate || project.targetGoLiveDate;

  const [showManualForm, setShowManualForm] = useState(false);
  const [phaseDates, setPhaseDates] = useState<Record<string, { start: string; end: string }>>(
    Object.fromEntries(MANUAL_TIMELINE_PHASES.map(p => [p.key, { start: "", end: "" }]))
  );
  const [savingDates, setSavingDates] = useState(false);

  async function saveManualDates() {
    if (!token) return;
    setSavingDates(true);
    try {
      await api.patch(`/projects/${project.id}`, { phase_dates: phaseDates }, token);
      toast("Timeline saved", "success");
      setShowManualForm(false);
    } catch (err: any) {
      toast(err?.message ?? "Failed to save timeline", "error");
    } finally {
      setSavingDates(false);
    }
  }

  return (
    <div className="p-6 flex flex-col gap-6">
      {!hasTimeline ? (
        <div className="flex flex-col items-center justify-center gap-3 pt-12">
          <Calendar className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
          <p className="text-sm text-muted-foreground">No timeline configured yet.</p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => router.push(`/admin/ai-apps/timeline-maker/run?projectId=${project.id}`)}
              className="flex items-center gap-1.5 h-8 px-4 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2.5} /> Create Timeline
            </button>
            <button
              onClick={() => setShowManualForm(v => !v)}
              className="flex items-center gap-1.5 h-8 px-4 text-xs font-medium border border-input rounded hover:bg-gray-50 transition-colors"
            >
              <Calendar className="w-3.5 h-3.5" strokeWidth={2} /> Set Dates Manually
            </button>
          </div>
          {showManualForm && (
            <div className="w-full max-w-xl bg-white border border-border rounded-lg p-4 mt-2 flex flex-col gap-3">
              <h3 className="text-sm font-semibold">Set Phase Dates</h3>
              <div className="flex flex-col gap-2">
                {MANUAL_TIMELINE_PHASES.map(phase => (
                  <div key={phase.key} className="grid grid-cols-3 gap-2 items-center">
                    <span className="text-sm text-foreground font-medium">{phase.label}</span>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">Start</label>
                      <input type="date" value={phaseDates[phase.key].start}
                        onChange={e => setPhaseDates(prev => ({ ...prev, [phase.key]: { ...prev[phase.key], start: e.target.value } }))}
                        className="w-full h-8 px-2 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-0.5">End</label>
                      <input type="date" value={phaseDates[phase.key].end}
                        onChange={e => setPhaseDates(prev => ({ ...prev, [phase.key]: { ...prev[phase.key], end: e.target.value } }))}
                        className="w-full h-8 px-2 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 pt-2 border-t border-border">
                <button onClick={saveManualDates} disabled={savingDates}
                  className="h-7 px-4 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50">
                  {savingDates ? "Saving…" : "Save Timeline"}
                </button>
                <button onClick={() => setShowManualForm(false)} className="h-7 px-3 text-xs rounded border border-input hover:bg-gray-50">Cancel</button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Official Timeline */}
          <SectionCard title="Official Timeline">
            <div className="flex flex-col">
              {TIMELINE_PHASES.map((phase, idx) => {
                const status = getPhaseStatus(idx);
                const isLast = idx === TIMELINE_PHASES.length - 1;
                return (
                  <div key={phase.key} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <PhaseCircle status={status} />
                      {!isLast && <div className="w-px flex-1 bg-border mt-1 mb-1 min-h-[24px]" />}
                    </div>
                    <div className={cn("pb-4 flex-1", isLast && "pb-0")}>
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className={cn("text-sm font-medium", status === "completed" ? "text-muted-foreground" : "text-foreground")}>
                          {phase.label}
                        </span>
                        <PhaseStatusBadge status={status} />
                      </div>
                      {idx === 0 && project.startDate && (
                        <span className="text-xs text-muted-foreground">{formatDate(project.startDate)}</span>
                      )}
                      {idx === TIMELINE_PHASES.length - 2 && project.targetGoLiveDate && (
                        <span className="text-xs text-muted-foreground">Target: {formatDate(project.targetGoLiveDate)}</span>
                      )}
                      {idx === TIMELINE_PHASES.length - 1 && project.actualGoLiveDate && (
                        <span className="text-xs text-green-600">Completed: {formatDate(project.actualGoLiveDate)}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>

          {/* Projected Timeline */}
          <SectionCard title="Projected Timeline">
            {project.planningStatus === "projected" ? (
              <div className="flex flex-col">
                {TIMELINE_PHASES.map((phase, idx) => {
                  const status = getPhaseStatus(idx);
                  const isLast = idx === TIMELINE_PHASES.length - 1;
                  return (
                    <div key={phase.key} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        <PhaseCircle status={status} />
                        {!isLast && <div className="w-px flex-1 bg-border mt-1 mb-1 min-h-[24px]" />}
                      </div>
                      <div className={cn("pb-4 flex-1", isLast && "pb-0")}>
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="text-sm font-medium text-foreground">{phase.label}</span>
                          <PhaseStatusBadge status={status} />
                        </div>
                        <span className="text-xs text-violet-600 italic">Projected dates</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 py-8">
                <Calendar className="w-6 h-6 text-muted-foreground" strokeWidth={1.5} />
                <p className="text-xs text-muted-foreground text-center">No projected timeline. This is an official project.</p>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      <SectionCard title="Revision History">
        <div className="flex flex-col items-center justify-center gap-1 py-4">
          <Clock className="w-5 h-5 text-muted-foreground" strokeWidth={1.5} />
          <p className="text-xs text-muted-foreground">No revisions recorded yet.</p>
        </div>
      </SectionCard>
    </div>
  );
}

// ── Recommendation Tab ──────────────────────────────────────────────────────────

function RecommendationTab({ project }: { project: ProjectDetail }) {
  const router = useRouter();
  const { token } = useAuth();
  const { toast } = useToast();
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualForm, setManualForm] = useState({ slidesUrl: "", status: "draft", notes: "" });
  const [saving, setSaving] = useState(false);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [recoLoading, setRecoLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    setRecoLoading(true);
    api.get<any>(`/project-recommendations?projectId=${project.id}`, token)
      .then(r => setRecommendations(Array.isArray(r) ? r : r.data ?? []))
      .catch((err: any) => {
        if (err?.status === 404 || err?.message?.includes("404")) {
          setRecommendations([]);
        }
      })
      .finally(() => setRecoLoading(false));
  }, [token, project.id]);

  async function handleSaveManual() {
    if (!token || !manualForm.slidesUrl) return;
    setSaving(true);
    try {
      const rec = await api.post<any>("/project-recommendations", {
        projectId: project.id,
        slidesUrl: manualForm.slidesUrl,
        status: manualForm.status,
        notes: manualForm.notes || undefined,
      }, token);
      setRecommendations(prev => [rec, ...prev]);
      toast("Recommendation saved", "success");
      setManualForm({ slidesUrl: "", status: "draft", notes: "" });
      setShowManualForm(false);
    } catch (err: any) {
      toast(err?.message ?? "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  const STATUS_RECO_COLORS: Record<string, string> = {
    draft: "text-gray-500 bg-gray-50 border-gray-200",
    for_review: "text-blue-600 bg-blue-50 border-blue-200",
    approved: "text-green-600 bg-green-50 border-green-200",
  };

  return (
    <div className="p-6 flex flex-col gap-6">
      <SectionCard title="Recommendation Deck">
        {recoLoading ? (
          <p className="text-sm text-muted-foreground py-4">Loading…</p>
        ) : recommendations.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8">
            <FileText className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
            <div className="text-center">
              <p className="text-sm font-medium text-foreground mb-1">No recommendation deck yet</p>
              <p className="text-xs text-muted-foreground max-w-sm">
                A recommendation deck summarizes project outcomes, decisions made, and guidance for the client going forward. Generate one using AI or add manually.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => router.push(`/admin/ai-apps/reco-deck-generator/run?projectId=${project.id}`)}
                className="flex items-center gap-1.5 h-8 px-4 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2.5} /> Generate with AI
              </button>
              <button
                onClick={() => setShowManualForm(v => !v)}
                className="flex items-center gap-1.5 h-8 px-4 text-xs font-medium border border-input rounded hover:bg-gray-50 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" strokeWidth={2} /> Add Manually
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <button
                onClick={() => router.push(`/admin/ai-apps/reco-deck-generator/run?projectId=${project.id}`)}
                className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
              >
                <Plus className="w-3 h-3" strokeWidth={2.5} /> Generate with AI
              </button>
              <button
                onClick={() => setShowManualForm(v => !v)}
                className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium border border-input rounded hover:bg-gray-50"
              >
                <Plus className="w-3 h-3" strokeWidth={2.5} /> Add Manually
              </button>
            </div>
            {recommendations.map((rec: any) => (
              <div key={rec.id} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-border">
                <FileText className="w-4 h-4 text-muted-foreground flex-shrink-0" strokeWidth={1.5} />
                <div className="flex-1 min-w-0">
                  {rec.slidesUrl && (
                    <a href={rec.slidesUrl} target="_blank" rel="noopener noreferrer"
                      className="text-sm text-blue-600 hover:underline truncate block">
                      {rec.slidesUrl}
                    </a>
                  )}
                  {rec.notes && <p className="text-xs text-muted-foreground mt-0.5">{rec.notes}</p>}
                </div>
                {rec.status && (
                  <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium flex-shrink-0", STATUS_RECO_COLORS[rec.status] ?? "text-gray-500 bg-gray-50 border-gray-200")}>
                    {rec.status === "for_review" ? "For Review" : rec.status.charAt(0).toUpperCase() + rec.status.slice(1)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {showManualForm && (
          <div className="mt-4 bg-gray-50 border border-border rounded-lg p-4 flex flex-col gap-3">
            <h4 className="text-xs font-semibold text-foreground">Add Manually</h4>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Google Slides URL</label>
              <input type="url" value={manualForm.slidesUrl} onChange={e => setManualForm(p => ({ ...p, slidesUrl: e.target.value }))}
                placeholder="https://docs.google.com/presentation/..."
                className="w-full h-8 px-3 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Status</label>
              <select value={manualForm.status} onChange={e => setManualForm(p => ({ ...p, status: e.target.value }))}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
                <option value="draft">Draft</option>
                <option value="for_review">For Review</option>
                <option value="approved">Approved</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Notes</label>
              <textarea value={manualForm.notes} onChange={e => setManualForm(p => ({ ...p, notes: e.target.value }))} rows={3}
                placeholder="Additional notes…"
                className="w-full px-3 py-2 text-sm border border-input rounded bg-white resize-none focus:outline-none focus:ring-1 focus:ring-ring" />
            </div>
            <div className="flex gap-2 pt-1 border-t border-border">
              <button onClick={handleSaveManual} disabled={!manualForm.slidesUrl || saving}
                className="h-7 px-4 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50">
                {saving ? "Saving…" : "Save"}
              </button>
              <button onClick={() => setShowManualForm(false)} className="h-7 px-3 text-xs rounded border border-input hover:bg-gray-50">Cancel</button>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Version History">
        <div className="flex flex-col items-center justify-center gap-1 py-4">
          <Clock className="w-5 h-5 text-muted-foreground" strokeWidth={1.5} />
          <p className="text-xs text-muted-foreground">No versions yet.</p>
        </div>
      </SectionCard>
    </div>
  );
}

// ── Process Flows Tab ───────────────────────────────────────────────────────────

const FLOW_TYPES = [
  { key: "current_state", label: "Current State", description: "Documents existing business processes before the project." },
  { key: "future_state", label: "Future State", description: "Describes the target process after implementation." },
  { key: "system_flow", label: "System Flow", description: "Shows how data moves between systems and integrations." },
  { key: "data_flow", label: "Data Flow", description: "Illustrates data inputs, transformations, and outputs." },
];

const DEFAULT_MERMAID = `flowchart LR
  A[Start] --> B[Process]
  B --> C[End]`;

function ProcessFlowsTab({
  flows, loading, token, projectId, clientId, onFlowUpdated, onFlowAdded,
}: {
  flows: any[];
  loading: boolean;
  token?: string;
  projectId: string;
  clientId?: string;
  onFlowUpdated: (flow: any) => void;
  onFlowAdded: (flow: any) => void;
}) {
  const { toast } = useToast();
  const [editModal, setEditModal] = useState<{ flow: any; label: string } | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [addModal, setAddModal] = useState<{ flowType: string; label: string } | null>(null);
  const [addForm, setAddForm] = useState({ title: "", diagramDefinition: DEFAULT_MERMAID });
  const [adding, setAdding] = useState(false);

  function openEdit(flow: any, label: string) {
    setEditCode(flow.diagramDefinition ?? flow.mermaidCode ?? DEFAULT_MERMAID);
    setEditTitle(flow.title ?? label);
    setEditModal({ flow, label });
  }

  async function handleSaveEdit() {
    if (!editModal || !token) return;
    setSaving(true);
    try {
      const updated = await api.patch<any>(`/process-flows/${editModal.flow.id}`, {
        title: editTitle,
        diagramDefinition: editCode,
      }, token);
      onFlowUpdated(updated);
      setEditModal(null);
      toast("Process flow updated", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddFlow() {
    if (!addModal || !token || !addForm.title.trim()) return;
    setAdding(true);
    try {
      const created = await api.post<any>(`/process-flows`, {
        projectId,
        clientId: clientId ?? "",
        flowType: addModal.flowType,
        title: addForm.title,
        diagramDefinition: addForm.diagramDefinition,
      }, token);
      onFlowAdded(created);
      setAddModal(null);
      setAddForm({ title: "", diagramDefinition: DEFAULT_MERMAID });
      toast("Process flow created", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to create", "error");
    } finally {
      setAdding(false);
    }
  }

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  return (
    <div className="p-6 flex flex-col gap-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {FLOW_TYPES.map((ft) => {
          const existing = flows.filter(f => f.flowType === ft.key);
          return (
            <div key={ft.key} className="bg-white rounded-lg border border-border p-4">
              <div className="flex items-start justify-between gap-2 mb-1">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">{ft.label}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">{ft.description}</p>
                </div>
                <button
                  onClick={() => {
                    setAddForm({ title: ft.label, diagramDefinition: DEFAULT_MERMAID });
                    setAddModal({ flowType: ft.key, label: ft.label });
                  }}
                  className="flex items-center gap-1 h-7 px-2.5 text-xs font-medium border border-input rounded hover:bg-gray-50 flex-shrink-0"
                >
                  <Plus className="w-3 h-3" strokeWidth={2.5} /> Add
                </button>
              </div>
              {existing.length === 0 ? (
                <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground py-3 bg-gray-50 rounded px-3">
                  <GitBranch className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
                  No flow defined yet. Click Add to create one.
                </div>
              ) : (
                <div className="mt-3 flex flex-col gap-2">
                  {existing.map((f: any) => (
                    <div key={f.id} className="flex items-center justify-between gap-2 p-2 bg-gray-50 rounded border border-border text-xs">
                      <span className="font-medium text-foreground truncate">{f.title ?? ft.label}</span>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <span className="text-muted-foreground">{formatDate(f.updatedAt ?? f.createdAt)}</span>
                        <button
                          onClick={() => openEdit(f, ft.label)}
                          className="h-6 px-2 text-xs rounded border border-input bg-white hover:bg-gray-100"
                        >Edit</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Edit Modal */}
      {editModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-border shadow-modal w-full max-w-3xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold">Edit {editModal.label}</h2>
              </div>
              <button onClick={() => setEditModal(null)} className="p-1 rounded hover:bg-gray-100">
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 overflow-y-auto flex-1">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Title</label>
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
              <div className="flex-1">
                <label className="text-xs font-medium text-muted-foreground block mb-1">Mermaid Diagram Code</label>
                <textarea
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  rows={14}
                  spellCheck={false}
                  className="w-full px-3 py-2 text-xs font-mono border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring resize-y bg-gray-50"
                  placeholder="flowchart LR&#10;  A[Start] --> B[Process]&#10;  B --> C[End]"
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  Use <a href="https://mermaid.js.org/syntax/flowchart.html" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">Mermaid syntax</a> — flowchart, sequenceDiagram, etc.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-border flex-shrink-0">
              <button onClick={() => setEditModal(null)} className="h-8 px-4 text-xs rounded border border-input hover:bg-gray-50">Cancel</button>
              <button
                onClick={handleSaveEdit}
                disabled={saving}
                className="h-8 px-4 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
              >
                {saving && <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2} />}
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Modal */}
      {addModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-border shadow-modal w-full max-w-3xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0">
              <h2 className="text-sm font-semibold">New {addModal.label} Flow</h2>
              <button onClick={() => setAddModal(null)} className="p-1 rounded hover:bg-gray-100">
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
            <div className="p-5 flex flex-col gap-3 overflow-y-auto flex-1">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Title</label>
                <input
                  autoFocus
                  value={addForm.title}
                  onChange={(e) => setAddForm((p) => ({ ...p, title: e.target.value }))}
                  className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Mermaid Diagram Code</label>
                <textarea
                  value={addForm.diagramDefinition}
                  onChange={(e) => setAddForm((p) => ({ ...p, diagramDefinition: e.target.value }))}
                  rows={14}
                  spellCheck={false}
                  className="w-full px-3 py-2 text-xs font-mono border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring resize-y bg-gray-50"
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  Use <a href="https://mermaid.js.org/syntax/flowchart.html" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">Mermaid syntax</a>
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-border flex-shrink-0">
              <button onClick={() => setAddModal(null)} className="h-8 px-4 text-xs rounded border border-input hover:bg-gray-50">Cancel</button>
              <button
                onClick={handleAddFlow}
                disabled={adding || !addForm.title.trim()}
                className="h-8 px-4 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
              >
                {adding && <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2} />}
                Create Flow
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Turnover Tab ────────────────────────────────────────────────────────────────

const TURNOVER_ITEMS = [
  "Project documentation complete",
  "Knowledge transfer done",
  "Client contacts updated",
  "Support team briefed",
  "Billing transitioned",
  "Maintenance mode activated",
  "Hypercare schedule set",
  "Final report submitted",
  "Lessons learned recorded",
  "Closure approved",
];

function TurnoverTab({
  checklist,
  setChecklist,
}: {
  checklist: boolean[];
  setChecklist: React.Dispatch<React.SetStateAction<boolean[]>>;
}) {
  const checkedCount = checklist.filter(Boolean).length;
  const allDone = checkedCount === TURNOVER_ITEMS.length;
  const statusLabel = allDone ? "Completed" : checkedCount > 0 ? "In Progress" : "Not Started";
  const statusStyle = allDone
    ? "text-green-600 bg-green-50 border-green-200"
    : checkedCount > 0
    ? "text-blue-600 bg-blue-50 border-blue-200"
    : "text-gray-500 bg-gray-50 border-gray-200";

  const [cstName, setCstName] = useState("");
  const [cctName, setCctName] = useState("");

  return (
    <div className="p-6 flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Turnover Checklist</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{checkedCount} of {TURNOVER_ITEMS.length} items completed</p>
        </div>
        <span className={cn("inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium", statusStyle)}>
          {statusLabel}
        </span>
      </div>

      <SectionCard title="Checklist">
        <div className="flex flex-col divide-y divide-border">
          {TURNOVER_ITEMS.map((item, idx) => (
            <label key={idx} className="flex items-center gap-3 py-2.5 cursor-pointer hover:bg-gray-50 -mx-1 px-1 rounded">
              <input
                type="checkbox"
                checked={checklist[idx]}
                onChange={() => setChecklist(prev => prev.map((v, i) => i === idx ? !v : v))}
                className="w-4 h-4 rounded border-gray-300 accent-blue-600 flex-shrink-0"
              />
              <span className={cn("text-sm", checklist[idx] ? "line-through text-muted-foreground" : "text-foreground")}>
                {item}
              </span>
            </label>
          ))}
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <SectionCard title="CST Team Sign-off">
          <div className="flex flex-col gap-3">
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Name</label>
              <input
                value={cstName}
                onChange={e => setCstName(e.target.value)}
                placeholder="Full name…"
                className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Date</label>
              <input type="date" className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Signature</label>
              <div className="h-16 border border-dashed border-border rounded bg-gray-50 flex items-center justify-center text-xs text-muted-foreground">
                Signature field
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="CCT Team Sign-off">
          <div className="flex flex-col gap-3">
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Name</label>
              <input
                value={cctName}
                onChange={e => setCctName(e.target.value)}
                placeholder="Full name…"
                className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Date</label>
              <input type="date" className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Signature</label>
              <div className="h-16 border border-dashed border-border rounded bg-gray-50 flex items-center justify-center text-xs text-muted-foreground">
                Signature field
              </div>
            </div>
          </div>
        </SectionCard>
      </div>

      <div className="flex justify-end">
        <button
          disabled={!allDone}
          className={cn(
            "flex items-center gap-1.5 h-9 px-5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors",
            !allDone && "opacity-50 cursor-not-allowed"
          )}
        >
          <Check className="w-4 h-4" strokeWidth={2.5} /> Submit for Approval
        </button>
      </div>
    </div>
  );
}

// ── Communications Tab ──────────────────────────────────────────────────────────

const COMM_TYPES = ["Email", "Meeting Note", "Update", "Call", "Other"];

function CommunicationsTab({
  communications,
  setCommunications,
  loading,
  projectId,
  token,
}: {
  communications: any[];
  setCommunications: React.Dispatch<React.SetStateAction<any[]>>;
  loading: boolean;
  projectId: string;
  token?: string;
}) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ date: "", type: "Email", subject: "", recipient: "", notes: "" });
  const [saving, setSaving] = useState(false);

  function handleSave() {
    if (!form.subject.trim()) return;
    setSaving(true);
    const entry = { id: crypto.randomUUID(), ...form, sentBy: "You", status: "Sent", createdAt: new Date().toISOString() };
    setCommunications(prev => [entry, ...prev]);
    setForm({ date: "", type: "Email", subject: "", recipient: "", notes: "" });
    setShowForm(false);
    setSaving(false);
  }

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  return (
    <div className="p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Communications Log</h3>
        <button
          onClick={() => setShowForm(v => !v)}
          className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2.5} /> Log Communication
        </button>
      </div>

      {showForm && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex flex-col gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Date</label>
              <input type="date" value={form.date} onChange={e => setForm(p => ({ ...p, date: e.target.value }))}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Type</label>
              <select value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value }))}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white">
                {COMM_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="text-xs text-muted-foreground block mb-1">Sent To</label>
              <input value={form.recipient} onChange={e => setForm(p => ({ ...p, recipient: e.target.value }))}
                placeholder="Recipient…"
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white" />
            </div>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Subject</label>
            <input value={form.subject} onChange={e => setForm(p => ({ ...p, subject: e.target.value }))}
              placeholder="Subject…"
              className="w-full h-8 px-3 text-sm border border-input rounded bg-white" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Notes</label>
            <textarea value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} rows={3}
              placeholder="Notes…"
              className="w-full px-3 py-2 text-sm border border-input rounded bg-white resize-none focus:outline-none focus:ring-1 focus:ring-ring" />
          </div>
          <div className="flex gap-2">
            <button onClick={handleSave} disabled={!form.subject.trim() || saving}
              className="h-7 px-4 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50">
              Save
            </button>
            <button onClick={() => setShowForm(false)} className="h-7 px-3 text-xs rounded border border-input hover:bg-white">Cancel</button>
          </div>
        </div>
      )}

      {communications.length === 0 ? (
        <TabEmptyState icon={MessageSquare} message="No communications logged." />
      ) : (
        <div className="bg-white rounded-lg border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-border">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Date</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Type</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Subject</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Sent To</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Sent By</th>
                <th className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {communications.map((c: any) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{formatDate(c.date ?? c.createdAt)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{c.type}</td>
                  <td className="px-4 py-3 font-medium text-foreground">{c.subject}</td>
                  <td className="px-4 py-3 text-muted-foreground">{c.recipient ?? c.sentTo ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{c.sentBy ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium text-green-600 bg-green-50 border-green-200">
                      {c.status ?? "Sent"}
                    </span>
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

// ── Learnings Tab ───────────────────────────────────────────────────────────────

const LEARNING_CATEGORIES = [
  { value: "process",           label: "Process" },
  { value: "technical",         label: "Technical" },
  { value: "client_handling",   label: "Client Handling" },
  { value: "configuration",     label: "Configuration" },
  { value: "change_management", label: "Change Management" },
  { value: "communication",     label: "Communication" },
  { value: "estimation",        label: "Estimation" },
];

const LEARNING_CATEGORY_STYLES: Record<string, string> = {
  process:           "text-blue-700 bg-blue-50 border-blue-200",
  technical:         "text-purple-700 bg-purple-50 border-purple-200",
  client_handling:   "text-emerald-700 bg-emerald-50 border-emerald-200",
  configuration:     "text-cyan-700 bg-cyan-50 border-cyan-200",
  change_management: "text-amber-700 bg-amber-50 border-amber-200",
  communication:     "text-pink-700 bg-pink-50 border-pink-200",
  estimation:        "text-indigo-700 bg-indigo-50 border-indigo-200",
};

function LearningsTab({
  learnings,
  setLearnings,
  loading,
  projectId,
  clientId,
  token,
}: {
  learnings: any[];
  setLearnings: React.Dispatch<React.SetStateAction<any[]>>;
  loading: boolean;
  projectId: string;
  clientId?: string;
  token?: string;
}) {
  const { toast } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: "", category: "process", description: "" });
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!form.title.trim() || !clientId) return;
    setSaving(true);
    try {
      const created = await api.post<any>("/learnings", {
        title: form.title.trim(),
        category: form.category,
        whatHappened: form.description || undefined,
        projectId,
        clientId,
      }, token ?? "");
      setLearnings(prev => [created, ...prev]);
      setForm({ title: "", category: "process", description: "" });
      setShowForm(false);
      toast("Learning saved", "success");
    } catch (err: any) {
      toast(err?.message ?? "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  return (
    <div className="p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Project Learnings</h3>
        <button
          onClick={() => setShowForm(v => !v)}
          className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2.5} /> Add Learning
        </button>
      </div>

      {showForm && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Title</label>
              <input value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
                placeholder="Learning title…"
                className="w-full h-8 px-3 text-sm border border-input rounded bg-white" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Category</label>
              <select value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))}
                className="w-full h-8 px-2 text-sm border border-input rounded bg-white">
                {LEARNING_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Description</label>
            <textarea value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} rows={3}
              placeholder="Describe what was learned…"
              className="w-full px-3 py-2 text-sm border border-input rounded bg-white resize-none focus:outline-none focus:ring-1 focus:ring-ring" />
          </div>
          <div className="flex gap-2">
            <button onClick={handleSave} disabled={!form.title.trim() || saving}
              className="h-7 px-4 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50">
              Save
            </button>
            <button onClick={() => setShowForm(false)} className="h-7 px-3 text-xs rounded border border-input hover:bg-white">Cancel</button>
          </div>
        </div>
      )}

      {learnings.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 pt-12">
          <BookOpen className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
          <p className="text-sm text-muted-foreground">No learnings recorded yet.</p>
          <p className="text-xs text-muted-foreground">Add learnings after each phase to capture what worked and what didn't.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {learnings.map((l: any) => (
            <div key={l.id} className="bg-white border border-border rounded-lg p-4">
              <div className="flex items-start justify-between gap-2 mb-2">
                <span className="text-sm font-medium text-foreground">{l.title}</span>
                <span className={cn(
                  "inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium flex-shrink-0",
                  LEARNING_CATEGORY_STYLES[l.category] ?? "text-gray-600 bg-gray-50 border-gray-200"
                )}>
                  {LEARNING_CATEGORIES.find(c => c.value === l.category)?.label ?? l.category}
                </span>
              </div>
              {(l.whatHappened || l.description) && <p className="text-xs text-muted-foreground mb-2">{l.whatHappened ?? l.description}</p>}
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>{formatDate(l.createdAt)}</span>
                {(l.createdBy?.fullName ?? l.addedBy) && <><span>·</span><span>{l.createdBy?.fullName ?? l.addedBy}</span></>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Activity Tab ────────────────────────────────────────────────────────────────

const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  task_created: "created a task",
  task_completed: "completed a task",
  milestone_reached: "reached a milestone",
  meeting_scheduled: "scheduled a meeting",
  rfa_submitted: "submitted an RFA",
  rfa_approved: "approved an RFA",
  team_member_added: "added a team member",
  status_changed: "changed the status",
  phase_changed: "changed the phase",
};

function groupActivityByDate(items: any[]): { label: string; entries: any[] }[] {
  const now = new Date();
  const todayStr = now.toDateString();
  const yesterdayStr = new Date(now.getTime() - 86400000).toDateString();
  const thisWeekStart = new Date(now.getTime() - 7 * 86400000);

  const groups: Record<string, any[]> = { Today: [], Yesterday: [], "This Week": [], Earlier: [] };

  items.forEach(item => {
    const d = new Date(item.createdAt ?? item.timestamp);
    const ds = d.toDateString();
    if (ds === todayStr) groups["Today"].push(item);
    else if (ds === yesterdayStr) groups["Yesterday"].push(item);
    else if (d >= thisWeekStart) groups["This Week"].push(item);
    else groups["Earlier"].push(item);
  });

  return Object.entries(groups)
    .filter(([, entries]) => entries.length > 0)
    .map(([label, entries]) => ({ label, entries }));
}

function ActivityTab({ activityLog, loading }: { activityLog: any[]; loading: boolean }) {
  if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  if (activityLog.length === 0) {
    return (
      <div className="p-6 flex flex-col items-center justify-center gap-2 pt-12">
        <Activity className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
        <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
      </div>
    );
  }

  const groups = groupActivityByDate(activityLog);

  return (
    <div className="p-6 flex flex-col gap-6">
      {groups.map(group => (
        <div key={group.label}>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">{group.label}</h4>
          <div className="flex flex-col gap-3">
            {group.entries.map((entry: any) => {
              const actorName = entry.actor?.fullName ?? entry.actorName ?? "Someone";
              const actionLabel = ACTIVITY_TYPE_LABELS[entry.activityType ?? entry.type] ?? (entry.activityType ?? entry.type ?? "did something");
              const detail = entry.metadata?.detail ?? entry.detail ?? "";
              const timestamp = new Date(entry.createdAt ?? entry.timestamp);
              return (
                <div key={entry.id} className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 text-xs font-semibold text-gray-600 uppercase">
                    {actorName.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground">
                      <span className="font-medium">{actorName}</span>{" "}
                      <span className="text-muted-foreground">{actionLabel}</span>
                      {detail && <span className="text-foreground"> — {detail}</span>}
                    </p>
                    <span className="text-xs text-muted-foreground">
                      {timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
