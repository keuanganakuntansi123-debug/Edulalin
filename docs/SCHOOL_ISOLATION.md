# School Isolation (Multi-Tenant)

Invariant kritis: **data SMA A tidak pernah bocor ke SMA B**. Seluruh query
data pengguna, modul, progress, kuis, dan laporan dijalankan **di server**
dengan scope sekolah + jenjang + kelas.

## Kontrak Scope

| Elemen        | Dimiliki oleh          | Aturan                                    |
| ------------- | ---------------------- | ----------------------------------------- |
| User          | `schoolId` (nullable)  | Murid/guru selalu punya sekolah           |
| Module        | `schoolId` (nullable)  | `null` = global, selain itu khusus sekolah |
| Quiz          | `schoolId` (nullable)  | `null` = global, selain itu khusus sekolah |
| Progress/Attempt | user            | Selalu di-scope oleh user yang login       |
| ActivityLog   | `schoolId` (nullable)  | Log sekolah terlihat untuk ADMIN          |

## Mekanisme

### `assertSameSchoolOrAdmin(user, targetSchoolId)`

- `ADMIN` → selalu `true` (global).
- target `null`/`undefined` (konten global) → `true`.
- selain itu → `user.schoolId === targetSchoolId`.

### `canAccessContent({ user, content })`

- `ADMIN` → semua.
- Konten khusus sekolah harus match `user.schoolId`.
- MURID juga dicek `educationLevel` & `classLevel` (bila content
  menentukan kelas).

### Query Pattern

```ts
// Contoh: daftar modul murid (module-service)
where: {
  deletedAt: null,
  status: "ACTIVE",
  AND: [
    { OR: [{ schoolId: null }, { schoolId }] },   // global + sekolah sendiri
    { educationLevel },
    ...(classLevel ? [{ OR: [{ classLevel: null }, { classLevel }] }] : []),
    ...(educationLevel === "SIM" && !simAllowed ? [{ id: "tidak-ada" }] : []),
  ],
}
```

### Halaman Guru, Polisi, RW & Kelurahan

- GURU: murid, modul, kuis, laporan hanya untuk `schoolId` milik guru
  (dari session, bukan dari query param).
- POLISI: baca lintas sekolah (`findMany` tanpa filter sekolah) — read-only,
  tidak ada mutasi.
- RW & KELURAHAN: memakai `src/lib/region-scope.ts` +
  `src/lib/monitor-service.ts` dengan aturan:

| Role      | Scope query                                                        |
| --------- | ------------------------------------------------------------------ |
| POLISI    | global (semua sekolah)                                             |
| RW        | `School.kelurahanId = rw.kelurahanId AND School.rwId = rw.id`       |
| KELURAHAN | `School.kelurahanId = user.kelurahanId` (seluruh RW di kelurahan)   |
| belum terhubung | `{ id: { in: [] } }` + `unlinked: true` (tidak melihat apa pun) |

Akun RW/KELURAHAN tanpa `kelurahanId`/`rwId` **tidak** fallback ke global —
scope kosong agar tidak ada kebocoran data.

### Input Wilayah Berbasis Teks

Murid, guru, dan polisi mengisi **Kelurahan, RW, dan RT sebagai teks** (bukan
dropdown), sama seperti mengisi nama sekolah. Semua input dinormalisasi ke
HURUF KAPITAL lalu dicocokkan ke satu sistem wilayah yang sama melalui
`src/lib/region-resolve.ts`:

- `normalizeRwNumber()` membentuk nomor kanonik 2 digit, sehingga `rw 1`,
  `RW01`, dan `Rw. 01` semuanya menjadi `01`.
- Kelurahan dicocokkan berdasarkan `name` (+ `city` bila tersedia) — unik
  karena `@@unique([name, city])`.
- RW dicocokkan berdasarkan `(kelurahanId, number)` — unik karena
  `@@unique([kelurahanId, number])`, sehingga RW 01 di Kelurahan A tidak
  pernah bertabrakan dengan RW 01 di Kelurahan B.
- Kelurahan **tidak** dibuat otomatis (mencegah data wilayah ganda); RW baru
  hanya dibuat di dalam kelurahan yang sudah terdaftar.
- `rt` hanya data domisili informasional dan **tidak** membatasi akses.

### Tracking Wilayah (Admin)

`src/lib/region-tracking.ts` menghitung jumlah akun pemantau, murid, guru, dan
sekolah per Kelurahan dan per RW dari satu database yang sama. Halaman
`/dashboard/admin/wilayah/tracking` menampilkan data tersebut dengan filter
Kelurahan, filter RW, dan pencarian nama wilayah.

### Cakupan Pemantauan: Domisili (utama) + Sekolah (fallback)

Akun RW dan KELURAHAN memantau murid/guru berdasarkan **domisili** — kolom
`rwId`/`kelurahanId` pada user. Lokasi sekolah hanya dipakai sebagai
cadangan bila domisili belum diisi, agar data lama tetap terpantau. Logikanya
ada di `regionScopeClause()` pada `src/lib/monitor-service.ts`:

| Peran     | Murid/guru yang terlihat |
| --------- | ------------------------ |
| RW        | berdomisili di RW tersebut; bila domisili kosong → sekolahnya di RW tersebut |
| KELURAHAN | berdomisili di kelurahan tersebut (semua RW di dalamnya); bila domisili kosong → sekolahnya di kelurahan tersebut |
| POLISI    | global (semua sekolah) |

Akun RW tidak pernah mendapat klausa lintas kelurahan, sehingga kebocoran data
antar wilayah nol. `src/lib/region-tracking.ts` memakai aturan yang sama
sehingga angka tracking Admin identik dengan yang dilihat akun wilayah.
Daftar murid pada halaman pemantauan menampilkan kolom **Domisili**
berformat `RT 04 • RW 01 • Kel. GUNUNG`.

## Larangan

- Jangan pernah memakai `schoolId` dari body/query untuk menentukan akses —
  selalu pakai scope dari session server.
- Jangan melewati `assertSameSchoolOrAdmin` / `canAccessContent` untuk
  data sensitif lintas user.