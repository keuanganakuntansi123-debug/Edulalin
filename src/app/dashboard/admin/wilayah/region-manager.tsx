"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form";
import { toast } from "@/components/ui/toaster";
import { Archive, Pencil, Plus, X } from "lucide-react";
import {
  createKelurahan,
  createRw,
  deleteKelurahan,
  deleteRw,
  updateKelurahan,
  updateRw,
} from "@/app/actions/region-actions";

type KelurahanItem = {
  id: string;
  code: string;
  name: string;
  district: string | null;
  city: string;
  province: string;
  status: "ACTIVE" | "INACTIVE";
  rws: {
    id: string;
    code: string;
    number: string;
    name: string;
    status: "ACTIVE" | "INACTIVE";
    _count: { schools: number; users: number };
  }[];
  _count: { schools: number; users: number };
};

const field =
  "h-10 w-full rounded-lg border border-border bg-white px-3 text-sm shadow-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 uppercase";

export function RegionManager({ kelurahan }: { kelurahan: KelurahanItem[] }) {
  const [pending, startTransition] = useTransition();
  const [editingKelurahan, setEditingKelurahan] = useState<string | null>(null);
  const [editingRw, setEditingRw] = useState<string | null>(null);
  const [newRwFor, setNewRwFor] = useState<string | null>(null);

  const run = (fn: () => Promise<{ ok?: boolean; error?: string } | void>, success: string) => {
    startTransition(async () => {
      const res = await fn();
      if (res && "error" in res && res.error) {
        toast({ title: "Gagal", description: String(res.error), variant: "error" });
        return;
      }
      toast({ title: success, variant: "success" });
      setEditingKelurahan(null);
      setEditingRw(null);
      setNewRwFor(null);
    });
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-sm text-sky-900">
        Satu database wilayah dipakai bersama: RW selalu berada di dalam tepat satu
        Kelurahan, dan hanya Admin yang boleh membuat akun RW/Kelurahan serta menautkan
        sekolah ke wilayah.
      </div>

      <form
        action={(formData) => run(() => createKelurahan(formData), "Kelurahan ditambahkan")}
        className="grid gap-3 rounded-xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-6"
      >
        <div className="grid gap-1.5 lg:col-span-2">
          <Label htmlFor="new-kel-name">Nama Kelurahan</Label>
          <Input id="new-kel-name" name="name" required placeholder="GUNUNG" className="uppercase" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="new-kel-code">Kode</Label>
          <Input id="new-kel-code" name="code" required placeholder="KEL-GUNUNG" className="uppercase" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="new-kel-district">Kecamatan</Label>
          <Input id="new-kel-district" name="district" placeholder="KEBAYORAN" className="uppercase" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="new-kel-city">Kota/Kabupaten</Label>
          <Input id="new-kel-city" name="city" required placeholder="JAKARTA SELATAN" className="uppercase" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="new-kel-province">Provinsi</Label>
          <Input id="new-kel-province" name="province" required placeholder="DKI JAKARTA" className="uppercase" />
        </div>
        <div className="flex items-end lg:col-span-6">
          <Button type="submit" disabled={pending}>
            <Plus className="h-4 w-4" /> Tambah Kelurahan
          </Button>
        </div>
      </form>

      {kelurahan.length === 0 && (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Belum ada data kelurahan.
        </div>
      )}

      {kelurahan.map((k) => (
        <div key={k.id} className="rounded-xl border border-border bg-white">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border p-4">
            {editingKelurahan === k.id ? (
              <form
                action={(formData) => run(() => updateKelurahan(k.id, formData), "Kelurahan diperbarui")}
                className="grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-6"
              >
                <Input name="name" defaultValue={k.name} required className={field} aria-label="Nama kelurahan" />
                <Input name="code" defaultValue={k.code} required className={field} aria-label="Kode kelurahan" />
                <Input name="district" defaultValue={k.district ?? ""} className={field} aria-label="Kecamatan" />
                <Input name="city" defaultValue={k.city} required className={field} aria-label="Kota" />
                <Input name="province" defaultValue={k.province} required className={field} aria-label="Provinsi" />
                <Select name="status" defaultValue={k.status} aria-label="Status kelurahan">
                  <option value="ACTIVE">Aktif</option>
                  <option value="INACTIVE">Nonaktif</option>
                </Select>
                <div className="flex gap-2 lg:col-span-6">
                  <Button type="submit" size="sm" disabled={pending}>Simpan</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setEditingKelurahan(null)}>
                    <X className="h-4 w-4" /> Batal
                  </Button>
                </div>
              </form>
            ) : (
              <>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold">Kelurahan {k.name}</h2>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {k.code}
                    </span>
                    {k.status === "ACTIVE" ? (
                      <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">Aktif</span>
                    ) : (
                      <span className="rounded-md bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Nonaktif</span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {[k.district, k.city, k.province].filter(Boolean).join(" • ")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {k.rws.length} RW • {k._count.schools} sekolah • {k._count.users} pengguna
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setEditingKelurahan(k.id)}>
                    <Pencil className="h-4 w-4" /> Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600"
                    disabled={pending}
                    onClick={() =>
                      run(() => deleteKelurahan(k.id), "Kelurahan dihapus")
                    }
                  >
                    <Archive className="h-4 w-4" /> Hapus
                  </Button>
                </div>
              </>
            )}
          </div>

          <div className="space-y-3 p-4">
            {k.rws.map((r) => (
              <div key={r.id} className="rounded-lg border border-border p-3">
                {editingRw === r.id ? (
                  <form
                    action={(formData) => run(() => updateRw(r.id, formData), "RW diperbarui")}
                    className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
                  >
                    <Input name="number" defaultValue={r.number} required className={field} aria-label="Nomor RW" />
                    <Input name="name" defaultValue={r.name} required className={field} aria-label="Nama RW" />
                    <Input name="code" defaultValue={r.code} required className={field} aria-label="Kode RW" />
                    <Select name="kelurahanId" defaultValue={k.id} aria-label="Kelurahan RW">
                      {kelurahan.map((opt) => (
                        <option key={opt.id} value={opt.id}>{opt.name} — {opt.city}</option>
                      ))}
                    </Select>
                    <Select name="status" defaultValue={r.status} aria-label="Status RW">
                      <option value="ACTIVE">Aktif</option>
                      <option value="INACTIVE">Nonaktif</option>
                    </Select>
                    <div className="flex gap-2 lg:col-span-5">
                      <Button type="submit" size="sm" disabled={pending}>Simpan</Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setEditingRw(null)}>
                        <X className="h-4 w-4" /> Batal
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {r.name} <span className="text-xs text-muted-foreground">({r.code})</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {r._count.schools} sekolah • {r._count.users} pengguna
                        {r.status === "INACTIVE" ? " • Nonaktif" : ""}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setEditingRw(r.id)}>
                        <Pencil className="h-4 w-4" /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-600"
                        disabled={pending}
                        onClick={() => run(() => deleteRw(r.id), "RW dihapus")}
                      >
                        <Archive className="h-4 w-4" /> Hapus
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {newRwFor === k.id ? (
              <form
                action={(formData) => run(() => createRw(formData), "RW ditambahkan")}
                className="grid gap-3 rounded-lg border border-dashed border-border p-3 sm:grid-cols-2 lg:grid-cols-5"
              >
                <input type="hidden" name="kelurahanId" value={k.id} />
                <Input name="number" required placeholder="01" className={field} aria-label="Nomor RW baru" />
                <Input name="name" required placeholder="RW 01" className={field} aria-label="Nama RW baru" />
                <Input name="code" required placeholder="RW-GUNUNG-01" className={field} aria-label="Kode RW baru" />
                <div className="flex gap-2 lg:col-span-2">
                  <Button type="submit" size="sm" disabled={pending}>Tambah</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setNewRwFor(null)}>
                    <X className="h-4 w-4" /> Batal
                  </Button>
                </div>
              </form>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setNewRwFor(k.id)}>
                <Plus className="h-4 w-4" /> Tambah RW di Kelurahan {k.name}
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
