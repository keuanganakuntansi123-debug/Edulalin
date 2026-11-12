import { MonitorModuleReader } from "@/components/monitor/monitor-module-reader";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function PolisiModulDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { scope } = await requireMonitorScope("POLISI");
  return <MonitorModuleReader scope={scope} basePath="/dashboard/polisi" moduleId={id} />;
}
