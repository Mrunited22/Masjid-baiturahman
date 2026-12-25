# Firebase Aplikasi Masjid Pilot

Paket ini berisi Firestore Rules, indexes, seed contoh, bootstrap admin, dan checklist QA. Paket ini tidak mendeploy apa pun dan tidak mengubah project live.

Project target: `aplikasi-masjid-pilot`  
Database: Firestore Standard, production mode, `asia-southeast2`  
Authentication: Email/Password  
Paket: Spark

## Isi folder

- `firestore.rules` — aturan akses dan validasi utama.
- `firestore.indexes.json` — tepat 4 composite index untuk query portal: `banners (mosqueId, isActive, sortOrder)`, `events (mosqueId, isActive, startsAt)`, `friday_officers (mosqueId, date)`, `public_transactions (mosqueId, status, date desc)`. Query admin (orderBy satu field, where mosqueId) cukup single-field otomatis. Menghapus index lama yang sudah live tetap lewat Console atau deploy `--force`, bukan sekadar menghapus dari file ini.
- `tests/` — diagnosis Simpan admin, audit payload, dan unit test rules emulator; lihat `tests/README.md` untuk kesimpulan dan urutan deploy indexes → rules → admin/portal.
- `firebase.json` — hanya konfigurasi Firestore rules/indexes; tanpa Hosting, Functions, atau Storage.
- `.firebaserc.example` — contoh alias project; salin menjadi `.firebaserc` hanya di lingkungan koordinator bila diperlukan.
- `seed.example.json` — config, summary nol, banner/event/petugas contoh. Tidak ada transaksi contoh.
- `seed.mjs` — seed Admin SDK, default dry-run.
- `validate-static.mjs` — validasi statis lokal.
- `BOOTSTRAP-ADMIN.md` — membuat admin pertama secara manual aman.
- `QA-CHECKLIST.md` — matriks uji rules dan integrasi.

## Perintah lokal aman

