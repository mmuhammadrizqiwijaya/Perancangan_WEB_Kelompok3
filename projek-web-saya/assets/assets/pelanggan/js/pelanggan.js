/* ===== Rental PS Zone — pelanggan.js =====
   Halaman pelanggan. Data & aturan bisnis ada di data.js (wajib dimuat lebih dulu). */
'use strict';

let currentBookingCode = null;
let qrTimer;
const PAGE = {
  views: ['pelanggan', 'cek-booking', 'qr'],
  def: 'pelanggan',
  guard(name) {
    return name === 'qr' && !currentBookingCode ? 'pelanggan' : null;
  },
  beforeRender() {
    clearInterval(qrTimer);
  },
  renderers: {
    pelanggan: () => renderCatalog(),
    'cek-booking': () => renderCekBooking(),
    qr: () => renderQR(),
  },
};

/* ---------- PELANGGAN: katalog ---------- */
let cType = 'all',
  cQuery = '';
/* untuk pelanggan: Tersedia / Dipakai / Perawatan */
const custState = (u) => {
  const s = unitState(u);
  return s === 'maint' ? 'maint' : s === 'main' || s === 'open' ? 'used' : 'free';
};
function renderCatalog() {
  const list = units.filter((u) => {
    if (cType === 'free') {
      if (custState(u) !== 'free') return false;
    } else if (cType !== 'all' && u.type !== cType) return false;
    const q = cQuery.toLowerCase();
    return !q || (u.name + ' ' + u.games.join(' ')).toLowerCase().includes(q);
  });
  $('#c-units').innerHTML =
    list
      .map((u) => {
        const s = custState(u),
          lab = { free: 'Tersedia', used: 'Dipakai', maint: 'Perawatan' }[s];
        return `<article class="ucard ${s === 'maint' ? 'off' : ''}">
      <div class="uhead"><span class="utype">${u.type}</span><span class="ustat ${s}"><i class="sdot"></i>${lab}</span></div>
      <h3>${esc(u.name)}</h3>
      <p class="spec">${esc(u.spec)} • 2 Stik</p>
      <div class="ugames">${u.games
        .slice(0, 4)
        .map((g) => `<span>${esc(g)}</span>`)
        .join('')}${u.games.length > 4 ? `<span>+${u.games.length - 4}</span>` : ''}</div>
      <div class="price">${rp(u.rate)} <small>/ jam</small></div>
      <div class="ubtns"><button class="btn u-light" data-jadwal="${u.id}" ${s === 'maint' ? 'disabled' : ''}>Cek Jadwal</button><button class="btn btn-primary" data-pilih="${u.id}" ${s === 'maint' ? 'disabled' : ''}>Booking Unit</button></div>
    </article>`;
      })
      .join('') || '<p class="empty" style="grid-column:1/-1">Unit tidak ditemukan.</p>';
  const ready = units.filter((u) => custState(u) === 'free').length;
  $('.hero-chips span').textContent = `${ready} dari ${units.length} unit siap dimainkan`;
  const sel = $('#b-unit'),
    cur = sel.value;
  sel.innerHTML = units
    .filter((u) => u.active)
    .map((u) => `<option value="${u.id}">${esc(u.name)} — ${rp0(u.rate)}/jam</option>`)
    .join('');
  sel.value = cur && unitById(cur)?.active ? cur : units.find((u) => u.active)?.id || '';
  updateSummary();
}
$('#c-filters').addEventListener('click', (e) => {
  const c = e.target.closest('.cchip');
  if (!c) return;
  cType = c.dataset.t;
  $$('#c-filters .cchip').forEach((x) => x.classList.toggle('active', x === c));
  renderCatalog();
});
$('#c-search').addEventListener('input', (e) => {
  cQuery = e.target.value;
  renderCatalog();
});
$('#c-units').addEventListener('click', (e) => {
  const j = e.target.closest('[data-jadwal]'),
    p = e.target.closest('[data-pilih]');
  if (j) openJadwal(j.dataset.jadwal);
  if (p) {
    $('#b-unit').value = p.dataset.pilih;
    updateSummary();
    $('#booking').scrollIntoView({ behavior: 'smooth' });
    toast(`${unitById(p.dataset.pilih).name} dipilih`);
  }
});

