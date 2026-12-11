"use server";

import { requireRole } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/audit";
import { moduleSchema, quizSchema, questionSchema } from "@/lib/validations";
import { removeStoredFile, fileUrl, readStoredBuffer } from "@/lib/storage";
import { validateCategorySchoolMatch } from "@/lib/module-service";
import { notifyNewModule } from "@/lib/notification-service";
import { normalizeIdentityName, validateSchoolName, validateClassForLevel } from "@/lib/constants";
import { normalizeRtNumber, resolveRegionByName } from "@/lib/region-resolve";
import { countInvalidKeys } from "@/lib/quiz-keys";
import type { ZodError } from "zod";

/** Pesan kesalahan validasi yang jelas (menyertakan kolom & alasan). */
function describeZodError(error: ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Data tidak valid";
  const path = issue.path
    .map((p) => (typeof p === "number" ? `#${p + 1}` : String(p)))
    .join(" · ");
  return path ? `${path}: ${issue.message}` : issue.message;
}

async function actorContext() {
  const user = await requireRole("ADMIN", "GURU", "POLISI", "MURID");
  return user;
}

/** Simpan aktivitas tanpa menunggu (fire and forget). */
function fireActivity(input: Parameters<typeof logActivity>[0]) {
  logActivity(input).catch(() => undefined);
}

function revalidateModuleViews() {
  for (const path of [
    "/dashboard/admin/modules",
    "/dashboard/admin/reports",
    "/dashboard/guru/modules",
    "/dashboard/murid/materi",
    "/dashboard/polisi/modul",
    "/dashboard/rw/modul",
    "/dashboard/kelurahan/modul",
    "/modul",
  ]) {
    revalidatePath(path);
  }
}

function revalidateQuizViews() {
  for (const path of [
    "/dashboard/admin/quizzes",
    "/dashboard/admin/reports",
    "/dashboard/murid/quiz",
    "/dashboard/murid/nilai",
    "/dashboard/murid/materi",
    "/dashboard/guru/quiz",
    "/dashboard/polisi/kuis",
    "/dashboard/rw/kuis",
    "/dashboard/kelurahan/kuis",
  ]) {
    revalidatePath(path);
  }
}

/** Strip key opsional dari object tanpa mutate original (untuk omit isSim). */
function omitKey<T extends Record<string, unknown>, K extends keyof T>(
  obj: T,
  key: K
): Omit<T, K> {
  const { [key]: _omitted, ...rest } = obj;
  void _omitted;
  return rest;
}

export async function createModule(formData: FormData) {
  const user = await requireRole("ADMIN");
  const contentFileId = formData.get("contentFileId") ? String(formData.get("contentFileId")) : null;
  const thumbnailFileId = formData.get("thumbnailFileId") ? String(formData.get("thumbnailFileId")) : null;
  const contentUrl = formData.get("contentUrl") ? String(formData.get("contentUrl")) : null;
  const thumbnailUrl = formData.get("thumbnailUrl") ? String(formData.get("thumbnailUrl")) : null;
  const schoolIds = formData.getAll("schoolIds").map(String).filter(Boolean);
  const rawLevel = String(formData.get("educationLevel") ?? "").toUpperCase();
  const categoryLevel = String(formData.get("categoryLevel") ?? rawLevel).toUpperCase();
  const classLevel = String(formData.get("classLevel") ?? "").trim() || null;
  const isSim = rawLevel === "SIM";
  const parsed = moduleSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    isSim,
    educationLevel: rawLevel,
    schoolId: formData.get("schoolId") || null,
    moduleType: formData.get("moduleType") || "PDF",
    contentUrl,
    thumbnailUrl,
    durationMin: formData.get("durationMin") || null,
    order: Number(formData.get("order") ?? 0),
    status: formData.get("status") || "ACTIVE",
  });
  if (!parsed.success) return { error: describeZodError(parsed.error) };
  const moduleData = omitKey(omitKey(parsed.data, "isSim"), "educationLevel");

  // Validasi sekolah tujuan benar-benar terdaftar
  if (schoolIds.length) {
    const count = await prisma.school.count({ where: { id: { in: schoolIds } } });
    if (count !== schoolIds.length) return { error: "Sekolah tujuan tidak valid" };
  }
  const levelMatch = await validateCategorySchoolMatch(rawLevel, schoolIds);
  if (levelMatch.error) return { error: levelMatch.error };
  const educationLevel = levelMatch.level;
  const classValidation = validateClassForLevel(rawLevel === "SIM" ? categoryLevel : educationLevel, classLevel);
  if (!classValidation.ok) return { error: classValidation.error };

  // Gantikan URL dengan file jika diunggah
  const finalContentUrl = contentFileId ? undefined : contentUrl;
  const finalThumbnailUrl = thumbnailFileId ? undefined : thumbnailUrl;

  const mod = await prisma.module.create({
    data: {
      ...moduleData,
      educationLevel,
      classLevel: classValidation.classLevel,
      contentUrl: finalContentUrl,
      thumbnailUrl: finalThumbnailUrl,
      contentFileId,
      thumbnailFileId,
      moduleToSchools: schoolIds.length
        ? { create: schoolIds.map((schoolId) => ({ schoolId })) }
        : undefined,
    },
  });
  fireActivity({
    actorId: user.id,
    schoolId: (parsed.data.schoolId as string | null) ?? undefined,
    action: "MODULE_CREATE",
    entity: "MODULE",
    entityId: mod.id,
    metadata: { title: mod.title, schoolIds },
  });
  if (mod.status === "ACTIVE") {
    await notifyNewModule({
      actorId: user.id,
      actorName: user.name,
      moduleId: mod.id,
      title: mod.title,
      educationLevel,
      classLevel: classValidation.classLevel,
      schoolId: mod.schoolId,
      schoolIds,
      publishedAt: new Date(),
    });
  }
  revalidatePath("/dashboard/admin/modules");
  revalidatePath("/modul");
  return { ok: true, id: mod.id };
}

