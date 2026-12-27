/* ===== Rental PS Zone — owner-kasir.js =====
   Halaman Owner & Kasir. Data & aturan bisnis ada di data.js (wajib dimuat lebih dulu). */
'use strict';

const session = {
  get: () => {
    try {
      return sessionStorage.getItem('psz_role');
    } catch {
      return null;
    }
  },
  set: (r) => {
    try {
      r ? sessionStorage.setItem('psz_role', r) : sessionStorage.removeItem('psz_role');
    } catch {}
  },
};

const PROTECTED = {
  'owner-dashboard': 'owner',
  'owner-manajemen': 'owner',
  'owner-kritik': 'owner',
  kasir: 'kasir',
  'kasir-booking': 'kasir',
};
const PAGE = {
  views: [
    'login-owner',
    'login-kasir',
    'owner-dashboard',
    'owner-manajemen',
    'owner-kritik',
    'kasir',
    'kasir-booking',
  ],
  def: 'login-owner',
  guard(name) {
    const need = PROTECTED[name];
    return need && session.get() !== need
      ? need === 'owner'
        ? 'login-owner'
        : 'login-kasir'
      : null;
  },
  renderers: {
    'owner-dashboard': () => renderDashboard(),
    'owner-manajemen': () => renderManajemen(),
    'owner-kritik': () => renderKritik(),
    kasir: () => renderKasir(),
    'kasir-booking': () => renderKB(),
  },
};

/* ---------- sidebar ---------- */
const SB_ICON = (n) => `<svg class="ic"><use href="#i-${n}"/></svg>`;
function buildSidebars() {
  $$('[data-sidebar]').forEach((sb) => {
    const role = sb.dataset.sidebar,
      act = sb.dataset.active;
    const links =
      role === 'owner'
        ? [
            ['owner-dashboard', 'gauge', 'Dashboard'],
            ['owner-manajemen', 'gamepad', 'Manajemen Unit'],
            ['owner-kritik', 'msg', 'Kritik & Saran'],
          ]
        : [
            ['kasir', 'gamepad', 'Operasional'],
            ['kasir-booking', 'ticket', 'Booking di Tempat'],
          ];
    sb.innerHTML = `
      <div class="sb-brand"><div class="logo-sm">${SB_ICON('gamepad')}</div><div><b>Rental PS Zone</b><small>${role === 'owner' ? 'Owner Panel' : 'Kasir Panel'}</small></div></div>
      <p class="sb-role">MENU</p>
      ${links.map((l) => `<button class="sb-link ${l[0] === act ? 'active' : ''}" data-goto="${l[0]}">${SB_ICON(l[1])}${l[2]}</button>`).join('')}
      <div class="sb-spacer"></div>
      <button class="sb-link" data-logout>${SB_ICON('logout')}Keluar</button>
      <div class="sb-user"><div class="av">${role === 'owner' ? 'O' : 'K'}</div><div>${role === 'owner' ? 'Owner' : 'Kasir'}<small>${role === 'owner' ? 'owner' : 'kasir'}@psz.id</small></div></div>`;
  });
}

/* ---------- login ---------- */
$$('.login-form').forEach((f) =>
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const role = f.dataset.login,
      p = role === 'owner' ? 'lo' : 'lk';
    const u = $('#' + p + '-user').value.trim(),
      pw = $('#' + p + '-pass').value;
    const ok =
      role === 'owner' ? u === 'owner' && pw === 'owner123' : u === 'kasir' && pw === 'kasir123';
    if (!ok) {
      $('#' + p + '-err').textContent = 'Username atau password salah.';
      return;
    }
    $('#' + p + '-err').textContent = '';
    session.set(role);
    go(role === 'owner' ? 'owner-dashboard' : 'kasir');
  }),
);

document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-logout]')) return;
  const r = session.get();
  session.set(null);
  go(r === 'kasir' ? 'login-kasir' : 'login-owner');
});

/* ======================================================
   OWNER: dashboard (semua angka dihitung dari data.js)
   ====================================================== */
