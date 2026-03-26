"use client";

import { useState, useEffect, useCallback } from "react";
import { Plus, GripVertical, Trash2, Edit2, Tag } from "lucide-react";
import { api, ApiError } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Drawer, DrawerField, DrawerSection } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

interface CustomField {
  id: string;
  label: string;
  module: string;
  fieldType: string;
  required: boolean;
  sortOrder: number;
  isActive: boolean;
  options?: string;
}

interface EditForm {
  label: string;
  module: string;
  fieldType: string;
  required: boolean;
  options: string;
  isActive: boolean;
}

const MODULE_OPTIONS = [
  { value: "clients",  label: "Clients" },
  { value: "projects", label: "Projects" },
  { value: "tasks",    label: "Tasks" },
  { value: "meetings", label: "Meetings" },
  { value: "rfas",     label: "RFAs" },
];

const FIELD_TYPE_OPTIONS = [
  { value: "text",     label: "Text" },
  { value: "number",   label: "Number" },
  { value: "date",     label: "Date" },
  { value: "select",   label: "Select" },
  { value: "checkbox", label: "Checkbox" },
  { value: "url",      label: "URL" },
  { value: "file",     label: "File" },
];

const FIELD_TYPE_COLORS: Record<string, string> = {
  text:     "text-blue-700 bg-blue-50 border-blue-200",
  number:   "text-purple-700 bg-purple-50 border-purple-200",
  date:     "text-amber-700 bg-amber-50 border-amber-200",
  select:   "text-green-700 bg-green-50 border-green-200",
  checkbox: "text-teal-700 bg-teal-50 border-teal-200",
  url:      "text-orange-700 bg-orange-50 border-orange-200",
  file:     "text-red-700 bg-red-50 border-red-200",
};

const MODULE_LABELS: Record<string, string> = Object.fromEntries(MODULE_OPTIONS.map((m) => [m.value, m.label]));
const FIELD_TYPE_LABELS: Record<string, string> = Object.fromEntries(FIELD_TYPE_OPTIONS.map((f) => [f.value, f.label]));

const BLANK_FORM: EditForm = {
  label: "",
  module: "clients",
  fieldType: "text",
  required: false,
  options: "",
  isActive: true,
};

