# Back-end Supabase

Basis data PostgreSQL di Supabase. Penjelasan tabel dan fungsi ada di `docs/alternatif/backend-supabase.md`.

| Berkas | Isi |
|---|---|
| `migrations/20261129000001_skema.sql` | Tabel, constraint, trigger, RLS, Realtime |
| `migrations/20261129000002_fungsi.sql` | Wasit dan fungsi API yang dipanggil aplikasi |
| `migrations/20261129000003_search_path.sql` | Perbaikan dari Security Advisor |
| `migrations/20261130000001_poin_solo.sql` | Poin Belajar Mandiri |
| `migrations/20261130000002_alasan_sesi.sql` | Alasan sesi mandiri berakhir |
| `migrations/20261201000001_sesi_mulai_server.sql` | Waktu mulai sesi mandiri dicatat server |
| `migrations/20261201000002_poin_sebanding.sql` | Poin duel sebanding menit berjalan |
| `migrations/20261201000003_indeks_respons.sql` | Indeks dari Performance Advisor |
| `tests/uji-wasit.mjs` | Uji alur dan kesetaraan wasit SQL dengan `src/domain/referee.js` |

## Menerapkan ke project baru

Jalankan semua migrasi berurutan sesuai nama berkasnya di Supabase Dashboard > SQL Editor. Lalu di Authentication > Sign In / Providers > Email, matikan **Confirm email** supaya akun langsung bisa dipakai setelah daftar.

## Uji wasit di PostgreSQL lokal

Butuh PostgreSQL 15 ke atas dan paket `pg` (tidak masuk `package.json`, pasang terpisah).

```bash
psql -U postgres -f supabase/tests/stub-supabase.sql
for f in supabase/migrations/*.sql; do psql -U postgres -d fbtest -v ON_ERROR_STOP=1 -f "$f"; done
DATABASE_URL=postgres://postgres:PASSWORD@127.0.0.1/fbtest node supabase/tests/uji-wasit.mjs
```

Uji terakhir (1 Des 2026): 19 lolos, wasit SQL sama dengan `referee.js` di 2400 titik waktu acak.