const STATE_TAG = {
  free: ['g', 'tag-free', 'Tersedia'],
  main: ['g', 'tag-main', 'Dipakai'],
  open: ['g', 'tag-main', 'Dipakai'],
  book: ['y', 'tag-main', 'Dipesan'],
  maint: ['o', 'tag-maint', 'Perawatan'],
};
function renderDashboard() {
  const today = todayISO(),
    tt = trxToday(),
    income = tt.reduce((a, t) => a + t.amount, 0);
  $('#d-date').textContent = dateLabel(today);
  $('#d-income').textContent = rp(income);
  $('#d-income-sub').textContent = `${tt.length} transaksi masuk hari ini`;
  const bt = bookings.filter(
    (b) => b.date === today && b.status !== 'cancelled' && b.status !== 'pending',
  );
  $('#d-booking').textContent = bt.length;
  $('#d-booking-sub').textContent = `${bt.filter((b) => b.status === 'confirmed').length} menunggu datang`;
  const used = units.filter((u) => u.active && sessionOf(u.id)).length,
    free = units.filter((u) => u.active && !sessionOf(u.id)).length,
    maint = units.filter((u) => !u.active);
  $('#d-used').textContent = used;
  $('#d-total').textContent = units.length;
  $('#d-free').textContent = `${free} unit tersedia`;
  $('#d-maint').textContent = maint.length;
  $('#d-maint-names').textContent = maint.map((u) => u.name).join(', ') || 'Semua unit aktif';
  $('#d-units').innerHTML = units
    .map((u) => {
      const [dot, tag, lab] = STATE_TAG[unitState(u)];
      return `<li><span class="dot ${dot}"></span>${esc(u.name)}<b class="${tag}">${lab}</b></li>`;
    })
    .join('');
  $('#d-trx').innerHTML =
    trx
      .slice()
      .sort((a, b) => b.ts - a.ts)
      .slice(0, 6)
      .map(
        (t) =>
          `<tr><td>${esc(t.code || '—')}</td><td>${esc(t.cust)}</td><td>${esc(t.unit)}</td><td>${esc(t.dur)}</td><td>${rp(t.amount)}</td><td><span class="pill info">${esc(t.method)}</span></td></tr>`,
      )
      .join('') || '<tr><td colspan="6" class="empty">Belum ada transaksi.</td></tr>';
}

/* ======================================================
   OWNER: manajemen unit  (hanya owner yang boleh ubah status Perawatan)
   ====================================================== */
let editId = null,
  editGames = [],
  newGames = [],
  newType = 'PS4';
function renderManajemen() {
  $('#unit-count').textContent = units.length + ' unit';
  $('#unit-rows').innerHTML = units
    .map(
      (u) => `
    <tr>
      <td><b>${esc(u.name)}</b></td><td>${u.type}</td><td>${rp0(u.rate)}</td>
      <td>${esc(u.games.slice(0, 2).join(', '))}${u.games.length > 2 ? `, <span class="muted">+${u.games.length - 2} game</span>` : ''}</td>
      <td><label class="switch"><input type="checkbox" data-act="${u.id}" ${u.active ? 'checked' : ''}><i></i></label></td>
      <td class="row-actions"><button data-edit="${u.id}">Kelola</button></td>
    </tr>`,
    )
    .join('');
  if (!editId || !unitById(editId)) editId = units[0]?.id;
  fillEdit();
}
function fillEdit() {
  const u = unitById(editId);
  if (!u) return;
  $('#edit-title').textContent = 'Edit ' + u.name;
  $('#e-name').value = u.name;
  $('#e-rate').value = u.rate;
  editGames = [...u.games];
  paintGames('e-games', editGames);
}
function paintGames(id, arr) {
  $('#' + id).innerHTML =
    arr
      .map(
        (g, i) =>
          `<span class="gtag">${esc(g)}<button type="button" data-rm="${id}:${i}">&times;</button></span>`,
      )
      .join('') || '<span class="muted-s">Belum ada game</span>';
}
$('#unit-rows').addEventListener('click', (e) => {
  const b = e.target.closest('[data-edit]');
  if (b) {
    editId = b.dataset.edit;
    fillEdit();
    $('#edit-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
});
$('#unit-rows').addEventListener('change', (e) => {
  const c = e.target.closest('[data-act]');
  if (!c) return;
  const u = unitById(c.dataset.act);
  if (session.get() !== 'owner') {
    c.checked = u.active;
    return toast('Hanya owner yang bisa mengubah status Perawatan', true);
  }
  if (!c.checked && sessionOf(u.id)) {
    c.checked = true;
    return toast(`${u.name} sedang dipakai. Selesaikan sesinya dulu.`, true);
  }
  u.active = c.checked;
  saveUnits();
  toast(`${u.name} ${u.active ? 'diaktifkan' : 'dinonaktifkan (Perawatan)'}`);
});
document.addEventListener('click', (e) => {
  const r = e.target.closest('[data-rm]');
  if (!r) return;
  const [id, i] = r.dataset.rm.split(':');
  const arr = id === 'e-games' ? editGames : newGames;
  arr.splice(+i, 1);
  paintGames(id, arr);
});
function addGame(inputId, arr, tagsId) {
  const v = $('#' + inputId).value.trim();
  if (!v) return;
  if (!arr.includes(v)) arr.push(v);
  $('#' + inputId).value = '';
  paintGames(tagsId, arr);
}
$('#e-addgame').addEventListener('click', () => addGame('e-newgame', editGames, 'e-games'));
$('#e-newgame').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    addGame('e-newgame', editGames, 'e-games');
  }
});
$('#edit-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const u = unitById(editId);
  const name = $('#e-name').value.trim(),
    rate = +$('#e-rate').value;
  if (!name || !(rate >= 0)) return toast('Nama dan tarif wajib diisi', true);
  Object.assign(u, { name, rate, games: [...editGames] });
  saveUnits();
  renderManajemen();
  toast('Perubahan unit disimpan');
});
/* modal tambah unit */
$('#btn-add-unit').addEventListener('click', () => {
  newGames = [];
  newType = 'PS4';
  $('#nu-name').value = '';
  $('#nu-rate').value = 10000;
  $('#nu-active').checked = true;
  $('#nu-err').textContent = '';
  $$('#nu-types .tchip').forEach((c) => c.classList.toggle('active', c.dataset.t === 'PS4'));
  paintGames('nu-games', newGames);
  openModal('modal-unit');
});
$('#nu-types').addEventListener('click', (e) => {
  const c = e.target.closest('.tchip');
  if (!c) return;
  newType = c.dataset.t;
  $$('#nu-types .tchip').forEach((x) => x.classList.toggle('active', x === c));
  $('#nu-rate').value = { PS3: 7000, PS4: 10000, PS5: 20000 }[newType];
});
$('#nu-addgame').addEventListener('click', () => addGame('nu-newgame', newGames, 'nu-games'));
$('#nu-newgame').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    addGame('nu-newgame', newGames, 'nu-games');
  }
});
$('#unit-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const rate = +$('#nu-rate').value;
  let name = $('#nu-name').value.trim();
  if (!(rate > 0)) {
    $('#nu-err').textContent = 'Tarif per jam harus diisi.';
    return;
  }
  if (!name) name = `${newType} — Unit ${units.filter((u) => u.type === newType).length + 1}`;
  const u = {
    id: 'u' + Date.now(),
    name,
    type: newType,
    rate,
    spec: SPEC[newType],
    games: [...newGames],
    active: $('#nu-active').checked,
  };
  units.push(u);
  saveUnits();
  editId = u.id;
  $('#modal-unit').hidden = true;
  renderManajemen();
  toast(`${name} berhasil ditambahkan`);
});

