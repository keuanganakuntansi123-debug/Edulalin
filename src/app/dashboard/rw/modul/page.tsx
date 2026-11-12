import { MonitorModuleCatalog } from "@/components/monitor/monitor-module-catalog";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function RwModulPage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string; schoolId?: string; q?: string }>;
}) {
  const { scope } = await requireMonitorScope("RW");
  const sp = await searchParams;
  return (
    <MonitorModuleCatalog scope={scope} basePath="/dashboard/rw" searchParams={sp} />
  );
}
