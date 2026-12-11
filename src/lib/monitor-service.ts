import { prisma } from "@/lib/prisma";
import { levelDisplayLabel } from "@/lib/constants";
import type { Prisma } from "@/generated/prisma/client";
import type { MonitorScope } from "@/lib/region-scope";

/**
 * Service pemantauan bersama untuk aktor POLISI, RW, dan KELURAHAN.
 * Semua fungsi menerima `MonitorScope` sehingga cakupan data (seluruh
 * sekolah / per RW / per kelurahan) diterapkan konsisten di setiap halaman
 * dan tidak pernah tercampur antar wilayah.
 */

export function schoolIdList(scope: MonitorScope): string[] {
  return scope.schoolWhere?.id?.in ?? [];
}

/** Filter sekolah dalam cakupan (dipakai di semua query pemantauan). */
export function schoolFilter(scope: MonitorScope): Prisma.SchoolWhereInput {
  return {
    deletedAt: null,
    status: "ACTIVE",
    ...(scope.schoolWhere?.id ? { id: { in: scope.schoolWhere.id.in ?? [] } } : {}),
  };
}

/**
 * Filter cakupan wilayah untuk pengguna (murid/guru).
 *
 * Dasar pemantauan adalah DOMISILI: murid/guru terpantau oleh RW/Kelurahan
 * bila RW/Kelurahan domisilinya berada di wilayah tersebut. Lokasi sekolah
 * hanya dipakai sebagai cadangan (fallback) untuk pengguna yang belum mengisi
 * domisili, agar data lama tidak hilang dari pemantauan.
 *
 * `null` berarti cakupan global (mis. Polisi).
 */
function regionScopeClause(scope: MonitorScope): Prisma.UserWhereInput | null {
  if (!scope.schoolWhere?.id) return null;

  const schoolIds = scope.schoolWhere.id.in ?? [];
  const clauses: Prisma.UserWhereInput[] = [];

  if (scope.role === "KELURAHAN") {
    if (scope.kelurahanIds.length > 0) {
      clauses.push({ kelurahanId: { in: scope.kelurahanIds } });
    }
    // Fallback: domisili belum diisi → pakai lokasi sekolah.
    clauses.push({ AND: [{ kelurahanId: null }, { schoolId: { in: schoolIds } }] });
  } else {
    if (scope.rwIds.length > 0) {
      clauses.push({ rwId: { in: scope.rwIds } });
    }
    // Fallback: domisili belum diisi → pakai lokasi sekolah.
    clauses.push({ AND: [{ rwId: null }, { schoolId: { in: schoolIds } }] });
  }

  return { OR: clauses };
}

/** Filter murid dalam cakupan sekolah DAN/ATAU wilayah domisili. */
export function muridFilter(scope: MonitorScope): Prisma.UserWhereInput {
  const region = regionScopeClause(scope);
  return {
    role: "MURID",
    deletedAt: null,
    ...(region ?? { schoolId: { not: null } }),
  };
}

/** Filter guru dalam cakupan sekolah DAN/ATAU wilayah domisili. */
export function guruFilter(scope: MonitorScope): Prisma.UserWhereInput {
  const region = regionScopeClause(scope);
  return {
    role: "GURU",
    deletedAt: null,
    ...(region ?? { schoolId: { not: null } }),
  };
}

/** Filter pengerjaan kuis murid dalam cakupan. */
export function attemptFilter(scope: MonitorScope): Prisma.QuizAttemptWhereInput {
  const region = regionScopeClause(scope);
  return {
    status: "COMPLETED",
    user: {
      role: "MURID",
      ...(region ?? {}),
    },
  };
}

export type MonitorSummary = {
  sekolah: number;
  murid: number;
  guru: number;
  modul: number;
  kuis: number;
  pengerjaan: number;
  rataRata: number | null;
  kelulusan: number;
};

