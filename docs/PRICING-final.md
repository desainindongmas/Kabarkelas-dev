# KabarKelas — Struktur Pricing Final

> Status: **REKOMENDASI** — menunggu persetujuan sebelum diimplementasikan.
> Terakhir direvisi: 2026-11-28
> Sumber data: demo `kabarkelas.desainindongmas.my.id` + analisis gap repo dev.

## 1. Keputusan utama

| Pertanyaan | Keputusan |
|---|---|
| Setup fee Rp1,5jt/unit one-time | **DIHAPUS** dari struktur tier. Diganti diskon tahunan. |
| Yayasan harus lebih murah dari ΣPro? | **Ya.** Diskon flat 20% dari total Pro per unit. |
| Minimum unit Yayasan | **3 unit aktif.** |
| QR pickup | **Add-on** (bukan core) — niche, bisa dijual terpisah |
| Fitur Islam (Tahfidz, boarding) | **Add-on / niche** — fondasi ada, tinggal aktivasi |
| Skala nilai fleksibel | **Fitur core** — daya tarik utama, semua sekolah butuh |
| Workload Yayasan | ~70% reuse Pro; tambahan: dashboard agregat, perbandingan unit, laporan rapat, data continuity, manajemen arahan. |

### Kenapa setup fee dihapus

- **Barrier psikologis**: "Rp1,5jt/unit setup" terbaca sebagai biaya tersembunyi, bukan investasi.
- **Bukan jasa, melainkan fitur**: integrasi data lintas jenjang adalah kemampuan software yang dibangun sekali — menagihnya per unit seolah-olah jasa konsultan.
- **Churn risk tahun 1**: yayasan tidak melihat ROI setup fee dalam 12 bulan pertama.
- **Diskon tahunan lebih persuasif**: "hemat tiap tahun" > "gratis tahun pertama".

---

## 2. Struktur produk

```
CORE (semua paket):
  Absensi, nilai, tugas, kuis, rapor, pengumuman, jadwal, impor data,
  skala nilai fleksibel, kurikulum fleksibel, mata pelajaran custom

ADD-ON (per sekolah, opsional):
  Tahfidz & hafalan        → niche Islam / pesantren
  Boarding school          → pesantren
  QR pickup                → kontrol akses fisik
  PPDB digital             → administrasi pendaftaran
  SPP digital              → keuangan & tagihan
  Portofolio prestasi      → ekstrakurikuler & lomba
  Perpustakaan             → literasi
  Inventaris & aset        → administrasi barang

PRO (upgrade dari Standard):
  EWS lengkap, analitik lintas semester, persetujuan rapor bertahap

YAYASAN (multi-unit):
  Dashboard agregat, perbandingan unit, arahan, laporan rapat,
  data continuity lintas jenjang
  + semua Pro di setiap unit + diskon 20%
```

---

## 3. Struktur harga final

### 3.1 Tier per sekolah (single-unit)

Harga **flat per tahun**, berdasarkan jumlah siswa:

| Siswa | Standard | Pro |
|---|---|---|
| ≤ 200 | Rp3.500.000 | Rp5.500.000 |
| ≤ 500 | Rp5.500.000 | Rp8.500.000 |
| ≤ 1.000 | Rp8.500.000 | Rp13.500.000 |
| ≤ 2.000 | Rp14.000.000 | Rp22.000.000 |
| > 2.000 | Penawaran khusus | Penawaran khusus |

**Fitur inti final (semua paket, tidak bisa dihapus):**
- Absensi & kehadiran
- Nilai, tugas, kuis, rapor
- Pengumuman & jadwal
- Impor data massal
- **Skala nilai fleksibel** — admin set sendiri: angka 0–100, huruf A/B/C, huruf A/B+/B, IPK 0–4, skala 1–4, atau kustom. Berlaku per mata pelajaran atau global.
- **Kurikulum fleksibel** — K13, Merdeka, PKBM, pesantren, atau kurikulum custom sekolah.
- **Template rapor fleksibel** — digital, PDF, cetak; format menyesuaikan kurikulum & skala nilai yang dipilih.
- **Mata pelajaran custom** — sekolah tambah mapel sendiri: Tahfidz, Fiqh, Akidah, Coding, Desain, dll.
- **Kriteria kelulusan custom** — sekolah tentukan sendiri: kehadiran ≥80%, nilai ≥70, hafalan ≥5 juz, dll.
- **Multi-bahasa** — Indonesia, Arab (untuk pesantren), Inggris.
- **Notifikasi multi-channel** — WhatsApp, email, SMS, push notification.

