"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, ExternalLink, LayoutTemplate, ChevronRight, CheckCircle2, Users } from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Drawer, DrawerField, DrawerSection } from "@/components/ui/drawer";
import { NotionTable, CustomFieldDef, CustomFieldValue, FieldValueEditor } from "@/components/ui/notion-table";
import { cn, formatDate, STATUS_COLORS, PRIORITY_COLORS, PRIORITY_LABELS } from "@/lib/utils";
import { Pagination } from "@/components/ui/pagination";
import { DateInput } from "@/components/ui/date-input";

interface Project {
  id: string;
  projectName: string;
  projectType: string;
  phase: string;
  status: string;
  priority: string | null;
  planningStatus: string;
  startDate: string | null;
  targetGoLiveDate: string | null;
  scopeDescription: string | null;
  riskNotes: string | null;
  riskLevel: string | null;
  client: { id: string; companyName: string };
  pm: { id: string; fullName: string; profilePhotoUrl: string | null } | null;
  _count: { tasks: number; teamMembers: number };
}

interface ClientOption { id: string; companyName: string; }
interface UserOption { id: string; fullName: string; }
interface TemplateOption { id: string; code: string; name: string; projectType: string; version: number; }

const STATUS_LABELS: Record<string, string> = { draft: "Draft", active: "Active", on_hold: "On Hold", completed: "Completed", cancelled: "Cancelled" };
const PHASE_LABELS: Record<string, string> = {
  discovery: "Discovery", analysis: "Analysis", development: "Development",
  uat: "UAT", go_live: "Go-Live", hypercare: "Hypercare",
  completed: "Completed", turnover_to_maintenance: "Maintenance",
};
const TYPE_LABELS: Record<string, string> = {
  new_implementation: "New Implementation",
  re_implementation: "Re-Implementation",
  expansion: "Expansion",
  customization: "Customization",
};

