import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SchoolStats } from "@/components/charts/school-stats";
import { getMonitorStats } from "@/lib/monitor-service";
import type { MonitorScope } from "@/lib/region-scope";
import { MonitorEmpty } from "@/components/monitor/monitor-empty";
import { levelDisplayLabel } from "@/lib/constants";

/** Ringkasan statistik pemantauan per sekolah dalam cakupan aktor. */
export async function MonitorStatistics({ scope }: { scope: MonitorScope }) {
  const data = await getMonitorStats(scope);
  const totalMurid = data.reduce((a, d) => a + d.murid, 0);
  const totalCompleted = data.reduce((a, d) => a + d.completed, 0);
  const attemptsAvg = data.filter((d) => d.avg > 0);
  const overallAvg = attemptsAvg.length
    ? Math.round(attemptsAvg.reduce((a, d) => a + d.avg, 0) / attemptsAvg.length)
    : 0;

  return (
    <div>
      <h1 className="text-2xl font-bold">Ringkasan Statistik</h1>
      <p className="mt-1 text-muted-foreground">
        Statistik agregat program edukasi lalu lintas per sekolah — {scope.label}.
      </p>

      <div className="mt-4 inline-flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-sky-200 bg-sky-50/60 px-4 py-3 text-sm text-sky-900">
        <span className="font-semibold">Cakupan Data:</span> {scope.label}
        <span>•</span>
        <span>{data.length} sekolah</span>
        <span>•</span>
        <span>{totalMurid} murid</span>
      </div>

      {data.length === 0 ? (
        <MonitorEmpty message="Belum ada sekolah dalam cakupan Anda." />
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              ["Sekolah Terpantau", data.length],
              ["Total Murid", totalMurid],
              ["Rata-rata Nilai Keseluruhan", overallAvg ? `${overallAvg}/100` : "-"],
            ].map(([label, value]) => (
              <Card key={String(label)}>
                <CardContent className="pt-5">
                  <p className="text-2xl font-bold">{value}</p>
                  <p className="text-sm text-muted-foreground">{label}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Jumlah Murid per Sekolah</CardTitle>
              </CardHeader>
              <CardContent>
                <SchoolStats data={data} bars={["murid"]} color="#1d4ed8" />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Rata-rata Nilai Kuis</CardTitle>
              </CardHeader>
              <CardContent>
                <SchoolStats data={data} bars={["avg"]} color="#f59e0b" />
              </CardContent>
            </Card>
          </div>

          <div className="mt-6 overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-150 text-sm">
              <thead className="whitespace-nowrap bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Sekolah</th>
                  <th className="px-4 py-3">Jenjang</th>
                  <th className="px-4 py-3">Murid</th>
                  <th className="px-4 py-3">Modul Selesai</th>
                  <th className="px-4 py-3">Rata-rata Nilai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-medium">{d.fullName}</td>
                    <td className="px-4 py-3">
                      {d.educationLevel ? levelDisplayLabel(d.educationLevel) : "-"}
                    </td>
                    <td className="px-4 py-3">{d.murid}</td>
                    <td className="px-4 py-3">{d.completed}</td>
                    <td className="px-4 py-3 font-semibold">{d.avg}/100</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-xs text-muted-foreground">
            Total modul selesai dalam cakupan: {totalCompleted}.
          </p>
        </>
      )}
    </div>
  );
}
