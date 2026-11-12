import { MonitorAttemptDetail } from "@/components/monitor/monitor-attempt-detail";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function PolisiKuisAttemptDetailPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  const { scope } = await requireMonitorScope("POLISI");
  return <MonitorAttemptDetail scope={scope} basePath="/dashboard/polisi" attemptId={attemptId} />;
}
