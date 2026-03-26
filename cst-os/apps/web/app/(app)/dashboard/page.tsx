"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/contexts/auth";
import { api } from "@/lib/api/client";
import { getSocket } from "@/lib/socket";
import { cn, PRIORITY_COLORS, PRIORITY_LABELS } from "@/lib/utils";
import {
  CheckSquare,
  Building2,
  Briefcase,
  AlertTriangle,
  Calendar,
  Users,
  BarChart3,
  Bell,
  Circle,
  CheckCircle2,
  ArrowRight,
  Clock,
  Milestone,
  Rocket,
  Star,
  MessageSquare,
  Megaphone,
  Heart,
  Loader2,
  Video,
  FileText,
  TrendingUp,
  Target,
} from "lucide-react";

// ── Shared types ────────────────────────────────────────────────────────────────

interface TaskItem {
  id: string;
  title: string;
  status: string;
  priority: string | null;
  dueDate: string | null;
  project: { projectName: string; client: { companyName: string } | null } | null;
}

interface MeetingItem {
  id: string;
  title: string;
  meetingType: string;
  meetingDate: string;
  status: string;
  client: { companyName: string } | null;
  project: { projectName: string } | null;
}

interface ProjectItem {
  id: string;
  name: string;
  phase: string;
  status: string;
  riskLevel: string | null;
  client: { companyName: string } | null;
  _count?: { tasks: number; milestones: number };
}

interface RFAItem {
  id: string;
  title: string;
  rfaRef?: string | null;
  type: string;
  status: string;
  priority: string;
  createdAt: string;
  project: { name: string } | null;
  client: { companyName: string } | null;
  submittedBy: { fullName: string } | null;
}

// ── Feed types ──────────────────────────────────────────────────────────────────

interface FeedEvent {
  id: string;
  eventType: string;
  entityType: string | null;
  entityId: string | null;
  actorId: string | null;
  content: string | null;
  metadata: any;
  reactions: Record<string, string[]> | null;
  isAnnouncement: boolean;
  createdAt: string;
  actor: { id: string; fullName: string; profilePhotoUrl: string | null; role: string } | null;
}

const FEED_REACTIONS = ["👍", "🎉", "❤️", "💪", "👏"] as const;

// ── Constants ──────────────────────────────────────────────────────────────────

const STATUS_ICONS: Record<string, React.ReactNode> = {
  todo:        <Circle className="w-3.5 h-3.5 text-gray-400" strokeWidth={2} />,
  in_progress: <Circle className="w-3.5 h-3.5 text-blue-500" strokeWidth={2} />,
  for_review:  <Circle className="w-3.5 h-3.5 text-purple-500" strokeWidth={2} />,
  blocked:     <Circle className="w-3.5 h-3.5 text-red-500" strokeWidth={2} />,
  done:        <CheckCircle2 className="w-3.5 h-3.5 text-green-500" strokeWidth={2} />,
};

const EVENT_ICONS: Record<string, React.ReactNode> = {
  task_completed:        <CheckCircle2 className="w-3.5 h-3.5 text-green-500" strokeWidth={2} />,
  milestone_reached:     <Milestone className="w-3.5 h-3.5 text-violet-500" strokeWidth={2} />,
  project_phase_advanced:<ArrowRight className="w-3.5 h-3.5 text-blue-500" strokeWidth={2} />,
  brd_approved:          <CheckSquare className="w-3.5 h-3.5 text-green-500" strokeWidth={2} />,
  rfa_submitted:         <Bell className="w-3.5 h-3.5 text-amber-500" strokeWidth={2} />,
  rfa_approved:          <CheckCircle2 className="w-3.5 h-3.5 text-green-500" strokeWidth={2} />,
  project_created:       <Briefcase className="w-3.5 h-3.5 text-blue-500" strokeWidth={2} />,
  courtesy_call_done:    <CheckCircle2 className="w-3.5 h-3.5 text-green-500" strokeWidth={2} />,
  csat_received:         <Star className="w-3.5 h-3.5 text-amber-500" strokeWidth={2} />,
  go_live:               <Rocket className="w-3.5 h-3.5 text-blue-600" strokeWidth={2} />,
  training_done:         <CheckSquare className="w-3.5 h-3.5 text-violet-500" strokeWidth={2} />,
  account_onboarded:     <Building2 className="w-3.5 h-3.5 text-green-500" strokeWidth={2} />,
  comment_mention:       <MessageSquare className="w-3.5 h-3.5 text-blue-400" strokeWidth={2} />,
  kpi_score_updated:     <BarChart3 className="w-3.5 h-3.5 text-blue-500" strokeWidth={2} />,
  poc_delivered:         <CheckCircle2 className="w-3.5 h-3.5 text-green-600" strokeWidth={2} />,
  holiday_reminder:      <Calendar className="w-3.5 h-3.5 text-amber-500" strokeWidth={2} />,
  team_announcement:     <Megaphone className="w-3.5 h-3.5 text-blue-600" strokeWidth={2} />,
  health_issue_resolved: <Heart className="w-3.5 h-3.5 text-red-400" strokeWidth={2} />,
};

const HIGHLIGHTED_EVENTS = new Set(["go_live", "account_onboarded"]);
const HIGH_CSAT_THRESHOLD = 9;

const PHASE_LABELS: Record<string, string> = {
  pre_sales: "Pre-Sales", kickoff: "Kickoff", discovery: "Discovery",
  design: "Design", development: "Development", testing: "Testing",
  training: "Training", uat: "UAT", go_live: "Go-Live",
  hypercare: "Hypercare", closed: "Closed",
};

