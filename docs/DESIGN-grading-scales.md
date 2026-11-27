# Desain — Skala Nilai Fleksibel

> Status: **DESAIN** — belum diimplementasikan.
> Terakhir direvisi: 2026-11-28
> Konteks: fitur inti "skala nilai fleksibel" di `docs/PRICING-final.md` — semua paket, tidak bisa dihapus.

## 1. Masalah

Sekolah Indonesia memakai banyak skala nilai berbeda:

| Tipe | Contoh | Pengguna |
|---|---|---|
| Angka | 0–100 | Umum (K13, Merdeka) |
| Huruf A–E | A, B, C, D, E | Pesantren, sekolah Islam |
| Huruf + | A, A-, B+, B, B-, C+, C, dst | Sekolah swasta favorit |
| IPK | 0–4 (dengan desimal) | Perguruan tinggi, Sekolah Islam terintegrasi |
| Skala 1–4 | 1, 2, 3, 4 | Kurikulum Merdeka (CP) |
| Kustom | Bebas | Sekolah dengan sistem sendiri |

Saat ini `assessments.max_score` numeric dan `student_grades.score` numeric — tidak ada layer konversi ke label/grade. Rapor menampilkan angka mentah.

## 2. Tujuan

- Admin/kepala sekolah bisa **mengatur skala nilai** per sekolah, per mata pelajaran, atau per assessment.
- Guru input nilai dalam format yang dipahami (angka), sistem konversi ke label skala.
- Rapor menampilkan **kedua** representasi: angka mentah + label skala.
- Semua tetap backward-compatible: sekolah yang tidak atur apa-apa tetap pakai angka 0–100.

## 3. Rancangan tabel

### 3.1 `grading_scales` — definisi skala

```sql
CREATE TABLE public.grading_scales (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES public.tenants(id),
  school_id     uuid NOT NULL REFERENCES public.schools(id),

  name          text NOT NULL,                    -- "Skala Standar", "Skala Pesantren", dll
  type          text NOT NULL CHECK(type IN (
                  'numeric',      -- 0-100, 0-10, 0-4, dll (min/max di config)
                  'letter',       -- A,B,C,D,E / A,B+,B, dll (bands di config)
                  'gpa',          -- IPK 0.0-4.0 dengan desimal
                  'custom'        -- bebas: bands + label sendiri
                )),

  -- Cakupan: seberapa luas skala ini berlaku
  scope         text NOT NULL DEFAULT 'school' CHECK(scope IN (
                  'school',       -- default seluruh sekolah
                  'subject',      -- per mata pelajaran
                  'assessment'    -- per assessment tertentu
                )),
  subject_id    uuid REFERENCES public.subjects(tenant_id,school_id,id),
  assessment_id uuid REFERENCES public.assessments(tenant_id,school_id,id),

  -- Konfigurasi detail (JSONB, divalidasi di aplikasi)
  config        jsonb NOT NULL,
  /* Contoh config per type:
     numeric: {"min":0,"max":100,"decimals":0,"display":"score"}
     letter : {"bands":[{"min":90,"max":100,"label":"A","gpa":4.0},
                        {"min":80,"max":89.99,"label":"B","gpa":3.0}, ...],
               "sort_order":"desc"}
     gpa    : {"min":0,"max":4,"decimals":2,"bands":[{"min":3.7,"label":"A"},...]}
     custom : {"bands":[{"min":80,"label":"Lulus"},{"min":0,"label":"Tidak Lulus"}]}
  */

  is_default    boolean NOT NULL DEFAULT false,   -- skala default sekolah
  status        text NOT NULL DEFAULT 'active' CHECK(status IN ('active','retired')),
  version       integer NOT NULL DEFAULT 1,
  created_by    uuid NOT NULL REFERENCES public.users(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),

  UNIQUE(tenant_id,school_id,id),
  -- hanya satu default per sekolah
  CHECK(scope='school' OR subject_id IS NOT NULL OR assessment_id IS NOT NULL)
);
```

**Constraint penting:**
- `scope='school'` → `subject_id` dan `assessment_id` harus NULL
- `scope='subject'` → `subject_id` wajib, `assessment_id` NULL
- `scope='assessment'` → `assessment_id` wajib (subject_id boleh NULL)

### 3.2 `grade_display_cache` — cache label per siswa per assessment

Supaya tidak hitung ulang konversi setiap render:

```sql
CREATE TABLE public.grade_display_cache (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL,
  school_id      uuid NOT NULL,
  grade_id       uuid NOT NULL REFERENCES public.student_grades(id) ON DELETE CASCADE,
  scale_id       uuid NOT NULL REFERENCES public.grading_scales(id),
  raw_score      numeric NOT NULL,
  display_label  text NOT NULL,          -- "A", "B+", "3.50", "Lulus"
  display_value  numeric,                -- nilai numerik hasil konversi (misal IPK)
  computed_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,school_id,grade_id,scale_id)
);
```

### 3.3 `assessment_scale_override` — override per assessment

Kalau guru mau pakai skala berbeda untuk assessment tertentu:

```sql
CREATE TABLE public.assessment_scale_override (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL,
  school_id      uuid NOT NULL,
  assessment_id  uuid NOT NULL REFERENCES public.assessments(tenant_id,school_id,id),
  scale_id       uuid NOT NULL REFERENCES public.grading_scales(tenant_id,school_id,id),
  reason         text,
  created_by     uuid NOT NULL REFERENCES public.users(id),
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,school_id,assessment_id)
);
```

## 4. Preset skala (untuk onboarding cepat)

