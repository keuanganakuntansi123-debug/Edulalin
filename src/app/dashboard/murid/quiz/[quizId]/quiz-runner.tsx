"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveQuizAnswers } from "@/app/actions/murid-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Q = {
  id: string;
  text: string;
  imageUrl?: string | null;
  options: { key: "A" | "B" | "C" | "D"; text: string }[];
};

type Result = {
  ok: true;
  score: number;
  passed: boolean;
  total: number;
  correct: number;
};

export function QuizRunner({
  attemptId,
  questions,
  minScore,
  showDiscussion,
  showResult,
}: {
  attemptId: string;
  questions: Q[];
  minScore: number;
  showDiscussion: boolean;
  showResult: boolean;
}) {
  const [answers, setAnswers] = useState<Record<string, "A" | "B" | "C" | "D">>({});
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const answeredCount = Object.keys(answers).length;

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const res = await saveQuizAnswers({
        attemptId,
        answers: Object.entries(answers).map(([questionId, selectedOption]) => ({
          questionId,
          selectedOption,
        })),
      });
      if (res && "error" in res) {
        setError(String(res.error));
      } else {
        setResult(res as Result);
      }
    });
  };

  if (result) {
    if (!showResult) {
      return (
        <Card className="mt-6 border-2" style={{ borderColor: "#059669" }}>
          <CardContent className="pt-8 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full text-3xl">✅</div>
            <h2 className="mt-4 text-2xl font-bold">Jawaban terkirim</h2>
            <p className="mt-1 text-muted-foreground">
              Jawabanmu sudah tersimpan dan dinilai otomatis. Nilai akan tampil pada halaman Nilai.
            </p>
            <div className="mt-4 flex justify-center gap-3">
              <Button variant="outline" onClick={() => router.push("/dashboard/murid/quiz")}>
                Kembali ke Daftar Quiz
              </Button>
              <Button onClick={() => router.push("/dashboard/murid/nilai")}>Lihat Nilai</Button>
            </div>
          </CardContent>
        </Card>
      );
    }
    return (
      <Card className="mt-6 border-2" style={{ borderColor: result.passed ? "#059669" : "#dc2626" }}>
        <CardContent className="pt-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full text-3xl">
            {result.passed ? "🎉" : "📚"}
          </div>
          <h2 className="mt-4 text-2xl font-bold">
            {result.passed ? "Selamat, kamu lulus!" : "Belum lulus, tetap semangat!"}
          </h2>
          <p className="mt-1 text-muted-foreground">
            Nilaimu {result.score}/100 · butuh minimal {minScore} untuk lulus.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Benar {result.correct} dari {result.total} soal.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <Button variant="outline" onClick={() => router.push("/dashboard/murid/quiz")}>
              Kembali ke Daftar Quiz
            </Button>
            <Button onClick={() => router.push("/dashboard/murid/nilai")}>
              Lihat Nilai
            </Button>
          </div>
          {showDiscussion && (
            <p className="mt-4 text-xs text-muted-foreground">
              Pembahasan kuis diaktifkan oleh pengajar.
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="sticky top-16 z-10 rounded-xl border border-border bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Terjawab: <span className="font-semibold text-foreground">{answeredCount}</span>/{questions.length}
          </p>
          <Button onClick={submit} disabled={pending || answeredCount === 0}>
            {pending ? "Menilai..." : "Kumpulkan Jawaban"}
          </Button>
        </div>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>

      {questions.map((q, idx) => (
        <Card key={q.id}>
          <CardContent className="pt-5">
            <p className="font-medium">
              <span className="mr-1 text-muted-foreground">{idx + 1}.</span> {q.text}
            </p>
            {q.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={q.imageUrl}
                alt={`Gambar soal ${idx + 1}`}
                className="mt-3 max-h-72 w-auto rounded-lg border border-border object-contain"
              />
            )}
            <div className="mt-3 grid gap-2">
              {q.options.map((opt) => {
                const selected = answers[q.id] === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => ({ ...prev, [q.id]: opt.key }))
                    }
                    className={`flex items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors ${
                      selected
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-border hover:bg-muted"
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        selected ? "bg-primary text-white" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {opt.key}
                    </span>
                    <span>{opt.text}</span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}