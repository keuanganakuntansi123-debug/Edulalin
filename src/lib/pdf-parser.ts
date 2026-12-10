import fs from "node:fs/promises";

export type AnswerSource = "bold" | "key" | "inline" | "color";

export type ParsedQuestion = {
  text: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  answer?: string; // 'A' | 'B' | 'C' | 'D' bila terbaca dari PDF
  explanation?: string; // pembahasan bila tersedia di PDF
  answerSource?: AnswerSource; // darimana kunci dideteksi
};

/** Ringkasan kualitas hasil ekstraksi untuk ditampilkan di pratinjau. */
export type ExtractionReport = {
  total: number;
  withAnswer: number;
  missingAnswer: number;
  /** Semua soal punya kunci valid → aman untuk diterbitkan. */
  keysComplete: boolean;
  /** Kunci berasal dari daftar "Kunci Jawaban" global (bisa diyakini). */
  hasGlobalKeyList: boolean;
  /** Sumber kunci terbanyak (untuk pesan ke admin). */
  dominantSource?: AnswerSource;
  /** Jumlah kunci yang diabaikan karena menunjuk opsi kosong / tidak logis. */
  invalidKeys: number;
};

export type ParseResult = {
  questions: ParsedQuestion[];
  report: ExtractionReport;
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
type OptionLetter = (typeof OPTION_LETTERS)[number];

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

/** Deteksi apakah nama font menandakan cetak tebal. */
export function isBoldFont(fontName: string): boolean {
  return /bold|black|heavy|semibold|demibold|[-,_]bd\b|[-,_]sb\b/i.test(fontName);
}

/**
 * Kembalikan huruf opsi yang dicetak berbeda font dari mayoritas opsi,
 * hanya bila tepat satu yang berbeda (menghindari menebak saat ambigu).
 * Memakai nama font penuh (bukan hanya "berbeda dari mayoritas") agar
 * campuran "semua opsi bold" tidak salah dianggap kunci.
 */
export function detectBoldOption(options: Map<string, OptionMeta>): string | null {
  const filled = [...options.entries()].filter(([, v]) => v.text.trim() && v.fontName);
  if (filled.length < 3) return null;

  // Prioritas: jika tepat satu opsi memakai font bold dan sisanya bukan bold.
  const boldOnes = filled.filter(([, v]) => isBoldFont(v.fontName));
  const nonBold = filled.filter(([, v]) => !isBoldFont(v.fontName));
  if (boldOnes.length === 1 && nonBold.length >= 2) return boldOnes[0][0];

  // Fallback: tepat satu opsi memakai font yang berbeda dari mayoritas.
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
  return Math.max(r, g, b) - Math.min(r, g, b) < 40 && r < 160 && g < 160 && b < 160;
};

/** Jarak warna sederhana (0-441) antar dua hex. */
function colorDistance(a: string, b: string): number {
  const ha = normalizeColor(a);
  const hb = normalizeColor(b);
  const dr = parseInt(ha.slice(1, 3), 16) - parseInt(hb.slice(1, 3), 16);
  const dg = parseInt(ha.slice(3, 5), 16) - parseInt(hb.slice(3, 5), 16);
  const db = parseInt(ha.slice(5, 7), 16) - parseInt(hb.slice(5, 7), 16);
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Kembalikan huruf opsi yang berwarna berbeda dari mayoritas opsi
 * (mis. opsi merah/hijau sebagai penanda kunci). Hanya bila TEPAT satu
 * opsi berwarna jelas berbeda dari warna opsi lain yang seragam.
 */
export function detectColoredOption(options: Map<string, OptionMeta>): string | null {
  const filled = [...options.entries()].filter(([, v]) => v.text.trim() && v.color);
  if (filled.length < 3) return null;

  // Mayoritas opsi non-hitam (mis. semua biru) dan satu berbeda → kunci.
  const neutral = filled.filter(([, v]) => isBlackish(v.color!));
  const colored = filled.filter(([, v]) => !isBlackish(v.color!));
  if (colored.length === 1 && neutral.length >= 2) return colored[0][0];

  // Semua opsi berwarna: cari satu yang paling menyimpang dari yang lain.
  if (neutral.length === 0 && colored.length === filled.length) {
    const outliers = colored.filter(([, v]) =>
      colored.every(([, o]) => o === v || colorDistance(o.color!, v.color!) > 60)
    );
    if (outliers.length === 1) return outliers[0][0];
  }
  return null;
}

/** Hasil akhir parsing satu soal + metadata internal. */
type QuestionDraft = {
  number: number;
  text: string;
  options: Map<string, OptionMeta>;
  explanation: string[];
  inlineAnswer: string | null;
};

const ANSWER_LETTERS = "[A-Da-d]";
/** Baris kunci inline per soal: "Jawaban: C", "Kunci: B", "Jawaban benar: D". */
const INLINE_KEY_RE = /^(?:kunci\s*jawaban|kunci|jawaban|jawaban\s*benar|ans(?:wer)?)\s*[:.]?\s*([A-Da-d])\b/i;
/** Baris pembahasan. */
const EXPLANATION_RE = /^(?:pembahasan|penjelasan|penjelasannya)\s*[:.\-]?\s*(.*)$/i;
/** Pemisah jawaban bergaya "A. 40 km/jam" maupun "A) 40 km/jam" maupun "A: 40 km/jam". */
const OPTION_PREFIX_RE = new RegExp(`^\\s*([A-Da-d])\\s*[.)\\]:\\-]\\s*(.*)$`);
/** Nomor soal pada awal baris: "1.", "12)", "3 -", "•". */
const QUESTION_RE = /^\s*(?:(\d{1,3})\s*[.)\-:]\s*|[*•]\s+)(.+)$/;

const isOptionLetter = (l: string): l is OptionLetter =>
  OPTION_LETTERS.includes(l.toUpperCase() as OptionLetter);

/** Bersihkan spasi berlebih pada teks. */
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Deteksi blok "Kunci Jawaban" global di dokumen. Mendukung format:
 *   "Kunci Jawaban: 1. A 2. B", "1-A, 2-B", "1. A  2. B", "1) A ; 2) B",
 *   dan daftar vertikal "1. A" (satu pasangan per baris).
 * Mengembalikan peta nomor soal → huruf + indeks baris yang terpakai (noise).
 */
export function extractGlobalKeyList(clean: RichLine[]): {
  map: Map<number, OptionLetter>;
  noise: Set<number>;
} {
  const map = new Map<number, OptionLetter>();
  const noise = new Set<number>();

  // Wajib diakhiri titik dua/titik agar kata "jawaban" di dalam pertanyaan
  // biasa tidak salah dikira header daftar kunci.
  const headerRe = /^\s*(?:\d{1,3}\s*[.)\-:]?\s*)?(?:kunci\s*jawaban|kunci|jawaban|answer\s*key|answer)\s*[:.]/i;
  const pairRegex = new RegExp(`(\\d{1,3})\\s*[.)\\-:]?\\s*(${ANSWER_LETTERS})(?![A-Za-z])`, "g");

  const collect = (text: string): number => {
    let count = 0;
    for (const m of text.matchAll(pairRegex)) {
      const n = Number(m[1]);
      const letter = m[2].toUpperCase() as OptionLetter;
      if (n >= 1 && isOptionLetter(letter)) {
        map.set(n, letter);
        count++;
      }
    }
    return count;
  };

  const standalonePair = new RegExp(`^\\s*(\\d{1,3})\\s*[.)\\-:]?\\s*(${ANSWER_LETTERS})\\s*$`, "i");
  const listPair = new RegExp(
    `^(?:\\s*\\d{1,3}\\s*[.)\\-:]?\\s*${ANSWER_LETTERS}\\s*[\\s,;|]*){2,}$`,
    "i"
  );

  const parseFromHeader = (startIdx: number): boolean => {
    const local = new Map<number, OptionLetter>();
    const noiseIdx = new Set<number>();
    const afterHeader = clean[startIdx].text.replace(headerRe, " ");
    let count = 0;
    for (const m of afterHeader.matchAll(pairRegex)) {
      const n = Number(m[1]);
      const letter = m[2].toUpperCase() as OptionLetter;
      if (n >= 1 && isOptionLetter(letter)) {
        local.set(n, letter);
        count++;
      }
    }
    if (count > 0) noiseIdx.add(startIdx);
    for (let i = startIdx + 1; i < clean.length; i++) {
      const t = clean[i].text;
      if (!standalonePair.test(t) && !listPair.test(t)) break;
      let c = 0;
      for (const m of t.matchAll(pairRegex)) {
        const n = Number(m[1]);
        const letter = m[2].toUpperCase() as OptionLetter;
        if (n >= 1 && isOptionLetter(letter)) {
          local.set(n, letter);
          c++;
        }
      }
      if (c > 0) noiseIdx.add(i);
      else break;
    }
    if (local.size === 0) return false;
    for (const [k, v] of local) map.set(k, v);
    for (const idx of noiseIdx) noise.add(idx);
    return true;
  };

  // Pilih header pertama yang benar-benar berisi (atau diikuti) pasangan kunci.
  // Baris seperti "Jawaban: C" (kunci inline) tidak akan cocok karena tidak
  // mengandung nomor soal.
  for (let i = 0; i < clean.length; i++) {
    if (!headerRe.test(clean[i].text)) continue;
    // Lewati baris yang murni kunci inline (tanpa nomor soal sama sekali).
    const rest = clean[i].text.replace(headerRe, " ");
    if (!/\d/.test(rest) && !standalonePair.test(clean[i + 1]?.text ?? "") && !listPair.test(clean[i + 1]?.text ?? "")) {
      continue;
    }
    if (parseFromHeader(i)) return { map, noise };
  }

  // Tanpa header eksplisit: baris di area mana pun yang isinya HANYA pasangan.
  for (let i = 0; i < clean.length; i++) {
    if (listPair.test(clean[i].text)) {
      const c = collect(clean[i].text);
      if (c >= 2) noise.add(i);
    }
  }
  return { map, noise };
}

