"use client";

import { useState, useTransition } from "react";
import { Input, Label, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { toast } from "@/components/ui/toaster";
import { BookOpen, ShieldCheck, User, Mail, School, BookMarked, Building2, Layers } from "lucide-react";
import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

export function CreateUserForm({
  schools,
  kelurahan,
  rwList,
  action,
}: {
  schools: { id: string; name: string }[];
  kelurahan: { id: string; name: string; city: string }[];
  rwList: { id: string; name: string; kelurahanId: string; kelurahanName: string }[];
  action: (formData: FormData) => Promise<{ ok?: boolean; error?: string } | void>;
}) {
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<"GURU" | "POLISI" | "RW" | "KELURAHAN">("GURU");

  const submit = (formData: FormData) => {
    startTransition(async () => {
      const res = await action(formData);
      if (res && "error" in res) {
        toast({ title: "Gagal", description: String(res.error), variant: "error" });
      } else {
        toast({ title: "Akun dibuat", variant: "success" });
      }
    });
  };

  return (
    <div className="space-y-5">
      {/* Tab pemisah */}
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setTab("GURU")}
          className={cn(
            "flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-all",
            tab === "GURU"
              ? "bg-white text-primary shadow-sm"
              : "text-muted-foreground hover:text-slate-700"
          )}
        >
          <BookOpen className="h-4 w-4" />
          Buat Akun Guru
        </button>
        <button
          type="button"
          onClick={() => setTab("POLISI")}
          className={cn(
            "flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-all",
            tab === "POLISI"
              ? "bg-white text-primary shadow-sm"
              : "text-muted-foreground hover:text-slate-700"
          )}
        >
          <ShieldCheck className="h-4 w-4" />
          Buat Akun Polisi
        </button>
        <button
          type="button"
          onClick={() => setTab("RW")}
          className={cn(
            "flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-all",
            tab === "RW"
              ? "bg-white text-primary shadow-sm"
              : "text-muted-foreground hover:text-slate-700"
          )}
        >
          <MapPin className="h-4 w-4" />
          Buat Akun RW
        </button>
        <button
          type="button"
          onClick={() => setTab("KELURAHAN")}
          className={cn(
            "flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-all",
            tab === "KELURAHAN"
              ? "bg-white text-primary shadow-sm"
              : "text-muted-foreground hover:text-slate-700"
          )}
        >
          <Building2 className="h-4 w-4" />
          Buat Akun Kelurahan
        </button>
      </div>

      {tab === "GURU" ? (
        <form action={submit} className="space-y-4">
          <input type="hidden" name="role" value="GURU" />
          <div className="grid gap-2">
            <Label htmlFor="guru-name">Nama Lengkap</Label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="guru-name"
                name="name"
                placeholder="Nama lengkap guru"
                required
                className="pl-9 uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="guru-email">Email</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="guru-email" name="email" type="email" placeholder="nama@sekolah.id" required className="pl-9" />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="guru-subject">Mata Pelajaran yang Diajarkan</Label>
            <div className="relative">
              <BookMarked className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="guru-subject"
                name="subject"
                placeholder="Contoh: Pendidikan Pancasila / IPA / Matematika"
                className="pl-9 uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
            <p className="text-xs text-muted-foreground">Opsional — dapat diisi belakangan.</p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="guru-school">Nama Sekolah</Label>
            <div className="relative">
              <School className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Select id="guru-school" name="schoolId" defaultValue="" required className="pl-9">
                <option value="" disabled>Pilih / cari sekolah terdaftar</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            </div>
            <p className="text-xs text-muted-foreground">
              Guru otomatis terhubung dengan sekolah & data murid terdaftar pada sekolah tersebut.
            </p>
          </div>
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-3">
            <div className="grid gap-2 sm:col-span-3">
              <Label htmlFor="guru-kelurahan">Kelurahan Domisili</Label>
              <Input
                id="guru-kelurahan"
                name="kelurahanName"
                placeholder="Contoh: GUNUNG"
                className="uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="guru-rw">RW Domisili</Label>
              <Input
                id="guru-rw"
                name="rwNumber"
                placeholder="Contoh: 01"
                className="uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="guru-rt">RT Domisili</Label>
              <Input
                id="guru-rt"
                name="rt"
                placeholder="Contoh: 04"
                className="uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
            <p className="text-xs text-muted-foreground sm:col-span-3">
              Opsional. Kelurahan & RW harus sudah terdaftar agar tersinkron dengan akun wilayah.
              RT hanya informasi pendukung.
            </p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="guru-password">Password Sementara</Label>
            <div className="relative">
              <PasswordInput id="guru-password" name="password" placeholder="Min. 8 karakter" required />
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Menyimpan..." : "Buat Akun Guru"}
          </Button>
        </form>
      ) : (
        tab === "POLISI" ? (
        <form action={submit} className="space-y-4">
          <input type="hidden" name="role" value="POLISI" />
          <div className="grid gap-2">
            <Label htmlFor="polisi-name">Nama Lengkap</Label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="polisi-name"
                name="name"
                placeholder="Nama lengkap anggota"
                required
                className="pl-9 uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="polisi-email">Email</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="polisi-email" name="email" type="email" placeholder="nama@polri.go.id" required className="pl-9" />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="polisi-level">Tingkat Kesatuan</Label>
            <div className="relative">
              <Layers className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Select id="polisi-level" name="policeLevel" defaultValue="" required className="pl-9">
                <option value="" disabled>Pilih tingkat kesatuan</option>
                <option value="POLSEK">Polsek</option>
                <option value="POLRES">Polres</option>
                <option value="POLDA">Polda</option>
              </Select>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="polisi-unit">Nama Kesatuan / Wilayah Bertugas</Label>
            <div className="relative">
              <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="polisi-unit"
                name="policeUnit"
                placeholder="Contoh: POLRES METRO JAKARTA TIMUR"
                required
                className="pl-9 uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Isi nama Polsek, Polres, atau Polda secara manual sesuai identitas anggota.
            </p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="polisi-division">Divisi / Bagian / Satuan (opsional)</Label>
            <Input
              id="polisi-division"
              name="policeDivision"
              placeholder="Mis. SATLANTAS, BAGIAN OPERASIONAL"
              className="uppercase"
              onChange={(e) => {
                e.target.value = e.target.value.toUpperCase();
              }}
            />
          </div>
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-3">
            <div className="grid gap-2 sm:col-span-3">
              <Label htmlFor="polisi-kelurahan">Kelurahan Domisili</Label>
              <Input
                id="polisi-kelurahan"
                name="kelurahanName"
                placeholder="Contoh: GUNUNG"
                className="uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="polisi-rw">RW Domisili</Label>
              <Input
                id="polisi-rw"
                name="rwNumber"
                placeholder="Contoh: 01"
                className="uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="polisi-rt">RT Domisili</Label>
              <Input
                id="polisi-rt"
                name="rt"
                placeholder="Contoh: 04"
                className="uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
            <p className="text-xs text-muted-foreground sm:col-span-3">
              Opsional. Kelurahan & RW harus sudah terdaftar agar tersinkron dengan akun wilayah.
              RT hanya informasi pendukung.
            </p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="polisi-password">Password Sementara</Label>
            <div className="relative">
              <PasswordInput id="polisi-password" name="password" placeholder="Min. 8 karakter" required />
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Menyimpan..." : "Buat Akun Polisi"}
          </Button>
        </form>
        ) : tab === "RW" ? (
          <form action={submit} className="space-y-4">
            <input type="hidden" name="role" value="RW" />
            <div className="grid gap-2">
              <Label htmlFor="rw-name">Nama Lengkap Pengurus RW</Label>
              <Input
                id="rw-name"
                name="name"
                required
                placeholder="Nama pengurus RW"
                className="uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="rw-email">Email</Label>
              <Input id="rw-email" name="email" type="email" required placeholder="rw@edulalin.id" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="rw-region">RW & Kelurahan</Label>
              <Select id="rw-region" name="rwId" required>
                <option value="" disabled>Pilih RW</option>
                {rwList.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} — Kelurahan {r.kelurahanName}
                  </option>
                ))}
              </Select>
              <p className="text-xs text-muted-foreground">
                Akun RW hanya memantau sekolah yang berada di RW tersebut.
              </p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="rw-password">Password Sementara</Label>
              <PasswordInput id="rw-password" name="password" required placeholder="Min. 8 karakter" />
            </div>
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? "Menyimpan..." : "Buat Akun RW"}
            </Button>
          </form>
        ) : (
          <form action={submit} className="space-y-4">
            <input type="hidden" name="role" value="KELURAHAN" />
            <div className="grid gap-2">
              <Label htmlFor="kel-name">Nama Lengkap Pengurus Kelurahan</Label>
              <Input
                id="kel-name"
                name="name"
                required
                placeholder="Nama pengurus kelurahan"
                className="uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="kel-email">Email</Label>
              <Input id="kel-email" name="email" type="email" required placeholder="kelurahan@edulalin.id" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="kel-region">Kelurahan</Label>
              <Select id="kel-region" name="kelurahanId" required>
                <option value="" disabled>Pilih kelurahan</option>
                {kelurahan.map((k) => (
                  <option key={k.id} value={k.id}>
                    Kelurahan {k.name} — {k.city}
                  </option>
                ))}
              </Select>
              <p className="text-xs text-muted-foreground">
                Akun Kelurahan memantau seluruh RW dan sekolah di kelurahan tersebut.
              </p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="kel-password">Password Sementara</Label>
              <PasswordInput id="kel-password" name="password" required placeholder="Min. 8 karakter" />
            </div>
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? "Menyimpan..." : "Buat Akun Kelurahan"}
            </Button>
          </form>
        )
      )}
    </div>
  );
}