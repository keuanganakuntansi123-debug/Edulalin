"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Search, MapPin, ChevronDown } from "lucide-react";

type RegionOption = { code: string; name: string; type?: string | null };
type SearchHit = {
  kelurahanId: string;
  kelurahanCode: string;
  kelurahanName: string;
  districtName: string | null;
  cityName: string;
  provinceName: string;
  label: string;
};

const field = "h-10 w-full rounded-lg border border-border bg-white px-3 text-sm shadow-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

export function RegionBrowser() {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  const [provinces, setProvinces] = useState<RegionOption[]>([]);
  const [cities, setCities] = useState<RegionOption[]>([]);
  const [districts, setDistricts] = useState<RegionOption[]>([]);
  const [kelurahan, setKelurahan] = useState<RegionOption[]>([]);
  const [loading, setLoading] = useState(false);

  const [selProvince, setSelProvince] = useState("");
  const [selCity, setSelCity] = useState("");
  const [selDistrict, setSelDistrict] = useState("");
  const [selKelurahan, setSelKelurahan] = useState("");

  const loadProvinces = async () => {
    if (provinces.length) return;
    setLoading(true);
    const res = await fetch("/api/regions?level=province").then((r) => r.json());
    setProvinces(res.options ?? []);
    setLoading(false);
  };

  const onProvince = async (code: string) => {
    setSelProvince(code);
    setSelCity("");
    setSelDistrict("");
    setSelKelurahan("");
    setCities([]);
    setDistricts([]);
    setKelurahan([]);
    if (!code) return;
    setLoading(true);
    const res = await fetch(`/api/regions?level=city&parent=${code}`).then((r) => r.json());
    setCities(res.options ?? []);
    setLoading(false);
  };

  const onCity = async (code: string) => {
    setSelCity(code);
    setSelDistrict("");
    setSelKelurahan("");
    setDistricts([]);
    setKelurahan([]);
    if (!code) return;
    setLoading(true);
    const res = await fetch(`/api/regions?level=district&parent=${code}`).then((r) => r.json());
    setDistricts(res.options ?? []);
    setLoading(false);
  };

  const onDistrict = async (code: string) => {
    setSelDistrict(code);
    setSelKelurahan("");
    setKelurahan([]);
    if (!code) return;
    setLoading(true);
    const res = await fetch(`/api/regions?level=kelurahan&parent=${code}`).then((r) => r.json());
    setKelurahan(res.options ?? []);
    setLoading(false);
  };

  const doSearch = async () => {
    if (!query.trim()) return;
    setSearching(true);
    const res = await fetch(`/api/regions?q=${encodeURIComponent(query.trim())}`).then((r) => r.json());
    setHits(res.results ?? []);
    setSearching(false);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-sm text-sky-900">
        Data wilayah referensi nasional (Provinsi → Kota/Kabupaten → Kecamatan → Kelurahan).
        Data ini menjadi sumber pilihan domisili pada formulir pendaftaran dan profil, sehingga
        setiap pilihan selalu valid dan menyesuaikan wilayah sebelumnya.
      </div>

      <Card>
        <CardContent className="pt-5">
          <p className="flex items-center gap-2 font-semibold">
            <Search className="h-4 w-4 text-primary" /> Cari Wilayah
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Input
              className={`${field} sm:w-80`}
              placeholder="Cari kelurahan, kecamatan, kota, provinsi..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") doSearch();
              }}
            />
            <Button onClick={doSearch} disabled={searching}>
              <Search className="h-4 w-4" /> {searching ? "Mencari..." : "Cari"}
            </Button>
          </div>

          {hits.length > 0 && (
            <div className="mt-4 overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-140 text-sm">
                <thead className="bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Kelurahan</th>
                    <th className="px-3 py-2">Kecamatan</th>
                    <th className="px-3 py-2">Kota/Kabupaten</th>
                    <th className="px-3 py-2">Provinsi</th>
                    <th className="px-3 py-2">Kode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {hits.map((h) => (
                    <tr key={h.kelurahanId}>
                      <td className="px-3 py-2 font-medium">{h.kelurahanName}</td>
                      <td className="px-3 py-2 text-muted-foreground">{h.districtName ?? "-"}</td>
                      <td className="px-3 py-2 text-muted-foreground">{h.cityName}</td>
                      <td className="px-3 py-2 text-muted-foreground">{h.provinceName}</td>
                      <td className="px-3 py-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                          {h.kelurahanCode}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {hits.length === 0 && query && !searching && (
            <p className="mt-3 text-sm text-muted-foreground">Tidak ada wilayah yang cocok.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5">
          <p className="flex items-center gap-2 font-semibold">
            <MapPin className="h-4 w-4 text-primary" /> Telusuri Bertingkat
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="grid gap-1.5">
              <Label>Provinsi</Label>
              <Select
                value={selProvince}
                onFocus={loadProvinces}
                onClick={loadProvinces}
                onChange={(e) => onProvince(e.target.value)}
              >
                <option value="">{loading && !provinces.length ? "Memuat..." : "Pilih Provinsi"}</option>
                {provinces.map((p) => (
                  <option key={p.code} value={p.code}>{p.name}</option>
                ))}
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>Kota/Kabupaten</Label>
              <Select value={selCity} disabled={!selProvince} onChange={(e) => onCity(e.target.value)}>
                <option value="">Pilih Kota/Kabupaten</option>
                {cities.map((c) => (
                  <option key={c.code} value={c.code}>{c.type ? `${c.type} ${c.name}` : c.name}</option>
                ))}
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>Kecamatan</Label>
              <Select value={selDistrict} disabled={!selCity} onChange={(e) => onDistrict(e.target.value)}>
                <option value="">Pilih Kecamatan</option>
                {districts.map((d) => (
                  <option key={d.code} value={d.code}>{d.name}</option>
                ))}
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>Kelurahan/Desa</Label>
              <Select
                value={selKelurahan}
                disabled={!selDistrict}
                onChange={(e) => setSelKelurahan(e.target.value)}
              >
                <option value="">Pilih Kelurahan</option>
                {kelurahan.map((k) => (
                  <option key={k.code} value={k.code}>{k.name}</option>
                ))}
              </Select>
            </div>
          </div>

          {(selProvince || selCity || selDistrict || selKelurahan) && (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm">
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
              <span className="text-muted-foreground">Jalur terpilih:</span>
              <Badge variant="outline">{provinces.find((p) => p.code === selProvince)?.name ?? "-"}</Badge>
              <span className="text-muted-foreground">›</span>
              <Badge variant="outline">{cities.find((c) => c.code === selCity)?.name ?? "-"}</Badge>
              <span className="text-muted-foreground">›</span>
              <Badge variant="outline">{districts.find((d) => d.code === selDistrict)?.name ?? "-"}</Badge>
              <span className="text-muted-foreground">›</span>
              <Badge variant="outline">
                {kelurahan.find((k) => k.code === selKelurahan)?.name ?? "-"}
              </Badge>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
