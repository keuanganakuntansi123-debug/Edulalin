import { requireRole } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { IdCard, BookOpen, ClipboardList, FileText, Video, Link as LinkIcon } from "lucide-react";

export const instant = false;

const TYPE_ICON = { PDF: FileText, VIDEO: Video, LINK: LinkIcon, DOCUMENT: BookOpen };

/**
 * Modul & Kuis Edukasi SIM (Selamat Indonesia Mengemudi).
 * Dipisahkan dari katalog umum agar Admin mudah mengelola seluruh konten
 * khusus SIM dalam satu tempat. Data TIDAK diduplikasi — halaman ini menampilkan
 * konten berjenjang `SIM` yang dikelola lewat menu Modul & Kuis biasa.
 */
export default async function AdminSimPage() {
  await requireRole("ADMIN");

  const [modules, quizzes] = await Promise.all([
    prisma.module.findMany({
      where: { educationLevel: "SIM", deletedAt: null },
      orderBy: [{ order: "asc" }, { createdAt: "desc" }],
      include: {
        school: { select: { name: true } },
        _count: { select: { progresses: true, quizzes: true } },
        moduleToSchools: { include: { school: { select: { name: true } } } },
      },
    }),
    prisma.quiz.findMany({
      where: { educationLevel: "SIM", deletedAt: null },
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { questions: true } },
        module: { select: { title: true } },
        quizToSchools: { include: { school: { select: { name: true } } } },
      },
    }),
  ]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <IdCard className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Edukasi SIM</h1>
          <p className="text-muted-foreground">
            Modul & kuis persiapan SIM (Selamat Indonesia Mengemudi) untuk pelajar SMA/SMK usia 17+.
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <p className="text-2xl font-bold">{modules.length}</p>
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
            <p className="text-2xl font-bold">
              {quizzes.filter((q) => q.status === "ACTIVE").length}
            </p>
            <p className="text-sm text-muted-foreground">Kuis SIM Aktif</p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" /> Modul SIM
            </CardTitle>
            <Link href="/dashboard/admin/modules">
              <Button size="sm" variant="outline">Kelola Modul</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {modules.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Belum ada modul SIM. Buat modul berjenjang SIM di menu Kelola Modul.
              </p>
            )}
            {modules.map((m) => {
              const Icon = TYPE_ICON[m.moduleType];
              return (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate font-medium">
                      <Icon className="h-4 w-4 text-muted-foreground" /> {m.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {m._count.quizzes} kuis • {m._count.progresses} pembaca
                      {m.moduleToSchools.length > 0
                        ? ` • ${m.moduleToSchools.length} sekolah`
                        : m.school
                          ? ` • ${m.school.name}`
                          : " • Global"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">SIM</Badge>
                    <Badge variant={m.status === "ACTIVE" ? "success" : "secondary"}>
                      {m.status === "ACTIVE" ? "Aktif" : "Nonaktif"}
                    </Badge>
                    <Link href={`/dashboard/admin/modules/${m.id}`}>
                      <Button size="sm" variant="ghost">Edit</Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-primary" /> Kuis SIM
            </CardTitle>
            <Link href="/dashboard/admin/quizzes">
              <Button size="sm" variant="outline">Kelola Kuis</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {quizzes.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Belum ada kuis SIM. Buat kuis berjenjang SIM di menu Kelola Kuis.
              </p>
            )}
            {quizzes.map((q) => (
              <div key={q.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{q.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {q._count.questions} soal • lulus ≥ {q.minScore}
                    {q.module ? ` • Modul: ${q.module.title}` : ""}
                    {q.quizToSchools.length > 0 ? ` • ${q.quizToSchools.length} sekolah` : " • Global"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {q.kind !== "GENERAL" && (
                    <Badge variant="outline">{q.kind === "PRE_TEST" ? "Pre-Test" : "Post-Test"}</Badge>
                  )}
                  <Badge variant={q.status === "ACTIVE" ? "success" : q.status === "DRAFT" ? "warning" : "secondary"}>
                    {q.status === "ACTIVE" ? "Aktif" : q.status === "DRAFT" ? "Draft" : "Nonaktif"}
                  </Badge>
                  <Link href={`/dashboard/admin/quizzes/${q.id}`}>
                    <Button size="sm" variant="ghost">Kelola</Button>
                  </Link>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
