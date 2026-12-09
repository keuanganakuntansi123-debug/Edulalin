import fs from "node:fs/promises";

export type ParsedQuestion = {
  text: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  answer?: string; // 'A' | 'B' | 'C' | 'D' bila terbaca dari PDF
  explanation?: string; // pembahasan bila tersedia di PDF
  answerSource?: "bold" | "key" | "inline" | "color"; // darimana kunci dideteksi
};

/** Baris kaya hasil ekstraksi PDF: teks + nama font (untuk deteksi cetak tebal). */
export type RichLine = {
  text: string;
  fontName: string;
  size: number;
  color?: string; // warna teks (mis. "#ff0000") bila terbaca
};

/** Segmen teks hasil operator list pdfjs (untuk memetakan warna teks). */
export type ColorRun = {
  text: string;
  x: number;
  y: number;
  color: string;
};

export type OptionMeta = { text: string; fontName: string; color?: string };

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

type PdfTextItem = {
  str?: string;
  transform?: number[];
  fontName?: string;
  hasEOL?: boolean;
};
type PdfDocumentLike = {
  numPages: number;
  getPage: (n: number) => Promise<{
    getTextContent: () => Promise<{ items: unknown[] }>;
    getOperatorList: () => Promise<{ fnArray: number[]; argsArray: unknown[][] }>;
  }>;
  destroy: () => Promise<void>;
};

// Konstanta operator pdfjs (nilainya stabil pada OPS).
const OPS_SET_FILL_RGB = 59;
const OPS_SET_TEXT_MATRIX = 42;
const OPS_SHOW_TEXT = 44;

/**
 * Petakan warna teks per segmen dari operator list pdfjs. Operator
 * `setFillRGBColor` mengubah warna aktif; matriks teks & glyph menentukan
 * posisi/tulisan sehingga warna dapat dipetakan ke baris teks.
 */
function runsFromOperatorList(ops: { fnArray: number[]; argsArray: unknown[][] }): ColorRun[] {
  let color = "#000000";
  let tm: number[] | null = null;
  const runs: ColorRun[] = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i];
    if (fn === OPS_SET_FILL_RGB && typeof args[0] === "string") {
      color = args[0];
    } else if (fn === OPS_SET_TEXT_MATRIX && args[0] && typeof args[0] === "object") {
      const m = args[0] as Record<string, number>;
      tm = [m[0], m[1], m[2], m[3], m[4], m[5]];
    } else if (fn === OPS_SHOW_TEXT && Array.isArray(args[0]) && tm) {
      const glyphs = args[0] as { unicode?: string }[];
      const text = glyphs.map((g) => g.unicode ?? "").join("");
      if (text.trim()) runs.push({ text, x: tm[4], y: tm[5], color });
    }
  }
  return runs;
}

/**
 * Gabungkan item teks pdfjs menjadi baris-baris berdasarkan koordinat Y
 * (dan penanda hasEOL), sekaligus menyimpan nama font tiap baris.
 */
export function joinItemsToLines(raw: unknown[], colorRuns?: ColorRun[]): RichLine[] {
  const items = (raw as PdfTextItem[]).filter(
    (it) => typeof it.str === "string" && it.str.length > 0 && it.transform
  );
  if (items.length === 0) return [];

  const colorLookup = new Map<string, string>();
  for (const r of colorRuns ?? []) {
    colorLookup.set(`${Math.round(r.x)}|${Math.round(r.y)}|${r.text}`, r.color);
  }
  const colorFor = (it: PdfTextItem): string | undefined => {
    const t = it.transform!;
    const exact = colorLookup.get(`${Math.round(t[4])}|${Math.round(t[5])}|${it.str ?? ""}`);
    if (exact) return exact;
    // Fallback: cocokkan hanya berdasarkan posisi (teks baris bisa terpecah).
    for (const [key, color] of colorLookup) {
      const [kx, ky] = key.split("|");
      if (Number(kx) === Math.round(t[4]) && Number(ky) === Math.round(t[5])) return color;
    }
    return undefined;
  };

  // Urutkan menurut urutan baca: atas→bawah (y turun), lalu kiri→kanan (x naik).
  const sorted = [...items].sort((a, b) => {
    const ya = a.transform![5];
    const yb = b.transform![5];
    if (Math.abs(ya - yb) > 2) return yb - ya;
    return a.transform![4] - b.transform![4];
  });

  const lines: RichLine[] = [];
  let cur: {
    text: string;
    fonts: Map<string, number>;
    size: number;
    y: number;
    colors: Set<string>;
  } | null = null;

  const dominantFont = (fonts: Map<string, number>): string => {
    let best = "";
    let max = -1;
    for (const [font, n] of fonts) {
      if (n > max) {
        max = n;
        best = font;
      }
    }
    return best;
  };

  const flush = () => {
    if (cur && cur.text.trim()) {
      lines.push({
        text: cur.text.replace(/\s+/g, " ").trim(),
        fontName: dominantFont(cur.fonts),
        size: cur.size,
        color: [...cur.colors].find((c) => !isBlackish(c)) ?? [...cur.colors][0],
      });
    }
    cur = null;
  };

  for (const it of sorted) {
    const t = it.transform!;
    const y = t[5];
    const size = Math.hypot(t[2], t[3]) || Math.abs(t[3]) || 0;
    const fontName = it.fontName ?? "";
    const str = it.str ?? "";
    const color = colorLookup.size > 0 ? colorFor(it) : undefined;
    if (!cur || Math.abs(cur.y - y) > 2) {
      flush();
      cur = {
        text: str,
        fonts: new Map(fontName ? [[fontName, 1]] : []),
        size,
        y,
        colors: new Set(color ? [color] : []),
      };
    } else {
      // Gabung pada baris yang sama; sisipkan spasi bila perlu.
      const needSpace = cur.text !== "" && !/\s$/.test(cur.text) && !/^\s/.test(str);
      cur.text += (needSpace ? " " : "") + str;
      if (fontName) cur.fonts.set(fontName, (cur.fonts.get(fontName) ?? 0) + 1);
      if (color) cur.colors.add(color);
    }
    if (it.hasEOL) flush();
  }
  flush();
  return lines;
}

