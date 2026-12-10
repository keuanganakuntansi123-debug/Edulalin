/**
 * Validasi kunci jawaban kuis — dipakai bersama oleh aksi `publishQuiz`,
 * halaman detail admin, API, dan pengujian E2E. Fungsi murni (tanpa I/O).
 */

export type QuizQuestionOptions = {
  correctOption: string | null;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
};

const LETTERS = ["A", "B", "C", "D"] as const;
type Letter = (typeof LETTERS)[number];

/** Kunci valid hanya bila menunjuk huruf A-D dan opsi itu benar-benar terisi. */
export function isValidKey(q: QuizQuestionOptions): boolean {
  if (!q.correctOption || !LETTERS.includes(q.correctOption as Letter)) return false;
  const map = { A: q.optionA, B: q.optionB, C: q.optionC, D: q.optionD };
  const chosen = map[q.correctOption as Letter];
  return Boolean(chosen && chosen.trim());
}

/** Jumlah soal yang kuncinya belum ada / menunjuk opsi kosong. */
export function countInvalidKeys(questions: QuizQuestionOptions[]): number {
  return questions.filter((q) => !isValidKey(q)).length;
}
