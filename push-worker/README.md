# Pengirim Notifikasi Masjid (Cloudflare Workers gratis)

Worker ini meneruskan pengumuman dari admin ke HP jamaah yang mengizinkan
notifikasi. Kuota gratis Workers 100 ribu permintaan/hari, jauh di atas
kebutuhan satu masjid. Tidak perlu kartu pembayaran.

## Deploy (sekali saja, butuh login Cloudflare user)

Di folder `push-worker`:

```bash
npm install
npx wrangler login
npx wrangler secret put VAPID_PRIVATE_KEY   # tempel nilai dari .dev.vars
npx wrangler secret put SEND_SECRET         # tempel nilai dari .dev.vars
npm run deploy
```

Hasil deploy memberi alamat seperti `https://masjid-push.<akun>.workers.dev`.

## Sesudah deploy

1. Buka admin → menu **Notifikasi**.
2. Isi **Alamat pengirim notifikasi** dengan alamat Worker di atas.
3. Isi **Kunci pengirim** dengan nilai `SEND_SECRET` dari `.dev.vars`.
4. Keduanya tersimpan hanya di browser pengurus itu.

## Keamanan

- `.dev.vars` berisi `VAPID_PRIVATE_KEY` dan `SEND_SECRET`; file ini
  gitignored, jangan commit, jangan kirim ke chat.
- Kunci publik VAPID boleh tampil (sudah tertanam di portal).
- Worker hanya menerima kiriman berkunci pengirim dari admin; daftar
  penerima dibaca admin dari Firestore, Worker tidak menyimpan data jamaah.
- Ganti `VAPID_SUBJECT` di `wrangler.toml` ke email masjid bila sudah ada.