export async function updateModule(id: string, formData: FormData) {
  const user = await requireRole("ADMIN");
  const contentFileId = formData.get("contentFileId") ? String(formData.get("contentFileId")) : null;
  const thumbnailFileId = formData.get("thumbnailFileId") ? String(formData.get("thumbnailFileId")) : null;
  const contentUrl = formData.get("contentUrl") ? String(formData.get("contentUrl")) : null;
  const thumbnailUrl = formData.get("thumbnailUrl") ? String(formData.get("thumbnailUrl")) : null;
  const schoolIds = formData.getAll("schoolIds").map(String).filter(Boolean);
  const rawLevel = String(formData.get("educationLevel") ?? "").toUpperCase();
  const categoryLevel = String(formData.get("categoryLevel") ?? rawLevel).toUpperCase();
  const classLevel = String(formData.get("classLevel") ?? "").trim() || null;
  const isSim = rawLevel === "SIM";
  const parsed = moduleSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    isSim,
    educationLevel: rawLevel,
    schoolId: formData.get("schoolId") || null,
    moduleType: formData.get("moduleType") || "PDF",
    contentUrl,
    thumbnailUrl,
    durationMin: formData.get("durationMin") || null,
    order: Number(formData.get("order") ?? 0),
    status: formData.get("status") || "ACTIVE",
  });
  if (!parsed.success) return { error: describeZodError(parsed.error) };
  const moduleData = omitKey(omitKey(parsed.data, "isSim"), "educationLevel");

  const existing = await prisma.module.findUnique({ where: { id } });
  if (!existing) return { error: "Modul tidak ditemukan" };

  if (schoolIds.length) {
    const count = await prisma.school.count({ where: { id: { in: schoolIds } } });
    if (count !== schoolIds.length) return { error: "Sekolah tujuan tidak valid" };
  }
  const levelMatch = await validateCategorySchoolMatch(rawLevel, schoolIds);
  if (levelMatch.error) return { error: levelMatch.error };
  const educationLevel = levelMatch.level;
  const classValidation = validateClassForLevel(rawLevel === "SIM" ? categoryLevel : educationLevel, classLevel);
  if (!classValidation.ok) return { error: classValidation.error };

  const finalContentUrl = contentFileId ? undefined : contentUrl;
  const finalThumbnailUrl = thumbnailFileId ? undefined : thumbnailUrl;

  const mod = await prisma.$transaction(async (tx) => {
    await tx.moduleToSchool.deleteMany({ where: { moduleId: id } });
    const updated = await tx.module.update({
      where: { id },
      data: {
        ...moduleData,
        educationLevel,
        classLevel: classValidation.classLevel,
        contentUrl: finalContentUrl,
        thumbnailUrl: finalThumbnailUrl,
        contentFileId,
        thumbnailFileId,
        moduleToSchools: schoolIds.length
          ? { create: schoolIds.map((schoolId) => ({ schoolId })) }
          : undefined,
      },
    });
    return updated;
  });

  // Bersihkan file lama jika diganti
  if (contentFileId && existing.contentFileId && existing.contentFileId !== contentFileId) {
    const old = await prisma.uploadedFile.findUnique({ where: { id: existing.contentFileId } });
    if (old) {
      await removeStoredFile(old.storedName);
      await prisma.uploadedFile.delete({ where: { id: old.id } });
    }
  }
  if (thumbnailFileId && existing.thumbnailFileId && existing.thumbnailFileId !== thumbnailFileId) {
    const old = await prisma.uploadedFile.findUnique({ where: { id: existing.thumbnailFileId } });
    if (old) {
      await removeStoredFile(old.storedName);
      await prisma.uploadedFile.delete({ where: { id: old.id } });
    }
  }

  fireActivity({
    actorId: user.id,
    schoolId: mod.schoolId ?? undefined,
    action: "MODULE_UPDATE",
    entity: "MODULE",
    entityId: mod.id,
    metadata: { title: mod.title, schoolIds },
  });
  // Kirim notifikasi modul baru saat status berubah menjadi ACTIVE (dibagikan).
  if (mod.status === "ACTIVE" && existing.status !== "ACTIVE") {
    await notifyNewModule({
      actorId: user.id,
      actorName: user.name,
      moduleId: mod.id,
      title: mod.title,
      educationLevel,
      classLevel: classValidation.classLevel,
      schoolId: mod.schoolId,
      schoolIds,
      publishedAt: new Date(),
    });
  }
  revalidatePath("/dashboard/admin/modules");
  revalidatePath("/modul");
  return { ok: true };
}

export async function createQuiz(formData: FormData) {
  const user = await requireRole("ADMIN");
  const schoolIds = formData.getAll("schoolIds").map(String).filter(Boolean);
  const sourceFileId = formData.get("sourceFileId") ? String(formData.get("sourceFileId")) : null;
  const rawLevel = String(formData.get("educationLevel") ?? "").toUpperCase();
  const categoryLevel = String(formData.get("categoryLevel") ?? rawLevel).toUpperCase();
  const classLevel = String(formData.get("classLevel") ?? "").trim() || null;
  const parsed = quizSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    moduleId: formData.get("moduleId") || null,
    kind: (formData.get("kind") as string) || "GENERAL",
    schoolId: formData.get("schoolId") || null,
    educationLevel: rawLevel,
    classLevel,
    minScore: Number(formData.get("minScore") ?? 60),
    maxAttempts: formData.get("maxAttempts") || null,
    shuffle: formData.get("shuffle") === "on",
    showResult: formData.get("showResult") === "on",
    showDiscussion: formData.get("showDiscussion") === "on",
    status: formData.get("status") || "ACTIVE",
  });
  if (!parsed.success) return { error: describeZodError(parsed.error) };
  if (parsed.data.kind !== "GENERAL" && !parsed.data.moduleId) {
    return { error: "Pre-Test dan Post-Test wajib terikat ke satu modul" };
  }
  if (schoolIds.length) {
    const count = await prisma.school.count({ where: { id: { in: schoolIds } } });
    if (count !== schoolIds.length) return { error: "Sekolah tujuan tidak valid" };
  }
  const levelMatch = await validateCategorySchoolMatch(rawLevel, schoolIds);
  if (levelMatch.error) return { error: levelMatch.error };
  const educationLevel = levelMatch.level;
  const classValidation = validateClassForLevel(rawLevel === "SIM" ? categoryLevel : educationLevel, classLevel);
  if (!classValidation.ok) return { error: classValidation.error };
  const quiz = await prisma.quiz.create({
    data: {
      ...parsed.data,
      educationLevel,
      classLevel: classValidation.classLevel,
      sourceFileId,
      sourceType: sourceFileId ? "PDF" : "MANUAL",
      status: "DRAFT",
      quizToSchools: schoolIds.length
        ? { create: schoolIds.map((schoolId) => ({ schoolId })) }
        : undefined,
    },
  });
  fireActivity({
    actorId: user.id,
    schoolId: (parsed.data.schoolId as string | null) ?? undefined,
    action: "QUIZ_CREATE",
    entity: "QUIZ",
    entityId: quiz.id,
    metadata: { title: quiz.title, schoolIds },
  });
  revalidatePath("/dashboard/admin/quizzes");
  return { ok: true, id: quiz.id };
}

export async function addQuestion(formData: FormData) {
  const user = await requireRole("ADMIN");
  const parsed = questionSchema.safeParse({
    quizId: formData.get("quizId"),
    text: formData.get("text"),
    optionA: formData.get("optionA"),
    optionB: formData.get("optionB"),
    optionC: formData.get("optionC"),
    optionD: formData.get("optionD"),
    correctOption: formData.get("correctOption"),
    weight: Number(formData.get("weight") ?? 1),
    explanation: formData.get("explanation") || undefined,
    imageFileId: formData.get("imageFileId") || null,
    order: Number(formData.get("order") ?? 0),
  });
  if (!parsed.success) return { error: describeZodError(parsed.error) };
  const q = await prisma.quizQuestion.create({ data: parsed.data });
  fireActivity({
    actorId: user.id,
    action: "QUIZ_QUESTION_CREATE",
    entity: "QUIZ_QUESTION",
    entityId: q.id,
    metadata: { quizId: q.quizId },
  });
  revalidatePath("/dashboard/admin/quizzes");
  return { ok: true };
}

