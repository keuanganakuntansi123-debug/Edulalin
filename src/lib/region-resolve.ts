import { prisma } from "@/lib/prisma";
import { normalizeIdentityName } from "@/lib/constants";

/**
 * Resolusi wilayah berbasis TEKS (bukan ID dropdown).
 *
 * Semua aktor (murid, guru, polisi) menuliskan Kelurahan & RW domisili secara
 * manual seperti menulis nama sekolah. Agar data tetap tersinkronisasi dengan
 * akun RW/Kelurahan yang benar, input dinormalisasi ke HURUF KAPITAL lalu
 * dicocokkan ke satu sistem wilayah yang sama:
 *
 *   Kelurahan (unik per nama + kota)  →  RW (unik per kelurahan + nomor)
 *
 * Perbedaan penulisan ("rw 1", "RW01", "Rw. 01") tidak pernah membuat data
 * ganda maupun tercampur, karena nomor RW selalu dibentuk ulang ke bentuk
 * kanonik 2 digit sebelum dicocokkan.
 */

export type RegionResolveInput = {
  kelurahanName?: string | null;
  /** Kode kelurahan (dari cascader wilayah) — pencocokan paling pasti. */
  kelurahanCode?: string | null;
  rwNumber?: string | null;
  /** Kota opsional untuk mempersempit pencarian kelurahan. */
  city?: string | null;
  /** Buat RW baru bila nomor RW belum terdaftar di kelurahan tersebut. */
  createMissingRw?: boolean;
};

export type RegionResolveResult =
  | {
      ok: true;
      kelurahanId: string | null;
      kelurahanName: string | null;
      rwId: string | null;
      rwNumber: string | null;
      rwName: string | null;
      createdRw: boolean;
    }
  | { ok: false; field: "kelurahanName" | "rwNumber"; message: string };

/** Bentuk kanonik nomor RW: "rw 1" / "RW01" / "Rw. 01" → "01". */
export function normalizeRwNumber(value: string | null | undefined): string {
  const raw = normalizeIdentityName(value)
    .replace(/^RW\.?\s*/, "")
    .replace(/[^0-9A-Z]/g, "");
  if (!raw) return "";
  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    return Number.isFinite(n) ? String(n).padStart(2, "0") : raw;
  }
  return raw;
}

/** Bentuk kanonik nomor RT: "rt 3" / "RT03" → "03". */
export function normalizeRtNumber(value: string | null | undefined): string {
  const raw = normalizeIdentityName(value)
    .replace(/^RT\.?\s*/, "")
    .replace(/[^0-9A-Z]/g, "");
  if (!raw) return "";
  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    return Number.isFinite(n) ? String(n).padStart(2, "0") : raw;
  }
  return raw;
}

