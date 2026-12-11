"use client";

import { useRouter, usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/form";

export type FilterOption = { value: string; label: string };

/**
 * Toolbar filter pemantauan (jenjang/sekolah/pencarian) yang menjaga
 * parameter URL lain tetap utuh saat berpindah filter.
 */
export function MonitorFilters({
  level,
  levels,
  schoolId,
  schools,
  q,
  status,
  showStatus,
  classLevel,
  classLevels,
  placeholder = "Cari...",
}: {
  level: string;
  levels: FilterOption[];
  schoolId?: string;
  schools?: { id: string; name: string }[];
  q?: string;
  status?: string;
  showStatus?: boolean;
  classLevel?: string;
  classLevels?: FilterOption[];
  placeholder?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const push = (patch: Record<string, string>) => {
    const params = new URLSearchParams();
    const next = { level, schoolId, q, status, classLevel, ...patch };
    for (const [key, value] of Object.entries(next)) {
      if (value && value !== "all") params.set(key, value);
    }
    router.push(params.toString() ? `${pathname}?${params.toString()}` : pathname);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {levels.length > 0 && (
        <select
          aria-label="Filter jenjang"
          value={level || "all"}
          onChange={(e) => push({ level: e.target.value, schoolId: "all" })}
          className="rounded-lg border border-border bg-white px-3 py-2 text-sm"
        >
          <option value="all">Semua Jenjang</option>
          {levels.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </select>
      )}

      {classLevels && classLevels.length > 0 && (
        <select
          aria-label="Filter kelas"
          value={classLevel || "all"}
          onChange={(e) => push({ classLevel: e.target.value })}
          className="rounded-lg border border-border bg-white px-3 py-2 text-sm"
        >
          <option value="all">Semua Kelas</option>
          {classLevels.map((kelas) => (
            <option key={kelas.value} value={kelas.value}>{kelas.label}</option>
          ))}
        </select>
      )}

      {schools && schools.length > 0 && (
        <select
          aria-label="Filter sekolah"
          value={schoolId || "all"}
          onChange={(e) => push({ schoolId: e.target.value })}
          className="max-w-64 rounded-lg border border-border bg-white px-3 py-2 text-sm"
        >
          <option value="all">Semua Sekolah</option>
          {schools.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      )}

      {showStatus && (
        <select
          aria-label="Filter status kelulusan"
          value={status || ""}
          onChange={(e) => push({ status: e.target.value })}
          className="rounded-lg border border-border bg-white px-3 py-2 text-sm"
        >
          <option value="">Semua Status</option>
          <option value="lulus">Lulus</option>
          <option value="belum">Belum Lulus</option>
        </select>
      )}

      <form
        method="get"
        onSubmit={(e) => {
          e.preventDefault();
          push({ q: String(new FormData(e.currentTarget).get("q") ?? "") });
        }}
        className="flex items-center gap-2"
      >
        {level && level !== "all" && <input type="hidden" name="level" value={level} />}
        {schoolId && schoolId !== "all" && <input type="hidden" name="schoolId" value={schoolId} />}
        {status && <input type="hidden" name="status" value={status} />}
        {classLevel && classLevel !== "all" && <input type="hidden" name="classLevel" value={classLevel} />}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={q ?? ""} placeholder={placeholder} className="w-56 pl-9" />
        </div>
        <button
          type="submit"
          className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
        >
          Cari
        </button>
      </form>
    </div>
  );
}