/** Ringkasan angka dashboard pemantauan. */
export async function getMonitorSummary(scope: MonitorScope): Promise<MonitorSummary> {
  const [sekolah, murid, guru, pengerjaan, agg, lulus] = await Promise.all([
    prisma.school.count({ where: schoolFilter(scope) }),
    prisma.user.count({ where: muridFilter(scope) }),
    prisma.user.count({ where: guruFilter(scope) }),
    prisma.quizAttempt.count({ where: attemptFilter(scope) }),
    prisma.quizAttempt.aggregate({ _avg: { score: true }, where: attemptFilter(scope) }),
    prisma.quizAttempt.count({ where: { ...attemptFilter(scope), passed: true } }),
  ]);

  const ids = schoolIdList(scope);
  const moduleScope: Prisma.ModuleWhereInput = {
    deletedAt: null,
    status: "ACTIVE",
    ...(scope.schoolWhere?.id
      ? {
          OR: [
            { schoolId: { in: ids } },
            { moduleToSchools: { some: { schoolId: { in: ids } } } },
          ],
        }
      : {}),
  };
  const quizScopeWhere: Prisma.QuizWhereInput = {
    deletedAt: null,
    status: "ACTIVE",
    ...(scope.schoolWhere?.id
      ? {
          OR: [
            { schoolId: { in: ids } },
            { quizToSchools: { some: { schoolId: { in: ids } } } },
          ],
        }
      : {}),
  };
  const [modul, kuis] = await Promise.all([
    prisma.module.count({ where: moduleScope }),
    prisma.quiz.count({ where: quizScopeWhere }),
  ]);

  return {
    sekolah,
    murid,
    guru,
    modul,
    kuis,
    pengerjaan,
    rataRata: agg._avg.score != null ? Math.round(agg._avg.score) : null,
    kelulusan: pengerjaan ? Math.round((lulus / pengerjaan) * 100) : 0,
  };
}

