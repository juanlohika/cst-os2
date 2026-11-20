"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  Home,
  CheckSquare,
  Calendar,
  Users2,
  FolderKanban,
  UserCog,
  TrendingUp,
  ShieldCheck,
  LayoutDashboard,
  Building2,
  UserCheck,
  PhoneCall,
  Star,
  HeartPulse,
  FolderOpen,
  FileText,
  MessageSquare,
  FileCode2,
  GitBranch,
  BarChart2,
  LayoutTemplate,
  Layers,
  BookOpen,
  Users,
  Network,
  Activity,
  CalendarClock,
  Clock,
  ClipboardList,
  Flag,
  UserPlus,
  Target,
  Trophy,
  Gauge,
  PieChart,
  Shield,
  Cpu,
  DollarSign,
  Mail,
  SlidersHorizontal,
  Settings,
  ChevronRight,
  Wrench,
  FileDown,
} from "lucide-react";

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  badge?: number;
}

interface NavHub {
  id: string;
  label: string;
  icon: React.ElementType;
  basePath: string;
  items: NavItem[];
}

const HOME_ITEM = { label: "Home", href: "/dashboard", icon: Home };

const GLOBAL_ITEMS = [
  { label: "My Tasks",  href: "/tasks",    icon: CheckSquare },
  { label: "Calendar",  href: "/calendar", icon: Calendar },
];

const NAV_HUBS: NavHub[] = [
  {
    id: "clients",
    label: "Client Management",
    icon: Users2,
    basePath: "/clients",
    items: [
      { label: "Dashboard",            href: "/clients/dashboard",      icon: LayoutDashboard },
      { label: "All Accounts",         href: "/clients",                icon: Building2 },
      { label: "Acquisition Pipeline", href: "/clients/pipeline",       icon: PieChart },
      { label: "Account Assignment",   href: "/clients/assignment",     icon: UserCheck },
      { label: "Courtesy Calls",       href: "/clients/courtesy-calls", icon: PhoneCall },
      { label: "CSAT Surveys",         href: "/clients/csat",           icon: Star },
      { label: "Client Health Monitor",href: "/clients/health",         icon: HeartPulse },
    ],
  },
  {
    id: "projects",
    label: "Project Management",
    icon: FolderKanban,
    basePath: "/projects",
    items: [
      { label: "Dashboard",         href: "/projects/dashboard",      icon: LayoutDashboard },
      { label: "All Projects",      href: "/projects",                icon: FolderOpen },
      { label: "RFAs",              href: "/projects/rfas",           icon: FileText },
      { label: "Meetings",          href: "/projects/meetings",       icon: MessageSquare },
      { label: "BRDs",              href: "/projects/brds",           icon: FileCode2 },
      { label: "Process Flows",     href: "/projects/process-flows",  icon: GitBranch },
      { label: "Team Gantt",        href: "/projects/team-gantt",     icon: BarChart2 },
      { label: "Project Templates", href: "/projects/templates",      icon: LayoutTemplate },
      { label: "Timeline Baselines",href: "/projects/baselines",      icon: Layers },
      { label: "Knowledge Base",    href: "/projects/knowledge-base", icon: BookOpen },
    ],
  },
  {
    id: "workforce",
    label: "Workforce Management",
    icon: UserCog,
    basePath: "/workforce",
    items: [
      { label: "Dashboard",         href: "/workforce/dashboard",         icon: LayoutDashboard },
      { label: "Team Members",      href: "/workforce/team",              icon: Users },
      { label: "Org Chart",         href: "/workforce/org-chart",         icon: Network },
      { label: "Workload View",     href: "/workforce/workload",          icon: Activity },
      { label: "Monthly Planning",  href: "/workforce/monthly-planning",  icon: CalendarClock },
      { label: "Time Logs",         href: "/workforce/time-logs",         icon: Clock },
      { label: "Manpower Planning", href: "/workforce/manpower-planning", icon: ClipboardList },
      { label: "Department Goals",  href: "/workforce/department-goals",  icon: Flag },
      { label: "Onboarding Tracker",href: "/workforce/onboarding",        icon: UserPlus },
    ],
  },
  {
    id: "performance",
    label: "Performance",
    icon: TrendingUp,
    basePath: "/performance",
    items: [
      { label: "Dashboard",         href: "/performance/dashboard",      icon: LayoutDashboard },
      { label: "KPI Scorecards",    href: "/performance/kpi",            icon: Trophy },
      { label: "Milestone Tracker", href: "/performance/milestones",     icon: Gauge },
      { label: "Usage & Targets",   href: "/performance/usage-targets",  icon: Target },
    ],
  },
  {
    id: "tools",
    label: "Tools",
    icon: Wrench,
    basePath: "/tools",
    items: [
      { label: "PDF Compressor", href: "/tools/pdf-compressor", icon: FileDown },
    ],
  },
  {
    id: "admin",
    label: "Administration",
    icon: ShieldCheck,
    basePath: "/admin",
    items: [
      { label: "System Health",    href: "/admin/system-health",    icon: Shield },
      { label: "AI Apps & Skills", href: "/admin/ai-apps",          icon: Cpu },
      { label: "AI Cost Monitor",  href: "/admin/ai-cost",          icon: DollarSign },
      { label: "Org Chart",        href: "/admin/org-chart",        icon: Network },
      { label: "Script Templates", href: "/admin/script-templates", icon: ClipboardList },
      { label: "Email Automation", href: "/admin/email-automation", icon: Mail },
      { label: "Custom Fields",    href: "/admin/custom-fields",    icon: SlidersHorizontal },
      { label: "System Settings",  href: "/admin/settings",         icon: Settings },
    ],
  },
];

