"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  Circle,
  Users,
  User,
} from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";

// ── Constants ──────────────────────────────────────────────────────────────────

const MANAGER_ROLES = ["supervisor", "manager", "ceo", "super_admin"];

// ── Types ──────────────────────────────────────────────────────────────────────

interface CalEvent {
  id: string;
  title: string;
  date: string;        // YYYY-MM-DD
  time?: string;       // HH:mm
  type: "meeting" | "milestone" | "task" | "implementation" | "training" | "admin" | "rfa" | "holiday";
  status?: string;
  color: string;
  estimatedHours?: number;
  assignedToId?: string;
}

interface TeamMember {
  id: string;
  fullName: string;
  profilePhotoUrl?: string | null;
  role: string;
}

interface TeamTask {
  id: string;
  title: string;
  status: string;
  type: string;
  dueDate: string | null;
  estimatedHours?: number;
  assignedToId: string | null;
}

interface MemberDaySummary {
  member: TeamMember;
  tasks: TeamTask[];
}

type ViewMode = "month" | "week";
type Perspective = "mine" | "team";
type TypeFilter = "all" | "meetings" | "tasks" | "milestones";

// ── PH Holidays ────────────────────────────────────────────────────────────────

const PH_HOLIDAYS_2025: Record<string, { label: string; type: "regular" | "special" }> = {
  "2025-01-01": { label: "New Year's Day",          type: "regular" },
  "2025-04-09": { label: "Araw ng Kagitingan",       type: "regular" },
  "2025-04-17": { label: "Holy Thursday",            type: "regular" },
  "2025-04-18": { label: "Good Friday",              type: "regular" },
  "2025-04-19": { label: "Black Saturday",           type: "special" },
  "2025-05-01": { label: "Labor Day",                type: "regular" },
  "2025-06-12": { label: "Independence Day",         type: "regular" },
  "2025-08-25": { label: "National Heroes Day",      type: "regular" },
  "2025-11-01": { label: "All Saints Day",           type: "special" },
  "2025-11-02": { label: "All Souls Day",            type: "special" },
  "2025-11-30": { label: "Bonifacio Day",            type: "regular" },
  "2025-12-08": { label: "Immaculate Conception",    type: "special" },
  "2025-12-24": { label: "Christmas Eve",            type: "special" },
  "2025-12-25": { label: "Christmas Day",            type: "regular" },
  "2025-12-30": { label: "Rizal Day",                type: "regular" },
  "2025-12-31": { label: "New Year's Eve",           type: "special" },
};

// ── Color maps ─────────────────────────────────────────────────────────────────

const EVENT_COLORS: Record<string, string> = {
  meeting:        "bg-blue-100 text-blue-800 border-blue-200",
  milestone:      "bg-violet-100 text-violet-800 border-violet-200",
  task:           "bg-green-100 text-green-800 border-green-200",
  implementation: "bg-green-100 text-green-800 border-green-200",
  training:       "bg-amber-100 text-amber-800 border-amber-200",
  admin:          "bg-gray-100 text-gray-700 border-gray-200",
  rfa:            "bg-orange-100 text-orange-800 border-orange-200",
  holiday:        "bg-amber-50 text-amber-700 border-amber-200",
};

const EVENT_DONE_COLORS: Record<string, string> = {
  meeting:        "bg-blue-600 text-white border-blue-600",
  milestone:      "bg-violet-600 text-white border-violet-600",
  task:           "bg-green-600 text-white border-green-600",
  implementation: "bg-green-600 text-white border-green-600",
  training:       "bg-amber-500 text-white border-amber-500",
  admin:          "bg-gray-500 text-white border-gray-500",
  rfa:            "bg-orange-600 text-white border-orange-600",
};

// Status dot colors for team view
const STATUS_DOT: Record<string, string> = {
  done:        "bg-green-500",
  in_progress: "bg-amber-400",
  for_review:  "bg-purple-400",
  blocked:     "bg-red-400",
  todo:        "bg-gray-300",
  cancelled:   "bg-gray-200",
};

// Type badge colors for tooltip
const TYPE_BADGE: Record<string, string> = {
  meeting:        "bg-blue-100 text-blue-700",
  milestone:      "bg-violet-100 text-violet-700",
  task:           "bg-green-100 text-green-700",
  implementation: "bg-green-100 text-green-700",
  training:       "bg-amber-100 text-amber-700",
  admin:          "bg-gray-100 text-gray-600",
  rfa:            "bg-orange-100 text-orange-700",
};

