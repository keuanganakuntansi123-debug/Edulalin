import { MonitorDashboard } from "@/components/monitor/monitor-dashboard";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function RwDashboardPage() {
  const { user, scope } = await requireMonitorScope("RW");
  return <MonitorDashboard scope={scope} basePath="/dashboard/rw" name={user.name} />;
}
