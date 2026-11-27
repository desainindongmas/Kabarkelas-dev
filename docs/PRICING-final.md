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
| Workload Yayasan | ~70% reuse Pro; tambahan: dashboard agregat, perbandingan unit, laporan rapat, data continuity, manajemen arahan. |

### Kenapa setup fee dihapus

- **Barrier psikologis**: "Rp1,5jt/unit setup" terbaca sebagai biaya tersembunyi, bukan investasi.
- **Bukan jasa, melainkan fitur**: integrasi data lintas jenjang adalah kemampuan software yang dibangun sekali — menagihnya per unit seolah-olah jasa konsultan.
- **Churn risk tahun 1**: yayasan tidak melihat ROI setup fee dalam 12 bulan pertama.
- **Diskon tahunan lebih persuasif**: "hemat tiap tahun" > "gratis tahun pertama".

---

## 2. Struktur harga final

### 2.1 Tier per sekolah (single-unit)

Harga **flat per tahun**, berdasarkan jumlah siswa:

| Siswa | Standard | Pro |
|---|---|---|
| ≤ 200 | Rp3.500.000 | Rp5.500.000 |
| ≤ 500 | Rp5.500.000 | Rp8.500.000 |
| ≤ 1.000 | Rp8.500.000 | Rp13.500.000 |
| ≤ 2.000 | Rp14.000.000 | Rp22.000.000 |
| > 2.000 | Penawaran khusus | Penawaran khusus |

- **Standard**: absensi, nilai, tugas, rapor, administrasi harian. Cukup untuk sekolah yang tidak butuh EWS/pemantauan.
- **Pro**: seluruh Standard + EWS (early warning system), analisis lintas semester, pemantauan tindak lanjut, dashboard pengembangan.

### 2.2 Tier Yayasan (multi-unit)

```
YAYASAN = Σ (Pro per unit) × 0.80
          Min 3 unit aktif
          Termasuk: dashboard agregat, perbandingan unit, laporan rapat,
                    data continuity lintas jenjang, manajemen arahan (phase 2)
```

- Diskon **flat 20%** terhadap total Pro semua unit — bukan per unit bertingkat.
- Minimum **3 unit** supaya yayasan kecil tidak "gratis" dan beban support tetap masuk akal.
- Unit ke-4, ke-5, dst tetap dapat diskon yang sama (tidak perlu tangga tambahan — sederhana untuk dijelaskan).

### 2.3 Perbandingan "worth it"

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

## 3. Kalkulator (untuk landing page / sales)

Input:
- `n` = jumlah unit sekolah
- `s_i` = jumlah siswa per unit

Output:
- `standard_i` = harga Standard unit i (dari tabel 2.1)
- `pro_i` = harga Pro unit i
- `yayasan_annual` = `Σ pro_i × 0.80` jika `n ≥ 3`, else `null`

Contoh implementasi (pseudo):

```js
const TIERS = [
  {max:200,  std:3.5e6,  pro:5.5e6},
  {max:500,  std:5.5e6,  pro:8.5e6},
  {max:1000, std:8.5e6,  pro:13.5e6},
  {max:2000, std:14e6,   pro:22e6},
];

function priceFor(students, plan){
  const t = TIERS.find(x => students <= x.max);
  if(!t) return null; // custom quote
  return plan === "pro" ? t.pro : t.std;
}

function yayasanAnnual(units){ // units = [students,...]
  if(units.length < 3) return null;
  const sumPro = units.reduce((a,s)=>a+(priceFor(s,"pro")||0),0);
  return Math.round(sumPro * 0.80);
}
```

---

## 4. Workload implementasi Yayasan

| Komponen | Status vs Pro | Effort | Prioritas |
|---|---|---|---|
| Dashboard agregat lintas unit | Baru (RPC `kabarkelas_foundation_aggregate`) | 2–3 minggu | **P0** |
| Perbandingan unit (tabel/radar) | Baru (UI + query) | 1 minggu | **P0** |
| Data continuity siswa lintas jenjang (`student_transfers`) | Baru (tabel + UI perpindahan) | 4–6 minggu | **P0** |
| Laporan rapat gabungan (PDF/print) | Baru | 1 minggu | P1 |
| Manajemen arahan & kebutuhan unit | Baru (workflow approve/lacak) | 3–4 minggu | P2 (phase 2) |
| **Total estimasi** | | **~3–4 bulan full** | |

Catatan: **dashboard agregat + perbandingan bisa rilis dalam 2–3 minggu** dan sudah cukup untuk launch tier Yayasan awal. Data continuity adalah nilai jual terbesar tapi bisa menyusul.

---

## 5. Yang perlu diubah di sistem

1. **Database**: tambah kolom `plan` (`standard|pro|foundation`) di tabel tenant/sekolah; tambah `foundation_units` mapping sekolah→yayasan.
2. **Billing logic**: hitung diskon 20% untuk tenant `plan=foundation`; simpan breakdown per unit.
3. **UI**: halaman pricing menampilkan 3 tier + kalkulator Yayasan; dashboard yayasan menampilkan agregat.
4. **Demo**: update `kabarkelas.desainindongmas.my.id` agar kalkulator mencerminkan diskon flat 20% (bukan `managementAnnual` per unit).
5. **Dokumen ini**: jadikan acuan untuk sales & onboarding.

---

## 6. Pertanyaan terbuka

- [ ] Diskon 20% flat vs tangga (10/15/20%) — mana yang lebih mudah dijelaskan ke yayasan?
- [ ] Minimum 3 unit — setuju, atau 2 unit cukup untuk pilot?
- [ ] Harga custom untuk >2.000 siswa — perlu formula atau murni penawaran?
- [ ] Apakah yayasan boleh campur Standard+Pro per unit, atau wajib semua Pro?
- [ ] Periode tagihan: tahunan penuh, atau bisa cicilan semester?

---

*Dokumen ini menggantikan analisis pricing sementara. Semua angka adalah rekomendasi — final menunggu approval.*
