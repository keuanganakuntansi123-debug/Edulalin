import { MonitorQuizMonitoring } from "@/components/monitor/monitor-quiz-monitoring";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function PolisiKuisPage({
  searchParams,
}: {
  searchParams: Promise<{ schoolId?: string; q?: string; status?: string; level?: string }>;
}) {
  const { scope } = await requireMonitorScope("POLISI");
  const sp = await searchParams;
  return <MonitorQuizMonitoring scope={scope} basePath="/dashboard/polisi" searchParams={sp} />;
}
