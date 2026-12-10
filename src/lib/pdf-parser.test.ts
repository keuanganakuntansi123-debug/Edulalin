import { describe, it, expect } from "vitest";
import {
  parseQuestionsFromLines,
  buildParseResult,
  extractGlobalKeyList,
  detectBoldOption,
  detectColoredOption,
  isBoldFont,
  joinItemsToLines,
  type RichLine,
} from "@/lib/pdf-parser";

const line = (text: string, fontName = "F1", color?: string): RichLine => ({ text, fontName, size: 12, color });

describe("parseQuestionsFromLines — pemisahan pertanyaan/opsi", () => {
  it("memisahkan nomor soal, pertanyaan, dan opsi A-D dengan benar", () => {
    const lines = [
      line("1. Berapa batas kecepatan di jalan tol?"),
      line("A. 40 km/jam"),
      line("B. 100 km/jam"),
      line("C. 60 km/jam"),
      line("D. 80 km/jam"),
      line("2. Apa arti lampu kuning?"),
      line("A. Berhenti"),
      line("B. Hati-hati"),
      line("C. Jalan terus"),
    ];
    const qs = parseQuestionsFromLines(lines);
    expect(qs).toHaveLength(2);
    expect(qs[0].text).toBe("Berapa batas kecepatan di jalan tol?");
    expect(qs[0].optionA).toBe("40 km/jam");
    expect(qs[0].optionB).toBe("100 km/jam");
    expect(qs[0].optionD).toBe("80 km/jam");
    expect(qs[0].optionB).not.toContain("Apa arti");
    expect(qs[1].text).toBe("Apa arti lampu kuning?");
    expect(qs[1].optionA).toBe("Berhenti");
    expect(qs[1].optionD).toBe("");
  });

  it("menggabungkan opsi yang terdiri dari beberapa baris ke opsi yang tepat", () => {
    const lines = [
      line("1. Jelaskan prosedur berkendara?"),
      line("A. Memeriksa kaca spion, lalu"),
      line("menyalakan lampu sein,"),
      line("dan menoleh ke belakang"),
      line("B. Langsung menekan gas"),
      line("C. Membunyikan klakson"),
      line("D. Menutup mata"),
    ];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.optionA).toBe("Memeriksa kaca spion, lalu menyalakan lampu sein, dan menoleh ke belakang");
    expect(q.optionB).toBe("Langsung menekan gas");
    expect(q.optionC).toBe("Membunyikan klakson");
    expect(q.optionD).toBe("Menutup mata");
  });

  it("menggabungkan pertanyaan multi-baris tanpa mencampur opsi", () => {
    const lines = [
      line("1. Apa yang harus dilakukan ketika"),
      line("menemui lampu lalu lintas berwarna merah?"),
      line("A. Berhenti"),
      line("B. Maju terus"),
      line("C. Belok kanan"),
    ];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.text).toBe("Apa yang harus dilakukan ketika menemui lampu lalu lintas berwarna merah?");
    expect(q.optionA).toBe("Berhenti");
  });

  it("mendukung opsi dengan pemisah ) dan :", () => {
    const lines = [line("1. Soal?"), line("A) Satu"), line("B) Dua"), line("C: Tiga"), line("D: Empat")];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.optionA).toBe("Satu");
    expect(q.optionB).toBe("Dua");
    expect(q.optionC).toBe("Tiga");
    expect(q.optionD).toBe("Empat");
  });

  it("memisahkan soal walau tanpa nomor, memakai penanda bullet", () => {
    const lines = [line("• Soal tanpa nomor?"), line("A. Satu"), line("B. Dua"), line("C. Tiga")];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.text).toBe("Soal tanpa nomor?");
    expect(q.optionC).toBe("Tiga");
  });

  it("menerima soal dengan hanya 3 opsi (D kosong)", () => {
    const lines = [line("1. Apa arti lampu kuning?"), line("A. Berhenti"), line("B. Hati-hati"), line("C. Jalan")];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.optionD).toBe("");
    expect(q.optionA).toBe("Berhenti");
  });
});

