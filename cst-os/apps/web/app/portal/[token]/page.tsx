"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import {
  Shield, CheckCircle2, Circle, AlertTriangle, Calendar, Lock,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ── Types ─────────────────────────────────────────────────────────────────────

interface PortalProject {
  projectName: string;
  clientName: string;
  status: string;
  phase: string;
  startDate: string | null;
  targetGoLiveDate: string | null;
  phases: Array<{
    phase: string;
    label: string;
    status: "completed" | "active" | "upcoming";
    completedAt: string | null;
  }>;
  milestones: Array<{
    id: string;
    title: string;
    dueDate: string | null;
    status: string;
    phase: string | null;
  }>;
  externalTasks: Array<{
    id: string;
    title: string;
    status: string;
    dueDate: string | null;
  }>;
}

const PHASE_ORDER = [
  { key: "pre_sales",   label: "Pre-Sales" },
  { key: "kickoff",     label: "Kickoff" },
  { key: "discovery",   label: "Discovery" },
  { key: "design",      label: "Design" },
  { key: "development", label: "Development" },
  { key: "testing",     label: "Testing" },
  { key: "training",    label: "Training" },
  { key: "uat",         label: "UAT" },
  { key: "go_live",     label: "Go-Live" },
  { key: "hypercare",   label: "Hypercare" },
  { key: "closed",      label: "Closed" },
];

const STATUS_COLORS: Record<string, string> = {
  active: "bg-blue-100 text-blue-700 border-blue-200",
  completed: "bg-green-100 text-green-700 border-green-200",
  on_hold: "bg-amber-100 text-amber-700 border-amber-200",
  cancelled: "bg-red-100 text-red-700 border-red-200",
};

// ── Passcode gate ─────────────────────────────────────────────────────────────

function PasscodeGate({ onUnlock }: { onUnlock: (code: string) => void }) {
  const [code, setCode] = useState("");
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-border shadow-lg p-8 w-full max-w-sm text-center">
        <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-4">
          <Lock className="w-6 h-6 text-blue-600" strokeWidth={2} />
        </div>
        <h1 className="text-lg font-bold mb-1">Project Portal</h1>
        <p className="text-sm text-muted-foreground mb-6">Enter your 4-digit access code to view the project.</p>
        <input
          type="password"
          inputMode="numeric"
          maxLength={4}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
          onKeyDown={(e) => { if (e.key === "Enter" && code.length === 4) onUnlock(code); }}
          className="w-32 mx-auto block text-center text-2xl tracking-widest h-12 border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
          placeholder="••••"
          autoFocus
        />
        <button
          onClick={() => onUnlock(code)}
          disabled={code.length !== 4}
          className="mt-4 w-full h-10 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Access Project
        </button>
      </div>
    </div>
  );
}

// ── Portal page ───────────────────────────────────────────────────────────────

