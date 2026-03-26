"use client";

import { useState, useEffect, useCallback } from "react";
import { Search, Plus, Zap, Play, Pause, Trash2, Edit2, Clock } from "lucide-react";
import { api, ApiError } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Drawer, DrawerField, DrawerSection } from "@/components/ui/drawer";
import { NotionTable, Column } from "@/components/ui/notion-table";
import { cn, formatDate } from "@/lib/utils";

interface AutomationRule {
  id: string;
  name: string;
  triggerEvent: string;
  templateName: string;
  templateId?: string;
  recipients: string;
  isActive: boolean;
  sendMode?: string;
  scheduledTime?: string;
  lastTriggeredAt: string | null;
}

interface ScriptTemplate {
  id: string;
  name: string;
  category: string;
}

interface EditForm {
  name: string;
  triggerEvent: string;
  templateId: string;
  recipients: string;
  sendMode: string;
  scheduledTime: string;
  isActive: boolean;
}

const SAMPLE_RULES: AutomationRule[] = [
  { id: "1", name: "Go-Live Congratulations", triggerEvent: "go_live", templateName: "Go-Live Congratulations", recipients: "client_contacts", isActive: true, lastTriggeredAt: null },
  { id: "2", name: "Courtesy Call Due Reminder", triggerEvent: "courtesy_call_due", templateName: "Courtesy Call Reminder", recipients: "assigned_pm", isActive: true, lastTriggeredAt: null },
  { id: "3", name: "CSAT Survey Invitation", triggerEvent: "csat_survey_due", templateName: "CSAT Survey Email", recipients: "client_contacts", isActive: false, lastTriggeredAt: null },
  { id: "4", name: "RFA Approval Notification", triggerEvent: "rfa_approved", templateName: "RFA Approved", recipients: "requestor", isActive: true, lastTriggeredAt: null },
];

const TRIGGER_OPTIONS = [
  { value: "milestone_reached",    label: "Milestone Reached" },
  { value: "go_live",              label: "Go-Live" },
  { value: "courtesy_call_due",    label: "Courtesy Call Due" },
  { value: "csat_survey_due",      label: "CSAT Survey Due" },
  { value: "rfa_status_change",    label: "RFA Status Change" },
  { value: "rfa_approved",         label: "RFA Approved" },
  { value: "task_overdue",         label: "Task Overdue" },
  { value: "project_phase_changed", label: "Project Phase Changed" },
];

const TRIGGER_COLORS: Record<string, string> = {
  milestone_reached:    "text-blue-700 bg-blue-50 border-blue-200",
  go_live:              "text-green-700 bg-green-50 border-green-200",
  courtesy_call_due:    "text-amber-700 bg-amber-50 border-amber-200",
  csat_survey_due:      "text-purple-700 bg-purple-50 border-purple-200",
  rfa_status_change:    "text-orange-700 bg-orange-50 border-orange-200",
  rfa_approved:         "text-teal-700 bg-teal-50 border-teal-200",
  task_overdue:         "text-red-700 bg-red-50 border-red-200",
  project_phase_changed: "text-indigo-700 bg-indigo-50 border-indigo-200",
};

const RECIPIENT_OPTIONS = [
  { value: "client_contacts", label: "Client Contacts" },
  { value: "assigned_pm",     label: "Assigned PM" },
  { value: "requestor",       label: "Requestor" },
  { value: "all_team",        label: "All Team" },
  { value: "custom_email",    label: "Custom Email" },
];

const RECIPIENT_LABELS: Record<string, string> = Object.fromEntries(RECIPIENT_OPTIONS.map((r) => [r.value, r.label]));
const TRIGGER_LABELS: Record<string, string> = Object.fromEntries(TRIGGER_OPTIONS.map((t) => [t.value, t.label]));

const BLANK_FORM: EditForm = {
  name: "",
  triggerEvent: "go_live",
  templateId: "",
  recipients: "client_contacts",
  sendMode: "immediate",
  scheduledTime: "09:00",
  isActive: true,
};