// Status badge colors for tooltip
const STATUS_BADGE: Record<string, string> = {
  done:        "bg-green-100 text-green-700",
  in_progress: "bg-blue-100 text-blue-700",
  for_review:  "bg-purple-100 text-purple-700",
  blocked:     "bg-red-100 text-red-700",
  todo:        "bg-gray-100 text-gray-600",
  cancelled:   "bg-gray-100 text-gray-400",
};

const STATUS_LABELS: Record<string, string> = {
  done:        "Done",
  in_progress: "In Progress",
  for_review:  "For Review",
  blocked:     "Blocked",
  todo:        "To Do",
  cancelled:   "Cancelled",
};

// ── Calendar helpers ──────────────────────────────────────────────────────────

function toDateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getMondayOfWeek(d: Date): Date {
  const day = new Date(d);
  const dow = (day.getDay() + 6) % 7;
  day.setDate(day.getDate() - dow);
  day.setHours(0, 0, 0, 0);
  return day;
}

function getWeekDays(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });
}

function getDaysInMonth(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const last  = new Date(year, month + 1, 0);
  const days: Date[] = [];
  const startDow = (first.getDay() + 6) % 7;
  for (let i = 0; i < startDow; i++) days.push(new Date(year, month, 1 - startDow + i));
  for (let d = 1; d <= last.getDate(); d++) days.push(new Date(year, month, d));
  while (days.length % 7 !== 0) days.push(new Date(days[days.length - 1].getTime() + 86400000));
  return days;
}

const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DAY_LABELS  = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];

// ── Tooltip component ─────────────────────────────────────────────────────────

interface TooltipTask {
  id: string;
  title: string;
  status: string;
  type: string;
  estimatedHours?: number;
}

interface TaskTooltipProps {
  tasks: TooltipTask[];
  memberName: string;
  anchorRef: React.RefObject<HTMLElement>;
  onClose: () => void;
}

function TaskTooltip({ tasks, memberName, anchorRef, onClose }: TaskTooltipProps) {
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (!anchorRef.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    const tooltipW = 260;
    let left = rect.left + rect.width / 2 - tooltipW / 2;
    if (left < 8) left = 8;
    if (left + tooltipW > window.innerWidth - 8) left = window.innerWidth - tooltipW - 8;
    setPos({ top: rect.bottom + 6, left });
  }, [anchorRef]);

  return (
    <div
      ref={tooltipRef}
      style={{ top: pos.top, left: pos.left, width: 260, zIndex: 9999 }}
      className="fixed bg-white border border-border rounded-lg shadow-lg p-3"
      onMouseLeave={onClose}
    >
      <p className="text-xs font-semibold text-foreground mb-2">{memberName}</p>
      <div className="flex flex-col gap-1.5">
        {tasks.map((t) => (
          <div key={t.id} className="flex items-start gap-2">
            <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-medium flex-shrink-0", TYPE_BADGE[t.type] ?? TYPE_BADGE.task)}>
              {t.type}
            </span>
            <span className="text-xs text-foreground flex-1 leading-tight">{t.title}</span>
            <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-medium flex-shrink-0 ml-auto", STATUS_BADGE[t.status] ?? STATUS_BADGE.todo)}>
              {STATUS_LABELS[t.status] ?? t.status}
            </span>
          </div>
        ))}
      </div>
      {tasks.some((t) => t.estimatedHours) && (
        <p className="text-[10px] text-muted-foreground mt-2 border-t border-border pt-2">
          Est. hours: {tasks.reduce((s, t) => s + (t.estimatedHours ?? 1), 0)}h
        </p>
      )}
    </div>
  );
}

// ── Member Day Cell (team week view) ─────────────────────────────────────────

