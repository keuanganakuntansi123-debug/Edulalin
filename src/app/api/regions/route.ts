import { NextRequest, NextResponse } from "next/server";
import {
  getKelurahanPathCodes,
  listCities,
  listDistricts,
  listKelurahan,
  listProvinces,
  searchKelurahan,
} from "@/lib/region-dataset";

export const instant = false;

/**
 * API data wilayah untuk cascading domisili (publik, read-only).
 *
 * GET /api/regions?level=province
 * GET /api/regions?level=city&parent=<provinceCode>
 * GET /api/regions?level=district&parent=<cityCode>
 * GET /api/regions?level=kelurahan&parent=<districtCode>
 * GET /api/regions?q=<keyword>   → pencarian kelurahan lintas wilayah
 *
 * Semua pilihan menyesuaikan wilayah sebelumnya (bertingkat) dan selalu valid
 * karena bersumber dari tabel referensi wilayah nasional.
 */
export async function GET(req: NextRequest) {
  const level = req.nextUrl.searchParams.get("level") ?? "";
  const parent = req.nextUrl.searchParams.get("parent") ?? "";
  const q = req.nextUrl.searchParams.get("q") ?? "";

  try {
    if (q.trim()) {
      const hits = await searchKelurahan(q, 30);
      return NextResponse.json({ ok: true, results: hits });
    }

    if (level === "province") {
      return NextResponse.json({ ok: true, options: await listProvinces(q) });
    }
    if (level === "city") {
      if (!parent) return NextResponse.json({ ok: true, options: [] });
      return NextResponse.json({ ok: true, options: await listCities(parent, q) });
    }
    if (level === "district") {
      if (!parent) return NextResponse.json({ ok: true, options: [] });
      return NextResponse.json({ ok: true, options: await listDistricts(parent, q) });
    }
    if (level === "kelurahan") {
      if (!parent) return NextResponse.json({ ok: true, options: [] });
      return NextResponse.json({ ok: true, options: await listKelurahan(parent, q) });
    }
    if (level === "path") {
      if (!parent) return NextResponse.json({ ok: false, path: null });
      const path = await getKelurahanPathCodes(parent);
      return NextResponse.json({ ok: true, path });
    }

    return NextResponse.json({ error: "Parameter tidak valid" }, { status: 400 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal memuat data wilayah" },
      { status: 500 }
    );
  }
}
