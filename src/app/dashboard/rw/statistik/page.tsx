import { MonitorStatistics } from "@/components/monitor/monitor-statistics";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function RwStatistikPage() {
  const { scope } = await requireMonitorScope("RW");
  return <MonitorStatistics scope={scope} />;
}
