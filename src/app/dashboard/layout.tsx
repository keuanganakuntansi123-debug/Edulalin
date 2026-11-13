import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { DashboardShell } from "@/components/dashboard/shell";
import { headers } from "next/headers";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const headerList = await headers();
  const pathname = headerList.get("x-pathname") ?? "/dashboard";

  // Identitas wilayah akun: RW menampilkan nomor RW + kelurahan asalnya,
  // Kelurahan menampilkan nama kelurahan yang didaftarkan Admin.
  const regionLabel =
    user.role === "RW" && user.rw
      ? `RW ${user.rw.number} · KELURAHAN ${user.rw.kelurahan?.name ?? user.kelurahan?.name ?? "-"}`
      : user.role === "KELURAHAN" && user.kelurahan
        ? `KELURAHAN ${user.kelurahan.name}`
        : null;

  return (
    <DashboardShell
      role={user.role}
      name={user.name}
      avatarUrl={user.embeddedAvatar ?? user.avatarUrl}
      regionLabel={regionLabel}
      pathname={pathname}
    >
      {children}
    </DashboardShell>
  );
}