import { Network } from "lucide-react";
import { redirect } from "next/navigation";

// Org chart is the same view as /workforce/org-chart
export default function AdminOrgChartPage() {
  redirect("/workforce/org-chart");
}