describe("parseQuestionsFromLines — deteksi kunci", () => {
  it("mendeteksi kunci dari blok Kunci Jawaban di akhir dokumen", () => {
    const lines = [
      line("1. Berapa batas kecepatan di jalan tol?"),
      line("A. 40 km/jam"),
      line("B. 100 km/jam"),
      line("C. 60 km/jam"),
      line("D. 80 km/jam"),
      line("2. Apa arti lampu kuning?"),
      line("A. Berhenti"),
      line("B. Hati-hati"),
      line("C. Jalan"),
      line("Kunci Jawaban: 1. B 2. B"),
    ];
    const qs = parseQuestionsFromLines(lines);
    expect(qs).toHaveLength(2);
    expect(qs[0].answer).toBe("B");
    expect(qs[0].answerSource).toBe("key");
    expect(qs[1].answer).toBe("B");
  });

  it("mendukung daftar kunci bergaya '1-A, 2-C'", () => {
    const lines = [
      line("1. Soal satu?"),
      line("A. x"),
      line("B. y"),
      line("C. z"),
      line("2. Soal dua?"),
      line("A. p"),
      line("B. q"),
      line("C. r"),
      line("Kunci: 1-A, 2-C"),
    ];
    const qs = parseQuestionsFromLines(lines);
    expect(qs[0].answer).toBe("A");
    expect(qs[1].answer).toBe("C");
  });

  it("mendukung daftar kunci vertikal (satu pasangan per baris)", () => {
    const lines = [
      line("1. Soal satu?"),
      line("A. x"),
      line("B. y"),
      line("C. z"),
      line("2. Soal dua?"),
      line("A. p"),
      line("B. q"),
      line("C. r"),
      line("Kunci Jawaban:"),
      line("1. A"),
      line("2. B"),
    ];
    const qs = parseQuestionsFromLines(lines);
    expect(qs[0].answer).toBe("A");
    expect(qs[1].answer).toBe("B");
  });

  it("mendukung kunci inline 'Jawaban: C'", () => {
    const lines = [
      line("1. Ibu kota Indonesia?"),
      line("A. Bandung"),
      line("B. Surabaya"),
      line("C. Jakarta"),
      line("D. Medan"),
      line("Jawaban: C"),
    ];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.answer).toBe("C");
    expect(q.answerSource).toBe("inline");
  });

  it("mendeteksi opsi yang dicetak tebal bila tepat satu berbeda", () => {
    const lines = [
      line("1. Alat pemantul cahaya pada sepeda?"),
      line("A. Reflektor", "F2-Bold"),
      line("B. Lampu"),
      line("C. Klakson"),
      line("D. Spion"),
    ];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.answer).toBe("A");
    expect(q.answerSource).toBe("bold");
  });

  it("mendeteksi opsi berwarna sebagai kunci (warna dari PDF)", () => {
    const lines = [
      line("1. Ibu kota Indonesia adalah?"),
      line("A. Bandung", "F1", "#000000"),
      line("B. Surabaya", "F1", "#000000"),
      line("C. Jakarta", "F1", "#ff0000"),
      line("D. Medan", "F1", "#000000"),
    ];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.answer).toBe("C");
    expect(q.answerSource).toBe("color");
  });

  it("mengutamakan daftar kunci daripada warna", () => {
    const lines = [
      line("1. Soal?"),
      line("A. Satu", "F1", "#000000"),
      line("B. Dua", "F1", "#ff0000"),
      line("C. Tiga", "F1", "#000000"),
      line("D. Empat", "F1", "#000000"),
      line("Kunci Jawaban: 1. A"),
    ];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.answer).toBe("A");
    expect(q.answerSource).toBe("key");
  });

  it("tidak menebak bila lebih dari satu opsi berbeda font", () => {
    const lines = [
      line("1. Pilih jawaban:"),
      line("A. Satu", "F2-Bold"),
      line("B. Dua", "F2-Bold"),
      line("C. Tiga"),
      line("D. Empat"),
    ];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.answer).toBeUndefined();
  });

  it("tidak menebak bila tidak ada tanda apapun", () => {
    const lines = [line("1. Pilih jawaban:"), line("A. Satu"), line("B. Dua"), line("C. Tiga"), line("D. Empat")];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.answer).toBeUndefined();
    expect(q.answerSource).toBeUndefined();
  });

  it("mengabaikan kunci yang menunjuk opsi kosong", () => {
    const lines = [line("1. Soal tanpa opsi D?"), line("A. Satu"), line("B. Dua"), line("C. Tiga"), line("Kunci Jawaban: 1. D")];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.answer).toBeUndefined();
  });

  it("memisahkan pembahasan dari opsi berikutnya", () => {
    const lines = [
      line("1. Soalnya?"),
      line("A. Satu"),
      line("B. Dua"),
      line("C. Tiga"),
      line("Pembahasan: karena alasan tertentu."),
      line("Kunci Jawaban: 1. A"),
    ];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.answer).toBe("A");
    expect(q.explanation).toContain("alasan tertentu");
  });

  it("tidak salah membaca kata 'jawaban' di dalam pertanyaan sebagai daftar kunci", () => {
    const lines = [
      line("1. Manakah jawaban yang benar tentang rambu berhenti?"),
      line("A. Berhenti sejenak"),
      line("B. Terus jalan"),
      line("C. Belok"),
      line("D. Mundur"),
    ];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.text).toBe("Manakah jawaban yang benar tentang rambu berhenti?");
    expect(q.answer).toBeUndefined();
    expect(q.optionA).toBe("Berhenti sejenak");
    expect(q.optionD).toBe("Mundur");
  });

  it("melanjutkan soal yang terpotong pergantian halaman (pernyataan berlanjut)", () => {
    // Simulasi: halaman 1 berakhir di tengah opsi, halaman 2 melanjutkan teks.
    const lines = [
      line("1. Ketika berkendara di malam hari, hal yang harus"),
      line("dilakukan adalah menyalakan"),
      line("A. Lampu utama"),
      line("dan lampu kota"),
      line("B. Lampu hazard"),
      line("C. Klakson"),
    ];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.optionA).toBe("Lampu utama dan lampu kota");
    expect(q.optionB).toBe("Lampu hazard");
    expect(q.optionC).toBe("Klakson");
  });
});

