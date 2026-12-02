# Pilot Lapangan — Yayasan Cendekia Nusantara

Simulasi yayasan asli end-to-end: struktur → impor massal via UI → konten per peran → rapor terbit.

- Live: https://kabarkelas-dev.pages.dev
- Password **SEMUA** akun: `PilotDemo2026!`
- Data 100% sintetis — jangan pakai untuk data siswa asli.

## Struktur

| Item | Jumlah |
|---|---|
| Tenant | 1 (`cc44dd55-…-000000000001`, slug `yayasan-cendekia-nusantara`) |
| Sekolah | 2 — CS1 "SD Cendekia Nusantara 1", CS2 "SD Cendekia Nusantara 2" |
| Kelas | 8 (masing-masing 4: Kelas 3A/3B/4A/4B) |
| Siswa | 200 (25 per kelas, `local_student_no` mis. `CSA-3A-01`) |
| Mapel | CS1: MTK, BIN, IPA, PAI, PJOK · CS2: MTK, BIN, IPA, IPS, PAI, BJ |
| Periode | "Ganjil 2026/2027" (active) + "Genap 2026/2027" (draft) per sekolah |

## Akun staf (17)

| Email | Peran | Cakupan |
|---|---|---|
| demo.foundasi@kabarkelas.dev | foundation_admin | Yayasan Cendekia Nusantara |
| demo.kepala.cs1@kabarkelas.dev | principal | SD Cendekia Nusantara 1 |
| demo.kepala.cs2@kabarkelas.dev | principal | SD Cendekia Nusantara 2 |
| demo.tu.cs1@kabarkelas.dev | school_admin | SD Cendekia Nusantara 1 |
| demo.tu.cs2@kabarkelas.dev | school_admin | SD Cendekia Nusantara 2 |
| demo.guru.andre.cs1@kabarkelas.dev | teacher | CS1 — MTK, PJOK |
| demo.guru.dewi.cs1@kabarkelas.dev | teacher | CS1 — BIN, PAI |
| demo.guru.fajar.cs1@kabarkelas.dev | teacher | CS1 — IPA |
| demo.guru.gita.cs1@kabarkelas.dev | teacher | CS1 — BIN |
| demo.guru.hendra.cs1@kabarkelas.dev | teacher | CS1 — PAI, PJOK |
| demo.guru.intan.cs1@kabarkelas.dev | teacher | CS1 — MTK, IPA |
| demo.guru.budi.cs2@kabarkelas.dev | teacher | CS2 — MTK, PAI |
| demo.guru.citra.cs2@kabarkelas.dev | teacher | CS2 — BIN, BJ |
| demo.guru.dodi.cs2@kabarkelas.dev | teacher | CS2 — IPA, IPS |
| demo.guru.eka.cs2@kabarkelas.dev | teacher | CS2 — IPS, BJ |
| demo.guru.fani.cs2@kabarkelas.dev | teacher | CS2 — MTK, BIN |
| demo.guru.gilang.cs2@kabarkelas.dev | teacher | CS2 — PAI |

## Akun orang tua (200)

Satu akun ortu per siswa. Pola email: `demo.ortu.<local_student_no_lower>@kabarkelas.dev`
mis. `demo.ortu.csa.3a.01@kabarkelas.dev` untuk siswa CSA-3A-01.
Semua membership `guardian` + `guardian_student_links` verified.

## Cara reproduksi

```bash
# 1. Struktur (tenant, sekolah, mapel, kelas, siswa, periode)
node scripts/seed_pilot_cendekia.mjs

# 2. Generate CSV impor (butuh DB untuk baca nama siswa/mapel)
node scripts/gen_pilot_cendekia_csv.mjs   # → docs/pilot-cendekia-import.csv

# 3. Login UI sebagai demo.foundasi → "Impor data massal" → upload CSV
#    (217 user, 84 assignment, 200 guardian links)

# 4. Konten via RPC (script memakai supabase-js + pg)
node scripts/seed_pilot_cendekia_content.mjs   # assessment, tugas, kuis, kehadiran, P5, pengumuman, izin
node scripts/seed_pilot_cendekia_content2.mjs  # finalisasi grade → assessment_releases
node scripts/seed_pilot_cendekia_content3.mjs  # buat+transisi rapor (teacher_finalize→review→sign→release)
```

## Catatan bug yang ditemukan

- `kabarkelas_create_assessment` menulis `student_grades.score=NULL` (skor hanya
  masuk `assessment_attempts`), sehingga submit/approve/publish selalu gagal.
  Diperbaiki di `supabase/migrations/20261202000001_g16_assessment_score_fix.sql`
  (backfill + insert `v_score`).
- Grade dengan `assessment_attempts` TIDAK bisa lewat `kabarkelas_transition_grade`
  (trigger `g051_block_old_grade_workflow`). Alur yang benar:
  `kabarkelas_finalize_assessment` per siswa → baris `assessment_releases` →
  `kabarkelas_transition_class_report` action `teacher_finalize` menerimanya.
- Form "Buat penilaian baru" tidak pernah render (append() return undefined)
  — diperbaiki di commit 854a0c6e43.

## Batasan yang diketahui

- `demo.foundasi@kabarkelas.dev` juga member tenant "Yayasan Citra Bangsa"
  (fixture lama) — login akan menampilkan pemilih unit.
- Penugasan guru CS2 tidak mencakup PJOK (mapel tidak ada di CS2).
