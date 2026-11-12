import { MonitorAttemptDetail } from "@/components/monitor/monitor-attempt-detail";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function KelurahanKuisDetailPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  const { scope } = await requireMonitorScope("KELURAHAN");
  return (
    <MonitorAttemptDetail scope={scope} basePath="/dashboard/kelurahan" attemptId={attemptId} />
  );
}
