# Firebase Aplikasi Masjid Pilot

Paket ini berisi Firestore Rules, indexes, seed contoh, bootstrap admin, dan checklist QA. Paket ini tidak mendeploy apa pun dan tidak mengubah project live.

Project target: `aplikasi-masjid-pilot`  
Database: Firestore Standard, production mode, `asia-southeast2`  
Authentication: Email/Password  
Paket: Spark

## Isi folder

- `firestore.rules` — aturan akses dan validasi utama.
- `firestore.indexes.json` — composite indexes untuk query portal/admin.
- `firebase.json` — hanya konfigurasi Firestore rules/indexes; tanpa Hosting, Functions, atau Storage.
- `.firebaserc.example` — contoh alias project; salin menjadi `.firebaserc` hanya di lingkungan koordinator bila diperlukan.
- `seed.example.json` — config, summary nol, banner/event/petugas contoh. Tidak ada transaksi contoh.
- `seed.mjs` — seed Admin SDK, default dry-run.
- `validate-static.mjs` — validasi statis lokal.
- `BOOTSTRAP-ADMIN.md` — membuat admin pertama secara manual aman.
- `QA-CHECKLIST.md` — matriks uji rules dan integrasi.

## Perintah lokal aman

```bash
node validate-static.mjs
node seed.mjs
```

`node seed.mjs` hanya dry-run. Penulisan seed membutuhkan `--write`, konfirmasi project, paket `firebase-admin`, dan `GOOGLE_APPLICATION_CREDENTIALS` yang menunjuk file kredensial di luar repo. Jangan menjalankan seed setelah data asli masuk karena dokumen contoh pada path yang sama akan ditimpa.

Deploy rules/indexes adalah tugas koordinator setelah review dan uji emulator. Folder ini sengaja tidak menyediakan perintah deploy otomatis.

## Keputusan keamanan

### Akses publik

Jamaah anonim hanya dapat:

- membaca `meta/config`;
- membaca `meta/dashboard_summary`;
- membaca banner dan event aktif;
- membaca petugas Jumat;
- membaca `public_transactions` berstatus `posted` atau `void`;
- membuat `pending_infaq` baru berstatus `pending` dengan field terbatas.

Jamaah tidak dapat membaca pending infaq, transaksi asli, membership, profil user, atau audit log.

### Role

Role dibaca dari `memberships/{uid}_{mosqueId}` yang aktif:

- `admin`: semua modul, finance config, membership, audit log.
- `bendahara`: transaksi, pending infaq, dashboard summary; config hanya baca.
- `humas`: profil/konten config, banner, event, petugas; finance config tidak dapat diubah.
- `remaja`: hanya membuat dan mengubah draft banner/event milik sendiri dalam keadaan tidak aktif.

Membership lintas masjid tidak memberi akses ke masjid lain.

### Keuangan

- Transaksi asli hanya admin/bendahara.
- Transaksi tidak dapat dihapus.
- Nominal, pos dana, tanggal, tipe, sumber, dan reference tidak dapat diubah setelah dibuat.
- Koreksi nominal dilakukan dengan void beralasan lalu transaksi baru.
- Transaksi publik memakai exact-key validation sehingga `donorName`, `proofUrl`, `createdBy`, dan field sensitif lain ditolak.
- Persetujuan pending infaq wajib satu batch dengan transaksi deterministik `infaq_{pendingId}` yang amount, fund, source, dan reference-nya cocok.
- Dashboard summary adalah cache; total harus sama dengan jumlah tiga saldo pos.

### Config sensitif

Humas dapat mengubah profil dan konten config, tetapi rules membandingkan dokumen lama dan baru. Bila field `finance` berubah, hanya admin yang boleh menulis. Ini melindungi rekening, QRIS, dan saldo awal.

Rules tidak dapat memvalidasi semua elemen list seperti `bankAccounts`, `boardMembers`, `facilities`, dan daftar di `config.content` tanpa loop. Admin app wajib memvalidasi bentuk elemen tersebut sebelum menulis.

