/* ===== Rental PS Zone — data.js =====
   File bersama untuk pelanggan.html dan owner-kasir.html.
   Isi: konfigurasi, helper, data tersimpan (localStorage), aturan bisnis, modal & router.
   Wajib dimuat SEBELUM pelanggan.js / owner-kasir.js.
   Semua perubahan data otomatis tersimpan dan tersinkron antar halaman/tab. */
'use strict';

/* ======================================================
   1. KONFIGURASI (ubah di sini kalau aturan berubah)
   ====================================================== */
const CONFIG = {
  OPEN_HOUR: 7, // buka jam 07:00
  CLOSE_HOUR: 23, // tutup jam 23:00 (22:00–23:00 adalah slot terakhir)
  MAX_BOOKING_HOURS: 5, // batas durasi booking (pelanggan & booking di kasir)
  MAX_KASIR_HOURS: 10, // batas tambah waktu / sesi langsung di kasir (per jam)
  DP_PERCENT: 50,
  LOCK_MINUTES: 15, // slot dikunci setelah pembayaran dibuat
  BOOK_WINDOW_MIN: 30, // unit berstatus "Dipesan" 30 menit sebelum jam booking
  ADDRESS: 'Jl. Contoh No. 12, Tanjungpinang',
  WA_ADMIN: '6281234567890',
  BANK: { name: 'BRI', number: '0123-01-012345-50-1', holder: 'Rental PS Zone' }, // ganti rekening asli
};