/* ======================================================
   OWNER: kritik & saran
   ====================================================== */
let kFilter = 'all';
function renderKritik() {
  $('[data-c="all"]').textContent = kritik.length;
  $('[data-c="unread"]').textContent = kritik.filter((k) => !k.read).length;
  $$('#kritik-filters .fchip').forEach((c) =>
    c.classList.toggle('active', c.dataset.f === kFilter),
  );
  const list = kritik.filter((k) =>
    kFilter === 'all' ? true : kFilter === 'unread' ? !k.read : k.jenis === kFilter,
  );
  $('#kritik-list').innerHTML =
    list
      .map(
        (k) => `
    <div class="kcard ${k.read ? '' : 'unread'}">
      <div class="kav">${esc(k.nama[0]?.toUpperCase() || '?')}</div>
      <div class="kbody">
        <div class="ktop"><b>${esc(k.nama)}</b><span class="ktag ${k.tag}">${esc(k.jenis)}</span>
          <span class="kstars">${[1, 2, 3, 4, 5].map((i) => `<svg class="ic ${i > k.rating ? 'off' : ''}"><use href="#i-star"/></svg>`).join('')}</span>
          <span class="ktime">${esc(k.time)}</span></div>
        <p class="kmsg">${esc(k.msg)}</p>
        ${k.read ? '' : `<div class="kact"><button data-read="${k.id}">Tandai sudah dibaca</button></div>`}
      </div>
    </div>`,
      )
      .join('') || '<p class="empty">Tidak ada masukan pada filter ini.</p>';
}
$('#kritik-filters').addEventListener('click', (e) => {
  const c = e.target.closest('.fchip');
  if (c) {
    kFilter = c.dataset.f;
    renderKritik();
  }
});
$('#kritik-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-read]');
  if (b) {
    kritik.find((k) => k.id == b.dataset.read).read = true;
    saveKritik();
    renderKritik();
  }
});
$('#btn-read-all').addEventListener('click', () => {
  kritik.forEach((k) => (k.read = true));
  saveKritik();
  renderKritik();
  toast('Semua masukan ditandai sudah dibaca');
});

/* ======================================================
   KASIR: helper bersama (Operasional & Booking di Tempat)
   ====================================================== */
const shiftTrx = () => trxToday().filter((t) => t.source === 'kasir');
const shiftIncome = () => shiftTrx().reduce((a, t) => a + t.amount, 0);
const sisaOf = (b) => Math.max(0, b.total - b.paid);

