"use client";

import { useState, useEffect, useRef } from "react";
import { Search, Plus, GitBranch, ExternalLink, RefreshCw } from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerField, DrawerSection } from "@/components/ui/drawer";
import { cn, formatDate, STATUS_COLORS } from "@/lib/utils";

// ── Types ──────────────────────────────────────────────────────────────────────

interface ProcessFlow {
  id: string;
  title: string;
  flowType: string;
  description: string | null;
  diagramDefinition: string | null;
  sourceText: string | null;
  generatedBy: string;
  status: string;
  createdAt: string;
  project: { id: string; projectName: string } | null;
  client: { id: string; companyName: string } | null;
  brd: { id: string; title: string } | null;
}

interface ClientOption { id: string; companyName: string }
interface ProjectOption { id: string; projectName: string }

// ── Constants ──────────────────────────────────────────────────────────────────

const FLOW_TYPE_LABELS: Record<string, string> = {
  current_state: "Current State",
  future_state: "Future State",
  system_flow: "System Flow",
  data_flow: "Data Flow",
};

const FLOW_STATUS_COLORS: Record<string, string> = {
  draft: "text-gray-600 bg-gray-50 border-gray-200",
  approved: "text-green-600 bg-green-50 border-green-200",
  archived: "text-gray-400 bg-gray-50 border-gray-100",
};

const DEFAULT_DIAGRAM = `flowchart TD
    A[Start] --> B{Decision}
    B -->|Yes| C[Process A]
    B -->|No| D[Process B]
    C --> E[End]
    D --> E`;

// ── Mermaid renderer ──────────────────────────────────────────────────────────

function MermaidDiagram({ definition }: { definition: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ref.current || !definition?.trim()) return;
    setError(null);

    import("mermaid").then(({ default: mermaid }) => {
      mermaid.initialize({ startOnLoad: false, theme: "neutral", securityLevel: "loose" });
      const id = `mermaid-${Math.random().toString(36).slice(2)}`;
      mermaid.render(id, definition).then(({ svg }) => {
        if (ref.current) ref.current.innerHTML = svg;
      }).catch((err: any) => {
        setError(err?.message ?? "Invalid diagram syntax");
      });
    }).catch(() => setError("Mermaid failed to load"));
  }, [definition]);

  if (error) {
    return (
      <div className="p-4 rounded bg-red-50 border border-red-200 text-xs text-red-600">
        <p className="font-medium mb-1">Diagram error</p>
        <p>{error}</p>
      </div>
    );
  }

  return <div ref={ref} className="w-full overflow-auto" />;
}

// ── Page ───────────────────────────────────────────────────────────────────────

