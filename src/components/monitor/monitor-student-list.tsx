import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Users, GraduationCap } from "lucide-react";
import { levelDisplayLabel, classOptionsForLevel } from "@/lib/constants";
import { listMonitorMurid } from "@/lib/monitor-service";
import type { MonitorScope } from "@/lib/region-scope";
import { MonitorFilters } from "@/components/monitor/monitor-filters";
import { MonitorEmpty } from "@/components/monitor/monitor-empty";

/**
 * Jumlah Murid pemantauan: daftar jumlah & identitas murid per sekolah.
 * Seluruh informasi nilai/kuis berada di halaman Pemantauan Kuis agar
 * tidak tercampur.
 */
export async function MonitorStudentList({
  scope,
  searchParams,
}: {
  scope: MonitorScope;
  searchParams: { level?: string; schoolId?: string; q?: string; classLevel?: string };
}) {
  const level = searchParams.level ?? "all";
  const schoolId = searchParams.schoolId ?? "all";
  const q = (searchParams.q ?? "").trim().toLowerCase();

  const all = await listMonitorMurid(scope);
  const schools = [...new Map(
    all
      .filter((m) => m.school != null)
      .map((m) => [m.school!.id, { id: m.school!.id, name: m.school!.name }])
  ).values()].sort((a, b) => a.name.localeCompare(b.name));

  const murid = all.filter((m) => {
    if (level !== "all" && m.school?.educationLevel !== level) return false;
    if (schoolId !== "all" && m.school?.id !== schoolId) return false;
    if (searchParams.classLevel && searchParams.classLevel !== "all" && m.classLevel !== searchParams.classLevel) return false;
    if (q && !m.name.toLowerCase().includes(q) && !m.email.toLowerCase().includes(q)) return false;
    return true;
  });

  // Kelompokkan berdasarkan sekolah agar identitas & jumlah terbaca per sekolah.
  const grouped = new Map<string, { name: string; level: string | null; items: typeof murid }>();
  for (const m of murid) {
    const key = m.school?.id ?? "__none__";
    if (!grouped.has(key)) {
      grouped.set(key, {
        name: m.school?.name ?? "Belum terhubung sekolah",
        level: m.school?.educationLevel ?? null,
        items: [],
      });
    }
    grouped.get(key)!.items.push(m);
  }

  const levels = (["SD", "SMP", "SMA", "SMK"] as const).map((l) => ({
    value: l,
    label: levelDisplayLabel(l),
  }));

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Jumlah Murid</h1>
          <p className="mt-1 text-muted-foreground">
            Daftar jumlah & identitas murid per sekolah — {scope.label}. Nilai kuis ada di
            Pemantauan Kuis.
          </p>
        </div>
        <Badge variant="secondary">{murid.length} murid</Badge>
      </div>

      <div className="mt-4">
        <MonitorFilters
          level={level}
          levels={levels}
          schoolId={schoolId}
          schools={schools}
          classLevel={searchParams.classLevel}
          classLevels={level !== "all"
            ? classOptionsForLevel(level).map((kelas) => ({ value: kelas, label: `Kelas ${kelas}` }))
            : []}
          q={searchParams.q}
          placeholder="Cari nama/email murid..."
        />
      </div>

      {murid.length === 0 ? (
        <MonitorEmpty message="Belum ada murid dalam cakupan Anda." />
      ) : (
        <div className="mt-6 space-y-6">
          {[...grouped.entries()].map(([key, group]) => (
            <Card key={key}>
              <CardHeader className="flex-row items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="h-4 w-4 text-primary" /> {group.name}
                </CardTitle>
                <div className="flex items-center gap-2">
                  {group.level && (
                    <Badge variant="outline">{levelDisplayLabel(group.level)}</Badge>
                  )}
                  <Badge variant="secondary">{group.items.length} murid</Badge>
                </div>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full min-w-140 text-sm">
                  <thead className="whitespace-nowrap bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Nama</th>
                      <th className="px-3 py-2">Jenjang</th>
                      <th className="px-3 py-2">Kelas / Jurusan</th>
                      <th className="px-3 py-2">Email</th>
                      <th className="px-3 py-2">Domisili</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {group.items.map((m) => (
                      <tr key={m.id}>
                        <td className="px-3 py-2 font-medium">{m.name}</td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {m.educationLevel ? levelDisplayLabel(m.educationLevel) : "-"}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {m.classLevel ? `Kelas ${m.classLevel}` : "-"}
                          {m.major ? ` • ${m.major}` : ""}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">{m.email}</td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {[
                            m.rt ? `RT ${m.rt}` : null,
                            m.rw?.number ? `RW ${m.rw.number}` : m.school?.rw?.name ?? null,
                            m.kelurahan?.name
                              ? `Kel. ${m.kelurahan.name}`
                              : m.school?.kelurahan?.name
                                ? `Kel. ${m.school.kelurahan.name}`
                                : null,
                          ]
                            .filter(Boolean)
                            .join(" • ") || "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <p className="mt-6 flex items-center gap-1.5 text-xs text-muted-foreground">
        <GraduationCap className="h-4 w-4" /> Informasi nilai & hasil kuis dipisahkan di menu
        Pemantauan Kuis.
      </p>
    </div>
  );
}