`config.content` bersifat opsional agar config lama tetap valid. Isinya pengumuman, hadis harian, video YouTube, layanan jamaah, barang tertinggal, kebutuhan donasi barang, target renovasi, dan nomor ambulans. Rules membatasi key, panjang string utama, ukuran list (YouTube maksimal 20; layanan/barang/donasi maksimal 30), serta angka renovasi bilangan bulat 0–100 miliar. Admin memvalidasi URL http/https, `kind` YouTube hanya `full`/`shorts`, panjang field tiap item, dan nomor ambulans sebelum menyimpan.

### Audit log

Kontrak awal belum mendefinisikan bentuk audit log. Paket ini mengunci bentuk berikut:

```ts
{
  mosqueId: string
  actorUid: string // wajib sama dengan UID penulis
  actorEmail?: string
  action: string
  entityType: string
  entityId: string
  summary: string
  metadata?: Record<string, unknown> // maksimal 20 key
  createdAt: Timestamp
}
```

Member dapat membuat log atas namanya sendiri. Hanya admin yang membaca. Update dan delete ditolak. Jangan menaruh password, token, nomor rekening penuh, atau isi bukti transfer ke `summary`/`metadata`.

## Batas dan risiko yang masih terbuka

### Spark dan kuota

Spark cocok untuk pilot kecil, tetapi bukan tanpa batas. Portal publik, mode TV yang sering refresh, query banner/event/kas, dan percobaan spam pending infaq dapat menghabiskan kuota reads/writes harian. Gunakan cache, query terbatas, listener seperlunya, dan pantau usage. Bila kuota terlampaui, layanan dapat berhenti sampai kuota reset atau project ditingkatkan.

### Pending infaq dan spam

Rules membatasi field, amount, status, dan ukuran, tetapi rules saja tidak dapat memberi rate limit per IP/perangkat atau CAPTCHA. Form publik tetap dapat diserang spam. Sebelum peluncuran, tambahkan perlindungan seperti Cloudflare Turnstile dan/atau Firebase App Check, batas percobaan di UI, serta prosedur bendahara membersihkan antrean spam. Pending tidak dapat dihapus melalui client rules; pembersihan massal memerlukan Console/Admin SDK oleh koordinator.

### Cloudinary dan proofUrl

Cloudinary belum disiapkan pada paket ini. `proofUrl` pada pending infaq dan transaksi asli berpotensi sensitif karena bukti transfer dapat memuat nama, nomor rekening, dan nominal. URL Cloudinary publik yang dapat ditebak/dibagikan tidak sama dengan penyimpanan privat.

Sebelum fitur upload bukti dibuka:

- gunakan folder/preset terpisah untuk bukti sensitif;
- batasi tipe file, ukuran, dan transformasi;
- jangan memakai nama file berisi nama donatur/nomor rekening;
- pertimbangkan signed delivery/private asset atau layanan penyimpanan privat;
- jangan tampilkan proofUrl di portal publik;
- tetapkan retensi dan penghapusan bukti lama.

Poster dan QRIS publik dapat memakai aset publik. Bukti transfer dan nota sensitif tidak boleh dicampur begitu saja.

### API key web

Firebase web API key bukan password dan memang muncul pada aplikasi web. Keamanan utama berasal dari Authentication, Firestore Rules, dan pembatasan API. Setelah domain portal/admin final, batasi API key di Google Cloud Console ke domain tersebut dan API yang diperlukan. Jangan menaruh service-account key, API secret Cloudinary, token Cloudflare, atau password di `.env` publik/repo.

### Backup dan restore

Firestore Spark tidak otomatis memberi backup terjadwal yang cukup untuk operasional kas. Admin app perlu export berkala dan koordinator perlu menguji restore, bukan hanya membuat file backup.

Minimal:

1. Export config, transaksi, public transactions, pending, membership, dan audit log secara berkala.
2. Simpan salinan di lokasi milik masjid, bukan hanya laptop satu pengurus.
3. Uji restore ke project uji, bukan langsung ke project produksi.
4. Catat tanggal backup terakhir dan penanggung jawabnya.
5. Sebelum deploy rules besar, simpan salinan rules versi sebelumnya.