### 3.2 Add-on (opsional, per sekolah)

| Add-on | Target | Estimasi harga/th |
|---|---|---|
| **Tahfidz & hafalan** | Sekolah Islam / pesantren | Rp500rb–1jt |
| **Boarding school** | Pondok pesantren | Rp1–2jt |
| **QR pickup** | Semua sekolah | Rp500rb–1jt |
| **PPDB digital** | Semua sekolah | Rp1–2jt |
| **SPP digital** | Semua sekolah | Rp1–2jt |
| **Portofolio prestasi** | Sekolah ekskul/lomba | Rp500rb–1jt |
| **Perpustakaan** | Sekolah dengan perpustakaan | Rp500rb–1jt |
| **Inventaris & aset** | Sekolah besar | Rp500rb–1jt |

*Catatan: harga add-on bisa flat atau proporsional ke jumlah siswa — final menunggu validasi pasar.*

### 3.3 Tier Yayasan (multi-unit)

```
YAYASAN = Σ (Pro per unit) × 0.80
          Min 3 unit aktif
          Termasuk: dashboard agregat, perbandingan unit, laporan rapat,
                    data continuity lintas jenjang, manajemen arahan (phase 2)
          Add-on tetap tersedia per unit (tidak termasuk diskon)
```

- Diskon **flat 20%** terhadap total Pro semua unit.
- Minimum **3 unit**.
- Add-on **tidak** dapat diskon yayasan — tetap harga normal per unit.

### 3.4 Perbandingan "worth it"

| Skenario | 3×Pro terpisah | Yayasan (diskon 20%) | Hemat |
|---|---|---|---|
| 3 sekolah @300 siswa | 3 × Rp5,5jt = Rp16,5jt | Rp13,2jt | **Rp3,3jt/th** |
| 5 sekolah @500 siswa | 5 × Rp8,5jt = Rp42,5jt | Rp34jt | **Rp8,5jt/th** |
| 4 sekolah @1.000 siswa | 4 × Rp13,5jt = Rp54jt | Rp43,2jt | **Rp10,8jt/th** |

Nilai tambah Yayasan di luar diskon:
- Dashboard agregat lintas unit
- Perbandingan performa antar sekolah
- Data siswa nyambung saat naik jenjang (TK→SD→SMP→SMA)
- Laporan rapat yayasan otomatis

---

## 4. Kalkulator (untuk landing page / sales)

Input:
- `n` = jumlah unit sekolah
- `s_i` = jumlah siswa per unit
- `addons_i` = daftar add-on per unit

Output:
- `standard_i` = harga Standard unit i
- `pro_i` = harga Pro unit i
- `yayasan_annual` = `Σ pro_i × 0.80` jika `n ≥ 3`, else `null`
- `total` = `yayasan_annual + Σ addon_i` (jika yayasan) atau `Σ (plan_i + addon_i)`

Contoh implementasi (pseudo):

```js
const TIERS = [
  {max:200,  std:3.5e6,  pro:5.5e6},
  {max:500,  std:5.5e6,  pro:8.5e6},
  {max:1000, std:8.5e6,  pro:13.5e6},
  {max:2000, std:14e6,   pro:22e6},
];

const ADDONS = {
  tahfidz:        {min:500e3, max:1e6},
  boarding:       {min:1e6,   max:2e6},
  qr_pickup:      {min:500e3, max:1e6},
  ppdb:           {min:1e6,   max:2e6},
  spp:            {min:1e6,   max:2e6},
  portfolio:      {min:500e3, max:1e6},
  library:        {min:500e3, max:1e6},
  inventory:      {min:500e3, max:1e6},
};

function priceFor(students, plan){
  const t = TIERS.find(x => students <= x.max);
  if(!t) return null;
  return plan === "pro" ? t.pro : t.std;
}

function yayasanAnnual(units){
  if(units.length < 3) return null;
  const sumPro = units.reduce((a,s)=>a+(priceFor(s,"pro")||0),0);
  return Math.round(sumPro * 0.80);
}
```