export async function toggleModuleStatus(id: string) {
  const user = await requireRole("ADMIN");
  const mod = await prisma.module.findUnique({ where: { id } });
  if (!mod) return { error: "Modul tidak ditemukan" };
  const updated = await prisma.module.update({
    where: { id },
    data: { status: mod.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" },
  });
  fireActivity({
    actorId: user.id,
    schoolId: mod.schoolId ?? undefined,
    action: "MODULE_STATUS",
    entity: "MODULE",
    entityId: mod.id,
    metadata: { status: updated.status },
  });
  revalidatePath("/dashboard/admin/modules");
  revalidatePath("/modul");
  return { ok: true };
}

export async function archiveModule(id: string) {
  const user = await requireRole("ADMIN");
  const existing = await prisma.module.findUnique({ where: { id } });
  if (!existing) return { error: "Modul tidak ditemukan" };
  if (existing.deletedAt) return { error: "Modul sudah diarsipkan" };
  const mod = await prisma.module.update({
    where: { id },
    data: { status: "ARCHIVED", deletedAt: new Date() },
  });
  fireActivity({
    actorId: user.id,
    schoolId: mod.schoolId ?? undefined,
    action: "MODULE_ARCHIVE",
    entity: "MODULE",
    entityId: mod.id,
    metadata: { title: mod.title },
  });
  revalidateModuleViews();
  return { ok: true };
}

export async function restoreModule(id: string) {
  const user = await requireRole("ADMIN");
  const mod = await prisma.module.findUnique({ where: { id } });
  if (!mod || !mod.deletedAt) return { error: "Modul arsip tidak ditemukan" };
  await prisma.module.update({
    where: { id },
    data: { status: "ACTIVE", deletedAt: null },
  });
  fireActivity({
    actorId: user.id,
    schoolId: mod.schoolId ?? undefined,
    action: "MODULE_RESTORE",
    entity: "MODULE",
    entityId: mod.id,
    metadata: { title: mod.title },
  });
  revalidateModuleViews();
  return { ok: true };
}

export async function archiveQuiz(id: string) {
  const user = await requireRole("ADMIN");
  const existing = await prisma.quiz.findUnique({ where: { id } });
  if (!existing) return { error: "Kuis tidak ditemukan" };
  if (existing.deletedAt) return { error: "Kuis sudah diarsipkan" };
  const quiz = await prisma.quiz.update({
    where: { id },
    data: { status: "ARCHIVED", deletedAt: new Date() },
  });
  fireActivity({
    actorId: user.id,
    action: "QUIZ_ARCHIVE",
    entity: "QUIZ",
    entityId: quiz.id,
    metadata: { title: quiz.title },
  });
  revalidateQuizViews();
  return { ok: true };
}

export async function restoreQuiz(id: string) {
  const user = await requireRole("ADMIN");
  const quiz = await prisma.quiz.findUnique({ where: { id } });
  if (!quiz || !quiz.deletedAt) return { error: "Kuis arsip tidak ditemukan" };
  await prisma.quiz.update({
    where: { id },
    data: { status: "ACTIVE", deletedAt: null },
  });
  fireActivity({
    actorId: user.id,
    action: "QUIZ_RESTORE",
    entity: "QUIZ",
    entityId: quiz.id,
    metadata: { title: quiz.title },
  });
  revalidateQuizViews();
  return { ok: true };
}

export async function deleteQuiz(id: string) {
  const user = await requireRole("ADMIN");
  const quiz = await prisma.quiz.findUnique({ where: { id } });
  if (!quiz) return { error: "Kuis tidak ditemukan" };
  try {
    await prisma.$transaction(async (tx) => {
      await tx.quizAnswer.deleteMany({ where: { attempt: { is: { quizId: id } } } });
      await tx.quizAttempt.deleteMany({ where: { quizId: id } });
      await tx.quizQuestion.deleteMany({ where: { quizId: id } });
      await tx.quizToSchool.deleteMany({ where: { quizId: id } });
      await tx.quiz.delete({ where: { id } });
    });
  } catch (error) {
    console.error("[deleteQuiz] Gagal menghapus kuis:", error);
    return { error: "Kuis gagal dihapus. Silakan coba lagi." };
  }
  fireActivity({
    actorId: user.id,
    action: "QUIZ_DELETE",
    entity: "QUIZ",
    entityId: id,
    metadata: { title: quiz.title },
  });
  revalidatePath("/dashboard/admin/quizzes");
  return { ok: true };
}

export async function createGuruPolisi(formData: FormData) {
  const user = await requireRole("ADMIN");
  const role = formData.get("role");
  const allowedRoles = ["GURU", "POLISI", "RW", "KELURAHAN"] as const;
  if (typeof role !== "string" || !allowedRoles.includes(role as (typeof allowedRoles)[number])) {
    return { error: "Role tidak valid" };
  }
  const targetRole = role as (typeof allowedRoles)[number];
  const name = normalizeIdentityName(String(formData.get("name") ?? ""));
  const email = String(formData.get("email") ?? "").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const schoolId = (formData.get("schoolId") as string) || null;
  const kelurahanId = (formData.get("kelurahanId") as string) || null;
  const rwId = (formData.get("rwId") as string) || null;
  const educationLevel = (formData.get("educationLevel") as string) || null;
  const classLevel = normalizeIdentityName((formData.get("classLevel") as string) || "") || null;
  const policeLevel = (formData.get("policeLevel") as string) || null;
  const policeUnit = normalizeIdentityName((formData.get("policeUnit") as string) || "") || null;
  const policeDivision =
    normalizeIdentityName((formData.get("policeDivision") as string) || "") || null;
  const subject = normalizeIdentityName((formData.get("subject") as string) || "") || null;
  if (name.length < 2 || !email.includes("@") || password.length < 8) {
    const problems: string[] = [];
    if (name.length < 2) problems.push("Nama minimal 2 karakter");
    if (!email.includes("@")) problems.push("Email tidak valid");
    if (password.length < 8) problems.push("Kata sandi minimal 8 karakter");
    return { error: problems.join(", ") };
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return { error: "Email sudah terdaftar" };

  // Validasi wilayah: RW wajib berada di dalam kelurahan yang dipilih,
  // dan akun Kelurahan/RW wajib memiliki wilayah yang valid & aktif.
  let resolvedKelurahanId: string | null = null;
  let resolvedRwId: string | null = null;
  let resolvedRt: string | null = null;
  if (targetRole === "KELURAHAN") {
    if (!kelurahanId) return { error: "Pilih kelurahan untuk akun Kelurahan" };
    const kelurahan = await prisma.kelurahan.findUnique({
      where: { id: kelurahanId },
      select: { id: true },
    });
    if (!kelurahan) return { error: "Kelurahan tidak ditemukan" };
    resolvedKelurahanId = kelurahan.id;
  }
  if (targetRole === "RW") {
    if (!rwId) return { error: "Pilih RW untuk akun RW" };
    const rw = await prisma.rw.findUnique({
      where: { id: rwId },
      select: { id: true, kelurahanId: true },
    });
    if (!rw) return { error: "RW tidak ditemukan" };
    if (kelurahanId && kelurahanId !== rw.kelurahanId) {
      return { error: "RW yang dipilih bukan bagian dari kelurahan tersebut" };
    }
    resolvedKelurahanId = rw.kelurahanId;
    resolvedRwId = rw.id;
  }

  // Domisili berbasis TEKS untuk Guru & Polisi (sama seperti registrasi murid).
  // RT hanya informasional dan tidak membatasi akses.
  if (targetRole === "GURU" || targetRole === "POLISI") {
    const kelurahanName = String(formData.get("kelurahanName") ?? "");
    const rwNumber = String(formData.get("rwNumber") ?? "");
    const rt = String(formData.get("rt") ?? "");
    if (kelurahanName.trim() || rwNumber.trim() || rt.trim()) {
      const region = await resolveRegionByName({
        kelurahanName,
        rwNumber,
        createMissingRw: true,
      });
      if (!region.ok) return { error: region.message };
      resolvedKelurahanId = region.kelurahanId;
      resolvedRwId = region.rwId;
      resolvedRt = normalizeRtNumber(rt) || null;
    }
  }

  const { hashPassword } = await import("@/lib/password");
  const created = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash: await hashPassword(password),
      role: targetRole,
      schoolId,
      kelurahanId: resolvedKelurahanId,
      rwId: resolvedRwId,
      rt: resolvedRt,
      educationLevel: (educationLevel as "SD" | "SMP" | "SMA" | "SMK" | "SIM" | null) ?? null,
      classLevel,
      subject,
      policeLevel: (policeLevel as "POLSEK" | "POLRES" | "POLDA" | null) ?? null,
      policeUnit,
      policeDivision,
      status: "ACTIVE",
      verifiedAt: new Date(),
    },
  });
  fireActivity({
    actorId: user.id,
    schoolId: schoolId ?? undefined,
    action: "USER_CREATE",
    entity: "USER",
    entityId: created.id,
    metadata: { role: created.role, email: created.email },
  });
  revalidatePath("/dashboard/admin/users");
  return { ok: true };
}