### Kepemilikan email resmi

Project pilot saat ini dibuat dengan email pribadi sementara. Sebelum peluncuran resmi:

1. Buat email resmi masjid dengan pemegang utama dan cadangan.
2. Tambahkan email resmi sebagai owner project Firebase/Google Cloud.
3. Pastikan owner baru dapat membuka Console, Authentication, Firestore, dan billing/usage.
4. Tambahkan admin cadangan di aplikasi.
5. Baru kurangi akses email pribadi bila DKM memutuskan.
6. Lakukan hal yang sama untuk GitHub, Cloudinary, Cloudflare, dan domain.

Jangan menghapus owner lama sebelum owner baru terbukti dapat masuk dan mengelola project.

## Ketidakcocokan kontrak/portal/admin yang perlu diperbaiki koordinator

1. **Portal query belum aman untuk rules.** `portal/src/firebase.ts` saat diperiksa mengambil `banners`, `events`, dan `public_transactions` hanya dengan `limit`, tanpa `where`. Query anonim seperti itu akan ditolak karena dapat mencakup draft/status lain. Perbaiki menjadi banner/event `where('isActive','==',true)` dan public transactions `where('status','in',['posted','void'])` atau dua query status. Urutan dan limit sesudah filter.
2. **Admin query membership belum difilter.** `admin/src/App.tsx` mengambil seluruh koleksi `memberships` lalu memfilter di client. Rules list admin hanya dapat membuktikan query yang difilter `where('mosqueId','==',MOSQUE_ID)`. Query tanpa filter akan ditolak.
3. **Skema audit belum satu.** Kontrak tidak mendefinisikan `audit_logs`. Admin pilot menulis `entity` dan `detail`; rules menerima itu dan juga usulan `entityType`/`summary`. Koordinator sebaiknya mengunci satu skema agar laporan tidak bercabang.
4. **Tanggal banner/event admin berupa string.** Admin menulis `startsAt`/`endsAt` dari input tanggal/datetime sebagai string, sedangkan seed memakai Timestamp/null. Rules menerima Timestamp, string ISO/tanggal, null, atau string kosong. Portal harus tetap menangani semuanya; koordinator sebaiknya memilih Timestamp sebagai format simpan resmi.
5. **`updatedBy` belum konsisten.** Admin menulis `updatedBy` pada config, tetapi belum pada dashboard summary dan void transaksi. Rules menerima ketiadaannya, tetapi bila field ada nilainya wajib UID penulis. Untuk akuntabilitas, admin sebaiknya selalu menulisnya.
6. **Pending review admin menulis `updatedAt`.** Rules sudah mengizinkannya. Kontrak pending sebaiknya ditambah field opsional `updatedAt`.
7. **Persetujuan infaq wajib satu transaksi/batch.** Rules memakai `getAfter` untuk memastikan transaksi deterministik `infaq_{pendingId}` dibuat pada commit yang sama. Implementasi admin saat diperiksa sudah memakai `runTransaction`, jadi arahnya cocok.
8. **`users/{uid}` hanya profil sendiri.** Bila admin app ingin daftar pengurus, gunakan query membership per masjid, bukan membuka seluruh `users`.
9. **Seed contoh memakai aktor `seed-contoh`.** Admin SDK melewati rules. Dokumen contoh harus diganti/dibersihkan sebelum data asli, terutama banner/event/petugas contoh.
10. **Timestamp client dibatasi.** Rules menolak `createdAt`/`updatedAt` lebih dari 30 hari sebelum waktu server atau lebih dari 10 menit di masa depan. Import historis melalui client akan ditolak; gunakan Admin SDK/koordinator untuk import lama.
11. **Undefined Firestore.** Admin belum mengaktifkan `ignoreUndefinedProperties`. Payload transaksi/membership dengan field opsional `undefined` dapat gagal di SDK sebelum rules. Admin harus menghapus field undefined atau mengaktifkan opsi tersebut secara sadar.
