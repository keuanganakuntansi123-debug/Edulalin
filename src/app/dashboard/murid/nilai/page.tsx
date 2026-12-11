import { requireRole } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { levelDisplayLabel } from "@/lib/constants";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, TrendingUp, TrendingDown, Minus, Target } from "lucide-react";

export const instant = false;

export default async function MuridNilaiPage() {
  const user = await requireRole("MURID");

  const attempts = await prisma.quizAttempt.findMany({
    where: {
      userId: user.id,
      status: "COMPLETED",
      quiz: {
        OR: [
          { classLevel: null },
          ...(user.classLevel ? [{ classLevel: user.classLevel }] : []),
        ],
      },
    },
    include: {
      quiz: { select: { id: true, title: true, minScore: true, educationLevel: true, kind: true, moduleId: true, module: { select: { title: true } } } },
    },
    orderBy: { submittedAt: "desc" },
  });

  const avg =
    attempts.length > 0
      ? Math.round(attempts.reduce((a, x) => a + (x.score ?? 0), 0) / attempts.length)
      : 0;
  const passed = attempts.filter((a) => a.passed).length;

  const KIND_LABEL: Record<string, string> = {
    GENERAL: "Umum",
    PRE_TEST: "Pre-Test",
    POST_TEST: "Post-Test",
  };

  const preByModule = new Map<string, { pre: number | null; post: number | null; label: string }>();
  for (const a of attempts) {
    if (a.quiz.kind !== "PRE_TEST" && a.quiz.kind !== "POST_TEST") continue;
    const key = a.quiz.moduleId ?? a.quiz.id;
    const entry = preByModule.get(key) ?? { pre: null, post: null, label: a.quiz.module?.title ?? a.quiz.title };
    if (a.quiz.kind === "PRE_TEST" && (entry.pre === null || (a.score ?? 0) > entry.pre)) entry.pre = a.score ?? 0;
    if (a.quiz.kind === "POST_TEST" && (entry.post === null || (a.score ?? 0) > entry.post)) entry.post = a.score ?? 0;
    preByModule.set(key, entry);
  }
  const comparisons = [...preByModule.values()].filter((c) => c.pre !== null || c.post !== null);

  return (
    <div>
      <h1 className="text-2xl font-bold">Nilai Quiz</h1>
      <p className="mt-1 text-muted-foreground">Riwayat hasil kuis Anda.</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <p className="text-2xl font-bold">{attempts.length}</p>
            <p className="text-sm text-muted-foreground">Total Quiz Dikerjakan</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-2xl font-bold">{avg}/100</p>
            <p className="text-sm text-muted-foreground">Rata-rata Nilai</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-2xl font-bold">{passed}</p>
            <p className="text-sm text-muted-foreground">Lulus</p>
          </CardContent>
        </Card>
      </div>

      {comparisons.length > 0 && (
        <>
          <h2 className="mt-8 flex items-center gap-2 text-lg font-semibold">
            <Target className="h-5 w-5 text-primary" /> Perbandingan Pre-Test &amp; Post-Test
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {comparisons.map((c, i) => {
              const delta = c.pre !== null && c.post !== null ? c.post - c.pre : null;
              return (
                <Card key={i}>
                  <CardContent className="pt-5">
                    <p className="truncate font-semibold">{c.label}</p>
                    <div className="mt-3 flex items-center justify-between text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground">Pre-Test</p>
                        <p className="font-bold">{c.pre ?? "-"}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-muted-foreground">Post-Test</p>
                        <p className="font-bold">{c.post ?? "-"}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-1.5 text-xs">
                      {delta === null ? (
                        <span className="text-muted-foreground">Belum lengkap</span>
                      ) : delta > 0 ? (
                        <span className="flex items-center gap-1 font-semibold text-emerald-600">
                          <TrendingUp className="h-3.5 w-3.5" /> Naik {delta} poin
                        </span>
                      ) : delta < 0 ? (
                        <span className="flex items-center gap-1 font-semibold text-red-600">
                          <TrendingDown className="h-3.5 w-3.5" /> Turun {Math.abs(delta)} poin
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 font-semibold text-muted-foreground">
                          <Minus className="h-3.5 w-3.5" /> Tidak berubah
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <div className="mt-6 overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-160 text-sm">
          <thead className="whitespace-nowrap bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Quiz</th>
              <th className="px-4 py-3">Jenis</th>
              <th className="px-4 py-3">Jenjang</th>
              <th className="px-4 py-3">Nilai</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Waktu</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {attempts.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-3 font-medium">{a.quiz.title}</td>
                <td className="px-4 py-3">
                  {a.quiz.kind === "GENERAL" ? (
                    <span className="text-muted-foreground">Umum</span>
                  ) : (
                    <Badge variant={a.quiz.kind === "PRE_TEST" ? "secondary" : "success"}>
                      {KIND_LABEL[a.quiz.kind]}
                    </Badge>
                  )}
                </td>
                <td className="px-4 py-3">{levelDisplayLabel(a.quiz.educationLevel)}</td>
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
              </tr>
            ))}
            {attempts.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  Belum ada kuis yang dikerjakan.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