export default function ProjectsPage() {
  const { token, user } = useAuth();
  const { toast } = useToast();

  const [projects, setProjects] = useState<Project[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [planningFilter, setPlanningFilter] = useState<"official" | "projected">("official");

  const [selected, setSelected] = useState<Project | null>(null);
  const [editValues, setEditValues] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);

  const [customFields, setCustomFields] = useState<CustomFieldDef[]>([]);
  const [customValues, setCustomValues] = useState<Record<string, CustomFieldValue[]>>({});

  const [clientOptions, setClientOptions] = useState<ClientOption[]>([]);
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [templateOptions, setTemplateOptions] = useState<TemplateOption[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addWizardStep, setAddWizardStep] = useState<1 | 2>(1);
  const [addForm, setAddForm] = useState({ clientId: "", projectName: "", projectType: "new_implementation", priority: "medium", templateId: "", planningStatus: "official" });
  const [roleAssignments, setRoleAssignments] = useState<{ project_manager: string; project_support: string[] }>({ project_manager: "", project_support: [] });
  const [createdProjectId, setCreatedProjectId] = useState<string | null>(null);
  const [applyingTemplate, setApplyingTemplate] = useState(false);

  const router = useRouter();
  const canManage = user?.role === "super_admin" || user?.role === "manager";
  const isAdmin = user?.role === "super_admin";

  const PAGE_SIZE = 25;
  const [page, setPage] = useState(1);

  const fetchProjects = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), page: String(page) });
      if (search) params.set("search", search);
      if (statusFilter) params.set("status", statusFilter);
      params.set("planningStatus", planningFilter);
      const res = await api.get<{ data: Project[]; total: number }>(`/projects?${params}`, token ?? undefined);
      setProjects(res.data);
      setTotal(res.total);
    } catch (err: any) {
      toast(err?.message ?? "Failed to load projects", "error");
    } finally {
      setLoading(false);
    }
  }, [token, search, statusFilter, planningFilter, page, toast]);

  const fetchCustomFields = useCallback(async () => {
    if (!token) return;
    try {
      const fields = await api.get<CustomFieldDef[]>("/custom-fields?entityType=project", token ?? undefined);
      setCustomFields(fields);
    } catch { /* silent */ }
  }, [token]);

  useEffect(() => {
    const t = setTimeout(fetchProjects, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [fetchProjects, search]);

  useEffect(() => { setPage(1); }, [search, statusFilter]);

  useEffect(() => { fetchCustomFields(); }, [fetchCustomFields]);

  useEffect(() => {
    if (!token || projects.length === 0 || customFields.length === 0) return;
    projects.forEach(async (p) => {
      if (customValues[p.id]) return;
      try {
        const vals = await api.get<CustomFieldValue[]>(`/custom-fields/values/${p.id}`, token ?? undefined);
        setCustomValues((prev) => ({ ...prev, [p.id]: vals }));
      } catch { /* silent */ }
    });
  }, [projects, customFields, token]);

  async function loadDropdowns() {
    if (!token || clientOptions.length > 0) return;
    try {
      const [c, u, t] = await Promise.all([
        api.get<{ data: ClientOption[] }>("/clients?limit=200", token ?? undefined),
        api.get<{ data: UserOption[] }>("/users?limit=200", token ?? undefined),
        api.get<TemplateOption[]>("/projects/templates?status=published", token ?? undefined),
      ]);
      setClientOptions(c.data);
      setUserOptions(u.data);
      setTemplateOptions(Array.isArray(t) ? t : []);
    } catch { /* silent */ }
  }

  async function handleQuickAdd(projectName: string) {
    if (!clientOptions.length) await loadDropdowns();
    setAddForm((p) => ({ ...p, projectName }));
    setAddWizardStep(1);
    setShowAddForm(true);
    throw new Error("needs_form"); // prevent inline row from closing
  }

  function openNewProjectModal() {
    loadDropdowns();
    setAddWizardStep(1);
    setCreatedProjectId(null);
    setRoleAssignments({ project_manager: "", project_support: [] });
    setShowAddForm(true);
  }

  async function submitAddForm() {
    if (!token || !addForm.clientId || !addForm.projectName) {
      toast("Client and project name are required", "error");
      return;
    }
    try {
      const created = await api.post<{ id: string }>("/projects", {
        clientId: addForm.clientId,
        projectName: addForm.projectName,
        projectType: addForm.projectType,
        priority: addForm.priority,
        planningStatus: addForm.planningStatus,
      }, token ?? undefined);
      setCreatedProjectId(created.id);
      if (addForm.templateId) {
        // Move to step 2 for role assignment
        setAddWizardStep(2);
      } else {
        toast(`"${addForm.projectName}" created`, "success");
        closeAddModal();
        fetchProjects();
      }
    } catch (err: any) {
      toast(err?.message ?? "Failed to create project", "error");
    }
  }

  async function submitRoleAssignment() {
    if (!token || !createdProjectId || !addForm.templateId) return;
    setApplyingTemplate(true);
    try {
      const result = await api.post<{ milestonesCreated: number; tasksCreated: number; templateName: string }>(
        `/projects/${createdProjectId}/apply-template`,
        {
          templateId: addForm.templateId,
          roleAssignments: {
            project_manager: roleAssignments.project_manager || undefined,
            project_support: roleAssignments.project_support.length > 0 ? roleAssignments.project_support : undefined,
          },
        },
        token ?? undefined,
      );
      toast(`"${addForm.projectName}" created with ${result.tasksCreated} tasks from ${result.templateName}`, "success");
      closeAddModal();
      fetchProjects();
    } catch (err: any) {
      toast(err?.message ?? "Failed to apply template", "error");
    } finally {
      setApplyingTemplate(false);
    }
  }

  function closeAddModal() {
    setShowAddForm(false);
    setAddWizardStep(1);
    setCreatedProjectId(null);
    setApplyingTemplate(false);
    setAddForm({ clientId: "", projectName: "", projectType: "new_implementation", priority: "medium", templateId: "", planningStatus: "official" });
    setRoleAssignments({ project_manager: "", project_support: [] });
  }

  function toggleSupportUser(userId: string) {
    setRoleAssignments((prev) => ({
      ...prev,
      project_support: prev.project_support.includes(userId)
        ? prev.project_support.filter((id) => id !== userId)
        : [...prev.project_support, userId],
    }));
  }

  function openProject(project: Project) {
    setSelected(project);
    setEditValues({
      projectName: project.projectName,
      status: project.status,
      priority: project.priority ?? "",
      phase: project.phase,
      riskLevel: project.riskLevel ?? "",
      scopeDescription: project.scopeDescription ?? "",
      riskNotes: project.riskNotes ?? "",
      targetGoLiveDate: project.targetGoLiveDate?.split("T")[0] ?? "",
      startDate: project.startDate?.split("T")[0] ?? "",
    });
  }

  async function handleSave() {
    if (!token || !selected) return;
    setSaving(true);
    try {
      await api.patch(`/projects/${selected.id}`, {
        projectName: editValues.projectName,
        status: editValues.status || undefined,
        priority: (editValues.priority as string) || undefined,
        phase: editValues.phase || undefined,
        riskLevel: (editValues.riskLevel as string) || undefined,
        scopeDescription: (editValues.scopeDescription as string) || undefined,
        riskNotes: (editValues.riskNotes as string) || undefined,
        targetGoLiveDate: (editValues.targetGoLiveDate as string) || undefined,
        startDate: (editValues.startDate as string) || undefined,
      }, token);
      toast("Project saved", "success");
      setSelected(null);
      fetchProjects();
    } catch (err: any) {
      toast(err?.message ?? "Failed to save", "error");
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
        [selected.id]: [...(prev[selected.id] ?? []).filter((v) => v.fieldId !== fieldId),
          { fieldId, entityId: selected.id, value, field: customFields.find((f) => f.id === fieldId)! }],
      }));
    } catch (err: any) { toast(err?.message ?? "Failed to save field", "error"); }
  }

  async function handleAddCustomField(label: string, fieldType: string, options: any[]) {
    try {
      const field = await api.post<CustomFieldDef>("/custom-fields", { entityType: "project", label, fieldType, options }, token ?? undefined);
      setCustomFields((prev) => [...prev, field]);
      toast(`"${label}" field added`, "success");
    } catch (err: any) { toast(err?.message ?? "Failed to add field", "error"); throw err; }
  }

  const columns = [
    {
      key: "name", header: "Project Name", width: 220,
      render: (p: Project) => (
        <div>
          <div className="flex items-center gap-1.5">
            <Link
              href={`/projects/${p.id}`}
              onClick={(e) => e.stopPropagation()}
              className="font-medium text-blue-600 hover:underline truncate"
            >
              {p.projectName}
            </Link>
            {p.planningStatus === "projected" && (
              <span className="flex-shrink-0 text-[9px] font-semibold px-1 py-0.5 rounded bg-violet-100 text-violet-700 border border-violet-200 uppercase tracking-wide">
                Projected
              </span>
            )}
          </div>
          <div className="text-xs text-muted-foreground">{p.client.companyName}</div>
        </div>
      ),
    },
    {
      key: "type", header: "Type", width: 150,
      render: (p: Project) => <span className="text-sm text-muted-foreground">{TYPE_LABELS[p.projectType] ?? p.projectType}</span>,
    },
    {
      key: "phase", header: "Phase", width: 110,
      render: (p: Project) => <span className="text-sm text-muted-foreground">{PHASE_LABELS[p.phase] ?? p.phase}</span>,
    },
    {
      key: "priority", header: "Priority", width: 90,
      render: (p: Project) => p.priority
        ? <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", PRIORITY_COLORS[p.priority])}>{PRIORITY_LABELS[p.priority]}</span>
        : <span className="text-muted-foreground/40 text-sm">—</span>,
    },
    {
      key: "pm", header: "PM", width: 140,
      render: (p: Project) => p.pm
        ? <div className="flex items-center gap-1.5"><Avatar name={p.pm.fullName} src={p.pm.profilePhotoUrl} size="xs" /><span className="text-sm truncate">{p.pm.fullName}</span></div>
        : <span className="text-muted-foreground/40 text-sm">—</span>,
    },
    {
      key: "status", header: "Status", width: 100,
      render: (p: Project) => (
        <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", STATUS_COLORS[p.status])}>
          {STATUS_LABELS[p.status] ?? p.status}
        </span>
      ),
    },
    {
      key: "target", header: "Target Date", width: 110,
      render: (p: Project) => <span className="text-sm text-muted-foreground">{formatDate(p.targetGoLiveDate)}</span>,
    },
    {
      key: "actions", header: "", width: 40,
      render: (p: Project) => (
        <button
          onClick={(e) => { e.stopPropagation(); openProject(p); }}
          className="h-6 w-6 flex items-center justify-center rounded text-muted-foreground hover:bg-gray-100 hover:text-foreground transition-colors text-base leading-none"
          title="Open details"
        >
          ⋯
        </button>
      ),
    },
  ];

  const selectedVals = selected ? (customValues[selected.id] ?? []) : [];

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-2">
        <span className="text-sm font-semibold text-foreground">Projects</span>
        <span className="text-xs text-muted-foreground">({total})</span>
        <button onClick={() => setPlanningFilter("official")}
          className={cn("h-full px-3 text-xs font-medium border-b-2 transition-colors",
            planningFilter === "official" ? "border-blue-600 text-blue-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
          Official
        </button>
        <button onClick={() => setPlanningFilter("projected")}
          className={cn("h-full px-3 text-xs font-medium border-b-2 transition-colors flex items-center gap-1",
            planningFilter === "projected" ? "border-violet-600 text-violet-600" : "border-transparent text-muted-foreground hover:text-foreground")}>
          <span className="w-1.5 h-1.5 rounded-full bg-violet-400 inline-block" />
          Projected
        </button>
        <div className="relative ml-3">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" strokeWidth={2} />
          <input type="text" placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)}
            className="pl-8 pr-3 h-7 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-48" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          className="h-7 text-sm border border-input rounded bg-white px-2 focus:outline-none focus:ring-1 focus:ring-ring">
          <option value="">All Status</option>
          {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {user && (
          <Button variant="primary" size="sm" className="ml-auto" onClick={openNewProjectModal}>
            + New Project
          </Button>
        )}
      </div>

      {/* New Project wizard modal */}
      {showAddForm && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-modal w-full max-w-lg flex flex-col">
            {/* Wizard header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold">New Project</h2>
                <div className="flex items-center gap-1.5">
                  <span className={cn("flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold",
                    addWizardStep >= 1 ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-400")}>1</span>
                  <ChevronRight className="w-3 h-3 text-muted-foreground" strokeWidth={2} />
                  <span className={cn("flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold",
                    addWizardStep === 2 ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-400")}>2</span>
                  <span className="text-[10px] text-muted-foreground ml-1">
                    {addWizardStep === 1 ? "Basic Info" : "Assign Roles"}
                  </span>
                </div>
              </div>
              <button onClick={closeAddModal} className="text-muted-foreground hover:text-foreground">✕</button>
            </div>

            {/* Step 1: Basic info */}
            {addWizardStep === 1 && (
              <div className="p-5 flex flex-col gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Client *</label>
                  <select value={addForm.clientId} onChange={(e) => setAddForm((p) => ({ ...p, clientId: e.target.value }))}
                    className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
                    <option value="">Select client...</option>
                    {clientOptions.map((c) => <option key={c.id} value={c.id}>{c.companyName}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Project Name *</label>
                  <input autoFocus type="text" value={addForm.projectName} onChange={(e) => setAddForm((p) => ({ ...p, projectName: e.target.value }))}
                    className="w-full h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring" placeholder="e.g. Acme NCI Implementation" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Type *</label>
                    <select value={addForm.projectType} onChange={(e) => setAddForm((p) => ({ ...p, projectType: e.target.value, templateId: "" }))}
                      className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
                      {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Priority</label>
                    <select value={addForm.priority} onChange={(e) => setAddForm((p) => ({ ...p, priority: e.target.value }))}
                      className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
                      {Object.entries(PRIORITY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </div>
                </div>

                {/* Projected toggle */}
                {canManage && (
                  <div className="flex items-start gap-3 p-3 rounded border border-border bg-gray-50">
                    <input type="checkbox" id="projected-toggle"
                      checked={addForm.planningStatus === "projected"}
                      onChange={(e) => setAddForm((p) => ({ ...p, planningStatus: e.target.checked ? "projected" : "official" }))}
                      className="mt-0.5 accent-violet-600" />
                    <div>
                      <label htmlFor="projected-toggle" className="text-xs font-medium cursor-pointer">
                        Mark as Projected
                      </label>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Projected projects are for workforce planning estimates. Visible to Managers and Supervisors only.
                      </p>
                    </div>
                  </div>
                )}

                {/* Template picker */}
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    <LayoutTemplate className="w-3 h-3 inline mr-1" strokeWidth={2} />
                    Apply Template <span className="text-muted-foreground/60 font-normal">(optional)</span>
                  </label>
                  {(() => {
                    const matchingTemplates = templateOptions.filter((t) => t.projectType === addForm.projectType);
                    return matchingTemplates.length === 0 ? (
                      <p className="text-xs text-muted-foreground/60 italic">No published templates for this project type.</p>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        <label className="flex items-center gap-2 p-2 rounded border cursor-pointer hover:bg-gray-50 text-sm"
                          onClick={() => setAddForm((p) => ({ ...p, templateId: "" }))}>
                          <input type="radio" checked={!addForm.templateId} readOnly className="accent-blue-600" />
                          <span className="text-muted-foreground">No template — start blank</span>
                        </label>
                        {matchingTemplates.map((t) => (
                          <label key={t.id} className={cn("flex items-center gap-2 p-2 rounded border cursor-pointer hover:bg-blue-50 text-sm transition-colors",
                            addForm.templateId === t.id ? "border-blue-400 bg-blue-50" : "border-border")}
                            onClick={() => setAddForm((p) => ({ ...p, templateId: t.id }))}>
                            <input type="radio" checked={addForm.templateId === t.id} readOnly className="accent-blue-600" />
                            <LayoutTemplate className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" strokeWidth={2} />
                            <span className="flex-1">{t.name}</span>
                            <span className="text-[10px] text-muted-foreground">v{t.version}</span>
                          </label>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                <div className="flex gap-2 justify-end pt-2 border-t border-border">
                  <Button variant="ghost" size="sm" onClick={closeAddModal}>Cancel</Button>
                  <Button variant="primary" size="sm" onClick={submitAddForm}
                    disabled={!addForm.clientId || !addForm.projectName}>
                    {addForm.templateId ? "Next: Assign Roles →" : "Create Project"}
                  </Button>
                </div>
              </div>
            )}

            {/* Step 2: Role assignment */}
            {addWizardStep === 2 && (
              <div className="p-5 flex flex-col gap-4">
                <div className="flex items-center gap-2 text-xs text-muted-foreground bg-blue-50 border border-blue-100 rounded px-3 py-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-green-600 flex-shrink-0" strokeWidth={2} />
                  Project created. Now assign team roles for task auto-assignment from the template.
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    <Users className="w-3 h-3 inline mr-1" strokeWidth={2} />
                    Project Manager
                  </label>
                  <select value={roleAssignments.project_manager}
                    onChange={(e) => setRoleAssignments((p) => ({ ...p, project_manager: e.target.value }))}
                    className="w-full h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
                    <option value="">None (leave unassigned)</option>
                    {userOptions.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-2">
                    Project Support Members
                    <span className="text-muted-foreground/60 font-normal ml-1">(tasks distribute round-robin)</span>
                  </label>
                  <div className="flex flex-col gap-1 max-h-48 overflow-y-auto border border-border rounded p-2">
                    {userOptions.map((u) => (
                      <label key={u.id} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-gray-50 cursor-pointer text-sm">
                        <input type="checkbox"
                          checked={roleAssignments.project_support.includes(u.id)}
                          onChange={() => toggleSupportUser(u.id)}
                          className="accent-blue-600" />
                        {u.fullName}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2 justify-end pt-2 border-t border-border">
                  <Button variant="ghost" size="sm" onClick={() => { closeAddModal(); fetchProjects(); }}>Skip & Open Project</Button>
                  <Button variant="primary" size="sm" loading={applyingTemplate} onClick={submitRoleAssignment}>
                    Apply Template
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-hidden bg-white flex flex-col">
        <NotionTable
          columns={columns}
          data={projects}
          loading={loading}
          getKey={(p) => p.id}
          onRowClick={openProject}
          customFields={customFields}
          getCustomValues={(p) => customValues[p.id] ?? []}
          onAddField={isAdmin ? handleAddCustomField : undefined}
          canManageFields={isAdmin}
          emptyMessage="No projects yet. Click '+ New Project' to create one."
        />
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      </div>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={editValues.projectName as string || selected?.projectName || ""}
        subtitle={selected ? `${selected.client.companyName} · ${PHASE_LABELS[selected.phase] ?? selected.phase}` : ""}
        footer={
          <>
            <button
              onClick={() => { setSelected(null); router.push(`/projects/${selected?.id}`); }}
              className="flex items-center gap-1 h-8 px-3 text-sm rounded border border-input hover:bg-gray-50 transition-colors text-blue-600"
            >
              <ExternalLink className="w-3.5 h-3.5" strokeWidth={2} />
              Full profile
            </button>
            <button onClick={() => setSelected(null)} className="h-8 px-3 text-sm rounded border border-input hover:bg-gray-50 transition-colors ml-auto">Discard</button>
            <Button variant="primary" size="sm" loading={saving} onClick={handleSave}>Save changes</Button>
          </>
        }
      >
        {selected && (
          <>
            <DrawerSection title="Project Info" />
            <DrawerField label="Project Name">
              <input type="text" value={editValues.projectName as string} onChange={(e) => setEditValues((p) => ({ ...p, projectName: e.target.value }))}
                className="w-full text-sm bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-500 transition-colors py-0.5" />
            </DrawerField>
            <DrawerField label="Client"><span className="text-sm text-muted-foreground">{selected.client.companyName}</span></DrawerField>
            <DrawerField label="Type"><span className="text-sm">{TYPE_LABELS[selected.projectType] ?? selected.projectType}</span></DrawerField>
            <DrawerField label="Status">
              <select value={editValues.status as string} onChange={(e) => setEditValues((p) => ({ ...p, status: e.target.value }))}
                className="text-sm bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-500 transition-colors py-0.5 cursor-pointer">
                {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </DrawerField>
            <DrawerField label="Phase">
              <select value={editValues.phase as string} onChange={(e) => setEditValues((p) => ({ ...p, phase: e.target.value }))}
                className="text-sm bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-500 transition-colors py-0.5 cursor-pointer">
                {Object.entries(PHASE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </DrawerField>
            <DrawerField label="Priority">
              <select value={editValues.priority as string} onChange={(e) => setEditValues((p) => ({ ...p, priority: e.target.value }))}
                className="text-sm bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-500 transition-colors py-0.5 cursor-pointer">
                <option value="">—</option>
                {Object.entries(PRIORITY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </DrawerField>
            <DrawerField label="Project Manager">
              {selected.pm ? (
                <div className="flex items-center gap-2"><Avatar name={selected.pm.fullName} src={selected.pm.profilePhotoUrl} size="xs" /><span className="text-sm">{selected.pm.fullName}</span></div>
              ) : <span className="text-muted-foreground/40 text-sm">—</span>}
            </DrawerField>
            <DrawerField label="Team">{selected._count.teamMembers} members · {selected._count.tasks} tasks</DrawerField>

            <DrawerSection title="Timeline" />
            <DrawerField label="Start Date">
              <DateInput value={editValues.startDate as string} onChange={v => setEditValues(p => ({ ...p, startDate: v }))} placeholder="Set start date" />
            </DrawerField>
            <DrawerField label="Target Go-Live">
              <DateInput value={editValues.targetGoLiveDate as string} onChange={v => setEditValues(p => ({ ...p, targetGoLiveDate: v }))} placeholder="Set go-live date" />
            </DrawerField>

            <DrawerSection title="Risk & Scope" />
            <DrawerField label="Risk Level">
              <select value={editValues.riskLevel as string} onChange={(e) => setEditValues((p) => ({ ...p, riskLevel: e.target.value }))}
                className="text-sm bg-transparent focus:outline-none border-b border-transparent hover:border-border focus:border-blue-500 transition-colors py-0.5 cursor-pointer">
                <option value="">—</option>
                {["low","medium","high","critical"].map((v) => <option key={v} value={v}>{v.charAt(0).toUpperCase()+v.slice(1)}</option>)}
              </select>
            </DrawerField>
            <DrawerField label="Scope">
              <textarea value={editValues.scopeDescription as string} onChange={(e) => setEditValues((p) => ({ ...p, scopeDescription: e.target.value }))}
                rows={3} placeholder="Scope description..." className="w-full text-sm bg-transparent focus:outline-none border border-transparent hover:border-border focus:border-blue-500 rounded transition-colors resize-none" />
            </DrawerField>

            {(customFields.length > 0 || canManage) && (
              <>
                <DrawerSection title="Custom Properties" />
                {customFields.map((cf) => {
                  const existing = selectedVals.find((v) => v.fieldId === cf.id);
                  return (
                    <DrawerField key={cf.id} label={cf.label}>
                      <FieldValueEditor field={cf} value={existing?.value} onChange={(val) => handleCustomFieldSave(cf.id, val)} />
                    </DrawerField>
                  );
                })}
                {customFields.length === 0 && (
                  <div className="px-6 py-3 text-xs text-muted-foreground">No custom properties yet. Use "+ Add field" in the table header.</div>
                )}
              </>
            )}
          </>
        )}
      </Drawer>
    </div>
  );
}
