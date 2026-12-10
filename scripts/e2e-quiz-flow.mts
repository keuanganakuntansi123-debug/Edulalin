// @ts-nocheck
/**
 * E2E alur "Kelola Kuis" — unggah PDF → deteksi kunci otomatis → terbitkan →
 * murid mengerjakan → penilaian otomatis → sinkronisasi hasil lintas aktor.
 *
 * Membuat data uji sementara (PDF, kuis, murid) dengan tanda unik, memverifikasi
 * seluruh tahap, lalu membersihkan semuanya. Tidak menyentuh data riil.
 * Jalankan: npx tsx scripts/e2e-quiz-flow.mts
 */
import "./load-env.mts";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { hashPassword } from "../src/lib/password.ts";
import { saveUploadedFile, removeStoredFile } from "../src/lib/storage.ts";
import { extractQuestionsFromPdf } from "../src/lib/pdf-parser.ts";
import { submitQuiz } from "../src/lib/quiz-service.ts";
import { countInvalidKeys, isValidKey } from "../src/lib/quiz-keys.ts";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const TAG = `E2E-KUIS-${Date.now()}`;
const storedNames: string[] = [];
let failed = 0;

function assert(cond: boolean, label: string) {
  if (cond) console.log(`  OK   ${label}`);
  else {
    failed++;
    console.log(`  FAIL ${label}`);
  }
}

/**
 * Bangun PDF soal sederhana: Q1 (3 opsi, kunci lewat blok akhir),
 * Q2 (kunci via cetak tebal), Q3 (kunci via teks inline "Jawaban: C").
 */
