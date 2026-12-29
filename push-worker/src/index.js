// Pengirim notifikasi push pengumuman masjid (Cloudflare Workers gratis).
// Admin humas membaca daftar penerima dari Firestore (rules admin/humas),
// lalu mengirimnya ke Worker ini dengan kunci pengirim (X-Send-Secret).
// Worker tidak menyimpan data jamaah dan tidak punya akses Firebase.
import { buildPushPayload } from '@block65/webcrypto-web-push';

const json = (obj, status, origin) => new Response(JSON.stringify(obj), {
  status,
  headers: {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Content-Type, X-Send-Secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  },
});

export default {
  async fetch(request, env) {
    const origin = env.ALLOWED_ORIGIN || 'https://admin-baiturrahman.pages.dev';
    if (request.method === 'OPTIONS') return json({}, 204, origin);
    if (request.method !== 'POST') return json({ error: 'Hanya POST.' }, 405, origin);
    if (!env.SEND_SECRET || request.headers.get('X-Send-Secret') !== env.SEND_SECRET) {
      return json({ error: 'Kunci pengirim salah.' }, 401, origin);
    }
    let payload;
    try { payload = await request.json(); } catch { return json({ error: 'Isi tidak valid.' }, 400, origin); }
    const { title, body, url, subscriptions } = payload || {};
    if (!title || !body || !Array.isArray(subscriptions) || subscriptions.length === 0) {
      return json({ error: 'Judul, isi, dan penerima wajib ada.' }, 400, origin);
    }
    if (subscriptions.length > 2000) return json({ error: 'Penerima terlalu banyak sekali kirim.' }, 400, origin);

    const vapid = {
      subject: env.VAPID_SUBJECT,
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
    };
    const message = JSON.stringify({
      title: String(title).slice(0, 120),
      body: String(body).slice(0, 500),
      url: typeof url === 'string' && url.startsWith('https://') ? url : '/',
    });

    let sent = 0;
    let failed = 0;
    const gone = [];
    for (const sub of subscriptions) {
      try {
        const pushPayload = await buildPushPayload(
          { data: message, options: { ttl: 86400 } }, sub, vapid,
        );
        const res = await fetch(sub.endpoint, pushPayload);
        if (res.ok || res.status === 201) sent += 1;
        else {
          failed += 1;
          if (res.status === 404 || res.status === 410) gone.push(sub.endpoint);
        }
      } catch { failed += 1; }
    }
    return json({ sent, failed, gone }, 200, origin);
  },
};
