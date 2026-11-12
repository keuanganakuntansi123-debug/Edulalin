import { MonitorDashboard } from "@/components/monitor/monitor-dashboard";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function KelurahanDashboardPage() {
  const { user, scope } = await requireMonitorScope("KELURAHAN");
  return <MonitorDashboard scope={scope} basePath="/dashboard/kelurahan" name={user.name} />;
}
