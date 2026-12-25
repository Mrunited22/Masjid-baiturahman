#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => readFile(path.join(here, name), 'utf8');
const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
};

const [rules, firebaseJsonRaw, indexesRaw, seedRaw, rcRaw] = await Promise.all([
  read('firestore.rules'),
  read('firebase.json'),
  read('firestore.indexes.json'),
  read('seed.example.json'),
  read('.firebaserc.example'),
]);

let firebaseJson;
let indexes;
let seed;
try { firebaseJson = JSON.parse(firebaseJsonRaw); } catch { failures.push('firebase.json bukan JSON valid'); }
try { indexes = JSON.parse(indexesRaw); } catch { failures.push('firestore.indexes.json bukan JSON valid'); }
try { seed = JSON.parse(seedRaw); } catch { failures.push('seed.example.json bukan JSON valid'); }
try { JSON.parse(rcRaw); } catch { failures.push('.firebaserc.example bukan JSON valid'); }

check(rules.startsWith("rules_version = '2';"), 'rules_version 2 tidak ditemukan');
const rulesWithoutComments = rules
  .split('\n')
  .map((line) => (line.trimStart().startsWith('//') ? '' : line))
  .join('\n');
check((rulesWithoutComments.match(/\{/g) || []).length === (rulesWithoutComments.match(/\}/g) || []).length, 'Kurung kurawal rules tidak seimbang');
check((rulesWithoutComments.match(/\(/g) || []).length === (rulesWithoutComments.match(/\)/g) || []).length, 'Kurung biasa rules tidak seimbang');

for (const required of [
  'match /memberships/{membershipId}',
  'match /users/{uid}',
  'match /mosques/{mosqueId}',
  'match /meta/config',
  'match /meta/dashboard_summary',
  'match /banners/{bannerId}',
  'match /events/{eventId}',
  'match /friday_officers/{officerId}',
  'match /public_transactions/{transactionId}',
  'match /transactions/{transactionId}',
  'match /pending_infaq/{pendingId}',
  'match /audit_logs/{logId}',
  'match /{document=**}',
  'allow read, write: if false;',
]) {
  check(rules.includes(required), `Rules kehilangan: ${required}`);
}

check(!/allow\s+read,\s*write:\s*if\s+true/.test(rules), 'Rules mengandung allow read, write: if true');
check(!/allow\s+write:\s*if\s+true/.test(rules), 'Rules mengandung allow write: if true');
check(rules.includes("request.resource.data.createdBy == request.auth.uid"), 'Validasi createdBy == uid tidak ditemukan');
check(rules.includes("approvedInfaqTransactionExists"), 'Pengaman persetujuan infaq deterministik tidak ditemukan');
check(rules.includes("unchanged(['finance']) || isAdmin(mosqueId)"), 'Pengaman finance admin-only tidak ditemukan');
check(rules.includes('function validPortalContent(content)'), 'Validasi content portal tidak ditemukan');
check(rules.includes('function isSystemTimestamp(value)'), 'Timestamp sistem == request.time tidak ditemukan');
check(!rules.includes('isRecentTimestamp'), 'isRecentTimestamp lama masih ada');
check(rules.includes("'featuresVersion'"), 'featuresVersion belum diterima rules');
check(rules.includes('isMonthKey(data.monthKey)'), 'monthKey summary belum divalidasi');
check(rules.includes("'openingBalances'"), 'openingBalances summary belum diterima rules');
check(rules.includes("'publicDescription'"), 'publicDescription transaksi belum diterima rules');
check(rules.includes('validBankAccountAt(finance.bankAccounts, 4)'), 'bankAccounts indeks tetap 0..4 belum divalidasi');
check(!rules.includes("'entityType'"), 'Skema audit entityType lama masih diterima');
check(!rules.includes("'summary', 'detail', 'metadata'"), 'Skema audit lama masih diterima');
check(rules.includes("!('content' in data) || validPortalContent(data.content)"), 'Content portal belum opsional di validConfig');

if (firebaseJson) {
  check(Boolean(firebaseJson.firestore), 'firebase.json tidak memiliki firestore');
  check(!firebaseJson.hosting, 'firebase.json tidak boleh memuat hosting pada paket ini');
  check(!firebaseJson.functions, 'firebase.json tidak boleh memuat functions pada paket ini');
  check(!firebaseJson.storage, 'firebase.json tidak boleh memuat storage pada paket ini');
}
if (indexes) {
  const shape = (indexes.indexes || []).map((ix) =>
    `${ix.collectionGroup}:${(ix.fields || []).map((f) => `${f.fieldPath}:${f.order}`).join(',')}`);
  const expected = [
    'banners:mosqueId:ASCENDING,isActive:ASCENDING,sortOrder:ASCENDING',
    'events:mosqueId:ASCENDING,isActive:ASCENDING,startsAt:ASCENDING',
    'friday_officers:mosqueId:ASCENDING,date:ASCENDING',
    'public_transactions:mosqueId:ASCENDING,status:ASCENDING,date:DESCENDING',
  ];
  check(JSON.stringify(shape) === JSON.stringify(expected),
    `Indexes harus tepat 4 composite query portal, ditemukan: ${shape.join(' | ')}`);
}
if (seed) {
  check(Array.isArray(seed.documents), 'Seed documents bukan array');
  for (const doc of seed.documents || []) {
    check(doc.path.startsWith('mosques/masjid-pilot/'), `Path seed di luar pilot: ${doc.path}`);
    check(doc.path.split('/').length % 2 === 0, `Path seed bukan path dokumen: ${doc.path}`);
  }
  const seedText = JSON.stringify(seed).toLowerCase();
  check(!seedText.includes('password'), 'Seed mengandung kata password');
  check(!seedText.includes('private_key'), 'Seed mengandung private_key');
  check(!seedText.includes('public_transactions'), 'Seed sengaja tidak boleh memuat transaksi publik contoh');
  const seedConfig = (seed.documents || []).find((doc) => doc.path.endsWith('/meta/config'))?.data;
  check(Boolean(seedConfig?.content), 'Seed config belum memiliki content portal kosong');
  check(Array.isArray(seedConfig?.content?.youtubeVideos), 'Seed content.youtubeVideos bukan array');
  check(seedConfig?.content?.renovation?.current === 0 && seedConfig?.content?.renovation?.target === 0, 'Seed target renovasi harus nol');
}

if (failures.length) {
  console.error('VALIDASI STATIS GAGAL:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('VALIDASI STATIS LULUS');
console.log('- JSON valid: firebase.json, firestore.indexes.json, seed.example.json, .firebaserc.example');
console.log('- Struktur dasar rules dan path wajib ditemukan');
console.log('- Tidak ada allow read/write if true');
console.log('- Seed hanya path pilot contoh dan tanpa transaksi publik palsu');
console.log('Catatan: ini bukan pengujian emulator dan tidak membuktikan rules lolos kompilasi Firebase.');
