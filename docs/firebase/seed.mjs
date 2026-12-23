#!/usr/bin/env node
/**
 * Seed contoh Aplikasi Masjid Pilot.
 *
 * Default: dry-run, tidak menulis apa pun.
 * Menulis hanya bila semua syarat terpenuhi:
 *   node seed.mjs --write --confirm-project aplikasi-masjid-pilot
 * dan GOOGLE_APPLICATION_CREDENTIALS menunjuk file service account lokal
 * di luar repo. Jangan commit file kredensial tersebut.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const seedPath = path.join(here, 'seed.example.json');
const args = new Set(process.argv.slice(2));
const write = args.has('--write');
const confirmIndex = process.argv.indexOf('--confirm-project');
const confirmedProject = confirmIndex >= 0 ? process.argv[confirmIndex + 1] : '';
const expectedProject = 'aplikasi-masjid-pilot';

const raw = await readFile(seedPath, 'utf8');
const seed = JSON.parse(raw);

if (!Array.isArray(seed.documents) || seed.documents.length === 0) {
  throw new Error('seed.example.json tidak memiliki documents.');
}

for (const doc of seed.documents) {
  if (!doc.path || typeof doc.path !== 'string' || !doc.data || typeof doc.data !== 'object') {
    throw new Error(`Dokumen seed tidak valid: ${JSON.stringify(doc).slice(0, 200)}`);
  }
  const segments = doc.path.split('/');
  if (segments.length % 2 !== 0 || segments.some((s) => !s)) {
    throw new Error(`Path dokumen Firestore tidak valid: ${doc.path}`);
  }
  if (!doc.path.startsWith('mosques/masjid-pilot/')) {
    throw new Error(`Seed hanya boleh menulis pilot contoh: ${doc.path}`);
  }
}

console.log(`Seed contoh: ${seed.documents.length} dokumen`);
for (const doc of seed.documents) console.log(`- ${doc.path}`);

if (!write) {
  console.log('\nDRY-RUN: tidak ada data yang ditulis.');
  console.log('Untuk menulis, koordinator harus menjalankan dengan --write --confirm-project aplikasi-masjid-pilot dan kredensial Admin SDK lokal.');
  process.exit(0);
}

if (confirmedProject !== expectedProject) {
  throw new Error(`Penulisan dibatalkan. Tambahkan --confirm-project ${expectedProject}`);
}
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  throw new Error('GOOGLE_APPLICATION_CREDENTIALS belum diatur. Simpan service account di luar repo.');
}

let admin;
try {
  admin = await import('firebase-admin');
} catch {
  throw new Error('Paket firebase-admin belum terpasang. Pasang hanya di lingkungan koordinator, jangan commit kredensial.');
}

admin.initializeApp({
  credential: admin.credential.applicationDefault(),
  projectId: expectedProject,
});

function convert(value) {
  if (Array.isArray(value)) return value.map(convert);
  if (value && typeof value === 'object') {
    if (Object.keys(value).length === 1 && typeof value._timestamp === 'string') {
      return admin.firestore.Timestamp.fromDate(new Date(value._timestamp));
    }
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, convert(v)]));
  }
  return value;
}

const db = admin.firestore();
const batch = db.batch();
for (const doc of seed.documents) {
  // merge:false membuat seed deterministik. Jalankan hanya sebelum data asli
  // dimasukkan, karena dokumen contoh pada path yang sama akan ditimpa.
  batch.set(db.doc(doc.path), convert(doc.data), { merge: false });
}
await batch.commit();
console.log(`Selesai menulis ${seed.documents.length} dokumen contoh ke ${expectedProject}.`);
