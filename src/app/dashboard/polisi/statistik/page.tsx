import { MonitorStatistics } from "@/components/monitor/monitor-statistics";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function PolisiStatistikPage() {
  const { scope } = await requireMonitorScope("POLISI");
  return <MonitorStatistics scope={scope} />;
}