function MemberDayCell({ member, tasks }: { member: TeamMember; tasks: TeamTask[] }) {
  const cellRef = useRef<HTMLDivElement>(null);
  const [showTooltip, setShowTooltip] = useState(false);

  const done     = tasks.filter((t) => t.status === "done").length;
  const total    = tasks.length;
  const totalHrs = tasks.reduce((s, t) => s + (t.estimatedHours ?? 1), 0);
  const pct      = Math.min((totalHrs / 8) * 100, 100);
  const barColor = pct < 70 ? "bg-green-500" : pct < 90 ? "bg-amber-400" : "bg-red-500";

  return (
    <>
      <div
        ref={cellRef}
        className="flex items-start gap-1.5 p-1.5 rounded hover:bg-gray-50 cursor-default transition-colors"
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
      >
        <Avatar name={member.fullName} src={member.profilePhotoUrl} size="xs" />
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-medium text-foreground truncate leading-tight">
            {member.fullName.split(" ")[0]}
          </p>
          <div className="flex items-center gap-1 mt-0.5">
            <span className="text-[9px] text-muted-foreground">{done}/{total}</span>
            <div className="flex-1 h-1 bg-gray-100 rounded-full overflow-hidden">
              <div className={cn("h-full rounded-full transition-all", barColor)} style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="flex gap-0.5 mt-0.5 flex-wrap">
            {tasks.slice(0, 6).map((t) => (
              <span
                key={t.id}
                className={cn("w-2 h-2 rounded-full inline-block", STATUS_DOT[t.status] ?? STATUS_DOT.todo)}
              />
            ))}
          </div>
        </div>
      </div>
      {showTooltip && (
        <TaskTooltip
          tasks={tasks}
          memberName={member.fullName}
          anchorRef={cellRef as React.RefObject<HTMLElement>}
          onClose={() => setShowTooltip(false)}
        />
      )}
    </>
  );
}

// ── Team Month Day Modal ───────────────────────────────────────────────────────

interface TeamDayModalProps {
  dateKey: string;
  summaries: MemberDaySummary[];
  onClose: () => void;
}

