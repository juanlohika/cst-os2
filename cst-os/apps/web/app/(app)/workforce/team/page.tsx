"use client";

import { useState, useEffect, useCallback } from "react";
import { Search, Mail, Clock, ShieldCheck, Plus } from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Avatar } from "@/components/ui/avatar";
import { NotionTable, Column } from "@/components/ui/notion-table";
import { Drawer, DrawerField, DrawerSection } from "@/components/ui/drawer";
import { cn, STATUS_COLORS } from "@/lib/utils";

interface User {
  id: string;
  fullName: string;
  email: string;
  role: string;
  department: string | null;
  status: string;
  profilePhotoUrl: string | null;
  orgLevel: string | null;
  capacityHoursPerWeek: number | null;
  reportsToId: string | null;
  managerId: string | null;
}

interface EditForm {
  fullName: string;
  email: string;
  role: string;
  department: string;
  orgLevel: string;
  capacityHoursPerWeek: string;
  status: string;
  reportsToId: string;
}

const ROLE_OPTIONS = [
  { value: "super_admin",         label: "Super Admin" },
  { value: "manager",             label: "Manager" },
  { value: "supervisor",          label: "Supervisor" },
  { value: "sr_business_analyst", label: "Sr. Business Analyst" },
  { value: "jr_business_analyst", label: "Jr. Business Analyst" },
  { value: "viewer",              label: "Viewer" },
];

const ROLE_LABELS: Record<string, string> = Object.fromEntries(ROLE_OPTIONS.map((r) => [r.value, r.label]));
const STATUS_LABELS: Record<string, string> = { active: "Active", inactive: "Inactive", pending_setup: "Pending Setup" };

const toEditForm = (u: User): EditForm => ({
  fullName: u.fullName,
  email: u.email,
  role: u.role,
  department: u.department ?? "",
  orgLevel: u.orgLevel ?? "",
  capacityHoursPerWeek: u.capacityHoursPerWeek != null ? String(u.capacityHoursPerWeek) : "",
  status: u.status,
  reportsToId: u.reportsToId ?? u.managerId ?? "",
});