/** Nama RW kanonik, mis. "RW 02". */
export function rwDisplayName(number: string): string {
  return `RW ${number}`;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Cari kelurahan terdekat untuk membantu pengguna memperbaiki salah tulis.
 * Hanya dipakai untuk pesan bantuan, tidak pernah dipakai menyimpan data.
 */
async function suggestKelurahan(name: string): Promise<string | null> {
  const list = await prisma.kelurahan.findMany({
    where: { status: "ACTIVE" },
    select: { name: true, city: true },
    take: 500,
  });
  let best: { name: string; city: string; distance: number } | null = null;
  for (const item of list) {
    const distance = levenshtein(name, item.name);
    if (!best || distance < best.distance) best = { ...item, distance };
  }
  if (!best) return null;
  const threshold = Math.max(2, Math.floor(name.length / 4));
  if (best.distance > threshold) return null;
  return `${best.name} (${best.city})`;
}

/**
 * Ubah input teks Kelurahan + RW menjadi relasi wilayah yang valid.
 * Tidak pernah membuat kelurahan baru (agar tidak ada data wilayah ganda);
 * RW baru hanya dibuat di dalam kelurahan yang sudah terdaftar.
 */
export async function resolveRegionByName(
  input: RegionResolveInput
): Promise<RegionResolveResult> {
  const kelurahanName = normalizeIdentityName(input.kelurahanName);
  const kelurahanCode = (input.kelurahanCode ?? "").trim();
  const rwNumber = normalizeRwNumber(input.rwNumber);
  const city = normalizeIdentityName(input.city);

  // Bila cascader wilayah mengirim kode kelurahan, pilih langsung berdasarkan
  // kode (unik) agar tidak ambigu walau nama kelurahan sama di kota berbeda.
  if (kelurahanCode) {
    const byCode = await prisma.kelurahan.findFirst({
      where: { code: kelurahanCode, status: "ACTIVE" },
      select: { id: true, name: true },
    });
    if (byCode) {
      return resolveRwForKelurahan({
        kelurahanId: byCode.id,
        kelurahanName: byCode.name,
        rwNumber,
        createMissingRw: input.createMissingRw,
      });
    }
    if (!kelurahanName) {
      return {
        ok: false,
        field: "kelurahanName",
        message: "Kelurahan yang dipilih tidak ditemukan. Pilih ulang wilayah Anda.",
      };
    }
  }

  if (!kelurahanName) {
    if (rwNumber) {
      return {
        ok: false,
        field: "kelurahanName",
        message: "Isi Kelurahan terlebih dahulu sebelum mengisi RW",
      };
    }
    return {
      ok: true,
      kelurahanId: null,
      kelurahanName: null,
      rwId: null,
      rwNumber: null,
      rwName: null,
      createdRw: false,
    };
  }

  const matches = await prisma.kelurahan.findMany({
    where: {
      status: "ACTIVE",
      name: { equals: kelurahanName, mode: "insensitive" },
      ...(city ? { city: { equals: city, mode: "insensitive" as const } } : {}),
    },
    select: { id: true, name: true, city: true },
    orderBy: { city: "asc" },
  });

  if (matches.length === 0) {
    const suggestion = await suggestKelurahan(kelurahanName);
    return {
      ok: false,
      field: "kelurahanName",
      message: suggestion
        ? `Kelurahan "${kelurahanName}" belum terdaftar. Mungkin maksud Anda: ${suggestion}.`
        : `Kelurahan "${kelurahanName}" belum terdaftar. Hubungi Admin untuk menambahkannya.`,
    };
  }

  if (matches.length > 1) {
    const cities = matches.map((m) => m.city).join(", ");
    return {
      ok: false,
      field: "kelurahanName",
      message: `Nama kelurahan "${kelurahanName}" ada di beberapa kota (${cities}). Hubungi Admin agar wilayah Anda ditautkan.`,
    };
  }

  return resolveRwForKelurahan({
    kelurahanId: matches[0].id,
    kelurahanName: matches[0].name,
    rwNumber,
    createMissingRw: input.createMissingRw,
  });
}

/** Selesaikan relasi RW untuk kelurahan yang sudah pasti. */
async function resolveRwForKelurahan(params: {
  kelurahanId: string;
  kelurahanName: string;
  rwNumber: string;
  createMissingRw?: boolean;
}): Promise<RegionResolveResult> {
  const { kelurahanId, kelurahanName, rwNumber, createMissingRw } = params;
  if (!rwNumber) {
    return {
      ok: true,
      kelurahanId,
      kelurahanName,
      rwId: null,
      rwNumber: null,
      rwName: null,
      createdRw: false,
    };
  }
  const existingRw = await prisma.rw.findFirst({
    where: { kelurahanId, number: rwNumber },
    select: { id: true, number: true, name: true },
  });
  if (existingRw) {
    return {
      ok: true,
      kelurahanId,
      kelurahanName,
      rwId: existingRw.id,
      rwNumber: existingRw.number,
      rwName: existingRw.name,
      createdRw: false,
    };
  }
  if (!createMissingRw) {
    return {
      ok: false,
      field: "rwNumber",
      message: `RW ${rwNumber} belum terdaftar di Kelurahan ${kelurahanName}. Hubungi Admin untuk menambahkannya.`,
    };
  }
  const created = await prisma.rw.create({
    data: {
      code: `RW-${kelurahanId.slice(-6).toUpperCase()}-${rwNumber}`,
      number: rwNumber,
      name: rwDisplayName(rwNumber),
      kelurahanId,
      status: "ACTIVE",
    },
    select: { id: true, number: true, name: true },
  });
  return {
    ok: true,
    kelurahanId,
    kelurahanName,
    rwId: created.id,
    rwNumber: created.number,
    rwName: created.name,
    createdRw: true,
  };
}

/** Label wilayah ringkas untuk ditampilkan di dashboard/profil. */
export function regionLabelOf(input: {
  kelurahanName?: string | null;
  rwNumber?: string | null;
  rt?: string | null;
}): string | null {
  const parts: string[] = [];
  if (input.rt) parts.push(`RT ${input.rt}`);
  if (input.rwNumber) parts.push(`RW ${input.rwNumber}`);
  if (input.kelurahanName) parts.push(`Kel. ${input.kelurahanName}`);
  return parts.length ? parts.join(" · ") : null;
}
