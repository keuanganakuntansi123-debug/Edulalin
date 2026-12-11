import { requireRole } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { CheckCircle2, XCircle, Eye, TrendingUp, TrendingDown, Minus, Target } from "lucide-react";
import { PrintScoresClient } from "./print-scores-client";
import { classOptionsForLevel, levelDisplayLabel } from "@/lib/constants";

export const instant = false;

export default async function GuruQuizPage({ searchParams }: { searchParams: Promise<{ level?: string; classLevel?: string }> }) {
  const user = await requireRole("GURU");
  const params = await searchParams;
  const level = params.level ?? "all";
  const classLevel = params.classLevel ?? "all";

  const attempts = await prisma.quizAttempt.findMany({
    where: {
      status: "COMPLETED",
      user: {
        schoolId: user.schoolId,
        role: "MURID",
        ...(classLevel !== "all" ? { classLevel } : {}),
        ...(level !== "all" ? { educationLevel: level as "SD" | "SMP" | "SMA" | "SMK" } : {}),
      },
      ...(level !== "all" ? { quiz: { educationLevel: level as "SD" | "SMP" | "SMA" | "SMK" | "SIM" } } : {}),
    },
    orderBy: { submittedAt: "desc" },
    take: 500,
    include: {
      user: {
        select: {
          id: true,
          name: true,
          classLevel: true,
          major: true,
          educationLevel: true,
          school: { select: { name: true } },
        },
      },
      quiz: { select: { title: true, minScore: true, kind: true, moduleId: true, educationLevel: true, classLevel: true, module: { select: { title: true } } } },
    },
  });

  const avg = attempts.length ? Math.round(attempts.reduce((a, x) => a + (x.score ?? 0), 0) / attempts.length) : null;
  const passCount = attempts.filter((a) => a.passed).length;

  // Bandingkan skor pre-test vs post-test terbaik per murid per modul.
  const cmpMap = new Map<string, { student: string; module: string; pre: number | null; post: number | null }>();
  for (const a of attempts) {
    if (a.quiz.kind !== "PRE_TEST" && a.quiz.kind !== "POST_TEST") continue;
    const key = `${a.user.id}::${a.quiz.moduleId ?? a.quiz.title}`;
    const entry = cmpMap.get(key) ?? {
      student: a.user.name,
      module: a.quiz.module?.title ?? a.quiz.title,
      pre: null,
      post: null,
    };
    if (a.quiz.kind === "PRE_TEST" && (entry.pre === null || (a.score ?? 0) > entry.pre)) entry.pre = a.score ?? 0;
    if (a.quiz.kind === "POST_TEST" && (entry.post === null || (a.score ?? 0) > entry.post)) entry.post = a.score ?? 0;
    cmpMap.set(key, entry);
  }
  const comparisons = [...cmpMap.values()].filter((c) => c.pre !== null || c.post !== null);
  const improved = comparisons.filter((c) => c.pre !== null && c.post !== null && c.post - c.pre > 0).length;

  return (
    <div>
      <h1 className="text-2xl font-bold">Kelola Kuis</h1>
      <p className="mt-1 text-muted-foreground">
        Hasil pengerjaan kuis murid di {user.school?.name ?? "sekolah Anda"}. Notifikasi muncul otomatis saat murid menyelesaikan kuis.
      </p>

      <form className="mt-4 flex flex-wrap gap-2" method="get">
        <select name="level" defaultValue={level} aria-label="Filter jenjang" className="rounded-lg border border-border bg-white px-3 py-2 text-sm">
          <option value="all">Semua Jenjang</option>
          {["SD", "SMP", "SMA", "SMK"].map((item) => <option key={item} value={item}>{levelDisplayLabel(item)}</option>)}
        </select>
        {level !== "all" && (
          <select name="classLevel" defaultValue={classLevel} aria-label="Filter kelas" className="rounded-lg border border-border bg-white px-3 py-2 text-sm">
            <option value="all">Semua Kelas</option>
            {classOptionsForLevel(level).map((kelas) => <option key={kelas} value={kelas}>Kelas {kelas}</option>)}
          </select>
        )}
        <button type="submit" className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50">Terapkan Filter</button>
      </form>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          ["Total Pengerjaan", attempts.length],
          ["Rata-rata Nilai", avg != null ? `${avg}/100` : "-"],
          ["Lulus", `${passCount}/${attempts.length}`],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardContent className="pt-5">
              <p className="text-2xl font-bold">{value}</p>
              <p className="text-sm text-muted-foreground">{label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {comparisons.length > 0 && (
        <>
          <h2 className="mt-8 flex items-center gap-2 text-lg font-semibold">
            <Target className="h-5 w-5 text-primary" /> Perbandingan Pre-Test &amp; Post-Test
            <span className="text-sm font-normal text-muted-foreground">
              ({improved} murid meningkat)
            </span>
          </h2>
          <div className="mt-4 overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-140 text-sm">
              <thead className="whitespace-nowrap bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Murid</th>
                  <th className="px-4 py-3">Modul</th>
                  <th className="px-4 py-3">Pre-Test</th>
                  <th className="px-4 py-3">Post-Test</th>
                  <th className="px-4 py-3">Perubahan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {comparisons.map((c, i) => {
                  const delta = c.pre !== null && c.post !== null ? c.post - c.pre : null;
                  return (
                    <tr key={i}>
                      <td className="px-4 py-3 font-medium">{c.student}</td>
                      <td className="px-4 py-3 text-muted-foreground">{c.module}</td>
                      <td className="px-4 py-3">{c.pre ?? "-"}</td>
                      <td className="px-4 py-3">{c.post ?? "-"}</td>
                      <td className="px-4 py-3">
                        {delta === null ? (
                          <span className="text-muted-foreground">Belum lengkap</span>
                        ) : delta > 0 ? (
                          <span className="flex items-center gap-1 font-semibold text-emerald-600">
                            <TrendingUp className="h-3.5 w-3.5" /> +{delta}
                          </span>
                        ) : delta < 0 ? (
                          <span className="flex items-center gap-1 font-semibold text-red-600">
                            <TrendingDown className="h-3.5 w-3.5" /> {delta}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-muted-foreground">
                            <Minus className="h-3.5 w-3.5" /> 0
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="mt-6 rounded-xl border border-border">
        <div className="flex items-center justify-between border-b border-border bg-slate-50 px-4 py-3">
          <p className="text-sm text-muted-foreground">
            {attempts.length} hasil pengerjaan murid
          </p>
          <PrintScoresClient
            schoolName={user.school?.name ?? "Sekolah"}
            attempts={attempts.map((a) => ({
              id: a.id,
              studentName: a.user.name,
              className: a.user.classLevel,
              major: a.user.major,
              educationLevel: a.user.educationLevel,
              schoolName: a.user.school?.name ?? user.school?.name ?? "-",
              quizTitle: a.quiz.title,
              score: a.score ?? 0,
              passed: a.passed ?? false,
              minScore: a.quiz.minScore,
              submittedAt: a.submittedAt ? a.submittedAt.toISOString() : null,
            }))}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-205 text-sm">
            <thead className="whitespace-nowrap bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Murid</th>
                <th className="px-4 py-3">Kelas / Jurusan</th>
                <th className="px-4 py-3">Quiz</th>
                <th className="px-4 py-3">Jenis</th>
                <th className="px-4 py-3">Nilai</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
          <tbody className="divide-y divide-border">
            {attempts.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-3 font-medium">
                  {a.user.name}
                  {a.user.classLevel && <span className="ml-1 text-xs text-muted-foreground">• Kelas {a.user.classLevel}</span>}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {a.user.educationLevel ?? "-"}
                  {a.user.major ? ` • ${a.user.major}` : ""}
                </td>
                <td className="px-4 py-3">{a.quiz.title}</td>
                <td className="px-4 py-3">
                  {a.quiz.kind === "GENERAL" ? (
                    <span className="text-muted-foreground">Umum</span>
                  ) : (
                    <Badge variant={a.quiz.kind === "PRE_TEST" ? "secondary" : "success"}>
                      {a.quiz.kind === "PRE_TEST" ? "Pre-Test" : "Post-Test"}
                    </Badge>
                  )}
                </td>
                <td className="px-4 py-3">
                  <span className={`font-semibold ${a.passed ? "text-emerald-600" : "text-red-600"}`}>
                    {a.score ?? 0}
                  </span>
                  <span className="text-xs text-muted-foreground"> / 100</span>
                </td>
                <td className="px-4 py-3">
                  {a.passed ? (
                    <Badge variant="success"><CheckCircle2 className="mr-1 h-3 w-3" /> Lulus</Badge>
                  ) : (
                    <Badge variant="danger"><XCircle className="mr-1 h-3 w-3" /> Belum Lulus</Badge>
                  )}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {a.submittedAt ? new Date(a.submittedAt).toLocaleDateString("id-ID") : "-"}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <Link href={`/dashboard/guru/quiz/${a.id}`}>
                      <Button size="sm" variant="outline">
                        <Eye className="h-4 w-4" /> Lihat Detail
                      </Button>
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
            {attempts.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                  Belum ada kuis yang dikerjakan murid.
                </td>
              </tr>
            )}
          </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
