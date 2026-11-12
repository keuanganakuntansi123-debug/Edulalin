import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSessionToken, setSessionCookie, clearSessionCookie, getCurrentUser } from "@/lib/session";
import { logActivity } from "@/lib/audit";
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from "@/lib/validations";
import { headers } from "next/headers";
import { z } from "zod";
import {
  dashboardPath,
  normalizeEducationLevel,
  normalizeIdentityName,
  validateSchoolName,
} from "@/lib/constants";
export { dashboardPath };

export type AuthResult<T = unknown> =
  | { success: true; data: T }
  | { success: false; errors: Record<string, string>; message: string };

function genericError(): AuthResult<never> {
  return {
    success: false,
    errors: {},
    message: "Email atau password salah",
  };
}

function accountUnavailableError(): AuthResult<never> {
  return {
    success: false,
    errors: {},
    message:
      "Akun tidak dapat digunakan: akun dinonaktifkan atau terhubung ke sekolah yang sudah tidak aktif. Hubungi Admin.",
  };
}

/** Login dengan email & password. Hanya user aktif yang bisa masuk. */
export async function login(input: LoginInput): Promise<AuthResult<{ redirectTo: string }>> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: zodErrors(parsed), message: "Periksa kembali input Anda" };
  }
  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  // Akun tidak ditemukan / dinonaktifkan / terhapus — beri tahu pengguna agar
  // dapat menghubungi admin, tanpa membocorkan detail akun.
  if (!user) return genericError();
  if (user.deletedAt || user.status === "INACTIVE" || user.status === "PENDING") {
    return accountUnavailableError();
  }
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) return genericError();

  const token = await createSessionToken({ userId: user.id, role: user.role });
  await setSessionCookie(token);

  const reqHeaders = await headers();
  await logActivity({
    actorId: user.id,
    schoolId: user.schoolId,
    action: "LOGIN",
    entity: "USER",
    entityId: user.id,
    ipAddress: reqHeaders.get("x-forwarded-for"),
    userAgent: reqHeaders.get("user-agent"),
  });

  const redirectTo = dashboardPath(user.role);
  return { success: true, data: { redirectTo } };
}

