/* Login. Every account has its own password, stored only as a salted SHA-256
   hash (never as plain text). New accounts start with the initial password and
   each user can change it; the Owner can reset an account back to the initial
   password. Sessions end after a period of inactivity, repeated wrong passwords
   lock the form for a short time, and menus are limited by role.
   The contract the rest of the app relies on is only FX.auth.session(). */
(function () {
  const FX = window.FX;
  const KEY = 'fluxora.beckycoo.session';
  const CRED = 'fluxora.beckycoo.cred';
  const MIN_LEN = 8;
  const PASSWORD = 'beckycoo';
  const IDLE_MS = 30 * 60 * 1000; // session ends after 30 minutes without activity
  const REMEMBER_MS = 7 * 24 * 60 * 60 * 1000; // "Ingat saya": 7 days
  const MAX_TRIES = 5; // wrong passwords before the form locks
  const LOCK_MS = 30 * 1000;
  let fails = 0;
  let lockedUntil = 0;

  // Simulation accounts, one per role. Grouped as on the "Kelompok pengguna" slide.
  const ACCOUNTS = [
    { email: 'owner@beckycoo.id', name: 'Owner Beckycoo', role: 'owner', initials: 'OW', scope: 'Seluruh menu dan keputusan PO' },
    { email: 'gudang@beckycoo.id', name: 'PIC Gudang', role: 'pic_gudang', initials: 'PG', scope: 'Barang masuk, opname, pengiriman' },
    { email: 'admin@beckycoo.id', name: 'PIC Admin Toko', role: 'pic_admin', initials: 'PA', scope: 'Pesanan dan listing produk' },
    { email: 'keuangan@beckycoo.id', name: 'PIC Keuangan', role: 'pic_keuangan', initials: 'PK', scope: 'Buku kas dan rekonsiliasi' },
    { email: 'stafgudang@beckycoo.id', name: 'Staf Gudang', role: 'staf', initials: 'SG', scope: 'Lihat stok, cek fisik, lapor' },
    { email: 'stafadmin@beckycoo.id', name: 'Staf Admin Toko', role: 'staf_admin', initials: 'SA', scope: 'Lihat pesanan dan stok, lapor' },
    { email: 'stafkeuangan@beckycoo.id', name: 'Staf Keuangan', role: 'staf_keuangan', initials: 'SK', scope: 'Lihat buku kas, lapor' },
  ];
  // Earlier address for Staf Gudang, still accepted so saved sessions keep working.
  const ALIASES = { 'staf@beckycoo.id': 'stafgudang@beckycoo.id' };
  const findAccount = (email) => ACCOUNTS.find((a) => a.email === (ALIASES[email] || email));

  let memory = null; // fallback when storage is unavailable (sandboxed viewers)

  // ---- per-account credentials: { email: { salt, hash, at } }
  let credMem = {};
  function creds() {
    try {
      return JSON.parse(localStorage.getItem(CRED) || '{}');
    } catch (e) {
      return credMem;
    }
  }
  function saveCreds(c) {
    credMem = c;
    try {
      localStorage.setItem(CRED, JSON.stringify(c));
    } catch (e) {}
  }
  async function hash(salt, pw) {
    const data = new TextEncoder().encode(salt + ':' + pw);
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
    }
    // Fallback for non-secure contexts (file://): FNV-1a, still never plain text.
    let h = 0x811c9dc5;
    data.forEach((b) => (h = Math.imul(h ^ b, 16777619) >>> 0));
    return 'f' + h.toString(16);
  }
  async function verify(email, pw) {
    const c = creds()[email];
    if (!c) return pw === PASSWORD;
    return (await hash(c.salt, pw)) === c.hash;
  }

  const auth = (FX.auth = {
    ACCOUNTS,
    session() {
      if (!memory) {
        try {
          const raw = localStorage.getItem(KEY) || sessionStorage.getItem(KEY);
          if (raw) memory = JSON.parse(raw);
        } catch (e) {}
      }
      if (memory && (!memory.exp || memory.exp < Date.now() || !findAccount(memory.email))) {
        auth.logout();
        auth.expired = true;
      }
      return memory;
    },
    /** Push the inactivity deadline forward. Called on user activity. */
    touch() {
      if (!memory) return;
      memory.exp = Date.now() + (memory.remember ? REMEMBER_MS : IDLE_MS);
      try {
        (memory.remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(memory));
      } catch (e) {}
    },
    account() {
      const s = auth.session();
      return s && findAccount(s.email);
    },
    /** Resolves to null on success, or an error message written for the user. */
    async login(email, password, remember) {
      email = (email || '').trim().toLowerCase();
      if (!email || !password) return 'Silakan isi email dan kata sandi.';
      if (lockedUntil > Date.now()) return 'Terlalu banyak percobaan yang salah. Coba lagi dalam ' + Math.ceil((lockedUntil - Date.now()) / 1000) + ' detik.';
      const acc = findAccount(email);
      if (!acc) return 'Email ini belum terdaftar sebagai anggota tim Beckycoo. Periksa kembali penulisannya, atau pilih salah satu akun simulasi di bawah.';
      if (!(await verify(acc.email, password))) {
        fails += 1;
        if (fails >= MAX_TRIES) {
          fails = 0;
          lockedUntil = Date.now() + LOCK_MS;
          return 'Kata sandi salah ' + MAX_TRIES + ' kali. Demi keamanan, formulir dikunci selama 30 detik.';
        }
        return 'Kata sandi salah. Sisa percobaan: ' + (MAX_TRIES - fails) + '. Lupa kata sandi? Minta Owner mengatur ulang akun Anda.';
      }
      fails = 0;
      auth.expired = false;
      memory = { email: acc.email, at: Date.now(), remember: !!remember, exp: Date.now() + (remember ? REMEMBER_MS : IDLE_MS) };
      try {
        (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(memory));
      } catch (e) {}
      FX.store.setRole(acc.role, true);
      return null;
    },
    /** Change the signed-in user's password. Resolves to null or an error message. */
    async changePassword(oldPw, newPw, confirmPw) {
      const acc = auth.account();
      if (!acc) return 'Sesi telah berakhir. Silakan masuk kembali.';
      if (!(await verify(acc.email, oldPw))) return 'Kata sandi lama tidak sesuai.';
      if ((newPw || '').length < MIN_LEN) return 'Kata sandi baru minimal ' + MIN_LEN + ' karakter.';
      if (newPw !== confirmPw) return 'Konfirmasi kata sandi baru tidak sama.';
      if (newPw === oldPw) return 'Kata sandi baru harus berbeda dari kata sandi lama.';
      const salt = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
      const c = creds();
      c[acc.email] = { salt, hash: await hash(salt, newPw), at: Date.now() };
      saveCreds(c);
      return null;
    },
    /** Owner: put an account back on the initial password. */
    resetPassword(email) {
      const c = creds();
      delete c[email];
      saveCreds(c);
    },
    /** Short status text for the accounts table, or '' when still on the initial password. */
    passwordInfo(email) {
      const c = creds()[email];
      return c ? 'diganti ' + FX.fmtDate(c.at) : '';
    },
    MIN_LEN,
    logout() {
      memory = null;
      try {
        localStorage.removeItem(KEY);
        sessionStorage.removeItem(KEY);
      } catch (e) {}
    },
  });

  // The logo lives in js/intro.js (FX.logo, FX.MARK) so the intro and the mark share one geometry.

  // ------------------------------------------------------------- the page
  auth.mount = function (onSuccess) {
    document.querySelectorAll('[data-logo]').forEach((el) => (el.innerHTML = FX.logo(36)));
    const form = document.getElementById('login-form');
    const email = document.getElementById('login-email');
    const pass = document.getElementById('login-pass');
    const err = document.getElementById('login-error');
    const go = document.getElementById('login-go');
    const toggle = document.getElementById('pw-toggle');

    const groups = [
      ['Founder / Owner', ACCOUNTS.filter((a) => a.role === 'owner'), true],
      ['PIC tiap bagian', ACCOUNTS.filter((a) => a.role.startsWith('pic_'))],
      ['Staf', ACCOUNTS.filter((a) => a.role.startsWith('staf'))],
    ];
    const card = (a) =>
      '<button type="button" class="demo-acc" data-email="' + a.email + '" title="' + a.email + '"><span class="avatar">' + a.initials + '</span>' +
      '<span style="min-width:0"><span class="nm" style="display:block">' + a.name + '</span><span class="em" style="display:block">' + a.email + '</span><span class="scope">' + a.scope + '</span></span></button>';
    document.getElementById('demo-list').innerHTML = groups
      .map(([label, list, one]) => '<div class="demo-group"><div class="demo-group-h">' + label + '</div><div class="demo-grid' + (one ? ' one' : '') + '">' + list.map(card).join('') + '</div></div>')
      .join('');
    document.querySelectorAll('.demo-acc').forEach(
      (b) =>
        (b.onclick = () => {
          email.value = b.dataset.email;
          pass.value = PASSWORD;
          document.querySelectorAll('.demo-acc').forEach((x) => x.classList.toggle('is-picked', x === b));
          clearError();
          go.focus();
        }),
    );

    toggle.onclick = () => {
      const show = pass.type === 'password';
      pass.type = show ? 'text' : 'password';
      toggle.textContent = show ? 'Sembunyikan' : 'Lihat';
      toggle.setAttribute('aria-pressed', String(show));
      toggle.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
    };

    function clearError() {
      err.hidden = true;
      document.getElementById('f-email').classList.remove('is-error');
      document.getElementById('f-pass').classList.remove('is-error');
      email.removeAttribute('aria-invalid');
      pass.removeAttribute('aria-invalid');
    }
    email.oninput = pass.oninput = clearError;

    form.onsubmit = (e) => {
      e.preventDefault();
      clearError();
      go.classList.add('is-loading');
      go.setAttribute('aria-busy', 'true');
      // A short, honest delay so the button visibly answers the press.
      setTimeout(async () => {
        const msg = await auth.login(email.value, pass.value, document.getElementById('login-remember').checked);
        go.classList.remove('is-loading');
        go.removeAttribute('aria-busy');
        if (msg) {
          err.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg><span>' + msg + '</span>';
          err.hidden = false;
          const bad = /kata sandi salah/i.test(msg) ? 'f-pass' : 'f-email';
          document.getElementById(bad).classList.add('is-error');
          (bad === 'f-pass' ? pass : email).setAttribute('aria-invalid', 'true');
          form.classList.remove('shake');
          void form.offsetWidth;
          form.classList.add('shake');
          (bad === 'f-pass' ? pass : email).focus();
          return;
        }
        form.reset();
        onSuccess();
      }, 450);
    };

    playScene();
  };

  auth.show = function () {
    document.body.classList.add('is-auth');
    document.title = 'Masuk — Fluxora';
    window.scrollTo(0, 0);
    // On phones focusing the field opens the keyboard and jumps the page.
    if (!(window.matchMedia && matchMedia('(pointer: coarse)').matches)) setTimeout(() => document.getElementById('login-email').focus({ preventScroll: true }), 30);
    playScene();
  };

  // The one orchestrated loop on the page. An order lands on one marketplace, a
  // pulse travels the thread to the warehouse tag (size M drops), then on to the
  // other marketplace, which shows the same number. When stock runs low, goods
  // arrive from the maklon and the number goes back up on all three.
  let sceneOn = false;
  // Threads are drawn from the real positions of the tag and the two listings,
  // so they always meet the cards whatever the panel size.
  function layoutThreads(root) {
    // The stage is drawn at 600×330 and scaled to the panel, so text never overflows.
    const stage = root.querySelector('.sync-stage');
    const w = root.getBoundingClientRect().width;
    if (!w) return;
    const k = w / 600;
    stage.style.setProperty('--k', k);
    const svg = root.querySelector('.sync-threads');
    svg.setAttribute('viewBox', '0 0 600 330');
    const R = stage.getBoundingClientRect();
    const rel = (el) => {
      const r = el.getBoundingClientRect();
      return { l: (r.left - R.left) / k, r: (r.right - R.left) / k, t: (r.top - R.top) / k, b: (r.bottom - R.top) / k, h: r.height / k, w: r.width / k };
    };
    const tag = rel(root.querySelector('.hangtag'));
    const hole = rel(root.querySelector('.hangtag-hole'));
    const curve = (x1, y1, x2, y2) => { const m = (x1 + x2) / 2; return 'M' + x1 + ' ' + y1 + ' C ' + m + ' ' + y1 + ', ' + m + ' ' + y2 + ', ' + x2 + ' ' + y2; };
    [['th-shp', '.listing.shp', 0.3], ['th-tkp', '.listing.tkp', 0.72]].forEach(([id, sel, f]) => {
      const c = rel(root.querySelector(sel));
      document.getElementById(id).setAttribute('d', curve(tag.r, tag.t + tag.h * f, c.l, c.t + c.h / 2));
    });
    const hx = hole.l + hole.w / 2, hy = hole.t + hole.h / 2;
    document.getElementById('th-hang').setAttribute('d', 'M' + hx + ' ' + hy + ' C ' + hx + ' ' + (hy - 30) + ', ' + (hx - 60) + ' ' + (hy - 20) + ', ' + (hx - 70) + ' ' + (-8));
  }
  function playScene() {
    if (sceneOn) return;
    const root = document.getElementById('sync-scene');
    if (!root) return;
    // Hidden on small screens: start the loop only once the scene is visible.
    if (!root.getBoundingClientRect().width) {
      if (!playScene.waiting) {
        playScene.waiting = true;
        window.addEventListener('resize', () => document.body.classList.contains('is-auth') && playScene());
      }
      return;
    }
    sceneOn = true;
    layoutThreads(root);
    window.addEventListener('resize', () => layoutThreads(root));
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return; // static, readable state
    const pulse = document.getElementById('sync-pulse');
    const pulse2 = document.getElementById('sync-pulse2');
    const cap = document.getElementById('sync-cap');
    const path = { shopee: document.getElementById('th-shp'), tokopedia: document.getElementById('th-tkp') };
    const card = { shopee: root.querySelector('.listing.shp'), tokopedia: root.querySelector('.listing.tkp') };
    const ev = { shopee: root.querySelector('[data-ev="shopee"]'), tokopedia: root.querySelector('[data-ev="tokopedia"]') };
    const num = (k) => root.querySelector('[data-n="' + k + '"]');
    const cell = root.querySelector('.hangtag-sizes .is-live');
    let stock = 14;
    let turn = 'shopee';
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const running = () => document.body.classList.contains('is-auth') && !document.hidden && root.getBoundingClientRect().width > 0;

    function setNum(k, v) {
      const el = num(k);
      el.textContent = v;
      el.classList.remove('tick');
      void el.offsetWidth;
      el.classList.add('tick');
    }
    function say(text) {
      cap.classList.add('swap');
      setTimeout(() => ((cap.textContent = text), cap.classList.remove('swap')), 200);
    }
    function travel(p, reverse, ms, dot) {
      dot = dot || pulse;
      return new Promise((done) => {
        // Scene hidden (window resized to a phone layout): skip the motion.
        if (!p.getAttribute('d') || !root.getBoundingClientRect().width) return setTimeout(done, ms);
        const len = p.getTotalLength();
        p.classList.add('is-hot');
        const t0 = performance.now();
        (function step(t) {
          const k = Math.min(1, (t - t0) / ms);
          const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          const pt = p.getPointAtLength((reverse ? 1 - e : e) * len);
          dot.setAttribute('cx', pt.x);
          dot.setAttribute('cy', pt.y);
          dot.style.opacity = 1;
          if (k < 1) requestAnimationFrame(step);
          else {
            p.classList.remove('is-hot');
            dot.style.opacity = 0;
            done();
          }
        })(t0);
      });
    }
    function hit() {
      cell.classList.remove('flash');
      void cell.offsetWidth;
      cell.classList.add('flash');
    }

    async function sale(from) {
      const to = from === 'shopee' ? 'tokopedia' : 'shopee';
      const name = { shopee: 'Shopee', tokopedia: 'Tokopedia' };
      card[from].classList.add('is-hot');
      ev[from].textContent = 'Pesanan baru';
      ev[from].classList.add('on');
      stock -= 1;
      setNum(from, stock);
      say('Pesanan masuk dari ' + name[from] + ' untuk ukuran M.');
      await wait(700);
      await travel(path[from], true, 750);
      hit();
      setNum('tag', stock);
      say('Stok gudang langsung berkurang menjadi ' + stock + '.');
      card[from].classList.remove('is-hot');
      ev[from].classList.remove('on');
      await wait(650);
      await travel(path[to], false, 750);
      card[to].classList.add('is-hot');
      setNum(to, stock);
      say(name[to] + ' ikut menampilkan ' + stock + '. Tidak ada yang dicatat ulang.');
      await wait(900);
      card[to].classList.remove('is-hot');
    }
    async function restock() {
      const add = 14 - stock;
      stock = 14;
      hit();
      setNum('tag', stock);
      say('Barang dari maklon diterima: +' + add + ' pcs ukuran M.');
      await wait(700);
      await Promise.all([travel(path.shopee, false, 750), travel(path.tokopedia, false, 750, pulse2)]);
      setNum('shopee', stock);
      setNum('tokopedia', stock);
      say('Kedua marketplace kembali menampilkan ' + stock + '.');
    }

    (async function loop() {
      await wait(1400);
      for (;;) {
        if (!running()) {
          await wait(800);
          continue;
        }
        if (stock <= 11) await restock();
        else {
          await sale(turn);
          turn = turn === 'shopee' ? 'tokopedia' : 'shopee';
        }
        await wait(2600);
      }
    })();
  }
})();
