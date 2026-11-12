import { MonitorStudentList } from "@/components/monitor/monitor-student-list";
import { requireMonitorScope } from "@/lib/require-monitor";

export const instant = false;

export default async function RwMuridPage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string; schoolId?: string; q?: string }>;
}) {
  const { scope } = await requireMonitorScope("RW");
  const sp = await searchParams;
  return <MonitorStudentList scope={scope} searchParams={sp} />;
}
