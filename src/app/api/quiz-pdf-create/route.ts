import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { logActivity } from "@/lib/audit";
import { z } from "zod";
import { validateCategorySchoolMatch } from "@/lib/module-service";
import { validateClassForLevel } from "@/lib/constants";

export const instant = false;

const schema = z.object({
  title: z.string().min(3),
  description: z.string().optional(),
  minScore: z.coerce.number().int().min(0).max(100).default(60),
  moduleId: z.string().optional().nullable(),
  kind: z.enum(["GENERAL", "PRE_TEST", "POST_TEST"]).default("GENERAL"),
  schoolIds: z.array(z.string()).default([]),
  sourceFileId: z.string().min(1),
  educationLevel: z.string().optional().nullable(),
  categoryLevel: z.string().optional().nullable(),
  classLevel: z.string().optional().nullable(),
  shuffle: z.boolean().default(false),
  showDiscussion: z.boolean().default(true),
  showResult: z.boolean().default(true),
  questions: z
    .array(
      z
        .object({
          text: z.string().trim().min(3, "Teks soal minimal 3 karakter"),
          optionA: z.string().trim().min(1, "Opsi A wajib diisi"),
          optionB: z.string().trim().min(1, "Opsi B wajib diisi"),
          optionC: z.string().trim().min(1, "Opsi C wajib diisi"),
          optionD: z.string().trim().optional().default(""),
          answer: z.enum(["A", "B", "C", "D"]).optional().nullable(),
          explanation: z.string().optional().nullable(),
        })
        .refine((q) => [q.optionA, q.optionB, q.optionC, q.optionD].filter((o) => o && o.trim()).length >= 3, {
          message: "Setiap soal minimal memiliki 3 opsi jawaban (A, B, C)",
        })
        .refine(
          (q) => {
            if (!q.answer) return true;
            const value = { A: q.optionA, B: q.optionB, C: q.optionC, D: q.optionD }[q.answer];
            return Boolean(value && value.trim());
          },
          { message: "Kunci jawaban menunjuk opsi yang kosong" }
        )
    )
    .optional(),
});

function describeZodError(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Data tidak valid";
  const path = issue.path
    .map((p) => (typeof p === "number" ? `Soal #${p + 1}` : String(p)))
    .join(" · ");
  return path ? `${path}: ${issue.message}` : issue.message;
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Tidak terautentikasi" }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Hanya admin yang dapat membuat kuis dari PDF" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format data tidak valid (JSON rusak)" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: describeZodError(parsed.error) }, { status: 400 });

  const data = parsed.data;
  // Validasi sekolah tujuan terdaftar
  if (data.schoolIds.length) {
    const count = await prisma.school.count({ where: { id: { in: data.schoolIds } } });
    if (count !== data.schoolIds.length) {
      return NextResponse.json({ error: "Sekolah tujuan tidak valid" }, { status: 400 });
    }
  }
  const rawLevel = (data.educationLevel ?? "").toUpperCase();
  const levelMatch = await validateCategorySchoolMatch(rawLevel, data.schoolIds);
  if (levelMatch.error) {
    return NextResponse.json({ error: levelMatch.error }, { status: 400 });
  }
  const educationLevel = levelMatch.level;
  const categoryLevel = String(data.categoryLevel ?? rawLevel).toUpperCase();
  const classValidation = validateClassForLevel(rawLevel === "SIM" ? categoryLevel : educationLevel, data.classLevel);
  if (!classValidation.ok) {
    return NextResponse.json({ error: classValidation.error }, { status: 400 });
  }

  if (data.kind !== "GENERAL" && !data.moduleId) {
    return NextResponse.json(
      { error: "Pre-Test dan Post-Test wajib terikat ke satu modul" },
      { status: 400 }
    );
  }

  const file = await prisma.uploadedFile.findUnique({ where: { id: data.sourceFileId } });
  if (!file || file.kind !== "QUIZ_PDF") {
    return NextResponse.json({ error: "File PDF soal tidak ditemukan" }, { status: 404 });
  }

  // Jika admin sudah mengedit hasil ekstraksi di pratinjau, gunakan hasil itu
  // langsung. Jika tidak, ekstrak lagi dari file sumber.
  let extractedQuestions: {
    text: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    answer: string | null;
    explanation: string | null;
  }[];
  if (data.questions) {
    extractedQuestions = data.questions.map((q) => ({
      text: q.text,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      answer: q.answer ?? null,
      explanation: q.explanation ?? null,
    }));
  } else {
    const { extractQuestionsFromPdf } = await import("@/lib/pdf-parser");
    const result = await extractQuestionsFromPdf(file.storedName);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 422 });
    extractedQuestions = result.questions.map((q) => ({
      text: q.text,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      answer: q.answer ?? null,
      explanation: q.explanation ?? null,
    }));
  }

  // Simpan draft — admin WAJIB memeriksa sebelum menerbitkan
  const quiz = await prisma.$transaction(async (tx) => {
    const created = await tx.quiz.create({
      data: {
        title: data.title,
        description: data.description,
        sourceType: "PDF",
        sourceFileId: file.id,
        moduleId: data.moduleId || null,
        kind: data.kind,
        educationLevel,
        classLevel: classValidation.classLevel,
        minScore: data.minScore,
        shuffle: data.shuffle,
        showDiscussion: data.showDiscussion,
        showResult: data.showResult,
        status: "DRAFT",
        quizToSchools: data.schoolIds.length
          ? { create: data.schoolIds.map((schoolId) => ({ schoolId })) }
          : undefined,
      },
    });
    await tx.quizQuestion.createMany({
      data: extractedQuestions.map((q, idx) => ({
        quizId: created.id,
        text: q.text,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctOption: q.answer,
        explanation: q.explanation,
        order: idx + 1,
      })),
    });
    return created;
  });

  logActivity({
    actorId: user.id,
    schoolId: undefined,
    action: "QUIZ_PDF_CREATE",
    entity: "QUIZ",
    entityId: quiz.id,
    metadata: { title: quiz.title, extracted: extractedQuestions.length },
  }).catch(() => undefined);

  const { summarizeQuestions } = await import("@/lib/pdf-parser");
  const report = summarizeQuestions(extractedQuestions);
  return NextResponse.json({ ok: true, id: quiz.id, extracted: extractedQuestions.length, report });
}