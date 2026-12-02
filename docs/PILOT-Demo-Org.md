# Akun Pilot — Yayasan Citra Bangsa (Demo Org)

Fixture kompak untuk demo: **1 yayasan, 2 sekolah, 50 siswa, 3 orang tua**.
Terpisah dari fixture "Yayasan Nusantara Cemerlang" (NSD1/NSD2).

- Live: https://kabarkelas-dev.pages.dev
- Password **SEMUA** akun di bawah: `PilotDemo2026!`
- Data 100% sintetis — jangan pakai untuk data siswa asli.
- Seed: `node scripts/seed_pilot_demo_org.mjs` (idempotent, `--verify` untuk cek).

## Sekolah

| Kode | Nama | Kelas | Siswa |
|---|---|---|---|
| CB1 | SD Citra Bangsa 1 | Kelas 3A | 25 (CBA-001 s.d. CBA-025) |
| CB2 | SD Citra Bangsa 2 | Kelas 4A | 25 (CBB-001 s.d. CBB-025) |

## Akun

| Email | Peran | Cakupan |
|---|---|---|
| demo.foundasi@kabarkelas.dev | foundation_admin | Yayasan Citra Bangsa |
| demo.kepala1@kabarkelas.dev | principal | SD Citra Bangsa 1 |
| demo.kepala2@kabarkelas.dev | principal | SD Citra Bangsa 2 |
| demo.admin1@kabarkelas.dev | school_admin | SD Citra Bangsa 1 |
| demo.guru-a1@kabarkelas.dev | teacher | CB1 — wali 3A, MTK+IPA |
| demo.guru-a2@kabarkelas.dev | teacher | CB1 — BIN+PAI |
| demo.guru-b1@kabarkelas.dev | teacher | CB2 — semua mapel 4A |
| demo.ortu-a@kabarkelas.dev | guardian | CB1 (CBA-001, CBA-002) |
| demo.ortu-b@kabarkelas.dev | guardian | CB2 (CBB-001, CBB-002) |
| demo.ortu-c@kabarkelas.dev | guardian | CB1 (CBA-003) + CB2 (CBB-003) |

## Konten yang sudah terisi

- Mapel: CB1 (MTK, BIN, IPA, PAI) · CB2 (MTK, BIN, IPS, PJOK)
- Penilaian: 4 UH published + 100 nilai siswa published (skor 60–95)
- Kehadiran: 1 sesi published per kelas (kemarin)
- Tugas: 4 · Kuis: 2 · Pengumuman: 2 · P5/Tahfizh: 4 record
- Skala nilai: default 0–100 (CB1) + skala huruf per mapel MTK (CB1)
- Jadwal pelajaran: 8 sesi mingguan

## Catatan isolasi

- Tenant ID: `bb33cc44-0001-4a10-9a10-000000000001`
- Data tidak tercampur dengan tenant demo lain; uji lintas-sekolah bisa
  memakai akun `demo.guru-a1` (CB1) vs `demo.guru-b1` (CB2).
