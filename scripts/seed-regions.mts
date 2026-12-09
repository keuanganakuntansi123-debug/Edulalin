// @ts-nocheck
/**
 * Seed data wilayah administratif Indonesia (Province/City/District/Kelurahan).
 *
 * Idempoten & non-destruktif: hanya upsert, TIDAK menghapus akun/sekolah/RW.
 * Aman dijalankan berulang. Dipakai untuk mengisi cascading domisili pada
 * registrasi murid & profil, serta menyinkronkan aktor RW/Kelurahan.
 *
 * Jalankan: npx tsx scripts/seed-regions.mts
 */
import "./load-env.mts";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { REGIONS_DATA } from "./data/regions-id.mts";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

/** Nama kota tanpa prefiks "KOTA"/"KABUPATEN" agar cocok dengan nama sekolah. */
function cityShortName(name: string): string {
  return name.replace(/^(KOTA|KABUPATEN)\s+/i, "").toUpperCase().trim();
}

async function main() {
  let provinces = 0;
  let cities = 0;
  let districts = 0;
  let kelurahan = 0;

  for (const prov of REGIONS_DATA) {
    await prisma.province.upsert({
      where: { code: prov.code },
      create: { code: prov.code, name: prov.name },
      update: { name: prov.name },
    });
    provinces += 1;

    for (const city of prov.cities) {
      await prisma.city.upsert({
        where: { code: city.code },
        create: {
          code: city.code,
          provinceCode: prov.code,
          name: city.name,
          type: city.type ?? null,
        },
        update: { provinceCode: prov.code, name: city.name, type: city.type ?? null },
      });
      cities += 1;

      for (const dist of city.districts ?? []) {
        await prisma.district.upsert({
          where: { code: dist.code },
          create: { code: dist.code, cityCode: city.code, name: dist.name },
          update: { cityCode: city.code, name: dist.name },
        });
        districts += 1;

        const shortCity = cityShortName(city.name);
        let idx = 0;
        for (const rawKel of dist.kelurahan) {
          idx += 1;
          const name = String(rawKel).toUpperCase().trim();
          const code = `KEL-${dist.code}-${String(idx).padStart(2, "0")}`;

          const existing = await prisma.kelurahan.findFirst({
            where: { name, city: shortCity },
            select: { id: true },
          });
          if (existing) {
            await prisma.kelurahan.update({
              where: { id: existing.id },
              data: {
                district: dist.name,
                districtCode: dist.code,
                cityCode: city.code,
                province: prov.name,
                provinceCode: prov.code,
                status: "ACTIVE",
              },
            });
          } else {
            await prisma.kelurahan.create({
              data: {
                code,
                name,
                district: dist.name,
                districtCode: dist.code,
                city: shortCity,
                cityCode: city.code,
                province: prov.name,
                provinceCode: prov.code,
                status: "ACTIVE",
              },
            });
          }
          kelurahan += 1;
        }
      }
    }
  }

  console.log(
    `✅ Data wilayah tersinkron: ${provinces} provinsi, ${cities} kota/kabupaten, ${districts} kecamatan, ${kelurahan} kelurahan.`
  );
}

main()
  .catch((e) => {
    console.error("❌ Gagal seed wilayah:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