/* ---------- PELANGGAN: modal jadwal ---------- */
const dateChips = () =>
  [0, 1, 2, 3].map((n) => {
    const iso = isoAdd(n),
      d = new Date(iso + 'T00:00:00'),
      tgl = `${d.getDate()} ${MONTH[d.getMonth()]}`;
    return [iso, n === 0 ? `Hari Ini, ${tgl}` : n === 1 ? `Besok, ${tgl}` : `${DAYS[d.getDay()].slice(0, 3)}, ${tgl}`];
  });
const J = { unitId: null, date: todayISO(), s: null, e: null };
const slotHours = () => [...Array(CONFIG.CLOSE_HOUR - CONFIG.OPEN_HOUR).keys()].map((i) => CONFIG.OPEN_HOUR + i);

function openJadwal(id) {
  const u = unitById(id),
    formDate = $('#b-tgl').value;
  Object.assign(J, {
    unitId: id,
    date: dateChips().some((d) => d[0] === formDate) ? formDate : todayISO(),
    s: null,
    e: null,
  });
  if (J.date === formDate && $('#b-unit').value === id) {
    const h = parseInt($('#b-jam').value),
      d = +$('#b-dur').value;
    if (!isNaN(h) && !validateSlot({ unitId: id, date: J.date, start: h, dur: d })) {
      J.s = h;
      J.e = h + d;
    }
  }
  $('#j-type').textContent = u.type;
  $('#j-title').textContent = `Jadwal Unit: ${u.name}`;
  $('#j-sub').textContent = `${u.spec} • ${rp0(u.rate)} / jam`;
  paintJadwal();
  openModal('modal-jadwal');
}
function paintJadwal() {
  const booked = bookedHours(J.unitId, J.date);
  $('#j-dates').innerHTML = dateChips()
    .map(
      (d) =>
        `<button class="dchip ${d[0] === J.date ? 'active' : ''}" data-d="${d[0]}">${d[1]}</button>`,
    )
    .join('');
  let html = '',
    anyFree = false;
  slotHours().forEach((h) => {
    const past = isPast(J.date, h),
      b = booked.has(h) || past,
      sel = J.s != null && h >= J.s && h < J.e;
    if (!b) anyFree = true;
    html += `<button class="slot ${sel ? 'sel' : b ? 'booked' : 'free'}" data-h="${h}" ${b ? 'disabled' : ''}><b>${hh(h)} - ${hh(h + 1)}</b><em>${sel ? (h === J.s ? `Pilihanmu (${J.e - J.s} Jam)` : 'Pilihanmu') : past ? 'Lewat' : b ? 'Dipakai' : 'Tersedia'}</em></button>`;
  });
  $('#j-slots').innerHTML = html;
  const st = $('#j-status');
  st.className = 'badge-free' + (anyFree ? '' : ' busy');
  st.innerHTML = `<i class="dot ${anyFree ? 'g' : 'y'}"></i> ${anyFree ? 'Tersedia' : 'Penuh'}`;
}
$('#j-dates').addEventListener('click', (e) => {
  const d = e.target.closest('.dchip');
  if (d) {
    J.date = d.dataset.d;
    J.s = J.e = null;
    paintJadwal();
  }
});
$('#j-slots').addEventListener('click', (e) => {
  const b = e.target.closest('.slot');
  if (!b || b.disabled) return;
  const h = +b.dataset.h,
    booked = bookedHours(J.unitId, J.date),
    free = (x) => !booked.has(x) && !isPast(J.date, x);
  if (J.s == null) {
    J.s = h;
    J.e = h + 1;
  } else if (h === J.e && free(h)) J.e = h + 1;
  else if (h === J.s - 1 && free(h)) J.s = h;
  else if (h >= J.s && h < J.e) {
    if (J.e - J.s === 1) J.s = J.e = null;
    else if (h === J.e - 1) J.e--;
    else if (h === J.s) J.s++;
    else {
      J.s = h;
      J.e = h + 1;
    }
  } else {
    J.s = h;
    J.e = h + 1;
  }
  if (J.s != null && J.e - J.s > CONFIG.MAX_BOOKING_HOURS) {
    J.e = J.s + CONFIG.MAX_BOOKING_HOURS;
    toast(`Maksimal ${CONFIG.MAX_BOOKING_HOURS} jam per booking`);
  }
  paintJadwal();
});
$('#j-book').addEventListener('click', () => {
  if (J.s == null) return toast('Pilih slot jam dulu', true);
  $('#b-unit').value = J.unitId;
  $('#b-tgl').value = J.date;
  paintJam();
  $('#b-jam').value = hh(J.s);
  paintDur(J.e - J.s);
  $('#modal-jadwal').hidden = true;
  updateSummary();
  $('#booking').scrollIntoView({ behavior: 'smooth' });
  toast('Slot terisi di form booking');
});
$('#b-cek').addEventListener('click', () => {
  if ($('#b-unit').value) openJadwal($('#b-unit').value);
});

