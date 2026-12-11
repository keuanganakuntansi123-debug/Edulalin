import { notFound } from "next/navigation";
import Link from "next/link";
import { requireRole } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { getModuleForUser } from "@/lib/module-service";
import { fileUrl } from "@/lib/storage";
import { LEVEL_LABEL, contentLevelsForMurid } from "@/lib/constants";
import { SaveProgressForm } from "./save-progress";
import { PdfAutoReader } from "./pdf-auto-reader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ModuleThumbnail } from "@/components/dashboard/module-thumbnail";
import { ArrowLeft, Clock, FileText, Video, Link as LinkIcon } from "lucide-react";

export const instant = false;

export default async function ModuleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireRole("MURID");
  const mod = await getModuleForUser({
    moduleId: id,
    user: {
      id: user.id,
      role: user.role,
      schoolId: user.schoolId,
      educationLevel: user.educationLevel,
      classLevel: user.classLevel,
      birthDate: user.birthDate,
    },
  });

  if (!mod) notFound();

  const progress = await prisma.moduleProgress.findUnique({
    where: { moduleId_userId: { moduleId: mod.id, userId: user.id } },
  });

  const levels = contentLevelsForMurid(user.educationLevel);
  const attempts = await prisma.quiz.findMany({
    where: {
      moduleId: mod.id,
      status: "ACTIVE",
      deletedAt: null,
      kind: { in: ["PRE_TEST", "POST_TEST"] },
      educationLevel: { in: levels },
      OR: [
        { classLevel: null },
        ...(user.classLevel ? [{ classLevel: user.classLevel }] : []),
      ],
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
        where: { userId: user.id },
        orderBy: { startedAt: "desc" },
        select: { id: true, status: true, score: true, passed: true },
      },
    },
  });
  const preTest = attempts.find((q) => q.kind === "PRE_TEST") ?? null;
  const postTest = attempts.find((q) => q.kind === "POST_TEST") ?? null;
  const bestScore = (q: typeof preTest) => {
    if (!q) return null;
    const completed = q.attempts.filter((a) => a.status === "COMPLETED");
    if (!completed.length) return null;
    return completed.reduce((max, a) => Math.max(max, a.score ?? 0), 0);
  };
  const preScore = bestScore(preTest);
  const postScore = bestScore(postTest);

  const contentSource =
    mod.contentFileId && mod.contentFile
      ? fileUrl(mod.contentFile.storedName)
      : mod.contentUrl;

  const isPdf =
    mod.moduleType === "PDF" ||
    (mod.moduleType === "DOCUMENT" &&
      (mod.contentFile?.mimeType === "application/pdf" ||
        (!!contentSource && contentSource.toLowerCase().includes(".pdf"))));

  return (
    <div className="mx-auto max-w-4xl">
      <Link
        href="/dashboard/murid/materi"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" /> Kembali ke modul
      </Link>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">
          {LEVEL_LABEL[mod.educationLevel]}
        </Badge>
        {mod.schoolId == null && <Badge>Global</Badge>}
        {mod.status === "ACTIVE" && <Badge variant="success">Aktif</Badge>}
      </div>

      <div className="mt-4 grid gap-6 sm:grid-cols-[240px_1fr]">
        {mod.thumbnailFile ? (
          <ModuleThumbnail
            storedName={mod.thumbnailFile.storedName}
            mimeType={mod.thumbnailFile.mimeType}
            title={mod.title}
            className="aspect-3/4 w-full rounded-xl border border-border"
          />
        ) : null}
        <div>
          <h1 className="text-3xl font-extrabold">{mod.title}</h1>
          <p className="mt-2 text-muted-foreground">{mod.description}</p>

          <div className="mt-4 flex flex-wrap gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1"><Clock className="h-4 w-4" /> ± {mod.durationMin ?? "-"} menit</span>
            <span className="flex items-center gap-1">
              {mod.moduleType === "VIDEO" ? <Video className="h-4 w-4" /> : mod.moduleType === "LINK" ? <LinkIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
              Tipe: {mod.moduleType}
            </span>
            {mod.classLevel && <span>Kelas {mod.classLevel}</span>}
          </div>
        </div>
      </div>

      {/* Materi */}
      <Card className="mt-6">
        <CardContent className="pt-5">
          {contentSource ? (
            <div>
              {isPdf ? (
                <PdfAutoReader
                  moduleId={mod.id}
                  fileUrl={contentSource}
                  title={mod.title}
                  initialPage={progress?.lastPage ?? null}
                  initialProgress={progress?.progress ?? 0}
                  initialTotalPages={progress?.totalPages ?? null}
                />
              ) : mod.moduleType === "DOCUMENT" ? (
                <iframe
                  src={contentSource}
                  className="h-125 w-full rounded-lg border border-border"
                  title={mod.title}
                />
              ) : mod.moduleType === "VIDEO" ? (
                <video controls className="w-full rounded-lg border border-border" src={contentSource} />
              ) : (
                <a
                  href={contentSource}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  <LinkIcon className="h-4 w-4" /> Buka Tautan Materi
                </a>
              )}
            </div>
          ) : (
            <p className="text-muted-foreground">Konten materi belum tersedia.</p>
          )}
        </CardContent>
      </Card>

      {/* Progress */}
      <div className="mt-6 rounded-2xl border border-border bg-white p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-semibold">Progres Belajar Anda</p>
            <p className="text-sm text-muted-foreground">
              {isPdf
                ? progress?.completed
                  ? "Semua halaman sudah Anda buka. Modul selesai!"
                  : "Progres dihitung otomatis dari halaman yang Anda buka."
                : progress?.completed
                  ? "Modul selesai. Terima kasih sudah belajar!"
                  : "Tandai progres setelah membaca materi."}
            </p>
          </div>
          <span className="text-2xl font-bold">{progress?.progress ?? 0}%</span>
        </div>
        {isPdf ? null : (
          <SaveProgressForm moduleId={mod.id} currentProgress={progress?.progress ?? 0} />
        )}
      </div>

      {(preTest || postTest) && (
        <div className="mt-6 space-y-3">
          <div>
            <h2 className="text-lg font-semibold">Tes Kemampuan</h2>
            <p className="text-sm text-muted-foreground">
              Pre-Test dikerjakan sebelum mempelajari modul, Post-Test setelahnya. Bandingkan nilai untuk melihat kemajuan belajar.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TestCard
              title="Pre-Test"
              subtitle="Sebelum mempelajari modul"
              quiz={preTest}
              score={preScore}
            />
            <TestCard
              title="Post-Test"
              subtitle="Setelah mempelajari modul"
              quiz={postTest}
              score={postScore}
            />
          </div>
          {preScore != null && postScore != null && (
            <div
              className={`rounded-xl border p-4 text-sm ${
                postScore >= preScore
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              <p className="font-semibold">
                Kemajuan belajar: {postScore - preScore >= 0 ? "+" : ""}
                {postScore - preScore} poin
              </p>
              <p>
                Nilai Pre-Test {preScore}/100 → Post-Test {postScore}/100.{" "}
                {postScore >= preScore
                  ? "Pemahaman Anda meningkat setelah belajar modul."
                  : "Ayo pelajari kembali materi untuk meningkatkan pemahaman."}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TestCard({
  title,
  subtitle,
  quiz,
  score,
}: {
  title: string;
  subtitle: string;
  quiz: { id: string; title: string; minScore: number; _count: { questions: number } } | null;
  score: number | null;
}) {
  if (!quiz) {
    return (
      <Card>
        <CardContent className="pt-5">
          <p className="font-semibold">{title}</p>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
          <p className="mt-3 text-sm text-muted-foreground">Belum tersedia untuk modul ini.</p>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-semibold">{title}</p>
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          </div>
          {score != null && (
            <span className="rounded-lg bg-primary/10 px-2.5 py-1 text-sm font-bold text-primary">
              {score}/100
            </span>
          )}
        </div>
        <p className="mt-3 line-clamp-1 text-sm text-muted-foreground">{quiz.title}</p>
        <p className="text-xs text-muted-foreground">
          {quiz._count.questions} soal • lulus ≥ {quiz.minScore}
        </p>
        <Link href={`/dashboard/murid/quiz/${quiz.id}`} className="mt-3 block">
          <Button className="w-full" size="sm">
            {score != null ? "Kerjakan Ulang" : `Mulai ${title}`}
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}
