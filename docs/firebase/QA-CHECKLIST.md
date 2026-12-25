# QA Checklist Firebase, Keamanan, dan Integrasi

Status paket ini: rules/indexes dibuat lokal, **belum dideploy** dan rules
**belum** diuji Firebase Emulator (lingkungan agen tidak memiliki Java;
percobaan Agen D dicatat di laporan integrasi). Validasi statis bukan
pengganti uji emulator.

## Validasi lokal yang dijalankan

- [x] `npm test` di `firebase/` (validate-static + payload-audit)
- [x] `node seed.mjs` dalam mode dry-run
- [x] JSON `firebase.json`, indexes, seed, dan `.firebaserc.example` valid
- [x] Tidak ada `allow read, write: if true`
- [x] Test logika admin (`npm test`, 10) dan portal (`npm test`, 42)
- [ ] Kompilasi rules oleh Firebase CLI/emulator
- [ ] Rules unit test dengan `@firebase/rules-unit-testing`
- [ ] Uji query nyata portal/admin terhadap emulator

## Matriks uji rules wajib

Gunakan mosque `masjid-pilot` dan mosque pembanding `masjid-lain`. Setiap role dibuat sebagai user Auth + membership aktif terpisah.

### Publik anonim

- [ ] GET `meta/config` berhasil.
- [ ] GET `meta/dashboard_summary` berhasil.
- [ ] Query banner `where isActive == true` berhasil; banner draft tidak terbaca.
- [ ] Query event `where isActive == true` berhasil; event draft tidak terbaca.
- [ ] GET/list `friday_officers` berhasil.
- [ ] Query `public_transactions` status `posted` dan `void` berhasil.
- [ ] GET/list `transactions` ditolak.
- [ ] GET/list `pending_infaq` ditolak, termasuk dokumen yang baru dibuat sendiri.
- [ ] GET/list `memberships`, `users`, `audit_logs` ditolak.
- [ ] CREATE `pending_infaq` valid berhasil.
- [ ] CREATE pending ditolak bila amount 0/negatif/desimal/terlalu besar.
- [ ] CREATE pending ditolak bila status bukan `pending`.
- [ ] CREATE pending ditolak bila ada field tambahan, misalnya `reviewedBy`.
- [ ] CREATE pending ditolak bila `mosqueId` tidak sama dengan path.
- [ ] CREATE pending ditolak bila donorName kosong/terlalu panjang atau proofUrl bukan HTTPS/kosong.
- [ ] UPDATE/DELETE pending oleh publik ditolak.
- [ ] Tulis config/banner/event/transaksi oleh publik ditolak.
- [ ] Path acak dan subkoleksi tak dikenal ditolak.

### Admin

- [ ] Membaca dan mengubah config termasuk finance/rekening/QRIS.
- [ ] CRUD banner/event/petugas.
- [ ] Membaca/menulis transaksi asli dan publik.
- [ ] Void transaksi dengan alasan berhasil; delete ditolak.
- [ ] Menyetujui/menolak pending infaq.
- [ ] Mengelola membership pengurus lain.
- [ ] Tidak dapat menonaktifkan/menurunkan role dirinya sendiri.
- [ ] Membaca audit log; update/delete audit log ditolak.
- [ ] Akses ke `masjid-lain` ditolak bila bukan member di sana.

### Bendahara

- [ ] Membaca config, tetapi update config ditolak.
- [ ] Membaca/menulis transaksi asli dan publik.
- [ ] Void transaksi dengan alasan berhasil; delete ditolak.
- [ ] Mengubah dashboard summary.
- [ ] Menyetujui/menolak pending infaq.
- [ ] Mengubah banner/event/petugas ditolak.
- [ ] Menu Video tidak tampil untuk bendahara; menulis `content.youtubeVideos`/tema config ditolak rules.
- [ ] Membaca membership pengurus lain ditolak.
- [ ] Membaca audit log ditolak.

### Tema config

- [ ] Preset `zamrud`, `navy-emas`, `teal`, `coklat-hangat`, `ungu-lembut` dapat disimpan admin/humas dan tampil di portal/TV dengan teks terbaca.
- [ ] Config legacy `emerald-gold` tetap dapat disimpan (termasuk simpan section lain) dan tampil sebagai zamrud.
- [ ] Preset bebas/kosong, `defaultMode` di luar `light|dark|system`, dan field asing di `theme` ditolak.
- [ ] Bendahara/remaja mengubah tema ditolak.

### Humas

- [ ] Mengubah profil/konten config, banner, event, petugas, TV.
- [ ] Config lama tanpa `content` tetap dapat disimpan; config dengan `content` kosong/terisi valid diterima.
- [ ] `content` dengan key asing, list melebihi batas, hadis tidak lengkap bentuknya, atau renovasi negatif/desimal ditolak.
- [ ] Mengubah `finance` pada config ditolak, termasuk rekening/QRIS/saldo awal.
- [ ] Membaca transaksi publik berhasil.
- [ ] Membaca transaksi asli dan pending infaq ditolak.
- [ ] Mengubah dashboard summary ditolak.
- [ ] Mengelola membership ditolak.