/**
 * Susun soal pilihan ganda dari baris teks PDF yang sudah kaya font.
 * Murni (tanpa I/O) sehingga dapat diuji.
 *
 * Aturan penting:
 *  - Tiap opsi hanya menerima teks milik butir soal yang sama; baris lanjutan
 *    opsi digabung ke opsi yang sedang aktif sampai opsi berikutnya muncul.
 *  - Baris sebelum opsi pertama = lanjutan pertanyaan; baris setelah opsi
 *    terakhir yang bukan opsi = lanjutan opsi terakhir (kecuali pembahasan).
 *  - Kunci dideteksi berurutan: daftar kunci global → inline → warna → tebal.
 */
export function parseQuestionsFromLines(lines: RichLine[]): ParsedQuestion[] {
  return buildParseResult(lines).questions;
}

/** Seperti {@link parseQuestionsFromLines} tetapi juga mengembalikan laporan. */
export function buildParseResult(lines: RichLine[]): ParseResult {
  const clean = lines.map((l) => ({ ...l, text: tidy(l.text) })).filter((l) => l.text);
  const { map: globalKeys, noise } = extractGlobalKeyList(clean);

  const drafts: QuestionDraft[] = [];
  let current: QuestionDraft | null = null;
  let lastOption: OptionLetter | null = null;

  const pushCurrent = () => {
    if (current && current.options.size >= 3 && current.text.trim()) drafts.push(current);
    current = null;
    lastOption = null;
  };

  for (let i = 0; i < clean.length; i++) {
    if (noise.has(i)) continue;
    const line = clean[i];
    const text = line.text;

    // 1) Kunci inline milik soal aktif (tidak boleh mengandung nomor soal lain).
    const inline = text.match(INLINE_KEY_RE);
    if (inline && current && !/\d/.test(text.replace(INLINE_KEY_RE, ""))) {
      current.inlineAnswer = inline[1].toUpperCase();
      continue;
    }

    // 2) Nomor soal baru → tutup soal sebelumnya.
    const qMatch = text.match(QUESTION_RE);
    if (qMatch) {
      pushCurrent();
      current = {
        number: qMatch[1] ? Number(qMatch[1]) : drafts.length + 1,
        text: tidy(qMatch[2]),
        options: new Map(),
        explanation: [],
        inlineAnswer: null,
      };
      continue;
    }

    if (!current) {
      // Teks sebelum nomor soal pertama diabaikan (header/judul dokumen).
      continue;
    }

    // 3) Pembahasan → simpan terpisah.
    const exp = text.match(EXPLANATION_RE);
    if (exp) {
      if (exp[1].trim()) current.explanation.push(tidy(exp[1]));
      continue;
    }
    if (current.explanation.length > 0) {
      current.explanation.push(text);
      continue;
    }

    // 4) Baris opsi baru (A/B/C/D).
    const oMatch = text.match(OPTION_PREFIX_RE);
    if (oMatch) {
      const letter = oMatch[1].toUpperCase();
      if (isOptionLetter(letter) && !current.options.has(letter)) {
        current.options.set(letter, { text: tidy(oMatch[2]), fontName: line.fontName, color: line.color });
        lastOption = letter as OptionLetter;
        continue;
      }
    }

    // 5) Baris lanjutan (multi-line): gabung ke pertanyaan atau opsi terakhir.
    if (lastOption && current.options.has(lastOption)) {
      const opt = current.options.get(lastOption)!;
      opt.text = tidy(`${opt.text} ${text}`);
    } else {
      current.text = tidy(`${current.text} ${text}`);
    }
  }
  pushCurrent();

  const questions = drafts.map((d) => finalizeQuestion(d, globalKeys));
  const invalidKeys = [...globalKeys.entries()].filter(
    ([n, letter], idx, arr) =>
      arr.findIndex(([m]) => m === n) === idx &&
      !drafts.some((d) => d.number === n && Boolean(d.options.get(letter)?.text.trim()))
  ).length;
  return { questions, report: buildReport(questions, globalKeys.size > 0, invalidKeys) };
}