export default function PortalPage() {
  const { token } = useParams<{ token: string }>();
  const [project, setProject] = useState<PortalProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsPasscode, setNeedsPasscode] = useState(false);
  const [passcode, setPasscode] = useState<string | null>(null);

  async function fetchPortal(code?: string) {
    setLoading(true);
    setError(null);
    try {
      const url = `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/portal/${token}${code ? `?passcode=${code}` : ""}`;
      const res = await fetch(url);
      if (res.status === 401) {
        setNeedsPasscode(true);
        setLoading(false);
        return;
      }
      if (!res.ok) {
        setError("This project link is invalid or has expired.");
        setLoading(false);
        return;
      }
      const data = await res.json();
      setProject(data);
      setNeedsPasscode(false);
    } catch {
      setError("Unable to load project. Please check your link.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchPortal(); }, [token]);

  function handlePasscode(code: string) {
    setPasscode(code);
    fetchPortal(code);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-sm text-muted-foreground">Loading project...</div>
      </div>
    );
  }

  if (needsPasscode) return <PasscodeGate onUnlock={handlePasscode} />;

  if (error || !project) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-border shadow-lg p-8 w-full max-w-sm text-center">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto mb-3" strokeWidth={1.5} />
          <h1 className="text-base font-bold mb-2">Link Not Found</h1>
          <p className="text-sm text-muted-foreground">{error ?? "This project portal link is invalid or has expired."}</p>
        </div>
      </div>
    );
  }

  // Compute phase progress
  const currentPhaseIdx = PHASE_ORDER.findIndex((p) => p.key === project.phase);
  const phases = PHASE_ORDER.map((p, i) => ({
    ...p,
    status: i < currentPhaseIdx ? "completed" : i === currentPhaseIdx ? "active" : "upcoming",
  }));

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-border sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <div className="w-7 h-7 rounded bg-blue-600 flex items-center justify-center flex-shrink-0">
            <Shield className="w-4 h-4 text-white" strokeWidth={2} />
          </div>
          <div>
            <div className="text-sm font-semibold leading-tight">{project.projectName}</div>
            <div className="text-xs text-muted-foreground">{project.clientName}</div>
          </div>
          <div className="ml-auto">
            <span className={cn("text-xs px-2 py-0.5 rounded border font-medium capitalize", STATUS_COLORS[project.status] ?? "bg-gray-100 text-gray-600 border-gray-200")}>
              {project.status.replace("_", " ")}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 flex flex-col gap-6">
        {/* Phase timeline */}
        <div className="bg-white rounded-xl border border-border p-5">
          <h2 className="text-sm font-semibold mb-4">Project Timeline</h2>
          <div className="flex items-center gap-0 overflow-x-auto pb-2">
            {phases.map((p, i) => (
              <div key={p.key} className="flex items-center flex-shrink-0">
                <div className="flex flex-col items-center gap-1 w-16">
                  <div className={cn(
                    "w-7 h-7 rounded-full flex items-center justify-center border-2",
                    p.status === "completed" ? "bg-green-500 border-green-500" :
                    p.status === "active"    ? "bg-blue-600 border-blue-600" :
                    "bg-white border-gray-200",
                  )}>
                    {p.status === "completed"
                      ? <CheckCircle2 className="w-4 h-4 text-white" strokeWidth={2.5} />
                      : p.status === "active"
                      ? <Circle className="w-4 h-4 text-white" strokeWidth={2.5} />
                      : <Circle className="w-4 h-4 text-gray-300" strokeWidth={2} />}
                  </div>
                  <span className={cn(
                    "text-[9px] text-center leading-tight",
                    p.status === "active" ? "text-blue-600 font-bold" :
                    p.status === "completed" ? "text-green-700" :
                    "text-gray-400",
                  )}>
                    {p.label}
                  </span>
                </div>
                {i < phases.length - 1 && (
                  <div className={cn(
                    "h-0.5 w-4 flex-shrink-0 -mt-4",
                    i < currentPhaseIdx ? "bg-green-400" : "bg-gray-200",
                  )} />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Milestones */}
        {project.milestones.length > 0 && (
          <div className="bg-white rounded-xl border border-border p-5">
            <h2 className="text-sm font-semibold mb-3">Milestones</h2>
            <div className="flex flex-col gap-2">
              {project.milestones.map((m) => (
                <div key={m.id} className="flex items-center gap-3 py-1.5 border-b border-border last:border-0">
                  {m.status === "completed"
                    ? <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" strokeWidth={2} />
                    : <Circle className="w-4 h-4 text-gray-300 flex-shrink-0" strokeWidth={2} />}
                  <div className="flex-1">
                    <span className={cn("text-sm", m.status === "completed" ? "line-through text-muted-foreground" : "font-medium")}>
                      {m.title}
                    </span>
                    {m.phase && <span className="ml-2 text-xs text-muted-foreground capitalize">{m.phase.replace("_", " ")}</span>}
                  </div>
                  {m.dueDate && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground flex-shrink-0">
                      <Calendar className="w-3 h-3" strokeWidth={2} />
                      {new Date(m.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* External tasks */}
        {project.externalTasks.length > 0 && (
          <div className="bg-white rounded-xl border border-border p-5">
            <h2 className="text-sm font-semibold mb-3">Your Action Items</h2>
            <div className="flex flex-col gap-2">
              {project.externalTasks.map((t) => (
                <div key={t.id} className="flex items-center gap-3 py-1.5 border-b border-border last:border-0">
                  {t.status === "done"
                    ? <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" strokeWidth={2} />
                    : <Circle className="w-4 h-4 text-gray-400 flex-shrink-0" strokeWidth={2} />}
                  <span className={cn("flex-1 text-sm", t.status === "done" ? "line-through text-muted-foreground" : "")}>
                    {t.title}
                  </span>
                  {t.dueDate && (
                    <span className="text-xs text-muted-foreground flex-shrink-0">
                      {new Date(t.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <p className="text-xs text-center text-muted-foreground pb-4">
          Powered by CST OS · This portal shows a curated view for {project.clientName}. Internal details are not visible here.
        </p>
      </main>
    </div>
  );
}