/* alasan batas waktu: jam tutup atau booking berikutnya */
function limitLabel(unitId, fromTs, ignoreCode) {
  const lim = limitTsFor(unitId, fromTs, ignoreCode);
  return lim < closeTs() ? `booking berikutnya pukul ${HM(lim)}` : `jam tutup ${hh(CONFIG.CLOSE_HOUR)}`;
}
function payInfo(b) {
  if (b.paid >= b.total) return `Lunas (${esc(b.method)})`;
  if (b.paid > 0) return `DP ${Math.round((b.paid / b.total) * 100)}% (${esc(b.method)}) • sisa ${rp0(sisaOf(b))}`;
  return `Belum bayar • ${rp0(b.total)} di kasir`;
}

/* mulai sesi dari booking (kasir menerima sisa bayar bila ada) */
function startBooking(code) {
  const b = bookingByCode(code);
  if (!b) return toast('Booking tidak ditemukan', true);
  const u = unitById(b.unitId);
  if (b.status !== 'confirmed')
    return toast(b.status === 'pending' ? 'Booking belum dibayar pelanggan' : 'Booking tidak bisa dimulai', true);
  if (b.date !== todayISO()) return toast(`Booking ini untuk ${dateLabel(b.date)}`, true);
  if (!u.active) return toast(`${u.name} sedang dalam perawatan`, true);
  if (sessionOf(u.id)) return toast(`${u.name} masih dipakai. Selesaikan sesinya dulu.`, true);
  const run = () => {
    const sisa = sisaOf(b);
    if (sisa > 0)
      addTrx({ cust: b.nama, unit: b.unitName, dur: jamText(b.dur), method: 'Tunai', amount: sisa, code: b.code });
    b.paid = b.total;
    b.status = 'started';
    const now = Date.now();
    sessions[u.id] = {
      mode: 'timed',
      cust: b.nama,
      startTs: now,
      endTs: now + b.dur * 3600000,
      hours: b.dur,
      total: b.total,
      paid: b.total,
      pay: b.method,
      code: b.code,
    };
    saveBookings();
    saveSessions();
    refreshView();
    toast(`Sesi ${u.name} dimulai`);
  };
  const sisa = sisaOf(b);
  if (sisa > 0)
    confirmBox(
      'Terima sisa pembayaran?',
      `${b.nama} • ${b.code} • sisa ${rp0(sisa)} dibayar tunai di kasir.`,
      'Terima & Mulai',
      run,
    );
  else run();
}
function cancelBooking(code) {
  const b = bookingByCode(code);
  if (!b) return;
  confirmBox(
    'Batalkan booking?',
    `${b.code} atas nama ${b.nama} akan dibatalkan.${b.paid > 0 ? ` Uang muka ${rp0(b.paid)} diurus manual oleh kasir.` : ''}`,
    'Ya, Batalkan',
    () => {
      b.status = 'cancelled';
      saveBookings();
      refreshView();
      toast('Booking dibatalkan');
    },
  );
}

/* ======================================================
   KASIR: Operasional
   ====================================================== */
const STATUS = {
  main: ['Sedang Main', 'info', 's-main'],
  free: ['Tersedia', 'ok', 's-free'],
  book: ['Dipesan', 'warn', 's-book'],
  open: ['Open Billing', 'info', 's-open'],
  maint: ['Perawatan', 'off', 's-maint'],
};
/* daftar booking per unit (tampil di kartu Operasional) */
function bookingRows(u, excludeCode) {
  const list = bookings
    .filter(
      (b) =>
        b.unitId === u.id &&
        b.code !== excludeCode &&
        (b.status === 'confirmed' || b.status === 'pending') &&
        b.date >= todayISO(),
    )
    .sort((a, b) => (a.date === b.date ? a.start - b.start : a.date < b.date ? -1 : 1));
  if (!list.length) return '';
  const canStart = u.active && !sessionOf(u.id);
  return `<div class="ku-books"><p class="ku-books-title">Booking (${list.length})</p>${list
    .map((b) => {
      const waiting = b.status === 'pending',
        isToday = b.date === todayISO();
      return `<div class="ku-book"><div class="ku-book-info"><div class="ku-book-top"><b>${esc(b.code)}</b> • ${esc(b.nama)}</div><span>${isToday ? 'Hari ini' : dateLabel(b.date)} • ${hh(b.start)} – ${hh(b.start + b.dur)} (${b.dur} jam)</span><span>${waiting ? 'Menunggu pembayaran' : payInfo(b)}</span></div><div class="ku-book-acts">${
        !waiting && isToday && canStart
          ? `<button class="btn btn-primary" data-ka="startbook" data-code="${b.code}">Mulai</button>`
          : ''
      }<button class="btn btn-danger-o" data-ka="cancelbook" data-code="${b.code}">Batal</button></div></div>`;
    })
    .join('')}</div>`;
}