/* ---------- PELANGGAN: form booking ---------- */
const payMethod = () => $('input[name=pay]:checked').value;
const payType = () => $('input[name=paytype]:checked').value; // 'dp' | 'full'

/* pilihan jam mulai: jam yang sudah lewat (hari ini) dimatikan */
function paintJam() {
  const sel = $('#b-jam'),
    cur = sel.value,
    date = $('#b-tgl').value || todayISO();
  const hrs = slotHours();
  sel.innerHTML = hrs
    .map((h) => `<option value="${hh(h)}" ${isPast(date, h) ? 'disabled' : ''}>${hh(h)}</option>`)
    .join('');
  const ok = [...sel.options].find((o) => o.value === cur && !o.disabled);
  sel.value = ok ? cur : ([...sel.options].find((o) => !o.disabled)?.value ?? cur);
}
/* pilihan durasi: dibatasi 5 jam & jam tutup (mis. mulai 22:00 → hanya 1 jam) */
function paintDur(want) {
  const h = parseInt($('#b-jam').value) || CONFIG.OPEN_HOUR,
    max = maxDurFrom(h),
    sel = $('#b-dur'),
    keep = want ?? (+sel.value || 1);
  sel.innerHTML = [...Array(CONFIG.MAX_BOOKING_HOURS).keys()]
    .map((i) => `<option value="${i + 1}" ${i + 1 > max ? 'disabled' : ''}>${i + 1} jam</option>`)
    .join('');
  sel.value = Math.max(1, Math.min(keep, max));
  const hint = $('#b-hint');
  hint.textContent = max < CONFIG.MAX_BOOKING_HOURS ? closeInfo(h) : '';
}
const calc = () => {
  const u = unitById($('#b-unit').value),
    dur = +$('#b-dur').value;
  if (!u) return null;
  const total = u.rate * dur,
    full = payType() === 'full';
  return { u, dur, total, now: full ? total : (total * CONFIG.DP_PERCENT) / 100, full };
};
function updateSummary() {
  const c = calc();
  if (!c) return;
  const h = parseInt($('#b-jam').value) || 0,
    tgl = $('#b-tgl').value;
  $('#s-unit').textContent = c.u.name;
  $('#s-tgl').textContent = tgl ? dateLabel(tgl) : '-';
  $('#s-jam').textContent = `${pad(h)}.00 – ${pad(h + c.dur)}.00 (${c.dur} jam)`;
  $('#s-rate').textContent = rp0(c.u.rate) + ' / jam';
  $('#s-total').textContent = rp(c.total);
  $('#s-pay').textContent = rp(c.now);
  $('#s-paylabel').textContent = c.full
    ? 'Bayar lunas sekarang'
    : `DP ${CONFIG.DP_PERCENT}% dibayar sekarang`;
  $('#s-via').textContent = payMethod();
}
/* petunjuk jam yang masih bisa dipilih untuk tanggal terpilih */
function dayHint() {
  const date = $('#b-tgl').value,
    el = $('#b-day-hint');
  if (date !== todayISO()) {
    el.textContent = '';
    return;
  }
  const first = slotHours().find((h) => !isPast(date, h));
  el.textContent =
    first == null
      ? 'Jam hari ini sudah habis. Pilih tanggal besok.'
      : `Hari ini jam yang sudah lewat tidak bisa dipilih (mulai ${hh(first)}). Untuk jam pagi, pilih tanggal besok.`;
}
const clearErr = () => ($('#b-err').textContent = '');
$('#b-tgl').addEventListener('input', () => {
  clearErr();
  paintJam();
  paintDur();
  dayHint();
  updateSummary();
});
$('#b-jam').addEventListener('input', () => {
  clearErr();
  paintDur();
  updateSummary();
});
['b-unit', 'b-dur'].forEach((id) =>
  $('#' + id).addEventListener('input', () => {
    clearErr();
    updateSummary();
  }),
);
$$('input[name=pay], input[name=paytype]').forEach((r) =>
  r.addEventListener('change', () => {
    clearErr();
    updateSummary();
  }),
);

