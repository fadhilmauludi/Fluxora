/* App shell: login gate, navigation, user card, notifications, marketplace simulator. */
(function () {
  const FX = window.FX;
  const S = FX.store;
  const ui = FX.ui;
  const esc = FX.esc;

  // [route, label, subtitle, icon]
  const NAV = [
    ['ringkasan', 'Ringkasan', 'Kondisi bisnis hari ini dalam satu layar', 'home'],
    ['stok', 'Stok', 'Satu angka stok per model dan ukuran, dipakai Shopee dan Tokopedia sekaligus', 'grid'],
    ['pesanan', 'Pesanan', 'Pesanan dari dua marketplace dalam satu antrean', 'bag'],
    ['masuk', 'Barang masuk', 'PO ke maklon dan penerimaan barang', 'box'],
    ['keuangan', 'Keuangan', 'Buku kas yang terisi sendiri dari stok dan pesanan', 'wallet'],
    ['laporan', 'Laporan', 'Laporan penjualan bulanan, produk terlaris, stok, dan kas yang dapat diunduh', 'report'],
    ['forecast', 'Forecast', 'Berapa yang perlu dipesan ke maklon, dan kapan', 'trend'],
    ['aktivitas', 'Aktivitas', 'Jejak setiap perubahan dan setiap sinkronisasi', 'clock'],
    ['pengaturan', 'Pengaturan', 'Parameter, foto produk, hak akses', 'gear'],
    ['panduan', 'Panduan', 'Modul belajar, panduan interaktif, langkah per tugas, istilah, dan tanya jawab', 'book'],
  ];

  const app = (FX.app = { screen: null, live: null, lastSync: { shopee: Date.now(), tokopedia: Date.now() } });

  function allowed() {
    return S.SCREENS[S.role];
  }

  app.go = function (screen, ref) {
    if (!FX.auth.session()) return;
    if (!allowed().includes(screen)) screen = allowed()[0];
    const changed = app.screen !== screen;
    app.screen = screen;
    app.ref = ref || null;
    if (location.hash !== '#' + screen) history.replaceState(null, '', '#' + screen);
    render(changed ? 'nav' : null);
    if (changed) window.scrollTo(0, 0);
  };

  function renderRail() {
    const notifs = S.notifications();
    const open = S.openOrders();
    const late = open.filter((o) => o.shipBy < Date.now()).length;
    const counts = { pesanan: open.length ? '<span class="cnt ' + (late ? 'crit' : '') + '" aria-label="' + open.length + ' perlu dikirim">' + open.length + '</span>' : '' };
    const fcDue = FX.forecast.all().filter((f) => f.status === 'pesan').length;
    if (fcDue) counts.forecast = '<span class="cnt" aria-label="' + fcDue + ' model perlu dipesan">' + fcDue + '</span>';
    document.querySelector('.nav').innerHTML = NAV.filter(([k]) => allowed().includes(k))
      .map(([k, label, , icon]) => '<a href="#' + k + '" data-go="' + k + '" class="' + (app.screen === k ? 'on' : '') + '"' + (app.screen === k ? ' aria-current="page"' : '') + '>' + ui.icon(icon, 18) + '<span>' + label + '</span>' + (counts[k] || '') + '</a>')
      .join('') +
      '<a href="about.html" class="nav-ext">' + ui.icon('info', 18) + '<span>Tentang tim</span></a>';

    const acc = FX.auth.account();
    document.querySelector('.rail-foot').innerHTML =
      '<div class="sync-state"><div class="sync-title">Sinkronisasi kanal</div>' +
      Object.entries(FX.CHANNELS)
        .map(([k, c]) => '<div class="sync-row"><span class="dot ' + k + '" id="dot-' + k + '"></span><span>' + c.name + '</span><span class="t" id="sync-' + k + '">' + FX.ago(app.lastSync[k]) + '</span></div>')
        .join('') +
      '</div>' +
      '<div class="user-card"><span class="avatar">' + acc.initials + '</span><div style="min-width:0"><div class="nm">' + esc(acc.name) + '</div><div class="rl">' + esc(acc.email) + '</div></div>' +
      '<button class="icon-btn-inverse" id="chpw" title="Ganti kata sandi" aria-label="Ganti kata sandi">' + ui.icon('lock', 18) + '</button>' +
      '<button class="icon-btn-inverse" id="logout" title="Keluar" aria-label="Keluar">' + ui.icon('logout', 18) + '</button></div>';
    document.getElementById('logout').onclick = logout;
    document.getElementById('chpw').onclick = changePassword;

    const badge = notifs.filter((n) => !S.state.readNotifs[n.key]).length;
    const b = document.querySelector('.bell .badge');
    b.textContent = badge;
    b.hidden = !badge;
    document.querySelector('.bell').setAttribute('aria-label', 'Perlu perhatian, ' + badge + ' belum dibaca');
  }

  function renderTop() {
    const meta = NAV.find((n) => n[0] === app.screen);
    document.querySelector('.top-title').innerHTML = '<h1>' + meta[1] + '</h1><div class="sub">' + meta[2] + '</div>';
    document.title = meta[1] + ' — Fluxora';
    const liveBtn = document.querySelector('[data-sim="live"]');
    liveBtn.classList.toggle('live-on', !!app.live);
    liveBtn.setAttribute('aria-pressed', String(!!app.live));
    liveBtn.innerHTML = ui.icon('bolt', 14) + (app.live ? 'Otomatis aktif' : 'Otomatis');
  }

  function render(reason) {
    if (!FX.auth.session()) return;
    if (!allowed().includes(app.screen)) app.screen = allowed()[0];
    renderRail();
    renderTop();
    const view = FX.views[app.screen];
    const el = document.querySelector('.view');
    const keepY = window.scrollY;
    const focusId = document.activeElement && document.activeElement.id;
    const focusPos = focusId && document.activeElement.selectionStart;
    el.innerHTML = view.render(app.ref);
    if (view.mount) view.mount(el, app.ref);
    if (reason === 'nav') {
      el.classList.remove('view-enter');
      void el.offsetWidth;
      el.classList.add('view-enter');
    }
    if (reason === 'bg') window.scrollTo(0, keepY);
    if (focusId) {
      const f = document.getElementById(focusId);
      if (f && el.contains(f)) {
        f.focus();
        if (focusPos != null && f.setSelectionRange) f.setSelectionRange(focusPos, focusPos);
      }
    }
  }
  app.render = render;

  // ----------------------------------------------------------- auth flow
  function enter() {
    const acc = FX.auth.account();
    if (!acc) return FX.auth.show();
    S.setRole(acc.role, true);
    document.body.classList.remove('is-auth');
    app.screen = null;
    app.go(location.hash.slice(1) || allowed()[0]);
  }
  function changePassword() {
    const f = (id, label) => '<label class="field full"><span>' + label + '</span><input type="password" id="' + id + '" autocomplete="' + (id === 'pw-old' ? 'current-password' : 'new-password') + '"></label>';
    ui.drawer({
      title: 'Ganti kata sandi',
      sub: FX.auth.account().name + ' · minimal ' + FX.auth.MIN_LEN + ' karakter',
      body: '<div class="form-grid">' + f('pw-old', 'Kata sandi lama') + f('pw-new', 'Kata sandi baru') + f('pw-new2', 'Ulangi kata sandi baru') + '</div><div id="pw-err" class="callout critical" style="margin-top:12px" hidden></div>',
      foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="pw-save">Simpan kata sandi</button>',
      onMount(d) {
        d.querySelector('#pw-save').onclick = async () => {
          const v = (id) => d.querySelector('#' + id).value;
          const msg = await FX.auth.changePassword(v('pw-old'), v('pw-new'), v('pw-new2'));
          const err = d.querySelector('#pw-err');
          if (msg) return ((err.textContent = msg), (err.hidden = false));
          ui.closeDrawer();
          S.logEvent(FX.auth.account().name + ' mengganti kata sandi.');
          ui.toast('Kata sandi berhasil diganti. Gunakan kata sandi baru saat masuk berikutnya.', '', 'Akun');
        };
      },
    });
  }
  function logout() {
    if (FX.tour.active) FX.tour.stop();
    if (app.live) {
      clearInterval(app.live);
      app.live = null;
    }
    ui.closeDrawer();
    FX.auth.logout();
    FX.auth.show();
  }

  // ----------------------------------------------------------- notifications
  function openNotifs() {
    const list = S.notifications();
    const body = list.length
      ? '<div class="panel"><div class="list">' +
        list
          .map(
            (n) =>
              '<div class="li click ' + (S.state.readNotifs[n.key] ? 'read' : '') + '" data-n="' + esc(n.key) + '" data-to="' + n.go + '" data-ref="' + esc(n.ref) + '" tabindex="0" role="button">' +
              ui.lvl(n.level, ui.kindLabel(n.kind)) +
              '<div><div class="ttl">' + esc(n.title) + '</div><div class="body">' + esc(n.body) + '</div></div>' +
              '<span class="chev">' + ui.icon('chev', 16) + '</span></div>',
          )
          .join('') +
        '</div></div>'
      : '<div class="empty">Tidak ada hal yang perlu ditindaklanjuti.</div>';
    const d = ui.drawer({
      title: 'Perlu perhatian',
      sub: list.length + ' hal: batas serah kurir, stok menipis, rekomendasi PO, dan laporan staf',
      body,
      foot: list.length ? '<button class="btn" data-readall>Tandai semua dibaca</button>' : '',
    });
    d.querySelectorAll('[data-n]').forEach((li) => {
      const open = () => {
        S.state.readNotifs[li.dataset.n] = Date.now();
        S.save();
        ui.closeDrawer();
        app.go(li.dataset.to, li.dataset.ref);
      };
      li.addEventListener('click', open);
      li.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open()));
    });
    const ra = d.querySelector('[data-readall]');
    if (ra)
      ra.onclick = () => {
        list.forEach((n) => (S.state.readNotifs[n.key] = Date.now()));
        S.commit();
        ui.closeDrawer();
      };
  }

  // -------------------------------------------------------------- simulator
  // Stands in for Shopee Open Platform / Tokopedia webhooks: every simulated
  // order goes through the same store action a real webhook would call.
  function randomOrder(channel, forced) {
    const st = S.state;
    const r = FX.rand;
    let items;
    if (forced) items = [forced];
    else {
      const p = weightedProduct();
      const sizes = FX.SIZES.filter((s) => p.stock[s] > 0);
      const size = sizes.length ? sizes[Math.floor(r() * sizes.length)] : FX.SIZES[Math.floor(r() * 4)];
      items = [{ pid: p.id, size, qty: 1, price: p.price }];
    }
    const couriers = st.couriers[channel];
    const courier = couriers[Math.floor(r() * couriers.length)];
    const instant = /Instant|Same Day/.test(courier);
    return S.placeOrder({ channel, items, buyer: st.buyers[Math.floor(r() * st.buyers.length)], courier, shipHours: instant ? 2.5 : 18 + Math.floor(r() * 18) });
  }
  function weightedProduct() {
    const ps = S.state.products;
    const w = ps.map((p) => 1 + FX.forecast.one(p.id).perWeek);
    let x = FX.rand() * FX.sum(w);
    for (let i = 0; i < ps.length; i++) if ((x -= w[i]) <= 0) return ps[i];
    return ps[0];
  }
  function announce(res, channel) {
    pulse(channel);
    if (res.ok) {
      const it = res.order.items[0];
      const p = S.product(it.pid);
      const other = channel === 'shopee' ? 'tokopedia' : 'shopee';
      ui.toast(esc(p.name) + ' ' + it.size + ' terjual. Stok saat ini ' + p.stock[it.size] + ', dan listing ' + FX.CHANNELS[other].name + ' ikut diperbarui.', '', 'Pesanan ' + FX.CHANNELS[channel].name);
      pulse(other);
    } else {
      ui.toast('Checkout di ' + FX.CHANNELS[channel].name + ' ditolak karena ' + esc(res.reason) + ' di semua kanal. Tidak ada pesanan yang perlu dibatalkan.', 'bad', 'Overselling dicegah');
    }
  }
  function pulse(ch) {
    app.lastSync[ch] = Date.now();
    const dot = document.getElementById('dot-' + ch);
    if (dot) {
      dot.classList.remove('pulse');
      void dot.offsetWidth;
      dot.classList.add('pulse');
    }
  }
  /** Two buyers, two marketplaces, one last unit. */
  function race() {
    const candidates = [];
    S.state.products.forEach((p) => FX.SIZES.forEach((s) => p.stock[s] === 1 && candidates.push([p, s])));
    let p, s;
    if (candidates.length) [p, s] = candidates[Math.floor(FX.rand() * candidates.length)];
    else {
      let best = null;
      S.state.products.forEach((pp) => FX.SIZES.forEach((ss) => pp.stock[ss] > 0 && (!best || pp.stock[ss] < best[0].stock[best[1]]) && (best = [pp, ss])));
      if (!best) return ui.toast('Semua stok sedang habis. Catat barang masuk terlebih dahulu.', 'bad');
      [p, s] = best;
      while (p.stock[s] > 1) randomOrder('shopee', { pid: p.id, size: s, qty: 1, price: p.price });
    }
    const item = { pid: p.id, size: s, qty: 1, price: p.price };
    const a = randomOrder('shopee', item);
    const b = randomOrder('tokopedia', Object.assign({}, item));
    pulse('shopee');
    pulse('tokopedia');
    ui.toast('Sisa 1 pcs ' + esc(p.name) + ' ' + s + '. Shopee: ' + (a.ok ? 'pesanan diterima' : 'ditolak') + '. Tokopedia: ' + (b.ok ? 'pesanan diterima' : 'checkout ditolak karena stok sudah 0') + '.', '', 'Uji stok terakhir');
  }

  function bindShell() {
    document.addEventListener('click', (e) => {
      const go = e.target.closest('[data-go]');
      if (go) {
        e.preventDefault();
        app.go(go.dataset.go, go.dataset.ref);
        return;
      }
      const sim = e.target.closest('[data-sim]');
      if (!sim) return;
      const k = sim.dataset.sim;
      if (k === 'shopee' || k === 'tokopedia') announce(randomOrder(k), k);
      if (k === 'race') race();
      if (k === 'live') {
        if (app.live) {
          clearInterval(app.live);
          app.live = null;
        } else {
          app.live = setInterval(() => {
            const ch = FX.rand() < 0.68 ? 'shopee' : 'tokopedia';
            announce(randomOrder(ch), ch);
          }, 5000);
        }
        renderTop();
      }
    });
    document.querySelector('.bell').onclick = openNotifs;
    bindSimNote();
    window.addEventListener('hashchange', () => FX.auth.session() && app.go(location.hash.slice(1) || allowed()[0]));
    setInterval(() => {
      Object.keys(FX.CHANNELS).forEach((k) => {
        const el = document.getElementById('sync-' + k);
        if (el) el.textContent = FX.ago(app.lastSync[k]);
      });
      render('bg');
    }, 30000);
  }

  // ------------------------------------------------------- simulation notice
  // The app always says that it runs on sample data. The strip can be folded
  // into a small chip for the session, but never disappears completely.
  function bindSimNote() {
    const note = document.getElementById('sim-note');
    const chip = document.getElementById('sim-chip');
    const KEY = 'fluxora.simnote.min';
    const set = (min) => {
      note.classList.toggle('is-min', min);
      chip.classList.toggle('on', min);
      try {
        min ? sessionStorage.setItem(KEY, '1') : sessionStorage.removeItem(KEY);
      } catch (e) {}
    };
    let min = false;
    try {
      min = !!sessionStorage.getItem(KEY);
    } catch (e) {}
    set(min);
    document.getElementById('sim-note-hide').onclick = () => set(true);
    chip.onclick = () => set(false);
    document.getElementById('sim-note-more').onclick = app.simInfo;
  }
  app.simInfo = function () {
    const D = FX.DEMO;
    ui.drawer({
      title: 'Tentang mode simulasi',
      sub: D.label,
      body:
        '<p class="ink2" style="margin:0">Fluxora saat ini berjalan sebagai <b>prototipe simulasi</b>. Tujuannya adalah memperlihatkan alur kerja Beckycoo dari pesanan masuk sampai keputusan produksi, sebelum dihubungkan ke toko yang sebenarnya.</p>' +
        '<div class="panel"><table class="t"><tbody>' +
        '<tr><td>Sumber data</td><td>Satu berkas data simulasi terpusat (<span class="mono">data/demo-data.js</span>) yang dibaca oleh semua halaman.</td></tr>' +
        '<tr><td>Konsistensi</td><td>Setiap browser dan perangkat memulai demo dengan angka yang sama. Urutan tindakan yang sama menghasilkan hasil yang sama.</td></tr>' +
        '<tr><td>Pesanan</td><td>Dibuat oleh tombol Simulasi pesanan dan oleh pesanan contoh yang bertambah setiap kali masuk. Belum ada koneksi ke Shopee atau Tokopedia.</td></tr>' +
        '<tr><td>Penyimpanan</td><td>Perubahan selama demo disimpan di browser yang sedang dipakai, lalu dapat dikembalikan ke kondisi awal kapan saja.</td></tr>' +
        '<tr><td>Isi data</td><td>Nama produk, harga, pembeli, dan transaksi adalah contoh, bukan data Beckycoo yang sebenarnya.</td></tr>' +
        '</tbody></table></div>' +
        '<div class="callout">Integrasi dengan Shopee Open Platform dan Tokopedia Open API menjadi tahap pengembangan lanjutan setelah proyek ini, karena memerlukan akun penjual resmi dan persetujuan akses API dari masing-masing marketplace.</div>',
      foot: (S.role === 'owner' ? '<button class="btn" id="sim-reset">Atur ulang data demo</button><span style="flex:1"></span>' : '') + '<button class="btn primary" data-close>Mengerti</button>',
      onMount(d) {
        const r = d.querySelector('#sim-reset');
        if (r)
          r.onclick = () =>
            ui.confirm('Atur ulang data demo?', 'Semua pesanan, PO, dan entri kas yang dibuat selama demo akan dihapus, lalu data dimuat ulang dari berkas data simulasi.', 'Atur ulang', () => (S.reset(), ui.toast('Data demo telah dikembalikan ke kondisi awal.', '', 'Atur ulang')));
      },
    });
  };

  // ------------------------------------------------------------------ boot
  S.load();
  S.on((why) => (why === 'role' ? app.go(app.screen) : render('bg')));
  bindShell();
  FX.auth.mount(() => {
    enter();
    // Replay the marketplace orders that "arrived" since the previous sign-in.
    const r = FX.arrivals.onLogin(FX.auth.account().email);
    if (!FX.tour.maybeWelcome(r)) FX.arrivals.show(r);
  });
  enter();

  // Inactivity timeout: activity extends the session; an expired one returns to the login page.
  let lastTouch = 0;
  const onActivity = () => {
    if (Date.now() - lastTouch < 15000) return;
    lastTouch = Date.now();
    if (FX.auth.session()) FX.auth.touch();
  };
  ['pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, onActivity, { passive: true, capture: true }));
  setInterval(() => {
    if (document.body.classList.contains('is-auth') || FX.auth.session()) return;
    logout();
    ui.toast('Sesi berakhir karena tidak ada aktivitas selama 30 menit. Silakan masuk kembali.', 'warn', 'Keamanan');
  }, 30000);

  const welcome = () => FX.auth.session() && FX.tour.maybeWelcome();
  if (FX.intro.shouldPlay()) FX.intro.play(welcome);
  else welcome();
})();