function renderKasir() {
  let nMain = 0,
    nFree = 0,
    nBook = 0;
  $('#kasir-units').innerHTML = units
    .map((u) => {
      const st = unitState(u),
        s = sessionOf(u.id),
        [label, pill, cls] = STATUS[st];
      let body = '',
        acts = '',
        dueCode = null;
      if (st === 'main') {
        nMain++;
        const due = s.total - s.paid;
        body = `<div class="ku-timer" data-t="${u.id}">${hms(remainingSec(s))}</div><div class="ku-meta"><span>Pelanggan: <b>${esc(s.cust)}</b></span><span>Paket ${s.hours} Jam • ${HM(s.startTs)} – ${HM(s.endTs)}</span><span>Pembayaran: <b>${due > 0 ? `Bayar saat selesai • ${rp0(due)}` : `Lunas (${esc(s.pay)})`}</b></span></div>`;
        acts = `<button class="btn btn-light" data-ka="addtime" data-id="${u.id}">+ Waktu</button><button class="btn btn-primary" data-ka="finish" data-id="${u.id}">Selesai</button>`;
      } else if (st === 'open') {
        nMain++;
        body = `<div class="ku-timer" data-t="${u.id}">${hms(elapsedSec(s))}</div><div class="ku-meta"><span>Pelanggan: <b>${esc(s.cust)}</b></span><span>Mulai ${HM(s.startTs)} • tarif ${rp0(u.rate)}/jam</span><span>Tagihan sementara: <b data-bill="${u.id}">${rp0(openCost(s, u))}</b></span></div>`;
        acts = `<button class="btn btn-primary" data-ka="finish" data-id="${u.id}">Selesai & Bayar</button>`;
      } else if (st === 'book') {
        nBook++;
        const b = dueBooking(u.id);
        dueCode = b.code;
        body = `<div class="ku-timer" style="font-size:22px">${esc(b.code)}</div><div class="ku-meta"><span>Pelanggan: <b>${esc(b.nama)}</b></span><span>${b.dur} jam • jadwal <b>${hh(b.start)} – ${hh(b.start + b.dur)}</b></span><span>${payInfo(b)} • Total ${rp0(b.total)}</span></div>`;
        acts = `<button class="btn btn-primary" data-ka="startbook" data-code="${b.code}">Konfirmasi & Mulai</button><button class="btn btn-danger-o" data-ka="cancelbook" data-code="${b.code}">Batalkan</button>`;
      } else if (st === 'free') {
        nFree++;
        body = `<div class="ku-meta"><span>Unit siap digunakan</span><span>Tarif <b>${rp0(u.rate)}/jam</b></span></div>`;
        acts = `<button class="btn btn-primary" data-ka="start1h" data-id="${u.id}">Mulai 1 Jam</button><button class="btn btn-light" data-ka="openbill" data-id="${u.id}">Open Billing</button>`;
      } else {
        /* Perawatan: hanya owner yang bisa mengubah — kasir tidak punya tombol aktifkan */
        body = `<div class="ku-meta"><span>Unit sedang dalam perawatan</span><span>Hanya owner yang bisa mengaktifkan kembali.</span></div>`;
      }
      return `<div class="kunit ${cls}"><div class="ku-top"><h5>${esc(u.name)}</h5><span class="pill ${pill}">${label}</span></div>${body}${acts ? `<div class="ku-actions">${acts}</div>` : ''}${bookingRows(u, dueCode)}</div>`;
    })
    .join('');
  $('#trx-rows').innerHTML = shiftTrx()
    .slice()
    .sort((a, b) => b.ts - a.ts)
    .map(
      (t) =>
        `<tr><td>${HM(t.ts)}</td><td>${esc(t.cust)}</td><td>${esc(t.unit)}</td><td>${esc(t.dur)}</td><td>${esc(t.method)}</td><td>${rp0(t.amount)}</td></tr>`,
    )
    .join('');
  $('#k-main').textContent = nMain;
  $('#k-free').textContent = nFree;
  $('#k-book').textContent = bookings.filter(
    (b) => b.date === todayISO() && b.status === 'confirmed',
  ).length;
  $('#k-income').textContent = rp0(shiftIncome());
}