$('#b-lanjut').addEventListener('click', () => {
  const err = (m) => {
    $('#b-err').textContent = m;
    toast(m, true);
  };
  expirePending();
  const c = calc(),
    nama = $('#b-nama').value.trim(),
    wa = $('#b-wa').value.trim(),
    tgl = $('#b-tgl').value,
    h = parseInt($('#b-jam').value);
  if (!storeOpen) return err('Maaf, rental sedang tutup.');
  if (nama.length < 2) return err('Nama lengkap wajib diisi.');
  if (wa.replace(/\D/g, '').length < 9) return err('Nomor WhatsApp tidak valid.');
  if (!c) return err('Pilih unit dulu.');
  const bad = validateSlot({ unitId: c.u.id, date: tgl, start: h, dur: c.dur });
  if (bad) return err(bad);
  $('#b-err').textContent = '';
  const code = genCode();
  bookings.push({
    code,
    nama,
    wa,
    unitId: c.u.id,
    unitName: c.u.name,
    date: tgl,
    start: h,
    dur: c.dur,
    total: c.total,
    paid: 0,
    due: c.now,
    payType: payType(),
    method: payMethod(),
    status: 'pending',
    source: 'online',
    createdAt: Date.now(),
  });
  saveBookings();
  currentBookingCode = code;
  go('qr');
});

/* ---------- kritik pelanggan ---------- */
let rating = 5;
function paintStars() {
  $('#stars').innerHTML = [1, 2, 3, 4, 5]
    .map(
      (i) =>
        `<button type="button" data-s="${i}" class="${i <= rating ? 'on' : ''}"><svg class="ic"><use href="#i-star"/></svg></button>`,
    )
    .join('');
}
$('#stars').addEventListener('click', (e) => {
  const b = e.target.closest('[data-s]');
  if (b) {
    rating = +b.dataset.s;
    paintStars();
  }
});
$('#kritik-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const nama = $('#k-nama').value.trim() || 'Anonim',
    msg = $('#k-pesan').value.trim();
  if (msg.length < 5) return toast('Tulis pesan minimal 5 karakter', true);
  const jenis = $('#k-jenis').value;
  kritik.unshift({
    id: Date.now(),
    nama,
    jenis,
    tag: { 'Request Game': 'purple', 'Kondisi PS': 'orange', Pelayanan: 'green' }[jenis],
    rating,
    msg,
    time: 'Baru saja',
    read: false,
  });
  saveKritik();
  e.target.reset();
  rating = 5;
  paintStars();
  toast('Terima kasih! Masukanmu sudah dikirim ke owner.');
});

