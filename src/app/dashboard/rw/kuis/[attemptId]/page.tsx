import { MonitorAttemptDetail } from "@/components/monitor/monitor-attempt-detail";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function RwKuisDetailPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  const { scope } = await requireMonitorScope("RW");
  return (
    <MonitorAttemptDetail scope={scope} basePath="/dashboard/rw" attemptId={attemptId} />
  );
}