/* ---- tambah waktu: jam custom (maks. 10 jam sekali tambah) ---- */
let wUnit = null;
const wCap = () => {
  const u = unitById(wUnit),
    s = sessionOf(wUnit);
  return u && s ? maxExtraHours(s, u.id) : 0;
};
function paintWaktu() {
  const u = unitById(wUnit),
    s = sessionOf(wUnit),
    cap = wCap(),
    inp = $('#w-hours');
  let h = parseInt(inp.value);
  if (isNaN(h) || h < 1) h = 1;
  if (cap >= 1 && h > cap) h = cap;
  inp.max = Math.max(cap, 1);
  inp.value = h;
  $('#w-cost').textContent = rp(cap >= 1 ? u.rate * h : 0);
  const hint = $('#w-hint');
  if (cap < 1) {
    hint.className = 'form-hint err';
    hint.textContent = `Tidak bisa menambah waktu: terbentur ${limitLabel(u.id, s.startTs, s.code)}.`;
  } else {
    hint.className = 'form-hint';
    hint.textContent =
      cap < CONFIG.MAX_KASIR_HOURS
        ? `Maksimal ${cap} jam lagi (terbentur ${limitLabel(u.id, s.startTs, s.code)}).`
        : `Maksimal ${CONFIG.MAX_KASIR_HOURS} jam sekali tambah. Tarif ${rp0(u.rate)}/jam.`;
  }
  $('#w-ok').disabled = cap < 1;
  $('#w-minus').disabled = cap < 1 || h <= 1;
  $('#w-plus').disabled = cap < 1 || h >= cap;
}
$('#w-hours').addEventListener('input', paintWaktu);
$('#w-minus').addEventListener('click', () => {
  $('#w-hours').value = (parseInt($('#w-hours').value) || 1) - 1;
  paintWaktu();
});
$('#w-plus').addEventListener('click', () => {
  $('#w-hours').value = (parseInt($('#w-hours').value) || 0) + 1;
  paintWaktu();
});
$('#w-ok').addEventListener('click', () => {
  const u = unitById(wUnit),
    s = sessionOf(wUnit),
    cap = wCap(),
    h = parseInt($('#w-hours').value);
  if (!s || !(h >= 1)) return;
  if (h > cap) return toast(`Maksimal ${cap} jam lagi`, true);
  s.endTs += h * 3600000;
  s.hours += h;
  s.total += u.rate * h;
  saveSessions();
  $('#modal-waktu').hidden = true;
  renderKasir();
  toast(`Waktu ditambah ${h} jam (${rp0(u.rate * h)}) • selesai ${HM(s.endTs)}`);
});

$('#kasir-units').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ka]');
  if (!b) return;
  const a = b.dataset.ka;
  if (a === 'startbook') return startBooking(b.dataset.code);
  if (a === 'cancelbook') return cancelBooking(b.dataset.code);
  const u = unitById(b.dataset.id),
    s = sessionOf(u.id);
  if (a === 'addtime') {
    wUnit = u.id;
    $('#w-hours').value = 1;
    $('#w-info').textContent = `${u.name} • ${s.cust} • sisa ${hms(remainingSec(s))}`;
    paintWaktu();
    openModal('modal-waktu');
  } else if (a === 'finish') {
    const total = s.mode === 'open' ? openCost(s, u) : s.total,
      due = Math.max(0, total - s.paid);
    confirmBox(
      'Akhiri sesi?',
      `${u.name} • ${s.cust} • Total ${rp0(total)}${s.paid > 0 ? ` • Sisa dibayar ${rp0(due)}` : ''}`,
      'Selesai & Catat',
      () => {
        if (due > 0)
          addTrx({
            cust: s.cust,
            unit: u.name,
            dur: s.mode === 'open' ? `${hms(elapsedSec(s)).slice(0, 5)} (open)` : jamText(s.hours),
            method: 'Tunai',
            amount: due,
            code: s.code || '',
          });
        if (s.code) {
          const bk = bookingByCode(s.code);
          if (bk) {
            bk.status = 'done';
            saveBookings();
          }
        }
        delete sessions[u.id];
        saveSessions();
        renderKasir();
        toast('Sesi selesai & transaksi dicatat');
      },
    );
  } else if (a === 'start1h') {
    if (maxWalkHours(u.id) < 1)
      return toast(`Tidak bisa mulai 1 jam: terbentur ${limitLabel(u.id, Date.now())}.`, true);
    const now = Date.now();
    sessions[u.id] = {
      mode: 'timed',
      cust: 'Walk-in',
      startTs: now,
      endTs: now + 3600000,
      hours: 1,
      total: u.rate,
      paid: 0,
      pay: 'Tunai',
      code: null,
    };
    saveSessions();
    renderKasir();
    toast(`Sesi ${u.name} dimulai`);
  } else if (a === 'openbill') {
    sessions[u.id] = {
      mode: 'open',
      cust: 'Walk-in',
      startTs: Date.now(),
      total: 0,
      paid: 0,
      pay: 'Tunai',
      code: null,
    };
    saveSessions();
    renderKasir();
    toast(`Open billing ${u.name} dimulai`);
  }
});

