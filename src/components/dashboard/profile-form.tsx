"use client";

import { useState, useTransition } from "react";
import { Input, Label } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { FileUpload } from "@/components/upload/file-upload";
import { X, Lock, Mail, KeyRound, Loader2 } from "lucide-react";
import { PasswordInput } from "@/components/ui/password-input";
import { updateProfile, removeAvatar } from "@/app/actions/profile-actions";
import { changeOwnPassword } from "@/app/actions/password-reset-actions";
import { useRouter } from "next/navigation";
import { policeLevelLabel } from "@/lib/constants";

type UploadedMeta = { id: string; url: string; originalName: string; mimeType: string; embedded?: string | null };

export function ProfileForm({
  name,
  email,
  phone,
  avatarUrl,
  schoolName,
  educationLevel,
  classLevel,
  major,
  policeLevel,
  policeUnit,
  policeDivision,
  kelurahanName,
  rwNumber,
  rt,
  regionLocked = false,
  regionLabel = "Wilayah Domisili",
  showSchoolInfo = true,
}: {
  name: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  schoolName: string | null;
  educationLevel: string | null;
  classLevel: string | null;
  major?: string | null;
  policeLevel?: string | null;
  policeUnit?: string | null;
  policeDivision?: string | null;
  kelurahanName?: string | null;
  rwNumber?: string | null;
  rt?: string | null;
  regionLocked?: boolean;
  regionLabel?: string;
  showSchoolInfo?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [avatar, setAvatar] = useState<UploadedMeta | null>(null);

  const submit = (formData: FormData) => {
    startTransition(async () => {
      const res = await updateProfile(formData);
      if (res && "error" in res) {
        toast({ title: "Gagal", description: String(res.error), variant: "error" });
      } else {
        toast({ title: "Profil diperbarui", variant: "success" });
        router.refresh();
      }
    });
  };

  const removePhoto = () => {
    startTransition(async () => {
      await removeAvatar();
      toast({ title: "Foto profil dihapus", variant: "success" });
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
    <form action={submit} className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative">
          {avatarUrl || avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatar?.embedded ?? avatar?.url ?? avatarUrl ?? ""}
              alt={name}
              className="h-20 w-20 rounded-full object-cover ring-2 ring-primary/30"
            />
          ) : (
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-primary text-2xl font-bold text-white">
              {name.charAt(0).toUpperCase()}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">Foto profil</p>
          <div className="flex flex-wrap gap-2">
            <FileUpload
              kind="AVATAR"
              accept="image/jpeg,image/png,image/webp"
              label="Ganti Foto"
              onUploaded={(f) => {
                setAvatar(f);
                toast({ title: "Foto siap disimpan", description: "Klik Simpan Perubahan untuk menyimpan.", variant: "success" });
              }}
              onError={(m) => toast({ title: "Gagal unggah", description: m, variant: "error" })}
            />
            {(avatarUrl || avatar) && (
              <Button type="button" variant="outline" size="sm" onClick={removePhoto}>
                <X className="h-4 w-4" /> Hapus
              </Button>
            )}
          </div>
        </div>
      </div>

      {avatar && <input type="hidden" name="avatarFileId" value={avatar.id} />}
      {avatar?.embedded && <input type="hidden" name="embeddedAvatar" value={avatar.embedded} />}

      <div className="grid gap-2">
        <Label htmlFor="name">Nama Lengkap</Label>
        <Input
          id="name"
          name="name"
          defaultValue={name}
          required
          className="uppercase"
          onChange={(e) => {
            e.target.value = e.target.value.toUpperCase();
          }}
        />
        <p className="text-xs text-muted-foreground">
          Nama ini ditampilkan di seluruh dashboard, header, dan sidebar.
        </p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="email">Email</Label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="email" name="email" type="email" defaultValue={email} required className="pl-9" />
        </div>
        <p className="text-xs text-muted-foreground">
          Email digunakan untuk login. Mengubah email memerlukan verifikasi password saat ini.
        </p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="phone">Nomor Telepon</Label>
        <Input id="phone" name="phone" type="tel" defaultValue={phone ?? ""} placeholder="08xxxxxxxxxx" />
      </div>

      {showSchoolInfo && schoolName && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <Label>Sekolah</Label>
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">{schoolName}</p>
          </div>
          {educationLevel && (
            <div>
              <Label>Jenjang</Label>
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">{educationLevel}</p>
            </div>
          )}
          {classLevel && (
            <div>
              <Label>Kelas</Label>
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">{classLevel}</p>
            </div>
          )}
          {major && (
            <div>
              <Label>Jurusan</Label>
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">{major}</p>
            </div>
          )}
        </div>
      )}

      {showSchoolInfo && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Sekolah, jenjang, kelas, jurusan, dan role dikelola oleh Admin. Anda hanya dapat mengubah data pribadi di atas.
        </div>
      )}

      <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
        <p className="text-sm font-semibold text-emerald-900">{regionLabel}</p>
        {regionLocked ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <Label>RT</Label>
              <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                {rt ? `RT ${rt}` : "-"}
              </p>
            </div>
            <div>
              <Label>RW</Label>
              <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                {rwNumber ? `RW ${rwNumber}` : "-"}
              </p>
            </div>
            <div>
              <Label>Kelurahan</Label>
              <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                {kelurahanName ?? "-"}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="grid gap-2">
              <Label htmlFor="rt">RT</Label>
              <Input
                id="rt"
                name="rt"
                defaultValue={rt ?? ""}
                placeholder="Contoh: 05"
                className="uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="rwNumber">RW</Label>
              <Input
                id="rwNumber"
                name="rwNumber"
                defaultValue={rwNumber ?? ""}
                placeholder="Contoh: 02"
                className="uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="kelurahanName">Kelurahan</Label>
              <Input
                id="kelurahanName"
                name="kelurahanName"
                defaultValue={kelurahanName ?? ""}
                placeholder="Contoh: GUNUNG"
                className="uppercase"
                onChange={(e) => {
                  e.target.value = e.target.value.toUpperCase();
                }}
              />
            </div>
          </div>
        )}
        <p className="text-xs text-emerald-800">
          {regionLocked
            ? "Wilayah akun pemantau hanya dapat diubah oleh Admin agar cakupan data tetap akurat."
            : "Tulis Kelurahan & RW domisili dengan HURUF KAPITAL agar data Anda tersinkronisasi dengan pemantau RW & Kelurahan. RT hanya informasional."}
        </p>
      </div>

      {(policeLevel || policeUnit || policeDivision) && (
        <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/60 p-4">
          <p className="text-sm font-semibold text-sky-800">Identitas Kepolisian</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <Label>Tingkat Kesatuan</Label>
              <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                {policeLevelLabel(policeLevel)}
              </p>
            </div>
            <div>
              <Label>Nama Kesatuan</Label>
              <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">{policeUnit ?? "-"}</p>
            </div>
            <div>
              <Label>Divisi / Bagian / Satuan</Label>
              <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">{policeDivision ?? "-"}</p>
            </div>
          </div>
          <p className="text-xs text-sky-700">
            Data kesatuan dikelola oleh Admin. Hubungi Admin jika terdapat perubahan.
          </p>
        </div>
      )}

      <div className="grid gap-2">
        <Label htmlFor="currentPassword">Password Saat Ini (untuk ubah email)</Label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <PasswordInput
            id="currentPassword"
            name="currentPassword"
            placeholder="Hanya jika mengubah email"
            autoComplete="current-password"
            className="pl-9"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Kolom ini hanya diperlukan bila Anda mengubah email. Untuk mengganti password, gunakan
          bagian <strong>Ubah Password</strong> di bawah.
        </p>
      </div>

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Menyimpan..." : "Simpan Perubahan"}
      </Button>
    </form>

    <PasswordChangeSection phone={phone} />
    </div>
  );
}

