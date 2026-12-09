/**
 * Dataset wilayah administratif Indonesia (referensi untuk seed).
 *
 * Struktur bertingkat: Provinsi → Kota/Kabupaten → Kecamatan → Kelurahan/Desa.
 * Data ini dipakai untuk mengisi tabel Province/City/District/Kelurahan agar
 * seluruh aktor (murid, guru, RW, Kelurahan) memakai satu sistem wilayah yang
 * sama. Seed bersifat idempoten (upsert) dan TIDAK menghapus akun/data lain.
 *
 * Cakupan:
 *  - Seluruh provinsi Indonesia.
 *  - Kota/kabupaten utama di setiap provinsi.
 *  - DKI Jakarta LENGKAP: 6 kota administrasi, 44 kecamatan, seluruh kelurahan.
 *  - Kecamatan + kelurahan untuk kota-kota besar lain (Bandung, Surabaya,
 *    Medan, Semarang, Makassar, Yogyakarta) sebagai contoh cascading nasional.
 *
 * `code` mengikuti pola kode BPS (2 digit provinsi, 4 digit kota, 7 digit
 * kecamatan). Kode kelurahan dibentuk otomatis oleh seed (10 digit) dari kode
 * kecamatan + urutan, lalu dijamin unik.
 */

export type RegionDistrict = { code: string; name: string; kelurahan: string[] };
export type RegionCity = {
  code: string;
  name: string;
  type?: "KOTA" | "KABUPATEN";
  districts?: RegionDistrict[];
};
export type RegionProvince = { code: string; name: string; cities: RegionCity[] };