/* validasi kode booking */
$('#validate-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = $('#v-code').value.trim().toUpperCase(),
    r = $('#v-result');
  if (!code) return;
  const bk = bookingByCode(code);
  if (!bk) {
    r.className = 'form-hint err';
    r.textContent = `✗ Kode ${code} tidak ditemukan.`;
  } else if (bk.status === 'confirmed' || bk.status === 'started') {
    r.className = 'form-hint ok';
    r.textContent = `✓ ${code} valid — ${bk.nama}, ${bk.unitName}, ${dateLabel(bk.date)} ${pad(bk.start)}.00–${pad(bk.start + bk.dur)}.00. ${bk.status === 'started' ? 'Sedang bermain.' : `Sisa bayar ${rp0(sisaOf(bk))}.`}`;
  } else {
    const lab = { pending: 'menunggu pembayaran', cancelled: 'dibatalkan', done: 'sudah selesai' }[bk.status];
    r.className = 'form-hint err';
    r.textContent = `✗ ${code} tidak bisa dipakai (status: ${lab}).`;
  }
});

/* tutup shift (ada di Operasional & Booking di Tempat) */
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-shift]')) return;
  confirmBox(
    'Tutup shift?',
    `Total pemasukan shift ini ${rp0(shiftIncome())}. Kamu akan keluar dari panel kasir.`,
    'Tutup Shift',
    () => {
      session.set(null);
      go('login-kasir');
    },
  );
});

/* ======================================================
   KASIR: Booking Datang di Tempat
   ====================================================== */