/* ---------- PELANGGAN: halaman bayar (QRIS / Transfer Bank) ---------- */
function stepsFor(method, due) {
  const done = {
    t: 'Selesaikan pembayaran',
    d: 'Setelah berhasil, status booking otomatis berubah dan kode booking tersimpan.',
  };
  if (method === 'QRIS')
    return [
      { t: 'Buka aplikasi pembayaran', d: 'Gunakan e-wallet atau m-banking yang mendukung QRIS.' },
      { t: 'Pilih menu Scan QR', d: 'Arahkan kamera ke QR di samping sampai terbaca.' },
      { t: 'Cek nominal dan nama', d: `Pastikan nominal ${rp(due)} dan merchant Rental PS Zone.` },
      done,
    ];
  const B = CONFIG.BANK;
  return [
    { t: 'Buka m-banking atau ATM', d: 'Pilih menu transfer ke rekening bank.' },
    { t: 'Masukkan rekening tujuan', d: `${B.name} ${B.number} a.n. ${B.holder}.` },
    { t: 'Cek nominal', d: `Transfer tepat ${rp(due)} sesuai nominal di samping.` },
    done,
  ];
}
function renderQR() {
  const b = bookings.find((x) => x.code === currentBookingCode);
  if (!b) return go('pelanggan');
  const due = b.due ?? b.total / 2,
    full = b.payType === 'full' || due >= b.total,
    isQris = b.method === 'QRIS',
    deadline = b.createdAt + CONFIG.LOCK_MINUTES * 60000,
    B = CONFIG.BANK;
  $('#qr-title').textContent = isQris ? 'Scan QR untuk Bayar' : 'Transfer ke Rekening';
  $('#qr-sub').textContent = `Pembayaran ${full ? 'lunas' : 'DP'} booking ${b.unitName}`;
  $('#qr-deadline').textContent = HM(deadline);
  $('#qr-amount').textContent = rp(due);
  $('#qr-code').textContent = b.code;
  $('#qr-note').textContent = full
    ? 'Pembayaran lunas • tidak ada sisa di tempat'
    : `DP ${CONFIG.DP_PERCENT}% • sisa ${rp(b.total - due)} dibayar di kasir saat datang`;
  $('#qr-steps-sub').textContent = `Ikuti 4 langkah berikut untuk menyelesaikan ${full ? 'pembayaran' : 'DP'}.`;
  $('#qr-steps').innerHTML = stepsFor(b.method, due)
    .map(
      (s, i) =>
        `<li><i>${i + 1}</i><div><b>${esc(s.t)}</b><span>${esc(s.d)}</span></div></li>`,
    )
    .join('');
  $('#qr-box').hidden = !isQris;
  $('#bank-box').hidden = isQris;
  $('#bank-name').textContent = B.name;
  $('#bank-no').textContent = B.number;
  $('#bank-holder').textContent = 'a.n. ' + B.holder;
  const img = $('#qr-img');
  img.dataset.qi = 0;
  img.onerror = () => qrFallback(img, b.code);
  img.src = QR_SOURCES[0];
  const check = () => {
    expirePending();
    if (b.status === 'cancelled') {
      clearInterval(qrTimer);
      toast('Waktu bayar habis. Silakan booking ulang.', true);
      go('pelanggan');
    }
  };
  qrTimer = setInterval(check, 1000);
}
$('#bank-copy').addEventListener('click', () => {
  const no = CONFIG.BANK.number.replace(/\D/g, '');
  const ok = () => toast('Nomor rekening disalin');
  if (navigator.clipboard) navigator.clipboard.writeText(no).then(ok, ok);
  else ok();
});
$('#qr-paid').addEventListener('click', () => {
  const b = bookings.find((x) => x.code === currentBookingCode);
  if (!b) return;
  const amount = b.due ?? b.total / 2;
  b.status = 'confirmed';
  b.paid = amount;
  saveBookings();
  addTrx({
    cust: b.nama,
    unit: b.unitName,
    dur: jamText(b.dur),
    method: b.method,
    amount,
    code: b.code,
    source: 'online',
  });
  $('#cb-code').value = b.code;
  toast('Pembayaran berhasil! Kode booking: ' + b.code);
  go('cek-booking');
});
$('#qr-cancel').addEventListener('click', () =>
  confirmBox(
    'Batalkan pembayaran?',
    'Booking ini akan dibatalkan dan slot dilepas.',
    'Ya, Batalkan',
    () => {
      const b = bookings.find((x) => x.code === currentBookingCode);
      if (b && b.status === 'pending') {
        b.status = 'cancelled';
        saveBookings();
      }
      go('pelanggan');
    },
  ),
);