export async function archiveUser(id: string) {
  const actor = await requireRole("ADMIN");
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return { error: "Pengguna tidak ditemukan" };
  if (target.role === "ADMIN") return { error: "Akun admin tidak dapat diarsipkan" };
  await prisma.user.update({
    where: { id },
    data: { deletedAt: new Date(), status: "INACTIVE" },
  });
  fireActivity({
    actorId: actor.id,
    schoolId: target.schoolId ?? undefined,
    action: "USER_ARCHIVE",
    entity: "USER",
    entityId: target.id,
    metadata: { name: target.name, role: target.role },
  });
  revalidatePath("/dashboard/admin/users");
  revalidatePath("/dashboard/admin/archived");
  return { ok: true };
}

export async function restoreUser(id: string) {
  const actor = await requireRole("ADMIN");
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return { error: "Pengguna tidak ditemukan" };
  await prisma.user.update({
    where: { id },
    data: { deletedAt: null, status: "ACTIVE" },
  });
  fireActivity({
    actorId: actor.id,
    schoolId: target.schoolId ?? undefined,
    action: "USER_RESTORE",
    entity: "USER",
    entityId: target.id,
    metadata: { name: target.name, role: target.role },
  });
  revalidatePath("/dashboard/admin/users");
  revalidatePath("/dashboard/admin/archived");
  return { ok: true };
}

/**
 * Hapus permanen akun yang sudah diarsipkan (soft delete).
 * Menghapus data terkait milik akun agar relasi database tetap utuh.
 * Riwayat aktivitas (ActivityLog) dipertahankan karena actorId memakai
 * ON DELETE SET NULL — laporan statistik tidak rusak.
 */
export async function permanentDeleteUser(id: string) {
  const actor = await requireRole("ADMIN");
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return { error: "Pengguna tidak ditemukan" };
  if (target.role === "ADMIN") return { error: "Akun admin tidak dapat dihapus permanen" };
  if (!target.deletedAt) {
    return { error: "Akun harus diarsipkan terlebih dahulu sebelum dihapus permanen" };
  }

  await prisma.$transaction(async (tx) => {
    // QuizAnswer mereferensikan QuizAttempt (RESTRICT) — hapus jawaban dahulu.
    const attempts = await tx.quizAttempt.findMany({
      where: { userId: id },
      select: { id: true },
    });
    if (attempts.length > 0) {
      await tx.quizAnswer.deleteMany({
        where: { attemptId: { in: attempts.map((a) => a.id) } },
      });
    }
    await tx.quizAttempt.deleteMany({ where: { userId: id } });
    await tx.moduleProgress.deleteMany({ where: { userId: id } });
    await tx.userSession.deleteMany({ where: { userId: id } });
    await tx.passwordResetToken.deleteMany({ where: { userId: id } });
    await tx.verificationToken.deleteMany({ where: { userId: id } });
    await tx.passwordResetRequest.deleteMany({ where: { userId: id } });

    // File milik akun. Modul/Kuis mereferensikan UploadedFile dengan SET NULL,
    // sehingga menghapus baris file tidak merusak modul/kuis.
    const files = await tx.uploadedFile.findMany({
      where: { ownerId: id },
      select: { storedName: true },
    });
    await tx.uploadedFile.deleteMany({ where: { ownerId: id } });

    // ActivityLog.actorId adalah SET NULL — histori aktivitas tetap tersimpan.
    await tx.user.delete({ where: { id } });

    // Bersihkan file fisik dari penyimpanan lokal.
    for (const f of files) {
      removeStoredFile(f.storedName).catch(() => undefined);
    }
  });

  fireActivity({
    actorId: actor.id,
    schoolId: target.schoolId ?? undefined,
    action: "USER_PERMANENT_DELETE",
    entity: "USER",
    entityId: target.id,
    metadata: { name: target.name, role: target.role, email: target.email },
  });
  revalidatePath("/dashboard/admin/users");
  revalidatePath("/dashboard/admin/archived");
  return { ok: true };
}

export async function toggleUserStatus(id: string) {
  const actor = await requireRole("ADMIN");
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return { error: "Pengguna tidak ditemukan" };
  if (target.role === "ADMIN") return { error: "Status admin tidak dapat diubah" };
  const next = target.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
  await prisma.user.update({ where: { id }, data: { status: next } });
  fireActivity({
    actorId: actor.id,
    schoolId: target.schoolId ?? undefined,
    action: "USER_STATUS",
    entity: "USER",
    entityId: target.id,
    metadata: { name: target.name, status: next },
  });
  revalidatePath("/dashboard/admin/users");
  return { ok: true };
}

