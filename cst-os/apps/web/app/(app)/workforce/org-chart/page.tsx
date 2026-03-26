"use client";

import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

interface OrgUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  orgLevel: number | null;
  department: string | null;
  profilePhotoUrl: string | null;
  managerId: string | null;
  reportsToId: string | null;
  children?: OrgUser[];
}

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Admin", manager: "Manager", supervisor: "Supervisor", ba: "Business Analyst",
};

const ROLE_COLORS: Record<string, string> = {
  super_admin: "bg-red-100 text-red-700 border-red-200",
  manager: "bg-violet-100 text-violet-700 border-violet-200",
  supervisor: "bg-blue-100 text-blue-700 border-blue-200",
  ba: "bg-green-100 text-green-700 border-green-200",
};

function buildTree(users: OrgUser[]): OrgUser[] {
  const map: Record<string, OrgUser> = {};
  for (const u of users) map[u.id] = { ...u, children: [] };
  const roots: OrgUser[] = [];
  for (const id of Object.keys(map)) {
    const u = map[id];
    const parentId = u.reportsToId ?? u.managerId;
    if (parentId && map[parentId]) {
      map[parentId].children!.push(u);
    } else {
      roots.push(u);
    }
  }
  return roots;
}

function OrgNode({ user, depth = 0 }: { user: OrgUser; depth?: number }) {
  const [expanded, setExpanded] = useState(depth < 2);
  const hasChildren = (user.children?.length ?? 0) > 0;

  return (
    <div className={cn("flex flex-col", depth > 0 && "ml-8 border-l border-gray-200 pl-4")}>
      <div className="flex items-center gap-3 py-2 group">
        {hasChildren && (
          <button
            onClick={() => setExpanded((e) => !e)}
            className="w-4 h-4 flex items-center justify-center text-muted-foreground hover:text-foreground flex-shrink-0"
          >
            <span className={cn("text-xs transition-transform inline-block", expanded ? "rotate-90" : "")}>▶</span>
          </button>
        )}
        {!hasChildren && <div className="w-4 flex-shrink-0" />}

        <div className="flex items-center gap-2.5 bg-white border border-border rounded-lg px-3 py-2 shadow-sm hover:border-blue-300 hover:shadow-md transition-all cursor-default min-w-0">
          <Avatar name={user.fullName} src={user.profilePhotoUrl} size="sm" />
          <div className="min-w-0">
            <div className="text-sm font-medium truncate">{user.fullName}</div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium", ROLE_COLORS[user.role] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
                {ROLE_LABELS[user.role] ?? user.role}
              </span>
              {user.department && (
                <span className="text-[10px] text-muted-foreground">{user.department}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {expanded && hasChildren && (
        <div>
          {user.children!.map((child) => (
            <OrgNode key={child.id} user={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function OrgChartPage() {
  const { token } = useAuth();
  const [roots, setRoots] = useState<OrgUser[]>([]);
  const [allUsers, setAllUsers] = useState<OrgUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"tree" | "list">("tree");

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await api.get<OrgUser[]>("/users/org-chart", token ?? undefined);
      setAllUsers(data);
      setRoots(buildTree(data));
    } catch {
      setAllUsers([]);
      setRoots([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchData(); }, [fetchData]);

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-0">
        <span className="text-sm font-semibold text-foreground mr-4">Org Chart</span>
        {["tree", "list"].map((v) => (
          <button
            key={v}
            onClick={() => setView(v as "tree" | "list")}
            className={cn(
              "h-full px-4 text-sm font-medium border-b-2 transition-colors capitalize",
              view === v ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {v === "tree" ? "Tree View" : "List View"}
          </button>
        ))}
        <span className="ml-auto text-xs text-muted-foreground">{allUsers.length} members</span>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">Loading...</div>
        ) : view === "tree" ? (
          <div className="bg-white rounded-lg border border-border p-6 shadow-card">
            {roots.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                No org structure defined yet. Set supervisor/manager relationships in Team Members.
              </p>
            ) : (
              roots.map((root) => <OrgNode key={root.id} user={root} depth={0} />)
            )}
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-border shadow-card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-border">
                <tr>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Name</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Role</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Department</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Level</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Email</th>
                </tr>
              </thead>
              <tbody>
                {allUsers.map((u) => (
                  <tr key={u.id} className="border-b border-border last:border-0 hover:bg-gray-50">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Avatar name={u.fullName} src={u.profilePhotoUrl} size="xs" />
                        <span className="font-medium">{u.fullName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={cn("text-xs px-1.5 py-0.5 rounded border font-medium", ROLE_COLORS[u.role] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
                        {ROLE_LABELS[u.role] ?? u.role}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{u.department ?? "—"}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{u.orgLevel ?? "—"}</td>
                    <td className="px-4 py-2.5 text-muted-foreground text-xs">{u.email}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