function finalizeQuestion(draft: QuestionDraft, globalKeys: Map<number, OptionLetter>): ParsedQuestion {
  const get = (k: OptionLetter) => draft.options.get(k)?.text.trim() ?? "";
  const hasText = (k: string) => OPTION_LETTERS.includes(k as OptionLetter) && Boolean(get(k as OptionLetter));

  let answer: string | undefined;
  let source: AnswerSource | undefined;

  const keyed = globalKeys.get(draft.number);
  if (keyed && hasText(keyed)) {
    answer = keyed;
    source = "key";
  } else if (draft.inlineAnswer && hasText(draft.inlineAnswer)) {
    answer = draft.inlineAnswer;
    source = "inline";
  } else {
    // Deteksi warna lebih dulu (lebih kuat dari tebal), lalu cetak tebal.
    const colored = detectColoredOption(draft.options);
    if (colored && hasText(colored)) {
      answer = colored;
      source = "color";
    } else {
      const bold = detectBoldOption(draft.options);
      if (bold && hasText(bold)) {
        answer = bold;
        source = "bold";
      }
    }
  }

  return {
    text: draft.text.trim(),
    optionA: get("A"),
    optionB: get("B"),
    optionC: get("C"),
    optionD: get("D"),
    answer,
    explanation: draft.explanation.join(" ").trim() || undefined,
    answerSource: source,
  };
}