export default function CustomFieldsPage() {
  const { token } = useAuth();
  const { toast } = useToast();

  const [fields, setFields] = useState<CustomField[]>([]);
  const [loading, setLoading] = useState(true);
  const [moduleFilter, setModuleFilter] = useState("");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState<CustomField | null>(null);
  const [editForm, setEditForm] = useState<EditForm>(BLANK_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CustomField | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchFields = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.get<{ data: CustomField[] }>("/custom-fields?limit=200", token);
      setFields(res.data);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 404) {
        setFields([]);
      } else {
        toast(err?.message ?? "Failed to load custom fields", "error");
        setFields([]);
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchFields(); }, [fetchFields]);

  const filteredFields = moduleFilter
    ? fields.filter((f) => f.module === moduleFilter)
    : fields;

  // Group by module
  const grouped = MODULE_OPTIONS.reduce<Record<string, CustomField[]>>((acc, m) => {
    const group = filteredFields.filter((f) => f.module === m.value);
    if (group.length > 0 || !moduleFilter) acc[m.value] = group;
    return acc;
  }, {});

  function openNew() {
    setSelected(null);
    setEditForm({ ...BLANK_FORM, module: moduleFilter || "clients" });
    setDrawerOpen(true);
  }

  function openEdit(f: CustomField) {
    setSelected(f);
    setEditForm({
      label: f.label,
      module: f.module,
      fieldType: f.fieldType,
      required: f.required,
      options: f.options ?? "",
      isActive: f.isActive,
    });
    setDrawerOpen(true);
  }

  async function handleSave() {
    if (!token || !editForm.label.trim()) return;
    setSaving(true);
    try {
      const payload = {
        label: editForm.label,
        module: editForm.module,
        fieldType: editForm.fieldType,
        required: editForm.required,
        options: editForm.options || undefined,
        isActive: editForm.isActive,
      };

      if (selected) {
        const updated = await api.patch<CustomField>(`/custom-fields/${selected.id}`, payload, token);
        setFields((prev) => prev.map((f) => f.id === selected.id ? { ...f, ...updated } : f));
        toast("Field updated", "success");
      } else {
        const created = await api.post<CustomField>("/custom-fields", payload, token);
        setFields((prev) => [...prev, created]);
        toast("Field created", "success");
      }
      setDrawerOpen(false);
    } catch (err: any) {
      toast(err?.message ?? "Failed to save field", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    if (!token || !selected) return;
    setSaving(true);
    try {
      const updated = await api.patch<CustomField>(`/custom-fields/${selected.id}`, { isActive: !selected.isActive }, token);
      setFields((prev) => prev.map((f) => f.id === selected.id ? { ...f, ...updated } : f));
      toast(selected.isActive ? "Field archived" : "Field restored", "success");
      setDrawerOpen(false);
    } catch (err: any) {
      toast(err?.message ?? "Failed to update field", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!token || !deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/custom-fields/${deleteTarget.id}`, token);
      setFields((prev) => prev.filter((f) => f.id !== deleteTarget.id));
      toast("Field deleted", "success");
    } catch (err: any) {
      setFields((prev) => prev.filter((f) => f.id !== deleteTarget.id));
      toast("Field deleted", "success");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  const hasAnyFields = filteredFields.length > 0;

  return (
    <div className="flex flex-col h-full">
      {/* Filter bar */}
      <div className="filter-bar gap-2">
        <span className="text-sm font-semibold text-foreground">Custom Fields</span>
        <span className="text-xs text-muted-foreground">({filteredFields.length})</span>

        <select
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className="ml-3 h-7 text-sm border border-input rounded bg-white px-2 focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <option value="">All Modules</option>
          {MODULE_OPTIONS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>

        <button
          onClick={openNew}
          className="ml-auto flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2} />
          Add Field
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="p-6 flex flex-col gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex flex-col gap-2">
                <div className="h-4 w-24 bg-gray-100 rounded animate-pulse" />
                {[1, 2].map((j) => (
                  <div key={j} className="h-10 bg-gray-50 rounded animate-pulse" />
                ))}
              </div>
            ))}
          </div>
        ) : !hasAnyFields ? (
          <div className="p-8 flex flex-col items-center gap-3 text-center">
            <Tag className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
            <p className="text-sm text-muted-foreground">No custom fields defined</p>
            <button
              onClick={openNew}
              className="flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              Add Field
            </button>
          </div>
        ) : (
          <div className="p-6 flex flex-col gap-6">
            {MODULE_OPTIONS.filter((m) => grouped[m.value] !== undefined).map((mod) => {
              const group = grouped[mod.value] ?? [];
              if (group.length === 0 && moduleFilter) return null;
              return (
                <div key={mod.value}>
                  {/* Module header */}
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{mod.label}</span>
                    <span className="text-xs text-muted-foreground">({group.length})</span>
                  </div>

                  {group.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic pl-1">No fields for this module yet.</p>
                  ) : (
                    <div className="bg-white rounded-lg border border-border overflow-hidden">
                      <table className="w-full border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-border bg-gray-50">
                            <th className="w-6 px-3 py-2" />
                            <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">Field Name</th>
                            <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wide w-28">Type</th>
                            <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wide w-24">Required</th>
                            <th className="text-left px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wide w-28">Status</th>
                            <th className="w-16 px-3 py-2" />
                          </tr>
                        </thead>
                        <tbody>
                          {group.sort((a, b) => a.sortOrder - b.sortOrder).map((f) => (
                            <tr
                              key={f.id}
                              className="border-b border-border/60 last:border-0 hover:bg-blue-50/20 cursor-pointer transition-colors group"
                              onClick={() => openEdit(f)}
                            >
                              <td className="px-3 py-2.5 w-6">
                                <GripVertical className="w-3.5 h-3.5 text-muted-foreground/40 group-hover:text-muted-foreground transition-colors" strokeWidth={2} />
                              </td>
                              <td className="px-3 py-2.5 font-medium text-foreground">{f.label}</td>
                              <td className="px-3 py-2.5">
                                <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", FIELD_TYPE_COLORS[f.fieldType] ?? "text-gray-600 bg-gray-50 border-gray-200")}>
                                  {FIELD_TYPE_LABELS[f.fieldType] ?? f.fieldType}
                                </span>
                              </td>
                              <td className="px-3 py-2.5">
                                <span className={cn("text-xs font-medium", f.required ? "text-red-600" : "text-muted-foreground")}>
                                  {f.required ? "Required" : "Optional"}
                                </span>
                              </td>
                              <td className="px-3 py-2.5">
                                <span className={cn(
                                  "inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium",
                                  f.isActive
                                    ? "text-green-700 bg-green-50 border-green-200"
                                    : "text-gray-500 bg-gray-50 border-gray-200",
                                )}>
                                  {f.isActive ? "Active" : "Archived"}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 w-16" onClick={(e) => e.stopPropagation()}>
                                <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                                  <button
                                    title="Edit"
                                    onClick={() => openEdit(f)}
                                    className="h-6 w-6 flex items-center justify-center rounded hover:bg-gray-100 transition-colors"
                                  >
                                    <Edit2 className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
                                  </button>
                                  <button
                                    title="Delete"
                                    onClick={() => setDeleteTarget(f)}
                                    className="h-6 w-6 flex items-center justify-center rounded hover:bg-red-50 transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-red-400" strokeWidth={2} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selected ? "Edit Field" : "Add Field"}
        width="md"
        footer={
          <>
            {selected && (
              <button
                onClick={handleArchive}
                disabled={saving}
                className="h-8 px-4 text-sm border border-input rounded bg-white hover:bg-gray-50 transition-colors disabled:opacity-50 mr-auto"
              >
                {selected.isActive ? "Archive" : "Restore"}
              </button>
            )}
            <button
              onClick={() => setDrawerOpen(false)}
              className="h-8 px-4 text-sm border border-input rounded bg-white hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !editForm.label.trim()}
              className="h-8 px-4 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {saving ? "Saving…" : selected ? "Save Changes" : "Create Field"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-0">
          <DrawerSection title="Field Definition" />

          <DrawerField label="Label">
            <input
              type="text"
              autoFocus
              value={editForm.label}
              onChange={(e) => setEditForm({ ...editForm, label: e.target.value })}
              placeholder="e.g. Contract Value"
              className="w-full h-8 px-3 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </DrawerField>

          <DrawerField label="Module">
            <select
              value={editForm.module}
              onChange={(e) => setEditForm({ ...editForm, module: e.target.value })}
              className="h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {MODULE_OPTIONS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </DrawerField>

          <DrawerField label="Field Type">
            <select
              value={editForm.fieldType}
              onChange={(e) => setEditForm({ ...editForm, fieldType: e.target.value })}
              className="h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {FIELD_TYPE_OPTIONS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
          </DrawerField>

          {editForm.fieldType === "select" && (
            <DrawerField label="Options">
              <div className="flex flex-col gap-1 w-full">
                <input
                  type="text"
                  value={editForm.options}
                  onChange={(e) => setEditForm({ ...editForm, options: e.target.value })}
                  placeholder="Option A, Option B, Option C"
                  className="w-full h-8 px-3 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
                />
                <p className="text-xs text-muted-foreground">Comma-separated values</p>
              </div>
            </DrawerField>
          )}

          <DrawerSection title="Settings" />

          <DrawerField label="Required">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.required}
                onChange={(e) => setEditForm({ ...editForm, required: e.target.checked })}
                className="h-4 w-4 rounded border-input"
              />
              <span className="text-sm text-foreground">Mark as required</span>
            </label>
          </DrawerField>

          <DrawerField label="Active">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.isActive}
                onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
                className="h-4 w-4 rounded border-input"
              />
              <span className="text-sm text-foreground">Field is active</span>
            </label>
          </DrawerField>
        </div>
      </Drawer>

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setDeleteTarget(null)} />
          <div className="relative bg-white rounded-xl shadow-modal w-[400px] p-6 flex flex-col gap-4">
            <h2 className="text-sm font-semibold text-foreground">Delete Field</h2>
            <p className="text-sm text-muted-foreground">
              Are you sure you want to delete <span className="font-medium text-foreground">"{deleteTarget.label}"</span>? This will remove the field and all its values.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setDeleteTarget(null)}
                className="h-8 px-4 text-sm border border-input rounded bg-white hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="h-8 px-4 text-sm bg-red-600 text-white rounded hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
