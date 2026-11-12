"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, MapPin, Search, Users, GraduationCap, School, UserCog } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { KelurahanTracking, RegionTrackingData } from "@/lib/region-tracking";

function Stat({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: number | string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-white p-3 shadow-sm">
      <div className="flex items-center gap-2">
        <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${accent}`}>
          <Icon className="h-4 w-4" />
        </span>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
      </div>
      <p className="mt-2 text-xl font-bold">{value}</p>
    </div>
  );
}

export function RegionTracking({ data }: { data: RegionTrackingData }) {
  const [kelurahanFilter, setKelurahanFilter] = useState("");
  const [rwFilter, setRwFilter] = useState("");
  const [q, setQ] = useState("");

  const rwOptions = useMemo(() => {
    const source = kelurahanFilter
      ? data.kelurahan.filter((k) => k.id === kelurahanFilter)
      : data.kelurahan;
    return source.flatMap((k) =>
      k.rws.map((r) => ({ id: r.id, label: `RW ${r.number} · ${k.name}` }))
    );
  }, [data.kelurahan, kelurahanFilter]);

  const filtered: KelurahanTracking[] = useMemo(() => {
    const term = q.trim().toUpperCase();
    return data.kelurahan
      .filter((k) => (kelurahanFilter ? k.id === kelurahanFilter : true))
      .map((k) => {
        const rws = k.rws.filter((r) => (rwFilter ? r.id === rwFilter : true));
        const sum = rws.reduce(
          (acc, r) => ({
            accounts: acc.accounts + r.accounts,
            murid: acc.murid + r.murid,
            guru: acc.guru + r.guru,
            schools: acc.schools + r.schools,
          }),
          { accounts: 0, murid: 0, guru: 0, schools: 0 }
        );
        return {
          ...k,
          rws,
          rwCount: rws.length,
          ...(rwFilter ? sum : {}),
        };
      })
      .filter((k) => {
        if (!term) return true;
        if (k.name.toUpperCase().includes(term) || k.city.toUpperCase().includes(term)) return true;
        return k.rws.some((r) => r.name.toUpperCase().includes(term));
      });
  }, [data.kelurahan, kelurahanFilter, rwFilter, q]);

  const totals = filtered.reduce(
    (acc, k) => ({
      kelurahan: acc.kelurahan + 1,
      rw: acc.rw + k.rwCount,
      accounts: acc.accounts + k.accounts,
      murid: acc.murid + k.murid,
      guru: acc.guru + k.guru,
      schools: acc.schools + k.schools,
    }),
    { kelurahan: 0, rw: 0, accounts: 0, murid: 0, guru: 0, schools: 0 }
  );

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label="Kelurahan" value={totals.kelurahan} icon={Building2} accent="bg-blue-50 text-blue-700" />
        <Stat label="RW" value={totals.rw} icon={MapPin} accent="bg-sky-50 text-sky-700" />
        <Stat label="Akun Pemantau" value={totals.accounts} icon={UserCog} accent="bg-violet-50 text-violet-700" />
        <Stat label="Murid" value={totals.murid} icon={Users} accent="bg-emerald-50 text-emerald-700" />
        <Stat label="Guru" value={totals.guru} icon={GraduationCap} accent="bg-amber-50 text-amber-700" />
        <Stat label="Sekolah" value={totals.schools} icon={School} accent="bg-rose-50 text-rose-700" />
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 pt-5">
          <div className="grid gap-1.5">
            <label htmlFor="filter-kelurahan" className="text-xs font-medium text-muted-foreground">
              Filter Kelurahan
            </label>
            <select
              id="filter-kelurahan"
              value={kelurahanFilter}
              onChange={(e) => {
                setKelurahanFilter(e.target.value);
                setRwFilter("");
              }}
              className="h-10 min-w-48 rounded-lg border border-border bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="">Semua Kelurahan</option>
              {data.kelurahan.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name} — {k.city}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="filter-rw" className="text-xs font-medium text-muted-foreground">
              Filter RW
            </label>
            <select
              id="filter-rw"
              value={rwFilter}
              onChange={(e) => setRwFilter(e.target.value)}
              className="h-10 min-w-48 rounded-lg border border-border bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="">Semua RW</option>
              {rwOptions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid flex-1 gap-1.5">
            <label htmlFor="filter-q" className="text-xs font-medium text-muted-foreground">
              Cari wilayah
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="filter-q"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Nama kelurahan, kota, atau RW..."
                className="h-10 w-full rounded-lg border border-border bg-white pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            </div>
          </div>
          {(kelurahanFilter || rwFilter || q) && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setKelurahanFilter("");
                setRwFilter("");
                setQ("");
              }}
            >
              Reset
            </Button>
          )}
        </CardContent>
      </Card>

      {filtered.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Tidak ada wilayah yang cocok dengan filter.
          </CardContent>
        </Card>
      )}

      {filtered.map((k) => (
        <Card key={k.id}>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" />
                  Kelurahan {k.name}
                  <Badge variant={k.status === "ACTIVE" ? "success" : "danger"}>
                    {k.status === "ACTIVE" ? "Aktif" : "Nonaktif"}
                  </Badge>
                </CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  {k.city} · {k.rwCount} RW · {k.accounts} akun pemantau · {k.murid} murid ·{" "}
                  {k.guru} guru · {k.schools} sekolah
                </p>
              </div>
              <Link href={`/dashboard/admin/users?tab=kelurahan`}>
                <Button size="sm" variant="outline">
                  Lihat Akun Kelurahan
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">RW</th>
                    <th className="px-3 py-2">Akun</th>
                    <th className="px-3 py-2">Murid</th>
                    <th className="px-3 py-2">Guru</th>
                    <th className="px-3 py-2">Sekolah</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {k.rws.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-medium">RW {r.number}</td>
                      <td className="px-3 py-2">{r.accounts}</td>
                      <td className="px-3 py-2">{r.murid}</td>
                      <td className="px-3 py-2">{r.guru}</td>
                      <td className="px-3 py-2">{r.schools}</td>
                      <td className="px-3 py-2">
                        <Badge variant={r.status === "ACTIVE" ? "success" : "danger"}>
                          {r.status === "ACTIVE" ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                  {k.rws.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                        Belum ada RW terdaftar di kelurahan ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
