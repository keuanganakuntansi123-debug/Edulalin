import { MonitorSchoolList } from "@/components/monitor/monitor-school-list";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function RwSekolahPage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string; q?: string }>;
}) {
  const { scope } = await requireMonitorScope("RW");
  const sp = await searchParams;
  return <MonitorSchoolList scope={scope} basePath="/dashboard/rw" searchParams={sp} />;
}