function TeamDayModal({ dateKey, summaries, onClose }: TeamDayModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/20 backdrop-blur-[1px]" />
      <div
        className="relative bg-white border border-border rounded-xl shadow-xl p-5 max-w-md w-full mx-4 max-h-[70vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-semibold text-foreground">{dateKey}</p>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground text-lg leading-none">×</button>
        </div>
        {summaries.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">No tasks for this day.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {summaries.map(({ member, tasks }) => (
              <div key={member.id}>
                <div className="flex items-center gap-2 mb-1.5">
                  <Avatar name={member.fullName} src={member.profilePhotoUrl} size="sm" />
                  <span className="text-xs font-semibold text-foreground">{member.fullName}</span>
                  <span className="text-[10px] text-muted-foreground ml-auto">{tasks.filter((t) => t.status === "done").length}/{tasks.length} done</span>
                </div>
                <div className="flex flex-col gap-1 pl-8">
                  {tasks.map((t) => (
                    <div key={t.id} className="flex items-center gap-1.5 text-xs">
                      <span className={cn("w-2 h-2 rounded-full flex-shrink-0", STATUS_DOT[t.status] ?? STATUS_DOT.todo)} />
                      <span className="flex-1 text-foreground leading-tight">{t.title}</span>
                      <span className={cn("text-[9px] px-1.5 py-0.5 rounded font-medium", TYPE_BADGE[t.type] ?? TYPE_BADGE.task)}>
                        {t.type}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Team Month Member Row ─────────────────────────────────────────────────────

function TeamMonthMemberRow({ member, tasks }: { member: TeamMember; tasks: TeamTask[] }) {
  const done  = tasks.filter((t) => t.status === "done").length;
  const total = tasks.length;
  const pct   = Math.min((total / 5) * 100, 100);
  const barColor = pct < 70 ? "bg-green-500" : pct < 90 ? "bg-amber-400" : "bg-red-500";

  return (
    <div className="flex items-center gap-1 py-0.5">
      <Avatar name={member.fullName} src={member.profilePhotoUrl} size="xs" />
      <span className="text-[9px] text-foreground truncate max-w-[48px] leading-tight">
        {member.fullName.split(" ")[0]}
      </span>
      <div className="flex gap-0.5 ml-0.5">
        {tasks.slice(0, 4).map((t) => (
          <span key={t.id} className={cn("w-1.5 h-1.5 rounded-full inline-block", STATUS_DOT[t.status] ?? STATUS_DOT.todo)} />
        ))}
      </div>
      <span className="text-[8px] text-muted-foreground ml-0.5">{done}/{total}</span>
      <div className="flex-1 h-1 bg-gray-100 rounded-full overflow-hidden ml-0.5 min-w-[20px]">
        <div className={cn("h-full rounded-full", barColor)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function CalendarPage() {
  const { token, user } = useAuth();

  // Core view state
  const [view, setView]           = useState<ViewMode>("month");
  const [current, setCurrent]     = useState(new Date());
  const [weekStart, setWeekStart] = useState<Date>(() => getMondayOfWeek(new Date()));

  // Perspective + filter state
  const canSeeTeam  = MANAGER_ROLES.includes(user?.role ?? "");
  const [perspective, setPerspective] = useState<Perspective>("mine");
  const [typeFilter, setTypeFilter]   = useState<TypeFilter>("all");

  // My tasks data
  const [events, setEvents]   = useState<CalEvent[]>([]);
  const [loading, setLoading] = useState(true);

  // Team data
  const [teamMembers, setTeamMembers]     = useState<TeamMember[]>([]);
  const [teamTasks, setTeamTasks]         = useState<TeamTask[]>([]);
  const [teamLoading, setTeamLoading]     = useState(false);

  // Team month day modal
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const year  = current.getFullYear();
  const month = current.getMonth();

  // ── Fetch: My Tasks ──────────────────────────────────────────────────────────

  const fetchEvents = useCallback(async () => {
    if (!token || !user) return;
    setLoading(true);
    try {
      const [meetingsRes, tasksRes] = await Promise.all([
        api.get<{ data: any[] }>(`/meetings?limit=100`, token ?? undefined),
        api.get<any[]>(`/tasks/my-tasks/${user.id}?view=week`, token ?? undefined),
      ]);

      const calEvents: CalEvent[] = [];

      for (const m of (meetingsRes.data ?? [])) {
        if (!m.meetingDate) continue;
        const dateKey = m.meetingDate.split("T")[0];
        const isDone  = m.status === "completed" || m.status === "done";
        calEvents.push({
          id:     m.id,
          title:  m.title,
          date:   dateKey,
          time:   m.meetingDate?.split("T")[1]?.slice(0, 5),
          type:   "meeting",
          status: m.status,
          color:  isDone ? EVENT_DONE_COLORS.meeting : EVENT_COLORS.meeting,
        });
      }

      const taskList = Array.isArray(tasksRes) ? tasksRes : (tasksRes as any)?.data ?? [];
      for (const t of taskList) {
        if (!t.dueDate) continue;
        const dateKey  = t.dueDate.split("T")[0];
        const isDone   = t.status === "done";
        const taskType = t.isMilestone ? "milestone" : (t.type ?? "task");
        calEvents.push({
          id:             t.id,
          title:          t.title,
          date:           dateKey,
          type:           taskType,
          status:         t.status,
          estimatedHours: t.estimatedHours,
          assignedToId:   t.assignedToId,
          color: isDone
            ? (EVENT_DONE_COLORS[taskType] ?? EVENT_DONE_COLORS.task)
            : (EVENT_COLORS[taskType] ?? EVENT_COLORS.task),
        });
      }

      setEvents(calEvents);
    } catch {
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [token, user]);

  // ── Fetch: Team Data ─────────────────────────────────────────────────────────

  const fetchTeamData = useCallback(async () => {
    if (!token || !user || !canSeeTeam) return;
    setTeamLoading(true);
    try {
      const membersRes = await api.get<{ data: any[] } | any[]>(`/users?limit=100&status=active`, token ?? undefined);
      const memberList: TeamMember[] = (
        Array.isArray(membersRes) ? membersRes : (membersRes as any)?.data ?? []
      )
        .filter((u: any) => u.id !== user.id)
        .map((u: any) => ({
          id:              u.id,
          fullName:        u.fullName,
          profilePhotoUrl: u.profilePhotoUrl ?? null,
          role:            u.role,
        }));

      setTeamMembers(memberList);

      const tasksRes = await api.get<any[] | { data: any[] }>(`/tasks?limit=500`, token ?? undefined);
      const rawTasks = Array.isArray(tasksRes) ? tasksRes : (tasksRes as any)?.data ?? [];

      const memberIds = new Set(memberList.map((m) => m.id));
      const mapped: TeamTask[] = rawTasks
        .filter((t: any) => t.dueDate && t.assignedToId && memberIds.has(t.assignedToId))
        .map((t: any) => ({
          id:             t.id,
          title:          t.title,
          status:         t.status,
          type:           t.isMilestone ? "milestone" : (t.type ?? "task"),
          dueDate:        t.dueDate.split("T")[0],
          estimatedHours: t.estimatedHours,
          assignedToId:   t.assignedToId,
        }));

      setTeamTasks(mapped);
    } catch {
      setTeamMembers([]);
      setTeamTasks([]);
    } finally {
      setTeamLoading(false);
    }
  }, [token, user, canSeeTeam]);

  useEffect(() => { fetchEvents(); }, [fetchEvents]);

  useEffect(() => {
    if (perspective === "team" && canSeeTeam) fetchTeamData();
  }, [perspective, canSeeTeam, fetchTeamData]);

  // ── Navigation ───────────────────────────────────────────────────────────────

  function navigate(dir: -1 | 1) {
    if (view === "week") {
      setWeekStart((ws) => {
        const d = new Date(ws);
        d.setDate(d.getDate() + dir * 7);
        return d;
      });
    } else {
      setCurrent((c) => {
        const d = new Date(c);
        d.setMonth(d.getMonth() + dir);
        return d;
      });
    }
  }

  // ── Derived data: My Tasks ───────────────────────────────────────────────────

  const today = toDateKey(new Date());
  const days  = getDaysInMonth(year, month);

  // Apply type filter to personal events
  function applyTypeFilter(evts: CalEvent[]): CalEvent[] {
    if (typeFilter === "all") return evts;
    if (typeFilter === "meetings")   return evts.filter((e) => e.type === "meeting");
    if (typeFilter === "milestones") return evts.filter((e) => e.type === "milestone");
    if (typeFilter === "tasks")      return evts.filter((e) => e.type !== "meeting" && e.type !== "milestone" && e.type !== "holiday");
    return evts;
  }

  const filteredEvents = applyTypeFilter(events);

  const eventsByDate: Record<string, CalEvent[]> = {};
  for (const e of filteredEvents) {
    if (!eventsByDate[e.date]) eventsByDate[e.date] = [];
    eventsByDate[e.date].push(e);
  }
  // Always inject holidays (never filtered)
  for (const [dateKey, holiday] of Object.entries(PH_HOLIDAYS_2025)) {
    if (!eventsByDate[dateKey]) eventsByDate[dateKey] = [];
    if (!eventsByDate[dateKey].find((e) => e.type === "holiday")) {
      eventsByDate[dateKey].unshift({
        id:    `holiday-${dateKey}`,
        title: holiday.label,
        date:  dateKey,
        type:  "holiday",
        color: EVENT_COLORS.holiday,
      });
    }
  }

  // ── Derived data: Team ───────────────────────────────────────────────────────

  // Apply type filter to team tasks
  function applyTypeFilterToTeamTasks(tasks: TeamTask[]): TeamTask[] {
    if (typeFilter === "all") return tasks;
    if (typeFilter === "meetings")   return tasks.filter((t) => t.type === "meeting");
    if (typeFilter === "milestones") return tasks.filter((t) => t.type === "milestone");
    if (typeFilter === "tasks")      return tasks.filter((t) => t.type !== "meeting" && t.type !== "milestone");
    return tasks;
  }

  const filteredTeamTasks = applyTypeFilterToTeamTasks(teamTasks);

  // Group team tasks by date then by member
  const teamTasksByDate: Record<string, Record<string, TeamTask[]>> = {};
  for (const t of filteredTeamTasks) {
    if (!t.dueDate) continue;
    if (!teamTasksByDate[t.dueDate]) teamTasksByDate[t.dueDate] = {};
    if (!teamTasksByDate[t.dueDate][t.assignedToId!]) teamTasksByDate[t.dueDate][t.assignedToId!] = [];
    teamTasksByDate[t.dueDate][t.assignedToId!].push(t);
  }

  const memberById = Object.fromEntries(teamMembers.map((m) => [m.id, m]));

  function getMemberSummariesForDay(dateKey: string): MemberDaySummary[] {
    const byMember = teamTasksByDate[dateKey] ?? {};
    return Object.entries(byMember)
      .map(([memberId, tasks]) => ({ member: memberById[memberId], tasks }))
      .filter((s) => s.member != null);
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  const isTeam = perspective === "team" && canSeeTeam;

  return (
    <div className="flex flex-col h-full">

      {/* ── Filter bar ─────────────────────────────────────────────────────────── */}
      <div className="filter-bar gap-0">
        <Calendar className="w-4 h-4 text-blue-600 mr-2" strokeWidth={2} />
        <span className="text-sm font-semibold text-foreground mr-4">Calendar</span>

        {/* Perspective toggle */}
        <button
          onClick={() => setPerspective("mine")}
          className={cn(
            "h-full px-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5",
            perspective === "mine"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          <User className="w-3.5 h-3.5" strokeWidth={2} />
          My Tasks
        </button>

        {canSeeTeam && (
          <button
            onClick={() => setPerspective("team")}
            className={cn(
              "h-full px-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5",
              perspective === "team"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <Users className="w-3.5 h-3.5" strokeWidth={2} />
            My Team
          </button>
        )}

        {/* Divider */}
        <span className="h-4 w-px bg-border mx-2" />

        {/* View toggle */}
        {(["month", "week"] as ViewMode[]).map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={cn(
              "h-full px-4 text-sm font-medium border-b-2 transition-colors capitalize",
              view === v
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {v}
          </button>
        ))}

        {/* Type filter + nav on the right */}
        <div className="ml-auto flex items-center gap-2">
          {/* Type filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
            className="h-7 px-2 text-xs border border-input rounded bg-white text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">All Types</option>
            <option value="meetings">Meetings</option>
            <option value="tasks">Tasks</option>
            <option value="milestones">Milestones</option>
          </select>

          {/* Nav */}
          <button
            onClick={() => navigate(-1)}
            className="h-7 w-7 rounded border border-input flex items-center justify-center hover:bg-gray-50 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" strokeWidth={2} />
          </button>
          <span className="text-sm font-medium w-44 text-center">
            {view === "week"
              ? (() => {
                  const weekEnd = new Date(weekStart);
                  weekEnd.setDate(weekEnd.getDate() + 6);
                  const sameMonth = weekStart.getMonth() === weekEnd.getMonth();
                  return sameMonth
                    ? `${MONTH_NAMES[weekStart.getMonth()]} ${weekStart.getDate()}–${weekEnd.getDate()}, ${weekStart.getFullYear()}`
                    : `${MONTH_NAMES[weekStart.getMonth()]} ${weekStart.getDate()} – ${MONTH_NAMES[weekEnd.getMonth()]} ${weekEnd.getDate()}, ${weekEnd.getFullYear()}`;
                })()
              : `${MONTH_NAMES[month]} ${year}`}
          </span>
          <button
            onClick={() => navigate(1)}
            className="h-7 w-7 rounded border border-input flex items-center justify-center hover:bg-gray-50 transition-colors"
          >
            <ChevronRight className="w-4 h-4" strokeWidth={2} />
          </button>
          <button
            onClick={() => { setCurrent(new Date()); setWeekStart(getMondayOfWeek(new Date())); }}
            className="h-7 px-3 text-xs border border-input rounded hover:bg-gray-50 transition-colors"
          >
            Today
          </button>
        </div>
      </div>

      {/* ── Legend ─────────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-4 px-4 py-1.5 border-b border-border bg-gray-50/50 text-xs text-muted-foreground flex-wrap">
        {isTeam ? (
          <>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-500 inline-block" /> Done</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400 inline-block" /> In Progress</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-gray-300 inline-block" /> To Do</span>
            <span className="flex items-center gap-1 ml-1">Workload bar: <span className="text-green-600 ml-1">&lt;70%</span> / <span className="text-amber-500 ml-1">70–90%</span> / <span className="text-red-500 ml-1">&gt;90%</span></span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1"><Circle className="w-2.5 h-2.5 fill-blue-500 text-blue-500" /> Meetings</span>
            <span className="flex items-center gap-1"><Circle className="w-2.5 h-2.5 fill-green-500 text-green-500" /> Tasks</span>
            <span className="flex items-center gap-1"><Circle className="w-2.5 h-2.5 fill-violet-500 text-violet-500" /> Milestones</span>
            <span className="flex items-center gap-1"><Circle className="w-2.5 h-2.5 fill-amber-400 text-amber-400" /> PH Holidays</span>
          </>
        )}
        <span className="flex items-center gap-1 ml-auto">
          <span className="w-3 h-1.5 rounded bg-gray-200 inline-block" /> Weekends
        </span>
      </div>

      {/* ── Grid ───────────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto p-4">

        {/* ── Month View ──────────────────────────────────────────────────────── */}
        {view === "month" && (
          <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
            {/* Day headers */}
            <div className="grid grid-cols-7 border-b border-border">
              {DAY_LABELS.map((d) => (
                <div
                  key={d}
                  className={cn(
                    "text-center py-2 text-xs font-semibold text-muted-foreground",
                    (d === "Sat" || d === "Sun") && "bg-gray-50 text-gray-400",
                  )}
                >
                  {d}
                </div>
              ))}
            </div>

            {/* Day cells */}
            <div className="grid grid-cols-7">
              {days.map((day, i) => {
                const dateKey        = toDateKey(day);
                const isCurrentMonth = day.getMonth() === month;
                const isToday        = dateKey === today;
                const isWeekend      = day.getDay() === 0 || day.getDay() === 6;
                const holiday        = PH_HOLIDAYS_2025[dateKey];

                // Team month view
                if (isTeam) {
                  const summaries = getMemberSummariesForDay(dateKey);
                  const hasTasks  = summaries.length > 0;

                  return (
                    <div
                      key={i}
                      className={cn(
                        "min-h-[100px] p-1.5 border-b border-r border-border last:border-r-0",
                        !isCurrentMonth && "bg-gray-50/60",
                        isWeekend && "bg-gray-50",
                        holiday?.type === "regular" && "bg-amber-50",
                        holiday?.type === "special" && "bg-yellow-50",
                        hasTasks && isCurrentMonth && "cursor-pointer hover:bg-blue-50/30 transition-colors",
                      )}
                      onClick={() => hasTasks && isCurrentMonth && setSelectedDay(dateKey)}
                    >
                      <div className="flex items-center gap-1 mb-1">
                        <span className={cn(
                          "w-5 h-5 rounded-full flex items-center justify-center text-xs font-medium",
                          isToday ? "bg-blue-600 text-white" : isCurrentMonth ? "text-foreground" : "text-muted-foreground/40",
                          isWeekend && !isToday && "text-gray-400",
                        )}>
                          {day.getDate()}
                        </span>
                        {holiday && (
                          <span className="text-[9px] text-amber-700 truncate leading-tight font-medium">{holiday.label}</span>
                        )}
                      </div>

                      {/* Team member summary rows */}
                      {isCurrentMonth && (
                        <div className="flex flex-col gap-0.5">
                          {summaries.slice(0, 3).map(({ member, tasks }) => (
                            <TeamMonthMemberRow key={member.id} member={member} tasks={tasks} />
                          ))}
                          {summaries.length > 3 && (
                            <span className="text-[9px] text-muted-foreground px-1">+{summaries.length - 3} more</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }

                // My Tasks month view (original)
                const dayEvents    = eventsByDate[dateKey] ?? [];
                const regularEvents = dayEvents.filter((e) => e.type !== "holiday");

                return (
                  <div
                    key={i}
                    className={cn(
                      "min-h-[90px] p-1.5 border-b border-r border-border last:border-r-0",
                      !isCurrentMonth && "bg-gray-50/60",
                      isWeekend && "bg-gray-50",
                      holiday?.type === "regular" && "bg-amber-50",
                      holiday?.type === "special" && "bg-yellow-50",
                    )}
                  >
                    <div className="flex items-center gap-1 mb-1">
                      <span className={cn(
                        "w-5 h-5 rounded-full flex items-center justify-center text-xs font-medium",
                        isToday ? "bg-blue-600 text-white" : isCurrentMonth ? "text-foreground" : "text-muted-foreground/40",
                        isWeekend && !isToday && "text-gray-400",
                      )}>
                        {day.getDate()}
                      </span>
                      {holiday && (
                        <span className="text-[9px] text-amber-700 truncate leading-tight font-medium">{holiday.label}</span>
                      )}
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {regularEvents.slice(0, 3).map((e) => (
                        <div
                          key={e.id}
                          className={cn("text-[10px] px-1 py-0.5 rounded border truncate leading-tight font-medium", e.color)}
                          title={e.title}
                        >
                          {e.time && <span className="opacity-70 mr-0.5">{e.time}</span>}
                          {e.title}
                        </div>
                      ))}
                      {regularEvents.length > 3 && (
                        <span className="text-[9px] text-muted-foreground px-1">+{regularEvents.length - 3} more</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Week View ────────────────────────────────────────────────────────── */}
        {view === "week" && (
          <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
            {/* Week column headers */}
            <div className="grid grid-cols-7 border-b border-border">
              {getWeekDays(weekStart).map((day) => {
                const dateKey  = toDateKey(day);
                const isToday  = dateKey === today;
                const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                const holiday  = PH_HOLIDAYS_2025[dateKey];
                return (
                  <div
                    key={dateKey}
                    className={cn(
                      "py-2.5 px-2 text-center border-r border-border last:border-r-0",
                      isWeekend && "bg-gray-50",
                      isToday && "bg-blue-50",
                      holiday && "bg-amber-50",
                    )}
                  >
                    <div className={cn(
                      "text-xs font-semibold",
                      isWeekend ? "text-gray-400" : "text-muted-foreground",
                      isToday && "text-blue-600",
                    )}>
                      {DAY_LABELS[(day.getDay() + 6) % 7]}
                    </div>
                    <div className={cn(
                      "text-base font-bold mt-0.5",
                      isToday ? "text-blue-600" : isWeekend ? "text-gray-400" : "text-foreground",
                    )}>
                      {day.getDate()}
                    </div>
                    {holiday && (
                      <div className="text-[9px] text-amber-700 font-medium leading-tight mt-0.5 truncate px-1" title={holiday.label}>
                        {holiday.label}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Week column bodies */}
            <div className="grid grid-cols-7 divide-x divide-border">
              {getWeekDays(weekStart).map((day) => {
                const dateKey   = toDateKey(day);
                const isWeekend = day.getDay() === 0 || day.getDay() === 6;

                // Team week view
                if (isTeam) {
                  const summaries = getMemberSummariesForDay(dateKey);
                  return (
                    <div
                      key={dateKey}
                      className={cn("min-h-[400px] p-1.5 flex flex-col gap-1", isWeekend && "bg-gray-50/50")}
                    >
                      {teamLoading ? (
                        <span className="text-xs text-muted-foreground/30 select-none">Loading…</span>
                      ) : summaries.length === 0 ? (
                        <span className="text-xs text-muted-foreground/30 select-none">—</span>
                      ) : (
                        summaries.map(({ member, tasks }) => (
                          <MemberDayCell key={member.id} member={member} tasks={tasks} />
                        ))
                      )}
                    </div>
                  );
                }

                // My Tasks week view (original)
                const dayEvents     = eventsByDate[dateKey] ?? [];
                const regularEvents = dayEvents.filter((e) => e.type !== "holiday");

                return (
                  <div
                    key={dateKey}
                    className={cn("min-h-[400px] p-2 flex flex-col gap-1", isWeekend && "bg-gray-50/50")}
                  >
                    {regularEvents.length === 0 ? (
                      <span className="text-xs text-muted-foreground/30 select-none">—</span>
                    ) : (
                      regularEvents.map((e) => (
                        <div
                          key={e.id}
                          className={cn("text-[11px] px-1.5 py-1 rounded border truncate leading-tight font-medium cursor-default", e.color)}
                          title={e.title}
                        >
                          {e.time && <span className="opacity-70 mr-0.5 text-[10px]">{e.time}</span>}
                          {e.title}
                        </div>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Loading state */}
        {((perspective === "mine" && loading) || (isTeam && teamLoading && view === "month")) && (
          <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
            Loading…
          </div>
        )}
      </div>

      {/* ── Team Day Modal ──────────────────────────────────────────────────────── */}
      {selectedDay && (
        <TeamDayModal
          dateKey={selectedDay}
          summaries={getMemberSummariesForDay(selectedDay)}
          onClose={() => setSelectedDay(null)}
        />
      )}
    </div>
  );
}
