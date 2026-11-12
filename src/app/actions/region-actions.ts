"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/audit";
import { regionSchema, rwSchema } from "@/lib/validations";
import { normalizeIdentityName } from "@/lib/constants";

function fire(input: Parameters<typeof logActivity>[0]) {
  logActivity(input).catch(() => undefined);
}

function revalidateRegionPaths() {
  revalidatePath("/dashboard/admin/wilayah");
  revalidatePath("/dashboard/admin/schools");
  revalidatePath("/dashboard/admin/users");
}

/** Buat data Kelurahan baru. */
export async function createKelurahan(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const parsed = regionSchema.safeParse({
    name: normalizeIdentityName(String(formData.get("name") ?? "")),
    code: String(formData.get("code") ?? "").toUpperCase().trim(),
    district: normalizeIdentityName(String(formData.get("district") ?? "")) || null,
    city: normalizeIdentityName(String(formData.get("city") ?? "")),
    province: normalizeIdentityName(String(formData.get("province") ?? "")),
    status: (String(formData.get("status") ?? "ACTIVE") as "ACTIVE" | "INACTIVE") || "ACTIVE",
  });
  if (!parsed.success) return { error: "Data kelurahan tidak valid" };

  const exists = await prisma.kelurahan.findFirst({
    where: {
      OR: [{ code: parsed.data.code }, { name: parsed.data.name, city: parsed.data.city }],
    },
    select: { id: true },
  });
  if (exists) return { error: "Kelurahan dengan kode/nama & kota tersebut sudah ada" };

  const created = await prisma.kelurahan.create({ data: parsed.data });
  fire({
    actorId: admin.id,
    action: "KELURAHAN_CREATE",
    entity: "KELURAHAN",
    entityId: created.id,
    metadata: { name: created.name, city: created.city },
  });
  revalidateRegionPaths();
  return { ok: true };
}

/** Perbarui data Kelurahan. */
export async function updateKelurahan(id: string, formData: FormData) {
  const admin = await requireRole("ADMIN");
  const target = await prisma.kelurahan.findUnique({ where: { id } });
  if (!target) return { error: "Kelurahan tidak ditemukan" };
  const parsed = regionSchema.safeParse({
    name: normalizeIdentityName(String(formData.get("name") ?? "")),
    code: String(formData.get("code") ?? "").toUpperCase().trim(),
    district: normalizeIdentityName(String(formData.get("district") ?? "")) || null,
    city: normalizeIdentityName(String(formData.get("city") ?? "")),
    province: normalizeIdentityName(String(formData.get("province") ?? "")),
    status: (String(formData.get("status") ?? "ACTIVE") as "ACTIVE" | "INACTIVE") || "ACTIVE",
  });
  if (!parsed.success) return { error: "Data kelurahan tidak valid" };

  const duplicate = await prisma.kelurahan.findFirst({
    where: {
      id: { not: id },
      OR: [{ code: parsed.data.code }, { name: parsed.data.name, city: parsed.data.city }],
    },
    select: { id: true },
  });
  if (duplicate) return { error: "Kode/nama kelurahan sudah dipakai data lain" };

  await prisma.kelurahan.update({ where: { id }, data: parsed.data });
  fire({
    actorId: admin.id,
    action: "KELURAHAN_UPDATE",
    entity: "KELURAHAN",
    entityId: id,
    metadata: { name: parsed.data.name },
  });
  revalidateRegionPaths();
  return { ok: true };
}

/** Hapus Kelurahan bila belum dipakai RW/sekolah/pengguna. */
export async function deleteKelurahan(id: string) {
  await requireRole("ADMIN");
  const usage = await prisma.kelurahan.findUnique({
    where: { id },
    select: {
      _count: { select: { rws: true, schools: true, users: true } },
    },
  });
  if (!usage) return { error: "Kelurahan tidak ditemukan" };
  const used =
    usage._count.rws + usage._count.schools + usage._count.users > 0;
  if (used) {
    return {
      error:
        "Kelurahan masih dipakai data RW, sekolah, atau pengguna. Nonaktifkan saja agar riwayat tetap utuh.",
    };
  }
  await prisma.kelurahan.delete({ where: { id } });
  revalidateRegionPaths();
  return { ok: true };
}

