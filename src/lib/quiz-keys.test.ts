import { describe, it, expect } from "vitest";
import { countInvalidKeys, isValidKey } from "@/lib/quiz-keys";

const q = (correctOption: string | null, filled: string[] = ["A", "B", "C", "D"]) => {
  const has = (letter: string) => filled.includes(letter);
  return {
    correctOption,
    optionA: has("A") ? "a" : "",
    optionB: has("B") ? "b" : "",
    optionC: has("C") ? "c" : "",
    optionD: has("D") ? "d" : "",
  };
};

describe("isValidKey", () => {
  it("benar bila kunci menunjuk opsi terisi", () => {
    expect(isValidKey(q("B"))).toBe(true);
  });
  it("salah bila kunci kosong", () => {
    expect(isValidKey(q(null))).toBe(false);
  });
  it("salah bila kunci menunjuk opsi kosong", () => {
    expect(isValidKey(q("D", ["A", "B", "C"]))).toBe(false);
  });
  it("salah bila kunci bukan A-D", () => {
    expect(isValidKey(q("E"))).toBe(false);
  });
});

describe("countInvalidKeys", () => {
  it("menghitung soal tanpa kunci valid", () => {
    expect(countInvalidKeys([q("A"), q(null), q("D", ["A", "B", "C"])])).toBe(2);
  });
  it("nol bila semua kunci valid", () => {
    expect(countInvalidKeys([q("A"), q("B"), q("C")])).toBe(0);
  });
});