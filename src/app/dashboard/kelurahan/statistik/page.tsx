import { MonitorStatistics } from "@/components/monitor/monitor-statistics";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function KelurahanStatistikPage() {
  const { scope } = await requireMonitorScope("KELURAHAN");
  return <MonitorStatistics scope={scope} />;
}
