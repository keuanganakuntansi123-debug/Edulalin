import Link from "next/link";
import { School, Users, BookOpen, ClipboardList, GraduationCap, Percent } from "lucide-react";
import { DashboardWelcome } from "@/components/dashboard/dashboard-welcome";
import { DashboardClock } from "@/components/dashboard/live-clock";
import { StatCard } from "@/components/dashboard/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getMonitorSummary } from "@/lib/monitor-service";
import type { MonitorScope } from "@/lib/region-scope";

const ROLE_DESCRIPTION: Record<string, string> = {
  POLISI:
    "Pantau edukasi keselamatan lalu lintas di sekolah yang menjadi kewenangan pemantauan Anda.",
  RW: "Pantau sekolah, guru, murid, modul, dan kuis di wilayah RW Anda.",
  KELURAHAN: "Pantau sekolah, guru, murid, modul, dan kuis di seluruh RW dalam kelurahan Anda.",
};

/**
 * Dashboard pemantauan bersama untuk Polisi, RW, dan Kelurahan.
 * Tampilan & fitur identik — hanya cakupan data yang berbeda.
 */
export async function MonitorDashboard({
  scope,
  basePath,
  name,
  police = {},
}: {
  scope: MonitorScope;
  basePath: string;
  name: string;
  police?: {
    policeLevel?: string | null;
    policeUnit?: string | null;
    policeDivision?: string | null;
  };
}) {
  const summary = await getMonitorSummary(scope);

  return (
    <div>
      <DashboardClock className="mb-4" />
      <DashboardWelcome
        role={scope.role === "POLISI" ? "POLISI" : scope.role === "RW" ? "RW" : "KELURAHAN"}
        name={name}
        policeLevel={police.policeLevel}
        policeUnit={police.policeUnit}
        policeDivision={police.policeDivision}
        regionLabel={scope.label}
        description={ROLE_DESCRIPTION[scope.role]}
        actions={
          <Link href={`${basePath}/statistik`}>
            <Button size="sm" className="bg-white text-blue-800 hover:bg-blue-50">
              Ringkasan Statistik
            </Button>
          </Link>
        }
      />

      {scope.unlinked && (
        <Card className="mt-4 border-amber-200 bg-amber-50">
          <CardContent className="pt-5 text-sm text-amber-900">
            Akun Anda belum terhubung ke {scope.role === "RW" ? "RW" : "Kelurahan"}. Hubungi Admin
            agar data wilayah ditautkan sebelum data pemantauan dapat ditampilkan.
          </CardContent>
        </Card>
      )}

      <div className="mt-6 grid gap-3 rounded-2xl border border-border bg-slate-50/70 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-white px-3 py-2 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Cakupan Data
          </p>
          <p className="truncate text-sm font-semibold">{scope.label}</p>
        </div>
        <div className="rounded-xl bg-white px-3 py-2 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Guru Terpantau
          </p>
          <p className="text-sm font-semibold">{summary.guru} guru</p>
        </div>
        <div className="rounded-xl bg-white px-3 py-2 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Rata-rata Nilai
          </p>
          <p className="text-sm font-semibold">
            {summary.rataRata != null ? `${summary.rataRata}/100` : "-"}
          </p>
        </div>
        <div className="rounded-xl bg-white px-3 py-2 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Tingkat Kelulusan
          </p>
          <p className="text-sm font-semibold">{summary.kelulusan}%</p>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Sekolah Terpantau"
          value={summary.sekolah}
          icon={School}
          href={`${basePath}/sekolah`}
          accent="blue"
        />
        <StatCard
          label="Total Murid"
          value={summary.murid}
          icon={Users}
          href={`${basePath}/murid`}
          accent="emerald"
        />
        <StatCard
          label="Modul Pembelajaran"
          value={summary.modul}
          icon={BookOpen}
          href={`${basePath}/modul`}
          accent="purple"
        />
        <StatCard
          label="Kuis Aktif"
          value={summary.kuis}
          icon={ClipboardList}
          href={`${basePath}/kuis`}
          accent="amber"
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Pengerjaan Kuis Murid"
          value={summary.pengerjaan}
          icon={GraduationCap}
          href={`${basePath}/kuis`}
          accent="sky"
        />
        <StatCard
          label="Tingkat Kelulusan"
          value={summary.kelulusan}
          suffix="%"
          icon={Percent}
          href={`${basePath}/statistik`}
          accent="rose"
        />
      </div>

      <p className="mt-6 text-sm text-muted-foreground">
        Data ditampilkan real-time sesuai hak akses Anda. Cakupan: {scope.label}.
      </p>
    </div>
  );
}