describe("buildParseResult — laporan tanpa kunci", () => {
  it("PDF tanpa kunci → SEMUA soal berstatus belum memiliki kunci", () => {
    const lines = [
      line("1. Soal satu?"),
      line("A. x"),
      line("B. y"),
      line("C. z"),
      line("2. Soal dua?"),
      line("A. p"),
      line("B. q"),
      line("C. r"),
      line("3. Soal tiga?"),
      line("A. m"),
      line("B. n"),
      line("C. o"),
    ];
    const { questions, report } = buildParseResult(lines);
    expect(questions).toHaveLength(3);
    expect(questions.every((q) => q.answer === undefined)).toBe(true);
    expect(report.withAnswer).toBe(0);
    expect(report.missingAnswer).toBe(3);
    expect(report.keysComplete).toBe(false);
    expect(report.hasGlobalKeyList).toBe(false);
  });

  it("kunci lengkap → report.keysComplete true", () => {
    const lines = [
      line("1. Soal satu?"),
      line("A. x"),
      line("B. y"),
      line("C. z"),
      line("2. Soal dua?"),
      line("A. p"),
      line("B. q"),
      line("C. r"),
      line("Kunci Jawaban: 1. A 2. B"),
    ];
    const { report } = buildParseResult(lines);
    expect(report.keysComplete).toBe(true);
    expect(report.withAnswer).toBe(2);
    expect(report.hasGlobalKeyList).toBe(true);
    expect(report.dominantSource).toBe("key");
  });

  it("menghitung kunci tidak valid yang menunjuk opsi kosong", () => {
    const lines = [line("1. Soal satu?"), line("A. x"), line("B. y"), line("C. z"), line("Kunci Jawaban: 1. D")];
    const { report } = buildParseResult(lines);
    expect(report.invalidKeys).toBe(1);
    expect(report.keysComplete).toBe(false);
  });
});

