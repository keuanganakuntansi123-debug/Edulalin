// @ts-nocheck
import "./load-env.mts";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const { resolveRegionByName, normalizeRwNumber, normalizeRtNumber } = await import(
  "../src/lib/region-resolve.ts"
);
const { getRegionTracking } = await import("../src/lib/region-tracking.ts");

let pass = 0;
let fail = 0;
function check(label, cond, extra = "") {
  if (cond) {
    pass += 1;
    console.log(`  OK   ${label}`);
  } else {
    fail += 1;
    console.log(`  FAIL ${label} ${extra}`);
  }
}

const stamp = Date.now().toString(36).toUpperCase();
const kelA = `UJI-A-${stamp}`;
const kelB = `UJI-B-${stamp}`;

async function main() {
  console.log("\n== Normalisasi nomor ==");
  check("rw 'rw 1' -> 01", normalizeRwNumber("rw 1") === "01");
  check("rw 'RW01' -> 01", normalizeRwNumber("RW01") === "01");
  check("rw 'Rw. 02' -> 02", normalizeRwNumber("Rw. 02") === "02");
  check("rt 'rt 3' -> 03", normalizeRtNumber("rt 3") === "03");

  console.log("\n== Siapkan dua kelurahan ==");
  const a = await prisma.kelurahan.create({
    data: {
      code: `KEL-${kelA}`,
      name: kelA,
      city: "KOTA UJI",
      province: "PROV UJI",
      status: "ACTIVE",
    },
  });
  const b = await prisma.kelurahan.create({
    data: {
      code: `KEL-${kelB}`,
      name: kelB,
      city: "KOTA UJI",
      province: "PROV UJI",
      status: "ACTIVE",
    },
  });
  check("kelurahan A dibuat", !!a.id);
  check("kelurahan B dibuat", !!b.id);

  console.log("\n== Resolusi teks: kelurahan tidak dikenal ==");
  const unknown = await resolveRegionByName({ kelurahanName: "TIDAK ADA WILAYAH INI" });
  check("kelurahan asing ditolak", unknown.ok === false);

  console.log("\n== Resolusi teks: RW dibuat otomatis di kelurahan yang benar ==");
  const r1 = await resolveRegionByName({
    kelurahanName: kelA.toLowerCase(),
    rwNumber: "rw 1",
    createMissingRw: true,
  });
  check("resolusi A ok", r1.ok === true, JSON.stringify(r1));
  check("kelurahan A terpilih", r1.ok && r1.kelurahanId === a.id);
  check("RW 01 dibuat", r1.ok && r1.rwNumber === "01" && r1.createdRw === true);

  const r2 = await resolveRegionByName({
    kelurahanName: kelB,
    rwNumber: "01",
    createMissingRw: true,
  });
  check("resolusi B ok", r2.ok === true);
  check("RW 01 di kelurahan B berbeda id", r2.ok && r1.ok && r2.rwId !== r1.rwId);

  console.log("\n== Resolusi teks: penulisan berbeda memakai RW yang sama ==");
  const r1b = await resolveRegionByName({
    kelurahanName: `  ${kelA.toLowerCase()}  `,
    rwNumber: "RW. 01",
    createMissingRw: true,
  });
  check("tidak membuat RW duplikat", r1b.ok && r1.ok && r1b.rwId === r1.rwId);
  check("tidak menandai createdRw", r1b.ok && r1b.createdRw === false);

  console.log("\n== Resolusi teks: RW belum terdaftar tanpa izin buat ==");
  const r3 = await resolveRegionByName({ kelurahanName: kelA, rwNumber: "09" });
  check("RW 09 ditolak", r3.ok === false && r3.field === "rwNumber");

  console.log("\n== Sinkronisasi akun murid ke wilayah ==");
  const muridA = await prisma.user.create({
    data: {
      name: `MURID A ${stamp}`,
      email: `murid.a.${stamp.toLowerCase()}@uji.local`,
      passwordHash: "x",
      role: "MURID",
      status: "ACTIVE",
      kelurahanId: r1.ok ? r1.kelurahanId : null,
      rwId: r1.ok ? r1.rwId : null,
      rt: normalizeRtNumber("rt 4"),
    },
  });
  const muridB = await prisma.user.create({
    data: {
      name: `MURID B ${stamp}`,
      email: `murid.b.${stamp.toLowerCase()}@uji.local`,
      passwordHash: "x",
      role: "MURID",
      status: "ACTIVE",
      kelurahanId: r2.ok ? r2.kelurahanId : null,
      rwId: r2.ok ? r2.rwId : null,
      rt: normalizeRtNumber("rt 7"),
    },
  });
  check("murid A tersimpan dengan RT 04", muridA.rt === "04");
  check("murid B tersimpan dengan RT 07", muridB.rt === "07");

  const guruA = await prisma.user.create({
    data: {
      name: `GURU A ${stamp}`,
      email: `guru.a.${stamp.toLowerCase()}@uji.local`,
      passwordHash: "x",
      role: "GURU",
      status: "ACTIVE",
      kelurahanId: r1.ok ? r1.kelurahanId : null,
      rwId: r1.ok ? r1.rwId : null,
    },
  });
  check("guru A terhubung ke RW 01 kelurahan A", guruA.rwId === (r1.ok ? r1.rwId : null));

  console.log("\n== Tracking wilayah ==");
  const tracking = await getRegionTracking();
  const trackA = tracking.kelurahan.find((k) => k.id === a.id);
  const trackB = tracking.kelurahan.find((k) => k.id === b.id);
  check("kelurahan A terpantau", !!trackA);
  check("kelurahan B terpantau", !!trackB);
  check("A punya 1 RW", trackA?.rwCount === 1, String(trackA?.rwCount));
  check("A punya 1 murid", trackA?.murid === 1, String(trackA?.murid));
  check("A punya 1 guru", trackA?.guru === 1, String(trackA?.guru));
  check("B punya 1 murid", trackB?.murid === 1, String(trackB?.murid));
  check("B punya 0 guru", trackB?.guru === 0, String(trackB?.guru));
  check(
    "RW 01 A dan RW 01 B terpisah",
    trackA?.rws[0]?.id !== trackB?.rws[0]?.id
  );

  console.log("\n== Bersihkan data uji ==");
  await prisma.user.deleteMany({
    where: { email: { contains: stamp.toLowerCase() } },
  });
  await prisma.rw.deleteMany({ where: { kelurahanId: { in: [a.id, b.id] } } });
  await prisma.kelurahan.deleteMany({ where: { id: { in: [a.id, b.id] } } });
  const leftover = await prisma.kelurahan.count({
    where: { id: { in: [a.id, b.id] } },
  });
  check("data uji terhapus", leftover === 0);

  console.log(`\nHasil: ${pass} lulus, ${fail} gagal`);
  if (fail > 0) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
