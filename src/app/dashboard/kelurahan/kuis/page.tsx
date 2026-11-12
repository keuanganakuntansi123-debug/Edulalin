import { MonitorQuizMonitoring } from "@/components/monitor/monitor-quiz-monitoring";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function KelurahanKuisPage({
  searchParams,
}: {
  searchParams: Promise<{ schoolId?: string; q?: string; status?: string; level?: string }>;
}) {
  const { scope } = await requireMonitorScope("KELURAHAN");
  const sp = await searchParams;
  return (
    <MonitorQuizMonitoring scope={scope} basePath="/dashboard/kelurahan" searchParams={sp} />
  );
}
