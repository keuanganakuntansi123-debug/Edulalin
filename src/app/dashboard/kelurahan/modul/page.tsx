import { MonitorModuleCatalog } from "@/components/monitor/monitor-module-catalog";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function KelurahanModulPage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string; schoolId?: string; q?: string }>;
}) {
  const { scope } = await requireMonitorScope("KELURAHAN");
  const sp = await searchParams;
  return (
    <MonitorModuleCatalog scope={scope} basePath="/dashboard/kelurahan" searchParams={sp} />
  );
}
