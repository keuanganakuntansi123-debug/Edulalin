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
  const [kelurahanList, rwList, userGroups, schoolGroups] = await Promise.all([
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
      where: { deletedAt: null },
      _count: { _all: true },
    }),
    prisma.school.groupBy({
      by: ["kelurahanId", "rwId"],
      where: { deletedAt: null },
      _count: { _all: true },
    }),
  ]);

  const emptyCounts = () => ({ accounts: 0, murid: 0, guru: 0, schools: 0 });

  const byKelurahan = new Map<string, ReturnType<typeof emptyCounts>>();
  const byRw = new Map<string, ReturnType<typeof emptyCounts>>();

  for (const k of kelurahanList) byKelurahan.set(k.id, emptyCounts());
  for (const r of rwList) byRw.set(r.id, emptyCounts());

  for (const group of userGroups) {
    const count = group._count._all;
    const kelId = group.kelurahanId;
    const rwId = group.rwId;

    if (kelId && byKelurahan.has(kelId)) {
      const bucket = byKelurahan.get(kelId)!;
      if (group.role === "RW" || group.role === "KELURAHAN") bucket.accounts += count;
      if (group.role === "MURID") bucket.murid += count;
      if (group.role === "GURU") bucket.guru += count;
    }

    if (rwId && byRw.has(rwId)) {
      const bucket = byRw.get(rwId)!;
      if (group.role === "RW") bucket.accounts += count;
      if (group.role === "MURID") bucket.murid += count;
      if (group.role === "GURU") bucket.guru += count;
    }
  }

  for (const group of schoolGroups) {
    const count = group._count._all;
    if (group.kelurahanId && byKelurahan.has(group.kelurahanId)) {
      byKelurahan.get(group.kelurahanId)!.schools += count;
    }
    if (group.rwId && byRw.has(group.rwId)) {
      byRw.get(group.rwId)!.schools += count;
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
