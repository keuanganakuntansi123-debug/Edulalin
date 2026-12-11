import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ModuleThumbnail } from "@/components/dashboard/module-thumbnail";
import { Eye, FileText, Video, Link as LinkIcon, BookOpen, Building2, School as SchoolIcon } from "lucide-react";
import { LEVEL_LABEL, levelDisplayLabel, classOptionsForLevel } from "@/lib/constants";
import { groupModulesByLevelThenSchool, listMonitorModules } from "@/lib/monitor-service";
import type { MonitorScope } from "@/lib/region-scope";
import { MonitorFilters } from "@/components/monitor/monitor-filters";
import { MonitorEmpty } from "@/components/monitor/monitor-empty";

const TYPE_ICON = { PDF: FileText, VIDEO: Video, LINK: LinkIcon, DOCUMENT: BookOpen };

/**
 * Kelola Modul (pemantauan): hanya modul pembelajaran yang diberikan Admin
 * ke sekolah dalam cakupan. Tidak ada konten Berita & Edukasi di sini.
 * Tersedia pencarian, filter jenjang/sekolah, dan pengelompokan
 * Jenjang → Sekolah agar setiap sekolah dibaca terpisah.
 */
export async function MonitorModuleCatalog({
  scope,
  basePath,
  searchParams,
}: {
  scope: MonitorScope;
  basePath: string;
  searchParams: { level?: string; schoolId?: string; q?: string; classLevel?: string };
}) {
  const level = searchParams.level ?? "all";
  const modules = await listMonitorModules(scope, {
    level,
    schoolId: searchParams.schoolId,
    q: (searchParams.q ?? "").trim(),
  }).then((items) => searchParams.classLevel && searchParams.classLevel !== "all"
    ? items.filter((m) => !m.classLevel || m.classLevel === searchParams.classLevel)
    : items);
  const groups = groupModulesByLevelThenSchool(modules);
  const totalReads = modules.reduce((a, m) => a + m._count.progresses, 0);

  const schools = [...new Map(
    modules
      .flatMap((m) => (m.school ? [{ id: m.school.id, name: m.school.name }] : m.moduleToSchools.map((t) => ({ id: t.school.id, name: t.school.name }))))
      .map((s) => [s.id, s])
  ).values()].sort((a, b) => a.name.localeCompare(b.name));

  const levels = (["SD", "SMP", "SMA", "SMK"] as const).map((l) => ({
    value: l,
    label: levelDisplayLabel(l),
  }));

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Kelola Modul</h1>
          <p className="mt-1 text-muted-foreground">
            Modul pembelajaran yang diberikan Admin ke sekolah Anda ({modules.length} modul •{" "}
            {totalReads} pembacaan) — {scope.label}.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-muted-foreground">
          <Eye className="h-3.5 w-3.5" /> Hanya baca
        </span>
      </div>

      <div className="mt-4">
        <MonitorFilters
          level={level}
          levels={levels}
          schoolId={searchParams.schoolId}
          schools={schools}
          classLevel={searchParams.classLevel}
          classLevels={level !== "all"
            ? classOptionsForLevel(level).map((kelas) => ({ value: kelas, label: `Kelas ${kelas}` }))
            : []}
          q={searchParams.q}
          placeholder="Cari judul modul..."
        />
      </div>

      {groups.length === 0 ? (
        <MonitorEmpty message="Belum ada modul pembelajaran untuk sekolah dalam cakupan Anda." />
      ) : (
        <div className="mt-6 space-y-8">
          {groups.map((group) => (
            <section key={group.level}>
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-bold">Jenjang {group.levelLabel}</h2>
                <Badge variant="outline">{group.moduleCount} modul</Badge>
              </div>

              <div className="mt-4 space-y-6">
                {group.schools.map((school) => (
                  <div key={school.schoolId ?? "global"}>
                    <div className="mb-3 flex flex-wrap items-center gap-2 border-l-4 border-primary/60 pl-3">
                      <Building2 className="h-4 w-4 text-primary" />
                      <p className="font-semibold">{school.schoolName}</p>
                      <span className="text-xs text-muted-foreground">
                        {school.modules.length} modul
                      </span>
                      {school.schoolId === null && (
                        <Badge variant="outline" className="text-xs">
                          <SchoolIcon className="mr-1 h-3 w-3" /> Semua sekolah
                        </Badge>
                      )}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {school.modules.map((m) => {
                        const Icon = TYPE_ICON[m.moduleType];
                        return (
                          <Link key={`${school.schoolId ?? "global"}-${m.id}`} href={`${basePath}/modul/${m.id}`}>
                            <Card className="h-full transition-shadow hover:shadow-md">
                              <CardContent className="p-0">
                                <div className="relative aspect-video w-full overflow-hidden rounded-t-xl bg-slate-100">
                                  <ModuleThumbnail
                                    storedName={m.thumbnailFile?.storedName}
                                    mimeType={m.thumbnailFile?.mimeType}
                                    title={m.title}
                                    className="h-full w-full"
                                  />
                                  <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
                                    <Badge variant="secondary">{LEVEL_LABEL[m.educationLevel]}</Badge>
                                  </div>
                                </div>
                                <div className="p-5">
                                  <div className="flex items-start justify-between gap-2">
                                    <h3 className="font-semibold line-clamp-1">{m.title}</h3>
                                    <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                                  </div>
                                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                                    {m.description}
                                  </p>
                                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                    {m.classLevel && <span>Kelas {m.classLevel}</span>}
                                    {m.durationMin && <span>± {m.durationMin} menit</span>}
                                  </div>
                                  <p className="mt-2 text-xs text-muted-foreground">
                                    {m._count.progresses} pembacaan • {m._count.quizzes} kuis terkait
                                  </p>
                                </div>
                              </CardContent>
                            </Card>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