/* ---------- PELANGGAN: cek booking ---------- */
function renderCekBooking() {
  showBooking($('#cb-code').value.trim());
}
function showBooking(codeRaw) {
  const code = codeRaw.toUpperCase(),
    b = bookings.find((x) => x.code === code),
    box = $('#cb-result');
  if (!code) {
    box.innerHTML = '<p class="cb-empty">Masukkan kode booking di atas.</p>';
    return;
  }
  if (!b) {
    box.innerHTML = `<p class="cb-empty">Kode booking <b>${esc(code)}</b> tidak ditemukan. Periksa kembali kodenya.</p>`;
    return;
  }
  const full = b.paid >= b.total,
    sisa = b.status === 'done' ? 0 : Math.max(0, b.total - b.paid),
    pill =
      b.status === 'confirmed'
        ? ['ok', full ? 'Terkonfirmasi (Lunas)' : b.paid > 0 ? 'Terkonfirmasi (DP Lunas)' : 'Terkonfirmasi (Bayar di Kasir)']
        : b.status === 'started'
          ? ['ok', 'Sedang Bermain']
          : b.status === 'done'
            ? ['ok', 'Selesai']
            : b.status === 'pending'
              ? ['wait', 'Menunggu Pembayaran']
              : ['cancel', 'Dibatalkan'];
  const jam = `${pad(b.start)}.00 – ${pad(b.start + b.dur)}.00 WIB (${b.dur} Jam)`;
  const payLabel = full
    ? 'Pembayaran Terbayar'
    : b.paid > 0
      ? `DP ${Math.round((b.paid / b.total) * 100)}% Terbayar`
      : 'Terbayar';
  box.innerHTML = `
    <div class="cb-head"><h2>Kode Booking: ${esc(b.code)}</h2><span class="st-pill ${pill[0]}"><i></i>${pill[1]}</span></div>
    <div class="cb-sep"></div>
    <div class="cb-cols">
      <div><h3>Detail Penyewaan</h3>
        <div class="kv"><span>Unit</span><b>${esc(b.unitName)}</b></div><div class="kv"><span>Tanggal</span><b>${dateLabel(b.date)}</b></div>
        <div class="kv"><span>Jam Main</span><b>${jam}</b></div><div class="kv"><span>Nama</span><b>${esc(b.nama)}</b></div><div class="kv"><span>No. WA</span><b>${esc(b.wa || '-')}</b></div></div>
      <div><h3>Rincian Pembayaran</h3>
        <div class="pay-inner"><div class="pay-lines">
          <div><span>Total Biaya</span><span>${rp0(b.total)}</span></div>
          <div class="dp"><span>${payLabel}</span><span>${rp0(b.paid)}</span></div><hr>
          <div class="rest"><span>Sisa Bayar di Tempat</span><b>${rp0(sisa)}</b></div></div>
          <div class="mini-qr">${qrImg(b.code)}<span>Tunjukkan ke kasir saat datang</span></div></div></div>
    </div>
    <div class="cb-sep"></div>
    <div class="cb-actions">
      <button class="btn btn-light" id="cb-dl"><svg class="ic"><use href="#i-download"/></svg> Unduh Bukti Booking</button>
      <button class="btn btn-primary" id="cb-wa"><svg class="ic"><use href="#i-wa"/></svg> Hubungi Admin (WA)</button>
    </div>`;
  $('#cb-dl').onclick = () => {
    const txt = `BUKTI BOOKING — RENTAL PS ZONE\n\nKode Booking : ${b.code}\nStatus       : ${pill[1]}\nUnit         : ${b.unitName}\nTanggal      : ${dateLabel(b.date)}\nJam Main     : ${jam}\nNama         : ${b.nama}\nNo. WA       : ${b.wa || '-'}\n\nTotal Biaya  : ${rp0(b.total)}\nTerbayar     : ${rp0(b.paid)}\nSisa Bayar   : ${rp0(sisa)}\n`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' }));
    a.download = `bukti-${b.code}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  $('#cb-wa').onclick = () =>
    window.open(
      `https://wa.me/${CONFIG.WA_ADMIN}?text=${encodeURIComponent(`Halo admin Rental PS Zone, saya ingin menanyakan booking ${b.code}`)}`,
      '_blank',
    );
}
$('#cb-form').addEventListener('submit', (e) => {
  e.preventDefault();
  showBooking($('#cb-code').value.trim());
});

/* ---------- init ---------- */
$('#b-tgl').min = todayISO();
$('#b-tgl').value = todayISO();
paintJam();
/* kalau semua jam hari ini sudah lewat, langsung pindah ke besok */
if (![...$('#b-jam').options].some((o) => !o.disabled)) {
  $('#b-tgl').value = isoAdd(1);
  paintJam();
}
dayHint();
$('#b-jam').value = $('#b-jam').querySelector('option[value="18:00"]:not([disabled])')
  ? '18:00'
  : $('#b-jam').value;
paintDur(2);
paintStoreToggle();
paintStars();
setInterval(() => expirePending() && refreshView(), 30000);
if (!location.hash) history.replaceState(null, '', '#pelanggan');
render();