export default function ProcessFlowsPage() {
  const { token } = useAuth();
  const { toast } = useToast();

  const [flows, setFlows] = useState<ProcessFlow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [selected, setSelected] = useState<ProcessFlow | null>(null);

  // Editor state
  const [diagramDef, setDiagramDef] = useState("");
  const [previewDef, setPreviewDef] = useState("");
  const [editingDiagram, setEditingDiagram] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: "", clientId: "", projectId: "",
    flowType: "current_state", description: "", diagramDefinition: DEFAULT_DIAGRAM,
  });
  const [creating, setCreating] = useState(false);

  // ── Data loading ─────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    Promise.all([
      api.get<any>("/process-flows", token),
      api.get<any>("/clients", token),
    ]).then(([pf, cl]) => {
      setFlows(pf.data ?? []);
      setClients(cl.data ?? []);
    }).catch(() => toast("Failed to load data", "error"))
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    if (!token || !createForm.clientId) { setProjects([]); return; }
    api.get<any>(`/projects?clientId=${createForm.clientId}`, token)
      .then(r => setProjects(r.data ?? []))
      .catch(() => {});
  }, [token, createForm.clientId]);

  // ── Filtered list ─────────────────────────────────────────────────────────────

  const filtered = flows.filter(f => {
    if (typeFilter && f.flowType !== typeFilter) return false;
    const q = search.toLowerCase();
    return !q || f.title.toLowerCase().includes(q) || f.project?.projectName.toLowerCase().includes(q) || f.client?.companyName.toLowerCase().includes(q);
  });

  // ── Select ────────────────────────────────────────────────────────────────────

  function selectFlow(flow: ProcessFlow) {
    setSelected(flow);
    const def = flow.diagramDefinition ?? DEFAULT_DIAGRAM;
    setDiagramDef(def);
    setPreviewDef(def);
    setEditingDiagram(false);
  }

  // ── Save diagram ──────────────────────────────────────────────────────────────

  async function saveDiagram() {
    if (!selected || !token) return;
    setSaving(true);
    try {
      const updated = await api.patch<ProcessFlow>(`/process-flows/${selected.id}`, { diagramDefinition: diagramDef }, token);
      setFlows(prev => prev.map(f => f.id === updated.id ? updated : f));
      setSelected(updated);
      setPreviewDef(diagramDef);
      setEditingDiagram(false);
      toast("Diagram saved", "success");
    } catch (err: any) {
      toast(err?.message ?? "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  // ── Create ────────────────────────────────────────────────────────────────────

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !createForm.title || !createForm.projectId || !createForm.clientId) return;
    setCreating(true);
    try {
      const created = await api.post<ProcessFlow>("/process-flows", {
        title: createForm.title,
        clientId: createForm.clientId,
        projectId: createForm.projectId,
        flowType: createForm.flowType,
        description: createForm.description || undefined,
        diagramDefinition: createForm.diagramDefinition || undefined,
      }, token);
      setFlows(prev => [created, ...prev]);
      setShowCreate(false);
      setCreateForm({ title: "", clientId: "", projectId: "", flowType: "current_state", description: "", diagramDefinition: DEFAULT_DIAGRAM });
      selectFlow(created);
      toast("Process flow created", "success");
    } catch (err: any) {
      toast(err?.message ?? "Create failed", "error");
    } finally {
      setCreating(false);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full">
      {/* Filter bar */}
      <div className="filter-bar">
        <span className="text-sm font-semibold text-foreground">Process Flows</span>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <input
            className="h-8 pl-8 pr-3 text-sm border border-input rounded bg-white w-48"
            placeholder="Search…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select
          className="h-8 px-2 text-sm border border-input rounded bg-white"
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
        >
          <option value="">All Types</option>
          {Object.entries(FLOW_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Button size="sm" onClick={() => setShowCreate(true)}>
          <Plus className="w-3.5 h-3.5 mr-1" /> New Flow
        </Button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Left sidebar — flow list */}
        <div className="w-64 flex-shrink-0 border-r border-border overflow-y-auto bg-white">
          {loading ? (
            <div className="p-4 text-sm text-muted-foreground">Loading…</div>
          ) : filtered.length === 0 ? (
            <div className="p-6 flex flex-col items-center gap-2 text-center">
              <GitBranch className="w-7 h-7 text-muted-foreground" strokeWidth={1.5} />
              <p className="text-sm text-muted-foreground">No process flows yet</p>
            </div>
          ) : (
            filtered.map(flow => (
              <button
                key={flow.id}
                onClick={() => selectFlow(flow)}
                className={cn(
                  "w-full text-left px-4 py-3 border-b border-border hover:bg-muted/40 transition-colors",
                  selected?.id === flow.id && "bg-blue-50 border-l-2 border-l-blue-500"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-foreground truncate flex-1">{flow.title}</p>
                  <span className={cn("text-xs px-1.5 py-0.5 rounded border shrink-0", FLOW_STATUS_COLORS[flow.status] ?? "text-gray-600 bg-gray-50 border-gray-200")}>
                    {flow.status}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground truncate">{flow.client?.companyName}</p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                    {FLOW_TYPE_LABELS[flow.flowType] ?? flow.flowType}
                  </span>
                  <span className="text-xs text-muted-foreground">{formatDate(flow.createdAt)}</span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Main content — diagram editor + preview */}
        <div className="flex-1 overflow-auto p-6">
          {!selected ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
              <GitBranch className="w-10 h-10 text-muted-foreground" strokeWidth={1.5} />
              <p className="text-sm text-muted-foreground">Select a flow or create a new one</p>
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-border shadow-card flex flex-col gap-0">
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">{selected.title}</h2>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-muted-foreground">{selected.client?.companyName} · {selected.project?.projectName}</span>
                    <span className="text-xs text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                      {FLOW_TYPE_LABELS[selected.flowType] ?? selected.flowType}
                    </span>
                  </div>
                </div>
                <div className="flex gap-2">
                  {!editingDiagram ? (
                    <Button size="sm" variant="outline" onClick={() => setEditingDiagram(true)}>
                      Edit Diagram
                    </Button>
                  ) : (
                    <>
                      <Button size="sm" variant="outline" onClick={() => { setDiagramDef(previewDef); setEditingDiagram(false); }}>
                        Cancel
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setPreviewDef(diagramDef)}>
                        <RefreshCw className="w-3.5 h-3.5 mr-1" /> Preview
                      </Button>
                      <Button size="sm" onClick={saveDiagram} disabled={saving}>
                        {saving ? "Saving…" : "Save"}
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {selected.description && (
                <div className="px-4 py-2 border-b border-border bg-muted/20">
                  <p className="text-xs text-muted-foreground">{selected.description}</p>
                </div>
              )}

              <div className={cn("flex flex-1", editingDiagram ? "gap-0" : "")}>
                {/* Editor panel */}
                {editingDiagram && (
                  <div className="w-1/2 flex flex-col border-r border-border">
                    <div className="px-4 py-2 border-b border-border bg-muted/30">
                      <p className="text-xs font-medium text-muted-foreground">Mermaid Definition</p>
                    </div>
                    <textarea
                      className="flex-1 p-4 text-xs font-mono resize-none focus:outline-none min-h-96"
                      value={diagramDef}
                      onChange={e => setDiagramDef(e.target.value)}
                      placeholder="Enter Mermaid diagram syntax…"
                      spellCheck={false}
                    />
                    <div className="px-4 py-2 border-t border-border bg-muted/20">
                      <p className="text-xs text-muted-foreground">
                        Supports: flowchart, sequenceDiagram, classDiagram, stateDiagram, erDiagram, gantt
                      </p>
                    </div>
                  </div>
                )}

                {/* Preview panel */}
                <div className={cn("flex flex-col", editingDiagram ? "w-1/2" : "w-full")}>
                  {editingDiagram && (
                    <div className="px-4 py-2 border-b border-border bg-muted/30">
                      <p className="text-xs font-medium text-muted-foreground">Preview</p>
                    </div>
                  )}
                  <div className="p-6">
                    {previewDef?.trim() ? (
                      <MermaidDiagram definition={previewDef} />
                    ) : (
                      <div className="flex flex-col items-center gap-2 py-12 text-center">
                        <GitBranch className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
                        <p className="text-sm text-muted-foreground">No diagram defined yet</p>
                        <Button size="sm" variant="outline" onClick={() => { setDiagramDef(DEFAULT_DIAGRAM); setPreviewDef(DEFAULT_DIAGRAM); setEditingDiagram(true); }}>
                          Start with example
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <form onSubmit={handleCreate} className="bg-white rounded-lg shadow-xl w-[480px] p-6 flex flex-col gap-4 max-h-[85vh] overflow-y-auto">
            <h2 className="text-sm font-semibold">New Process Flow</h2>

            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Title *</label>
              <input
                className="h-8 px-3 text-sm border border-input rounded bg-white"
                value={createForm.title}
                onChange={e => setCreateForm(f => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Order to Cash Process"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs text-muted-foreground">Client *</label>
                <select
                  className="h-8 px-2 text-sm border border-input rounded bg-white"
                  value={createForm.clientId}
                  onChange={e => setCreateForm(f => ({ ...f, clientId: e.target.value, projectId: "" }))}
                  required
                >
                  <option value="">Select client…</option>
                  {clients.map(c => <option key={c.id} value={c.id}>{c.companyName}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-muted-foreground">Project *</label>
                <select
                  className="h-8 px-2 text-sm border border-input rounded bg-white"
                  value={createForm.projectId}
                  onChange={e => setCreateForm(f => ({ ...f, projectId: e.target.value }))}
                  required
                  disabled={!createForm.clientId}
                >
                  <option value="">Select project…</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.projectName}</option>)}
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Flow Type</label>
              <select
                className="h-8 px-2 text-sm border border-input rounded bg-white"
                value={createForm.flowType}
                onChange={e => setCreateForm(f => ({ ...f, flowType: e.target.value }))}
              >
                {Object.entries(FLOW_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Description</label>
              <textarea
                className="px-3 py-2 text-sm border border-input rounded bg-white resize-none"
                rows={2}
                value={createForm.description}
                onChange={e => setCreateForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Brief description of this flow"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Initial Diagram (Mermaid)</label>
              <textarea
                className="px-3 py-2 text-xs font-mono border border-input rounded bg-white resize-none"
                rows={6}
                value={createForm.diagramDefinition}
                onChange={e => setCreateForm(f => ({ ...f, diagramDefinition: e.target.value }))}
                spellCheck={false}
              />
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={creating}>
                {creating ? "Creating…" : "Create"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
