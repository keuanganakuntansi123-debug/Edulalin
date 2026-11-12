import { MonitorDashboard } from "@/components/monitor/monitor-dashboard";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function PolisiDashboardPage() {
  const { user, scope } = await requireMonitorScope("POLISI");
  return (
    <MonitorDashboard
      scope={scope}
      basePath="/dashboard/polisi"
      name={user.name}
      police={{
        policeLevel: user.policeLevel,
        policeUnit: user.policeUnit,
        policeDivision: user.policeDivision,
      }}
    />
  );
}