/** Bagian "Ubah Password" mandiri: password lama, password baru, & konfirmasi. */
function PasswordChangeSection({ phone }: { phone: string | null }) {
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<{ error?: string; success?: boolean; message?: string }>();
  const [formKey, setFormKey] = useState(0);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await changeOwnPassword(undefined, fd);
      setState(result);
      if (result.success) {
        toast({ title: "Password diperbarui", description: result.message, variant: "success" });
        setFormKey((k) => k + 1);
      } else if (result.error) {
        toast({ title: "Gagal", description: result.error, variant: "error" });
      }
    });
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <KeyRound className="h-4 w-4 text-primary" /> Ubah Password
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        Ganti kata sandi Anda kapan saja. Wajib memasukkan password saat ini sebagai verifikasi.
      </p>
      <form key={formKey} onSubmit={handleSubmit} className="mt-4 space-y-4">
        {state?.error && (
          <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {state.error}
          </p>
        )}
        {state?.success && (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
            {state.message ?? "Password berhasil diperbarui."}
          </p>
        )}
        <div className="grid gap-2">
          <Label htmlFor="currentPasswordOwn">Password Saat Ini</Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <PasswordInput
              id="currentPasswordOwn"
              name="currentPassword"
              placeholder="Password saat ini"
              required
              autoComplete="current-password"
              className="pl-9"
            />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="newPasswordOwn">Password Baru</Label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <PasswordInput
              id="newPasswordOwn"
              name="newPassword"
              placeholder="Min. 8 karakter, huruf & angka"
              required
              minLength={8}
              autoComplete="new-password"
              className="pl-9"
            />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="confirmPasswordOwn">Konfirmasi Password Baru</Label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <PasswordInput
              id="confirmPasswordOwn"
              name="confirmPassword"
              placeholder="Ulangi password baru"
              required
              minLength={8}
              autoComplete="new-password"
              className="pl-9"
            />
          </div>
        </div>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
            </>
          ) : (
            "Simpan Password Baru"
          )}
        </Button>
        {phone ? (
          <p className="text-xs text-muted-foreground">
            Demi keamanan, password tidak boleh sama dengan nomor telepon terdaftar.
          </p>
        ) : null}
      </form>
    </div>
  );
}