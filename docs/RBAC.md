# RBAC (Role-Based Access Control)

Enam peran: `ADMIN`, `GURU`, `POLISI`, `RW`, `KELURAHAN`, `MURID`.

## Matriks Akses

| Kemampuan                            | ADMIN | GURU | POLISI | RW | KELURAHAN | MURID |
| ------------------------------------ | :---: | :--: | :----: | :-: | :-------: | :---: |
| Kelola sekolah                       |  ✅   |  —   |   —    |  —  |     —     |   —   |
| Kelola data wilayah (Kelurahan & RW) |  ✅   |  —   |   —    |  —  |     —     |   —   |
| Buat akun guru/polisi/RW/kelurahan   |  ✅   |  —   |   —    |  —  |     —     |   —   |
| Kelola semua modul/kuis              |  ✅   |  —   |   —    |  —  |     —     |   —   |
| Kelola modul/kuis sekolah sendiri    |  —    |  ✅  |   —    |  —  |     —     |   —   |
| Lihat murid sekolah sendiri          |  —    |  ✅  |   —    |  —  |     —     |   —   |
| Pantau lintas sekolah (read-only)    |  —    |  —   |   ✅   |  —  |     —     |   —   |
| Pantau wilayah sendiri (read-only)   |  —    |  —   |   —    | ✅  |     ✅     |   —   |
| Belajar materi (scope sekolah)       |  —    |  —   |   —    |  —  |     —     |  ✅   |
| Ikut kuis (max attempts)             |  —    |  —   |   —    |  —  |     —     |  ✅   |
| Lihat nilai & progres sendiri        |  —    |  —   |   —    |  —  |     —     |  ✅   |
| Laporan & statistik                  |  ✅   |  ✅* |   ✅   | ✅  |     ✅     |   —   |

\* GURU: hanya data sekolah sendiri. POLISI: seluruh sekolah. RW: hanya
sekolah pada RW-nya. KELURAHAN: seluruh RW & sekolah di kelurahannya.

## Enforcement

1. **Edge (`src/proxy.ts`)** — memblokir `/dashboard` tanpa JWT; redirect
   salah role ke dashboard-nya (`dashboardPath`). Hanya memverifikasi JWT
   (tidak menyentuh DB → aman di edge).
2. **Server component** — setiap halaman dashboard menejalankan
   `await requireRole("ADMIN")` dll. sebelum query; redirect bila tidak cocok.
3. **Server action** — mutasi sensitif (buat user guru/polisi, arsip user,
   ubah status) memanggil `requireRole("ADMIN")` lagi di dalam action.
4. **Data scope** — `assertSameSchoolOrAdmin` dan `canAccessContent` menyaring
   data di server sehingga guru/murid hanya melihat sekolahnya.

## Pemetaan Route

| Prefix                    | Role yang diizinkan |
| ------------------------- | ------------------- |
| `/dashboard/admin/*`      | ADMIN               |
| `/dashboard/guru/*`       | GURU                |
| `/dashboard/polisi/*`     | POLISI              |
| `/dashboard/rw/*`         | RW                  |
| `/dashboard/kelurahan/*`  | KELURAHAN           |
| `/dashboard/murid/*`      | MURID               |

## Aturan Khusus

- Registrasi publik hanya MURID; GURU, POLISI, RW & KELURAHAN dibuat oleh
   ADMIN (`createGuruPolisi` memvalidasi role; wajib `schoolId` untuk guru,
   wajib `rwId` untuk RW, wajib `kelurahanId` untuk kelurahan).
- Scope data wilayah dipusatkan di `src/lib/region-scope.ts`: POLISI = global,
   RW = sekolah dengan `rwId` yang sama, KELURAHAN = semua sekolah pada
   `kelurahanId`-nya. Semua query pemantauan lewat `src/lib/monitor-service.ts`.
- Akun ADMIN tidak bisa diarsipkan/diubah status (proteksi di action).
- Modul SIM hanya untuk murid berusia ≥ 17 — diverifikasi ulang di server
  (`canAccessSim(birthDate)`) bukan hanya UI.