import { prisma } from "@/lib/prisma";

/**
 * Data pemantauan wilayah untuk Admin.
 *
 * Menghitung jumlah akun pemantau, murid, guru, dan sekolah per Kelurahan
 * maupun per RW. Semua angka berasal dari satu database yang sama sehingga
 * data antar wilayah tidak pernah tercampur: RW 02 di Kelurahan A berbeda
 * dengan RW 02 di Kelurahan B.
 */

export type RwTracking = {
  id: string;
  number: string;
  name: string;
  status: string;
  kelurahanId: string;
  kelurahanName: string;
  accounts: number;
  murid: number;
  guru: number;
  schools: number;
};

export type KelurahanTracking = {
  id: string;
  name: string;
  city: string;
  status: string;
  accounts: number;
  murid: number;
  guru: number;
  schools: number;
  rwCount: number;
  rws: RwTracking[];
};

export type RegionTrackingData = {
  kelurahan: KelurahanTracking[];
  totals: {
    kelurahan: number;
    rw: number;
    accounts: number;
    murid: number;
    guru: number;
    schools: number;
  };
};

export async function getRegionTracking(): Promise<RegionTrackingData> {
  const [kelurahanList, rwList, accountGroups, people, schoolList] = await Promise.all([
    prisma.kelurahan.findMany({
      orderBy: [{ city: "asc" }, { name: "asc" }],
      select: { id: true, name: true, city: true, status: true },
    }),
    prisma.rw.findMany({
      orderBy: [{ kelurahanId: "asc" }, { number: "asc" }],
      select: {
        id: true,
        number: true,
        name: true,
        status: true,
        kelurahanId: true,
        kelurahan: { select: { name: true } },
      },
    }),
    prisma.user.groupBy({
      by: ["role", "kelurahanId", "rwId"],
      where: { deletedAt: null, role: { in: ["RW", "KELURAHAN"] } },
      _count: { _all: true },
    }),
    prisma.user.findMany({
      where: { deletedAt: null, role: { in: ["MURID", "GURU"] } },
      select: { role: true, schoolId: true, kelurahanId: true, rwId: true },
    }),
    prisma.school.findMany({
      where: { deletedAt: null },
      select: { id: true, kelurahanId: true, rwId: true },
    }),
  ]);

  const emptyCounts = () => ({ accounts: 0, murid: 0, guru: 0, schools: 0 });

  const byKelurahan = new Map<string, ReturnType<typeof emptyCounts>>();
  const byRw = new Map<string, ReturnType<typeof emptyCounts>>();

  for (const k of kelurahanList) byKelurahan.set(k.id, emptyCounts());
  for (const r of rwList) byRw.set(r.id, emptyCounts());

  // Akun pemantau dihitung dari wilayah kerja akun itu sendiri.
  for (const group of accountGroups) {
    const count = group._count._all;
    const kelId = group.kelurahanId;
    const rwId = group.rwId;

    if (kelId && byKelurahan.has(kelId)) {
      byKelurahan.get(kelId)!.accounts += count;
    }

    if (rwId && byRw.has(rwId)) {
      byRw.get(rwId)!.accounts += count;
    }
  }

  // Sekolah dihitung dari lokasi sekolah.
  for (const school of schoolList) {
    if (school.kelurahanId && byKelurahan.has(school.kelurahanId)) {
      byKelurahan.get(school.kelurahanId)!.schools += 1;
    }
    if (school.rwId && byRw.has(school.rwId)) {
      byRw.get(school.rwId)!.schools += 1;
    }
  }

  // Murid & guru dihitung dari DOMISILI; lokasi sekolah hanya fallback bila
  // domisili belum diisi — sama seperti regionScopeClause() di monitor-service.
  const schoolRegion = new Map<string, { kelurahanId: string | null; rwId: string | null }>();
  for (const school of schoolList) {
    schoolRegion.set(school.id, { kelurahanId: school.kelurahanId, rwId: school.rwId });
  }

  for (const person of people) {
    const fromSchool = person.schoolId ? schoolRegion.get(person.schoolId) : undefined;
    const kelurahanIds = new Set<string>();
    const rwIds = new Set<string>();
    if (person.kelurahanId) {
      kelurahanIds.add(person.kelurahanId);
    } else if (fromSchool?.kelurahanId) {
      kelurahanIds.add(fromSchool.kelurahanId);
    }
    if (person.rwId) {
      rwIds.add(person.rwId);
    } else if (fromSchool?.rwId) {
      rwIds.add(fromSchool.rwId);
    }

    for (const kelId of kelurahanIds) {
      const bucket = byKelurahan.get(kelId);
      if (!bucket) continue;
      if (person.role === "MURID") bucket.murid += 1;
      if (person.role === "GURU") bucket.guru += 1;
    }
    for (const rwId of rwIds) {
      const bucket = byRw.get(rwId);
      if (!bucket) continue;
      if (person.role === "MURID") bucket.murid += 1;
      if (person.role === "GURU") bucket.guru += 1;
    }
  }

  const rwsByKelurahan = new Map<string, RwTracking[]>();
  for (const r of rwList) {
    const counts = byRw.get(r.id) ?? emptyCounts();
    const item: RwTracking = {
      id: r.id,
      number: r.number,
      name: r.name,
      status: r.status,
      kelurahanId: r.kelurahanId,
      kelurahanName: r.kelurahan.name,
      ...counts,
    };
    const list = rwsByKelurahan.get(r.kelurahanId) ?? [];
    list.push(item);
    rwsByKelurahan.set(r.kelurahanId, list);
  }

  const kelurahan: KelurahanTracking[] = kelurahanList.map((k) => {
    const counts = byKelurahan.get(k.id) ?? emptyCounts();
    const rws = rwsByKelurahan.get(k.id) ?? [];
    return {
      id: k.id,
      name: k.name,
      city: k.city,
      status: k.status,
      ...counts,
      rwCount: rws.length,
      rws,
    };
  });

  const totals = kelurahan.reduce(
    (acc, k) => ({
      kelurahan: acc.kelurahan + 1,
      rw: acc.rw + k.rwCount,
      accounts: acc.accounts + k.accounts,
      murid: acc.murid + k.murid,
      guru: acc.guru + k.guru,
      schools: acc.schools + k.schools,
    }),
    { kelurahan: 0, rw: 0, accounts: 0, murid: 0, guru: 0, schools: 0 }
  );

  return { kelurahan, totals };
}