```bash
npm test                  # validate-static + payload-audit (tanpa emulator)
node seed.mjs             # dry-run
# Uji rules emulator (butuh Java + firebase-tools, lihat tests/README.md):
npx firebase-tools emulators:exec --only firestore --project demo-masjid \
  "node tests/rules.test.mjs"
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
- `bendahara`: transaksi, pending infaq, dashboard summary; config hanya baca. Menu Video/Foto & Tema/Jadwal/Poster/Layanan/Pengurus bukan untuk bendahara dan tulis config apa pun ditolak rules.
- `humas`: profil/tema/TV/konten config (termasuk Video), banner, event, petugas; finance config, transaksi asli, pending infaq, dan summary tidak dapat diubah.
- `remaja`: hanya membuat dan mengubah draft banner/event milik sendiri dalam keadaan tidak aktif; mengaktifkan/mengedit yang sudah tayang/menghapus hanya admin/humas. Jadwal shalat dan petugas Jumat bukan hak tulis remaja. Tidak ada antrean approval khusus: draft = `isActive: false`, persetujuan = admin/humas mengubahnya menjadi `true`.

Membership lintas masjid tidak memberi akses ke masjid lain.

### Keuangan

- Transaksi asli hanya admin/bendahara.
- Transaksi tidak dapat dihapus.
- Nominal, pos dana, tanggal, tipe, sumber, dan reference tidak dapat diubah setelah dibuat.
- Koreksi nominal dilakukan dengan void beralasan lalu transaksi baru.
- Transaksi publik memakai exact-key validation sehingga `donorName`, `proofUrl`, `createdBy`, dan field sensitif lain ditolak.
- `proofUrl` transaksi asli boleh data URI gambar base64 (jpeg/png/webp) maks 420000 char dari upload HP admin/bendahara, atau URL https maks 1000 char, atau kosong. `proofUrl` pending infaq jamaah tetap https maks 1000 char saja (anti spam kuota).
- Persetujuan pending infaq wajib satu batch dengan transaksi deterministik `infaq_{pendingId}` yang amount, fund, source, dan reference-nya cocok.
- Dashboard summary adalah cache; total harus sama dengan jumlah tiga saldo pos.

### Config sensitif

Humas dapat mengubah profil dan konten config, tetapi rules membandingkan dokumen lama dan baru. Bila field `finance` berubah, hanya admin yang boleh menulis. Ini melindungi rekening, QRIS, dan saldo awal.

`config.theme.preset` hanya pilihan jadi `zamrud`, `navy-emas`, `teal`, `coklat-hangat`, `ungu-lembut`, plus legacy `emerald-gold` agar config lama/seed tetap bisa disimpan; preset bebas dan field asing di `theme` ditolak. `defaultMode` tetap `light|dark|system`. Portal/TV memetakan legacy/tak dikenal ke `zamrud`.

Rules tidak dapat memvalidasi semua elemen list seperti `bankAccounts`, `boardMembers`, `facilities`, dan daftar di `config.content` tanpa loop. Admin app wajib memvalidasi bentuk elemen tersebut sebelum menulis.

`config.content` bersifat opsional agar config lama tetap valid. Isinya pengumuman, hadis harian, video YouTube, layanan jamaah, barang tertinggal, kebutuhan donasi barang, target renovasi, dan nomor ambulans. Rules membatasi key, panjang string utama, ukuran list (YouTube maksimal 20; layanan/barang/donasi maksimal 30), serta angka renovasi bilangan bulat 0–100 miliar. Admin memvalidasi URL http/https, `kind` YouTube hanya `full`/`shorts`, panjang field tiap item, dan nomor ambulans sebelum menyimpan.

### Audit log

Skema tunggal audit (yang ditulis dan ditampilkan admin):

```ts
{
  mosqueId: string
  actorUid: string // wajib sama dengan UID penulis
  actorEmail?: string
  action: string
  entity: string
  entityId: string
  detail: string // maks 500
  createdAt: Timestamp // wajib serverTimestamp()
}
```

`entityType`/`summary`/`metadata` usulan lama tidak lagi diterima. Member
dapat membuat log atas namanya sendiri. Hanya admin yang membaca. Update
dan delete ditolak. Jangan menaruh password, token, nomor rekening penuh,
atau isi bukti transfer ke `detail`.

### Timestamp sistem dan field baru

`createdAt` saat create, `updatedAt`, `reviewedAt`, audit `createdAt`, dan
pending `createdAt` wajib `serverTimestamp()` (`== request.time`); semua
penulis klien admin/portal sudah memakainya. `createdAt` lama pada update
parsial/merge tetap diterima selama tidak berubah. Seed/bootstrap Admin
SDK melewati rules.

Field opsional baru yang diterima rules: `config.featuresVersion` (int),
`dashboard_summary.monthKey` (`YYYY-MM`), `openingBalances` (map tiga pos),
`version` (int), dan `transactions.publicDescription` (maks 500).
`bankAccounts` maks 5 dan bentuk tiap elemen divalidasi per indeks tetap.
Jadwal banner/event hanya Timestamp, null/kosong, `YYYY-MM-DD`, atau
datetime ISO/`datetime-local`.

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

## Ketidakcocokan kontrak/portal/admin: status integrasi Agen D (2026-12-24)

1. **Deploy berurutan.** Indexes dulu (tunggu Ready), lalu rules, lalu
   admin/portal. Portal baru butuh composite index; admin baru menulis
   `featuresVersion`/`monthKey`/`publicDescription` yang hanya diterima
   rules baru. Detail di `tests/README.md`.
2. **`updatedBy` summary — selesai.** Semua penulis summary admin (simpan
   Pengaturan/saldo awal, catat/void transaksi, setujui/tolak infaq) menulis
   `updatedBy` UID sendiri + `updatedAt: serverTimestamp()`, dan
   `applySummaryDelta` membuang `updatedBy`/`updatedAt` penulis lama.
3. **Batas admin vs rules — selesai.** Admin menyamakan: rekening maks 5,
   nama masjid maks 120, pengurus maks 30, angka prayer/iqamah/quiet/poster
   bilangan bulat, alasan void/tolak dan detail audit maks 500, plus batas
   kota/provinsi/WhatsApp/Maps/QRIS/rekening/poster/agenda/petugas/kas/akun
   dan batas infaq portal (nama 80, catatan 500, bukti https 1000).
4. **URL gambar/maps hanya https atau data URI.** Link `http://` lama di
   config live akan membuat simpan config ditolak sampai diganti.
5. **App Check pending infaq belum ditegakkan.** Aktifkan
   `request.app != null` di rules hanya sesudah portal mengirim token
   App Check dan diuji di emulator; sebelumnya semua infaq jamaah akan
   terblokir.
6. **Persetujuan infaq wajib satu transaksi/batch.** Rules memakai
   `getAfter` untuk memastikan transaksi deterministik `infaq_{pendingId}`
   dibuat pada commit yang sama; implementasi admin sudah searah.