export async function createQuizFromPdf(formData: FormData) {
  const user = await requireRole("ADMIN");
  const sourceFileId = String(formData.get("sourceFileId") ?? "");
  const schoolIds = formData.getAll("schoolIds").map(String).filter(Boolean);
  const rawLevel = String(formData.get("educationLevel") ?? "").toUpperCase();
  const categoryLevel = String(formData.get("categoryLevel") ?? rawLevel).toUpperCase();
  const classLevel = String(formData.get("classLevel") ?? "").trim() || null;
  const title = String(formData.get("title") ?? "");
  const description = String(formData.get("description") ?? "") || undefined;
  const minScore = Number(formData.get("minScore") ?? 60);
  const moduleId = String(formData.get("moduleId") ?? "") || null;

  const file = await prisma.uploadedFile.findUnique({ where: { id: sourceFileId } });
  if (!file || file.kind !== "QUIZ_PDF") return { error: "File PDF tidak ditemukan" };
  if (schoolIds.length) {
    const count = await prisma.school.count({ where: { id: { in: schoolIds } } });
    if (count !== schoolIds.length) return { error: "Sekolah tujuan tidak valid" };
  }
  const levelMatch = await validateCategorySchoolMatch(rawLevel, schoolIds);
  if (levelMatch.error) return { error: levelMatch.error };
  const educationLevel = levelMatch.level;
  const classValidation = validateClassForLevel(rawLevel === "SIM" ? categoryLevel : educationLevel, classLevel);
  if (!classValidation.ok) return { error: classValidation.error };

  const { extractQuestionsFromPdf } = await import("@/lib/pdf-parser");
  const result = await extractQuestionsFromPdf(file.storedName);
  if (!result.ok) return { error: result.error };

  // Buat kuis draft + soal hasil ekstraksi
  const quiz = await prisma.$transaction(async (tx) => {
    const created = await tx.quiz.create({
      data: {
        title: title || file.originalName.replace(/\.pdf$/i, ""),
        description,
        moduleId,
        sourceType: "PDF",
        sourceFileId: file.id,
        educationLevel,
        classLevel: classValidation.classLevel,
        minScore,
        status: "DRAFT",
        quizToSchools: schoolIds.length
          ? { create: schoolIds.map((schoolId) => ({ schoolId })) }
          : undefined,
      },
    });
    await tx.quizQuestion.createMany({
      data: result.questions.map((q, idx) => ({
        quizId: created.id,
        text: q.text,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctOption: q.answer ?? null,
        explanation: q.explanation ?? null,
        order: idx + 1,
      })),
    });
    return created;
  });

  fireActivity({
    actorId: user.id,
    schoolId: undefined,
    action: "QUIZ_PDF_EXTRACT",
    entity: "QUIZ",
    entityId: quiz.id,
    metadata: { title: quiz.title, extracted: result.extracted },
  });
  revalidatePath("/dashboard/admin/quizzes");
  return { ok: true, id: quiz.id, extracted: result.extracted };
}

export async function updateQuiz(id: string, formData: FormData) {
  const user = await requireRole("ADMIN");
  const schoolIds = formData.getAll("schoolIds").map(String).filter(Boolean);
  const rawLevel = formData.get("educationLevel")
    ? String(formData.get("educationLevel")).toUpperCase()
    : "";
  const categoryLevel = String(formData.get("categoryLevel") ?? rawLevel).toUpperCase();
  const classLevel = String(formData.get("classLevel") ?? "").trim() || null;
  const parsed = quizSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    moduleId: formData.get("moduleId") || null,
    kind: (formData.get("kind") as string) || "GENERAL",
    schoolId: formData.get("schoolId") || null,
    educationLevel: rawLevel,
    classLevel,
    minScore: Number(formData.get("minScore") ?? 60),
    maxAttempts: formData.get("maxAttempts") || null,
    shuffle: formData.get("shuffle") === "on",
    showResult: formData.get("showResult") === "on",
    showDiscussion: formData.get("showDiscussion") === "on",
    status: (formData.get("status") as string) || "ACTIVE",
  });
  if (!parsed.success) return { error: describeZodError(parsed.error) };
  if (parsed.data.kind !== "GENERAL" && !parsed.data.moduleId) {
    return { error: "Pre-Test dan Post-Test wajib terikat ke satu modul" };
  }
  if (schoolIds.length) {
    const count = await prisma.school.count({ where: { id: { in: schoolIds } } });
    if (count !== schoolIds.length) return { error: "Sekolah tujuan tidak valid" };
  }
  const levelMatch = await validateCategorySchoolMatch(rawLevel, schoolIds);
  if (levelMatch.error) return { error: levelMatch.error };
  const educationLevel = levelMatch.level;
  const classValidation = validateClassForLevel(rawLevel === "SIM" ? categoryLevel : educationLevel, classLevel);
  if (!classValidation.ok) return { error: classValidation.error };

  const quiz = await prisma.$transaction(async (tx) => {
    await tx.quizToSchool.deleteMany({ where: { quizId: id } });
    return tx.quiz.update({
      where: { id },
      data: {
        ...parsed.data,
        educationLevel,
        classLevel: classValidation.classLevel,
        quizToSchools: schoolIds.length
          ? { create: schoolIds.map((schoolId) => ({ schoolId })) }
          : undefined,
      },
    });
  });
  fireActivity({
    actorId: user.id,
    schoolId: quiz.schoolId ?? undefined,
    action: "QUIZ_UPDATE",
    entity: "QUIZ",
    entityId: quiz.id,
    metadata: { title: quiz.title, schoolIds },
  });
  revalidatePath("/dashboard/admin/quizzes");
  return { ok: true };
}

export async function publishQuiz(id: string) {
  const user = await requireRole("ADMIN");
  const quiz = await prisma.quiz.findUnique({ where: { id } });
  if (!quiz) return { error: "Kuis tidak ditemukan" };

  // Cek SEMUA soal punya kunci jawaban valid sebelum publish. Kunci dianggap
  // valid hanya bila menunjuk huruf A-D yang opsinya benar-benar terisi.
  const questions = await prisma.quizQuestion.findMany({
    where: { quizId: id },
    select: { correctOption: true, optionA: true, optionB: true, optionC: true, optionD: true },
  });
  if (questions.length === 0) {
    return { error: "Kuis belum memiliki soal. Tambahkan soal sebelum menerbitkan." };
  }
  const invalidCount = countInvalidKeys(questions);
  if (invalidCount > 0) {
    return {
      error: `${invalidCount} soal belum memiliki kunci jawaban yang valid. Lengkapi kunci jawaban setiap soal sebelum menerbitkan.`,
    };
  }

  await prisma.quiz.update({ where: { id }, data: { status: "ACTIVE" } });
  fireActivity({
    actorId: user.id,
    schoolId: quiz.schoolId ?? undefined,
    action: "QUIZ_PUBLISH",
    entity: "QUIZ",
    entityId: quiz.id,
    metadata: { title: quiz.title },
  });
  revalidatePath("/dashboard/admin/quizzes");
  return { ok: true };
}

export async function editQuestion(id: string, formData: FormData) {
  const user = await requireRole("ADMIN");
  const parsed = questionSchema.safeParse({
    quizId: formData.get("quizId"),
    text: formData.get("text"),
    optionA: formData.get("optionA"),
    optionB: formData.get("optionB"),
    optionC: formData.get("optionC"),
    optionD: formData.get("optionD"),
    correctOption: formData.get("correctOption") || null,
    weight: Number(formData.get("weight") ?? 1),
    explanation: formData.get("explanation") || undefined,
    imageFileId: formData.get("imageFileId") || null,
    order: Number(formData.get("order") ?? 0),
  });
  if (!parsed.success) return { error: describeZodError(parsed.error) };
  const { quizId, ...rest } = parsed.data;
  // id dari argumen (path) lebih dipercaya daripada form
  const q = await prisma.quizQuestion.update({ where: { id }, data: { ...rest, quizId } });
  fireActivity({
    actorId: user.id,
    action: "QUIZ_QUESTION_UPDATE",
    entity: "QUIZ_QUESTION",
    entityId: q.id,
    metadata: { quizId },
  });
  revalidatePath(`/dashboard/admin/quizzes/${quizId}`);
  return { ok: true };
}

