import { MonitorModuleReader } from "@/components/monitor/monitor-module-reader";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function RwModulDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { scope } = await requireMonitorScope("RW");
  return <MonitorModuleReader scope={scope} basePath="/dashboard/rw" moduleId={id} />;
}