interface LeftNavProps {
  className?: string;
}

export function LeftNav({ className }: LeftNavProps) {
  const pathname = usePathname();

  // Determine which hub is active based on current path
  const activeHubId = NAV_HUBS.find((hub) =>
    pathname.startsWith(hub.basePath)
  )?.id ?? null;

  // Expanded hubs: active hub is always expanded; others start collapsed
  const [expandedHubs, setExpandedHubs] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    if (activeHubId) initial.add(activeHubId);
    return initial;
  });

  const toggleHub = (id: string) => {
    setExpandedHubs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const isHomeActive = pathname === "/dashboard";

  return (
    <aside
      className={cn(
        "flex flex-col bg-gray-900 text-gray-300 overflow-y-auto overflow-x-hidden",
        "w-[var(--left-nav-w)] flex-shrink-0",
        className,
      )}
    >
      {/* Logo */}
      <div className="flex items-center gap-2.5 h-[var(--top-bar-h)] px-4 flex-shrink-0 border-b border-gray-700/50">
        <div className="w-6 h-6 rounded bg-blue-600 flex items-center justify-center flex-shrink-0">
          <Shield className="w-3.5 h-3.5 text-white" strokeWidth={2} />
        </div>
        <span className="font-semibold text-white text-sm tracking-tight">CST OS</span>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-2">
        {/* Home */}
        <div className="px-2 mb-1">
          <Link
            href={HOME_ITEM.href}
            className={cn(
              "flex items-center gap-2.5 px-3 h-8 rounded text-sm font-medium transition-colors select-none",
              isHomeActive
                ? "bg-blue-600 text-white"
                : "text-gray-400 hover:text-white hover:bg-gray-700/60",
            )}
          >
            <Home className="w-4 h-4 flex-shrink-0" strokeWidth={2} />
            <span className="truncate">Home</span>
          </Link>
        </div>

        {/* Global workspace items */}
        {GLOBAL_ITEMS.map((item) => {
          const ItemIcon = item.icon;
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <div key={item.href} className="px-2 mb-0.5">
              <Link
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 px-3 h-8 rounded text-sm font-medium transition-colors select-none",
                  isActive
                    ? "bg-blue-600 text-white"
                    : "text-gray-400 hover:text-white hover:bg-gray-700/60",
                )}
              >
                <ItemIcon className="w-4 h-4 flex-shrink-0" strokeWidth={2} />
                <span className="truncate">{item.label}</span>
              </Link>
            </div>
          );
        })}

        {/* Divider */}
        <div className="mx-4 my-1.5 border-t border-gray-700/40" />

        {/* Hubs */}
        {NAV_HUBS.map((hub) => {
          const HubIcon = hub.icon;
          const isExpanded = expandedHubs.has(hub.id);
          const isHubActive = pathname.startsWith(hub.basePath);

          return (
            <div key={hub.id} className="mb-0.5">
              {/* Hub Header */}
              <button
                type="button"
                onClick={() => toggleHub(hub.id)}
                className={cn(
                  "w-full flex items-center gap-2.5 px-3 mx-2 h-8 rounded text-xs font-semibold uppercase tracking-wider",
                  "transition-colors select-none cursor-pointer",
                  "w-[calc(100%-16px)]",
                  isHubActive
                    ? "text-blue-400"
                    : "text-gray-500 hover:text-gray-300",
                )}
              >
                <HubIcon className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={2} />
                <span className="truncate flex-1 text-left">{hub.label}</span>
                <ChevronRight
                  className={cn(
                    "w-3 h-3 flex-shrink-0 transition-transform",
                    isExpanded && "rotate-90",
                  )}
                  strokeWidth={2.5}
                />
              </button>

              {/* Hub Items */}
              {isExpanded && (
                <div className="mt-0.5 mb-1 ml-4 border-l border-gray-700/50 pl-1 flex flex-col gap-0.5">
                  {hub.items.map((item) => {
                    // For "All Accounts" and "All Projects" — exact match to avoid
                    // /clients/dashboard also matching /clients
                    const isActive =
                      item.href === hub.basePath
                        ? pathname === hub.basePath || pathname === `${hub.basePath}/`
                        : pathname.startsWith(item.href);
                    const ItemIcon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={cn(
                          "flex items-center gap-2 px-2 h-7 rounded text-xs transition-colors",
                          isActive
                            ? "bg-blue-600 text-white font-medium"
                            : "text-gray-400 hover:text-white hover:bg-gray-700/50",
                        )}
                      >
                        <ItemIcon className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={2} />
                        <span className="truncate">{item.label}</span>
                        {item.badge != null && item.badge > 0 && (
                          <span className="ml-auto bg-blue-500 text-white rounded-full text-[10px] px-1.5 min-w-[16px] text-center leading-4">
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Version */}
      <div className="px-4 py-3 border-t border-gray-700/50">
        <span className="text-xs text-gray-500">v3.0.0</span>
      </div>
    </aside>
  );
}