function buildPdf(): Buffer {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const lines: string[] = [];
  let y = 780;
  const push = (text: string, font: "F1" | "F2") => {
    lines.push("BT", `/${font} 12 Tf`, `1 0 0 1 72 ${y} Tm`, `(${esc(text)}) Tj`, "ET");
    y -= 18;
  };
  push("1. Berapa batas kecepatan maksimum di jalan tol?", "F1");
  push("A. 40 km/jam", "F1");
  push("B. 100 km/jam", "F1");
  push("C. 60 km/jam", "F1");
  push("D. 80 km/jam", "F1");
  push("2. Alat pemantul cahaya pada sepeda?", "F1");
  push("A. Reflektor", "F1");
  push("B. Lampu", "F2");
  push("C. Klakson", "F1");
  push("D. Spion", "F1");
  push("3. Ibu kota Indonesia?", "F1");
  push("A. Bandung", "F1");
  push("B. Surabaya", "F1");
  push("C. Jakarta", "F1");
  push("Jawaban: C", "F1");
  push("Kunci Jawaban: 1. B", "F1");

  const content = lines.join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

/** Bangun PDF generik dari daftar baris teks (font F1/F2). */
function buildSimplePdf(rows: { text: string; font?: "F1" | "F2" }[]): Buffer {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const lines: string[] = [];
  let y = 780;
  for (const r of rows) {
    lines.push("BT", `/${r.font ?? "F1"} 12 Tf`, `1 0 0 1 72 ${y} Tm`, `(${esc(r.text)}) Tj`, "ET");
    y -= 18;
  }
  const content = lines.join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

async function main() {
  console.log(`\n=== E2E KELOLA KUIS (${TAG}) ===`);

  const admin = await prisma.user.findFirst({ where: { role: "ADMIN", status: "ACTIVE", deletedAt: null } });
  if (!admin) throw new Error("Tidak ada admin aktif untuk dijadikan pemilik file");

  const schoolA = await prisma.school.findFirst({
    where: { educationLevel: "SMA", status: "ACTIVE", deletedAt: null },
  });
  if (!schoolA) throw new Error("Butuh sekolah SMA aktif");
  const schoolB = await prisma.school.findFirst({
    where: { educationLevel: "SMA", status: "ACTIVE", deletedAt: null, id: { not: schoolA.id } },
  });

  const quizIds: string[] = [];
  const userIds: string[] = [];
  let fileId: string | null = null;

  try {
    // [1] Unggah PDF & ekstraksi soal + kunci otomatis.
    console.log("\n[1] Unggah PDF + ekstraksi soal & kunci otomatis");
    const pdf = buildPdf();
    const file = new File([pdf], `${TAG}.pdf`, { type: "application/pdf" });
    const saved = await saveUploadedFile({ file, kind: "QUIZ_PDF", ownerId: admin.id });
    fileId = saved.id;
    storedNames.push(saved.storedName);
    assert(Boolean(saved.storedName), "PDF tersimpan (storage)");

    const extract = await extractQuestionsFromPdf(saved.storedName);
    assert(extract.ok === true, "Ekstraksi PDF berhasil");
    const qs = extract.ok ? extract.questions : [];
    assert(qs.length === 3, `3 soal terbaca (dapat ${qs.length})`);
    assert(qs[0]?.answer === "B" && qs[0]?.answerSource === "key", "Soal 1: kunci B dari blok kunci");
    assert(qs[1]?.answer === "B" && qs[1]?.answerSource === "bold", "Soal 2: kunci B dari cetak tebal");
    assert(qs[2]?.answer === "C" && qs[2]?.answerSource === "inline", "Soal 3: kunci C dari teks inline");
    assert(qs[2]?.optionD === "", "Soal 3: hanya 3 opsi (D kosong) — tidak wajib D");

    // [2] Simpan draf kuis + soal (meniru /api/quiz-pdf-create).
    console.log("\n[2] Buat draf kuis dari hasil ekstraksi");
    const quiz = await prisma.quiz.create({
      data: {
        title: TAG,
        sourceType: "PDF",
        sourceFileId: saved.id,
        educationLevel: "SMA",
        status: "DRAFT",
        minScore: 70,
        quizToSchools: { create: [{ schoolId: schoolA.id }] },
      },
    });
    quizIds.push(quiz.id);
    await prisma.quizQuestion.createMany({
      data: qs.map((q, i) => ({
        quizId: quiz.id,
        text: q.text,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctOption: q.answer ?? null,
        order: i + 1,
      })),
    });
    const created = await prisma.quizQuestion.findMany({ where: { quizId: quiz.id }, orderBy: { order: "asc" } });
    assert(created.length === 3 && created.every((q) => q.correctOption), "Semua soal tersimpan dengan kunci benar");

    // [2b] PDF tanpa kunci → seluruh soal berstatus belum memiliki kunci.
    console.log("\n[2b] PDF tanpa kunci jawaban → SEMUA soal tanpa kunci");
    const noKeyPdf = buildSimplePdf([
      { text: "1. Soal satu tanpa kunci?" },
      { text: "A. x" },
      { text: "B. y" },
      { text: "C. z" },
      { text: "2. Soal dua tanpa kunci?" },
      { text: "A. p" },
      { text: "B. q" },
      { text: "C. r" },
    ]);
    const noKeyFile = new File([noKeyPdf], `${TAG}-nokey.pdf`, { type: "application/pdf" });
    const noKeySaved = await saveUploadedFile({ file: noKeyFile, kind: "QUIZ_PDF", ownerId: admin.id });
    storedNames.push(noKeySaved.storedName);
    const noKeyExtract = await extractQuestionsFromPdf(noKeySaved.storedName);
    assert(noKeyExtract.ok === true, "Ekstraksi PDF tanpa kunci berhasil");
    const noKeyQs = noKeyExtract.ok ? noKeyExtract.questions : [];
    assert(noKeyQs.length === 2, `2 soal terbaca (dapat ${noKeyQs.length})`);
    assert(noKeyQs.every((q) => !q.answer), "SEMUA soal tanpa kunci (tidak menebak)");
    assert(
      noKeyExtract.ok && noKeyExtract.report.keysComplete === false && noKeyExtract.report.missingAnswer === 2,
      "Report menandai kunci belum lengkap"
    );
    await prisma.uploadedFile.deleteMany({ where: { id: noKeySaved.id } });

    // [2c] PDF format berbeda: opsi multi-baris & pemisah ) serta kunci vertikal.
    console.log("\n[2c] PDF multi-baris & format kunci berbeda");
    const multiPdf = buildSimplePdf([
      { text: "1. Prosedur sebelum berbelok adalah?" },
      { text: "A. Memeriksa spion," },
      { text: "menyalakan sein," },
      { text: "menoleh ke belakang" },
      { text: "B) Langsung menekan gas" },
      { text: "C: Membunyikan klakson" },
      { text: "2. Fungsi lampu hazard?" },
      { text: "A. Hiasan" },
      { text: "B. Penanda darurat" },
      { text: "C. Penerangan" },
      { text: "Kunci Jawaban:" },
      { text: "1. A" },
      { text: "2. B" },
    ]);
    const multiFile = new File([multiPdf], `${TAG}-multi.pdf`, { type: "application/pdf" });
    const multiSaved = await saveUploadedFile({ file: multiFile, kind: "QUIZ_PDF", ownerId: admin.id });
    storedNames.push(multiSaved.storedName);
    const multiExtract = await extractQuestionsFromPdf(multiSaved.storedName);
    assert(multiExtract.ok === true, "Ekstraksi PDF multi-baris berhasil");
    const mq = multiExtract.ok ? multiExtract.questions : [];
    assert(mq.length === 2, `2 soal terbaca (dapat ${mq.length})`);
    assert(
      mq[0]?.optionA === "Memeriksa spion, menyalakan sein, menoleh ke belakang",
      `Opsi multi-baris tergabung rapi (dapat: ${mq[0]?.optionA})`
    );
    assert(mq[0]?.optionB === "Langsung menekan gas", "Pemisah ')' terdeteksi untuk opsi B");
    assert(mq[0]?.optionC === "Membunyikan klakson", "Pemisah ':' terdeteksi untuk opsi C");
    assert(
      mq[0]?.answer === "A" && mq[1]?.answer === "B",
      `Kunci vertikal terbaca (1=A, 2=B) → ${mq[0]?.answer}, ${mq[1]?.answer}`
    );
    await prisma.uploadedFile.deleteMany({ where: { id: multiSaved.id } });

    // [3] Guard: draf tanpa kunci tidak boleh diterbitkan.
    console.log("\n[3] Guard terbitkan kuis bila ada soal tanpa kunci");
    const draft = await prisma.quiz.create({ data: { title: `${TAG}-draft`, educationLevel: "SMA", status: "DRAFT" } });
    quizIds.push(draft.id);
    await prisma.quizQuestion.create({
      data: { quizId: draft.id, text: "Soal tanpa kunci?", optionA: "a", optionB: "b", optionC: "c", optionD: "d", correctOption: null, order: 1 },
    });
    const missing = await prisma.quizQuestion.count({ where: { quizId: draft.id, correctOption: null } });
    assert(missing === 1, "Draf dengan 1 soal tanpa kunci terdeteksi (diblokir terbit)");
    const draftQuestions = await prisma.quizQuestion.findMany({
      where: { quizId: draft.id },
      select: { correctOption: true, optionA: true, optionB: true, optionC: true, optionD: true },
    });
    assert(countInvalidKeys(draftQuestions) === 1, "countInvalidKeys menolak draf tanpa kunci");
    await prisma.quiz.update({ where: { id: draft.id }, data: { status: "DRAFT" } });

    // Guard juga berlaku untuk kunci yang menunjuk opsi kosong.
    const ghostQuiz = await prisma.quiz.create({ data: { title: `${TAG}-ghost`, educationLevel: "SMA", status: "DRAFT" } });
    quizIds.push(ghostQuiz.id);
    await prisma.quizQuestion.create({
      data: { quizId: ghostQuiz.id, text: "Kunci menunjuk D kosong?", optionA: "a", optionB: "b", optionC: "c", optionD: "", correctOption: "D", order: 1 },
    });
    const ghostQ = await prisma.quizQuestion.findFirst({ where: { quizId: ghostQuiz.id } });
    assert(ghostQ !== null && isValidKey(ghostQ) === false, "Kunci yang menunjuk opsi kosong dianggap tidak valid");

    await prisma.quiz.update({ where: { id: quiz.id }, data: { status: "ACTIVE" } });
    const pub = await prisma.quiz.findUnique({ where: { id: quiz.id } });
    assert(pub?.status === "ACTIVE", "Kuis utama diterbitkan (ACTIVE)");

    // [4] Murid sekolah A mengerjakan benar semua → 100 & lulus.
    console.log("\n[4] Penilaian otomatis memakai kunci jawaban");
    const pw = await hashPassword("ui123456");
    const muridA = await prisma.user.create({
      data: {
        email: `tmp.e2e.a.${Date.now()}@edulalin.test`,
        name: "Murid E2E A",
        passwordHash: pw,
        role: "MURID",
        educationLevel: "SMA",
        classLevel: "10",
        schoolId: schoolA.id,
        status: "ACTIVE",
        verifiedAt: new Date(),
        birthDate: new Date("2005-01-01"),
      },
    });
    userIds.push(muridA.id);
    const actorA = { id: muridA.id, name: muridA.name, role: "MURID" as const, schoolId: schoolA.id, educationLevel: "SMA", birthDate: muridA.birthDate };

    const att1 = await prisma.quizAttempt.create({ data: { quizId: quiz.id, userId: muridA.id, status: "IN_PROGRESS" } });
    const r1 = await submitQuiz(actorA, {
      attemptId: att1.id,
      answers: created.map((q) => ({ questionId: q.id, selectedOption: q.correctOption as "A" | "B" | "C" | "D" })),
    });
    assert(r1.success && r1.result.score === 100 && r1.result.passed === true, `Semua benar → 100 & lulus (${r1.success ? r1.result.score : r1.message})`);

    // [5] Satu jawaban salah → 67 & tidak lulus.
    const att2 = await prisma.quizAttempt.create({ data: { quizId: quiz.id, userId: muridA.id, status: "IN_PROGRESS" } });
    const wrong: "A" | "B" | "C" | "D" = created[0].correctOption === "A" ? "B" : "A";
    const r2 = await submitQuiz(actorA, {
      attemptId: att2.id,
      answers: [
        { questionId: created[0].id, selectedOption: wrong },
        { questionId: created[1].id, selectedOption: created[1].correctOption as "A" | "B" | "C" | "D" },
        { questionId: created[2].id, selectedOption: created[2].correctOption as "A" | "B" | "C" | "D" },
      ],
    });
    assert(r2.success && r2.result.score === 67 && r2.result.passed === false, `1 salah dari 3 → 67 & tidak lulus (${r2.success ? r2.result.score : r2.message})`);

    // [6] Isolasi sekolah — murid sekolah lain ditolak.
    console.log("\n[6] Isolasi sekolah (murid sekolah lain ditolak)");
    if (schoolB) {
      const muridB = await prisma.user.create({
        data: {
          email: `tmp.e2e.b.${Date.now()}@edulalin.test`,
          name: "Murid E2E B",
          passwordHash: pw,
          role: "MURID",
          educationLevel: "SMA",
          classLevel: "10",
          schoolId: schoolB.id,
          status: "ACTIVE",
          verifiedAt: new Date(),
          birthDate: new Date("2005-01-01"),
        },
      });
      userIds.push(muridB.id);
      const attB = await prisma.quizAttempt.create({ data: { quizId: quiz.id, userId: muridB.id, status: "IN_PROGRESS" } });
      const rB = await submitQuiz(
        { id: muridB.id, name: muridB.name, role: "MURID", schoolId: schoolB.id, educationLevel: "SMA", birthDate: muridB.birthDate },
        { attemptId: attB.id, answers: [{ questionId: created[0].id, selectedOption: "B" }] }
      );
      assert(rB.success === false, "Murid sekolah lain ditolak (Akses ditolak)");
      await prisma.quizAnswer.deleteMany({ where: { attemptId: attB.id } });
      await prisma.quizAttempt.delete({ where: { id: attB.id } });
    } else {
      console.log("  SKIP tidak ada sekolah SMA kedua untuk uji isolasi");
    }

    // [7] Sinkronisasi hasil ke aktor lain (guru & polisi, read-only).
    console.log("\n[7] Sinkronisasi hasil ke guru & polisi");
    const guruView = await prisma.quizAttempt.findMany({
      where: { quizId: quiz.id, status: "COMPLETED", user: { schoolId: schoolA.id, role: "MURID" } },
    });
    assert(guruView.length === 2, `Guru sekolah A melihat 2 pengerjaan (dapat ${guruView.length})`);
    const polisiView = await prisma.quizAttempt.findMany({ where: { quizId: quiz.id, status: "COMPLETED", user: { role: "MURID" } } });
    assert(polisiView.length === 2, `Polisi melihat 2 pengerjaan murid (dapat ${polisiView.length})`);
    const notif = await prisma.notification.count({ where: { body: { contains: TAG } } });
    assert(notif > 0, `Notifikasi hasil terkirim ke penerima terkait (${notif} baris)`);
  } finally {
    // [8] Bersihkan seluruh data uji.
    console.log("\n[8] Bersihkan data uji");
    await prisma.notification.deleteMany({ where: { body: { contains: TAG } } }).catch(() => undefined);
    for (const id of quizIds) {
      await prisma.quizAnswer.deleteMany({ where: { attempt: { is: { quizId: id } } } }).catch(() => undefined);
      await prisma.quizAttempt.deleteMany({ where: { quizId: id } }).catch(() => undefined);
      await prisma.quizQuestion.deleteMany({ where: { quizId: id } }).catch(() => undefined);
      await prisma.quizToSchool.deleteMany({ where: { quizId: id } }).catch(() => undefined);
      await prisma.activityLog.deleteMany({ where: { entityId: id } }).catch(() => undefined);
      await prisma.quiz.deleteMany({ where: { id } }).catch(() => undefined);
    }
    if (userIds.length) {
      await prisma.activityLog.deleteMany({ where: { actorId: { in: userIds } } }).catch(() => undefined);
      await prisma.user.deleteMany({ where: { id: { in: userIds } } }).catch(() => undefined);
    }
    for (const s of storedNames) await removeStoredFile(s).catch(() => undefined);
    if (fileId) await prisma.uploadedFile.deleteMany({ where: { id: fileId } }).catch(() => undefined);

    const leftover = await prisma.quiz.count({ where: { title: { startsWith: TAG } } });
    assert(leftover === 0, "Data kuis uji terhapus bersih");
  }

  console.log(`\n=== ${failed === 0 ? "SEMUA LULUS" : `${failed} GAGAL`} ===`);
}

main()
  .catch((e) => {
    console.error("E2E gagal:", e);
    failed++;
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => undefined);
    process.exit(failed === 0 ? 0 : 1);
  });
