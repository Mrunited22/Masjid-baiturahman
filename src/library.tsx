import { useEffect, useRef, useState } from 'react';
import { BookOpen, Bookmark, ChevronLeft, ChevronRight, Library, MoonStar, Play, Search } from 'lucide-react';

/* Paket 2: Qur'an offline, Perpustakaan, Barzanji, Doa & Dzikir, Notifikasi.
   Teks Qur'an diambil saat runtime dari AlQuran Cloud (Arab Utsmani sumber
   Tanzil, terjemahan Indonesia Kemenag), lalu disimpan di IndexedDB HP
   jamaah: sesudah pertama dibuka bisa dibaca offline. Atribusi tampil di
   halaman Qur'an. Terjemahan Kemenag nonkomersial untuk pilot masjid. */

export const VAPID_PUBLIC_KEY =
  'BGh15xic7A8mgxOrbsZbOyyTk97DqRwzbTFnyPOT_5f6jDDB4baddGKB6SWvCHJatwbApv__VQxIDlqa9fvnvYQ';

/* ---------- cache IndexedDB sederhana ---------- */
function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('portal-masjid-bacaan', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('bacaan');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const db = await idb();
    return await new Promise((resolve) => {
      const r = db.transaction('bacaan').objectStore('bacaan').get(key);
      r.onsuccess = () => resolve((r.result as T) ?? null);
      r.onerror = () => resolve(null);
    });
  } catch { return null; }
}
async function cacheSet(key: string, value: unknown) {
  try {
    const db = await idb();
    db.transaction('bacaan', 'readwrite').objectStore('bacaan').put(value, key);
  } catch { /* offline cache gagal tidak menggugurkan bacaan */ }
}

/* ---------- Qur'an ---------- */
interface SurahMeta { number: number; name: string; englishName: string; englishNameTranslation: string; numberOfAyahs: number; revelationType: string }
interface Ayah { number: number; numberInSurah: number; arab: string; terjemah: string }

async function fetchSurahList(): Promise<SurahMeta[]> {
  const cached = await cacheGet<SurahMeta[]>('daftar-surah');
  if (cached?.length === 114) return cached;
  const res = await fetch('https://api.alquran.cloud/v1/surah');
  const json = await res.json();
  const list = json.data as SurahMeta[];
  if (list?.length === 114) void cacheSet('daftar-surah', list);
  return list;
}
async function fetchSurah(n: number): Promise<Ayah[]> {
  const key = `surah-${n}`;
  const cached = await cacheGet<Ayah[]>(key);
  if (cached?.length) return cached;
  const res = await fetch(
    `https://api.alquran.cloud/v1/surah/${n}/editions/quran-uthmani,id.indonesian`,
  );
  const json = await res.json();
  const [arabEd, idEd] = json.data;
  const ayat: Ayah[] = arabEd.ayahs.map((a: { number: number; numberInSurah: number; text: string }, i: number) => ({
    number: a.number,
    numberInSurah: a.numberInSurah,
    arab: a.text,
    terjemah: idEd.ayahs[i]?.text ?? '',
  }));
  void cacheSet(key, ayat);
  return ayat;
}

const LAST_KEY = 'quran-terakhir-dibaca';
const FONT_KEY = 'quran-ukuran-huruf';