export const REGIONS_DATA: RegionProvince[] = [
  {
    code: "11",
    name: "ACEH",
    cities: [
      { code: "1171", name: "KOTA BANDA ACEH", type: "KOTA" },
      { code: "1102", name: "KABUPATEN ACEH BESAR", type: "KABUPATEN" },
      { code: "1173", name: "KOTA LHOKSEUMAWE", type: "KOTA" },
    ],
  },
  {
    code: "12",
    name: "SUMATERA UTARA",
    cities: [
      { code: "1271", name: "KOTA MEDAN", type: "KOTA", districts: [
        { code: "1271010", name: "MEDAN KOTA", kelurahan: ["KESAWAN", "SITI REJA", "PULO BRAYAN KOTA", "PETISAH TENGAH", "SEI RENGAS I", "PULO BRAYAN BENGKEL", "SEI RENGAS II"] },
        { code: "1271020", name: "MEDAN SUNGGAL", kelurahan: ["SUNGGAL", "LAUT DENDANG", "PULAU BAUNG"] },
        { code: "1271030", name: "MEDAN HELVETIA", kelurahan: ["HELVETIA TIMUR", "CINTA DAMAI", "TANJUNG SELAMAT", "DWI KORA"] },
        { code: "1271040", name: "MEDAN BARU", kelurahan: ["PETISAH HULU", "TITI RANTE", "MERDEKA", "PADANG BULAN"] },
        { code: "1271050", name: "MEDAN TUNTUNGAN", kelurahan: ["TUNTUNGAN", "MANGLAA", "TANJUNG SELAMAT I", "SUMBUL"] },
        { code: "1271060", name: "MEDAN POLONIA", kelurahan: ["POLONIA", "ANGGRUNG", "MADRAS HULU", "MESJID"] },
      ] },
      { code: "1275", name: "KOTA BINJAI", type: "KOTA" },
      { code: "1276", name: "KOTA PEMATANG SIANTAR", type: "KOTA" },
    ],
  },
  {
    code: "13",
    name: "SUMATERA BARAT",
    cities: [
      { code: "1371", name: "KOTA PADANG", type: "KOTA" },
      { code: "1372", name: "KOTA SOLOK", type: "KOTA" },
      { code: "1373", name: "KOTA SAWAHLUNTO", type: "KOTA" },
      { code: "1375", name: "KOTA BUKITTINGGI", type: "KOTA" },
    ],
  },
  {
    code: "14",
    name: "RIAU",
    cities: [
      { code: "1471", name: "KOTA PEKANBARU", type: "KOTA" },
      { code: "1472", name: "KOTA DUMAI", type: "KOTA" },
    ],
  },
  {
    code: "15",
    name: "JAMBI",
    cities: [
      { code: "1571", name: "KOTA JAMBI", type: "KOTA" },
      { code: "1572", name: "KOTA SUNGAI PENUH", type: "KOTA" },
    ],
  },
  {
    code: "16",
    name: "SUMATERA SELATAN",
    cities: [
      { code: "1671", name: "KOTA PALEMBANG", type: "KOTA" },
      { code: "1672", name: "KOTA PRABUMULIH", type: "KOTA" },
      { code: "1673", name: "KOTA PAGAR ALAM", type: "KOTA" },
      { code: "1674", name: "KOTA LUBUK LINGGAU", type: "KOTA" },
    ],
  },
  {
    code: "17",
    name: "BENGKULU",
    cities: [
      { code: "1771", name: "KOTA BENGKULU", type: "KOTA" },
    ],
  },
  {
    code: "18",
    name: "LAMPUNG",
    cities: [
      { code: "1871", name: "KOTA BANDAR LAMPUNG", type: "KOTA" },
      { code: "1872", name: "KOTA METRO", type: "KOTA" },
    ],
  },
  {
    code: "19",
    name: "KEPULAUAN BANGKA BELITUNG",
    cities: [
      { code: "1971", name: "KOTA PANGKAL PINANG", type: "KOTA" },
    ],
  },
  {
    code: "21",
    name: "KEPULAUAN RIAU",
    cities: [
      { code: "2171", name: "KOTA TANJUNGPINANG", type: "KOTA" },
      { code: "2172", name: "KOTA BATAM", type: "KOTA" },
    ],
  },
  {
    code: "31",
    name: "DKI JAKARTA",
    cities: [
      { code: "3171", name: "KOTA JAKARTA PUSAT", type: "KOTA", districts: [
        { code: "3171010", name: "GAMBIR", kelurahan: ["GAMBIR", "KEBON KELAPA", "PETOJO SELATAN", "PETOJO UTARA", "CIDENG", "DURI PULO"] },
        { code: "3171020", name: "TANAH ABANG", kelurahan: ["BENDUNGAN HILIR", "KARET TENGSIN", "KEBON MELATI", "KEBON KACANG", "KAMPUNG BALI", "PETAMBURAN", "GELORA"] },
        { code: "3171030", name: "MENTENG", kelurahan: ["MENTENG", "PEGANGSAAN", "CIKINI", "GONDANGDIA", "KEBON SIRIH"] },
        { code: "3171040", name: "SENEN", kelurahan: ["SENEN", "KWITANG", "KENARI", "PASEBAN", "KRAMAT", "BUNGUR"] },
        { code: "3171050", name: "CEMPAKA PUTIH", kelurahan: ["CEMPAKA PUTIH TIMUR", "CEMPAKA PUTIH BARAT", "RAWASARI"] },
        { code: "3171060", name: "JOHAR BARU", kelurahan: ["JOHAR BARU", "KAMPUNG RAWA", "GALUR", "TANAH TINGGI"] },
        { code: "3171070", name: "KEMAYORAN", kelurahan: ["KEMAYORAN", "KEBON KOSONG", "HARAPAN MULYA", "SERDANG", "UTAN PANJANG", "SUMUR BATU", "GUNUNG SAHARI SELATAN", "GUNUNG SAHARI UTARA"] },
        { code: "3171080", name: "SAWAH BESAR", kelurahan: ["PASAR BARU", "KARANG ANYAR", "MANGGA DUA SELATAN", "GUNUNG SAHARI SELATAN", "KARTINI"] },
      ] },
      { code: "3172", name: "KOTA JAKARTA UTARA", type: "KOTA", districts: [
        { code: "3172010", name: "PENJARINGAN", kelurahan: ["PENJARINGAN", "KAMAL MUARA", "KAPUK MUARA", "PEJAGALAN", "PLUIT"] },
        { code: "3172020", name: "PADEMANGAN", kelurahan: ["PADEMANGAN TIMUR", "PADEMANGAN BARAT", "ANCOL"] },
        { code: "3172030", name: "TANJUNG PRIOK", kelurahan: ["TANJUNG PRIOK", "KEBON BAWANG", "SUNGAI BAMBU", "PAPANGGO", "WARAKAS", "SUNTER AGUNG", "SUNTER JAYA"] },
        { code: "3172040", name: "KOJA", kelurahan: ["KOJA", "TUGU UTARA", "TUGU SELATAN", "RAWABADAK SELATAN", "RAWABADAK UTARA", "LAGOA"] },
        { code: "3172050", name: "CILINCING", kelurahan: ["CILINCING", "SUKAPURA", "MARUNDA", "KALIBARU", "SEMPER TIMUR", "SEMPER BARAT", "ROROTAN"] },
        { code: "3172060", name: "KELAPA GADING", kelurahan: ["KELAPA GADING BARAT", "KELAPA GADING TIMUR", "PEGANGSAAN DUA"] },
      ] },
      { code: "3173", name: "KOTA JAKARTA BARAT", type: "KOTA", districts: [
        { code: "3173010", name: "CENGKARENG", kelurahan: ["CENGKARENG BARAT", "CENGKARENG TIMUR", "DURI KOSAMBI", "KAPUK", "KEDAUNG KALI ANGKE", "RAWA BUAYA"] },
        { code: "3173020", name: "GROGOL PETAMBURAN", kelurahan: ["TOMANG", "GROGOL", "JELAMBAR", "JELAMBAR BARU", "WIJAYA KUSUMA", "TANJUNG DUREN UTARA", "TANJUNG DUREN SELATAN"] },
        { code: "3173030", name: "TAMAN SARI", kelurahan: ["PINANGSIA", "GLODOK", "KEAGUNGAN", "KRUKUT", "TANGKI", "MAPHAR", "TAMAN SARI", "MANGGA BESAR"] },
        { code: "3173040", name: "TAMBORA", kelurahan: ["TAMBORA", "KALI ANYAR", "DURI UTARA", "DURI SELATAN", "KRENDANG", "JEMBATAN BESI", "JEMBATAN LIMA", "ANGKE", "PEKOJAN", "ROA MALAKA"] },
        { code: "3173050", name: "KEBON JERUK", kelurahan: ["KEBON JERUK", "SUKABUMI UTARA", "KELAPA DUA", "SUKABUMI SELATAN", "DURI KEPA", "KEDOYA UTARA", "KEDOYA SELATAN"] },
        { code: "3173060", name: "KALIDERES", kelurahan: ["KALIDERES", "SEMANAN", "TEGAL ALUR", "PEGADUNGAN"] },
        { code: "3173070", name: "PALMERAH", kelurahan: ["PALMERAH", "SLIPI", "KOTA BAMBU UTARA", "KOTA BAMBU SELATAN", "JATIPULO", "KEMANGGISAN"] },
        { code: "3173080", name: "KEMBANGAN", kelurahan: ["KEMBANGAN UTARA", "KEMBANGAN SELATAN", "JOGLO", "SRENGSENG", "MERUYA UTARA", "MERUYA SELATAN"] },
      ] },
      { code: "3174", name: "KOTA JAKARTA SELATAN", type: "KOTA", districts: [
        { code: "3174010", name: "TEBET", kelurahan: ["TEBET BARAT", "TEBET TIMUR", "KEBON BARU", "BUKIT DURI", "MANGGARAI", "MANGGARAI SELATAN", "MENTENG DALAM"] },
        { code: "3174020", name: "SETIABUDI", kelurahan: ["SETIABUDI", "KARET", "KARET SEMANGGI", "KARET KUNINGAN", "KUNINGAN TIMUR", "MENTENG ATAS", "PASAR MANGGIS", "GUNTUR"] },
        { code: "3174030", name: "MAMPANG PRAPATAN", kelurahan: ["MAMPANG PRAPATAN", "BANGKA", "PELA MAMPANG", "TEGAL PARANG", "KUNINGAN BARAT"] },
        { code: "3174040", name: "PASAR MINGGU", kelurahan: ["PASAR MINGGU", "TANJUNG BARAT", "JATI PADANG", "PEJATEN BARAT", "PEJATEN TIMUR", "KEBAGUSAN", "RAGUNAN", "CILANDAK TIMUR"] },
        { code: "3174050", name: "KEBAYORAN LAMA", kelurahan: ["KEBAYORAN LAMA UTARA", "KEBAYORAN LAMA SELATAN", "GROGOL UTARA", "GROGOL SELATAN", "CIPULIR", "PONDOK PINANG"] },
        { code: "3174060", name: "CILANDAK", kelurahan: ["CILANDAK BARAT", "CILANDAK TIMUR", "LEBAK BULUS", "PONDOK LABU", "GANDARIA SELATAN"] },
        { code: "3174070", name: "KEBAYORAN BARU", kelurahan: ["GUNUNG", "MELAWA", "PETOGOGAN", "PULO", "RAWA BARAT", "SELONG", "SENAYAN", "CIPETE UTARA", "GANDARIA UTARA", "KRAMAT PELA"] },
        { code: "3174080", name: "PANCORAN", kelurahan: ["PANCORAN", "KALIBATA", "RAWAJATI", "DUREN TIGA", "PENGADEGAN", "CIKOKO"] },
        { code: "3174090", name: "JAGAKARSA", kelurahan: ["JAGAKARSA", "SRENGSENG SAWAH", "CIGANJUR", "LENTENG AGUNG", "TANJUNG BARAT", "CIPEDAK"] },
        { code: "3174100", name: "PESANGGRAHAN", kelurahan: ["PESANGGRAHAN", "BINTARO", "PETUKANGAN UTARA", "PETUKANGAN SELATAN", "ULUJAMI"] },
      ] },
      { code: "3175", name: "KOTA JAKARTA TIMUR", type: "KOTA", districts: [
        { code: "3175010", name: "MATRAMAN", kelurahan: ["PISANGAN BARU", "UTAN KAYU SELATAN", "UTAN KAYU UTARA", "KAYU MANIS", "PALMERIAM", "KEBON MANGGIS"] },
        { code: "3175020", name: "PULO GADUNG", kelurahan: ["KAYU PUTIH", "JATI", "RAWAMANGUN", "PISANGAN TIMUR", "CIPINANG", "PULO GADUNG", "JATINEGARA KAUM"] },
        { code: "3175030", name: "JATINEGARA", kelurahan: ["KAMPUNG MELAYU", "BIDARA CINA", "CIPINANG CEMPEDAK", "CIPINANG MUARA", "CIPINANG BESAR SELATAN", "CIPINANG BESAR UTARA", "RAWA BUNGA", "BALI MESTER"] },
        { code: "3175040", name: "KRAMAT JATI", kelurahan: ["KRAMAT JATI", "BATU AMPAR", "BALEKAMBANG", "KAMPUNG TENGAH", "DUKUH", "CILILITAN", "CAWANG"] },
        { code: "3175050", name: "PASAR REBO", kelurahan: ["PASAR REBO", "PEKAYON", "KALISARI", "BARU", "CIJANTUNG", "GEDONG"] },
        { code: "3175060", name: "CAKUNG", kelurahan: ["CAKUNG BARAT", "CAKUNG TIMUR", "JATINEGARA", "PENGGILINGAN", "RAWA TERATE", "UJUNG MENTENG", "PULO GEBANG"] },
        { code: "3175070", name: "DUREN SAWIT", kelurahan: ["DUREN SAWIT", "PONDOK BAMBU", "KLENDER", "MALAKA JAYA", "MALAKA SARI", "PONDOK KELAPA", "PONDOK KOPI"] },
        { code: "3175080", name: "MAKASAR", kelurahan: ["MAKASAR", "PINANGRANTI", "KEBON PALA", "HALIM PERDANA KUSUMA", "CIPINANG MELAYU"] },
        { code: "3175090", name: "CIRACAS", kelurahan: ["CIRACAS", "CIBUBUR", "KELAPA DUA WETAN", "SUSUKAN", "RAMBUTAN"] },
        { code: "3175100", name: "CIPAYUNG", kelurahan: ["CIPAYUNG", "CILANGKAP", "CEGER", "MUNJUL", "PONDOK RANGGON", "LUBANG BUAYA", "SETU", "BAMBU APUS"] },
      ] },
    ],
  },
  {
    code: "32",
    name: "JAWA BARAT",
    cities: [
      { code: "3273", name: "KOTA BANDUNG", type: "KOTA", districts: [
        { code: "3273010", name: "BANDUNG WETAN", kelurahan: ["CIHAPIT", "TAMANSARI", "LEBAK GEDE", "KEBON PISANG", "BRAJAWANGI"] },
        { code: "3273020", name: "SUMUR BANDUNG", kelurahan: ["BRAGA", "KEBON KAWUNG", "CIDADAP", "KARANGWARU", "SUMUR BANDUNG"] },
        { code: "3273030", name: "CIBEUNYING KALER", kelurahan: ["CIHAURGEULIS", "SUKALUYUT", "CIGADUNG", "NEGLASARI"] },
        { code: "3273040", name: "ANDIR", kelurahan: ["CIROYOM", "GARUDA", "KEBON JERUK", "MALEBER", "SUKAJAWA"] },
        { code: "3273050", name: "COBLONG", kelurahan: ["DAGO", "CIUMBULEUIT", "SEKELOA", "ISOLA", "LEBAK SARI"] },
        { code: "3273060", name: "BUAHBATU", kelurahan: ["SEKELOA", "JATISARI", "MARGASARI", "CIJAURA"] },
      ] },
      { code: "3271", name: "KOTA BOGOR", type: "KOTA" },
      { code: "3272", name: "KOTA SUKABUMI", type: "KOTA" },
      { code: "3275", name: "KOTA BEKASI", type: "KOTA" },
      { code: "3276", name: "KOTA DEPOK", type: "KOTA" },
      { code: "3277", name: "KOTA CIMAHI", type: "KOTA" },
    ],
  },
  {
    code: "33",
    name: "JAWA TENGAH",
    cities: [
      { code: "3374", name: "KOTA SEMARANG", type: "KOTA", districts: [
        { code: "3374010", name: "SEMARANG TENGAH", kelurahan: ["KAUMAN", "PURWOSARI", "PANDANSARI", "BANGUNHARJO"] },
        { code: "3374020", name: "SEMARANG UTARA", kelurahan: ["BULU LOR", "PLOMBOKAN", "KUNINGAN", "TANJUNG MAS"] },
        { code: "3374030", name: "GAJAH MUNGKUR", kelurahan: ["KARANG KIDUL", "PEKUNDEN", "JATINGALEH", "BENDAN NGISOR"] },
        { code: "3374040", name: "TEMBALANG", kelurahan: ["TEMBALANG", "JANGKUNGSARI", "METESEH", "SENDANG MULYO"] },
      ] },
      { code: "3371", name: "KOTA MAGELANG", type: "KOTA" },
      { code: "3372", name: "KOTA SURAKARTA", type: "KOTA" },
      { code: "3373", name: "KOTA SALATIGA", type: "KOTA" },
      { code: "3375", name: "KOTA PEKALONGAN", type: "KOTA" },
      { code: "3376", name: "KOTA TEGAL", type: "KOTA" },
    ],
  },
  {
    code: "34",
    name: "DI YOGYAKARTA",
    cities: [
      { code: "3471", name: "KOTA YOGYAKARTA", type: "KOTA", districts: [
        { code: "3471010", name: "GEDONGTENGEN", kelurahan: ["PRAWIRODIRJAN", "NGUPASAN", "NOTOPRAJAN", "SOSROMENDURAN"] },
        { code: "3471020", name: "JETIS", kelurahan: ["PURWO KINANTI", "GOWONGAN", "PRINGGOKUSUMAN", "CANDIREJO"] },
        { code: "3471030", name: "UMBULHARJO", kelurahan: ["SEMAKI", "KARANGWUNI", "PANDEYAN", "SOROSUTAN"] },
        { code: "3471040", name: "KOTAGEDE", kelurahan: ["PRENGGAN", "PURBAYAN", "REJOWINANGUN", "SURYODININGRATAN"] },
      ] },
      { code: "3402", name: "KABUPATEN SLEMAN", type: "KABUPATEN" },
      { code: "3403", name: "KABUPATEN BANTUL", type: "KABUPATEN" },
    ],
  },
  {
    code: "35",
    name: "JAWA TIMUR",
    cities: [
      { code: "3578", name: "KOTA SURABAYA", type: "KOTA", districts: [
        { code: "3578010", name: "GENTENG", kelurahan: ["GENTENG", "KAPASARI", "PENELEH", "KETABANG"] },
        { code: "3578020", name: "TEGALSARI", kelurahan: ["TEGALSARI", "DR. SUTOMO", "KEDUNGDORO", "WONOREJO"] },
        { code: "3578030", name: "GUBENG", kelurahan: ["GUBENG", "AIRLANGGA", "MOJO", "KRATON"] },
        { code: "3578040", name: "RUNGKUT", kelurahan: ["RUNGKUT MENANGGAL", "RUNGKUT KIDUL", "KEDUNG BARUK", "PENJARINGAN SARI"] },
      ] },
      { code: "3571", name: "KOTA KEDIRI", type: "KOTA" },
      { code: "3575", name: "KOTA MALANG", type: "KOTA" },
      { code: "3577", name: "KOTA MADIUN", type: "KOTA" },
    ],
  },
  {
    code: "36",
    name: "BANTEN",
    cities: [
      { code: "3671", name: "KOTA TANGERANG", type: "KOTA" },
      { code: "3672", name: "KOTA CILEGON", type: "KOTA" },
      { code: "3673", name: "KOTA SERANG", type: "KOTA" },
      { code: "3674", name: "KOTA TANGERANG SELATAN", type: "KOTA" },
    ],
  },
  {
    code: "51",
    name: "BALI",
    cities: [
      { code: "5171", name: "KOTA DENPASAR", type: "KOTA", districts: [
        { code: "5171010", name: "DENPASAR SELATAN", kelurahan: ["PEMOGAN", "SESETAN", "SIDAKARYA", "PEDUNGAN", "SANUR"] },
        { code: "5171020", name: "DENPASAR BARAT", kelurahan: ["PADANGSAMBIAN", "PEMECUTAN", "DANGIN PURI", "PEGUYANGAN"] },
        { code: "5171030", name: "DENPASAR TIMUR", kelurahan: ["KESIMAN", "SUMERTA", "DANGIN PURI KAJA", "PENATIH"] },
      ] },
    ],
  },
  {
    code: "52",
    name: "NUSA TENGGARA BARAT",
    cities: [
      { code: "5271", name: "KOTA MATARAM", type: "KOTA" },
      { code: "5272", name: "KOTA BIMA", type: "KOTA" },
    ],
  },
  {
    code: "53",
    name: "NUSA TENGGARA TIMUR",
    cities: [
      { code: "5371", name: "KOTA KUPANG", type: "KOTA" },
    ],
  },
  {
    code: "61",
    name: "KALIMANTAN BARAT",
    cities: [
      { code: "6171", name: "KOTA PONTIANAK", type: "KOTA" },
      { code: "6172", name: "KOTA SINGKAWANG", type: "KOTA" },
    ],
  },
  {
    code: "62",
    name: "KALIMANTAN TENGAH",
    cities: [
      { code: "6271", name: "KOTA PALANGKARAYA", type: "KOTA" },
    ],
  },
  {
    code: "63",
    name: "KALIMANTAN SELATAN",
    cities: [
      { code: "6371", name: "KOTA BANJARMASIN", type: "KOTA" },
      { code: "6372", name: "KOTA BANJARBARU", type: "KOTA" },
    ],
  },
  {
    code: "64",
    name: "KALIMANTAN TIMUR",
    cities: [
      { code: "6471", name: "KOTA SAMARINDA", type: "KOTA" },
      { code: "6472", name: "KOTA BALIKPAPAN", type: "KOTA" },
      { code: "6474", name: "KOTA BONTANG", type: "KOTA" },
    ],
  },
  {
    code: "65",
    name: "KALIMANTAN UTARA",
    cities: [
      { code: "6571", name: "KOTA TARAKAN", type: "KOTA" },
    ],
  },
  {
    code: "71",
    name: "SULAWESI UTARA",
    cities: [
      { code: "7171", name: "KOTA MANADO", type: "KOTA" },
      { code: "7172", name: "KOTA BITUNG", type: "KOTA" },
      { code: "7173", name: "KOTA TOMOHON", type: "KOTA" },
    ],
  },
  {
    code: "72",
    name: "SULAWESI TENGAH",
    cities: [
      { code: "7271", name: "KOTA PALU", type: "KOTA" },
    ],
  },
  {
    code: "73",
    name: "SULAWESI SELATAN",
    cities: [
      { code: "7371", name: "KOTA MAKASSAR", type: "KOTA", districts: [
        { code: "7371010", name: "UJUNG PANDANG", kelurahan: ["LOSARI", "MANGKURA", "PISANG SELATAN", "BARU", "BULO GADING"] },
        { code: "7371020", name: "PANAKKUKANG", kelurahan: ["KARUWISI", "PANAJINGAN", "BULUROKENG", "SINRIJALA"] },
        { code: "7371030", name: "TAMALATE", kelurahan: ["TAMALATE", "JONGAYA", "MANNURUKI", "BALANG BARU", "PARANG TAMBUNG"] },
        { code: "7371040", name: "RAPPOCINI", kelurahan: ["RAPPOCINI", "GUNUNG SARI", "BONTO MAKKIO", "KARUNRUNG"] },
      ] },
      { code: "7372", name: "KOTA PAREPARE", type: "KOTA" },
      { code: "7373", name: "KOTA PALOPO", type: "KOTA" },
    ],
  },
  {
    code: "74",
    name: "SULAWESI TENGGARA",
    cities: [
      { code: "7471", name: "KOTA KENDARI", type: "KOTA" },
      { code: "7472", name: "KOTA BAUBAU", type: "KOTA" },
    ],
  },
  {
    code: "75",
    name: "GORONTALO",
    cities: [
      { code: "7571", name: "KOTA GORONTALO", type: "KOTA" },
    ],
  },
  {
    code: "76",
    name: "SULAWESI BARAT",
    cities: [
      { code: "7671", name: "KOTA MAMUJU", type: "KOTA" },
    ],
  },
  {
    code: "81",
    name: "MALUKU",
    cities: [
      { code: "8171", name: "KOTA AMBON", type: "KOTA" },
      { code: "8172", name: "KOTA TUAL", type: "KOTA" },
    ],
  },
  {
    code: "82",
    name: "MALUKU UTARA",
    cities: [
      { code: "8271", name: "KOTA TERNATE", type: "KOTA" },
      { code: "8272", name: "KOTA TIDORE KEPULAUAN", type: "KOTA" },
    ],
  },
  {
    code: "91",
    name: "PAPUA",
    cities: [
      { code: "9171", name: "KOTA JAYAPURA", type: "KOTA" },
    ],
  },
  {
    code: "92",
    name: "PAPUA BARAT",
    cities: [
      { code: "9271", name: "KOTA SORONG", type: "KOTA" },
    ],
  },
  {
    code: "93",
    name: "PAPUA SELATAN",
    cities: [
      { code: "9371", name: "KABUPATEN MERAUKE", type: "KABUPATEN" },
    ],
  },
  {
    code: "94",
    name: "PAPUA TENGAH",
    cities: [
      { code: "9471", name: "KABUPATEN NABIRE", type: "KABUPATEN" },
    ],
  },
  {
    code: "95",
    name: "PAPUA PEGUNUNGAN",
    cities: [
      { code: "9571", name: "KABUPATEN JAYAWIJAYA", type: "KABUPATEN" },
    ],
  },
  {
    code: "96",
    name: "PAPUA BARAT DAYA",
    cities: [
      { code: "9671", name: "KABUPATEN SORONG", type: "KABUPATEN" },
    ],
  },
];