export async function deleteQuestion(id: string, quizId: string) {
  const user = await requireRole("ADMIN");
  await prisma.quizQuestion.delete({ where: { id } });
  fireActivity({
    actorId: user.id,
    action: "QUIZ_QUESTION_DELETE",
    entity: "QUIZ_QUESTION",
    entityId: id,
    metadata: { quizId },
  });
  revalidatePath(`/dashboard/admin/quizzes/${quizId}`);
  return { ok: true };
}

export async function savePdfReview(
  quizId: string,
  questions: {
    text: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    answer: string | null;
    explanation: string | null;
  }[]
) {
  const user = await requireRole("ADMIN");
  const quiz = await prisma.quiz.findFirst({ where: { id: quizId, deletedAt: null } });
  if (!quiz) return { error: "Kuis tidak ditemukan" };
  if (quiz.status !== "DRAFT") return { error: "Hanya kuis draf yang dapat diedit" };
  if (!Array.isArray(questions) || questions.length === 0) {
    return { error: "Hasil ekstraksi kosong" };
  }
  const existing = await prisma.quizQuestion.findMany({
    where: { quizId },
    orderBy: { order: "asc" },
    select: { id: true },
  });
  if (existing.length !== questions.length) {
    return { error: "Jumlah soal tidak cocok dengan draf. Gunakan Upload Ulang PDF untuk soal baru." };
  }

  if (existing.length > 0) {
    await prisma.$transaction(
      questions.map((q, idx) =>
        prisma.quizQuestion.update({
          where: { id: existing[idx].id },
          data: {
            text: q.text,
            optionA: q.optionA,
            optionB: q.optionB,
            optionC: q.optionC,
            optionD: q.optionD,
            correctOption: q.answer || null,
            explanation: q.explanation || null,
            order: idx + 1,
          },
        })
      )
    );
  }

  fireActivity({
    actorId: user.id,
    action: "QUIZ_PDF_REVIEW_SAVE",
    entity: "QUIZ",
    entityId: quiz.id,
    metadata: { title: quiz.title, questions: questions.length },
  });
  revalidatePath(`/dashboard/admin/quizzes/${quizId}`);
  return { ok: true };
}

export async function archiveQuizHard(id: string) {
  const user = await requireRole("ADMIN");
  const quiz = await prisma.quiz.findUnique({ where: { id } });
  if (!quiz) return { error: "Kuis tidak ditemukan" };
  await prisma.quiz.update({ where: { id }, data: { status: "ARCHIVED", deletedAt: new Date() } });
  fireActivity({
    actorId: user.id,
    schoolId: quiz.schoolId ?? undefined,
    action: "QUIZ_DELETE",
    entity: "QUIZ",
    entityId: quiz.id,
    metadata: { title: quiz.title },
  });
  revalidatePath("/dashboard/admin/quizzes");
  return { ok: true };
}

export async function updateSchool(id: string, formData: FormData) {
  const user = await requireRole("ADMIN");
  const parsed = (await import("@/lib/validations")).schoolSchema.safeParse({
    code: "", // kode internal tidak diedit admin; nilai lama dipertahankan
    name: formData.get("name"),
    educationLevel: formData.get("educationLevel"),
    address: formData.get("address"),
    city: formData.get("city"),
    province: formData.get("province"),
    status: formData.get("status") || "ACTIVE",
  });
  if (!parsed.success) return { error: describeZodError(parsed.error) };
  // Perbarui data sekolah tanpa menyentuh kolom internal `code` (NPSN dihapus dari UI).
  const { code: _internalCode, ...updates } = parsed.data;
  void _internalCode;

  // Standarisasi nama sekolah: prefiks wajib sesuai jenjang & jenis sekolah.
  const check = validateSchoolName(updates.name, updates.educationLevel);
  if (!check.ok) return { error: check.error ?? "Nama sekolah tidak valid" };

  // Penautan wilayah: sekolah boleh tanpa wilayah, tetapi jika memilih RW maka
  // RW harus berada di kelurahan yang dipilih agar scope pemantauan konsisten.
  const kelurahanId = (formData.get("kelurahanId") as string) || null;
  const rwId = (formData.get("rwId") as string) || null;
  let resolvedKelurahanId: string | null = null;
  let resolvedRwId: string | null = null;
  if (rwId) {
    const rw = await prisma.rw.findUnique({
      where: { id: rwId },
      select: { id: true, kelurahanId: true },
    });
    if (!rw) return { error: "RW tidak ditemukan" };
    if (kelurahanId && kelurahanId !== rw.kelurahanId) {
      return { error: "RW yang dipilih bukan bagian dari kelurahan tersebut" };
    }
    resolvedKelurahanId = rw.kelurahanId;
    resolvedRwId = rw.id;
  } else if (kelurahanId) {
    const kelurahan = await prisma.kelurahan.findUnique({
      where: { id: kelurahanId },
      select: { id: true },
    });
    if (!kelurahan) return { error: "Kelurahan tidak ditemukan" };
    resolvedKelurahanId = kelurahan.id;
  }
  const school = await prisma.school.update({
    where: { id },
    data: {
      ...updates,
      name: check.normalized,
      kelurahanId: resolvedKelurahanId,
      rwId: resolvedRwId,
    },
  });
  fireActivity({
    actorId: user.id,
    schoolId: school.id,
    action: "SCHOOL_UPDATE",
    entity: "SCHOOL",
    entityId: school.id,
    metadata: { name: school.name },
  });
  revalidatePath("/dashboard/admin/schools");
  return { ok: true };
}

/**
 * Atur logo sekolah (unggah/ganti/hapus) oleh Admin.
 * File logo disimpan di UploadedFile (persisten) dan direferensikan
 * lewat School.logoFileId sehingga setiap sekolah memiliki logo masing-masing.
 */
