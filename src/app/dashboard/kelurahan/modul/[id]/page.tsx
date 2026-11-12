import { MonitorModuleReader } from "@/components/monitor/monitor-module-reader";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function KelurahanModulDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { scope } = await requireMonitorScope("KELURAHAN");
  return (
    <MonitorModuleReader scope={scope} basePath="/dashboard/kelurahan" moduleId={id} />
  );
}
