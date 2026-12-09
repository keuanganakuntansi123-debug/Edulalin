import { prisma } from "@/lib/prisma";

/**
 * Query data wilayah administratif nasional untuk cascading domisili.
 * Bertingkat: Provinsi → Kota/Kabupaten → Kecamatan → Kelurahan/Desa.
 * Semua data berasal dari tabel referensi yang di-seed dari dataset BPS,
 * sehingga pilihan selalu menyesuaikan wilayah sebelumnya dan valid.
 */

export type RegionOption = { code: string; name: string };

export async function listProvinces(q?: string | null): Promise<RegionOption[]> {
  const rows = await prisma.province.findMany({
    where: q?.trim() ? { name: { contains: q.trim(), mode: "insensitive" } } : undefined,
    orderBy: { name: "asc" },
    select: { code: true, name: true },
  });
  return rows;
}

export async function listCities(
  provinceCode: string,
  q?: string | null
): Promise<(RegionOption & { type: string | null })[]> {
  const rows = await prisma.city.findMany({
    where: {
      provinceCode,
      ...(q?.trim() ? { name: { contains: q.trim(), mode: "insensitive" } } : {}),
    },
    orderBy: { name: "asc" },
    select: { code: true, name: true, type: true },
  });
  return rows;
}

export async function listDistricts(
  cityCode: string,
  q?: string | null
): Promise<RegionOption[]> {
  const rows = await prisma.district.findMany({
    where: {
      cityCode,
      ...(q?.trim() ? { name: { contains: q.trim(), mode: "insensitive" } } : {}),
    },
    orderBy: { name: "asc" },
    select: { code: true, name: true },
  });
  return rows;
}

export async function listKelurahan(
  districtCode: string,
  q?: string | null
): Promise<RegionOption[]> {
  const rows = await prisma.kelurahan.findMany({
    where: {
      districtCode,
      status: "ACTIVE",
      ...(q?.trim() ? { name: { contains: q.trim(), mode: "insensitive" } } : {}),
    },
    orderBy: { name: "asc" },
    select: { code: true, name: true },
  });
  return rows;
}

/**
 * Pencarian bebas wilayah (kelurahan/kecamatan/kota/provinsi) untuk fitur
 * pencarian cepat. Mengembalikan kelurahan lengkap dengan jalur wilayahnya
 * agar pengguna dapat langsung memilih domisili tanpa menelusuri bertingkat.
 */
export type RegionSearchHit = {
  kelurahanId: string;
  kelurahanCode: string;
  kelurahanName: string;
  districtName: string | null;
  cityName: string;
  provinceName: string;
  label: string;
};

export async function searchKelurahan(q: string, limit = 25): Promise<RegionSearchHit[]> {
  const term = (q ?? "").trim();
  if (!term) return [];
  const rows = await prisma.kelurahan.findMany({
    where: {
      status: "ACTIVE",
      OR: [
        { name: { contains: term, mode: "insensitive" } },
        { district: { contains: term, mode: "insensitive" } },
        { city: { contains: term, mode: "insensitive" } },
        { province: { contains: term, mode: "insensitive" } },
      ],
    },
    orderBy: [{ province: "asc" }, { city: "asc" }, { name: "asc" }],
    take: limit,
    select: {
      id: true,
      code: true,
      name: true,
      district: true,
      city: true,
      province: true,
    },
  });
  return rows.map((r) => ({
    kelurahanId: r.id,
    kelurahanCode: r.code,
    kelurahanName: r.name,
    districtName: r.district,
    cityName: r.city,
    provinceName: r.province,
    label: [r.name, r.district, r.city, r.province].filter(Boolean).join(", "),
  }));
}

/** Ambil jalur lengkap sebuah kelurahan (untuk mengisi ulang cascader). */
export async function getKelurahanPath(kelurahanId: string) {
  const kel = await prisma.kelurahan.findUnique({
    where: { id: kelurahanId },
    select: {
      id: true,
      code: true,
      name: true,
      district: true,
      districtCode: true,
      city: true,
      cityCode: true,
      province: true,
      provinceCode: true,
    },
  });
  return kel;
}

/** Kode jalur wilayah (provinsi/kota/kecamatan) dari sebuah kelurahan. */
export async function getKelurahanPathCodes(kelurahanId: string): Promise<{
  provinceCode: string;
  cityCode: string;
  districtCode: string;
} | null> {
  const kel = await prisma.kelurahan.findUnique({
    where: { id: kelurahanId },
    select: { provinceCode: true, cityCode: true, districtCode: true },
  });
  if (!kel) return null;
  return {
    provinceCode: kel.provinceCode ?? "",
    cityCode: kel.cityCode ?? "",
    districtCode: kel.districtCode ?? "",
  };
}