export default function AdminUsersPage() {
  const { token, user: me } = useAuth();
  const { toast } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [selected, setSelected] = useState<User | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editForm, setEditForm] = useState<EditForm>(toEditForm({ id: "", fullName: "", email: "", role: "", department: null, status: "active", profilePhotoUrl: null, orgLevel: null, capacityHoursPerWeek: null, reportsToId: null, managerId: null }));
  const [saving, setSaving] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState({ fullName: "", email: "", role: "jr_business_analyst", department: "", capacityHoursPerWeek: "40" });
  const [addSaving, setAddSaving] = useState(false);

  const isSuperAdmin = me?.role === "super_admin";

  const fetchUsers = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (search) params.set("search", search);
      if (roleFilter) params.set("role", roleFilter);
      const res = await api.get<{ data: User[]; total: number }>(`/users?${params}`, token ?? undefined);
      setUsers(res.data);
      setTotal(res.total);
    } catch (err: any) {
      toast(err?.message ?? "Failed to load users", "error");
    } finally {
      setLoading(false);
    }
  }, [token, search, roleFilter]);

  useEffect(() => {
    const t = setTimeout(fetchUsers, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [fetchUsers, search]);

  function openDrawer(user: User) {
    setSelected(user);
    setEditForm(toEditForm(user));
    setDrawerOpen(true);
  }

  async function handleSave() {
    if (!token || !selected) return;
    setSaving(true);
    try {
      await api.patch(`/users/${selected.id}`, {
        fullName: editForm.fullName || undefined,
        role: editForm.role || undefined,
        department: editForm.department || undefined,
        orgLevel: editForm.orgLevel || undefined,
        capacityHoursPerWeek: editForm.capacityHoursPerWeek ? Number(editForm.capacityHoursPerWeek) : undefined,
        status: editForm.status || undefined,
        reportsToId: editForm.reportsToId || undefined,
      }, token);
      const capacity = editForm.capacityHoursPerWeek ? Number(editForm.capacityHoursPerWeek) : null;
      setUsers((prev) => prev.map((u) => u.id === selected.id
        ? { ...u, fullName: editForm.fullName, role: editForm.role, department: editForm.department || null, orgLevel: editForm.orgLevel || null, capacityHoursPerWeek: capacity, status: editForm.status, reportsToId: editForm.reportsToId || null }
        : u
      ));
      toast("User updated", "success");
      setDrawerOpen(false);
    } catch (err: any) {
      toast(err?.message ?? "Failed to update user", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddUser(e: React.FormEvent) {
    e.preventDefault();
    if (!addForm.fullName.trim() || !addForm.email.trim()) return;
    setAddSaving(true);
    try {
      const newUser = await api.post<User>("/users", {
        fullName: addForm.fullName.trim(),
        email: addForm.email.trim(),
        role: addForm.role || undefined,
        department: addForm.department || undefined,
        capacityHoursPerWeek: addForm.capacityHoursPerWeek ? Number(addForm.capacityHoursPerWeek) : undefined,
      }, token ?? undefined);
      setUsers((prev) => [newUser, ...prev]);
      setTotal((t) => t + 1);
      toast(`${addForm.fullName} added`, "success");
      setAddModalOpen(false);
      setAddForm({ fullName: "", email: "", role: "jr_business_analyst", department: "", capacityHoursPerWeek: "40" });
    } catch (err: any) {
      toast(err?.message ?? "Failed to add user", "error");
    } finally {
      setAddSaving(false);
    }
  }

  const columns: Column<User>[] = [
    {
      key: "fullName",
      header: "Member",
      width: 240,
      render: (u) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={u.fullName} src={u.profilePhotoUrl} size="sm" />
          <div>
            <div className="font-medium text-foreground flex items-center gap-1.5">
              {u.fullName}
              {u.id === me?.id && (
                <span className="text-2xs bg-blue-100 text-blue-700 border border-blue-200 rounded px-1">you</span>
              )}
            </div>
            {u.orgLevel && <div className="text-xs text-muted-foreground">{u.orgLevel}</div>}
          </div>
        </div>
      ),
    },
    {
      key: "email",
      header: "Email",
      width: 220,
      render: (u) => <span className="text-muted-foreground">{u.email}</span>,
    },
    {
      key: "role",
      header: "Role",
      width: 160,
      render: (u) => <span className="text-sm">{ROLE_LABELS[u.role] ?? u.role}</span>,
    },
    {
      key: "department",
      header: "Department",
      width: 130,
      render: (u) => <span className="text-muted-foreground">{u.department ?? "—"}</span>,
    },
    {
      key: "capacityHoursPerWeek",
      header: "Capacity",
      width: 100,
      render: (u) => (
        <span className="text-muted-foreground">
          {u.capacityHoursPerWeek != null ? `${u.capacityHoursPerWeek}h/wk` : "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: 110,
      render: (u) => (
        <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", STATUS_COLORS[u.status] ?? STATUS_COLORS.active)}>
          {STATUS_LABELS[u.status] ?? u.status}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Filter bar */}
      <div className="filter-bar gap-2">
        <span className="text-sm font-semibold text-foreground">Users</span>
        <span className="text-xs text-muted-foreground">({total})</span>

        <div className="relative ml-3">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" strokeWidth={2} />
          <input
            type="text"
            placeholder="Search users..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 pr-3 h-7 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-52"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-7 text-sm border border-input rounded bg-white px-2 focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <option value="">All Roles</option>
          {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>

        {isSuperAdmin && (
          <button
            onClick={() => setAddModalOpen(true)}
            className="ml-auto flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
            Add User
          </button>
        )}
      </div>

      {/* Notion Table */}
      <div className="flex-1 overflow-auto">
        <NotionTable
          columns={columns}
          data={users}
          loading={loading}
          getKey={(u) => u.id}
          onRowClick={openDrawer}
          emptyMessage="No users yet. Click + New to invite a team member."
        />
      </div>

      {/* User Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selected?.fullName ?? "User"}
      >
        {selected && (
          <div className="flex flex-col gap-6">
            {/* Avatar + identity */}
            <div className="flex items-center gap-4 px-6 py-4 border-b border-border">
              <Avatar name={selected.fullName} src={selected.profilePhotoUrl} size="lg" />
              <div>
                <div className="font-semibold text-base text-foreground">{selected.fullName}</div>
                <div className="text-sm text-muted-foreground">{selected.email}</div>
              </div>
            </div>

            <DrawerSection title="Identity" />
            <DrawerField label="Full Name">
              <input
                type="text"
                value={editForm.fullName}
                disabled={!isSuperAdmin}
                onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                className="w-full h-8 px-3 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring disabled:bg-gray-50 disabled:text-muted-foreground"
              />
            </DrawerField>
            <DrawerField label="Email">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Mail className="w-3.5 h-3.5" />
                {selected.email}
              </div>
            </DrawerField>
            <DrawerField label="Org Level">
              <input
                type="text"
                value={editForm.orgLevel}
                disabled={!isSuperAdmin}
                onChange={(e) => setEditForm({ ...editForm, orgLevel: e.target.value })}
                className="w-full h-8 px-3 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring disabled:bg-gray-50 disabled:text-muted-foreground"
                placeholder="e.g. Senior"
              />
            </DrawerField>

            <DrawerSection title="Role & Access" />
            <DrawerField label="Role">
              {isSuperAdmin && selected.id !== me?.id ? (
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                  className="h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              ) : (
                <div className="flex items-center gap-2 text-sm">
                  <ShieldCheck className="w-3.5 h-3.5 text-muted-foreground" />
                  {ROLE_LABELS[selected.role] ?? selected.role}
                </div>
              )}
            </DrawerField>
            <DrawerField label="Status">
              {isSuperAdmin && selected.id !== me?.id ? (
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="pending_setup">Pending Setup</option>
                </select>
              ) : (
                <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", STATUS_COLORS[selected.status] ?? STATUS_COLORS.active)}>
                  {STATUS_LABELS[selected.status] ?? selected.status}
                </span>
              )}
            </DrawerField>

            <DrawerSection title="Work Info" />
            <DrawerField label="Department">
              <input
                type="text"
                value={editForm.department}
                disabled={!isSuperAdmin}
                onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                className="w-full h-8 px-3 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring disabled:bg-gray-50 disabled:text-muted-foreground"
                placeholder="e.g. CST"
              />
            </DrawerField>
            <DrawerField label="Capacity">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={80}
                  value={editForm.capacityHoursPerWeek}
                  disabled={!isSuperAdmin}
                  onChange={(e) => setEditForm({ ...editForm, capacityHoursPerWeek: e.target.value })}
                  className="w-24 h-8 px-3 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring disabled:bg-gray-50 disabled:text-muted-foreground"
                />
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Clock className="w-3 h-3" /> hours/week
                </span>
              </div>
            </DrawerField>
            <DrawerField label="Reports To">
              {isSuperAdmin && selected.id !== me?.id ? (
                <select
                  value={editForm.reportsToId}
                  onChange={(e) => setEditForm({ ...editForm, reportsToId: e.target.value })}
                  className="h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-full"
                >
                  <option value="">— None —</option>
                  {users
                    .filter((u) => u.id !== selected.id && ["super_admin", "manager", "supervisor"].includes(u.role))
                    .map((u) => (
                      <option key={u.id} value={u.id}>{u.fullName} ({ROLE_LABELS[u.role] ?? u.role})</option>
                    ))}
                </select>
              ) : (
                <div className="text-sm text-muted-foreground">
                  {users.find((u) => u.id === (selected.reportsToId ?? selected.managerId))?.fullName ?? "—"}
                </div>
              )}
            </DrawerField>

            {isSuperAdmin && selected.id !== me?.id && (
              <div className="flex gap-2 px-6 pt-2 pb-4 border-t border-border mt-2">
                <button
                  onClick={() => setDrawerOpen(false)}
                  className="flex-1 h-8 text-sm border border-input rounded bg-white hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="flex-1 h-8 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:opacity-50"
                >
                  {saving ? "Saving…" : "Save Changes"}
                </button>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Add User Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setAddModalOpen(false)} />
          <div className="relative bg-white rounded-xl shadow-modal w-[440px] max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <span className="font-semibold text-foreground">Add Team Member</span>
            </div>
            <form onSubmit={handleAddUser} className="px-6 py-5 flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-foreground mb-1">Full Name *</label>
                  <input
                    required
                    type="text"
                    autoFocus
                    value={addForm.fullName}
                    onChange={(e) => setAddForm({ ...addForm, fullName: e.target.value })}
                    className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
                    placeholder="Maria Santos"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-foreground mb-1">Email *</label>
                  <input
                    required
                    type="email"
                    value={addForm.email}
                    onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                    className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
                    placeholder="maria@mobileoptima.com"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Role</label>
                  <select
                    value={addForm.role}
                    onChange={(e) => setAddForm({ ...addForm, role: e.target.value })}
                    className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">Department</label>
                  <input
                    type="text"
                    value={addForm.department}
                    onChange={(e) => setAddForm({ ...addForm, department: e.target.value })}
                    className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
                    placeholder="CST"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-foreground mb-1">Capacity (hours/week)</label>
                  <input
                    type="number"
                    min={1}
                    max={80}
                    value={addForm.capacityHoursPerWeek}
                    onChange={(e) => setAddForm({ ...addForm, capacityHoursPerWeek: e.target.value })}
                    className="w-32 h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
              </div>
              <div className="flex gap-2 pt-2 border-t border-border">
                <button type="button" onClick={() => setAddModalOpen(false)} className="flex-1 h-8 text-sm border border-input rounded bg-white hover:bg-gray-50 transition-colors">
                  Cancel
                </button>
                <button type="submit" disabled={addSaving} className="flex-1 h-8 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:opacity-50">
                  {addSaving ? "Adding…" : "Add User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
