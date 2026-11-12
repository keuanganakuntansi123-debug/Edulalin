import type { Metadata } from "next";
import { registerAction } from "@/app/actions/auth-actions";
import { RegisterForm } from "./register-form";
import { AuthCard } from "@/components/auth/auth-card";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Registrasi | EDULALIN | Edukasi Lalu Lintas" };

export const instant = false;

export default async function RegisterPage() {
  const [kelurahan, rwList] = await Promise.all([
    prisma.kelurahan.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ city: "asc" }, { name: "asc" }],
      select: { id: true, name: true, city: true },
    }),
    prisma.rw.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ kelurahanId: "asc" }, { number: "asc" }],
      select: { id: true, name: true, kelurahanId: true },
    }),
  ]);

  return (
    <AuthCard
      title="Daftar sebagai Murid"
      subtitle="Registrasi publik hanya untuk murid. Akun guru dan polisi dibuat oleh admin."
      variant="register"
    >
      <RegisterForm action={registerAction} kelurahan={kelurahan} rwList={rwList} />
    </AuthCard>
  );
}