| Preset | Type | Config ringkas |
|---|---|---|
| **Angka 0–100** | numeric | min 0, max 100, decimals 0 |
| **Angka 0–10** | numeric | min 0, max 10, decimals 1 |
| **IPK 0–4** | gpa | min 0, max 4, decimals 2, bands A/B/C/D/E |
| **Huruf A–E** | letter | A≥85, B≥70, C≥55, D≥40, E<40 |
| **Huruf A–E+** | letter | A≥90, A-≥85, B+≥80, B≥75, B-≥70, C+≥65, C≥60, C-≥55, D+≥50, D≥45, D-≥40, E<40 |
| **Skala 1–4** | custom | 4=≥85, 3=≥70, 2=≥55, 1=<55 (Kurikulum Merdeka) |
| **Lulus/Tidak** | custom | ≥70=Lulus, <70=Tidak Lulus |

## 5. Alur kerja

### 5.1 Setup oleh admin/kepala sekolah

```
Admin → Pengaturan → Skala Nilai
  ├─ Pilih preset atau buat custom
  ├─ Set cakupan: seluruh sekolah / per mapel / per assessment
  ├─ Set sebagai default (opsional)
  └─ Simpan → grading_scales row baru
```

### 5.2 Saat guru input nilai

```
Guru → Input nilai assessment
  ├─ Sistem resolve skala aktif:
  │    1. Cek assessment_scale_override → ada? pakai itu
  │    2. Cek grading_scales scope='assessment' → ada? pakai itu
  │    3. Cek grading_scales scope='subject' untuk mapel ini → ada? pakai itu
  │    4. Cek grading_scales is_default=true scope='school' → pakai itu
  │    5. Fallback: preset "Angka 0–100"
  ├─ Guru input angka mentah (misal 85)
  ├─ Sistem simpan score=85 di student_grades
  └─ Sistem hitung display_label via grading_scales.config
       → "A" atau "B+" atau "3.40" atau "Lulus"
```

### 5.3 Tampil di rapor

```
Rapor → per mata pelajaran:
  - Nilai akhir: 85
  - Label: A (atau B+, atau 3.40, atau Lulus)
  - Jika skala IPK: tampilkan 3.40
  - Jika skala huruf: tampilkan A
  - Jika skala kustom: tampilkan label custom
```

### 5.4 Konversi (edge cases)

- **Bonus/ekstra**: score > max → clamp ke max, label tertinggi
- **Desimal**: IPK 3.75 → tampilkan "3.75" atau "A" tergantung config
- **Tidak ada skala**: fallback ke angka mentah (backward compatible)
- **Perubahan skala setelah nilai masuk**: `grade_display_cache` di-recompute; score mentah tidak berubah

## 6. Integrasi dengan tabel existing

| Tabel existing | Perubahan |
|---|---|
| `assessments.max_score` | Tetap numeric — ini **batas input**, bukan skala tampilan |
| `student_grades.score` | Tetap numeric — ini **nilai mentah**, bukan label |
| `report_cards.payload` | Tambah field `grades[].display_label` dan `grades[].scale_id` |
| `subjects` | Tambah opsional `default_scale_id` untuk shortcut |

## 7. RPC yang dibutuhkan

```sql
-- Admin/Kepala sekolah
kabarkelas_grading_scale_list(p_school)          → list skala sekolah
kabarkelas_grading_scale_create(p_school, p_name, p_type, p_scope, p_config, p_subject, p_is_default)
kabarkelas_grading_scale_update(p_scale, p_name, p_config, p_is_default)
kabarkelas_grading_scale_retire(p_scale)
kabarkelas_grading_scale_set_default(p_scale)

-- Guru (read-only untuk resolve)
kabarkelas_grading_scale_resolve(p_assessment)   → skala aktif untuk assessment

-- Internal (untuk cache)
app.g051_compute_grade_display(p_grade)          → hitung & simpan label
```

## 8. UI yang dibutuhkan

| Halaman | Role | Isi |
|---|---|---|
| **Pengaturan → Skala Nilai** | Admin, Kepala sekolah | CRUD skala, pilih preset, set default |
| **Input nilai** | Guru | Tampilkan label real-time saat input angka |
| **Rapor** | Semua | Tampilkan angka + label berdampingan |
| **Detail siswa** | Ortu, Guru | Tampilkan label + angka |

## 9. Backward compatibility

- Sekolah yang tidak atur skala → otomatis pakai "Angka 0–100" (preset default)
- `student_grades.score` tetap numeric — tidak ada migrasi data
- `report_cards.payload` lama tetap valid (field baru opsional)
- Aplikasi lama yang tidak kenal `grading_scales` tetap jalan (kolom baru NULL)

## 10. Estimasi effort

| Komponen | Effort |
|---|---|
| Migration + tabel + RLS | 1 minggu |
| RPC resolve & compute | 1 minggu |
| UI setting skala | 1 minggu |
| Integrasi input nilai (label real-time) | 1 minggu |
| Integrasi rapor (tampil label) | 1 minggu |
| Testing edge cases | 1 minggu |
| **Total** | **~4–6 minggu** |

## 11. Pertanyaan terbuka

- [ ] Apakah skala bisa berbeda per semester/period, atau cukup per mapel?
- [ ] Bagaimana handle mapel yang mau pakai dua skala (misal: angka untuk UH, huruf untuk uts)?
- [ ] Apakah ortu perlu lihat konversi (misal: "Nilai 85 = A")?
- [ ] Apakah perlu log siapa mengubah skala dan kapan?
- [ ] Apakah skala custom perlu validasi minimum bands (misal: minimal 3 bands)?
