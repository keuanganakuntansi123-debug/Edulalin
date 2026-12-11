"use client";

import { useRef, useState, useTransition } from "react";
import { Input, Label, Select, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { FileUpload } from "@/components/upload/file-upload";
import { MultiSchoolSelect } from "@/components/upload/multi-school-select";
import { ModuleThumbnail } from "@/components/dashboard/module-thumbnail";
import { UploadCloud, X, FileText, IdCard } from "lucide-react";
import { classOptionsForLevel } from "@/lib/constants";

type UploadedMeta = {
  id: string;
  url: string;
  originalName: string;
  mimeType: string;
  storedName?: string;
};

const MODULE_TYPE_LABEL: Record<string, string> = {
  PDF: "PDF",
  VIDEO: "Video",
  LINK: "Link",
  DOCUMENT: "Dokumen",
};

export function ModuleForm({
  schools,
  action,
  defaultValues,
}: {
  schools: { id: string; name: string; educationLevel?: string }[];
  action: (formData: FormData) => Promise<{ ok?: boolean; error?: string; id?: string } | void>;
  defaultValues?: {
    title?: string;
    description?: string;
    isSim?: boolean;
    educationLevel?: string;
    classLevel?: string | null;
    moduleType?: string;
    contentUrl?: string | null;
    thumbnailUrl?: string | null;
    durationMin?: number | null;
    status?: string;
    schoolIds?: string[];
    contentFile?: UploadedMeta | null;
    thumbnailFile?: UploadedMeta | null;
  };
}) {
  const [pending, startTransition] = useTransition();
  const [moduleType, setModuleType] = useState(defaultValues?.moduleType ?? "PDF");
  const initialSim = defaultValues?.isSim ?? (defaultValues?.educationLevel === "SIM");
  const [educationLevel, setEducationLevel] = useState(
    initialSim ? "SMA" : (defaultValues?.educationLevel ?? "SMA")
  );
  const [isSim, setIsSim] = useState(initialSim);
  const [classLevel, setClassLevel] = useState(defaultValues?.classLevel ?? "");
  const [content, setContent] = useState<UploadedMeta | null>(defaultValues?.contentFile ?? null);
  const [thumbnail, setThumbnail] = useState<UploadedMeta | null>(
    defaultValues?.thumbnailFile ?? null
  );
  const formRef = useRef<HTMLFormElement>(null);

  // SIM dipilih sebagai toggle — kategori tetap SMA/SMK, data disimpan SIM.
  const effectiveLevel = isSim ? "SIM" : educationLevel;
  const isSimSelected = isSim;
  const canSim = educationLevel === "SMA" || educationLevel === "SMK";
  const classOptions = classOptionsForLevel(isSim ? educationLevel : educationLevel);

  // Saat mengganti jenjang dari SMA/SMK ke lain, matikan toggle SIM.
  const changeLevel = (v: string) => {
    setEducationLevel(v);
    setClassLevel("");
    if (v !== "SMA" && v !== "SMK") setIsSim(false);
  };

  // Hidden field: kategori yang benar-benar disimpan (SIM jadi nilai khusus).
  const submit = (formData: FormData) => {
    formData.set("educationLevel", effectiveLevel);
    formData.set("categoryLevel", educationLevel);
    formData.set("classLevel", classLevel);
    startTransition(async () => {
      const res = await action(formData);
      if (res && "error" in res && res.error) {
        toast({ title: "Gagal", description: String(res.error), variant: "error" });
      } else {
        toast({ title: "Modul disimpan", variant: "success" });
        if (!defaultValues) {
          formRef.current?.reset();
          setContent(null);
          setThumbnail(null);
          setIsSim(false);
          setClassLevel("");
        }
      }
    });
  };

  return (
    <form ref={formRef} action={submit} className="space-y-4">
      <div className="grid gap-2">
        <Label htmlFor="title">Judul Modul</Label>
        <Input id="title" name="title" defaultValue={defaultValues?.title} placeholder="Judul modul" required />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="description">Deskripsi</Label>
        <Textarea id="description" name="description" defaultValue={defaultValues?.description} placeholder="Deskripsi singkat" required />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="educationLevel">Jenjang Materi</Label>
        <Select
          id="educationLevel"
          name="educationLevel"
          value={educationLevel}
          onChange={(e) => changeLevel(e.target.value)}
        >
          <option value="SD">SD</option>
          <option value="SMP">SMP</option>
          <option value="SMA">SMA</option>
          <option value="SMK">SMK</option>
        </Select>
        <p className="text-xs text-muted-foreground">
          Materi hanya tampil untuk murid pada jenjang yang dipilih. SMA dan SMK dikelola terpisah.
        </p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="classLevel">Kelas Penerima</Label>
        <Select
          id="classLevel"
          name="classLevel"
          value={classLevel}
          onChange={(e) => setClassLevel(e.target.value)}
        >
          <option value="">Semua Kelas Jenjang {educationLevel}</option>
          {classOptions.map((kelas) => (
            <option key={kelas} value={kelas}>Kelas {kelas}</option>
          ))}
        </Select>
        <p className="text-xs text-muted-foreground">
          Pilih satu kelas atau biarkan &quot;Semua Kelas&quot; untuk seluruh kelas pada jenjang ini.
        </p>
      </div>

      {canSim && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isSim}
            onChange={(e) => setIsSim(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-primary"
          />
          <span>
            <span className="font-medium">SIM</span> — materi khusus dalam kategori {educationLevel}{" "}
            (SIM/Selamat Indonesia Mengemudi)
          </span>
        </label>
      )}

      {isSimSelected && (
        <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-800">
          <IdCard className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Modul SIM adalah materi khusus dalam kategori SMA/SMK dan hanya dapat dibuka murid
            SMA/SMK berusia minimal 17 tahun. Guru & Kepolisian tetap dapat mengakses tanpa batasan usia.
          </span>
        </div>
      )}

      <div className="grid gap-2">
        <Label htmlFor="moduleType">Tipe Materi</Label>
        <Select
          id="moduleType"
          name="moduleType"
          value={moduleType}
          onChange={(e) => setModuleType(e.target.value)}
        >
          {Object.entries(MODULE_TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>

      {moduleType === "LINK" ? (
        <div className="grid gap-2">
          <Label htmlFor="contentUrl">URL Materi</Label>
          <Input id="contentUrl" name="contentUrl" defaultValue={defaultValues?.contentUrl ?? ""} type="url" placeholder="https://..." />
          {defaultValues?.contentUrl && (
            <p className="text-xs text-muted-foreground">Link saat ini: {defaultValues.contentUrl}</p>
          )}
        </div>
      ) : (
        <div className="grid gap-2">
          <Label>File Materi (PDF / Video / Dokumen)</Label>
          {content ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-primary" />
                <span className="truncate">{content.originalName}</span>
              </span>
              <button
                type="button"
                onClick={() => setContent(null)}
                className="shrink-0 text-muted-foreground hover:text-red-600"
                aria-label="Hapus file"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <FileUpload
              kind="MODULE_CONTENT"
              accept=".pdf,.mp4,.webm,.mov,.doc,.docx,.ppt,.pptx,.zip,.txt"
              label="Unggah file materi"
              onUploaded={(f) => setContent(f)}
              onError={(m) => toast({ title: "Gagal unggah", description: m, variant: "error" })}
            />
          )}
          {content && <input type="hidden" name="contentFileId" value={content.id} />}
        </div>
      )}

      <div className="grid gap-2">
        <Label>Thumbnail (opsional)</Label>
        {thumbnail ? (
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2">
                <UploadCloud className="h-4 w-4 shrink-0 text-primary" />
                <span className="truncate">{thumbnail.originalName}</span>
              </span>
              <button
                type="button"
                onClick={() => setThumbnail(null)}
                className="shrink-0 text-muted-foreground hover:text-red-600"
                aria-label="Hapus thumbnail"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ModuleThumbnail
              url={thumbnail.url}
              mimeType={thumbnail.mimeType}
              title="Pratinjau thumbnail"
              className="h-40 w-full rounded-md border border-border"
            />
          </div>
        ) : (
          <FileUpload
            kind="MODULE_THUMBNAIL"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            label="Unggah thumbnail (gambar atau PDF)"
            onUploaded={(f) => setThumbnail(f)}
            onError={(m) => toast({ title: "Gagal unggah", description: m, variant: "error" })}
          />
        )}
        <p className="text-xs text-muted-foreground">
          Mendukung gambar (JPG/PNG/WebP) atau PDF. PDF ditampilkan sebagai pratinjau halaman
          pertama pada daftar dan detail modul.
        </p>
        {thumbnail && <input type="hidden" name="thumbnailFileId" value={thumbnail.id} />}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="durationMin">Durasi (menit)</Label>
          <Input id="durationMin" name="durationMin" type="number" min={1} defaultValue={defaultValues?.durationMin ?? undefined} placeholder="mis. 15" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="status">Status</Label>
          <Select id="status" name="status" defaultValue={defaultValues?.status ?? "ACTIVE"}>
            <option value="ACTIVE">Aktif</option>
            <option value="INACTIVE">Nonaktif</option>
          </Select>
        </div>
      </div>

      <MultiSchoolSelect
        schools={schools}
        defaultValue={defaultValues?.schoolIds ?? []}
        filterLevels={isSimSelected ? ["SMA", "SMK"] : [educationLevel]}
        helper={
          isSimSelected
            ? "Modul SIM hanya dapat ditujukan ke sekolah SMA/SMK. Sekolah lain otomatis tidak tersedia."
            : "Pilih satu atau beberapa sekolah penerima modul. Hanya sekolah dengan jenjang sesuai yang tampil."
        }
      />

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Menyimpan..." : defaultValues ? "Simpan Perubahan" : "Simpan Modul"}
      </Button>
    </form>
  );
}