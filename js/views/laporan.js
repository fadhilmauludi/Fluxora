/* Laporan — monthly sales report (best sellers, monthly trend) and the monthly
   stock and cash report, downloadable as Excel or saved as PDF.
   Every number is read from the same records as Pesanan, Stok, and Keuangan:
   daily sales (salesDaily), the cash book (ledger), and current stock. */
(function () {
  const FX = window.FX;
  const S = FX.store;
  const ui = FX.ui;
  const esc = FX.esc;
  let period = null; // 'YYYY-MM' or 'all'

  const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const CATS = { penjualan: 'Penjualan', biaya_platform: 'Biaya platform', produksi: 'Produksi (maklon)', operasional: 'Operasional', modal: 'Modal', lainnya: 'Lainnya' };
  const monthLabel = (k) => (k === 'all' ? 'Seluruh periode tercatat' : MONTHS[parseInt(k.slice(5), 10) - 1] + ' ' + k.slice(0, 4));
  const pct = (v) => (v == null || !isFinite(v) ? '—' : (v >= 0 ? '+' : '−') + Math.abs(Math.round(v * 100)) + '%');

  /** All figures for one period. */
  function build(key) {
    const st = S.state;
    const days = Object.keys(st.salesDaily).sort();
    const months = Array.from(new Set(days.map((d) => d.slice(0, 7)))).sort();
    const inPeriod = (d) => key === 'all' || d.slice(0, 7) === key;

    // Monthly trend
    const trend = months.map((m) => {
      const ds = days.filter((d) => d.slice(0, 7) === m);
      const t = { month: m, days: ds.length, units: 0, shopee: 0, tokopedia: 0 };
      ds.forEach((d) => {
        const x = st.salesDaily[d];
        t.units += x.units.shopee + x.units.tokopedia;
        t.shopee += x.rev.shopee;
        t.tokopedia += x.rev.tokopedia;
      });
      t.rev = t.shopee + t.tokopedia;
      t.perDay = t.days ? t.rev / t.days : 0;
      return t;
    });
    trend.forEach((t, i) => (t.change = i && trend[i - 1].perDay ? t.perDay / trend[i - 1].perDay - 1 : null));

    // Best sellers in the period
    const per = {};
    let units = 0;
    let rev = 0;
    let shopee = 0;
    let tokopedia = 0;
    days.filter(inPeriod).forEach((d) => {
      const x = st.salesDaily[d];
      units += x.units.shopee + x.units.tokopedia;
      shopee += x.rev.shopee;
      tokopedia += x.rev.tokopedia;
      Object.entries(x.items).forEach(([pid, b]) => {
        const r = (per[pid] = per[pid] || { S: 0, M: 0, L: 0, XL: 0 });
        FX.SIZES.forEach((s) => (r[s] += b[s] || 0));
      });
    });
    rev = shopee + tokopedia;
    const top = st.products
      .map((p) => {
        const b = per[p.id] || { S: 0, M: 0, L: 0, XL: 0 };
        const n = FX.sizeTotal(b);
        const bestSize = FX.SIZES.reduce((a, s) => (b[s] > b[a] ? s : a), 'S');
        return { p, units: n, rev: n * p.price, margin: n * (p.price - p.cost), bestSize: n ? bestSize : '—', sizes: b };
      })
      .sort((a, b) => b.units - a.units);

    // Cash book for the period
    const ledger = st.ledger.filter((j) => inPeriod(FX.dayKey(j.at)));
    const cash = {};
    ledger.forEach((j) => {
      const c = (cash[j.category] = cash[j.category] || { in: 0, out: 0 });
      c[j.type] += j.amount;
    });
    const cashIn = FX.sum(ledger.filter((j) => j.type === 'in'), (j) => j.amount);
    const cashOut = FX.sum(ledger.filter((j) => j.type === 'out'), (j) => j.amount);
    const periodEnd = key === 'all' ? Infinity : new Date(parseInt(key.slice(0, 4), 10), parseInt(key.slice(5), 10), 1).getTime();
    const balance = FX.sum(st.ledger.filter((j) => j.at < periodEnd), (j) => (j.type === 'in' ? j.amount : -j.amount));

    // Stock at the time of the report
    const stock = st.products.map((p) => ({ p, qty: FX.sizeTotal(p.stock), value: FX.sizeTotal(p.stock) * p.cost }));

    return { key, months, trend, units, rev, shopee, tokopedia, top, ledger, cash, cashIn, cashOut, balance, stock };
  }

  function exportExcel(r) {
    const head = ['Laporan Fluxora — Beckycoo', monthLabel(r.key)];
    const sheets = [
      { name: 'Ringkasan', rows: [head, [], ['Pcs terjual', r.units], ['Omzet', r.rev], ['Omzet Shopee', r.shopee], ['Omzet Tokopedia', r.tokopedia], ['Kas masuk', r.cashIn], ['Kas keluar', r.cashOut], ['Saldo kas akhir periode', r.balance], ['Nilai stok (HPP) saat laporan dibuat', FX.sum(r.stock, (x) => x.value)], [], ['Dibuat', new Date().toLocaleString('id-ID')], ['Catatan', 'Data simulasi Fluxora, bukan data toko Beckycoo yang sebenarnya.']] },
      { name: 'Tren bulanan', rows: [['Bulan', 'Hari tercatat', 'Pcs terjual', 'Omzet Shopee', 'Omzet Tokopedia', 'Omzet total', 'Omzet per hari', 'Perubahan per hari vs bulan sebelumnya']].concat(r.trend.map((t) => [monthLabel(t.month), t.days, t.units, t.shopee, t.tokopedia, t.rev, Math.round(t.perDay), t.change == null ? '—' : pct(t.change)])) },
      { name: 'Produk terlaris', rows: [['Peringkat', 'SKU', 'Model', 'Warna', 'S', 'M', 'L', 'XL', 'Pcs terjual', 'Omzet', 'Laba kotor', 'Ukuran terlaris']].concat(r.top.map((x, i) => [i + 1, x.p.sku, x.p.name, x.p.color, x.sizes.S, x.sizes.M, x.sizes.L, x.sizes.XL, x.units, x.rev, x.margin, x.bestSize])) },
      { name: 'Buku kas', rows: [['Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Masuk', 'Keluar', 'Referensi']].concat(r.ledger.map((j) => [FX.fmtDate(j.at), j.type === 'in' ? 'Masuk' : 'Keluar', CATS[j.category] || j.category, j.note, j.type === 'in' ? j.amount : '', j.type === 'out' ? j.amount : '', j.ref || ''])) },
      { name: 'Stok akhir', rows: [['SKU', 'Model', 'Warna', 'S', 'M', 'L', 'XL', 'Total pcs', 'HPP per pcs', 'Nilai stok (HPP)']].concat(r.stock.map((x) => [x.p.sku, x.p.name, x.p.color, x.p.stock.S, x.p.stock.M, x.p.stock.L, x.p.stock.XL, x.qty, x.p.cost, x.value])) },
    ];
    FX.xlsx.download(FX.xlsx.write(sheets), 'Laporan_Fluxora_' + (r.key === 'all' ? 'semua' : r.key) + '.xlsx');
    S.logEvent('Laporan ' + monthLabel(r.key) + ' diunduh sebagai Excel.');
    ui.toast('Laporan ' + monthLabel(r.key) + ' telah diunduh sebagai berkas Excel.', '', 'Laporan');
  }

  FX.views.laporan = {
    render() {
      const st = S.state;
      const months = Array.from(new Set(Object.keys(st.salesDaily).map((d) => d.slice(0, 7)))).sort();
      if (!period || (period !== 'all' && !months.includes(period))) period = months[months.length - 1];
      const r = build(period);
      const maxRev = Math.max(1, ...r.trend.map((t) => t.perDay));
      const maxUnits = Math.max(1, r.top[0] ? r.top[0].units : 1);
      const stockValue = FX.sum(r.stock, (x) => x.value);
      this._r = r;

      return (
        '<div class="report-bar no-print"><label class="field" style="margin:0"><span>Periode laporan</span><select id="rp-period">' +
        months.map((m) => '<option value="' + m + '"' + (m === period ? ' selected' : '') + '>' + monthLabel(m) + '</option>').join('') +
        '<option value="all"' + (period === 'all' ? ' selected' : '') + '>Seluruh periode tercatat</option></select></label><span class="spacer"></span>' +
        '<button class="btn" id="rp-xlsx">' + ui.icon('box', 15) + 'Unduh Excel</button><button class="btn" id="rp-pdf">' + ui.icon('book', 15) + 'Cetak / simpan PDF</button></div>' +

        '<div class="print-only report-head"><h1>Laporan Bulanan Fluxora — Beckycoo</h1><p>' + monthLabel(period) + ' · dibuat ' + new Date().toLocaleString('id-ID') + ' · data simulasi</p></div>' +

        '<section class="kpis">' +
        kpi('Pcs terjual', r.units.toLocaleString('id-ID'), monthLabel(period)) +
        kpi('Omzet', FX.rpShort(r.rev), 'Shopee ' + FX.rpShort(r.shopee) + ' · Tokopedia ' + FX.rpShort(r.tokopedia)) +
        kpi('Kas masuk', FX.rpShort(r.cashIn), r.ledger.filter((j) => j.type === 'in').length + ' entri') +
        kpi('Kas keluar', FX.rpShort(r.cashOut), r.ledger.filter((j) => j.type === 'out').length + ' entri') +
        kpi('Saldo kas akhir', FX.rpShort(r.balance), 'nilai stok ' + FX.rpShort(stockValue)) +
        '</section>' +

        '<div class="grid g-2">' +
        '<section class="panel"><div class="panel-h"><h2>Tren penjualan per bulan</h2><span class="meta">omzet per hari agar bulan yang belum penuh tetap sebanding</span></div><div class="panel-b"><table class="t"><thead><tr><th>Bulan</th><th class="r">Pcs</th><th class="r">Omzet</th><th style="width:34%">Omzet per hari</th><th class="r">Perubahan</th></tr></thead><tbody>' +
        r.trend.map((t) => '<tr><td>' + monthLabel(t.month) + '<div class="muted" style="font-size:12px">' + t.days + ' hari tercatat</div></td><td class="r num">' + t.units + '</td><td class="r num">' + FX.rpShort(t.rev) + '</td><td><div class="bar-h"><span style="width:' + Math.round((t.perDay / maxRev) * 100) + '%"></span></div><div class="muted num" style="font-size:12px">' + FX.rpShort(t.perDay) + '/hari</div></td><td class="r num">' + (t.change == null ? '—' : pct(t.change)) + '</td></tr>').join('') +
        '</tbody></table></div></section>' +

        '<section class="panel"><div class="panel-h"><h2>Ringkasan kas</h2><span class="meta">' + monthLabel(period) + '</span></div><div class="panel-b"><table class="t"><thead><tr><th>Kategori</th><th class="r">Masuk</th><th class="r">Keluar</th></tr></thead><tbody>' +
        Object.keys(CATS).filter((c) => r.cash[c]).map((c) => '<tr><td>' + CATS[c] + '</td><td class="r num">' + (r.cash[c].in ? FX.rp(r.cash[c].in) : '—') + '</td><td class="r num">' + (r.cash[c].out ? FX.rp(r.cash[c].out) : '—') + '</td></tr>').join('') +
        '</tbody><tfoot><tr><td>Total</td><td class="r num">' + FX.rp(r.cashIn) + '</td><td class="r num">' + FX.rp(r.cashOut) + '</td></tr><tr><td>Selisih periode</td><td class="r num" colspan="2">' + FX.rp(r.cashIn - r.cashOut) + '</td></tr></tfoot></table></div></section>' +
        '</div>' +

        '<section class="panel scroll-x"><div class="panel-h"><h2>Produk terlaris</h2><span class="meta">' + monthLabel(period) + ' · diurutkan dari pcs terjual</span></div><table class="t"><thead><tr><th class="r">#</th><th>Model</th><th style="width:22%">Pcs terjual</th>' + FX.SIZES.map((s) => '<th class="r">' + s + '</th>').join('') + '<th class="r">Omzet</th><th class="r">Laba kotor</th><th>Ukuran terlaris</th></tr></thead><tbody>' +
        r.top.map((x, i) => '<tr><td class="r num">' + (i + 1) + '</td><td>' + ui.prod(x.p) + '</td><td><div class="bar-h"><span style="width:' + Math.round((x.units / maxUnits) * 100) + '%"></span></div><div class="num" style="font-size:12px">' + x.units + ' pcs</div></td>' + FX.SIZES.map((s) => '<td class="r num muted">' + x.sizes[s] + '</td>').join('') + '<td class="r num">' + FX.rp(x.rev) + '</td><td class="r num">' + FX.rp(x.margin) + '</td><td>' + x.bestSize + '</td></tr>').join('') +
        '</tbody></table></section>' +

        '<section class="panel scroll-x"><div class="panel-h"><h2>Stok akhir</h2><span class="meta">posisi saat laporan dibuat</span></div><table class="t"><thead><tr><th>Model</th>' + FX.SIZES.map((s) => '<th class="r">' + s + '</th>').join('') + '<th class="r">Total</th><th class="r">Nilai (HPP)</th></tr></thead><tbody>' +
        r.stock.map((x) => '<tr><td>' + ui.prod(x.p) + '</td>' + FX.SIZES.map((s) => '<td class="r num">' + x.p.stock[s] + '</td>').join('') + '<td class="r num"><b>' + x.qty + '</b></td><td class="r num">' + FX.rp(x.value) + '</td></tr>').join('') +
        '</tbody><tfoot><tr><td>Total</td>' + FX.SIZES.map((s) => '<td class="r num">' + FX.sum(st.products, (p) => p.stock[s]) + '</td>').join('') + '<td class="r num">' + FX.sum(r.stock, (x) => x.qty) + '</td><td class="r num">' + FX.rp(stockValue) + '</td></tr></tfoot></table></section>'
      );
    },
    mount(el) {
      el.querySelector('#rp-period').onchange = (e) => ((period = e.target.value), FX.app.render());
      el.querySelector('#rp-xlsx').onclick = () => exportExcel(this._r);
      el.querySelector('#rp-pdf').onclick = () => {
        document.body.classList.add('print-report');
        const done = () => (document.body.classList.remove('print-report'), window.removeEventListener('afterprint', done));
        window.addEventListener('afterprint', done);
        window.print();
        setTimeout(done, 1000);
      };
    },
    build,
  };

  function kpi(l, v, d) {
    return '<div class="kpi"><div class="lbl">' + l + '</div><div class="v">' + v + '</div><div class="d">' + d + '</div></div>';
  }
})();
