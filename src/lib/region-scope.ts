import { prisma } from "@/lib/prisma";
import type { Role } from "@/generated/prisma/client";

/**
 * Aktor pemantau: Polisi (cakupan sekolah kewenangan), RW dan Kelurahan
 * (cakupan wilayah). Ketiganya memiliki fitur & tampilan yang sama —
 * perbedaannya hanya pada cakupan data.
 */
export const MONITOR_ROLES: Role[] = ["POLISI", "RW", "KELURAHAN"];

export type MonitorRole = (typeof MONITOR_ROLES)[number];

export function isMonitorRole(role: Role | string | null | undefined): role is MonitorRole {
  return role === "POLISI" || role === "RW" || role === "KELURAHAN";
}

/** Nama segmen dashboard untuk aktor pemantau. */
export function monitorSegment(role: MonitorRole): string {
  return role.toLowerCase();
}

export type RegionIdentity = {
  kelurahanId: string | null;
  kelurahanName: string | null;
  rwId: string | null;
  rwNumber: string | null;
  rwName: string | null;
};

export type MonitorScope = {
  role: MonitorRole;
  /** Label cakupan, mis. "Kelurahan Gunung" atau "RW 02 · KELURAHAN GUNUNG". */
  label: string;
  /** Wilayah yang menjadi kewenangan aktor. */
  kelurahanIds: string[];
  rwIds: string[];
  /**
   * Filter sekolah. Kembalikan `null` bila cakupan global (mis. Polisi
   * tanpa pembatasan sekolah).
   */
  schoolWhere: { id?: { in: string[] } } | null;
  region: RegionIdentity | null;
  /** true bila aktor belum memiliki wilayah terhubung. */
  unlinked: boolean;
};

type UserRegion = {
  id: string;
  role: Role;
  schoolId: string | null;
  kelurahanId: string | null;
  rwId: string | null;
  rw?: { id: string; number: string; name: string; kelurahanId: string } | null;
  kelurahan?: { id: string; name: string; city: string } | null;
};

/**
 * Tentukan cakupan data aktor pemantau.
 *
 * - POLISI   : seluruh sekolah (read-only lintas sekolah) — kecuali nanti
 *              ditetapkan sekolah kewenangan; saat ini global.
 * - RW       : sekolah di RW-nya + sekolah di kelurahannya yang belum
 *              dipetakan ke RW lain, plus modul/kuis global jenjang sekolah.
 * - KELURAHAN: seluruh sekolah di kelurahan tersebut (semua RW di dalamnya).
 *
 * Semua penelusuran memakai satu sistem wilayah yang sama sehingga data
 * antar wilayah tidak pernah tercampur.
 */
export async function resolveMonitorScope(user: UserRegion): Promise<MonitorScope> {
  const role = (user.role === "POLISI" ? "POLISI" : user.role) as MonitorRole;

  if (role === "POLISI") {
    return {
      role: "POLISI",
      label: "Seluruh sekolah mitra EDULALIN",
      kelurahanIds: [],
      rwIds: [],
      schoolWhere: null,
      region: null,
      unlinked: false,
    };
  }

  // Kelurahan/RW: pastikan relasi wilayah benar-benar valid (RW milik kelurahan).
  const rw = user.rw;
  const kelurahan = user.kelurahan;

  if (role === "RW" && rw) {
    // RW selalu terikat pada kelurahan RW tersebut, bukan input profil lepas.
    const rwKelurahanId = rw.kelurahanId;
    const schoolIds = await schoolIdsForRegion({ kelurahanId: rwKelurahanId, rwId: rw.id });
    const kel = kelurahan && kelurahan.id === rwKelurahanId ? kelurahan : null;
    return {
      role: "RW",
      label: `RW ${rw.number} · KELURAHAN ${kel?.name ?? "-"}`,
      kelurahanIds: [rwKelurahanId],
      rwIds: [rw.id],
      schoolWhere: { id: { in: schoolIds } },
      region: {
        kelurahanId: rwKelurahanId,
        kelurahanName: kel?.name ?? null,
        rwId: rw.id,
        rwNumber: rw.number,
        rwName: rw.name,
      },
      unlinked: false,
    };
  }

  if (role === "KELURAHAN" && kelurahan) {
    const schoolIds = await schoolIdsForRegion({ kelurahanId: kelurahan.id, rwId: null });
    const rws = await prisma.rw.findMany({
      where: { kelurahanId: kelurahan.id, status: "ACTIVE" },
      orderBy: { number: "asc" },
      select: { id: true },
    });
    return {
      role: "KELURAHAN",
      label: `KELURAHAN ${kelurahan.name}`,
      kelurahanIds: [kelurahan.id],
      rwIds: rws.map((r) => r.id),
      schoolWhere: { id: { in: schoolIds } },
      region: {
        kelurahanId: kelurahan.id,
        kelurahanName: kelurahan.name,
        rwId: null,
        rwNumber: null,
        rwName: null,
      },
      unlinked: false,
    };
  }

  // Belum terhubung ke wilayah: cakupan kosong (tidak boleh melihat data).
  return {
    role,
    label: role === "RW" ? "RW belum terhubung" : "Kelurahan belum terhubung",
    kelurahanIds: kelurahan ? [kelurahan.id] : [],
    rwIds: rw ? [rw.id] : [],
    schoolWhere: { id: { in: [] } },
    region: kelurahan
      ? {
          kelurahanId: kelurahan.id,
          kelurahanName: kelurahan.name,
          rwId: rw?.id ?? null,
          rwNumber: rw?.number ?? null,
          rwName: rw?.name ?? null,
        }
      : null,
    unlinked: true,
  };
}

/** ID sekolah dalam cakupan wilayah. RW membatasi ke RW-nya sendiri. */
async function schoolIdsForRegion(params: {
  kelurahanId: string;
  rwId: string | null;
}): Promise<string[]> {
  const { kelurahanId, rwId } = params;
  const schools = await prisma.school.findMany({
    where: {
      deletedAt: null,
      status: "ACTIVE",
      kelurahanId,
      ...(rwId ? { rwId } : {}),
    },
    select: { id: true },
  });
  return schools.map((s) => s.id);
}

/** Filter Prisma untuk User (murid/guru) berdasarkan cakupan monitor. */
export function scopedUserWhere(scope: MonitorScope): { schoolId?: { in: string[] } } {
  if (!scope.schoolWhere) return {};
  return { schoolId: { in: scope.schoolWhere.id?.in ?? [] } };
}

/** Filter Prisma untuk QuizAttempt berdasarkan cakupan monitor. */
export function scopedAttemptWhere(scope: MonitorScope): {
  user?: { schoolId?: { in: string[] } };
} {
  if (!scope.schoolWhere) return {};
  return { user: { schoolId: { in: scope.schoolWhere.id?.in ?? [] } } };
}
