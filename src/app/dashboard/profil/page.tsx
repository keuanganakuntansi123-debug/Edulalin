import { requireRole } from "@/lib/guards";
import { getRoleLabel, levelDisplayLabel } from "@/lib/constants";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileForm } from "@/components/dashboard/profile-form";
import { Badge } from "@/components/ui/badge";
import { prisma } from "@/lib/prisma";

export const instant = false;

export default async function DashboardProfilPage() {
  const user = await requireRole("ADMIN", "GURU", "POLISI", "MURID", "RW", "KELURAHAN");
  const levelLabel = user.educationLevel ? levelDisplayLabel(user.educationLevel) : null;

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
    <div className="mx-auto max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Profil Saya</h1>
          <p className="mt-1 text-muted-foreground">Kelola identitas yang tampil di seluruh dashboard.</p>
        </div>
        <Badge variant="secondary">{getRoleLabel(user.role)}</Badge>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Identitas</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileForm
            name={user.name}
            email={user.email}
            phone={user.phone}
            avatarUrl={user.embeddedAvatar ?? user.avatarUrl}
            schoolName={user.school?.name ?? null}
            educationLevel={levelLabel}
            classLevel={user.classLevel}
            major={user.major}
            policeLevel={user.policeLevel}
            policeUnit={user.policeUnit}
            policeDivision={user.policeDivision}
            kelurahanId={user.kelurahanId}
            rwId={user.rwId}
            kelurahanOptions={kelurahan}
            rwOptions={rwList}
            regionLocked={user.role === "RW" || user.role === "KELURAHAN"}
            regionLabel={
              user.role === "RW"
                ? "Wilayah RW"
                : user.role === "KELURAHAN"
                  ? "Wilayah Kelurahan"
                  : "Wilayah Domisili"
            }
            showSchoolInfo={user.role !== "ADMIN"}
          />
        </CardContent>
      </Card>
    </div>
  );
}