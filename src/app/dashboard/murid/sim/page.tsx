import Link from "next/link";
import { requireRole } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { simAllowedForLevel, LEVEL_LABEL } from "@/lib/constants";
import { canAccessSim, listModulesForMurid } from "@/lib/module-service";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ModuleThumbnail } from "@/components/dashboard/module-thumbnail";
import { IdCard, BookOpen, ClipboardList, Video, Link as LinkIcon, FileText, Lock, CheckCircle2, Clock } from "lucide-react";

export const instant = false;

const TYPE_ICON = { PDF: FileText, VIDEO: Video, LINK: LinkIcon, DOCUMENT: BookOpen };

/**
 * Halaman khusus Edukasi SIM untuk murid SMA/SMK.
 * Menampilkan modul & kuis berjenjang SIM terpisah dari katalog umum.
 * Akses tetap dibatasi usia 17+ (gate SIM dipertahankan).
 */
export default async function MuridSimPage() {
  const user = await requireRole("MURID");
  const simAllowed = canAccessSim(user.birthDate);
  const simVisible = simAllowedForLevel(user.educationLevel);

  if (!simVisible) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="flex flex-col items-center rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
          <Lock className="h-10 w-10 text-amber-600" />
          <h1 className="mt-4 text-xl font-bold text-amber-900">Edukasi SIM tidak tersedia</h1>
          <p className="mt-2 text-sm text-amber-800">
            Modul & kuis SIM hanya untuk pelajar SMA/SMK. Jenjang Anda belum mendukung fitur ini.
          </p>
          <Link href="/dashboard/murid/materi" className="mt-4">
            <Button variant="outline">Kembali ke Modul Saya</Button>
          </Link>
        </div>
      </div>
    );
  }

  const [modules, quizzes, attempts] = await Promise.all([
    listModulesForMurid({
      userId: user.id,
      schoolId: user.schoolId,
      educationLevel: user.educationLevel ?? "SMA",
      classLevel: user.classLevel,
      birthDate: user.birthDate,
    }),
    prisma.quiz.findMany({
      where: {
        status: "ACTIVE",
        deletedAt: null,
        educationLevel: "SIM",
        AND: [
          {
            OR: [
              { schoolId: null, quizToSchools: { none: {} } },
              ...(user.schoolId ? [{ schoolId: user.schoolId }] : []),
              ...(user.schoolId ? [{ quizToSchools: { some: { schoolId: user.schoolId } } }] : []),
            ],
          },
        ],
      },
      include: {
        _count: { select: { questions: true } },
        attempts: {
          where: { userId: user.id, status: "COMPLETED" },
          orderBy: { submittedAt: "desc" },
          take: 1,
          select: { score: true, passed: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.quizAttempt.count({ where: { userId: user.id, quiz: { educationLevel: "SIM" } } }),
  ]);

  const simModules = modules.filter((m) => m.educationLevel === "SIM");

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <IdCard className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Edukasi SIM</h1>
          <p className="text-muted-foreground">
            Persiapkan diri Anda mengikuti ujian SIM (Selamat Indonesia Mengemudi).
          </p>
        </div>
      </div>

      {!simAllowed && (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Modul & kuis SIM tersedia setelah Anda berusia 17 tahun. Anda tetap dapat melihat daftar ini sebagai persiapan.
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <p className="text-2xl font-bold">{simModules.length}</p>
            <p className="text-sm text-muted-foreground">Modul SIM</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-2xl font-bold">{quizzes.length}</p>
            <p className="text-sm text-muted-foreground">Kuis SIM</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-2xl font-bold">{attempts}</p>
            <p className="text-sm text-muted-foreground">Pengerjaan SIM</p>
          </CardContent>
        </Card>
      </div>

      <h2 className="mt-8 flex items-center gap-2 text-lg font-semibold">
        <BookOpen className="h-5 w-5 text-primary" /> Modul Edukasi SIM
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {simModules.length === 0 && (
          <p className="text-sm text-muted-foreground">Belum ada modul SIM untuk sekolah Anda.</p>
        )}
        {simModules.map((m) => {
          const prog = m.progresses[0];
          const Icon = TYPE_ICON[m.moduleType];
          const locked = !simAllowed || m.simLocked;
          return (
            <Card key={m.id} className={locked ? "border-amber-300 bg-amber-50/40" : "hover:shadow-md transition-shadow"}>
              <CardContent className="p-0">
                <div className="relative aspect-video w-full overflow-hidden rounded-t-xl bg-slate-100">
                  <ModuleThumbnail
                    storedName={m.thumbnailFile?.storedName}
                    mimeType={m.thumbnailFile?.mimeType}
                    title={m.title}
                    className="h-full w-full"
                  />
                  <div className="absolute left-2 top-2 flex gap-1.5">
                    <Badge variant="secondary">{LEVEL_LABEL[m.educationLevel]}</Badge>
                    {locked && <Badge variant="warning"><Lock className="mr-1 h-3 w-3" /> Terkunci</Badge>}
                  </div>
                </div>
                <div className="p-4">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Icon className="h-4 w-4 text-muted-foreground" /> {m.title}
                  </p>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{m.description}</p>
                  <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> ± {m.durationMin ?? "-"} menit</span>
                    {prog?.completed && <span className="flex items-center gap-1 text-emerald-600"><CheckCircle2 className="h-3 w-3" /> Selesai</span>}
                    {prog && !prog.completed && <span>{prog.progress}%</span>}
                  </div>
                  {locked ? (
                    <p className="mt-3 rounded-lg bg-amber-100 px-3 py-2 text-xs text-amber-800">
                      {!simAllowed
                        ? "Tersedia setelah Anda berusia 17 tahun."
                        : "Modul terkunci untuk jenjang Anda."}
                    </p>
                  ) : (
                    <Link href={`/dashboard/murid/materi/${m.id}`} className="mt-3 block">
                      <Button size="sm" className="w-full">Buka Materi</Button>
                    </Link>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <h2 className="mt-8 flex items-center gap-2 text-lg font-semibold">
        <ClipboardList className="h-5 w-5 text-primary" /> Kuis Edukasi SIM
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {quizzes.length === 0 && (
          <p className="text-sm text-muted-foreground">Belum ada kuis SIM untuk sekolah Anda.</p>
        )}
        {quizzes.map((q) => {
          const last = q.attempts[0];
          const locked = !simAllowed;
          return (
            <Card key={q.id}>
              <CardContent className="pt-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{q.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{q.description}</p>
                  </div>
                  <Badge variant="secondary">SIM</Badge>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span>{q._count.questions} soal</span>
                  <span>•</span>
                  <span>Lulus ≥ {q.minScore}</span>
                  {last && (
                    <>
                      <span>•</span>
                      <span className={last.passed ? "text-emerald-600" : "text-amber-600"}>
                        Terakhir: {last.score ?? 0}/100 · {last.passed ? "Lulus" : "Belum lulus"}
                      </span>
                    </>
                  )}
                </div>
                {locked ? (
                  <p className="mt-3 rounded-lg bg-amber-100 px-3 py-2 text-xs text-amber-800">
                    Kuis SIM tersedia setelah Anda berusia 17 tahun.
                  </p>
                ) : (
                  <Link href={`/dashboard/murid/quiz/${q.id}`} className="mt-4 block">
                    <Button size="sm" className="w-full">{last ? "Kerjakan Ulang" : "Kerjakan Kuis"}</Button>
                  </Link>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