function buildReport(
  questions: ParsedQuestion[],
  hasGlobalKeyList: boolean,
  invalidKeys: number
): ExtractionReport {
  const withAnswer = questions.filter((q) => q.answer).length;
  const counts = new Map<AnswerSource, number>();
  for (const q of questions) {
    if (q.answerSource) counts.set(q.answerSource, (counts.get(q.answerSource) ?? 0) + 1);
  }
  let dominantSource: AnswerSource | undefined;
  let max = 0;
  for (const [src, n] of counts) {
    if (n > max) {
      max = n;
      dominantSource = src;
    }
  }
  return {
    total: questions.length,
    withAnswer,
    missingAnswer: questions.length - withAnswer,
    keysComplete: questions.length > 0 && withAnswer === questions.length,
    hasGlobalKeyList,
    dominantSource,
    invalidKeys,
  };
}

/**
 * Ringkas laporan dari daftar soal (termasuk hasil yang sudah diedit admin di
 * pratinjau). Kunci dianggap valid bila menunjuk opsi yang benar-benar terisi.
 */
export function summarizeQuestions(
  questions: { answer?: string | null; optionA: string; optionB: string; optionC: string; optionD: string }[]
): ExtractionReport {
  const letters = ["A", "B", "C", "D"] as const;
  let withAnswer = 0;
  let invalidKeys = 0;
  for (const q of questions) {
    const ans = q.answer;
    if (!ans || !letters.includes(ans as (typeof letters)[number])) continue;
    const value = { A: q.optionA, B: q.optionB, C: q.optionC, D: q.optionD }[ans as (typeof letters)[number]];
    if (value && value.trim()) withAnswer++;
    else invalidKeys++;
  }
  return {
    total: questions.length,
    withAnswer,
    missingAnswer: questions.length - withAnswer,
    keysComplete: questions.length > 0 && withAnswer === questions.length,
    hasGlobalKeyList: false,
    invalidKeys,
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
      // Jalankan parser baris polos juga agar struktur soal/opsi tetap terbaca.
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

export type ExtractionResult =
  | { ok: true; extracted: number; questions: ParsedQuestion[]; report: ExtractionReport }
  | { ok: false; error: string };

/**
 * Ekstrak soal pilihan ganda dari PDF tersimpan (blob atau storage lokal).
 * Kunci jawaban dideteksi otomatis dari daftar kunci, inline, warna, atau
 * cetak tebal. Bila kunci tidak dapat dipastikan, `answer` dibiarkan kosong
 * (tidak menebak) dan `report.keysComplete` bernilai false.
 */
export async function extractQuestionsFromPdf(storedName: string): Promise<ExtractionResult> {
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

  const { questions, report } = buildParseResult(lines);
  if (questions.length === 0) {
    return { ok: false, error: "Tidak ditemukan soal pilihan ganda pada PDF" };
  }

  return { ok: true, extracted: questions.length, questions, report };
}
