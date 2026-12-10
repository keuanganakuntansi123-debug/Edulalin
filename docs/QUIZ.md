# Kuis & Penilaian

## Model

- `Quiz`: judul, deskripsi, moduleId?, jenjang (SD|SMP|SMA|SMK|SIM), kelas?, sekolah?,
  `minScore` (default 60), `maxAttempts?`, `shuffle`, `showResult`,
  `showDiscussion`, status, soft delete.

SIM adalah subtype dalam kategori SMA/SMK (bukan kategori sendiri):
dipilih via toggle pada form, hanya dapat ditargetkan ke sekolah
SMA/SMK, dan murid < 17 tahun diblokir memulai kuis SIM (`canAccessSim`).
- `Question`: quizId, teks, opsi A–D, `correctOption` (A|B|C|D), `weight`,
  `explanation`, `order`.
- `QuizAttempt`: user, quiz, status (`IN_PROGRESS`|`COMPLETED`), score?,
  passed?, startedAt, submittedAt.
- `QuizAnswer`: attempt, question, selectedOption, isCorrect.
  Unique `(attemptId, questionId)`.

## Alur Murid

1. Halaman daftar kuis memvalidasi akses (jenjang/kelas/sekolah + jumlah
   attempt yang tersisa) di server; `maxAttempts` dicek sebelum lanjut.
2. Membuka kuis → halaman `quiz/[quizId]` membuat `QuizAttempt`
   (`IN_PROGRESS`) dan mencatat `QUIZ_START` (fire-and-forget).
3. Quiz runner (client React) mengumpulkan jawaban → `saveQuizAnswers`.
4. `submitQuiz` (**server-side scoring**) dalam transaksi:
   - Ambil attempt milik user (bukan user lain).
   - Ambil soal kuis (seed acak bila `shuffle` — urutan opsi tetap).
   - Bandingkan `selectedOption` vs `correctOption`; skor =
     `Σ weight benar / Σ weight * 100` (dibulatkan).
   - `passed = score >= minScore`; set status COMPLETED, submittedAt.
   - Simpan `QuizAnswer` per soal.
   - Catat `QUIZ_SUBMIT` + `revalidatePath`.

## Anti-Cheat / Keamanan

- Penilaian **selalu di server** — jawaban benar tidak pernah dikirim
  ke client sebelum submit.
- Kunci jawaban (`correctOption`) hanya dipakai di `submitQuiz`;
  query untuk runner tidak menyertakannya.
- Attempt divalidasi milik `actor.userId`; user lain tidak bisa submit.
- `maxAttempts` divalidasi ulang server-side.

## Laporan

- Admin/GURU/POLISI melihat agregasi attempt: jumlah attempt, rata-rata
  skor, pass rate, distribusi skor (chart) — semua data disaring sesuai
  scope (GURU = sekolah sendiri; POLISI = lintas sekolah read-only).

  ## Impor Soal dari PDF & Deteksi Kunci Otomatis

  Admin membuat kuis PDF lewat `POST /api/quiz-pdf-create` (draft) atau
  `/api/extract-pdf` (pratinjau). Ekstraksi memakai `src/lib/pdf-parser.ts`
  dengan **pdfjs-dist** (bukan hanya teks polos) sehingga metadata font dan
  warna teks dapat dibaca.

  Deteksi kunci jawaban berurutan berdasarkan tingkat keyakinan:

  1. **Blok kunci eksplisit** di akhir dokumen — `Kunci Jawaban: 1. A 2. B`,
    `Kunci: 1-A, 2-B`, atau baris pasangan `1. B`.
  2. **Kunci inline** setelah opsi — `Jawaban: B` / `Kunci: C`.
  3. **Opsi berwarna** — tepat satu opsi bukan hitam/abu sementara sisanya
    hitam (mis. kunci dicetak merah/hijau).
  4. **Cetak tebal** — tepat satu opsi memakai font berbeda dari mayoritas
    (font baris = font mayoritas tiap pecahan teks).

  Sistem **tidak menebak**: bila lebih dari satu opsi berbeda warna/font,
  kunci dibiarkan kosong dan ditandai «Kunci belum terdeteksi» pada pratinjau.
  Setiap hasil mencatat `answerSource` (`key` | `inline` | `color` | `bold`)
  agar admin tahu darimana kunci terbaca.

  ### Pemisahan pertanyaan & opsi

  - Baris nomor soal (`1.`, `12)`, `3 -`, `•`) memulai soal baru; baris sebelum
    opsi pertama digabung sebagai lanjutan pertanyaan.
  - Setiap opsi (`A.`/`A)`/`A:`) hanya menerima teks miliknya; baris lanjutan
    (opsi beberapa baris, termasuk pergantian halaman) digabung ke opsi aktif
    hingga opsi berikutnya muncul — tidak mencampur dengan opsi/soal lain.
  - Pembahasan (`Pembahasan:`/`Penjelasan:`) dipisah dari opsi.

  ### Deteksi kunci menyeluruh

  - Pemindaian memeriksa **setiap** butir soal. Bila PDF tidak memuat kunci,
    **seluruh** soal berstatus «Belum Memiliki Kunci Jawaban» (bukan sebagian).
  - Kunci hanya diterapkan bila menunjuk opsi yang benar-benar terisi; kunci
    yang menunjuk opsi kosong diabaikan dan dihitung sebagai `invalidKeys`.
  - Hasil ekstraksi menyertakan `report` (`total`, `withAnswer`, `missingAnswer`,
    `keysComplete`, `hasGlobalKeyList`, `dominantSource`, `invalidKeys`) yang
    ditampilkan di pratinjau.

  Soal minimal 3 opsi (A–C) diperbolehkan; opsi D kosong. Pratinjau & edit
  tersedia di `PdfReviewModal`/`DraftPdfTools`. `publishQuiz` menolak terbit
  bila ada soal tanpa kunci **atau** kunci menunjuk opsi kosong (lihat
  `isValidKey`/`countInvalidKeys` di `src/lib/quiz-keys.ts`); kuis tetap
  **DRAFT** hingga seluruh kunci valid.