export async function setSchoolLogo(
  formData: FormData
): Promise<{ ok?: boolean; error?: string }> {
  const actor = await requireRole("ADMIN", "GURU");
  const schoolId = String(formData.get("schoolId") ?? "");
  const logoFileId = String(formData.get("logoFileId") ?? "") || null;
  const logoEmbeddedInput =
    String(formData.get("logoEmbedded") ?? "") || null;
  const removeLogo = formData.get("removeLogo") === "1";

  const school = await prisma.school.findUnique({ where: { id: schoolId } });
  if (!school) return { error: "Sekolah tidak ditemukan" };
  // Guru hanya dapat mengelola logo sekolah tempatnya mengajar.
  if (actor.role === "GURU" && schoolId !== actor.schoolId) {
    return { error: "Anda hanya dapat mengelola logo sekolah tempat Anda mengajar" };
  }

  if (removeLogo) {
    // Hapus referensi; file fisik dihapus setelah relasi dilepas.
    const oldFileId = school.logoFileId;
    await prisma.school.update({
      where: { id: schoolId },
      data: { logoFileId: null, logoUrl: null, logoEmbedded: null },
    });
    if (oldFileId) {
      const old = await prisma.uploadedFile.findUnique({ where: { id: oldFileId } });
      if (old && old.kind === "SCHOOL_LOGO") {
        await prisma.uploadedFile.delete({ where: { id: old.id } });
        removeStoredFile(old.storedName).catch(() => undefined);
      }
    }
    fireActivity({
      actorId: actor.id,
      schoolId: school.id,
      action: "SCHOOL_LOGO_REMOVE",
      entity: "SCHOOL",
      entityId: school.id,
      metadata: { name: school.name },
    });
    revalidatePath("/dashboard/admin/schools");
    revalidatePath("/dashboard/guru");
    revalidatePath("/dashboard/murid", "layout");
    revalidatePath("/dashboard/polisi", "layout");
    revalidatePath("/", "layout");
    revalidatePath("/tentang");
    return { ok: true };
  }

  if (!logoFileId) return { error: "File logo tidak ditemukan" };
  const file = await prisma.uploadedFile.findUnique({ where: { id: logoFileId } });
  if (!file || file.kind !== "SCHOOL_LOGO") {
    return { error: "File logo tidak valid" };
  }

  const oldFileId = school.logoFileId;
  const logoUrl = fileUrl(file.storedName);
  // Simpan data URI agar logo tetap tampil setelah redeploy Vercel
  // (storage /tmp bersifat ephemeral). Client mengirim logoEmbedded, tetapi
  // bila tidak ada, baca langsung dari penyimpanan sebagai cadangan.
  let logoEmbedded = logoEmbeddedInput;
  if (!logoEmbedded) {
    const buffer = await readStoredBuffer(file.storedName);
    if (buffer) logoEmbedded = `data:${file.mimeType};base64,${buffer.toString("base64")}`;
  }
  await prisma.school.update({
    where: { id: schoolId },
    data: { logoFileId: file.id, logoUrl, logoEmbedded },
  });

  // Hapus file lama bila mengganti logo.
  if (oldFileId && oldFileId !== file.id) {
    const old = await prisma.uploadedFile.findUnique({ where: { id: oldFileId } });
    if (old && old.kind === "SCHOOL_LOGO") {
      await prisma.uploadedFile.delete({ where: { id: old.id } });
      removeStoredFile(old.storedName).catch(() => undefined);
    }
  }

  fireActivity({
    actorId: actor.id,
    schoolId: school.id,
    action: oldFileId ? "SCHOOL_LOGO_UPDATE" : "SCHOOL_LOGO_UPLOAD",
    entity: "SCHOOL",
    entityId: school.id,
    metadata: { name: school.name, fileId: file.id },
  });
  revalidatePath("/dashboard/admin/schools");
  revalidatePath("/dashboard/guru");
  revalidatePath("/dashboard/murid", "layout");
  revalidatePath("/dashboard/polisi", "layout");
  revalidatePath("/", "layout");
  revalidatePath("/tentang");
  return { ok: true };
}

/**
 * Soft delete sekolah. Menonaktifkan seluruh akun Guru/Murid yang terhubung
 * dan mencabut semua sesi aktif mereka sehingga tidak dapat login lagi.
 * Data & riwayat tetap tersimpan (soft delete) sehingga Admin dapat memulihkan.
 */
