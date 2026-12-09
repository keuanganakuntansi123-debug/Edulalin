import Link from "next/link";
import { requireRole } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { LEVEL_LABEL } from "@/lib/constants";
import { listModulesForGuru } from "@/lib/module-service";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ModuleThumbnail } from "@/components/dashboard/module-thumbnail";
import { IdCard, BookOpen, ClipboardList, Video, Link as LinkIcon, FileText } from "lucide-react";

export const instant = false;

const TYPE_ICON = { PDF: FileText, VIDEO: Video, LINK: LinkIcon, DOCUMENT: BookOpen };

/**
 * Halaman Edukasi SIM untuk GURU (mode baca).
 * Menampilkan modul & kuis SIM yang tersedia untuk sekolah guru.
 */
export default async function GuruSimPage() {
  const user = await requireRole("GURU");

  const [modules, quizzes] = await Promise.all([
    listModulesForGuru({
      schoolId: user.schoolId,
      educationLevel: user.school?.educationLevel ?? null,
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
        module: { select: { title: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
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
            Modul & kuis persiapan SIM (Selamat Indonesia Mengemudi) untuk sekolah Anda.
          </p>
        </div>
      </div>

      <h2 className="mt-8 flex items-center gap-2 text-lg font-semibold">
        <BookOpen className="h-5 w-5 text-primary" /> Modul SIM
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {simModules.length === 0 && (
          <p className="text-sm text-muted-foreground">Belum ada modul SIM untuk sekolah Anda.</p>
        )}
        {simModules.map((m) => {
          const Icon = TYPE_ICON[m.moduleType];
          return (
            <Card key={m.id}>
              <CardContent className="p-0">
                <div className="relative aspect-video w-full overflow-hidden rounded-t-xl bg-slate-100">
                  <ModuleThumbnail
                    storedName={m.thumbnailFile?.storedName}
                    mimeType={m.thumbnailFile?.mimeType}
                    title={m.title}
                    className="h-full w-full"
                  />
                  <div className="absolute left-2 top-2">
                    <Badge variant="secondary">{LEVEL_LABEL[m.educationLevel]}</Badge>
                  </div>
                </div>
                <div className="p-4">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Icon className="h-4 w-4 text-muted-foreground" /> {m.title}
                  </p>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{m.description}</p>
                  <Link href={`/dashboard/guru/modules/${m.id}`} className="mt-3 block">
                    <Button size="sm" variant="outline" className="w-full">Baca Modul</Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <h2 className="mt-8 flex items-center gap-2 text-lg font-semibold">
        <ClipboardList className="h-5 w-5 text-primary" /> Kuis SIM
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {quizzes.length === 0 && (
          <p className="text-sm text-muted-foreground">Belum ada kuis SIM untuk sekolah Anda.</p>
        )}
        {quizzes.map((q) => (
          <Card key={q.id}>
            <CardContent className="pt-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{q.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{q.description}</p>
                </div>
                <Badge variant="secondary">SIM</Badge>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {q._count.questions} soal • lulus ≥ {q.minScore}
                {q.module ? ` • Modul: ${q.module.title}` : ""}
              </p>
              <Link href="/dashboard/guru/quiz" className="mt-3 block">
                <Button size="sm" variant="outline" className="w-full">Lihat Hasil Kuis</Button>
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
