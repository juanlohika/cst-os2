"use client";

import { useState } from "react";
import {
  Settings, DollarSign, Link2, Mail, Flag,
  Clock, Shield, Bell, ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Section = "ai_cost" | "google" | "zoom" | "email" | "holidays" | "session" | "password" | "notifications";

const SECTIONS: { id: Section; label: string; icon: React.ElementType; desc: string }[] = [
  { id: "ai_cost",       label: "AI Cost Settings",     icon: DollarSign, desc: "Monthly budget limit and alert thresholds for AI usage" },
  { id: "google",        label: "Google Integration",   icon: Link2,      desc: "OAuth credentials, Drive sync, Calendar sync" },
  { id: "zoom",          label: "Zoom Integration",     icon: Link2,      desc: "API key and auto-meeting creation settings" },
  { id: "email",         label: "Email Integration",    icon: Mail,       desc: "SMTP configuration, from address, test connection" },
  { id: "holidays",      label: "PH Holidays",          icon: Flag,       desc: "Manage Philippine holidays used for working-day calculations" },
  { id: "session",       label: "Session Timeout",      icon: Clock,      desc: "Idle timeout duration in minutes" },
  { id: "password",      label: "Password Policy",      icon: Shield,     desc: "Minimum length, complexity, and expiry settings" },
  { id: "notifications", label: "Notifications",        icon: Bell,       desc: "Default notification preferences for all users" },
];

function SettingRow({ label, children, desc }: { label: string; children: React.ReactNode; desc?: string }) {
  return (
    <div className="flex items-start gap-4 py-3 border-b border-border last:border-0">
      <div className="w-52 flex-shrink-0 pt-0.5">
        <div className="text-sm font-medium">{label}</div>
        {desc && <div className="text-xs text-muted-foreground mt-0.5">{desc}</div>}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}

function ComingSoonSection({ label }: { label: string }) {
  return (
    <div className="py-6 text-center text-sm text-muted-foreground">
      {label} configuration coming soon.
    </div>
  );
}

export default function SettingsPage() {
  const [activeSection, setActiveSection] = useState<Section>("ai_cost");
  const [monthlyLimit, setMonthlyLimit] = useState("50");
  const [alertThreshold, setAlertThreshold] = useState("80");
  const [idleTimeout, setIdleTimeout] = useState("60");
  const [saved, setSaved] = useState(false);

  function handleSave() {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar">
        <span className="text-sm font-semibold text-foreground">System Settings</span>
      </div>

      <div className="flex-1 overflow-hidden flex">
        {/* Sidebar */}
        <div className="w-56 flex-shrink-0 border-r border-border bg-gray-50/50 overflow-y-auto py-2">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                onClick={() => setActiveSection(s.id)}
                className={cn(
                  "w-full flex items-center gap-2.5 px-3 py-2.5 text-left transition-colors",
                  activeSection === s.id
                    ? "bg-blue-50 text-blue-700 border-r-2 border-blue-600"
                    : "text-muted-foreground hover:text-foreground hover:bg-gray-100",
                )}
              >
                <Icon className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={2} />
                <span className="text-sm font-medium flex-1 truncate">{s.label}</span>
                {activeSection === s.id && <ChevronRight className="w-3 h-3 flex-shrink-0" strokeWidth={2} />}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-2xl">
            <h2 className="text-sm font-semibold mb-1">
              {SECTIONS.find((s) => s.id === activeSection)?.label}
            </h2>
            <p className="text-xs text-muted-foreground mb-5">
              {SECTIONS.find((s) => s.id === activeSection)?.desc}
            </p>

            <div className="bg-white rounded-lg border border-border shadow-card p-5">
              {activeSection === "ai_cost" && (
                <>
                  <SettingRow label="Monthly Budget Limit" desc="System-wide cap in USD">
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">$</span>
                      <input
                        type="number"
                        value={monthlyLimit}
                        onChange={(e) => setMonthlyLimit(e.target.value)}
                        className="w-28 h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                      <span className="text-xs text-muted-foreground">USD / month</span>
                    </div>
                  </SettingRow>
                  <SettingRow label="Alert Threshold" desc="Send alert when spend reaches this % of budget">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={alertThreshold}
                        onChange={(e) => setAlertThreshold(e.target.value)}
                        className="w-20 h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                      <span className="text-xs text-muted-foreground">% of budget</span>
                    </div>
                  </SettingRow>
                  <SettingRow label="Action on Breach" desc="What happens when budget is exceeded">
                    <select className="h-8 px-2 text-sm border border-input rounded bg-white focus:outline-none focus:ring-1 focus:ring-ring">
                      <option value="alert">Alert only — do not disable</option>
                      <option value="disable">Disable AI apps until next month</option>
                    </select>
                  </SettingRow>
                </>
              )}

              {activeSection === "session" && (
                <SettingRow label="Idle Timeout" desc="Minutes before session expires">
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={5}
                      max={480}
                      value={idleTimeout}
                      onChange={(e) => setIdleTimeout(e.target.value)}
                      className="w-20 h-8 px-3 text-sm border border-input rounded focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                    <span className="text-xs text-muted-foreground">minutes</span>
                  </div>
                </SettingRow>
              )}

              {!["ai_cost", "session"].includes(activeSection) && (
                <ComingSoonSection label={SECTIONS.find((s) => s.id === activeSection)?.label ?? ""} />
              )}
            </div>

            {["ai_cost", "session"].includes(activeSection) && (
              <div className="mt-4 flex justify-end">
                <button
                  onClick={handleSave}
                  className={cn(
                    "h-8 px-4 text-sm font-medium rounded transition-colors",
                    saved
                      ? "bg-green-600 text-white"
                      : "bg-blue-600 text-white hover:bg-blue-700",
                  )}
                >
                  {saved ? "Saved!" : "Save Settings"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