/* ======================================================
   2. HELPER UMUM
   ====================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const rp = (n) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
const rp0 = (n) => 'Rp' + Math.round(n).toLocaleString('id-ID');
const pad = (n) => String(n).padStart(2, '0');
const hms = (s) =>
  `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
const hh = (h) => `${pad(h)}:00`;
const HM = (ts) => {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const nowHM = () => HM(Date.now());
const jamText = (n) => `${n} jam`;

const store = {
  get(k, d) {
    try {
      const v = JSON.parse(localStorage.getItem(k));
      return v ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};

let toastTimer;
function toast(msg, err) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.className = 'toast' + (err ? ' err' : '');
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2800);
}

/* ---------- tanggal ---------- */
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => isoOf(new Date());
const isoAdd = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return isoOf(d);
};
const dateLabel = (iso) => {
  const d = new Date(iso + 'T00:00:00');
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTH[d.getMonth()]} ${d.getFullYear()}`;
};
const tsOf = (iso, h, m = 0) => {
  const [y, mo, da] = iso.split('-').map(Number);
  return new Date(y, mo - 1, da, h, m).getTime();
};
const hoursText = () => `${hh(CONFIG.OPEN_HOUR)} – ${hh(CONFIG.CLOSE_HOUR)}`;

/* ---------- QR palsu (dipakai kalau assets/qr-bayar.png belum ada) ---------- */
function qrURL(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  const rnd = () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const n = 29,
    px = 8,
    q = 2,
    c = document.createElement('canvas');
  c.width = c.height = (n + q * 2) * px;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#000';
  const inFinder = (x, y) => (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (!inFinder(x, y) && rnd() > 0.5) g.fillRect((x + q) * px, (y + q) * px, px, px);
  [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ].forEach(([fx, fy]) => {
    g.fillStyle = '#000';
    g.fillRect((fx + q) * px, (fy + q) * px, 7 * px, 7 * px);
    g.fillStyle = '#fff';
    g.fillRect((fx + 1 + q) * px, (fy + 1 + q) * px, 5 * px, 5 * px);
    g.fillStyle = '#000';
    g.fillRect((fx + 2 + q) * px, (fy + 2 + q) * px, 3 * px, 3 * px);
  });
  return c.toDataURL();
}
/* QR pembayaran: dicoba berurutan; kalau semua gagal baru QR palsu.
   Urutan pertama = file kamu (qr.jpeg di folder yang sama dengan HTML). */
const QR_SOURCES = ['qr.jpeg', 'assets/qr.jpeg', 'qr.png', 'assets/qr.png', 'assets/qr-bayar.png'];
function qrFallback(img, seed) {
  const i = +(img.dataset.qi || 0) + 1;
  img.dataset.qi = i;
  if (i < QR_SOURCES.length) img.src = QR_SOURCES[i];
  else {
    img.onerror = null;
    img.src = qrURL(seed);
  }
}
const qrImg = (seed, extra = '') =>
  `<img src="${QR_SOURCES[0]}" alt="QR" ${extra} onerror="qrFallback(this,'${seed}')">`;

/* ======================================================
   3. DATA TERSIMPAN (localStorage)
   ====================================================== */
const SPEC = { PS5: 'Smart TV 55” 4K 120Hz', PS4: 'TV 43” Full HD', PS3: 'TV 32” HD' };

const DEFAULT_UNITS = () => [
  {
    id: 'ps5-1',
    name: 'PS5 Pro — Ruang 1',
    type: 'PS5',
    rate: 25000,
    spec: SPEC.PS5,
    games: ['EA FC 26', 'GTA V', 'Tekken 8', 'Spider-Man 2', 'God of War'],
    active: true,
  },
  {
    id: 'ps5-2',
    name: 'PS5 — Ruang 2',
    type: 'PS5',
    rate: 20000,
    spec: 'Smart TV 50” 4K',
    games: ['EA FC 26', 'Mortal Kombat 1', 'Gran Turismo 7'],
    active: true,
  },
  {
    id: 'ps4-1',
    name: 'PS4 Pro — Ruang 3',
    type: 'PS4',
    rate: 15000,
    spec: SPEC.PS4,
    games: ['EA FC 25', 'GTA V', 'Naruto Storm 4', 'Mortal Kombat 11'],
    active: true,
  },
  {
    id: 'ps4-2',
    name: 'PS4 — Ruang 4',
    type: 'PS4',
    rate: 10000,
    spec: SPEC.PS4,
    games: ['EA FC 25', 'GTA V', 'Spider-Man'],
    active: true,
  },
  {
    id: 'ps3-1',
    name: 'PS3 — Reguler 1',
    type: 'PS3',
    rate: 7000,
    spec: SPEC.PS3,
    games: ['PES 2021', 'GTA V', 'God of War 3'],
    active: true,
  },
  {
    id: 'ps3-2',
    name: 'PS3 — Reguler 2',
    type: 'PS3',
    rate: 7000,
    spec: SPEC.PS3,
    games: ['PES 2021', 'Tekken 6'],
    active: false,
  },
];

const DEFAULT_BOOKINGS = () => [
  {
    code: 'PSZ-2026-0842',
    nama: 'Budi Santoso',
    wa: '0812-3456-7890',
    unitId: 'ps5-1',
    unitName: 'PS5 Pro — Ruang 1',
    date: todayISO(),
    start: 18,
    dur: 2,
    total: 50000,
    paid: 25000,
    payType: 'dp',
    method: 'QRIS',
    status: 'confirmed',
    source: 'online',
    createdAt: Date.now() - 3600000,
  },
  {
    code: 'RPZ-849',
    nama: 'Andi',
    wa: '0813-1111-2222',
    unitId: 'ps4-2',
    unitName: 'PS4 — Ruang 4',
    date: todayISO(),
    start: 20,
    dur: 2,
    total: 20000,
    paid: 10000,
    payType: 'dp',
    method: 'QRIS',
    status: 'confirmed',
    source: 'online',
    createdAt: Date.now() - 7200000,
  },
];

const DEFAULT_KRITIK = () => [
  {
    id: 1,
    nama: 'Rina Aulia',
    jenis: 'Request Game',
    tag: 'purple',
    rating: 5,
    msg: 'Tolong tambah game EA FC 26 dan Tekken 8 di PS5, biar makin seru mabar bareng teman-teman.',
    time: '2 jam lalu',
    read: false,
  },
  {
    id: 2,
    nama: 'Andi Pratama',
    jenis: 'Kondisi PS',
    tag: 'orange',
    rating: 3,
    msg: 'AC ruangan VIP agak kurang dingin pas ramai, dan ada stik PS4 yang mulai drift.',
    time: 'Kemarin',
    read: false,
  },
  {
    id: 3,
    nama: 'Dewi Lestari',
    jenis: 'Pelayanan',
    tag: 'green',
    rating: 5,
    msg: 'Kasirnya ramah dan cepat. Sistem booking online-nya sangat membantu, tidak perlu antre.',
    time: '2 hari lalu',
    read: true,
  },
];

/* sesi bermain yang sedang berjalan di kasir: { [unitId]: sesi } */
const DEFAULT_SESSIONS = () => ({
  'ps4-1': {
    mode: 'timed',
    cust: 'Budi Santoso',
    startTs: Date.now() - 46 * 60000,
    endTs: Date.now() + 74 * 60000,
    hours: 2,
    total: 30000,
    paid: 30000,
    pay: 'QRIS',
    code: null,
  },
});

/* riwayat uang masuk (online maupun kasir) */
const DEFAULT_TRX = () => {
  const t = todayISO();
  return [
    { ts: tsOf(t, 10, 5), cust: 'Rizky', unit: 'PS3 — Reguler 1', dur: '3 jam', method: 'Tunai', amount: 21000, code: '', source: 'kasir' },
    { ts: tsOf(t, 11, 30), cust: 'Sinta', unit: 'PS4 — Ruang 4', dur: '1 jam', method: 'QRIS', amount: 10000, code: '', source: 'kasir' },
    { ts: tsOf(t, 9, 40), cust: 'Budi Santoso', unit: 'PS5 Pro — Ruang 1', dur: '2 jam', method: 'QRIS', amount: 25000, code: 'PSZ-2026-0842', source: 'online' },
    { ts: tsOf(t, 9, 55), cust: 'Andi', unit: 'PS4 — Ruang 4', dur: '2 jam', method: 'QRIS', amount: 10000, code: 'RPZ-849', source: 'online' },
  ];
};

/* blok jadwal contoh (pemesan lain) — dihitung relatif dari hari ini */
const SEED_BLOCKS = [
  ['ps5-1', 0, [14, 15]],
  ['ps5-1', 1, [10, 11, 19]],
  ['ps5-2', 0, [11, 12, 16]],
  ['ps4-1', 0, [10, 11, 12, 13, 14, 15]],
  ['ps4-2', 1, [18, 19]],
  ['ps3-1', 2, [13, 14]],
];

let units, bookings, kritik, sessions, trx, storeOpen;
function loadAll() {
  units = store.get('psz_units', null) || DEFAULT_UNITS();
  bookings = store.get('psz_bookings', null) || DEFAULT_BOOKINGS();
  kritik = store.get('psz_kritik', null) || DEFAULT_KRITIK();
  sessions = store.get('psz_sessions', null) || DEFAULT_SESSIONS();
  trx = store.get('psz_trx', null) || DEFAULT_TRX();
  storeOpen = store.get('psz_open', true);
}
loadAll();
/* simpan data awal supaya semua halaman memakai data yang sama */
Object.entries({ units, bookings, kritik, sessions, trx }).forEach(([k, v]) => {
  try {
    if (localStorage.getItem('psz_' + k) === null) store.set('psz_' + k, v);
  } catch {}
});

const saveUnits = () => store.set('psz_units', units);
const saveBookings = () => store.set('psz_bookings', bookings);
const saveKritik = () => store.set('psz_kritik', kritik);
const saveSessions = () => store.set('psz_sessions', sessions);
const saveTrx = () => store.set('psz_trx', trx);
const saveOpen = () => store.set('psz_open', storeOpen);

const unitById = (id) => units.find((u) => u.id === id);
const bookingByCode = (code) => bookings.find((b) => b.code === String(code).toUpperCase());

function addTrx(t) {
  trx.push({ ts: Date.now(), code: '', source: 'kasir', ...t });
  saveTrx();
}
const trxToday = () => trx.filter((t) => isoOf(new Date(t.ts)) === todayISO());

/* ---------- kode booking unik (online maupun booking di kasir) ---------- */
function genCode() {
  let code;
  do {
    code = 'PSZ-2026-' + String(Math.floor(Math.random() * 9000) + 1000);
  } while (bookings.some((b) => b.code === code));
  return code;
}

/* ======================================================
   4. ATURAN BISNIS (jadwal, jam tutup, durasi, bentrok)
   ====================================================== */
const closeTs = (iso = todayISO()) => tsOf(iso, CONFIG.CLOSE_HOUR);

/* jam yang sudah terisi: contoh blok + booking aktif + sesi kasir yang sedang jalan */
function bookedHours(unitId, date) {
  const set = new Set();
  SEED_BLOCKS.forEach(([id, off, hrs]) => {
    if (id === unitId && isoAdd(off) === date) hrs.forEach((h) => set.add(h));
  });
  bookings
    .filter((b) => b.unitId === unitId && b.date === date && b.status !== 'cancelled')
    .forEach((b) => {
      for (let h = b.start; h < b.start + b.dur; h++) set.add(h);
    });
  const s = sessions[unitId];
  if (s && date === todayISO()) {
    const from = new Date(s.startTs).getHours();
    let to;
    if (s.mode === 'open') to = new Date().getHours() + 1;
    else {
      const e = new Date(s.endTs);
      to = e.getHours() + (e.getMinutes() || e.getSeconds() ? 1 : 0);
    }
    for (let h = from; h < Math.max(to, from + 1); h++) set.add(h);
  }
  return set;
}

/* jam yang sudah lewat untuk tanggal hari ini (pelanggan: jam berjalan ikut tertutup) */
function isPast(date, h, allowCurrent = false) {
  if (date < todayISO()) return true;
  if (date > todayISO()) return false;
  const n = new Date().getHours();
  return allowCurrent ? h < n : h <= n;
}

/* durasi maksimal dari jam mulai tertentu: dibatasi batas booking & jam tutup */
const maxDurFrom = (start, limit = CONFIG.MAX_BOOKING_HOURS) =>
  Math.max(0, Math.min(limit, CONFIG.CLOSE_HOUR - start));

const closeInfo = (start) =>
  `Rental tutup ${hh(CONFIG.CLOSE_HOUR)}. Mulai ${hh(start)} maksimal ${maxDurFrom(start)} jam.`;

/* validasi satu slot booking — null kalau aman, selain itu pesan error */
function validateSlot({ unitId, date, start, dur, byKasir = false }) {
  const u = unitById(unitId);
  if (!u) return 'Pilih unit dulu.';
  if (!u.active) return `${u.name} sedang dalam perawatan.`;
  if (!date || date < todayISO()) return 'Tanggal tidak valid.';
  if (isNaN(start) || start < CONFIG.OPEN_HOUR || start >= CONFIG.CLOSE_HOUR)
    return `Jam main harus di dalam ${hoursText()}.`;
  if (!(dur >= 1)) return 'Durasi minimal 1 jam.';
  if (dur > CONFIG.MAX_BOOKING_HOURS) return `Maksimal ${CONFIG.MAX_BOOKING_HOURS} jam per booking.`;
  if (start + dur > CONFIG.CLOSE_HOUR) return closeInfo(start);
  if (isPast(date, start, byKasir)) return 'Jam tersebut sudah lewat. Pilih jam yang lebih akhir.';
  const booked = bookedHours(unitId, date);
  if ([...Array(dur).keys()].some((i) => booked.has(start + i)))
    return 'Jadwal bentrok. Cek jadwal unit dan pilih slot lain.';
  return null;
}

/* batalkan booking pending yang melewati batas bayar */
function expirePending() {
  let changed = false;
  bookings.forEach((b) => {
    if (b.status === 'pending' && Date.now() > b.createdAt + CONFIG.LOCK_MINUTES * 60000) {
      b.status = 'cancelled';
      changed = true;
    }
  });
  if (changed) saveBookings();
  return changed;
}
expirePending();

/* ---------- sesi kasir ---------- */
const sessionOf = (unitId) => sessions[unitId] || null;
const remainingSec = (s) => Math.max(0, Math.round((s.endTs - Date.now()) / 1000));
const elapsedSec = (s) => Math.max(0, Math.round((Date.now() - s.startTs) / 1000));
const openCost = (s, u) => (Math.ceil(elapsedSec(s) / 1800) * u.rate) / 2;

/* booking terkonfirmasi hari ini yang sudah mendekati jam mainnya (untuk status "Dipesan") */
function dueBooking(unitId) {
  const now = Date.now();
  return (
    bookings
      .filter(
        (b) =>
          b.unitId === unitId &&
          b.date === todayISO() &&
          b.status === 'confirmed' &&
          now >= tsOf(b.date, b.start) - CONFIG.BOOK_WINDOW_MIN * 60000 &&
          now < tsOf(b.date, b.start + b.dur),
      )
      .sort((a, b) => a.start - b.start)[0] || null
  );
}

/* status unit: maint | main | open | book | free  */
function unitState(u) {
  if (!u.active) return 'maint';
  const s = sessionOf(u.id);
  if (s) return s.mode === 'open' ? 'open' : 'main';
  return dueBooking(u.id) ? 'book' : 'free';
}

/* batas waktu paling dekat untuk unit: jam tutup atau booking berikutnya */
function limitTsFor(unitId, fromTs, ignoreCode = null) {
  let limit = closeTs();
  bookings.forEach((b) => {
    if (b.unitId !== unitId || b.date !== todayISO() || b.status !== 'confirmed') return;
    if (b.code === ignoreCode) return;
    const st = tsOf(b.date, b.start);
    if (st >= fromTs - 1000 && st < limit) limit = st;
  });
  return limit;
}
/* jam penuh yang masih bisa dipakai sesi langsung dari sekarang */
const maxWalkHours = (unitId) =>
  Math.max(0, Math.min(CONFIG.MAX_KASIR_HOURS, Math.floor((limitTsFor(unitId, Date.now()) - Date.now()) / 3600000)));
/* jam penuh yang masih bisa ditambahkan ke sesi berjalan */
function maxExtraHours(s, unitId) {
  const limit = limitTsFor(unitId, s.startTs, s.code);
  return Math.max(0, Math.min(CONFIG.MAX_KASIR_HOURS, Math.floor((limit - s.endTs) / 3600000)));
}

/* ======================================================
   5. MODAL, KONFIRMASI, ROUTER
   ====================================================== */
function closeModals() {
  $$('.overlay').forEach((o) => (o.hidden = true));
}
function openModal(id) {
  $('#' + id).hidden = false;
}
let confirmCb = null;
function confirmBox(title, text, okLabel, cb) {
  $('#c-title').textContent = title;
  $('#c-text').textContent = text;
  $('#c-ok').textContent = okLabel || 'Ya, Lanjut';
  confirmCb = cb;
  openModal('modal-confirm');
}
$('#c-ok').addEventListener('click', () => {
  $('#modal-confirm').hidden = true;
  const cb = confirmCb;
  confirmCb = null;
  cb && cb();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModals();
});

/* PAGE = { views:[], def, guard(name), beforeRender(), renderers:{name:fn} } — didefinisikan tiap halaman */
function go(name) {
  if (location.hash.slice(1) === name) render();
  else location.hash = name;
}
function render() {
  let name = location.hash.slice(1) || PAGE.def;
  if (!PAGE.views.includes(name)) name = PAGE.def;
  const redirect = PAGE.guard && PAGE.guard(name);
  if (redirect) return go(redirect);
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === name));
  closeModals();
  window.scrollTo(0, 0);
  PAGE.beforeRender && PAGE.beforeRender();
  PAGE.renderers[name] && PAGE.renderers[name]();
}
window.addEventListener('hashchange', render);

/* render ulang tampilan aktif tanpa scroll/tutup modal (dipakai saat data berubah) */
function refreshView() {
  const name = location.hash.slice(1) || PAGE.def;
  if (name === 'qr') return;
  PAGE.renderers[name] && PAGE.renderers[name]();
}
/* sinkron antar tab/halaman: kasir ↔ pelanggan ↔ owner */
window.addEventListener('storage', (e) => {
  if (!e.key || !e.key.startsWith('psz_')) return;
  loadAll();
  paintStoreToggle();
  refreshView();
});

document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-goto],[data-scroll]');
  if (g) {
    e.preventDefault();
    const target = g.dataset.goto || PAGE.def,
      sc = g.dataset.scroll;
    if (location.hash.slice(1) === target) {
      if (!sc) window.scrollTo(0, 0);
      render();
    } else go(target);
    if (sc)
      setTimeout(
        () => document.getElementById(sc)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        80,
      );
    return;
  }
  const cl = e.target.closest('[data-close]');
  if (cl) {
    cl.closest('.overlay').hidden = true;
    return;
  }
  if (e.target.classList?.contains('overlay')) e.target.hidden = true;
  const eye = e.target.closest('[data-eye]');
  if (eye) {
    const i = document.getElementById(eye.dataset.eye);
    i.type = i.type === 'password' ? 'text' : 'password';
  }
});

/* ---------- tombol buka/tutup rental (owner) & teks jam operasional ---------- */
function paintStoreToggle() {
  $$('[data-store-toggle]').forEach((b) => {
    b.classList.toggle('closed', !storeOpen);
    b.querySelector('b').textContent = storeOpen ? 'BUKA' : 'TUTUP';
  });
  const lb = $('.live-badge');
  if (lb)
    lb.innerHTML = storeOpen
      ? `<span class="dot g"></span> Buka sekarang • ${hoursText()}`
      : `<span class="dot r"></span> Tutup • buka lagi ${hh(CONFIG.OPEN_HOUR)}`;
  $$('[data-hours]').forEach((el) => (el.textContent = hoursText()));
  $$('[data-hours-dot]').forEach((el) => (el.textContent = `${pad(CONFIG.OPEN_HOUR)}.00–${pad(CONFIG.CLOSE_HOUR)}.00`));
}
$$('[data-store-toggle]').forEach((b) =>
  b.addEventListener('click', () => {
    storeOpen = !storeOpen;
    saveOpen();
    paintStoreToggle();
    toast(storeOpen ? 'Rental dibuka' : 'Rental ditutup');
  }),
);