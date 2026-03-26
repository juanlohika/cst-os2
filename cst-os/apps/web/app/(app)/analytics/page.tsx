import { BarChart3 } from "lucide-react";

export default function AnalyticsPage() {
  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar">
        <span className="text-sm font-semibold text-foreground">Analytics</span>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        <div className="bg-white rounded-lg border border-border p-8 shadow-card flex flex-col items-center gap-3 text-center">
          <BarChart3 className="w-8 h-8 text-muted-foreground" strokeWidth={1.5} />
          <h2 className="text-sm font-semibold text-foreground">Analytics</h2>
          <p className="text-sm text-muted-foreground">Select a report from the sidebar.</p>
        </div>
      </div>
    </div>
  );
}