export function QuranPage() {
  const [list, setList] = useState<SurahMeta[]>([]);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<SurahMeta | null>(null);
  const [ayat, setAyat] = useState<Ayah[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [font, setFont] = useState(() => Number(localStorage.getItem(FONT_KEY)) || 28);
  const [last, setLast] = useState<{ surah: number; name: string; ayah: number } | null>(() => {
    try { return JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); } catch { return null; }
  });
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    fetchSurahList().then(setList).catch(() => setError('Daftar surah belum termuat. Periksa internet, lalu buka lagi.'));
  }, []);

  const buka = async (s: SurahMeta, keAyat = 1) => {
    setOpen(s); setLoading(true); setError(''); setAyat([]);
    try {
      const data = await fetchSurah(s.number);
      setAyat(data);
      const mark = { surah: s.number, name: s.englishName, ayah: keAyat };
      setLast(mark); localStorage.setItem(LAST_KEY, JSON.stringify(mark));
      window.setTimeout(() => {
        document.getElementById(`ayat-${keAyat}`)?.scrollIntoView({ block: 'start' });
      }, 80);
    } catch {
      setError('Surah ini belum tersimpan dan internet tidak ada. Buka sekali saat online, sesudah itu bisa offline.');
    } finally { setLoading(false); }
  };

  const tandai = (s: SurahMeta, ayah: number) => {
    const mark = { surah: s.number, name: s.englishName, ayah };
    setLast(mark); localStorage.setItem(LAST_KEY, JSON.stringify(mark));
  };

  const putar = (globalAyah: number) => {
    audioRef.current?.pause();
    const audio = new Audio(`https://cdn.islamic.network/quran/audio/128/ar.alafasy/${globalAyah}.mp3`);
    audioRef.current = audio;
    void audio.play().catch(() => setError('Audio belum bisa diputar, periksa internet.'));
  };

  if (open) {
    return (
      <section className="card" aria-label={`Surah ${open.englishName}`}>
        <button type="button" className="back-btn" onClick={() => setOpen(null)}>
          <ChevronLeft size={17} /> Daftar Surah
        </button>
        <div className="card-head">
          <div className="card-title">{open.number}. {open.englishName} <span className="arab-inline">{open.name}</span></div>
          <span className="muted">{open.numberOfAyahs} ayat</span>
        </div>
        <div className="font-row">
          <span>Ukuran huruf</span>
          <button type="button" className="btn-chip" onClick={() => { const v = Math.max(20, font - 2); setFont(v); localStorage.setItem(FONT_KEY, String(v)); }}>A-</button>
          <button type="button" className="btn-chip" onClick={() => { const v = Math.min(44, font + 2); setFont(v); localStorage.setItem(FONT_KEY, String(v)); }}>A+</button>
        </div>
        {loading && <p className="muted">Memuat surah…</p>}
        {error && <p className="inline-note">{error}</p>}
        {ayat.map((a) => (
          <article key={a.numberInSurah} id={`ayat-${a.numberInSurah}`} className="ayah">
            <div className="ayah-head">
              <span className="ayah-num">{a.numberInSurah}</span>
              <button type="button" className="btn-chip" onClick={() => putar(a.number)} aria-label={`Putar ayat ${a.numberInSurah}`}>
                <Play size={13} /> Dengar
              </button>
              <button type="button" className="btn-chip" onClick={() => tandai(open, a.numberInSurah)}>
                <Bookmark size={13} /> Tandai
              </button>
            </div>
            <p className="arab ayah-arab" style={{ fontSize: font }}>{a.arab}</p>
            <p className="ayah-terjemah">{a.terjemah}</p>
          </article>
        ))}
        <p className="muted small">Teks Arab: Tanzil (Utsmani). Terjemahan: Kementerian Agama RI, untuk pemakaian nonkomersial pilot masjid. Audio: Mishary Rashid Alafasy, diputar online.</p>
      </section>
    );
  }

  const shown = list.filter((s) =>
    !query || s.englishName.toLowerCase().includes(query.toLowerCase())
    || String(s.number) === query.trim());
  return (
    <section className="card" aria-label="Al-Qur'an">
      <div className="card-head"><div className="card-title"><BookOpen size={17} /> Al-Qur'an</div></div>
      <p className="muted">Surah yang sudah dibuka tersimpan di HP dan bisa dibaca offline.</p>
      {last && (
        <button type="button" className="menu-item" onClick={() => {
          const s = list.find((x) => x.number === last.surah);
          if (s) void buka(s, last.ayah);
        }}>
          <span className="menu-label"><Bookmark size={18} /> Terakhir dibaca: {last.name} ayat {last.ayah}</span>
        </button>
      )}
      <label className="search-row">
        <Search size={16} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari surah atau nomor…" aria-label="Cari surah" />
      </label>
      {error && <p className="inline-note">{error}</p>}
      <div className="surah-list">
        {shown.map((s) => (
          <button key={s.number} type="button" className="surah-item" onClick={() => void buka(s)}>
            <span className="surah-num">{s.number}</span>
            <span className="surah-copy">
              <strong>{s.englishName}</strong>
              <small>{s.englishNameTranslation} · {s.numberOfAyahs} ayat · {s.revelationType === 'Meccan' ? 'Makkiyah' : 'Madaniyah'}</small>
            </span>
            <span className="arab-inline surah-arab">{s.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/* ---------- Perpustakaan ---------- */
export interface LibraryLink { id: string; title: string; category: string; url: string; note?: string }

const PANDUAN: { category: string; title: string; body: string[] }[] = [
  {
    category: 'Panduan Ibadah', title: 'Panduan Wudhu Ringkas',
    body: [
      'Niat wudhu di dalam hati, lalu membaca basmalah.',
      'Basuh kedua tangan sampai pergelangan tiga kali, berkumur dan menghirup air ke hidung.',
      'Basuh wajah tiga kali, lalu kedua tangan sampai siku, mulai dari kanan.',
      'Usap sebagian kepala dan kedua telinga.',
      'Basuh kedua kaki sampai mata kaki, mulai dari kanan.',
      'Tertib berurutan. Sesudah wudhu disunnahkan membaca doa: Asyhadu an laa ilaaha illallaah wahdahu laa syariika lah, wa asyhadu anna Muhammadan abduhu wa rasuuluh.',
    ],
  },
  {
    category: 'Panduan Ibadah', title: 'Panduan Shalat Ringkas',
    body: [
      'Shalat lima waktu: Subuh 2 rakaat, Zuhur 4, Asar 4, Magrib 3, Isya 4.',
      'Syarat: suci dari hadas dan najis, menutup aurat, masuk waktu, menghadap kiblat.',
      'Rukun pokok: niat, takbiratul ihram, berdiri bagi yang mampu, membaca Al-Fatihah, rukuk, iktidal, sujud dua kali, duduk di antara dua sujud, tasyahud akhir, shalawat, salam, dan tertib.',
      'Bacaan dan gerakan dipelajari bertahap bersama ustaz di masjid; panduan ringkas ini pengingat, bukan pengganti belajar langsung.',
    ],
  },
  {
    category: 'Panduan Ibadah', title: 'Panduan Puasa Ringkas',
    body: [
      'Puasa Ramadan wajib bagi muslim balig berakal yang mampu; niat dilakukan pada malam hari.',
      'Menahan diri dari makan, minum, dan pembatal puasa sejak fajar sampai magrib.',
      'Yang sakit atau safar boleh berbuka dan mengganti di hari lain; yang tidak mampu seterusnya membayar fidyah.',
      'Sunnah: menyegerakan berbuka, mengakhirkan sahur, memperbanyak Qur\u2019an, sedekah, dan i\u2019tikaf di sepuluh malam terakhir.',
    ],
  },
  {
    category: 'Panduan Ibadah', title: 'Panduan Zakat Ringkas',
    body: [
      'Zakat fitrah: satu sha\u2019 makanan pokok per jiwa, ditunaikan sebelum shalat Idulfitri.',
      'Zakat mal: harta mencapai nisab dan haul satu tahun, kadar umumnya 2,5 persen.',
      'Nisab emas setara 85 gram emas; perak 595 gram; hasil pertanian dan ternak ada ketentuannya sendiri.',
      'Hitung dan salurkan lewat amil masjid agar tercatat dan sampai ke mustahik; tanyakan ke bendahara untuk kasus khusus.',
    ],
  },
];

export function LibraryPage({ links, goBarzanji, goDoa }: {
  links: LibraryLink[]; goBarzanji: () => void; goDoa: () => void;
}) {
  const [openTitle, setOpenTitle] = useState('');
  const categories = [...new Set([...PANDUAN.map((p) => p.category), ...links.map((l) => l.category || 'Lainnya')])];
  return (
    <section className="card" aria-label="Perpustakaan">
      <div className="card-head"><div className="card-title"><Library size={17} /> Perpustakaan</div></div>
      <button type="button" className="menu-item" onClick={goBarzanji}>
        <span className="menu-label">
          <span className="layanan-icon"><BookOpen size={19} aria-hidden="true" /></span>
          <span className="layanan-copy"><span>Maulid Barzanji</span><small>Arab per bab · tersimpan offline</small></span>
        </span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
      <button type="button" className="menu-item" onClick={goDoa}>
        <span className="menu-label">
          <span className="layanan-icon"><MoonStar size={19} aria-hidden="true" /></span>
          <span className="layanan-copy"><span>Doa &amp; Dzikir</span><small>Pagi, petang, harian, tasbih</small></span>
        </span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
      <a className="menu-item" href="https://archive.org/stream/KajianKitabArbainNawawi/TerjemahHaditsArbainAn-nawawiyah_djvu.txt" target="_blank" rel="noreferrer">
        <span className="menu-label">
          <span className="layanan-icon"><BookOpen size={19} aria-hidden="true" /></span>
          <span className="layanan-copy"><span>Arba'in Nawawi</span><small>42 hadis, terjemahan Indonesia (e-book nonkomersial, atribusi di dalam teks) · online</small></span>
        </span>
        <ChevronRight size={18} aria-hidden="true" />
      </a>
      {categories.map((cat) => (
        <div key={cat}>
          <h3 className="section-title">{cat}</h3>
          {PANDUAN.filter((p) => p.category === cat).map((p) => (
            <div key={p.title}>
              <button type="button" className="menu-item" onClick={() => setOpenTitle(openTitle === p.title ? '' : p.title)}>
                <span className="menu-label">
                  <span className="layanan-icon"><BookOpen size={19} aria-hidden="true" /></span>
                  <span className="layanan-copy"><span>{p.title}</span><small>Offline</small></span>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
              {openTitle === p.title && p.body.map((line, i) => <p key={i} className="lib-body">{line}</p>)}
            </div>
          ))}
          {links.filter((l) => (l.category || 'Lainnya') === cat).map((l) => (
            <a key={l.id} className="menu-item" href={l.url} target="_blank" rel="noreferrer">
              <span className="menu-label">
                <span className="layanan-icon"><BookOpen size={19} aria-hidden="true" /></span>
                <span className="layanan-copy"><span>{l.title}</span><small>{l.note || 'Tautan dari pengurus'} · online</small></span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </a>
          ))}
        </div>
      ))}
      <p className="muted small">Panduan ibadah ditulis ringkas oleh pengurus aplikasi sebagai pengingat. Kitab berhak cipta tidak disalin; humas menambah tautan bacaan yang izinnya jelas dari admin.</p>
    </section>
  );
}

/* ---------- Barzanji (Arab saja; terjemahan bebas belum ketemu) ---------- */
const BARZANJI: { bab: string; arab: string }[] = [
  {
    bab: 'Bab 1 — Abtadiul Imla',
    arab: 'بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيْمِ اَبْتَدِئُ الْإِمْلَاءَ بِاسْمِ الذَّاتِ الْعَلِيَّةِ مُسْتَدِرًّا فَيْضَ الْبَرَكَاتِ عَلـٰى مَا أَنَالَهُ وَأَوْلَاهُ ۞ وَأُثَنِّي بِحَمْدٍ مَوَارِدُهُ سَائِغَةٌ هَنِيَّةٌ مُمْتَطِيًا مِنَ الشُّكْرِ الْجَمِيْلِ مَطَايَاهُ ۞ وَأُصَلِّيْ وَأُسَلِّمُ عَلَى النُّوْرِ الْمَوْصُوْفِ بِالتَّقَدُّمِ وَالْأَوَّلِيَّةِ، الْمُنْتَقِلِ فِي الْغُرَرِ الْكَرِيْمَةِ وَالْجِبَاهِ ۞ وَأَسْتَمْنِحُ اللهَ تَعَالـٰى رِضْوَانًا يَخُصُّ الْعِتْرَةَ الطَّاهِرَةَ النَّبَوِيَّةَ وَيَعُمُّ الصَّحَابَةَ وَالْأَتْبَاعَ وَمَنْ وَالَاهُ ۞ وَأَسْتَجْدِيْهِ هِدَايَةً لِسُلُوْكِ السُّبُلِ الْوَاضِحَةِ الْجَلِيَّةِ وَحِفْظًا مِنَ الْغَوَايَةِ فِي خِطَطِ الْخَطَأِ وَخُطَاهُ ۞ وَأَنْشُرُ مِنْ قِصَّةِ الْمَوْلِدِ النَّبَوِيِّ بُرُوْدًا حِسَانًا عَبْقَرِيَّةً نَاظِمًا مِنَ النَّسَبِ الشَّرِيْفِ عِقْدًا تُحَلَّى الْمَسَامِعُ بِحُلَاهُ ۞ وَأَسْتَعِيْنُ بِحَوْلِ اللهِ وَقُوَّتِهِ الْقَوِيَّةِ؛ فَإِنَّهُ لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللهِ',
  },
  {
    bab: 'Mahalul Qiyam — Ya Nabi Salam Alaika',
    arab: 'يَا نَبِيْ سَلَامْ عَلَيْكَ ۞ يَا رَسُوْلْ سَلَامْ عَلَيْكَ ۞ يَا حَبِيْبْ سَلَامْ عَلَيْكَ ۞ صَلَوَاتُ اللهْ عَلَيْكَ ۞ أَشْرَقَ الْبَدْرُ عَلَيْنَا ۞ فَاخْتَفَتْ مِنْهُ الْبُدُوْرُ ۞ مِثْلَ حُسْنِكَ مَا رَأَيْنَا ۞ قَطُّ يَا وَجْهَ السُّرُوْرِ ۞ أَنْتَ شَمْسٌ أَنْتَ بَدْرٌ ۞ أَنْتَ نُوْرٌ فَوْقَ نُوْرٍ ۞ أَنْتَ إِكْسِيْرٌ وَغَالِيْ ۞ أَنْتَ مِصْبَاحُ الصُّدُوْرِ',
  },
];

export function BarzanjiPage() {
  const [font, setFont] = useState(26);
  return (
    <section className="card" aria-label="Maulid Barzanji">
      <div className="card-head"><div className="card-title"><BookOpen size={17} /> Maulid Barzanji</div></div>
      <p className="muted">Karya Syaikh Ja'far bin Hasan al-Barzanji. Bab awal dan Mahalul Qiyam tersedia offline; bab berikutnya ditambah bertahap dari teks yang terverifikasi, terjemahan menyusul bila sumber bebasnya jelas.</p>
      <div className="font-row">
        <span>Ukuran huruf</span>
        <button type="button" className="btn-chip" onClick={() => setFont(Math.max(20, font - 2))}>A-</button>
        <button type="button" className="btn-chip" onClick={() => setFont(Math.min(42, font + 2))}>A+</button>
      </div>
      {BARZANJI.map((b) => (
        <article key={b.bab} className="ayah">
          <h3 className="section-title">{b.bab}</h3>
          <p className="arab ayah-arab" style={{ fontSize: font }}>{b.arab}</p>
        </article>
      ))}
    </section>
  );
}

/* ---------- Doa & Dzikir + Tasbih ---------- */
const DZIKIR: { title: string; items: { arab: string; latin: string; arti: string; ulang: string }[] }[] = [
  {
    title: 'Dzikir Pagi & Petang (ringkas)',
    items: [
      { arab: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ', latin: 'Ashbahnaa wa ashbahal mulku lillaah, walhamdu lillaah, laa ilaaha illallaahu wahdahu laa syariika lah', arti: 'Kami memasuki pagi dan kerajaan hanya milik Allah; segala puji bagi Allah, tiada tuhan selain Allah semata, tiada sekutu bagi-Nya. (Petang: ganti ashbahnaa menjadi amsainaa)', ulang: '1x' },
      { arab: 'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ', latin: 'Allaahumma bika ashbahnaa, wa bika amsainaa, wa bika nahyaa, wa bika namuutu, wa ilaikan nusyuur', arti: 'Ya Allah, dengan-Mu kami berpagi, dengan-Mu kami berpetang, dengan-Mu kami hidup dan mati, dan kepada-Mu kebangkitan.', ulang: '1x' },
      { arab: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', latin: 'Subhaanallaahi wa bihamdih', arti: 'Mahasuci Allah dan dengan memuji-Nya.', ulang: '100x' },
      { arab: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ', latin: 'Laa ilaaha illallaahu wahdahu laa syariika lah, lahul mulku wa lahul hamdu, wa huwa alaa kulli syai-in qadiir', arti: 'Tiada tuhan selain Allah semata, tiada sekutu bagi-Nya; milik-Nya kerajaan dan pujian, Dia Mahakuasa atas segala sesuatu.', ulang: '10x' },
      { arab: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ، وَهُوَ السَّمِيعُ الْعَلِيمُ', latin: 'Bismillaahil ladzii laa yadhurru ma\u2019asmihi syai-un fil ardhi wa laa fis samaa-i, wa huwas samii\u2019ul aliim', arti: 'Dengan nama Allah yang bersama nama-Nya tidak ada sesuatu pun di bumi dan langit yang membahayakan; Dia Maha Mendengar lagi Maha Mengetahui.', ulang: '3x' },
      { arab: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا', latin: 'Radhiitu billaahi rabbaa, wa bil islaami diinaa, wa bi Muhammadin shallallaahu alaihi wa sallama nabiyyaa', arti: 'Aku ridha Allah sebagai Rabb, Islam sebagai agama, dan Muhammad shallallahu alaihi wasallam sebagai nabi.', ulang: '3x' },
    ],
  },
  {
    title: 'Doa Harian',
    items: [
      { arab: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا', latin: 'Allaahumma innii as-aluka ilman naafi\u2019aa, wa rizqan thayyibaa, wa amalan mutaqabbalaa', arti: 'Ya Allah, aku memohon ilmu yang bermanfaat, rezeki yang baik, dan amal yang diterima. (sesudah Subuh)', ulang: '1x' },
      { arab: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا', latin: 'Bismikallaahumma amuutu wa ahyaa', arti: 'Dengan nama-Mu ya Allah aku mati dan aku hidup. (sebelum tidur)', ulang: '1x' },
      { arab: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ', latin: 'Alhamdu lillaahil ladzii ahyaanaa ba\u2019da maa amaatanaa wa ilaihin nusyuur', arti: 'Segala puji bagi Allah yang menghidupkan kami sesudah mematikan kami, dan kepada-Nya kebangkitan. (bangun tidur)', ulang: '1x' },
      { arab: 'اللَّهُمَّ بَارِكْ لَنَا فِيمَا رَزَقْتَنَا وَقِنَا عَذَابَ النَّارِ', latin: 'Allaahumma baarik lanaa fiimaa razaqtanaa wa qinaa adzaaban naar', arti: 'Ya Allah, berkahilah rezeki yang Engkau berikan kepada kami dan lindungi kami dari azab neraka. (sebelum makan)', ulang: '1x' },
      { arab: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ', latin: 'Rabbanaa aatinaa fid dunyaa hasanah, wa fil aakhirati hasanah, wa qinaa adzaaban naar', arti: 'Wahai Rabb kami, berilah kami kebaikan di dunia dan kebaikan di akhirat, dan lindungi kami dari azab neraka.', ulang: '1x' },
    ],
  },
];

export function DoaPage() {
  const [count, setCount] = useState(0);
  const [target, setTarget] = useState(33);
  return (
    <section className="card" aria-label="Doa dan Dzikir">
      <div className="card-head"><div className="card-title"><MoonStar size={17} /> Doa &amp; Dzikir</div></div>
      {DZIKIR.map((group) => (
        <div key={group.title}>
          <h3 className="section-title">{group.title}</h3>
          {group.items.map((d, i) => (
            <article key={i} className="ayah">
              <p className="arab ayah-arab" style={{ fontSize: 24 }}>{d.arab}</p>
              <p className="muted">{d.latin} · {d.ulang}</p>
              <p className="ayah-terjemah">{d.arti}</p>
            </article>
          ))}
        </div>
      ))}
      <h3 className="section-title">Tasbih Digital</h3>
      <div className="font-row">
        {[33, 100, 1000].map((t) => (
          <button key={t} type="button" className="btn-chip" onClick={() => { setTarget(t); setCount(0); }}>
            Target {t}
          </button>
        ))}
      </div>
      <button type="button" className="tasbih" onClick={() => setCount((c) => (c + 1 > target ? 1 : c + 1))}>
        <strong>{count}</strong>
        <span>dari {target} · ketuk untuk menghitung</span>
      </button>
      <button type="button" className="btn-chip" onClick={() => setCount(0)}>Ulang dari nol</button>
    </section>
  );
}

/* ---------- Notifikasi push ---------- */
function urlB64ToUint8(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export function NotifyCard({ saveSubscription, notify }: {
  saveSubscription: (sub: PushSubscriptionJSON) => Promise<void>;
  notify: (msg: string) => void;
}) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'unsupported'>(() =>
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? 'idle' : 'unsupported');

  const enable = async () => {
    setState('busy');
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        notify('Notifikasi belum diizinkan di HP ini.');
        setState('idle');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlB64ToUint8(VAPID_PUBLIC_KEY) as BufferSource,
      });
      await saveSubscription(sub.toJSON());
      setState('done');
      notify('Notifikasi pengumuman aktif di HP ini.');
    } catch {
      setState('idle');
      notify('Belum bisa mengaktifkan notifikasi. Pasang aplikasi ke layar utama dulu, lalu coba lagi.');
    }
  };

  if (state === 'unsupported') return null;
  return (
    <section className="card" aria-label="Notifikasi pengumuman">
      <div className="card-head"><div className="card-title">Notifikasi Pengumuman</div></div>
      <p className="muted">
        {state === 'done'
          ? 'HP ini sudah terdaftar. Pengumuman masjid akan masuk sebagai notifikasi.'
          : 'Izinkan notifikasi agar pengumuman kajian dan info masjid masuk ke HP, seperti pesan WA.'}
      </p>
      {state !== 'done' && (
        <button type="button" className="btn-primary" disabled={state === 'busy'} onClick={() => void enable()}>
          {state === 'busy' ? 'Mengaktifkan…' : 'Izinkan Notifikasi'}
        </button>
      )}
    </section>
  );
}