/**
 * Kembalikan huruf opsi yang dicetak berbeda font dari mayoritas opsi,
 * hanya bila tepat satu yang berbeda (menghindari menebak saat ambigu).
 */
export function detectBoldOption(
  options: Map<string, { text: string; fontName: string }>
): string | null {
  const filled = [...options.entries()].filter(([, v]) => v.text.trim() && v.fontName);
  if (filled.length < 3) return null;

  const counts = new Map<string, number>();
  for (const [, v] of filled) counts.set(v.fontName, (counts.get(v.fontName) ?? 0) + 1);

  let dominant = "";
  let max = -1;
  for (const [font, n] of counts) {
    if (n > max) {
      max = n;
      dominant = font;
    }
  }

  const differing = filled.filter(([, v]) => v.fontName !== dominant).map(([k]) => k);
  return differing.length === 1 ? differing[0] : null;
}

/** Normalisasi warna (#rgb / #rrggbb / hitam) menjadi hex 6 digit huruf kecil. */
export function normalizeColor(color: string | undefined): string {
  if (!color) return "#000000";
  const c = color.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(c)) {
    return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`;
  }
  if (/^#[0-9a-f]{6}$/.test(c)) return c;
  return "#000000";
}

const isBlackish = (c: string) => {
  const hex = normalizeColor(c);
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return r < 80 && g < 80 && b < 80; // dianggap teks biasa
};

/**
 * Kembalikan huruf opsi yang berwarna berbeda dari mayoritas opsi
 * (mis. opsi merah/hijau sebagai penanda kunci). Hanya bila TEPAT satu
 * opsi yang berwarna (bukan hitam/abu) sementara sisanya hitam.
 */
export function detectColoredOption(options: Map<string, OptionMeta>): string | null {
  const filled = [...options.entries()].filter(([, v]) => v.text.trim() && v.color);
  if (filled.length < 3) return null;
  const colored = filled.filter(([, v]) => !isBlackish(v.color!)).map(([k]) => k);
  const black = filled.filter(([, v]) => isBlackish(v.color!));
  if (colored.length === 1 && black.length >= 2) return colored[0];
  return null;
}

/**
 * Susun soal pilihan ganda dari baris teks PDF yang sudah kaya font.
 * Murni (tanpa I/O) sehingga dapat diuji.
 *
 * Deteksi kunci jawaban (berurutan, prioritas dari yang paling pasti):
 *  1. Kunci eksplisit di akhir dokumen: "Kunci Jawaban: 1. A 2. B 3. C",
 *     "Kunci: 1-A, 2-B", atau daftar "1. A" pada blok kunci.
 *  2. Kunci inline setelah opsi soal: "Jawaban: B" / "Kunci: C".
 *  3. Opsi yang dicetak berwarna (mis. merah/hijau) sementara sisanya hitam.
 *  4. Opsi yang dicetak tebal / penekanan font berbeda (hanya bila TEPAT
 *     satu opsi yang berbeda — tidak menebak bila ambigu).
 */
export function parseQuestionsFromLines(lines: RichLine[]): ParsedQuestion[] {
  const clean = lines.map((l) => ({ ...l, text: l.text.trim() })).filter((l) => l.text);

  const answerByIndex = new Map<number, { value: string; source: "key" | "inline" }>();
  const noiseIndexes = new Set<number>();

  const keyHeaderRe = /(kunci|jawaban)\s*(jawaban)?\s*[:.]/i;
  const pairRegex = /(\d{1,3})\s*[.)\-:]?\s*([A-Da-d])(?![A-Za-z])/g;
  const inlineKeyRe = /^(?:kunci\s*jawaban|kunci|jawaban)\s*[:.]?\s*([A-Da-d])\b/i;
  const standalonePairRe = /^\s*(\d{1,3})\s*[.)\-:]?\s*([A-Da-d])\s*$/;

  // Pre-scan: blok kunci di akhir dokumen & baris pasangan "1. B 2. C ...".
  clean.forEach((line, idx) => {
    const isInlineOnly = inlineKeyRe.test(line.text) && !/\d/.test(line.text);
    if (isInlineOnly) return; // kunci inline per soal (sudah ditangani di loop)
    const isPairLine =
      keyHeaderRe.test(line.text) ||
      /^(?:\s*\d{1,3}\s*[.)\-:]?\s*[A-Da-d]\s*[\s,;|]*){2,}$/i.test(line.text) ||
      standalonePairRe.test(line.text);
    if (!isPairLine) return;
    const matches = [...line.text.matchAll(pairRegex)];
    if (matches.length === 0) return;
    for (const m of matches) {
      const n = Number(m[1]);
      const letter = m[2].toUpperCase();
      if (n >= 1 && OPTION_LETTERS.includes(letter as (typeof OPTION_LETTERS)[number])) {
        answerByIndex.set(n, { value: letter, source: "key" });
        noiseIndexes.add(idx);
      }
    }
  });

  const questions: ParsedQuestion[] = [];
  let current: {
    text: string;
    options: Map<string, OptionMeta>;
    explanation: string[];
    inlineAnswer: string | null;
    startIndex: number;
  } | null = null;

  const questionRe = /^(?:(\d{1,3})\s*[.)]\s*|\*\s*)(.+)$/;
  const optionRe = /^([A-Da-d])\s*[.)\]:]?\s*(.*)$/;
  const pembahasanRe = /^(?:pembahasan|penjelasan)\s*[:.\-]?\s*(.+)$/i;

  const pushCurrent = () => {
    if (current && current.options.size >= 3) {
      questions.push(finalizeQuestion(current, answerByIndex));
    }
    current = null;
  };

  for (let i = 0; i < clean.length; i++) {
    if (noiseIndexes.has(i)) continue; // baris pasangan kunci, bukan soal
    const line = clean[i];

    const inline = line.text.match(inlineKeyRe);
    if (inline && current && !/\d/.test(line.text)) {
      current.inlineAnswer = inline[1].toUpperCase();
      continue;
    }

    const qMatch = line.text.match(questionRe);
    if (qMatch) {
      pushCurrent();
      const num = qMatch[1] ? Number(qMatch[1]) : questions.length + 1;
      current = {
        text: qMatch[2].trim(),
        options: new Map(),
        explanation: [],
        inlineAnswer: null,
        startIndex: num,
      };
      continue;
    }
    if (!current) continue;

    const pembMatch = line.text.match(pembahasanRe);
    if (pembMatch) {
      current.explanation.push(pembMatch[1]);
      continue;
    }
    if (current.explanation.length > 0 && current.options.size > 0) {
      current.explanation.push(line.text); // lanjutan pembahasan
      continue;
    }

    const oMatch = line.text.match(optionRe);
    if (oMatch) {
      const key = oMatch[1].toUpperCase();
      if (OPTION_LETTERS.includes(key as (typeof OPTION_LETTERS)[number]) && !current.options.has(key)) {
        current.options.set(key, { text: oMatch[2].trim(), fontName: line.fontName, color: line.color });
      }
      continue;
    }

    if (current.options.size === 0) {
      current.text += " " + line.text; // lanjutan teks pertanyaan (belum ada opsi)
    }
  }
  pushCurrent();

  return questions;
}

function finalizeQuestion(
  current: {
    text: string;
    options: Map<string, OptionMeta>;
    explanation: string[];
    inlineAnswer: string | null;
    startIndex: number;
  },
  answerByIndex: Map<number, { value: string; source: "key" | "inline" }>
): ParsedQuestion {
  const get = (k: string) => current.options.get(k)?.text ?? "";

  let answer: string | undefined;
  let source: ParsedQuestion["answerSource"];

  const keyed = answerByIndex.get(current.startIndex);
  if (keyed && current.options.has(keyed.value) && get(keyed.value).trim()) {
    answer = keyed.value;
    source = keyed.source;
  } else if (current.inlineAnswer && current.options.has(current.inlineAnswer) && get(current.inlineAnswer).trim()) {
    answer = current.inlineAnswer;
    source = "inline";
  } else {
    // Deteksi warna terlebih dahulu (opsi berwarna tunggal), lalu cetak tebal.
    const colored = detectColoredOption(current.options);
    if (colored && get(colored).trim()) {
      answer = colored;
      source = "color";
    } else {
      const bold = detectBoldOption(current.options);
      if (bold && get(bold).trim()) {
        answer = bold;
        source = "bold";
      }
    }
  }

  return {
    text: current.text.trim(),
    optionA: get("A"),
    optionB: get("B"),
    optionC: get("C"),
    optionD: get("D"),
    answer,
    explanation: current.explanation.join(" ").trim() || undefined,
    answerSource: answer ? source : undefined,
  };
}

/** Fallback ekstraksi teks polos memakai pdf-parse (tanpa info font). */
async function readPdfLinesFallback(data: Buffer): Promise<RichLine[] | null> {
  try {
    const { ensurePdfGlobals } = await import("@/lib/pdf-setup");
    await ensurePdfGlobals();
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data });
    try {
      const text = await parser.getText();
      const raw = String(text.text ?? "");
      return raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((t) => ({ text: t, fontName: "", size: 0 }));
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  } catch {
    return null;
  }
}

/**
 * Baca PDF menjadi baris-baris teks yang menyertakan informasi font.
 * Memakai pdfjs-dist langsung agar dapat mendeteksi penekanan (cetak tebal)
 * pada opsi jawaban, berbeda dengan pdf-parse yang hanya menghasilkan teks polos.
 */
export async function readPdfLines(data: Buffer): Promise<RichLine[]> {
  const { ensurePdfGlobals } = await import("@/lib/pdf-setup");
  await ensurePdfGlobals();
  const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as unknown as {
    getDocument: (p: {
      data: Uint8Array;
      disableFontFace?: boolean;
      useSystemFonts?: boolean;
    }) => { promise: Promise<PdfDocumentLike> };
  };
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(data),
    disableFontFace: true,
    useSystemFonts: true,
  }).promise;

  const lines: RichLine[] = [];
  try {
    for (let pageNo = 1; pageNo <= doc.numPages; pageNo++) {
      const page = await doc.getPage(pageNo);
      const content = await page.getTextContent();
      let colorRuns: ColorRun[] = [];
      try {
        const ops = await page.getOperatorList();
        colorRuns = runsFromOperatorList(ops);
      } catch {
        colorRuns = [];
      }
      lines.push(...joinItemsToLines(content.items, colorRuns));
    }
  } finally {
    await doc.destroy().catch(() => undefined);
  }
  return lines;
}

/**
 * Ekstrak soal pilihan ganda dari PDF tersimpan (blob atau storage lokal).
 * Kunci jawaban dideteksi otomatis dari blok kunci atau opsi yang dicetak tebal.
 * Bila kunci tidak dapat dipastikan, `answer` dibiarkan kosong (tidak menebak).
 */
export async function extractQuestionsFromPdf(
  storedName: string
): Promise<{ ok: true; extracted: number; questions: ParsedQuestion[] } | { ok: false; error: string }> {
  const { getStoredFilePath } = await import("@/lib/storage");
  const { isBlobPathname, readBlobBuffer } = await import("@/lib/blob-storage");
  const isBlob = isBlobPathname(storedName);
  const filePath = isBlob ? null : await getStoredFilePath(storedName);
  const blobBuffer = isBlob ? await readBlobBuffer(storedName) : null;
  if (!filePath && !blobBuffer) {
    return { ok: false, error: "File tidak ditemukan di server" };
  }

  let data: Buffer;
  try {
    data = filePath ? await fs.readFile(filePath) : blobBuffer ?? Buffer.alloc(0);
  } catch (e) {
    return { ok: false, error: `Gagal membaca file PDF: ${e instanceof Error ? e.message : "tidak diketahui"}` };
  }
  if (data.length === 0) return { ok: false, error: "File PDF kosong" };

  let lines: RichLine[] = [];
  try {
    lines = await readPdfLines(data);
  } catch (e) {
    const fallback = await readPdfLinesFallback(data);
    if (!fallback) {
      return { ok: false, error: `Gagal membaca PDF: ${e instanceof Error ? e.message : "format tidak didukung"}` };
    }
    lines = fallback;
  }

  if (lines.length === 0) return { ok: false, error: "Tidak ada teks yang terbaca dari PDF" };

  const questions = parseQuestionsFromLines(lines);
  if (questions.length === 0) {
    return { ok: false, error: "Tidak ditemukan soal pilihan ganda pada PDF" };
  }

  return { ok: true, extracted: questions.length, questions };
}
