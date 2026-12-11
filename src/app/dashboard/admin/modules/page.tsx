import { requireRole } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { levelDisplayLabel, DISPLAY_CATEGORIES, DISPLAY_CATEGORY_LABEL, categoryOf } from "@/lib/constants";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ModuleForm } from "./module-form";
import { createModule, toggleModuleStatus, archiveModule, restoreModule } from "@/app/actions/admin-actions";
import { fileUrl } from "@/lib/storage";
import Link from "next/link";
import { Archive, IdCard, RotateCcw } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";

export const instant = false;

async function toggleModuleAction(id: string) {
  "use server";
  await toggleModuleStatus(id);
}

async function archiveModuleAction(id: string) {
  "use server";
  return archiveModule(id);
}

async function restoreModuleAction(id: string) {
  "use server";
  return restoreModule(id);
}

export default async function AdminModulesPage() {
  await requireRole("ADMIN");

  const [modules, archivedModules, schools] = await Promise.all([
    prisma.module.findMany({
      where: { deletedAt: null },
      orderBy: [{ order: "asc" }, { createdAt: "desc" }],
      include: {
        school: { select: { name: true } },
        _count: { select: { progresses: true, quizzes: true } },
        moduleToSchools: { include: { school: { select: { name: true } } } },
        contentFile: { select: { originalName: true, mimeType: true, size: true, storedName: true } },
      },
    }),
    prisma.module.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
      include: {
        school: { select: { name: true } },
        _count: { select: { progresses: true, quizzes: true } },
        moduleToSchools: { include: { school: { select: { name: true } } } },
        contentFile: { select: { originalName: true, mimeType: true, size: true, storedName: true } },
      },
    }),
    prisma.school.findMany({
      where: { status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, educationLevel: true },
    }),
  ]);
  const byCategory = DISPLAY_CATEGORIES.map((c) => ({
    category: c,
    label: DISPLAY_CATEGORY_LABEL[c],
    modules: modules.filter((m) => categoryOf(m.educationLevel) === c),
    archived: archivedModules.filter((m) => categoryOf(m.educationLevel) === c),
  }));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Kelola Modul</h1>
          <p className="text-muted-foreground">Tambahkan, ubah, atau arsipkan materi belajar.</p>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Daftar modul */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex flex-wrap gap-2">
            {byCategory.map(({ category, label, modules: ms, archived }) => (
              <details key={category} className="w-full" open={ms.length > 0 || archived.length > 0}>
                <summary className="flex cursor-pointer select-none items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:border-primary/50">
                  <span className="flex items-center gap-2">
                    Kategori {label}
                    <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                      {ms.length}
                    </span>
                    {archived.length > 0 && (
                      <Badge variant="outline" className="gap-1">
                        <Archive className="h-3 w-3" /> {archived.length} arsip
                      </Badge>
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground">klik untuk buka/tutup</span>
                </summary>
                <div className="mt-3 space-y-3">
                  {ms.map((m) => (
                    <Card key={m.id}>
                      <CardContent className="pt-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-semibold">{m.title}</h3>
                              {m.educationLevel !== "SIM" && (
                                <Badge variant="secondary">{levelDisplayLabel(m.educationLevel)}</Badge>
                              )}
                              {m.educationLevel === "SIM" && (
                                <Badge className="bg-sky-100 text-sky-700">
                                  <IdCard className="mr-1 h-3 w-3" /> SIM
                                </Badge>
                              )}
                              <Badge variant="outline">{m.classLevel ? `Kelas ${m.classLevel}` : "Semua Kelas"}</Badge>
                              {m.moduleToSchools.length > 0 ? (
                                <Badge variant="warning">{m.moduleToSchools.length} sekolah</Badge>
                              ) : m.school ? (
                                <Badge variant="warning">{m.school.name}</Badge>
                              ) : (
                                <Badge variant="outline">Global</Badge>
                              )}
                              {m.status === "ACTIVE" ? (
                                <Badge variant="success">Aktif</Badge>
                              ) : (
                                <Badge variant="secondary">Nonaktif</Badge>
                              )}
                            </div>
                            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{m.description}</p>
                            {m.moduleToSchools.length > 0 && (
                              <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                                Tujuan: {m.moduleToSchools.map((s) => s.school.name).join(", ")}
                              </p>
                            )}
                            <p className="mt-2 text-xs text-muted-foreground">
                              {m.moduleType}
                              {m.contentFile ? ` • ${m.contentFile.originalName}` : ""}
                              {" • "}
                              {m.durationMin ? `± ${m.durationMin} menit` : "-"} • {m._count.progresses} dibaca • {m._count.quizzes} kuis
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-wrap gap-2">
                            {m.contentFile ? (
                              <a href={fileUrl(m.contentFile.storedName)} target="_blank" rel="noopener noreferrer">
                                <Button size="sm" variant="outline">Pratinjau</Button>
                              </a>
                            ) : m.contentUrl ? (
                              <a href={m.contentUrl} target="_blank" rel="noopener noreferrer">
                                <Button size="sm" variant="outline">Pratinjau</Button>
                              </a>
                            ) : null}
                            <Link href={`/dashboard/admin/modules/${m.id}`}>
                              <Button size="sm" variant="outline">Edit</Button>
                            </Link>
                            <ActionForm
                              action={toggleModuleAction.bind(null, m.id)}
                              successMessage={
                                m.status === "ACTIVE"
                                  ? "Modul berhasil dinonaktifkan"
                                  : "Modul berhasil diaktifkan"
                              }
                            >
                              <Button type="submit" size="sm" variant="outline">
                                {m.status === "ACTIVE" ? "Nonaktifkan" : "Aktifkan"}
                              </Button>
                            </ActionForm>
                            <ActionForm
                              action={archiveModuleAction.bind(null, m.id)}
                              successMessage="Modul berhasil diarsipkan"
                              confirmMessage={`Arsipkan modul "${m.title}"? Modul tidak akan tampil lagi bagi murid.`}
                            >
                              <Button type="submit" size="sm" variant="ghost" className="text-red-600">
                                Arsipkan
                              </Button>
                            </ActionForm>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                  {ms.length === 0 && (
                    <Card>
                      <CardContent className="pt-6 text-center text-muted-foreground">
                        Belum ada modul aktif pada kategori {label}.
                      </CardContent>
                    </Card>
                  )}
                  <details className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-3">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold">
                      <span className="flex items-center gap-2">
                        <Archive className="h-4 w-4 text-muted-foreground" /> Arsip kategori {label}
                      </span>
                      <Badge variant="secondary">{archived.length}</Badge>
                    </summary>
                    <div className="mt-3 space-y-3">
                      {archived.map((m) => (
                        <Card key={m.id}>
                          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-semibold">{m.title}</h3>
                                <Badge variant="secondary">{levelDisplayLabel(m.educationLevel)}</Badge>
                                <Badge variant="outline">Diarsipkan</Badge>
                              </div>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {m.moduleType} • {m._count.progresses} progres tersimpan • {m._count.quizzes} kuis
                                {m.deletedAt ? ` • ${m.deletedAt.toLocaleDateString("id-ID")}` : ""}
                              </p>
                            </div>
                            <ActionForm
                              action={restoreModuleAction.bind(null, m.id)}
                              successMessage="Modul berhasil dipulihkan dan diaktifkan kembali"
                              confirmMessage={`Pulihkan modul "${m.title}"? Modul akan kembali tersedia bagi pengguna yang sesuai.`}
                            >
                              <Button type="submit" size="sm" variant="outline">
                                <RotateCcw className="mr-1 h-4 w-4" /> Pulihkan
                              </Button>
                            </ActionForm>
                          </CardContent>
                        </Card>
                      ))}
                      {archived.length === 0 && (
                        <p className="py-4 text-center text-sm text-muted-foreground">
                          Belum ada modul yang diarsipkan pada kategori {label}.
                        </p>
                      )}
                    </div>
                  </details>
                </div>
              </details>
            ))}
          </div>
        </div>

        {/* Form tambah */}
        <div>
          <Card>
            <CardHeader>
              <CardTitle>Tambah Modul</CardTitle>
            </CardHeader>
            <CardContent>
              <ModuleForm
                schools={schools.map((s) => ({
                  id: s.id,
                  name: s.name,
                  educationLevel: s.educationLevel,
                }))}
                action={createModule}
              />
            </CardContent>
          </Card>
          <Link href="/dashboard/admin/reports" className="mt-4 block text-sm text-primary hover:underline">
            Lihat laporan modul →
          </Link>
        </div>
      </div>
    </div>
  );
}
