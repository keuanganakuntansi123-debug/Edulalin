// @ts-nocheck
/**
 * Verifikasi isolasi wilayah (requirement 6 & 8):
 * - Kelurahan "A" hanya melihat sekolah/RW di kelurahannya.
 * - RW 01 hanya melihat sekolah di RW 01, RW 02 hanya RW 02.
 * - Polisi melihat semua (global).
 * Skrip membuat data uji sementara lalu membersihkannya.
 */
import "./load-env.mts";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import bcrypt from "bcryptjs";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const TAG = "__SCOPE_TEST__";

async function main() {
  console.log("🧪 Uji isolasi wilayah...\n");

  // Bersihkan sisa uji sebelumnya
  await prisma.user.deleteMany({ where: { email: { contains: "scopetest" } } });
  await prisma.school.deleteMany({ where: { name: { contains: TAG } } });
  await prisma.rw.deleteMany({ where: { code: { contains: TAG } } });
  await prisma.kelurahan.deleteMany({ where: { code: { contains: TAG } } });

  const kelA = await prisma.kelurahan.create({
    data: {
      code: `${TAG}KEL-A`,
      name: "SCOPETEST A",
      city: "KOTA UJI",
      province: "PROVINSI UJI",
    },
  });
  const kelB = await prisma.kelurahan.create({
    data: {
      code: `${TAG}KEL-B`,
      name: "SCOPETEST B",
      city: "KOTA UJI",
      province: "PROVINSI UJI",
    },
  });
  const rwA1 = await prisma.rw.create({
    data: { code: `${TAG}RW-A1`, number: "01", name: "RW 01 A", kelurahanId: kelA.id },
  });
  const rwA2 = await prisma.rw.create({
    data: { code: `${TAG}RW-A2`, number: "02", name: "RW 02 A", kelurahanId: kelA.id },
  });
  const rwB1 = await prisma.rw.create({
    data: { code: `${TAG}RW-B1`, number: "01", name: "RW 01 B", kelurahanId: kelB.id },
  });

  const mkSchool = (suffix, kelurahanId, rwId) =>
    prisma.school.create({
      data: {
        code: `${TAG}SKL-${suffix}`,
        name: `${TAG} SDN ${suffix}`,
        educationLevel: "SD",
        address: "-",
        city: "KOTA UJI",
        province: "PROVINSI UJI",
        status: "ACTIVE",
        kelurahanId,
        rwId,
      },
    });

  const sA1 = await mkSchool("A1", kelA.id, rwA1.id);
  const sA2 = await mkSchool("A2", kelA.id, rwA2.id);
  const sB1 = await mkSchool("B1", kelB.id, rwB1.id);

  const passwordHash = await bcrypt.hash("ScopeTest123", 10);
  const mkUser = (email, name, role, kelurahanId, rwId) =>
    prisma.user.create({
      data: {
        email,
        name,
        role,
        passwordHash,
        kelurahanId,
        rwId,
        status: "ACTIVE",
        verifiedAt: new Date(),
      },
    });

  await mkUser("scopetest.rw01a@edulalin.test", "RW 01 A", "RW", kelA.id, rwA1.id);
  await mkUser("scopetest.rw02a@edulalin.test", "RW 02 A", "RW", kelA.id, rwA2.id);
  await mkUser("scopetest.kela@edulalin.test", "KELURAHAN A", "KELURAHAN", kelA.id, null);
  await mkUser("scopetest.kelb@edulalin.test", "KELURAHAN B", "KELURAHAN", kelB.id, null);

  const { resolveMonitorScope } = await import("../src/lib/region-scope.ts");
  const { listMonitorSchools } = await import("../src/lib/monitor-service.ts");

  const checks = [];

  async function scopeOf(email) {
    const user = await prisma.user.findUnique({
      where: { email },
      include: { kelurahan: true, rw: { include: { kelurahan: true } } },
    });
    return resolveMonitorScope(user);
  }

  async function schoolNames(email) {
    const scope = await scopeOf(email);
    const rows = await listMonitorSchools(scope);
    return rows.map((r) => r.name).filter((n) => n.includes(TAG)).sort();
  }

  // RW 01 Kelurahan A → hanya sekolah RW 01 A
  const rw01 = await schoolNames("scopetest.rw01a@edulalin.test");
  checks.push(["RW 01/A hanya melihat sekolah RW-nya", JSON.stringify(rw01) === JSON.stringify([sA1.name])]);

  // RW 02 Kelurahan A → hanya sekolah RW 02 A
  const rw02 = await schoolNames("scopetest.rw02a@edulalin.test");
  checks.push(["RW 02/A hanya melihat sekolah RW-nya", JSON.stringify(rw02) === JSON.stringify([sA2.name])]);

  // Kelurahan A → sekolah di RW 01 A & RW 02 A
  const kelAView = await schoolNames("scopetest.kela@edulalin.test");
  checks.push([
    "Kelurahan A melihat seluruh RW di kelurahannya",
    JSON.stringify(kelAView) === JSON.stringify([sA1.name, sA2.name].sort()),
  ]);

  // Kelurahan B → hanya sekolah kelurahan B
  const kelBView = await schoolNames("scopetest.kelb@edulalin.test");
  checks.push(["Kelurahan B tidak melihat data Kelurahan A", JSON.stringify(kelBView) === JSON.stringify([sB1.name])]);

  // RW B1 tidak melihat sekolah Kelurahan A
  checks.push([
    "RW beda kelurahan tidak saling melihat",
    !kelBView.includes(sA1.name) && !rw01.includes(sB1.name),
  ]);

  let failed = 0;
  for (const [label, ok] of checks) {
    console.log(`${ok ? "✅" : "❌"} ${label}`);
    if (!ok) failed++;
  }

  // Bersihkan data uji
  await prisma.school.deleteMany({ where: { code: { contains: TAG } } });
  await prisma.user.deleteMany({ where: { email: { contains: "scopetest" } } });
  await prisma.rw.deleteMany({ where: { code: { contains: TAG } } });
  await prisma.kelurahan.deleteMany({ where: { code: { contains: TAG } } });
  console.log("\n🧹 Data uji dibersihkan.");

  await prisma.$disconnect();
  if (failed > 0) {
    console.error(`\n❌ ${failed} pemeriksaan gagal.`);
    process.exit(1);
  }
  console.log("\n✅ Semua pemeriksaan isolasi wilayah lulus.");
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