/** Buat RW di dalam satu Kelurahan. */
export async function createRw(formData: FormData) {
  const admin = await requireRole("ADMIN");
  const parsed = rwSchema.safeParse({
    kelurahanId: String(formData.get("kelurahanId") ?? ""),
    number: String(formData.get("number") ?? "").trim(),
    name: normalizeIdentityName(String(formData.get("name") ?? "")),
    code: String(formData.get("code") ?? "").toUpperCase().trim(),
    status: (String(formData.get("status") ?? "ACTIVE") as "ACTIVE" | "INACTIVE") || "ACTIVE",
  });
  if (!parsed.success) return { error: "Data RW tidak valid" };

  const kelurahan = await prisma.kelurahan.findUnique({
    where: { id: parsed.data.kelurahanId },
    select: { id: true },
  });
  if (!kelurahan) return { error: "Kelurahan tidak ditemukan" };

  const duplicate = await prisma.rw.findFirst({
    where: {
      OR: [
        { code: parsed.data.code },
        { kelurahanId: parsed.data.kelurahanId, number: parsed.data.number },
      ],
    },
    select: { id: true },
  });
  if (duplicate) return { error: "Nomor RW atau kode RW sudah dipakai" };

  const created = await prisma.rw.create({ data: parsed.data });
  fire({
    actorId: admin.id,
    action: "RW_CREATE",
    entity: "RW",
    entityId: created.id,
    metadata: { name: created.name, kelurahanId: created.kelurahanId },
  });
  revalidateRegionPaths();
  return { ok: true };
}

/** Perbarui data RW (termasuk pindah kelurahan). */
export async function updateRw(id: string, formData: FormData) {
  const admin = await requireRole("ADMIN");
  const target = await prisma.rw.findUnique({ where: { id } });
  if (!target) return { error: "RW tidak ditemukan" };
  const parsed = rwSchema.safeParse({
    kelurahanId: String(formData.get("kelurahanId") ?? target.kelurahanId),
    number: String(formData.get("number") ?? "").trim(),
    name: normalizeIdentityName(String(formData.get("name") ?? "")),
    code: String(formData.get("code") ?? "").toUpperCase().trim(),
    status: (String(formData.get("status") ?? "ACTIVE") as "ACTIVE" | "INACTIVE") || "ACTIVE",
  });
  if (!parsed.success) return { error: "Data RW tidak valid" };

  const duplicate = await prisma.rw.findFirst({
    where: {
      id: { not: id },
      OR: [
        { code: parsed.data.code },
        { kelurahanId: parsed.data.kelurahanId, number: parsed.data.number },
      ],
    },
    select: { id: true },
  });
  if (duplicate) return { error: "Nomor RW atau kode RW sudah dipakai data lain" };

  await prisma.$transaction(async (tx) => {
    await tx.rw.update({ where: { id }, data: parsed.data });
    if (parsed.data.kelurahanId !== target.kelurahanId) {
      await tx.user.updateMany({
        where: { rwId: id },
        data: { kelurahanId: parsed.data.kelurahanId },
      });
      await tx.school.updateMany({
        where: { rwId: id },
        data: { kelurahanId: parsed.data.kelurahanId },
      });
    }
  });
  fire({
    actorId: admin.id,
    action: "RW_UPDATE",
    entity: "RW",
    entityId: id,
    metadata: { name: parsed.data.name },
  });
  revalidateRegionPaths();
  return { ok: true };
}

/** Hapus RW bila belum dipakai sekolah/pengguna. */
export async function deleteRw(id: string) {
  await requireRole("ADMIN");
  const usage = await prisma.rw.findUnique({
    where: { id },
    select: { _count: { select: { schools: true, users: true } } },
  });
  if (!usage) return { error: "RW tidak ditemukan" };
  if (usage._count.schools + usage._count.users > 0) {
    return {
      error:
        "RW masih dipakai sekolah atau pengguna. Nonaktifkan saja agar riwayat tetap utuh.",
    };
  }
  await prisma.rw.delete({ where: { id } });
  revalidateRegionPaths();
  return { ok: true };
}
