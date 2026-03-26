"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Search, Bell, ChevronDown, LogOut, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";

interface TopBarProps {
  user?: {
    fullName: string;
    email: string;
    profilePhotoUrl?: string | null;
    role: string;
  } | null;
  onSearchOpen?: () => void;
  className?: string;
}

interface AppNotification {
  id: string;
  title: string;
  body: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

const ROLE_LABELS: Record<string, string> = {
  super_admin:          "Super Admin",
  manager:              "Manager",
  supervisor:           "Supervisor",
  sr_business_analyst:  "Sr. BA",
  jr_business_analyst:  "Jr. BA",
  viewer:               "Viewer",
  pending_setup:        "Pending Setup",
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

export function TopBar({ user, onSearchOpen, className }: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { token } = useAuth();

  // Close dropdowns when clicking outside
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const [notifs, countRes] = await Promise.all([
        api.get<AppNotification[]>("/notifications", token),
        api.get<{ count: number }>("/notifications/unread-count", token),
      ]);
      setNotifications(Array.isArray(notifs) ? notifs.slice(0, 10) : []);
      setUnreadCount(countRes?.count ?? 0);
    } catch {
      // ignore
    }
  }, [token]);

  // Poll every 30 seconds
  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  async function handleMarkAllRead() {
    if (!token) return;
    try {
      await api.patch("/notifications/read-all", {}, token);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  }

  async function handleMarkRead(id: string) {
    if (!token) return;
    try {
      await api.patch(`/notifications/${id}/read`, {}, token);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  }

  function handleLogout() {
    sessionStorage.removeItem("cst_token");
    router.replace("/auth/login");
  }

  return (
    <header
      className={cn(
        "top-bar col-start-2 col-end-3 row-start-1 row-end-2 z-30",
        "border-b border-border bg-white",
        className,
      )}
    >
      {/* Global Search trigger (Cmd+K) */}
      <button
        onClick={onSearchOpen}
        className="flex items-center gap-2 h-7 px-3 rounded border border-input bg-gray-50
                   text-sm text-muted-foreground hover:border-gray-400 transition-colors
                   min-w-[180px] max-w-xs flex-1"
        aria-label="Search (Cmd+K)"
      >
        <Search className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={2} />
        <span className="truncate">Search...</span>
        <kbd className="ml-auto text-xs bg-white border border-input rounded px-1 text-gray-400">
          ⌘K
        </kbd>
      </button>

      {/* Right side */}
      <div className="flex items-center gap-2 ml-auto">
        {/* Notification Bell */}
        <div ref={bellRef} className="relative">
          <button
            onClick={() => setBellOpen((o) => !o)}
            className="relative h-7 w-7 flex items-center justify-center rounded
                       hover:bg-gray-100 text-muted-foreground transition-colors"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" strokeWidth={2} />
            {unreadCount > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-[14px] h-3.5 px-0.5 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center leading-none">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>

          {bellOpen && (
            <div className="absolute right-0 top-full mt-1 w-80 bg-white rounded-lg border border-border shadow-modal z-50 overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-gray-50">
                <span className="text-xs font-semibold text-foreground">
                  Notifications {unreadCount > 0 && <span className="text-blue-600">({unreadCount} new)</span>}
                </span>
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700"
                  >
                    <CheckCheck className="w-3 h-3" strokeWidth={2} />
                    Mark all read
                  </button>
                )}
              </div>

              {/* Notifications list */}
              <div className="max-h-72 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-xs text-muted-foreground gap-2">
                    <Bell className="w-5 h-5" strokeWidth={1.5} />
                    <span>No notifications yet</span>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => handleMarkRead(n.id)}
                      className={cn(
                        "w-full text-left px-3 py-2.5 border-b border-border last:border-0 hover:bg-gray-50 transition-colors",
                        !n.isRead && "bg-blue-50/60",
                      )}
                    >
                      <div className="flex items-start gap-2">
                        {!n.isRead && (
                          <div className="w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0 mt-1.5" />
                        )}
                        <div className={cn("flex-1", n.isRead && "pl-3.5")}>
                          <p className="text-xs font-medium text-foreground leading-snug">
                            {n.title}
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug line-clamp-2">
                            {n.body}
                          </p>
                          <p className="text-[10px] text-muted-foreground/60 mt-1">
                            {timeAgo(n.createdAt)}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>

              {/* Footer */}
              <div className="px-3 py-2 border-t border-border bg-gray-50 text-center">
                <button
                  onClick={() => { setBellOpen(false); }}
                  className="text-xs text-blue-600 hover:text-blue-700"
                >
                  See all notifications
                </button>
              </div>
            </div>
          )}
        </div>

        {/* User menu */}
        {user && (
          <div ref={menuRef} className="relative">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="flex items-center gap-2 h-7 px-2 rounded hover:bg-gray-100 transition-colors"
            >
              <Avatar name={user.fullName} src={user.profilePhotoUrl} size="xs" />
              <div className="flex flex-col items-start leading-tight hidden sm:flex">
                <span className="text-xs font-medium text-foreground truncate max-w-[120px]">
                  {user.fullName}
                </span>
                <span className="text-2xs text-muted-foreground">
                  {ROLE_LABELS[user.role] ?? user.role}
                </span>
              </div>
              <ChevronDown className="w-3 h-3 text-muted-foreground" strokeWidth={2} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-full mt-1 w-48 bg-white rounded-lg border border-border shadow-modal py-1 z-50">
                <div className="px-3 py-2 border-b border-border">
                  <p className="text-xs font-medium text-foreground truncate">{user.fullName}</p>
                  <p className="text-2xs text-muted-foreground truncate">{user.email}</p>
                </div>
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-600
                             hover:bg-red-50 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" strokeWidth={2} />
                  Log out
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
