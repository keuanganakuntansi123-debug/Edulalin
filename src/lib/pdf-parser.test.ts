import { describe, it, expect } from "vitest";
import {
  parseQuestionsFromLines,
  detectBoldOption,
  detectColoredOption,
  joinItemsToLines,
  type RichLine,
} from "@/lib/pdf-parser";

const line = (text: string, fontName = "F1", color?: string): RichLine => ({ text, fontName, size: 12, color });

describe("parseQuestionsFromLines", () => {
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
      line("A. Reflektor", "F2-bold"),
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

  it("mengutamakan blok kunci daripada warna", () => {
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
      line("A. Satu", "F2-bold"),
      line("B. Dua", "F2-bold"),
      line("C. Tiga"),
      line("D. Empat"),
    ];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.answer).toBeUndefined();
  });

  it("tidak menebak bila tidak ada tanda apapun", () => {
    const lines = [
      line("1. Pilih jawaban:"),
      line("A. Satu"),
      line("B. Dua"),
      line("C. Tiga"),
      line("D. Empat"),
    ];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.answer).toBeUndefined();
    expect(q.answerSource).toBeUndefined();
  });

  it("menerima soal dengan hanya 3 opsi (D kosong)", () => {
    const lines = [
      line("1. Apa arti lampu kuning?"),
      line("A. Berhenti"),
      line("B. Hati-hati"),
      line("C. Jalan"),
    ];
    const [q] = parseQuestionsFromLines(lines);
    expect(q.optionD).toBe("");
    expect(q.optionA).toBe("Berhenti");
  });

  it("mengabaikan kunci yang menunjuk opsi kosong", () => {
    const lines = [
      line("1. Soal tanpa opsi D?"),
      line("A. Satu"),
      line("B. Dua"),
      line("C. Tiga"),
      line("Kunci Jawaban: 1. D"),
    ];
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
});

describe("detectBoldOption", () => {
  it("mengembalikan null untuk kurang dari 3 opsi", () => {
    const opts = new Map([
      ["A", { text: "x", fontName: "F1" }],
      ["B", { text: "y", fontName: "F2" }],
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