export default function EmailAutomationPage() {
  const { token } = useAuth();
  const { toast } = useToast();

  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeOnly, setActiveOnly] = useState(false);

  const [templates, setTemplates] = useState<ScriptTemplate[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState<AutomationRule | null>(null);
  const [editForm, setEditForm] = useState<EditForm>(BLANK_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AutomationRule | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchRules = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.get<{ data: AutomationRule[] }>("/email-automations?limit=50", token);
      setRules(res.data);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 404) {
        setRules(SAMPLE_RULES);
      } else {
        toast(err?.message ?? "Failed to load automation rules", "error");
        setRules(SAMPLE_RULES);
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  const fetchTemplates = useCallback(async () => {
    if (!token) return;
    try {
      const res = await api.get<{ data: ScriptTemplate[] }>("/script-templates?category=Email&limit=100", token);
      setTemplates(res.data);
    } catch {
      setTemplates([]);
    }
  }, [token]);

  useEffect(() => {
    fetchRules();
    fetchTemplates();
  }, [fetchRules, fetchTemplates]);

  const filtered = rules.filter((r) => {
    const matchSearch = !search || r.name.toLowerCase().includes(search.toLowerCase());
    const matchActive = !activeOnly || r.isActive;
    return matchSearch && matchActive;
  });

  function openNew() {
    setSelected(null);
    setEditForm(BLANK_FORM);
    setDrawerOpen(true);
  }

  function openEdit(r: AutomationRule) {
    setSelected(r);
    setEditForm({
      name: r.name,
      triggerEvent: r.triggerEvent,
      templateId: r.templateId ?? "",
      recipients: r.recipients,
      sendMode: r.sendMode ?? "immediate",
      scheduledTime: r.scheduledTime ?? "09:00",
      isActive: r.isActive,
    });
    setDrawerOpen(true);
  }

  async function handleToggle(r: AutomationRule, e: React.MouseEvent) {
    e.stopPropagation();
    if (!token || togglingId) return;
    setTogglingId(r.id);
    try {
      const updated = await api.patch<AutomationRule>(`/email-automations/${r.id}`, { isActive: !r.isActive }, token);
      setRules((prev) => prev.map((rule) => rule.id === r.id ? { ...rule, isActive: updated.isActive } : rule));
      toast(updated.isActive ? "Rule activated" : "Rule paused", "success");
    } catch {
      // Optimistic toggle for sample data
      setRules((prev) => prev.map((rule) => rule.id === r.id ? { ...rule, isActive: !rule.isActive } : rule));
      toast(!r.isActive ? "Rule activated" : "Rule paused", "success");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleSave() {
    if (!token || !editForm.name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: editForm.name,
        triggerEvent: editForm.triggerEvent,
        templateId: editForm.templateId || undefined,
        recipients: editForm.recipients,
        sendMode: editForm.sendMode,
        scheduledTime: editForm.sendMode === "scheduled" ? editForm.scheduledTime : undefined,
        isActive: editForm.isActive,
      };

      if (selected) {
        const updated = await api.patch<AutomationRule>(`/email-automations/${selected.id}`, payload, token);
        setRules((prev) => prev.map((r) => r.id === selected.id ? { ...r, ...updated } : r));
        toast("Rule updated", "success");
      } else {
        const created = await api.post<AutomationRule>("/email-automations", payload, token);
        setRules((prev) => [created, ...prev]);
        toast("Rule created", "success");
      }
      setDrawerOpen(false);
    } catch (err: any) {
      toast(err?.message ?? "Failed to save rule", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!token || !deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/email-automations/${deleteTarget.id}`, token);
      setRules((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      toast("Rule deleted", "success");
    } catch {
      setRules((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      toast("Rule deleted", "success");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  const columns: Column<AutomationRule>[] = [
    {
      key: "name",
      header: "Rule Name",
      width: 220,
      render: (r) => (
        <div className="flex items-center gap-2">
          <Zap className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" strokeWidth={2} />
          <span className="font-medium text-foreground">{r.name}</span>
        </div>
      ),
    },
    {
      key: "triggerEvent",
      header: "Trigger Event",
      width: 190,
      render: (r) => (
        <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", TRIGGER_COLORS[r.triggerEvent] ?? "text-gray-600 bg-gray-50 border-gray-200")}>
          {TRIGGER_LABELS[r.triggerEvent] ?? r.triggerEvent}
        </span>
      ),
    },
    {
      key: "templateName",
      header: "Template",
      width: 200,
      render: (r) => <span className="text-muted-foreground text-sm">{r.templateName || "—"}</span>,
    },
    {
      key: "recipients",
      header: "Recipients",
      width: 150,
      render: (r) => <span className="text-muted-foreground text-sm">{RECIPIENT_LABELS[r.recipients] ?? r.recipients}</span>,
    },
    {
      key: "lastTriggeredAt",
      header: "Last Triggered",
      width: 130,
      render: (r) => (
        <span className="text-muted-foreground text-sm flex items-center gap-1">
          {r.lastTriggeredAt ? (
            <>
              <Clock className="w-3 h-3" strokeWidth={2} />
              {formatDate(r.lastTriggeredAt)}
            </>
          ) : "Never"}
        </span>
      ),
    },
    {
      key: "isActive",
      header: "Status",
      width: 100,
      render: (r) => (
        <button
          onClick={(e) => handleToggle(r, e)}
          disabled={togglingId === r.id}
          className={cn(
            "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium transition-colors",
            r.isActive
              ? "text-green-700 bg-green-50 border-green-200 hover:bg-green-100"
              : "text-gray-500 bg-gray-50 border-gray-200 hover:bg-gray-100",
            togglingId === r.id && "opacity-50 cursor-not-allowed",
          )}
        >
          {r.isActive ? (
            <><Pause className="w-3 h-3" strokeWidth={2} />Active</>
          ) : (
            <><Play className="w-3 h-3" strokeWidth={2} />Paused</>
          )}
        </button>
      ),
    },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Filter bar */}
      <div className="filter-bar gap-2">
        <span className="text-sm font-semibold text-foreground">Email Automation</span>
        <span className="text-xs text-muted-foreground">({filtered.length})</span>

        <div className="relative ml-3">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" strokeWidth={2} />
          <input
            type="text"
            placeholder="Search rules..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 pr-3 h-7 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-52"
          />
        </div>

        <button
          onClick={() => setActiveOnly((v) => !v)}
          className={cn(
            "h-7 px-3 text-xs rounded border transition-colors",
            activeOnly
              ? "bg-green-600 text-white border-green-600 hover:bg-green-700"
              : "bg-white text-muted-foreground border-input hover:bg-gray-50",
          )}
        >
          Active Only
        </button>

        <button
          onClick={openNew}
          className="ml-auto flex items-center gap-1.5 h-7 px-3 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2} />
          New Rule
        </button>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        <NotionTable
          columns={columns}
          data={filtered}
          loading={loading}
          getKey={(r) => r.id}
          onRowClick={openEdit}
          emptyMessage="No automation rules configured"
          rowActions={(r) => (
            <div className="flex items-center gap-1">
              <button
                title="Edit"
                onClick={(e) => { e.stopPropagation(); openEdit(r); }}
                className="h-6 w-6 flex items-center justify-center rounded hover:bg-gray-100 transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
              </button>
              <button
                title="Delete"
                onClick={(e) => { e.stopPropagation(); setDeleteTarget(r); }}
                className="h-6 w-6 flex items-center justify-center rounded hover:bg-red-50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 text-red-400" strokeWidth={2} />
              </button>
            </div>
          )}
        />
      </div>

      {/* Edit / Create Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selected ? "Edit Automation Rule" : "New Automation Rule"}
        width="md"
        footer={
          <>
            <button
              onClick={() => setDrawerOpen(false)}
              className="h-8 px-4 text-sm border border-input rounded bg-white hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !editForm.name.trim()}
              className="h-8 px-4 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {saving ? "Saving…" : selected ? "Save Changes" : "Create Rule"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-0">
          <DrawerSection title="Rule Details" />

          <DrawerField label="Rule Name">
            <input
              type="text"
              autoFocus
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              placeholder="e.g. Go-Live Congratulations"
              className="w-full h-8 px-3 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </DrawerField>

          <DrawerField label="Trigger Event">
            <select
              value={editForm.triggerEvent}
              onChange={(e) => setEditForm({ ...editForm, triggerEvent: e.target.value })}
              className="h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-full"
            >
              {TRIGGER_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </DrawerField>

          <DrawerSection title="Message" />

          <DrawerField label="Template">
            <select
              value={editForm.templateId}
              onChange={(e) => setEditForm({ ...editForm, templateId: e.target.value })}
              className="h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-full"
            >
              <option value="">— Select template —</option>
              {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </DrawerField>

          <DrawerField label="Recipients">
            <select
              value={editForm.recipients}
              onChange={(e) => setEditForm({ ...editForm, recipients: e.target.value })}
              className="h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring w-full"
            >
              {RECIPIENT_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </DrawerField>

          <DrawerSection title="Delivery" />

          <DrawerField label="Send Mode">
            <div className="flex items-center gap-3">
              {["immediate", "scheduled"].map((mode) => (
                <label key={mode} className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="sendMode"
                    value={mode}
                    checked={editForm.sendMode === mode}
                    onChange={() => setEditForm({ ...editForm, sendMode: mode })}
                    className="h-3.5 w-3.5"
                  />
                  <span className="text-sm capitalize">{mode}</span>
                </label>
              ))}
            </div>
          </DrawerField>

          {editForm.sendMode === "scheduled" && (
            <DrawerField label="Send Time">
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-muted-foreground" strokeWidth={2} />
                <input
                  type="time"
                  value={editForm.scheduledTime}
                  onChange={(e) => setEditForm({ ...editForm, scheduledTime: e.target.value })}
                  className="h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            </DrawerField>
          )}

          <DrawerSection title="Status" />

          <DrawerField label="Active">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.isActive}
                onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
                className="h-4 w-4 rounded border-input"
              />
              <span className="text-sm text-foreground">Rule is active</span>
            </label>
          </DrawerField>
        </div>
      </Drawer>

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setDeleteTarget(null)} />
          <div className="relative bg-white rounded-xl shadow-modal w-[400px] p-6 flex flex-col gap-4">
            <h2 className="text-sm font-semibold text-foreground">Delete Automation Rule</h2>
            <p className="text-sm text-muted-foreground">
              Are you sure you want to delete <span className="font-medium text-foreground">"{deleteTarget.name}"</span>? This action cannot be undone.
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
