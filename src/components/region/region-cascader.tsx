"use client";

import { useCallback, useEffect, useState } from "react";
import { Input, Label } from "@/components/ui/form";
import { MapPin, Loader2, Search, X } from "lucide-react";

type Option = { code: string; name: string; type?: string | null };
type SearchHit = {
  kelurahanId: string;
  kelurahanCode: string;
  kelurahanName: string;
  districtName: string | null;
  cityName: string;
  provinceName: string;
  label: string;
};

export type RegionPathDefault = {
  provinceCode?: string | null;
  cityCode?: string | null;
  districtCode?: string | null;
  kelurahanCode?: string | null;
  kelurahanName?: string | null;
  rwNumber?: string | null;
  rt?: string | null;
};

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Pemilih domisili bertingkat + pencarian wilayah.
 * Provinsi → Kota/Kabupaten → Kecamatan → Kelurahan, lalu RW & RT.
 * Pilihan selalu menyesuaikan wilayah sebelumnya dan bersumber dari data
 * wilayah nasional yang valid. Mengirim nilai lewat hidden input agar
 * kompatibel dengan server action berbasis FormData.
 */
export function RegionCascader({
  defaultPath,
  disabled = false,
  provinceLabel = "Provinsi",
  idPrefix = "region",
}: {
  defaultPath?: RegionPathDefault;
  disabled?: boolean;
  provinceLabel?: string;
  idPrefix?: string;
}) {
  const [provinceCode, setProvinceCode] = useState(defaultPath?.provinceCode ?? "");
  const [cityCode, setCityCode] = useState(defaultPath?.cityCode ?? "");
  const [districtCode, setDistrictCode] = useState(defaultPath?.districtCode ?? "");
  const [kelurahanCode, setKelurahanCode] = useState(defaultPath?.kelurahanCode ?? "");
  const [kelurahanName, setKelurahanName] = useState(defaultPath?.kelurahanName ?? "");
  const [rwNumber, setRwNumber] = useState(defaultPath?.rwNumber ?? "");
  const [rt, setRt] = useState(defaultPath?.rt ?? "");

  const [provinces, setProvinces] = useState<Option[]>([]);
  const [cities, setCities] = useState<Option[]>([]);
  const [districts, setDistricts] = useState<Option[]>([]);
  const [kelurahanList, setKelurahanList] = useState<Option[]>([]);

  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  // Muat provinsi + rantai default (edit profil) saat komponen dipasang.
  useEffect(() => {
    let alive = true;
    (async () => {
      const prov = await fetchJson<{ options: Option[] }>("/api/regions?level=province");
      if (alive && prov) setProvinces(prov.options);
      if (defaultPath?.provinceCode) {
        const c = await fetchJson<{ options: Option[] }>(
          `/api/regions?level=city&parent=${encodeURIComponent(defaultPath.provinceCode)}`
        );
        if (alive && c) setCities(c.options);
      }
      if (defaultPath?.cityCode) {
        const d = await fetchJson<{ options: Option[] }>(
          `/api/regions?level=district&parent=${encodeURIComponent(defaultPath.cityCode)}`
        );
        if (alive && d) setDistricts(d.options);
      }
      if (defaultPath?.districtCode) {
        const k = await fetchJson<{ options: Option[] }>(
          `/api/regions?level=kelurahan&parent=${encodeURIComponent(defaultPath.districtCode)}`
        );
        if (alive && k) setKelurahanList(k.options);
      }
    })();
    return () => {
      alive = false;
    };
  }, [defaultPath?.provinceCode, defaultPath?.cityCode, defaultPath?.districtCode]);

  const loadCities = useCallback(async (code: string) => {
    const data = await fetchJson<{ options: Option[] }>(
      `/api/regions?level=city&parent=${encodeURIComponent(code)}`
    );
    setCities(data?.options ?? []);
  }, []);
  const loadDistricts = useCallback(async (code: string) => {
    const data = await fetchJson<{ options: Option[] }>(
      `/api/regions?level=district&parent=${encodeURIComponent(code)}`
    );
    setDistricts(data?.options ?? []);
  }, []);
  const loadKelurahan = useCallback(async (code: string) => {
    const data = await fetchJson<{ options: Option[] }>(
      `/api/regions?level=kelurahan&parent=${encodeURIComponent(code)}`
    );
    setKelurahanList(data?.options ?? []);
  }, []);

  const onProvince = (code: string) => {
    setProvinceCode(code);
    setCityCode("");
    setDistrictCode("");
    setKelurahanCode("");
    setKelurahanName("");
    setCities([]);
    setDistricts([]);
    setKelurahanList([]);
    if (code) void loadCities(code);
  };
  const onCity = (code: string) => {
    setCityCode(code);
    setDistrictCode("");
    setKelurahanCode("");
    setKelurahanName("");
    setDistricts([]);
    setKelurahanList([]);
    if (code) void loadDistricts(code);
  };
  const onDistrict = (code: string) => {
    setDistrictCode(code);
    setKelurahanCode("");
    setKelurahanName("");
    setKelurahanList([]);
    if (code) void loadKelurahan(code);
  };
  const onKelurahan = (code: string) => {
    setKelurahanCode(code);
    const found = kelurahanList.find((k) => k.code === code);
    setKelurahanName(found?.name ?? "");
  };

  const runSearch = async () => {
    if (!query.trim()) return;
    setSearching(true);
    const data = await fetchJson<{ results: SearchHit[] }>(
      `/api/regions?q=${encodeURIComponent(query.trim())}`
    );
    setHits(data?.results ?? []);
    setSearching(false);
  };

  const applyHit = async (hit: SearchHit) => {
    // Isi rantai wilayah dari hasil pencarian; muat opsi induk agar select konsisten.
    setQuery("");
    setHits([]);
    setKelurahanCode(hit.kelurahanCode);
    setKelurahanName(hit.kelurahanName);
    // Ambil jalur lengkap (kode provinsi/kota/kecamatan) untuk kelurahan ini.
    const detail = await fetchJson<{
      path?: { provinceCode: string; cityCode: string; districtCode: string };
    }>(`/api/regions?level=path&parent=${encodeURIComponent(hit.kelurahanId)}`);
    if (detail?.path) {
      setProvinceCode(detail.path.provinceCode);
      await loadCities(detail.path.provinceCode);
      setCityCode(detail.path.cityCode);
      await loadDistricts(detail.path.cityCode);
      setDistrictCode(detail.path.districtCode);
      await loadKelurahan(detail.path.districtCode);
    }
  };

  const selectClass =
    "w-full rounded-xl border border-border bg-white py-2 pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:bg-slate-100 disabled:text-muted-foreground";

  return (
    <div className="space-y-3">
      {/* Pencarian cepat wilayah */}
      {!disabled && (
        <div className="relative">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void runSearch();
                  }
                }}
                placeholder="Cari kelurahan/kecamatan/kota…"
                className="pl-9"
              />
            </div>
            <button
              type="button"
              onClick={() => void runSearch()}
              className="rounded-xl border border-border bg-white px-3 text-sm font-medium text-primary hover:bg-primary/5"
            >
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Cari"}
            </button>
          </div>
          {hits.length > 0 && (
            <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-border bg-white shadow-lg">
              {hits.map((h) => (
                <li key={h.kelurahanId}>
                  <button
                    type="button"
                    onClick={() => void applyHit(h)}
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-primary/5"
                  >
                    <span className="font-medium">{h.kelurahanName}</span>
                    <span className="block text-xs text-muted-foreground">
                      {[h.districtName, h.cityName, h.provinceName].filter(Boolean).join(", ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}-province`}>{provinceLabel}</Label>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <select
              id={`${idPrefix}-province`}
              value={provinceCode}
              onChange={(e) => onProvince(e.target.value)}
              disabled={disabled}
              className={selectClass}
            >
              <option value="">— Pilih Provinsi —</option>
              {provinces.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}-city`}>Kota/Kabupaten</Label>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <select
              id={`${idPrefix}-city`}
              value={cityCode}
              onChange={(e) => onCity(e.target.value)}
              disabled={disabled || !provinceCode}
              className={selectClass}
            >
              <option value="">— Pilih Kota/Kabupaten —</option>
              {cities.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}-district`}>Kecamatan</Label>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <select
              id={`${idPrefix}-district`}
              value={districtCode}
              onChange={(e) => onDistrict(e.target.value)}
              disabled={disabled || !cityCode}
              className={selectClass}
            >
              <option value="">— Pilih Kecamatan —</option>
              {districts.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}-kelurahan`}>Kelurahan/Desa</Label>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <select
              id={`${idPrefix}-kelurahan`}
              value={kelurahanCode}
              onChange={(e) => onKelurahan(e.target.value)}
              disabled={disabled || !districtCode}
              className={selectClass}
            >
              <option value="">— Pilih Kelurahan/Desa —</option>
              {kelurahanList.map((k) => (
                <option key={k.code} value={k.code}>
                  {k.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}-rw`}>RW</Label>
          <Input
            id={`${idPrefix}-rw`}
            value={rwNumber}
            onChange={(e) => setRwNumber(e.target.value.replace(/[^0-9A-Za-z]/g, "").slice(0, 4))}
            placeholder="Contoh: 02"
            disabled={disabled}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}-rt`}>RT (opsional)</Label>
          <Input
            id={`${idPrefix}-rt`}
            value={rt}
            onChange={(e) => setRt(e.target.value.replace(/[^0-9A-Za-z]/g, "").slice(0, 4))}
            placeholder="Contoh: 05"
            disabled={disabled}
          />
        </div>
      </div>

      {kelurahanName && (
        <p className="flex items-center gap-2 rounded-lg bg-primary/5 px-3 py-2 text-xs text-primary">
          <MapPin className="h-3.5 w-3.5" />
          Domisili: {kelurahanName}
          {rwNumber ? ` · RW ${rwNumber}` : ""}
          {rt ? ` · RT ${rt}` : ""}
          {kelurahanCode && (
            <button
              type="button"
              onClick={() => {
                setKelurahanCode("");
                setKelurahanName("");
              }}
              className="ml-auto text-muted-foreground hover:text-red-600"
              aria-label="Hapus pilihan kelurahan"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </p>
      )}

      {/* Nilai yang dikirim ke server action */}
      <input type="hidden" name="kelurahanCode" value={kelurahanCode} />
      <input type="hidden" name="kelurahanName" value={kelurahanName} />
      <input type="hidden" name="rwNumber" value={rwNumber} />
      <input type="hidden" name="rt" value={rt} />
    </div>
  );
}
