import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SchoolLogo } from "@/components/school/school-logo";
import { Eye, MapPin, Users } from "lucide-react";
import { levelDisplayLabel } from "@/lib/constants";
import { listMonitorSchools } from "@/lib/monitor-service";
import type { MonitorScope } from "@/lib/region-scope";
import { MonitorFilters } from "@/components/monitor/monitor-filters";
import { MonitorEmpty } from "@/components/monitor/monitor-empty";

/**
 * Daftar Sekolah pemantauan (Polisi/RW/Kelurahan) — hanya sekolah dalam
 * cakupan aktor. Dilengkapi filter jenjang & pencarian nama sekolah.
 */
export async function MonitorSchoolList({
  scope,
  basePath,
  searchParams,
}: {
  scope: MonitorScope;
  basePath: string;
  searchParams: { level?: string; q?: string };
}) {
  const level = searchParams.level ?? "all";
  const q = (searchParams.q ?? "").trim().toLowerCase();

  const schools = (await listMonitorSchools(scope)).filter((s) => {
    if (level !== "all" && s.educationLevel !== level) return false;
    if (q && !s.name.toLowerCase().includes(q)) return false;
    return true;
  });

  const levels = (["SD", "SMP", "SMA", "SMK"] as const).map((l) => ({
    value: l,
    label: levelDisplayLabel(l),
  }));

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Daftar Sekolah</h1>
          <p className="mt-1 text-muted-foreground">
            Sekolah mitra dalam cakupan Anda — {scope.label}.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-muted-foreground">
          <Eye className="h-3.5 w-3.5" /> Hanya baca
        </span>
      </div>

      <div className="mt-4">
        <MonitorFilters
          level={level}
          levels={levels}
          q={searchParams.q}
          placeholder="Cari nama sekolah..."
        />
      </div>

      {schools.length === 0 ? (
        <MonitorEmpty message="Belum ada sekolah dalam cakupan Anda." />
      ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {schools.map((s) => (
            <Card key={s.id} className="transition-shadow hover:shadow-md">
              <CardContent className="pt-5">
                <div className="flex items-start gap-3">
                  <SchoolLogo
                    logoUrl={s.logoUrl}
                    embedded={s.logoEmbedded}
                    name={s.name}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold line-clamp-1">{s.name}</h3>
                      <Badge variant="secondary">{levelDisplayLabel(s.educationLevel)}</Badge>
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3" /> {s.city}, {s.province}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {s.kelurahan?.name ? `Kelurahan ${s.kelurahan.name}` : "-"}
                      {s.rw?.name ? ` • ${s.rw.name}` : ""}
                    </p>
                    <p className="mt-2 flex items-center gap-1 text-xs font-medium">
                      <Users className="h-3.5 w-3.5" /> {s._count.users} murid terdaftar
                    </p>
                    <div className="mt-3">
                      <Link href={`${basePath}/sekolah/${s.id}`}>
                        <Button size="sm" variant="outline">
                          <Eye className="h-4 w-4" /> Lihat Detail Sekolah
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
