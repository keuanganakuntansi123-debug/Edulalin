import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle2, XCircle, Eye } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { LEVEL_LABEL, classOptionsForLevel } from "@/lib/constants";
import { attemptFilter, buildAttemptWhere, schoolFilter } from "@/lib/monitor-service";
import type { MonitorScope } from "@/lib/region-scope";
import { MonitorFilters } from "@/components/monitor/monitor-filters";
import { MonitorEmpty } from "@/components/monitor/monitor-empty";

/**
 * Pemantauan Kuis: seluruh informasi kuis & nilai murid berada di sini
 * (dipisah dari halaman Jumlah Murid). Dibatasi ketat oleh cakupan aktor.
 */
export async function MonitorQuizMonitoring({
  scope,
  basePath,
  searchParams,
}: {
  scope: MonitorScope;
  basePath: string;
  searchParams: { schoolId?: string; q?: string; status?: string; level?: string; classLevel?: string };
}) {
  const where = buildAttemptWhere(scope, {
    schoolId: searchParams.schoolId,
    q: (searchParams.q ?? "").trim(),
    status: searchParams.status,
    classLevel: searchParams.classLevel,
  });
  const level = searchParams.level ?? "all";
  if (level !== "all") {
    where.quiz = { educationLevel: level as "SD" | "SMP" | "SMA" | "SMK" | "SIM" };
  }

  const [schools, attempts, total, agg, passed] = await Promise.all([
    prisma.school.findMany({
      where: schoolFilter(scope),
      orderBy: { name: "asc" },
      select: { id: true, name: true, educationLevel: true },
    }),
    prisma.quizAttempt.findMany({
      where,
      orderBy: { submittedAt: "desc" },
      take: 200,
      include: {
        user: {
          select: {
            name: true,
            classLevel: true,
            major: true,
            school: { select: { name: true, educationLevel: true } },
          },
        },
        quiz: { select: { title: true, minScore: true } },
      },
    }),
    prisma.quizAttempt.count({ where }),
    prisma.quizAttempt.aggregate({ _avg: { score: true }, where }),
    prisma.quizAttempt.count({ where: { ...where, passed: true } }),
  ]);

  const avgScore = agg._avg.score != null ? Math.round(agg._avg.score) : null;
  const passRate = total ? Math.round((passed / total) * 100) : 0;

  const levels = (["SD", "SMP", "SMA", "SMK"] as const).map((l) => ({
    value: l,
    label: LEVEL_LABEL[l],
  }));

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Pemantauan Kuis</h1>
          <p className="mt-1 text-muted-foreground">
            Hasil pengerjaan kuis murid per sekolah — {scope.label}. Data antar sekolah dipisahkan
            agar tidak tercampur.
          </p>
        </div>
        <Badge variant="secondary">Total {total} pengerjaan</Badge>
      </div>

      <div className="mt-4">
        <MonitorFilters
          level={level}
          levels={levels}
          schoolId={searchParams.schoolId}
          schools={schools.map((s) => ({ id: s.id, name: s.name }))}
          classLevel={searchParams.classLevel}
          classLevels={level !== "all"
            ? classOptionsForLevel(level).map((kelas) => ({ value: kelas, label: `Kelas ${kelas}` }))
            : []}
          q={searchParams.q}
          status={searchParams.status}
          showStatus
          placeholder="Cari nama murid..."
        />
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          ["Total Pengerjaan", total],
          ["Rata-rata Nilai", avgScore != null ? `${avgScore}/100` : "-"],
          ["Tingkat Kelulusan", `${passRate}%`],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardContent className="pt-5">
              <p className="text-2xl font-bold">{value}</p>
              <p className="text-sm text-muted-foreground">{label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {attempts.length === 0 ? (
        <MonitorEmpty message="Belum ada pengerjaan kuis murid dalam cakupan Anda." />
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-190 text-sm">
            <thead className="whitespace-nowrap bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Murid</th>
                <th className="px-4 py-3">Sekolah</th>
                <th className="px-4 py-3">Quiz</th>
                <th className="px-4 py-3">Kelas / Jurusan</th>
                <th className="px-4 py-3">Nilai</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {attempts.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-medium">{a.user.name}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {a.user.school?.name ?? "-"}
                    {a.user.school?.educationLevel ? ` (${a.user.school.educationLevel})` : ""}
                  </td>
                  <td className="px-4 py-3">{a.quiz.title}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {a.user.classLevel ? `Kelas ${a.user.classLevel}` : "-"}
                    {a.user.major ? ` • ${a.user.major}` : ""}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`font-semibold ${a.passed ? "text-emerald-600" : "text-red-600"}`}>
                      {a.score ?? 0}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {a.passed ? (
                      <Badge variant="success">
                        <CheckCircle2 className="mr-1 h-3 w-3" /> Lulus
                      </Badge>
                    ) : (
                      <Badge variant="danger">
                        <XCircle className="mr-1 h-3 w-3" /> Belum Lulus
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end">
                      <Link href={`${basePath}/kuis/${a.id}`}>
                        <Button size="sm" variant="outline">
                          <Eye className="h-4 w-4" /> Lihat Detail
                        </Button>
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-4 text-xs text-muted-foreground">
        Total dalam cakupan: {await prisma.quizAttempt.count({ where: attemptFilter(scope) })} pengerjaan.
      </p>
    </div>
  );
}