const MEETING_TYPE_LABELS: Record<string, string> = {
  kickoff: "Kickoff", discovery: "Discovery", design_review: "Design Review",
  progress: "Progress", escalation: "Escalation", training: "Training",
  uat: "UAT", go_live: "Go-Live", hypercare: "Hypercare",
  closure: "Closure", ad_hoc: "Ad Hoc",
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function formatMeetingTime(dateStr: string): string {
  const d = new Date(dateStr);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const isToday = d.toDateString() === today.toDateString();
  const isTomorrow = d.toDateString() === tomorrow.toDateString();

  const timeStr = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

  if (isToday) return `Today · ${timeStr}`;
  if (isTomorrow) return `Tomorrow · ${timeStr}`;

  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ` · ${timeStr}`;
}

// ── Role-aware tab config ──────────────────────────────────────────────────────

type Tab = { key: string; label: string };

const BA_TABS: Tab[] = [
  { key: "my_day", label: "My Day" },
  { key: "feed", label: "Feed" },
  { key: "meetings", label: "Meetings" },
];

const SUPERVISOR_TABS: Tab[] = [
  { key: "my_work", label: "My Work" },
  { key: "my_team", label: "My Team" },
  { key: "feed", label: "Feed" },
  { key: "reports", label: "Reports" },
];

const MANAGER_TABS: Tab[] = [
  { key: "my_work", label: "My Work" },
  { key: "department", label: "Department" },
  { key: "feed", label: "Feed" },
  { key: "analytics", label: "Analytics" },
];

function getTabsForRole(role?: string): Tab[] {
  if (!role) return BA_TABS;
  if (role === "manager") return MANAGER_TABS;
  if (role === "supervisor") return SUPERVISOR_TABS;
  return BA_TABS;
}

// ── Metric card ────────────────────────────────────────────────────────────────

function MetricCard({ label, value, icon: Icon, color, href }: {
  label: string; value: string | number; icon: any; color: string; href?: string;
}) {
  const content = (
    <div className="bg-white rounded-lg border border-border p-4 flex flex-col gap-2 shadow-card hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">{label}</span>
        <Icon className={`w-4 h-4 ${color}`} strokeWidth={2} />
      </div>
      <span className="text-2xl font-bold text-foreground">{value}</span>
    </div>
  );
  return href ? <Link href={href}>{content}</Link> : content;
}

// ── MyDayTab ───────────────────────────────────────────────────────────────────

function MyDayTab() {
  const { token, user } = useAuth();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [rfas, setRfas] = useState<RFAItem[]>([]);
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [metrics, setMetrics] = useState({ openTasks: 0, activeProjects: 0, overdueTasks: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token || !user) return;
    setLoading(true);

    Promise.all([
      api.get<{ data: TaskItem[]; total: number }>(`/tasks?assignedToId=${user.id}&limit=100`, token),
      api.get<{ data: MeetingItem[]; total: number }>(`/meetings?limit=50`, token),
      api.get<{ data: RFAItem[]; total: number }>(`/rfas?status=submitted&limit=20`, token).catch(() => ({ data: [], total: 0 })),
    ]).then(([taskRes, meetingRes, rfaRes]) => {
      const allTasks = taskRes?.data ?? [];
      const open = allTasks.filter((t) => !["done", "cancelled"].includes(t.status));
      const overdue = allTasks.filter((t) =>
        t.dueDate && new Date(t.dueDate) < new Date() && !["done", "cancelled"].includes(t.status),
      );
      const todayTasks = open.sort((a, b) => {
        // Sort: overdue first, then by due date
        const aOverdue = a.dueDate && new Date(a.dueDate) < new Date();
        const bOverdue = b.dueDate && new Date(b.dueDate) < new Date();
        if (aOverdue && !bOverdue) return -1;
        if (!aOverdue && bOverdue) return 1;
        if (a.dueDate && b.dueDate) return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        return 0;
      }).slice(0, 8);

      const upcomingMeetings = (meetingRes?.data ?? [])
        .filter((m) => {
          const d = new Date(m.meetingDate);
          return d >= new Date() && d <= new Date(Date.now() + 7 * 86400000) && m.status !== "cancelled";
        })
        .sort((a, b) => new Date(a.meetingDate).getTime() - new Date(b.meetingDate).getTime())
        .slice(0, 5);

      setTasks(todayTasks);
      setMeetings(upcomingMeetings);
      setRfas(rfaRes?.data ?? []);
      setMetrics({
        openTasks: open.length,
        activeProjects: 0,
        overdueTasks: overdue.length,
      });
    }).catch(() => {}).finally(() => setLoading(false));

    // Also get active projects count
    api.get<{ total: number }>(`/projects?pmId=${user.id}&limit=1`, token)
      .then((res) => setMetrics((p) => ({ ...p, activeProjects: res?.total ?? 0 })))
      .catch(() => {});
  }, [token, user]);

  const done = tasks.filter((t) => t.status === "done").length;
  const overdue = tasks.filter((t) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "done").length;

  if (loading) {
    return <div className="flex items-center justify-center h-32"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="My Open Tasks" value={metrics.openTasks} icon={CheckSquare} color="text-blue-600" href="/tasks" />
        <MetricCard label="Active Projects" value={metrics.activeProjects} icon={Briefcase} color="text-green-600" href="/projects" />
        <MetricCard label="Upcoming Meetings" value={meetings.length} icon={Calendar} color="text-violet-600" href="/projects/meetings" />
        <MetricCard label="Overdue Items" value={metrics.overdueTasks} icon={AlertTriangle} color="text-amber-600" href="/tasks" />
      </div>

      {/* Main content */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Today's Tasks */}
        <div className="bg-white rounded-lg border border-border shadow-card flex flex-col">
          <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-border">
            <div className="flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-blue-600" strokeWidth={2} />
              <h2 className="text-sm font-semibold">My Tasks</h2>
              {tasks.length > 0 && (
                <span className="text-xs text-muted-foreground">{done}/{tasks.length} done</span>
              )}
            </div>
            <Link href="/tasks" className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium">
              All Tasks <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="flex-1 px-2 py-2">
            {tasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-24 gap-1 text-center">
                <CheckCircle2 className="w-6 h-6 text-green-500" strokeWidth={1.5} />
                <p className="text-xs text-muted-foreground">You&apos;re all caught up!</p>
                <Link href="/tasks" className="text-xs text-blue-600 hover:underline">Go to My Tasks</Link>
              </div>
            ) : (
              <ul className="flex flex-col gap-0.5">
                {tasks.map((t) => (
                  <li key={t.id}>
                    <Link
                      href="/tasks"
                      className="flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-gray-50 transition-colors"
                    >
                      <span className="flex-shrink-0">{STATUS_ICONS[t.status] ?? STATUS_ICONS.todo}</span>
                      <span className={cn(
                        "flex-1 text-sm truncate",
                        t.status === "done" ? "line-through text-muted-foreground" : "text-foreground",
                      )}>
                        {t.title}
                      </span>
                      {t.priority && (
                        <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium flex-shrink-0", PRIORITY_COLORS[t.priority])}>
                          {PRIORITY_LABELS[t.priority]}
                        </span>
                      )}
                      {t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "done" && (
                        <Clock className="w-3 h-3 text-red-500 flex-shrink-0" strokeWidth={2} />
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {overdue > 0 && (
            <div className="px-4 py-2 border-t border-border bg-red-50 rounded-b-lg">
              <span className="text-xs text-red-600 font-medium">{overdue} overdue task{overdue > 1 ? "s" : ""} — </span>
              <Link href="/tasks" className="text-xs text-red-600 underline">review now</Link>
            </div>
          )}
        </div>

        {/* Upcoming Meetings */}
        <div className="bg-white rounded-lg border border-border shadow-card flex flex-col">
          <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-border">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-green-600" strokeWidth={2} />
              <h2 className="text-sm font-semibold">Upcoming Meetings</h2>
              {meetings.length > 0 && (
                <span className="text-xs text-muted-foreground">next 7 days</span>
              )}
            </div>
            <Link href="/projects/meetings" className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium">
              All Meetings <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="flex-1 px-2 py-2">
            {meetings.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-24 gap-1 text-center">
                <Calendar className="w-6 h-6 text-muted-foreground" strokeWidth={1.5} />
                <p className="text-xs text-muted-foreground">No meetings in the next 7 days.</p>
              </div>
            ) : (
              <ul className="flex flex-col gap-0.5">
                {meetings.map((m) => (
                  <li key={m.id}>
                    <Link
                      href="/projects/meetings"
                      className="flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-gray-50 transition-colors"
                    >
                      <Video className="w-3.5 h-3.5 text-green-500 flex-shrink-0" strokeWidth={2} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm truncate text-foreground">{m.title}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {m.client?.companyName ?? m.project?.projectName ?? "—"}
                          {" · "}{MEETING_TYPE_LABELS[m.meetingType] ?? m.meetingType}
                        </p>
                      </div>
                      <span className="text-[10px] text-muted-foreground flex-shrink-0 whitespace-nowrap">
                        {formatMeetingTime(m.meetingDate)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Pending Actions */}
      {rfas.length > 0 && (
        <div className="bg-white rounded-lg border border-border shadow-card">
          <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-border">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-600" strokeWidth={2} />
              <h2 className="text-sm font-semibold">Pending Actions</h2>
              <span className="text-xs bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full font-medium">{rfas.length}</span>
            </div>
            <Link href="/projects/rfas" className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium">
              All RFAs <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <ul className="divide-y divide-border">
            {rfas.slice(0, 5).map((rfa) => (
              <li key={rfa.id} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors">
                <FileText className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" strokeWidth={2} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm truncate text-foreground">{rfa.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {rfa.submittedBy?.fullName} · {rfa.client?.companyName ?? rfa.project?.name}
                  </p>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded font-medium flex-shrink-0">
                  {rfa.status.replace(/_/g, " ")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── MyWorkTab ──────────────────────────────────────────────────────────────────

function MyWorkTab() {
  const { token, user } = useAuth();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [metrics, setMetrics] = useState({ openTasks: 0, activeProjects: 0, clients: 0, overdue: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token || !user) return;
    setLoading(true);

    Promise.all([
      api.get<{ data: ProjectItem[]; total: number }>(`/projects?pmId=${user.id}&limit=20`, token),
      api.get<{ data: TaskItem[]; total: number }>(`/tasks?assignedToId=${user.id}&limit=100`, token),
    ]).then(([projRes, taskRes]) => {
      const projs = projRes?.data ?? [];
      const allTasks = taskRes?.data ?? [];
      const open = allTasks.filter((t) => !["done", "cancelled"].includes(t.status));
      const overdue = allTasks.filter((t) =>
        t.dueDate && new Date(t.dueDate) < new Date() && !["done", "cancelled"].includes(t.status),
      );
      const clientIds = new Set(projs.map((p) => p.client?.companyName).filter(Boolean));

      setProjects(projs);
      setMetrics({
        openTasks: open.length,
        activeProjects: projs.filter((p) => p.status !== "closed").length,
        clients: clientIds.size,
        overdue: overdue.length,
      });
    }).catch(() => {}).finally(() => setLoading(false));
  }, [token, user]);

  const PHASE_COLORS: Record<string, string> = {
    pre_sales: "bg-gray-100 text-gray-700",
    kickoff: "bg-blue-100 text-blue-700",
    discovery: "bg-cyan-100 text-cyan-700",
    design: "bg-violet-100 text-violet-700",
    development: "bg-indigo-100 text-indigo-700",
    testing: "bg-amber-100 text-amber-700",
    training: "bg-orange-100 text-orange-700",
    uat: "bg-yellow-100 text-yellow-700",
    go_live: "bg-green-100 text-green-700",
    hypercare: "bg-teal-100 text-teal-700",
    closed: "bg-gray-100 text-gray-500",
  };

  if (loading) {
    return <div className="flex items-center justify-center h-32"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="My Open Tasks" value={metrics.openTasks} icon={CheckSquare} color="text-blue-600" href="/tasks" />
        <MetricCard label="Active Projects" value={metrics.activeProjects} icon={Briefcase} color="text-green-600" href="/projects" />
        <MetricCard label="Clients" value={metrics.clients} icon={Building2} color="text-violet-600" href="/clients" />
        <MetricCard label="Overdue Items" value={metrics.overdue} icon={AlertTriangle} color="text-amber-600" href="/tasks" />
      </div>

      <div className="bg-white rounded-lg border border-border shadow-card flex flex-col">
        <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-border">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-green-600" strokeWidth={2} />
            <h2 className="text-sm font-semibold">My Active Projects</h2>
          </div>
          <Link href="/projects" className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium">
            All Projects <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        {projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 gap-2 text-center">
            <Briefcase className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
            <p className="text-sm text-muted-foreground">No projects assigned to you yet.</p>
            <Link href="/projects" className="text-xs text-blue-600 hover:underline">Browse all projects</Link>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {projects.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/projects/${p.id}`}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate text-foreground">{p.name}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{p.client?.companyName ?? "—"}</p>
                  </div>
                  <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-medium flex-shrink-0", PHASE_COLORS[p.phase] ?? "bg-gray-100 text-gray-600")}>
                    {PHASE_LABELS[p.phase] ?? p.phase}
                  </span>
                  {p.riskLevel === "high" && (
                    <AlertTriangle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" strokeWidth={2} />
                  )}
                  {p.riskLevel === "medium" && (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" strokeWidth={2} />
                  )}
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" strokeWidth={2} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ── MeetingsTab ────────────────────────────────────────────────────────────────

function MeetingsTab() {
  const { token } = useAuth();
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"upcoming" | "past">("upcoming");

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    api.get<{ data: MeetingItem[]; total: number }>(`/meetings?limit=50`, token)
      .then((res) => {
        const all = res?.data ?? [];
        const now = new Date();
        setMeetings(filter === "upcoming"
          ? all.filter((m) => new Date(m.meetingDate) >= now && m.status !== "cancelled")
              .sort((a, b) => new Date(a.meetingDate).getTime() - new Date(b.meetingDate).getTime())
          : all.filter((m) => new Date(m.meetingDate) < now || m.status === "done")
              .sort((a, b) => new Date(b.meetingDate).getTime() - new Date(a.meetingDate).getTime()),
        );
      })
      .catch(() => setMeetings([]))
      .finally(() => setLoading(false));
  }, [token, filter]);

  const STATUS_BADGE: Record<string, string> = {
    scheduled: "bg-blue-50 text-blue-700 border-blue-200",
    done: "bg-green-50 text-green-700 border-green-200",
    cancelled: "bg-gray-100 text-gray-500 border-gray-200",
    rescheduled: "bg-amber-50 text-amber-700 border-amber-200",
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-1 bg-white rounded-lg border border-border p-1 w-fit shadow-card">
        {([["upcoming", "Upcoming"], ["past", "Past"]] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={cn(
              "h-7 px-3 text-xs font-medium rounded transition-colors",
              filter === key ? "bg-blue-600 text-white" : "text-muted-foreground hover:text-foreground hover:bg-gray-100",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-32"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      ) : meetings.length === 0 ? (
        <div className="bg-white rounded-lg border border-border p-8 shadow-card flex flex-col items-center gap-3 text-center">
          <Calendar className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
          <h2 className="text-sm font-semibold text-foreground">
            No {filter === "upcoming" ? "upcoming" : "past"} meetings
          </h2>
          <Link href="/projects/meetings" className="text-xs text-blue-600 hover:underline">
            Go to Meetings
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {meetings.map((m) => (
            <Link key={m.id} href="/projects/meetings" className="bg-white rounded-lg border border-border p-4 shadow-card hover:shadow-md transition-shadow flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
                <Video className="w-3.5 h-3.5 text-green-600" strokeWidth={2} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-medium text-foreground">{m.title}</p>
                  <span className={cn(
                    "text-[10px] px-1.5 py-0.5 rounded border font-medium",
                    STATUS_BADGE[m.status] ?? "bg-gray-50 text-gray-600 border-gray-200",
                  )}>
                    {m.status}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {m.client?.companyName ?? "—"}
                  {m.project && ` · ${m.project.projectName}`}
                  {" · "}{MEETING_TYPE_LABELS[m.meetingType] ?? m.meetingType}
                </p>
              </div>
              <span className="text-xs text-muted-foreground flex-shrink-0 whitespace-nowrap">
                {formatMeetingTime(m.meetingDate)}
              </span>
            </Link>
          ))}
          <div className="flex justify-center pt-2">
            <Link href="/projects/meetings" className="text-xs text-blue-600 hover:underline flex items-center gap-1">
              View all meetings <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

// ── MyTeamTab ──────────────────────────────────────────────────────────────────

function MyTeamTab() {
  const { token } = useAuth();
  const [pendingRFAs, setPendingRFAs] = useState<RFAItem[]>([]);
  const [overdueProjects, setOverdueProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    Promise.all([
      api.get<{ data: RFAItem[]; total: number }>(`/rfas?status=submitted&limit=20`, token).catch(() => ({ data: [], total: 0 })),
      api.get<{ data: ProjectItem[]; total: number }>(`/projects?limit=20`, token).catch(() => ({ data: [], total: 0 })),
    ]).then(([rfaRes, projRes]) => {
      setPendingRFAs(rfaRes?.data ?? []);
      // Filter high/medium risk projects client-side
      const highRisk = (projRes?.data ?? []).filter((p) => p.riskLevel === "high" || p.riskLevel === "medium");
      setOverdueProjects(highRisk);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return <div className="flex items-center justify-center h-32"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Pending Approvals */}
        <div className="bg-white rounded-lg border border-border shadow-card flex flex-col">
          <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-border">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-600" strokeWidth={2} />
              <h2 className="text-sm font-semibold">Pending Approvals</h2>
              {pendingRFAs.length > 0 && (
                <span className="text-xs bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full font-medium">{pendingRFAs.length}</span>
              )}
            </div>
            <Link href="/projects/rfas" className="text-xs text-blue-600 hover:underline flex items-center gap-1">
              All RFAs <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {pendingRFAs.length === 0 ? (
            <div className="p-6 flex flex-col items-center gap-2 text-center">
              <CheckCircle2 className="w-6 h-6 text-green-500" strokeWidth={1.5} />
              <p className="text-xs text-muted-foreground">No pending approvals.</p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {pendingRFAs.slice(0, 5).map((rfa) => (
                <li key={rfa.id} className="px-4 py-2.5 flex items-center gap-3 hover:bg-gray-50">
                  <FileText className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" strokeWidth={2} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate">{rfa.title}</p>
                    <p className="text-[11px] text-muted-foreground">{rfa.submittedBy?.fullName} · {rfa.client?.companyName ?? rfa.project?.name}</p>
                  </div>
                  <span className="text-[10px] text-amber-700 font-medium flex-shrink-0">{timeAgo(rfa.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Exception Flags */}
        <div className="bg-white rounded-lg border border-border shadow-card flex flex-col">
          <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-border">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-500" strokeWidth={2} />
              <h2 className="text-sm font-semibold">High-Risk Projects</h2>
              {overdueProjects.length > 0 && (
                <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full font-medium">{overdueProjects.length}</span>
              )}
            </div>
            <Link href="/projects" className="text-xs text-blue-600 hover:underline flex items-center gap-1">
              All Projects <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {overdueProjects.length === 0 ? (
            <div className="p-6 flex flex-col items-center gap-2 text-center">
              <CheckCircle2 className="w-6 h-6 text-green-500" strokeWidth={1.5} />
              <p className="text-xs text-muted-foreground">No high-risk projects.</p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {overdueProjects.slice(0, 5).map((p) => (
                <li key={p.id}>
                  <Link href={`/projects/${p.id}`} className="px-4 py-2.5 flex items-center gap-3 hover:bg-gray-50 transition-colors">
                    <Briefcase className="w-3.5 h-3.5 text-red-500 flex-shrink-0" strokeWidth={2} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm truncate">{p.name}</p>
                      <p className="text-[11px] text-muted-foreground">{p.client?.companyName ?? "—"} · {PHASE_LABELS[p.phase] ?? p.phase}</p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" strokeWidth={2} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Quick Links */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { href: "/workforce/workload", label: "Team Workload", icon: Users, color: "text-violet-600" },
          { href: "/workforce/team", label: "Team Members", icon: Users, color: "text-blue-600" },
          { href: "/performance/kpi", label: "KPI Scorecards", icon: BarChart3, color: "text-green-600" },
          { href: "/clients/health", label: "Client Health", icon: Heart, color: "text-red-500" },
        ].map(({ href, label, icon: Icon, color }) => (
          <Link key={href} href={href} className="bg-white rounded-lg border border-border p-4 flex items-center gap-3 shadow-card hover:shadow-md transition-shadow">
            <Icon className={`w-5 h-5 ${color}`} strokeWidth={2} />
            <span className="text-sm font-medium text-foreground">{label}</span>
            <ArrowRight className="w-3.5 h-3.5 text-muted-foreground ml-auto" strokeWidth={2} />
          </Link>
        ))}
      </div>
    </div>
  );
}

// ── DepartmentTab ──────────────────────────────────────────────────────────────

function DepartmentTab() {
  const { token } = useAuth();
  const [kpiData, setKpiData] = useState<{ userId: string; userName: string; totalScore: number; band: string }[]>([]);
  const [stats, setStats] = useState({ topPerformer: "—", ccCompliance: "—", pipelineWins: 0, atRisk: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    Promise.all([
      api.get<any>(`/kpi/scorecards?limit=20`, token).catch(() => null),
      api.get<{ data: ProjectItem[]; total: number }>(`/projects?limit=20`, token).catch(() => ({ data: [], total: 0 })),
    ]).then(([kpiRes, riskRes]) => {
      const scorecards = kpiRes?.data ?? kpiRes ?? [];
      const highRiskCount = (riskRes?.data ?? []).filter((p) => p.riskLevel === "high" || p.riskLevel === "medium").length;
      if (Array.isArray(scorecards) && scorecards.length > 0) {
        const sorted = [...scorecards].sort((a: any, b: any) => (b.totalScore ?? 0) - (a.totalScore ?? 0));
        setKpiData(sorted.slice(0, 10).map((s: any) => ({
          userId: s.userId ?? s.id,
          userName: s.user?.fullName ?? s.userName ?? "Unknown",
          totalScore: s.totalScore ?? 0,
          band: s.band ?? (s.totalScore >= 90 ? "excellent" : s.totalScore >= 75 ? "good" : s.totalScore >= 60 ? "fair" : "needs improvement"),
        })));
        setStats((p) => ({ ...p, topPerformer: sorted[0]?.user?.fullName?.split(" ")[0] ?? "—", atRisk: highRiskCount }));
      } else {
        setStats((p) => ({ ...p, atRisk: highRiskCount }));
      }
    }).catch(() => {}).finally(() => setLoading(false));
  }, [token]);

  const BAND_COLORS: Record<string, string> = {
    excellent: "text-green-700 bg-green-50",
    good: "text-blue-700 bg-blue-50",
    fair: "text-amber-700 bg-amber-50",
    "needs improvement": "text-red-700 bg-red-50",
  };

  if (loading) {
    return <div className="flex items-center justify-center h-32"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg border border-border p-4 flex flex-col gap-2 shadow-card">
          <span className="text-xs text-muted-foreground">KPI Leader</span>
          <span className="text-xl font-bold text-blue-600">{stats.topPerformer}</span>
        </div>
        <MetricCard label="High-Risk Projects" value={stats.atRisk} icon={AlertTriangle} color="text-red-500" href="/projects" />
        <Link href="/performance/pipeline" className="bg-white rounded-lg border border-border p-4 flex flex-col gap-2 shadow-card hover:shadow-md transition-shadow">
          <span className="text-xs text-muted-foreground">Pipeline</span>
          <span className="text-xl font-bold text-violet-600 flex items-center gap-1">View <ArrowRight className="w-4 h-4" /></span>
        </Link>
        <Link href="/clients/health" className="bg-white rounded-lg border border-border p-4 flex flex-col gap-2 shadow-card hover:shadow-md transition-shadow">
          <span className="text-xs text-muted-foreground">Client Health</span>
          <span className="text-xl font-bold text-teal-600 flex items-center gap-1">View <ArrowRight className="w-4 h-4" /></span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* KPI Leaderboard */}
        <div className="bg-white rounded-lg border border-border shadow-card flex flex-col">
          <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-border">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" strokeWidth={2} />
              <h2 className="text-sm font-semibold">KPI Leaderboard</h2>
            </div>
            <Link href="/performance/kpi" className="text-xs text-blue-600 hover:underline flex items-center gap-1">
              Full Scorecards <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {kpiData.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-sm text-muted-foreground">No KPI data for current period.</p>
              <Link href="/performance/kpi" className="text-xs text-blue-600 hover:underline mt-1 inline-block">Go to KPI Scorecards</Link>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {kpiData.map((item, i) => (
                <li key={item.userId} className="px-4 py-2.5 flex items-center gap-3">
                  <span className="text-xs font-bold text-muted-foreground w-5">{i + 1}</span>
                  <span className="flex-1 text-sm text-foreground">{item.userName}</span>
                  <span className={cn("text-xs px-2 py-0.5 rounded font-medium", BAND_COLORS[item.band] ?? "bg-gray-50 text-gray-600")}>
                    {item.totalScore}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Quick Links for Manager */}
        <div className="flex flex-col gap-3">
          {[
            { href: "/workforce/workload", label: "Team Workload", desc: "Utilization per team member", icon: Users, color: "text-violet-600" },
            { href: "/clients/courtesy-calls", label: "Courtesy Call Compliance", desc: "Monthly call compliance by PM", icon: Target, color: "text-green-600" },
            { href: "/performance/milestones", label: "Milestone Tracker", desc: "On-time milestone completions", icon: Milestone, color: "text-amber-600" },
            { href: "/performance/usage-targets", label: "Usage & Targets", desc: "Field App usage vs targets", icon: TrendingUp, color: "text-blue-600" },
          ].map(({ href, label, desc, icon: Icon, color }) => (
            <Link key={href} href={href} className="bg-white rounded-lg border border-border p-3 flex items-center gap-3 shadow-card hover:shadow-md transition-shadow">
              <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", color.replace("text-", "bg-").replace("-600", "-50").replace("-500", "-50"))}>
                <Icon className={`w-4 h-4 ${color}`} strokeWidth={2} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground">{label}</p>
                <p className="text-[11px] text-muted-foreground">{desc}</p>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── ReportsTab ─────────────────────────────────────────────────────────────────

function ReportsTab() {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[
          { href: "/performance/kpi", title: "KPI Scorecards", desc: "Individual and team performance scores for the current period", icon: BarChart3, color: "text-blue-600" },
          { href: "/performance/milestones", title: "Milestone Tracker", desc: "Milestone completion rates, timeliness, and quality scores", icon: Milestone, color: "text-violet-600" },
          { href: "/workforce/workload", title: "Team Workload", desc: "Capacity utilization per team member this week", icon: Users, color: "text-green-600" },
          { href: "/clients/courtesy-calls", title: "Courtesy Call Compliance", desc: "Call compliance per PM vs tier-based frequency requirements", icon: Target, color: "text-amber-600" },
          { href: "/performance/usage-targets", title: "Usage & Targets", desc: "Field App and Manager App usage vs monthly targets", icon: TrendingUp, color: "text-teal-600" },
          { href: "/clients/health", title: "Client Health Monitor", desc: "Health scores, open issues, and SLA compliance per client", icon: Heart, color: "text-red-500" },
        ].map(({ href, title, desc, icon: Icon, color }) => (
          <Link key={href} href={href} className="bg-white rounded-lg border border-border p-4 flex items-start gap-3 shadow-card hover:shadow-md transition-shadow">
            <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center mt-0.5",
              color.replace("text-", "bg-").replace("-600", "-50").replace("-500", "-50").replace("-700", "-50"))}>
              <Icon className={`w-4 h-4 ${color}`} strokeWidth={2} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground">{title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
            </div>
            <ArrowRight className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-0.5" strokeWidth={2} />
          </Link>
        ))}
      </div>
    </div>
  );
}

// ── AnalyticsTab ───────────────────────────────────────────────────────────────

function AnalyticsTab() {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[
          { href: "/performance/dashboard", title: "Performance Dashboard", desc: "KPI scores, milestone rates, CC compliance, CSAT trend", icon: BarChart3, color: "text-blue-600" },
          { href: "/performance/pipeline", title: "Acquisition Pipeline", desc: "Deal stages, projected ARR, win rates", icon: TrendingUp, color: "text-green-600" },
          { href: "/projects/team-gantt", title: "Team Gantt", desc: "Multi-project gantt with capacity overlay", icon: Calendar, color: "text-violet-600" },
          { href: "/workforce/manpower-planning", title: "Manpower Planning", desc: "Current vs projected load, hiring recommendations", icon: Users, color: "text-amber-600" },
          { href: "/admin/ai-cost", title: "AI Cost Monitor", desc: "Token usage, cost by app, budget tracking", icon: BarChart3, color: "text-red-500" },
          { href: "/workforce/department-goals", title: "Department Goals", desc: "Targets per role and metric, current progress", icon: Target, color: "text-teal-600" },
        ].map(({ href, title, desc, icon: Icon, color }) => (
          <Link key={href} href={href} className="bg-white rounded-lg border border-border p-4 flex items-start gap-3 shadow-card hover:shadow-md transition-shadow">
            <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center mt-0.5",
              color.replace("text-", "bg-").replace("-600", "-50").replace("-500", "-50"))}>
              <Icon className={`w-4 h-4 ${color}`} strokeWidth={2} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground">{title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
            </div>
            <ArrowRight className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-0.5" strokeWidth={2} />
          </Link>
        ))}
      </div>
    </div>
  );
}

// ── FeedTab (live) ─────────────────────────────────────────────────────────────

type FeedFilter = "all" | "milestones" | "mentions" | "announcements";

function FeedEventCard({ event, onReact }: { event: FeedEvent; onReact: (id: string, emoji: string) => void }) {
  const isHighlighted = HIGHLIGHTED_EVENTS.has(event.eventType) ||
    (event.eventType === "csat_received" && (event.metadata?.score ?? 0) >= HIGH_CSAT_THRESHOLD);
  const isAnnouncement = event.isAnnouncement;

  const icon = EVENT_ICONS[event.eventType] ?? <Bell className="w-3.5 h-3.5 text-gray-400" strokeWidth={2} />;
  const reactions: Record<string, string[]> = event.reactions ?? {};
  const totalReactions = Object.values(reactions).reduce((s, arr) => s + arr.length, 0);

  return (
    <div className={cn(
      "bg-white rounded-lg border p-4 flex flex-col gap-2.5",
      isHighlighted ? "border-blue-200 bg-blue-50/40 shadow-sm" : "border-border shadow-card",
      isAnnouncement && "border-violet-200 bg-violet-50/30",
    )}>
      <div className="flex items-start gap-2.5">
        <div className={cn(
          "w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0",
          isHighlighted ? "bg-blue-100" : "bg-gray-100",
        )}>
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            {event.actor && (
              <span className="text-xs font-semibold text-foreground">{event.actor.fullName}</span>
            )}
            <span className="text-xs text-muted-foreground">
              {event.eventType.replace(/_/g, " ")}
            </span>
            {isHighlighted && (
              <span className="text-[10px] px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded-full font-medium">
                {event.eventType === "go_live" ? "🚀 Go-Live!" : "🎉 Highlight"}
              </span>
            )}
            {isAnnouncement && (
              <span className="text-[10px] px-1.5 py-0.5 bg-violet-100 text-violet-700 rounded-full font-medium">
                📢 Announcement
              </span>
            )}
          </div>
          {event.content && (
            <p className="text-sm text-foreground mt-0.5 leading-snug">{event.content}</p>
          )}
          {event.metadata?.projectName && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {event.metadata.clientName && `${event.metadata.clientName} · `}
              {event.metadata.projectName}
            </p>
          )}
        </div>
        <span className="text-[10px] text-muted-foreground flex-shrink-0">{timeAgo(event.createdAt)}</span>
      </div>

      <div className="flex items-center gap-1.5 pl-9">
        {FEED_REACTIONS.map((emoji) => {
          const count = reactions[emoji]?.length ?? 0;
          return (
            <button
              key={emoji}
              onClick={() => onReact(event.id, emoji)}
              className={cn(
                "flex items-center gap-1 h-6 px-1.5 rounded-full text-xs border transition-colors",
                count > 0
                  ? "bg-blue-50 border-blue-200 text-blue-700"
                  : "bg-gray-50 border-gray-200 text-muted-foreground hover:bg-gray-100",
              )}
            >
              <span>{emoji}</span>
              {count > 0 && <span className="font-medium">{count}</span>}
            </button>
          );
        })}
        {totalReactions > 0 && (
          <span className="text-[10px] text-muted-foreground ml-1">{totalReactions} reaction{totalReactions !== 1 ? "s" : ""}</span>
        )}
      </div>
    </div>
  );
}

function FeedTab() {
  const { token } = useAuth();
  const [events, setEvents] = useState<FeedEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const filterRef = useRef<FeedFilter>("all");

  const LIMIT = 20;

  const fetchFeed = useCallback(async (activeFilter: FeedFilter, offset = 0, append = false) => {
    if (!token) return;
    if (offset === 0) setLoading(true); else setLoadingMore(true);
    try {
      const filterParam = activeFilter !== "all" ? `&filter=${activeFilter}` : "";
      const res = await api.get<{ data: FeedEvent[]; total: number }>(
        `/feed?limit=${LIMIT}&offset=${offset}${filterParam}`,
        token,
      );
      const data = res?.data ?? [];
      const total = res?.total ?? 0;
      if (append) {
        setEvents((prev) => [...prev, ...data]);
      } else {
        setEvents(data);
      }
      setHasMore(offset + LIMIT < total);
    } catch {
      if (!append) setEvents([]);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [token]);

  useEffect(() => { filterRef.current = filter; }, [filter]);
  useEffect(() => { fetchFeed(filter, 0, false); }, [fetchFeed, filter]);

  useEffect(() => {
    const sock = getSocket();

    function handleFeedEvent(event: FeedEvent) {
      const currentFilter = filterRef.current;
      const isRelevant =
        currentFilter === "all" ||
        (currentFilter === "milestones" && ["milestone_reached", "go_live"].includes(event.eventType)) ||
        (currentFilter === "mentions" && event.eventType === "comment_mention") ||
        (currentFilter === "announcements" && event.isAnnouncement);

      if (isRelevant) {
        setEvents((prev) => [event, ...prev]);
      }
    }

    sock.on("feed_event", handleFeedEvent);
    return () => { sock.off("feed_event", handleFeedEvent); };
  }, []);

  function handleReact(eventId: string, emoji: string) {
    if (!token) return;
    api.post(`/feed/${eventId}/react`, { emoji }, token).then((updated: any) => {
      setEvents((prev) =>
        prev.map((e) => (e.id === eventId ? { ...e, reactions: updated?.reactions ?? e.reactions } : e)),
      );
    }).catch(() => {});
  }

  const FILTER_TABS: { key: FeedFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "milestones", label: "Milestones" },
    { key: "mentions", label: "Mentions" },
    { key: "announcements", label: "Announcements" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-1 bg-white rounded-lg border border-border p-1 w-fit shadow-card">
        {FILTER_TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setFilter(t.key)}
            className={cn(
              "h-7 px-3 text-xs font-medium rounded transition-colors",
              filter === t.key
                ? "bg-blue-600 text-white"
                : "text-muted-foreground hover:text-foreground hover:bg-gray-100",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-12 gap-3 text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin" strokeWidth={2} />
          <span className="text-sm">Loading feed...</span>
        </div>
      ) : events.length === 0 ? (
        <div className="bg-white rounded-lg border border-border p-8 shadow-card flex flex-col items-center gap-3 text-center">
          <Bell className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
          <h2 className="text-sm font-semibold text-foreground">No activity yet</h2>
          <p className="text-sm text-muted-foreground max-w-sm">
            Team activity — milestone completions, go-lives, CSAT received, and announcements — will appear here.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {events.map((event) => (
            <FeedEventCard key={event.id} event={event} onReact={handleReact} />
          ))}

          {hasMore && (
            <button
              onClick={() => fetchFeed(filter, events.length, true)}
              disabled={loadingMore}
              className="flex items-center justify-center gap-2 py-3 text-sm text-blue-600 hover:text-blue-700 font-medium disabled:opacity-50"
            >
              {loadingMore ? <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} /> : null}
              {loadingMore ? "Loading..." : "Load more"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { user } = useAuth();
  const tabs = getTabsForRole(user?.role);
  const [activeTab, setActiveTab] = useState(tabs[0].key);

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0 flex-shrink-0">
        <span className="text-sm font-semibold text-foreground mr-4">
          {user ? `Good day, ${user.fullName?.split(" ")[0]}` : "Home"}
        </span>
        <div className="flex h-full">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "px-4 h-full text-sm font-medium border-b-2 transition-colors",
                activeTab === tab.key
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {activeTab === "my_day"     && <MyDayTab />}
        {activeTab === "my_work"    && <MyWorkTab />}
        {activeTab === "feed"       && <FeedTab />}
        {activeTab === "meetings"   && <MeetingsTab />}
        {activeTab === "my_team"    && <MyTeamTab />}
        {activeTab === "department" && <DepartmentTab />}
        {activeTab === "reports"    && <ReportsTab />}
        {activeTab === "analytics"  && <AnalyticsTab />}
      </div>
    </div>
  );
}
