"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Input, Label, Select, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { FileUpload } from "@/components/upload/file-upload";
import { X } from "lucide-react";

type UploadedMeta = { id: string; url: string; originalName: string; mimeType: string };

export function QuestionForm({
  quizId,
  action,
  defaultValues,
}: {
  quizId: string;
  action: (formData: FormData) => Promise<{ ok?: boolean; error?: string } | void>;
  defaultValues?: {
    id?: string;
    text?: string;
    optionA?: string | null;
    optionB?: string | null;
    optionC?: string | null;
    optionD?: string | null;
    correctOption?: string | null;
    weight?: number;
    explanation?: string | null;
    imageFileId?: string | null;
    imageUrl?: string | null;
  };
}) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const isEdit = !!defaultValues?.id;
  const [image, setImage] = useState<UploadedMeta | null>(
    defaultValues?.imageFileId && defaultValues?.imageUrl
      ? { id: defaultValues.imageFileId, url: defaultValues.imageUrl, originalName: "Gambar soal", mimeType: "image/*" }
      : null
  );

  const submit = (formData: FormData) => {
    startTransition(async () => {
      const res = await action(formData);
      if (res && "error" in res) {
        toast({ title: "Gagal", description: String(res.error), variant: "error" });
      } else {
        toast({ title: isEdit ? "Soal diperbarui" : "Soal ditambahkan", variant: "success" });
      }
    });
  };

  return (
    <form action={submit} className="space-y-4">
      <input type="hidden" name="quizId" value={quizId} />
      {defaultValues?.id && <input type="hidden" name="questionId" value={defaultValues.id} />}
      <div className="grid gap-2">
        <Label htmlFor="text">Pertanyaan</Label>
        <Textarea id="text" name="text" placeholder="Teks pertanyaan" defaultValue={defaultValues?.text} required />
      </div>

      <div className="grid gap-2">
        <Label>Gambar Soal (opsional)</Label>
        {image ? (
          <div className="flex items-center gap-3 rounded-lg border border-border bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.url} alt="Gambar soal" className="h-16 w-16 rounded object-cover" />
            <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{image.originalName}</span>
            <button
              type="button"
              onClick={() => setImage(null)}
              className="text-muted-foreground hover:text-red-600"
              aria-label="Hapus gambar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <FileUpload
            kind="QUIZ_IMAGE"
            accept="image/jpeg,image/png,image/webp"
            label="Unggah Gambar Soal (JPG/PNG/WebP)"
            onUploaded={(meta) => setImage(meta)}
            onError={() => setImage(null)}
          />
        )}
        <input type="hidden" name="imageFileId" value={image?.id ?? ""} />
      </div>
      {(["A", "B", "C", "D"] as const).map((opt) => (
        <div className="grid gap-2" key={opt}>
          <Label htmlFor={`option${opt}`}>Opsi {opt}{opt === "D" ? " (opsional)" : ""}</Label>
          <Input
            id={`option${opt}`}
            name={`option${opt}`}
            placeholder={`Jawaban ${opt}`}
            defaultValue={defaultValues?.[`option${opt}`] ?? ""}
            required={opt !== "D"}
          />
        </div>
      ))}
      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="correctOption">Jawaban Benar</Label>
          <Select id="correctOption" name="correctOption" defaultValue={defaultValues?.correctOption ?? ""}>
            <option value="">Belum ditentukan</option>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
            <option value="D">D</option>
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="weight">Bobot</Label>
          <Input id="weight" name="weight" type="number" min={1} defaultValue={defaultValues?.weight ?? 1} />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="explanation">Penjelasan (opsional)</Label>
        <Textarea id="explanation" name="explanation" placeholder="Pembahasan jawaban" defaultValue={defaultValues?.explanation ?? ""} />
      </div>
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={pending}>
          {pending ? "Menyimpan..." : isEdit ? "Simpan Perubahan" : "Tambah Soal"}
        </Button>
        {isEdit && (
          <Button type="reset" variant="ghost" onClick={() => router.push(`/dashboard/admin/quizzes/${quizId}`)}>
            Batal
          </Button>
        )}
      </div>
    </form>
  );
}