/** Registrasi publik HANYA untuk MURID. Role ditetapkan server. */
export async function register(input: RegisterInput): Promise<AuthResult<{ redirectTo: string }>> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: zodErrors(parsed), message: "Periksa kembali data pendaftaran" };
  }
  const data = parsed.data;

  // Normalisasi data wajib HURUF KAPITAL (per ketentuan platform).
  const normalizedName = normalizeIdentityName(data.name);
  const normalizedClass = normalizeIdentityName(data.classLevel);
  const normalizedMajor = normalizeIdentityName(data.major);

  // Jenjang diturunkan dari prefiks nama sekolah (SDN/SMPN/SMAN/SMKN/SDS/…)
  // agar data sekolah, jenjang, dan jurusan selalu sinkron antar aktor.
  // Nama sekolah yang dipakai adalah bentuk kanonik (mis. "SMA NEGERI 82" →
  // "SMAN 82") sehingga perbedaan penulisan tidak membuat sekolah duplikat.
  const schoolCheck = validateSchoolName(data.schoolName, data.educationLevel);
  const schoolName = schoolCheck.ok
    ? schoolCheck.normalized
    : normalizeIdentityName(data.schoolName);
  const educationLevel: ReturnType<typeof normalizeEducationLevel> = schoolCheck.ok
    ? (schoolCheck.educationLevel as ReturnType<typeof normalizeEducationLevel>)
    : normalizeEducationLevel(data.educationLevel ?? "", data.classLevel);

  // Jurusan hanya untuk SMA & SMK. SD & SMP tidak memiliki jurusan.
  const majorForLevel =
    educationLevel === "SMA" || educationLevel === "SMK" ? normalizedMajor || null : null;

  const existing = await prisma.user.findUnique({ where: { email: data.email.toLowerCase() } });
  if (existing) {
    return { success: false, errors: {}, message: "Email sudah terdaftar" };
  }

  // Cari sekolah berdasarkan nama (tidak peka huruf besar/kecil).
  // Hanya sekolah AKTIF (belum dihapus) yang dipakai, supaya murid baru tidak
  // terhubung ke sekolah yang sudah diarsipkan/dihapus (yang memblokir login).
  // Jika belum ada, sekolah dibuat otomatis sehingga data tetap terintegrasi.
  let school = await prisma.school.findFirst({
    where: { name: { equals: schoolName, mode: "insensitive" }, deletedAt: null },
  });
  if (!school) {
    // Coba aktifkan kembali sekolah nonaktif dengan nama sama (jika ada),
    // supaya murid terhubung ke sekolah terdaftar yang valid.
    const inactive = await prisma.school.findFirst({
      where: { name: { equals: schoolName, mode: "insensitive" }, deletedAt: { not: null } },
    });
    if (inactive) {
      school = await prisma.school.update({
        where: { id: inactive.id },
        data: { status: "ACTIVE", deletedAt: null, deletedBy: null, name: schoolName, educationLevel },
      });
    }
  }
  if (!school) {
    const slug = schoolName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40);
    school = await prisma.school.create({
      data: {
        code: `SKL-${slug || "sekolah"}-${Date.now().toString(36)}`,
        name: schoolName,
        educationLevel,
        address: "-",
        city: "-",
        province: "-",
        status: "ACTIVE",
      },
    });
  }

  // Role MURID selalu ditetapkan server; tanggalkan tanggal lahir di atas 100 tahun
  const passwordHash = await hashPassword(data.password);

  // Wilayah domisili (opsional): RW wajib berada di kelurahan yang dipilih
  // agar relasi RW ↔ Kelurahan ↔ sekolah selalu konsisten di database.
  let regionKelurahanId: string | null = null;
  let regionRwId: string | null = null;
  const inputKelurahan = (data.kelurahanId ?? "").trim() || null;
  const inputRw = (data.rwId ?? "").trim() || null;
  if (inputRw) {
    const rw = await prisma.rw.findFirst({
      where: { id: inputRw, status: "ACTIVE" },
      select: { id: true, kelurahanId: true },
    });
    if (!rw) {
      return { success: false, errors: { rwId: "RW tidak ditemukan" }, message: "Data wilayah tidak valid" };
    }
    if (inputKelurahan && inputKelurahan !== rw.kelurahanId) {
      return {
        success: false,
        errors: { rwId: "RW tidak berada di kelurahan tersebut" },
        message: "Data wilayah tidak konsisten",
      };
    }
    regionKelurahanId = rw.kelurahanId;
    regionRwId = rw.id;
  } else if (inputKelurahan) {
    const kelurahan = await prisma.kelurahan.findFirst({
      where: { id: inputKelurahan, status: "ACTIVE" },
      select: { id: true },
    });
    if (!kelurahan) {
      return {
        success: false,
        errors: { kelurahanId: "Kelurahan tidak ditemukan" },
        message: "Data wilayah tidak valid",
      };
    }
    regionKelurahanId = kelurahan.id;
  }
  const user = await prisma.user.create({
    data: {
      name: normalizedName,
      email: data.email.toLowerCase(),
      passwordHash,
      role: "MURID",
      birthDate: data.birthDate,
      schoolId: school.id,
        kelurahanId: regionKelurahanId,
        rwId: regionRwId,
      educationLevel,
      classLevel: normalizedClass || null,
      major: majorForLevel,
      phone: data.phone ?? null,
      status: "ACTIVE",
      verifiedAt: new Date(),
    },
  });

  const reqHeaders = await headers();
  await logActivity({
    actorId: user.id,
    schoolId: user.schoolId,
    action: "REGISTER",
    entity: "USER",
    entityId: user.id,
    ipAddress: reqHeaders.get("x-forwarded-for"),
    userAgent: reqHeaders.get("user-agent"),
  });

  // Setelah registrasi berhasil, arahkan pengguna ke halaman Login.
  return { success: true, data: { redirectTo: "/login" } };
}

export async function logout(): Promise<void> {
  const reqHeaders = await headers();
  const user = await getCurrentUser();
  if (user) {
    await logActivity({
      actorId: user.id,
      schoolId: user.schoolId,
      action: "LOGOUT",
      entity: "USER",
      entityId: user.id,
      ipAddress: reqHeaders.get("x-forwarded-for"),
      userAgent: reqHeaders.get("user-agent"),
    });
  }
  await clearSessionCookie();
}

type ZodFail<T> = { success: false; error: z.ZodError<T> };

function zodErrors<T>(result: ZodFail<T>): Record<string, string> {
  const flat: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join(".") || "form";
    if (!flat[key]) flat[key] = issue.message;
  }
  return flat;
}