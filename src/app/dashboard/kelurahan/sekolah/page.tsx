import { MonitorSchoolList } from "@/components/monitor/monitor-school-list";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function KelurahanSekolahPage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string; q?: string }>;
}) {
  const { scope } = await requireMonitorScope("KELURAHAN");
  const sp = await searchParams;
  return <MonitorSchoolList scope={scope} basePath="/dashboard/kelurahan" searchParams={sp} />;
}