---

## 5. Workload implementasi

### 5.1 Core (semua paket)

| Komponen | Status | Effort |
|---|---|---|
| Skala nilai fleksibel | **Belum ada** — perlu `grading_scales` table + UI setting + integrasi ke penilaian/rapor | 2–3 minggu |
| Kurikulum fleksibel | **Belum ada** — perlu `curriculums` table + template rapor per kurikulum | 2–3 minggu |
| Template rapor fleksibel | **Belum ada** — perlu `report_templates` table + renderer digital/PDF/cetak | 3–4 minggu |
| Mata pelajaran custom | **Belum ada** — perlu `subjects` CRUD + mapping ke kelas | 1 minggu |
| Kriteria kelulusan custom | **Belum ada** — perlu `graduation_rules` table | 1 minggu |
| Multi-bahasa | **Belum ada** — perlu i18n framework + terjemahan | 2–3 minggu |
| Notifikasi multi-channel | **Belum ada** — perlu integrasi WA/email/SMS provider | 2–3 minggu |

### 5.2 Add-on

| Add-on | Effort | Prioritas |
|---|---|---|
| Tahfidz & hafalan | 3–4 minggu | P1 — niche Islam, high value |
| Boarding school | 4–6 minggu | P2 — niche pesantren |
| QR pickup | 2–3 minggu | P1 — add-on universal |
| PPDB digital | 3–4 minggu | P1 — revenue driver |
| SPP digital | 3–4 minggu | P1 — revenue driver |
| Portofolio prestasi | 2–3 minggu | P2 |
| Perpustakaan | 3–4 minggu | P2 |
| Inventaris & aset | 3–4 minggu | P2 |

### 5.3 Yayasan

| Komponen | Effort | Prioritas |
|---|---|---|
| Dashboard agregat lintas unit | 2–3 minggu | **P0** |
| Perbandingan unit | 1 minggu | **P0** |
| Data continuity siswa | 4–6 minggu | **P0** |
| Laporan rapat gabungan | 1 minggu | P1 |
| Manajemen arahan & kebutuhan | 3–4 minggu | P2 |

---

## 6. Yang perlu diubah di sistem

1. **Database**: 
   - `tenants.plan` → `standard|pro|foundation`
   - `tenants.addons` → array of add-on keys
   - `grading_scales` table (id, school_id, name, type, config)
   - `subjects` table (custom subjects per school)
   - `curriculums` table (K13, Merdeka, PKBM, custom)
   - `foundation_units` mapping
2. **Billing logic**: hitung diskon 20% untuk `plan=foundation`; add-on terpisah per unit.
3. **UI**: halaman pricing menampilkan CORE + ADD-ON + PRO + YAYASAN; setting skala nilai di admin.
4. **Demo**: update `kabarkelas.desainindongmas.my.id` agar mencerminkan struktur baru.
5. **Dokumen ini**: acuan untuk sales & onboarding.

---

## 7. Pertanyaan terbuka

- [ ] Diskon 20% flat vs tangga (10/15/20%) — mana yang lebih mudah dijelaskan?
- [ ] Minimum 3 unit Yayasan — setuju, atau 2 unit cukup untuk pilot?
- [ ] Add-on pricing: flat per sekolah atau proporsional ke siswa?
- [ ] Apakah add-on bisa dibeli per semester, atau hanya tahunan?
- [ ] Skala nilai: apakah perlu preset (A/B/C, A/B+/B, IPK, 1–4) atau full custom?
- [ ] Fitur Islam: apakah Tahfidz jadi add-on berbayar atau core untuk sekolah Islam?
- [ ] QR pickup: apakah perlu integrasi hardware (scanner) atau cukup kamera HP?

---

*Dokumen ini menggantikan analisis pricing sementara. Semua angka adalah rekomendasi — final menunggu approval.*