/** Daftar sekolah dalam cakupan beserta jumlah murid/guru. */
export async function listMonitorSchools(scope: MonitorScope) {
  const schools = await prisma.school.findMany({
    where: schoolFilter(scope),
    orderBy: [{ educationLevel: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      educationLevel: true,
      city: true,
      province: true,
      logoUrl: true,
      logoEmbedded: true,
      kelurahan: { select: { id: true, name: true } },
      rw: { select: { id: true, number: true, name: true } },
      _count: {
        select: {
          users: { where: { role: "MURID", deletedAt: null } },
        },
      },
    },
  });
  return schools;
}

/** Daftar murid dalam cakupan, lengkap dengan identitas & sekolah. */
export async function listMonitorMurid(scope: MonitorScope) {
  return prisma.user.findMany({
    where: muridFilter(scope),
    orderBy: [{ school: { name: "asc" } }, { name: "asc" }],
    take: 500,
    select: {
      id: true,
      name: true,
      email: true,
      classLevel: true,
      major: true,
      educationLevel: true,
      createdAt: true,
      rt: true,
      rw: { select: { number: true, name: true } },
      kelurahan: { select: { name: true } },
      school: {
        select: {
          id: true,
          name: true,
          educationLevel: true,
          kelurahan: { select: { name: true } },
          rw: { select: { name: true } },
        },
      },
    },
  });
}

/** Modul yang diberikan admin, dikelompokkan per jenjang lalu per sekolah. */
export async function listMonitorModules(
  scope: MonitorScope,
  filters?: { level?: string; schoolId?: string; q?: string }
) {
  const ids = schoolIdList(scope);
  const { level, schoolId, q } = filters ?? {};
  const modules = await prisma.module.findMany({
    where: {
      deletedAt: null,
      status: "ACTIVE",
      ...(level && level !== "all" && level !== "SIM"
        ? { educationLevel: level as "SD" | "SMP" | "SMA" | "SMK" }
        : level === "SIM"
          ? { educationLevel: "SIM" }
          : {}),
      ...(q ? { title: { contains: q, mode: "insensitive" } } : {}),
      ...(scope.schoolWhere?.id
        ? {
            OR: schoolId && schoolId !== "all"
              ? [
                  { schoolId },
                  { moduleToSchools: { some: { schoolId } } },
                  { schoolId: null, moduleToSchools: { none: {} } },
                ]
              : [
                  { schoolId: { in: ids } },
                  { moduleToSchools: { some: { schoolId: { in: ids } } } },
                  // Modul global (tanpa target sekolah) tetap berlaku untuk semua jenjang.
                  { schoolId: null, moduleToSchools: { none: {} } },
                ],
          }
        : {}),
    },
    orderBy: [{ order: "asc" }, { createdAt: "desc" }],
    include: {
      thumbnailFile: { select: { storedName: true, mimeType: true } },
      school: { select: { id: true, name: true, educationLevel: true } },
      moduleToSchools: {
        select: { school: { select: { id: true, name: true, educationLevel: true } } },
      },
      _count: { select: { progresses: true, quizzes: true } },
    },
  });

  // Buang modul global jika tidak ada satu pun sekolah dalam cakupan yang
  // memiliki jenjang yang sama (menjaga data antar wilayah tetap relevan).
  const scopedSchools = await prisma.school.findMany({
    where: schoolFilter(scope),
    select: { educationLevel: true },
  });
  const levels = new Set(scopedSchools.map((s) => s.educationLevel));
  return modules.filter((m) => m.schoolId != null || m.moduleToSchools.length > 0 || levels.has(m.educationLevel));
}

export type MonitorModule = Awaited<ReturnType<typeof listMonitorModules>>[number];

/**
 * Ambil satu modul untuk dibaca aktor pemantau (read-only).
 * Ditolak bila modul bukan milik/ditujukan ke sekolah dalam cakupan.
 */
export async function getMonitorModule(scope: MonitorScope, moduleId: string) {
  const mod = await prisma.module.findFirst({
    where: { id: moduleId, deletedAt: null, status: "ACTIVE" },
    include: {
      moduleToSchools: { select: { schoolId: true } },
      contentFile: { select: { storedName: true, originalName: true, mimeType: true } },
      thumbnailFile: { select: { storedName: true, mimeType: true } },
      school: { select: { id: true, name: true } },
    },
  });
  if (!mod) return null;
  if (scope.schoolWhere?.id == null) return mod;

  const ids = schoolIdList(scope);
  const owned = mod.schoolId != null && ids.includes(mod.schoolId);
  const targeted = mod.moduleToSchools.some((t) => ids.includes(t.schoolId));
  const global = mod.schoolId == null && mod.moduleToSchools.length === 0;
  return owned || targeted || global ? mod : null;
}

/**
 * Ambil satu pengerjaan kuis murid dalam cakupan pemantauan.
 * Aktor di luar wilayah akan mendapat null (404) — tidak ada kebocoran data.
 */
export async function getMonitorAttempt(scope: MonitorScope, attemptId: string) {
  const attempt = await prisma.quizAttempt.findUnique({
    where: { id: attemptId },
    include: {
      user: {
        select: {
          name: true,
          classLevel: true,
          major: true,
          schoolId: true,
          rwId: true,
          kelurahanId: true,
          school: { select: { name: true, educationLevel: true } },
        },
      },
      quiz: { select: { title: true, minScore: true, educationLevel: true } },
      answers: true,
    },
  });
  if (!attempt || attempt.status !== "COMPLETED") return null;
  if (scope.schoolWhere?.id) {
    const schoolIds = schoolIdList(scope);
    const inRw = attempt.user.rwId != null && scope.rwIds.includes(attempt.user.rwId);
    const inKelurahan =
      attempt.user.kelurahanId != null &&
      scope.kelurahanIds.includes(attempt.user.kelurahanId);
    // Fallback hanya berlaku bila domisili murid belum diisi.
    const hasDomisili = attempt.user.rwId != null || attempt.user.kelurahanId != null;
    const fallbackSchool =
      !hasDomisili &&
      attempt.user.schoolId != null &&
      schoolIds.includes(attempt.user.schoolId);
    const allowed =
      scope.role === "KELURAHAN" ? inKelurahan || fallbackSchool : inRw || fallbackSchool;
    if (!allowed) return null;
  }
  return attempt;
}

/** Kelompokkan modul per jenjang (SD/SMP/SMA/SMK) lalu per sekolah. */
export function groupModulesByLevelThenSchool(modules: MonitorModule[]) {
  const byLevel = new Map<
    string,
    Map<string, { schoolId: string | null; schoolName: string; modules: MonitorModule[] }>
  >();

  for (const m of modules) {
    const level = m.educationLevel;
    if (!byLevel.has(level)) byLevel.set(level, new Map());
    const schools = byLevel.get(level)!;

    const targets =
      m.school != null
        ? [{ id: m.school.id, name: m.school.name }]
        : m.moduleToSchools.length > 0
          ? m.moduleToSchools.map((t) => ({ id: t.school.id, name: t.school.name }))
          : [{ id: null, name: "Semua Sekolah" }];

    for (const t of targets) {
      const key = t.id ?? "__global__";
      if (!schools.has(key)) {
        schools.set(key, { schoolId: t.id, schoolName: t.name, modules: [] });
      }
      schools.get(key)!.modules.push(m);
    }
  }

  const levelOrder = ["SD", "SMP", "SMA", "SMK", "SIM"];
  return [...byLevel.entries()]
    .sort((a, b) => levelOrder.indexOf(a[0]) - levelOrder.indexOf(b[0]))
    .map(([level, schools]) => ({
      level,
      levelLabel: levelDisplayLabel(level),
      schools: [...schools.values()].sort((a, b) =>
        a.schoolId === null ? -1 : b.schoolId === null ? 1 : a.schoolName.localeCompare(b.schoolName)
      ),
      moduleCount: new Set(schools.values().flatMap((s) => s.modules.map((m) => m.id))).size,
    }));
}

/** Filter tambahan untuk kuis murid: pencarian nama, status, dan sekolah. */
export function buildAttemptWhere(
  scope: MonitorScope,
  params: { schoolId?: string; q?: string; status?: string; classLevel?: string }
): Prisma.QuizAttemptWhereInput {
  const { schoolId, q, status, classLevel } = params;
  const ids = schoolIdList(scope);
  const restricted = scope.schoolWhere?.id != null;
  const schoolIds = restricted
    ? schoolId && schoolId !== "all" && ids.includes(schoolId)
      ? [schoolId]
      : ids
    : schoolId && schoolId !== "all"
      ? [schoolId]
      : undefined;

  return {
    status: "COMPLETED",
    user: {
      role: "MURID",
      ...(schoolIds ? { schoolId: { in: schoolIds } } : {}),
      ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
      ...(classLevel && classLevel !== "all" ? { classLevel } : {}),
    },
    ...(status === "lulus" ? { passed: true } : status === "belum" ? { passed: false } : {}),
  };
}

/** Statistik agregat per sekolah dalam cakupan. */
export async function getMonitorStats(scope: MonitorScope) {
  const schools = await prisma.school.findMany({
    where: schoolFilter(scope),
    orderBy: { name: "asc" },
    include: {
      _count: { select: { users: { where: { role: "MURID", deletedAt: null } } } },
      users: {
        where: { role: "MURID", deletedAt: null },
        select: {
          quizAttempts: {
            where: { status: "COMPLETED", user: { role: "MURID" } },
            select: { score: true },
          },
          moduleProgress: { select: { completed: true } },
        },
      },
    },
  });

  return schools.map((s) => {
    const attempts = s.users.flatMap((u) => u.quizAttempts);
    const avg = attempts.length
      ? Math.round(attempts.reduce((a, x) => a + (x.score ?? 0), 0) / attempts.length)
      : 0;
    const completed = s.users.reduce(
      (a, u) => a + u.moduleProgress.filter((p) => p.completed).length,
      0
    );
    return {
      id: s.id,
      name: s.name.length > 18 ? s.name.slice(0, 18) + "…" : s.name,
      fullName: s.name,
      educationLevel: s.educationLevel,
      murid: s._count.users,
      avg,
      completed,
    };
  });
}
