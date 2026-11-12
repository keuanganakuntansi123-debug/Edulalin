import { MonitorSchoolDetail } from "@/components/monitor/monitor-school-detail";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function PolisiSekolahDetailPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { scope } = await requireMonitorScope("POLISI");
  return <MonitorSchoolDetail scope={scope} basePath="/dashboard/polisi" schoolId={schoolId} />;
}
