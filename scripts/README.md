# Skrip FokusBareng

Jalankan dari direktori utama proyek. Untuk menjalankan aplikasi sehari-hari, ikuti [panduan instalasi](../README.md#menjalankan). Backend utama menggunakan PHP dan MySQL. [Supabase](../docs/backend-supabase.md) adalah alternatif.

## Pengujian

Gunakan Node.js 24 dan jalankan `npm ci` terlebih dahulu. Pengujian integrasi membutuhkan Docker Compose dan PHP CLI dengan PDO MySQL serta mbstring. Pengujian antarmuka memakai Google Chrome.

| Tujuan | Perintah |
|---|---|
| Unit tanpa database | `npm test` |
| API, MySQL, migrasi, pemulihan dan persistensi | `sh scripts/gladi.sh` |
| Demo tamu dan beban demo | `sh scripts/gladi.sh --demo` atau `--demo-load` |
| Aktivasi atau simulasi Turnstile | `sh scripts/gladi.sh --activation` atau `--turnstile` |
| Simulasi banyak pemain | `sh scripts/gladi.sh --rooms` atau `--expo` |
| Duel dua browser | `sh scripts/e2e-lokal.sh --auto` |
| Mode normal, pemulihan dan jaringan | `sh scripts/e2e-lokal.sh --normal`, `--pemulihan`, `--jaringan` atau `--gabungan` |
| Simulasi gangguan layanan SJK | `sh scripts/e2e-lokal.sh --sjk` |
| Tata letak timer | `node scripts/e08-windows.mjs` |
| Latihan SQL P19–P22 | `node scripts/uji-akademik.mjs` |
| Simulasi monitor | `sh scripts/test-monitor.sh` |

`gladi.sh` dan `e2e-lokal.sh` membuat proyek Compose sementara dengan port acak. Biarkan skrip membersihkan proyek ujinya sendiri. Lihat [panduan E2E](../docs/pengujian/e2e.md) untuk prasyarat dan durasi.

## Rekaman dan operasi

- Jalankan `sh scripts/e2e-lokal.sh --rekam` untuk merekam alur Expo dengan akun uji. Modul `rekam-expo.cjs`, `expo-capture.cjs` dan `expo-mov.cjs` bekerja bersama. Hasil rekaman berada di `test-results/video-expo/`.
- Untuk instalasi, pencadangan dan pemantauan layanan aktif, ikuti [runbook Expo](../docs/operasional/runbook-expo.md). Simpan cadangan, data responden dan berkas produksi video di luar paket kode.

### Jika Chrome berhenti saat uji jaringan di macOS

Untuk `--jaringan`, `--gabungan` dan `--turnstile`, jalankan perintah berikut dari terminal yang sama setelah `npm ci`. Ketiga mode ini dapat memakai Chromium Headless Shell yang cocok dengan versi Playwright proyek.

```sh
export PLAYWRIGHT_BROWSERS_PATH="$HOME/Library/Caches/fokusbareng-playwright"
node node_modules/playwright-core/cli.js install chromium --only-shell
sh scripts/e2e-lokal.sh --jaringan
sh scripts/e2e-lokal.sh --gabungan
sh scripts/gladi.sh --turnstile
```
