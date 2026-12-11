import { requireRole } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { levelDisplayLabel } from "@/lib/constants";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/form";
import Link from "next/link";
import { Eye } from "lucide-react";
import { classOptionsForLevel } from "@/lib/constants";

export const instant = false;

export default async function GuruMuridPage({ searchParams }: { searchParams: Promise<{ level?: string; classLevel?: string }> }) {
  const user = await requireRole("GURU");
  const params = await searchParams;
  const level = params.level ?? "all";
  const classLevel = params.classLevel ?? "all";

  const murid = await prisma.user.findMany({
    where: {
      schoolId: user.schoolId,
      role: "MURID",
      deletedAt: null,
      ...(level !== "all" ? { educationLevel: level as "SD" | "SMP" | "SMA" | "SMK" } : {}),
      ...(classLevel !== "all" ? { classLevel } : {}),
    },
    orderBy: { name: "asc" },
    include: {
      moduleProgress: {
        orderBy: { lastOpened: "desc" },
        include: { module: { select: { id: true, title: true } } },
      },
      quizAttempts: {
        where: { status: "COMPLETED" },
        select: { score: true, passed: true, id: true, quiz: { select: { title: true } }, submittedAt: true },
        orderBy: { submittedAt: "desc" },
      },
    },
  });

  return (
    <div>
      <h1 className="text-2xl font-bold">Monitoring Murid</h1>
      <p className="mt-1 text-muted-foreground">
        Pantau progress dan nilai murid di sekolah Anda ({user.school?.name ?? "-"}).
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

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {murid.map((m) => {
          const avg =
            m.quizAttempts.length > 0
              ? Math.round(m.quizAttempts.reduce((a, x) => a + (x.score ?? 0), 0) / m.quizAttempts.length)
              : null;
          const done = m.moduleProgress.filter((p) => p.completed).length;
          const total = m.moduleProgress.length;
          const progressPct = total ? Math.round((done / total) * 100) : 0;

          return (
            <Card key={m.id}>
              <CardContent className="pt-5">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-medium">{m.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {m.educationLevel ? levelDisplayLabel(m.educationLevel) : "-"}
                      {m.classLevel ? ` • Kelas ${m.classLevel}` : ""}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    {avg != null ? (
                      avg >= 60 ? <Badge variant="success">{avg}</Badge> : <Badge variant="danger">{avg}</Badge>
                    ) : (
                      <Badge variant="outline">Belum ada nilai</Badge>
                    )}
                  </div>
                </div>
                <div className="mt-3">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Modul selesai</span>
                    <span>{done}/{total || 0}</span>
                  </div>
                  <Progress value={progressPct} className="mt-1" />
                </div>
                {m.moduleProgress.length > 0 && (
                  <details className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                    <summary className="cursor-pointer font-medium text-muted-foreground">
                      Progres membaca per modul ({m.moduleProgress.length})
                    </summary>
                    <ul className="mt-2 space-y-1.5">
                      {m.moduleProgress.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-2">
                          <Link
                            href={`/dashboard/guru/modules/${p.moduleId}`}
                            className="min-w-0 flex-1 truncate text-foreground hover:text-primary hover:underline"
                            title={p.module.title}
                          >
                            {p.module.title}
                          </Link>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {p.progress}%
                            {p.totalPages && p.lastPage ? ` (hal. ${p.lastPage}/${p.totalPages})` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {m.quizAttempts.length > 0 && (
                  <div className="mt-3 space-y-1">
                    {m.quizAttempts.slice(0, 3).map((a) => (
                      <div key={a.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs">
                        <span className="truncate text-muted-foreground">{a.quiz.title}</span>
                        <span className="flex items-center gap-1.5">
                          <span className={a.passed ? "font-semibold text-emerald-600" : "font-semibold text-red-600"}>
                            {a.score ?? 0}/100
                          </span>
                          <Link href={`/dashboard/guru/quiz/${a.id}`} aria-label="Lihat detail">
                            <Eye className="h-3.5 w-3.5 text-muted-foreground hover:text-primary" />
                          </Link>
                        </span>
                      </div>
                    ))}
                    {m.quizAttempts.length > 3 && (
                      <p className="text-xs text-muted-foreground">… dan {m.quizAttempts.length - 3} lainnya</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
        {murid.length === 0 && (
          <Card className="sm:col-span-2">
            <CardContent className="pt-6 text-center text-muted-foreground">
              Belum ada murid terdaftar di sekolah ini.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