export async function deleteSchool(id: string) {
  const actor = await requireRole("ADMIN");
  const school = await prisma.school.findUnique({ where: { id } });
  if (!school) return { error: "Sekolah tidak ditemukan" };
  if (school.deletedAt) return { error: "Sekolah sudah dalam status terhapus" };

  const result = await prisma.$transaction(async (tx) => {
    // Akun GURU & MURID yang terhubung sekolah dinonaktifkan (sesuai permintaan).
    const affectedUsers = await tx.user.findMany({
      where: {
        schoolId: id,
        deletedAt: null,
        role: { in: ["GURU", "MURID"] },
      },
      select: { id: true },
    });
    const affectedCount = affectedUsers.length;

    // Set nonaktif akun GURU/MURID sekolah (termasuk PENDING agar tidak bisa login).
    await tx.user.updateMany({
      where: {
        schoolId: id,
        deletedAt: null,
        status: "ACTIVE",
        role: { in: ["GURU", "MURID"] },
      },
      data: { status: "INACTIVE" },
    });
    await tx.user.updateMany({
      where: {
        schoolId: id,
        deletedAt: null,
        status: "PENDING",
        role: { in: ["GURU", "MURID"] },
      },
      data: { status: "INACTIVE" },
    });

    // Cabut seluruh sesi aktif milik user sekolah ini (aman untuk semua role).
    const allUserIds = await tx.user.findMany({
      where: { schoolId: id, deletedAt: null },
      select: { id: true },
    });
    const allIds = allUserIds.map((u) => u.id);
    if (allIds.length > 0) {
      await tx.userSession.deleteMany({ where: { userId: { in: allIds } } });
    }

    await tx.school.update({
      where: { id },
      data: { status: "INACTIVE", deletedAt: new Date(), deletedBy: actor.id },
    });

    return affectedCount;
  });

  fireActivity({
    actorId: actor.id,
    schoolId: id,
    action: "SCHOOL_DELETE",
    entity: "SCHOOL",
    entityId: id,
    metadata: {
      name: school.name,
      affectedCount: result,
    },
  });
  revalidatePath("/dashboard/admin/schools");
  revalidatePath("/dashboard/admin/users");
  revalidatePath("/dashboard/admin", "layout");
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Pulihkan sekolah yang dihapus (soft delete). Mengembalikan status sekolah
 * menjadi aktif dan mengaktifkan kembali akun Guru/Murid yang sebelumnya aktif.
 */
export async function restoreSchool(id: string) {
  const actor = await requireRole("ADMIN");
  const school = await prisma.school.findUnique({ where: { id } });
  if (!school) return { error: "Sekolah tidak ditemukan" };
  if (!school.deletedAt) return { error: "Sekolah tidak dalam status terhapus" };

  await prisma.school.update({
    where: { id },
    data: { status: "ACTIVE", deletedAt: null, deletedBy: null },
  });

  // Mengaktifkan kembali akun GURU/MURID yang sebelumnya terhubung sekolah
  // (non-terhapus permanen). Hak akses sesuai role masing-masing.
  const restored = await prisma.user.updateMany({
    where: {
      schoolId: id,
      deletedAt: null,
      role: { in: ["GURU", "MURID"] },
    },
    data: { status: "ACTIVE" },
  });

  fireActivity({
    actorId: actor.id,
    schoolId: id,
    action: "SCHOOL_RESTORE",
    entity: "SCHOOL",
    entityId: id,
    metadata: { name: school.name, restoredUserCount: restored.count },
  });
  revalidatePath("/dashboard/admin/schools");
  revalidatePath("/dashboard/admin/users");
  revalidatePath("/dashboard/admin", "layout");
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Hapus permanen sekolah (hanya Admin). Menghapus sekolah beserta akun
 * Guru/Murid terkait dan seluruh relasi: modul, kuis, jawaban, attempt,
 * progres, sesi, token, notifikasi, file, dan aktivitas yang terkait.
 * Tindakan tidak dapat dibatalkan — sekolah tidak muncul lagi di daftar aktif/terhapus.
 */
export async function permanentDeleteSchool(id: string) {
  const actor = await requireRole("ADMIN");
  const school = await prisma.school.findUnique({ where: { id } });
  if (!school) return { error: "Sekolah tidak ditemukan" };
  if (!school.deletedAt) {
    return { error: "Sekolah harus dihapus (soft delete) terlebih dahulu sebelum dihapus permanen" };
  }

  await prisma.$transaction(async (tx) => {
    // 1. User terkait: hapus data dependen agar FK tidak melanggar.
    const userIds = await tx.user.findMany({ where: { schoolId: id }, select: { id: true } });
    const ids = userIds.map((u) => u.id);

    if (ids.length > 0) {
      // Jawaban kuis -> attempt -> user
      const attempts = await tx.quizAttempt.findMany({
        where: { userId: { in: ids } },
        select: { id: true },
      });
      if (attempts.length > 0) {
        await tx.quizAnswer.deleteMany({ where: { attemptId: { in: attempts.map((a) => a.id) } } });
      }
      await tx.quizAttempt.deleteMany({ where: { userId: { in: ids } } });
      await tx.moduleProgress.deleteMany({ where: { userId: { in: ids } } });
      await tx.userSession.deleteMany({ where: { userId: { in: ids } } });
      await tx.passwordResetToken.deleteMany({ where: { userId: { in: ids } } });
      await tx.verificationToken.deleteMany({ where: { userId: { in: ids } } });
      await tx.notification.deleteMany({ where: { recipientId: { in: ids } } });

      // File milik user (avatar, dsb).
      const userFiles = await tx.uploadedFile.findMany({
        where: { ownerId: { in: ids } },
        select: { storedName: true },
      });
      await tx.uploadedFile.deleteMany({ where: { ownerId: { in: ids } } });
      for (const f of userFiles) removeStoredFile(f.storedName).catch(() => undefined);

      // ActivityLog milik user (actorId) di-set null; log terkait sekolah dihapus khusus sekolah.
      await tx.user.deleteMany({ where: { id: { in: ids } } });
    }

    // Modul memakai onDelete cascade untuk ModuleToSchool & ProgramModule,
    // tetapi ModuleProgress & Quiz ber-FK ke module dengan RESTRICT — harus dibersihkan.
    const allModules = await tx.module.findMany({
      where: { OR: [{ schoolId: id }, { moduleToSchools: { some: { schoolId: id } } }] },
      select: { id: true },
    });
    const allModuleIds = allModules.map((m) => m.id);
    if (allModuleIds.length > 0) {
      await tx.moduleProgress.deleteMany({ where: { moduleId: { in: allModuleIds } } });
      const moduleQuizzes = await tx.quiz.findMany({
        where: { moduleId: { in: allModuleIds } },
        select: { id: true },
      });
      const moduleQuizIds = moduleQuizzes.map((q) => q.id);
      if (moduleQuizIds.length > 0) {
        const a2 = await tx.quizAttempt.findMany({
          where: { quizId: { in: moduleQuizIds } },
          select: { id: true },
        });
        if (a2.length > 0) {
          await tx.quizAnswer.deleteMany({ where: { attemptId: { in: a2.map((a) => a.id) } } });
        }
        await tx.quizAttempt.deleteMany({ where: { quizId: { in: moduleQuizIds } } });
        await tx.quizQuestion.deleteMany({ where: { quizId: { in: moduleQuizIds } } });
        await tx.quiz.deleteMany({ where: { id: { in: moduleQuizIds } } });
      }
      await tx.moduleToSchool.deleteMany({ where: { moduleId: { in: allModuleIds } } });
      // File konten/thumbnail modul — hapus baris setelah modul dihapus (SET NULL aman).
      const modFiles = await tx.uploadedFile.findMany({
        where: {
          OR: [
            { moduleContent: { id: { in: allModuleIds } } },
            { moduleThumbnail: { id: { in: allModuleIds } } },
          ],
        },
        select: { storedName: true },
      });
      await tx.module.deleteMany({ where: { id: { in: allModuleIds } } });
      for (const f of modFiles) removeStoredFile(f.storedName).catch(() => undefined);
    }

    const schoolQuizzes = await tx.quiz.findMany({
      where: { OR: [{ schoolId: id }, { quizToSchools: { some: { schoolId: id } } }] },
      select: { id: true },
    });
    const schoolQuizIds = schoolQuizzes.map((q) => q.id);
    if (schoolQuizIds.length > 0) {
      const a3 = await tx.quizAttempt.findMany({
        where: { quizId: { in: schoolQuizIds } },
        select: { id: true },
      });
      if (a3.length > 0) {
        await tx.quizAnswer.deleteMany({ where: { attemptId: { in: a3.map((a) => a.id) } } });
      }
      await tx.quizAttempt.deleteMany({ where: { quizId: { in: schoolQuizIds } } });
      await tx.quizQuestion.deleteMany({ where: { quizId: { in: schoolQuizIds } } });
      await tx.quizToSchool.deleteMany({ where: { quizId: { in: schoolQuizIds } } });
      const quizFiles = await tx.uploadedFile.findMany({
        where: { quizSource: { id: { in: schoolQuizIds } } },
        select: { storedName: true },
      });
      await tx.quiz.deleteMany({ where: { id: { in: schoolQuizIds } } });
      for (const f of quizFiles) removeStoredFile(f.storedName).catch(() => undefined);
    }

    // 4. Log aktivitas & file logo sekolah.
    await tx.activityLog.deleteMany({ where: { schoolId: id } });
    if (school.logoFileId) {
      const logo = await tx.uploadedFile.findUnique({ where: { id: school.logoFileId } });
      if (logo && logo.kind === "SCHOOL_LOGO") {
        await tx.uploadedFile.delete({ where: { id: logo.id } });
        removeStoredFile(logo.storedName).catch(() => undefined);
      }
    }

    // 5. Hapus sekolah itu sendiri.
    await tx.school.delete({ where: { id } });
  });

  fireActivity({
    actorId: actor.id,
    action: "SCHOOL_PERMANENT_DELETE",
    entity: "SCHOOL",
    entityId: id,
    metadata: { name: school.name },
  });
  revalidatePath("/dashboard/admin/schools");
  revalidatePath("/dashboard/admin/users");
  revalidatePath("/dashboard/admin", "layout");
  return { ok: true };
}

export async function updateUserSettings(
  formData: FormData
): Promise<{ ok?: boolean; error?: string }> {
  const user = await requireRole("ADMIN", "GURU", "POLISI", "MURID");
  const name = normalizeIdentityName(String(formData.get("name") ?? ""));
  const phone = String(formData.get("phone") ?? "") || null;
  const avatarUrl = String(formData.get("avatarUrl") ?? "") || null;
  const birthDateRaw = formData.get("birthDate");
  const email = String(formData.get("email") ?? "").toLowerCase();

  if (name.length < 2) return { error: "Nama minimal 2 karakter" };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Email tidak valid" };
  if (email && email !== user.email) {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return { error: "Email sudah digunakan" };
  }

  const data: Record<string, unknown> = { name, phone, avatarUrl };
  if (email && email !== user.email) data.email = email;
  if (birthDateRaw) {
    const bd = new Date(String(birthDateRaw));
    if (!Number.isNaN(bd.getTime())) data.birthDate = bd;
  }

  await prisma.user.update({ where: { id: user.id }, data });
  fireActivity({
    actorId: user.id,
    schoolId: user.schoolId,
    action: "PROFILE_UPDATE",
    entity: "USER",
    entityId: user.id,
    metadata: { name, hasAvatar: !!avatarUrl },
  });
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}

// Keep the import used for callers that need actor context without writing.
export { actorContext };