function kbPaintUnits() {
  const sel = $('#kb-unit'),
    cur = sel.value;
  sel.innerHTML = units
    .filter((u) => u.active)
    .map((u) => `<option value="${u.id}">${esc(u.name)} — ${rp0(u.rate)}/jam</option>`)
    .join('');
  sel.value = cur && unitById(cur)?.active ? cur : units.find((u) => u.active)?.id || '';
}
function kbPaintJam() {
  const sel = $('#kb-jam'),
    cur = sel.value,
    date = $('#kb-tgl').value || todayISO();
  sel.innerHTML = [...Array(CONFIG.CLOSE_HOUR - CONFIG.OPEN_HOUR).keys()]
    .map((i) => CONFIG.OPEN_HOUR + i)
    .map((h) => `<option value="${hh(h)}" ${isPast(date, h, true) ? 'disabled' : ''}>${hh(h)}</option>`)
    .join('');
  const ok = [...sel.options].find((o) => o.value === cur && !o.disabled);
  sel.value = ok ? cur : ([...sel.options].find((o) => !o.disabled)?.value ?? cur);
}
function kbPaintDur(want) {
  const h = parseInt($('#kb-jam').value) || CONFIG.OPEN_HOUR,
    max = maxDurFrom(h),
    sel = $('#kb-dur'),
    keep = want ?? (+sel.value || 1);
  sel.innerHTML = [...Array(CONFIG.MAX_BOOKING_HOURS).keys()]
    .map((i) => `<option value="${i + 1}" ${i + 1 > max ? 'disabled' : ''}>${i + 1} jam</option>`)
    .join('');
  sel.value = Math.max(1, Math.min(keep, max));
  const hint = $('#kb-hint');
  hint.className = 'form-hint';
  hint.textContent = max < CONFIG.MAX_BOOKING_HOURS ? closeInfo(h) : '';
}
function kbCalc() {
  const u = unitById($('#kb-unit').value),
    dur = +$('#kb-dur').value,
    type = $('#kb-paytype').value;
  if (!u) return null;
  const total = u.rate * dur,
    now = type === 'full' ? total : type === 'dp' ? (total * CONFIG.DP_PERCENT) / 100 : 0;
  return { u, dur, total, now, type };
}
function kbSummary() {
  const c = kbCalc();
  $('#kb-total').textContent = c ? rp0(c.total) : 'Rp0';
  $('#kb-now').textContent = c ? rp0(c.now) : 'Rp0';
  $('#kb-rest').textContent = c ? rp0(c.total - c.now) : 'Rp0';
  $('#kb-method').disabled = !!c && c.type === 'none';
}
function renderKB() {
  if (!$('#kb-tgl').value || $('#kb-tgl').value < todayISO()) $('#kb-tgl').value = todayISO();
  $('#kb-tgl').min = todayISO();
  kbPaintUnits();
  kbPaintJam();
  kbPaintDur();
  kbSummary();
  const today = todayISO();
  const act = bookings.filter((b) => b.date === today);
  $('#kb-today').textContent = act.filter((b) => b.status !== 'cancelled' && b.status !== 'pending').length;
  $('#kb-wait').textContent = act.filter((b) => b.status === 'confirmed').length;
  $('#kb-play').textContent = act.filter((b) => b.status === 'started').length;
  $('#kb-sisa').textContent = rp0(
    act.filter((b) => b.status === 'confirmed' || b.status === 'started').reduce((a, b) => a + sisaOf(b), 0),
  );
}
$('#kb-tgl').addEventListener('input', () => {
  kbPaintJam();
  kbPaintDur();
  kbSummary();
});
$('#kb-jam').addEventListener('input', () => {
  kbPaintDur();
  kbSummary();
});
['kb-unit', 'kb-dur', 'kb-paytype'].forEach((id) => $('#' + id).addEventListener('input', kbSummary));
$('#kb-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const err = (m) => {
    $('#kb-err').textContent = m;
    toast(m, true);
  };
  expirePending();
  const c = kbCalc(),
    nama = $('#kb-nama').value.trim(),
    wa = $('#kb-wa').value.trim(),
    date = $('#kb-tgl').value,
    start = parseInt($('#kb-jam').value);
  if (!storeOpen) return err('Rental sedang ditutup (status diatur owner).');
  if (nama.length < 2) return err('Nama pelanggan wajib diisi.');
  if (wa && wa.replace(/\D/g, '').length < 9) return err('Nomor WhatsApp tidak valid.');
  if (!c) return err('Pilih unit dulu.');
  const bad = validateSlot({ unitId: c.u.id, date, start, dur: c.dur, byKasir: true });
  if (bad) return err(bad);
  $('#kb-err').textContent = '';
  const code = genCode(),
    method = c.now > 0 ? $('#kb-method').value : 'Belum bayar';
  const b = {
    code,
    nama,
    wa,
    unitId: c.u.id,
    unitName: c.u.name,
    date,
    start,
    dur: c.dur,
    total: c.total,
    paid: c.now,
    payType: c.type,
    method,
    status: 'confirmed',
    source: 'kasir',
    createdAt: Date.now(),
  };
  bookings.push(b);
  saveBookings();
  if (c.now > 0)
    addTrx({ cust: nama, unit: c.u.name, dur: jamText(c.dur), method, amount: c.now, code });
  $('#kb-nama').value = '';
  $('#kb-wa').value = '';
  renderKB();
  $('#kode-big').textContent = code;
  $('#kode-detail').innerHTML = `
    <div><span>Pelanggan</span><b>${esc(nama)}</b></div>
    <div><span>Unit</span><b>${esc(c.u.name)}</b></div>
    <div><span>Jadwal</span><b>${dateLabel(date)} • ${hh(start)} – ${hh(start + c.dur)}</b></div>
    <div><span>Total</span><b>${rp0(c.total)}</b></div>
    <div><span>Dibayar</span><b>${rp0(c.now)} ${c.now > 0 ? `(${esc(method)})` : ''}</b></div>
    <div><span>Sisa bayar di tempat</span><b>${rp0(c.total - c.now)}</b></div>`;
  openModal('modal-kode');
  toast('Booking masuk ke Operasional');
});
$('#kode-ops').addEventListener('click', () => {
  $('#modal-kode').hidden = true;
  go('kasir');
});
$('#kode-copy').addEventListener('click', () => {
  const t = $('#kode-big').textContent,
    ok = () => toast('Kode booking disalin');
  if (navigator.clipboard) navigator.clipboard.writeText(t).then(ok, ok);
  else ok();
});

/* ======================================================
   tick: jam, timer, bayar kedaluwarsa
   ====================================================== */
let tickN = 0;
setInterval(() => {
  tickN++;
  const d = new Date(),
    clock = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  $$('[data-clock]').forEach((c) => (c.textContent = clock));
  units.forEach((u) => {
    const s = sessionOf(u.id);
    if (!s) return;
    const el = document.querySelector(`[data-t="${u.id}"]`);
    if (el) {
      const rem = s.mode === 'main' || s.mode === 'timed' ? remainingSec(s) : null;
      el.textContent = hms(rem ?? elapsedSec(s));
      el.style.color = rem === 0 ? '#dc2626' : '';
    }
    const bl = document.querySelector(`[data-bill="${u.id}"]`);
    if (bl && s.mode === 'open') bl.textContent = rp0(openCost(s, u));
  });
  if (tickN % 10 === 0 && expirePending()) refreshView();
  if (tickN % 30 === 0) refreshView(); /* status "Dipesan" muncul saat mendekati jam booking */
}, 1000);

/* ---------- init ---------- */
buildSidebars();
paintStoreToggle();
if (!location.hash) history.replaceState(null, '', '#login-owner');
render();