### Remaja

- [ ] Membuat banner draft `isActive=false` berhasil.
- [ ] Membuat event draft `isActive=false` berhasil.
- [ ] Mengubah draft milik sendiri tetap tidak aktif berhasil.
- [ ] Mengaktifkan draft ditolak.
- [ ] Mengubah/menghapus draft orang lain ditolak.
- [ ] Menghapus banner/event ditolak.
- [ ] Mengubah config (termasuk jadwal shalat/iqamah dan tema), petugas, kas, pending, membership ditolak.
- [ ] Sesudah humas/admin mengaktifkan draft, remaja tidak dapat mengedit atau menonaktifkannya lagi.
- [ ] Membaca banner/event draft milik sendiri berhasil melalui membership; publik tetap tidak bisa. (Remaja sebagai member juga dapat membaca draft member lain, tetapi tidak mengubahnya; tidak ada antrean approval/notifikasi khusus.)

### Integritas keuangan

- [ ] Create transaksi dengan `createdBy` bukan UID sendiri ditolak.
- [ ] Create transaksi status `void` ditolak.
- [ ] Update amount/fundId/date/type transaksi ditolak.
- [ ] Koreksi kategori/deskripsi/metode saat posted berhasil.
- [ ] Void tanpa alasan ditolak.
- [ ] Update transaksi yang sudah void ditolak.
- [ ] Public transaction dengan `donorName`, `proofUrl`, atau `createdBy` ditolak.
- [ ] Public transaction amount/fund/date tidak dapat diubah.
- [ ] Dashboard summary dengan total tidak sama jumlah balances ditolak.
- [ ] Persetujuan pending tanpa transaksi `infaq_{pendingId}` dalam batch yang sama ditolak.
- [ ] Persetujuan pending dengan transaksi deterministik yang amount/fund/reference cocok berhasil.
- [ ] Persetujuan kedua atas pending yang sama ditolak karena status bukan pending.
- [ ] Penolakan pending tanpa alasan ditolak.
- [ ] Audit log dengan `actorUid` orang lain ditolak.

## Uji integrasi portal/admin

- [x] Portal query banner memakai `mosqueId ==` + `isActive == true` + orderBy sortOrder.
- [x] Portal query event memakai `mosqueId ==` + `isActive == true` + orderBy startsAt.
- [x] Portal query public transactions memakai `mosqueId ==` + status `posted` + orderBy date desc.
- [x] Admin query membership memakai filter `mosqueId == masjid-pilot`.
- [x] Portal tidak pernah query `transactions` atau `pending_infaq` (hanya membuat pending).
- [x] Portal menangani Firestore kosong/offline/rules belum deploy dengan data contoh/cache per bagian.
- [x] Admin menulis `createdBy == uid` pada banner/event/petugas/transaksi.
- [x] Admin menulis `updatedBy == uid` pada config, dashboard summary (semua penulis), dan void transaksi.
- [x] Admin menyetujui infaq dalam satu transaksi: pending approved + transaksi `infaq_{pendingId}` + public transaction + dashboard summary + audit log.
- [x] Admin void dalam satu transaksi: transaksi asli void + public transaction void + dashboard summary + audit log.
- [x] Admin tidak menawarkan delete transaksi; hanya void beralasan (maks 500).
- [x] Admin memvalidasi elemen `finance.bankAccounts` (maks 5), `boardMembers` (maks 30), `facilities` (maks 50), dan flag `features` eksplisit sebelum menulis.
- [ ] Upload bukti transfer tidak memakai URL publik permanen tanpa pertimbangan privasi.
- [ ] Form pending infaq memiliki anti-spam di luar rules, misalnya Turnstile/App Check dan batas percobaan di UI.

## Uji operasional sebelum peluncuran

- [ ] `node tests/rules.test.mjs` lulus di emulator lokal/CI sebelum deploy.
- [ ] Deploy berurutan: indexes (tunggu Ready) → rules → admin/portal.
- [ ] Rules dan indexes dideploy dari folder ini oleh koordinator.
- [ ] Sesudah deploy rules, Simpan Video dan Simpan Pengaturan admin asli berhasil sekali (bukti rules live sama dengan lokal).
- [ ] Seed contoh hanya dijalankan sebelum data asli masuk.
- [ ] Bootstrap admin pertama dan admin cadangan selesai.
- [ ] Email resmi masjid menjadi owner/backup owner project.
- [ ] API key web dibatasi ke domain portal/admin dan API yang diperlukan.
- [ ] Kuota Spark dipantau: reads, writes, deletes, storage, dan Authentication.
- [ ] Backup/export Firestore diuji, termasuk prosedur restore ke project uji.
- [ ] Cloudinary, bila nanti dipakai, memiliki preset upload terbatas dan folder terpisah untuk bukti sensitif.
- [ ] Repo admin diubah private sebelum data/kode sensitif bertambah, dengan catatan salinan publik lama tidak dapat ditarik kembali.