describe("extractGlobalKeyList", () => {
  it("mengembalikan peta kunci dan menandai baris kunci sebagai noise", () => {
    const lines = [line("1. Soal?"), line("A. x"), line("B. y"), line("C. z"), line("Kunci Jawaban: 1. B")];
    const { map, noise } = extractGlobalKeyList(lines);
    expect(map.get(1)).toBe("B");
    expect(noise.has(4)).toBe(true);
  });

  it("tidak menemukan kunci bila tidak ada header/pasangan", () => {
    const { map } = extractGlobalKeyList([line("1. Soal?"), line("A. x"), line("B. y")]);
    expect(map.size).toBe(0);
  });
});

describe("isBoldFont", () => {
  it("mengenali nama font tebal", () => {
    expect(isBoldFont("F2-Bold")).toBe(true);
    expect(isBoldFont("Helvetica-Black")).toBe(true);
    expect(isBoldFont("ABCDEE+TimesNewRoman-BoldMT")).toBe(true);
  });
  it("mengabaikan font normal", () => {
    expect(isBoldFont("F1")).toBe(false);
    expect(isBoldFont("Helvetica")).toBe(false);
  });
});

describe("detectBoldOption", () => {
  it("mengembalikan null untuk kurang dari 3 opsi", () => {
    const opts = new Map([
      ["A", { text: "x", fontName: "F1" }],
      ["B", { text: "y", fontName: "F2" }],
    ]);
    expect(detectBoldOption(opts)).toBeNull();
  });

  it("mendeteksi tepat satu opsi bold", () => {
    const opts = new Map([
      ["A", { text: "x", fontName: "F1" }],
      ["B", { text: "y", fontName: "F2-Bold" }],
      ["C", { text: "z", fontName: "F1" }],
      ["D", { text: "w", fontName: "F1" }],
    ]);
    expect(detectBoldOption(opts)).toBe("B");
  });

  it("tidak menebak bila semua opsi bold", () => {
    const opts = new Map([
      ["A", { text: "x", fontName: "F2-Bold" }],
      ["B", { text: "y", fontName: "F2-Bold" }],
      ["C", { text: "z", fontName: "F2-Bold" }],
    ]);
    expect(detectBoldOption(opts)).toBeNull();
  });
});

describe("detectColoredOption", () => {
  it("mengembalikan opsi berwarna tunggal", () => {
    const opts = new Map([
      ["A", { text: "x", fontName: "F1", color: "#000000" }],
      ["B", { text: "y", fontName: "F1", color: "#ff0000" }],
      ["C", { text: "z", fontName: "F1", color: "#000000" }],
    ]);
    expect(detectColoredOption(opts)).toBe("B");
  });

  it("mengabaikan warna abu-abu gelap (dianggap teks biasa)", () => {
    const opts = new Map([
      ["A", { text: "x", fontName: "F1", color: "#222222" }],
      ["B", { text: "y", fontName: "F1", color: "#333333" }],
      ["C", { text: "z", fontName: "F1", color: "#444444" }],
    ]);
    expect(detectColoredOption(opts)).toBeNull();
  });

  it("mengembalikan null bila lebih dari satu opsi berwarna", () => {
    const opts = new Map([
      ["A", { text: "x", fontName: "F1", color: "#ff0000" }],
      ["B", { text: "y", fontName: "F1", color: "#00ff00" }],
      ["C", { text: "z", fontName: "F1", color: "#000000" }],
    ]);
    expect(detectColoredOption(opts)).toBeNull();
  });
});

describe("joinItemsToLines", () => {
  it("menggabungkan potongan teks pada baris yang sama berdasarkan Y", () => {
    const items = [
      { str: "Halo", transform: [1, 0, 0, 12, 72, 700], fontName: "F1" },
      { str: " dunia", transform: [1, 0, 0, 12, 100, 700], fontName: "F1" },
      { str: "Baris dua", transform: [1, 0, 0, 12, 72, 680], fontName: "F1" },
    ];
    const lines = joinItemsToLines(items);
    expect(lines.map((l) => l.text)).toEqual(["Halo dunia", "Baris dua"]);
  });
});
