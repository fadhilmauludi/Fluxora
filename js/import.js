/* Impor stok dari spreadsheet (.xlsx atau .csv).
   1. Unduh templat: berisi SKU, model, warna, dan stok saat ini per ukuran.
   2. Isi hasil hitung fisik, lalu unggah kembali.
   3. Pratinjau: setiap baris divalidasi (SKU dikenal, angka bulat ≥ 0, tidak
      ganda). Baris bermasalah ditandai dan tidak diterapkan.
   4. Terapkan: setiap selisih dicatat sebagai koreksi opname, sehingga stok,
      listing kedua marketplace, dan Aktivitas ikut diperbarui. */
(function () {
  const FX = window.FX;
  const S = FX.store;
  const ui = FX.ui;
  const esc = FX.esc;
  const HEAD = ['SKU', 'Model', 'Warna', 'S', 'M', 'L', 'XL'];

  function templateRows() {
    return [HEAD].concat(S.state.products.map((p) => [p.sku, p.name, p.color, p.stock.S, p.stock.M, p.stock.L, p.stock.XL]));
  }

  /** Validate parsed rows. Returns [{line, sku, product, values, changes, error}] */
  function validate(rows) {
    if (!rows.length) return { error: 'Berkas kosong.' };
    const head = rows[0].map((h) => String(h).trim().toUpperCase());
    const idx = {};
    ['SKU', 'S', 'M', 'L', 'XL'].forEach((k) => (idx[k] = head.indexOf(k)));
    const missing = ['SKU', 'S', 'M', 'L', 'XL'].filter((k) => idx[k] < 0);
    if (missing.length) return { error: 'Kolom wajib tidak ditemukan: ' + missing.join(', ') + '. Gunakan templat dari tombol "Unduh templat".' };
    const seen = {};
    const out = rows.slice(1).map((r, i) => {
      const line = i + 2;
      const sku = String(r[idx.SKU] == null ? '' : r[idx.SKU]).trim().toUpperCase();
      const res = { line, sku, values: {}, changes: [], error: null };
      if (!sku) return Object.assign(res, { error: 'SKU kosong' });
      const p = S.state.products.find((x) => x.sku.toUpperCase() === sku);
      if (!p) return Object.assign(res, { error: 'SKU tidak dikenal' });
      res.product = p;
      if (seen[sku]) return Object.assign(res, { error: 'SKU ganda (juga di baris ' + seen[sku] + ')' });
      seen[sku] = line;
      for (const s of FX.SIZES) {
        const raw = String(r[idx[s]] == null ? '' : r[idx[s]]).trim();
        const n = Number(raw);
        if (raw === '' || !Number.isInteger(n) || n < 0) return Object.assign(res, { error: 'Ukuran ' + s + ' harus bilangan bulat ≥ 0 (isi: "' + raw + '")' });
        res.values[s] = n;
        if (n !== p.stock[s]) res.changes.push({ size: s, from: p.stock[s], to: n });
      }
      return res;
    });
    return { rows: out };
  }

  async function readFile(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith('.csv')) return FX.xlsx.csv(await file.text());
    if (name.endsWith('.xlsx')) return FX.xlsx.read(await file.arrayBuffer());
    throw new Error('Format berkas harus .xlsx atau .csv.');
  }

  FX.importStock = {
    button() {
      return S.can('stock.adjust') ? '<button class="btn" id="imp-open">' + ui.icon('plus', 15) + 'Impor stok</button>' : '';
    },
    mount(el) {
      const b = el.querySelector('#imp-open');
      if (b) b.onclick = () => this.open();
    },
    open() {
      let result = null;
      ui.drawer({
        title: 'Impor stok dari spreadsheet',
        sub: 'Untuk memindahkan data stok dari spreadsheet lama atau hasil opname',
        body:
          '<ol class="steps-list"><li>Unduh templat. Isinya sudah memuat SKU dan stok saat ini.</li><li>Ganti angka S, M, L, XL dengan hasil hitung fisik. Jangan ubah kolom SKU.</li><li>Unggah kembali berkas .xlsx atau .csv, periksa pratinjau, lalu terapkan.</li></ol>' +
          '<div class="btns" style="margin:12px 0 16px"><button class="btn sm" id="imp-tpl-x">Unduh templat (.xlsx)</button><button class="btn sm" id="imp-tpl-c">Unduh templat (.csv)</button></div>' +
          '<label class="field full"><span>Berkas stok</span><input type="file" id="imp-file" accept=".xlsx,.csv"></label>' +
          '<div id="imp-preview" style="margin-top:16px"></div>',
        foot: '<button class="btn" data-close>Batal</button><button class="btn primary" id="imp-go" disabled>Terapkan perubahan</button>',
        onMount(d) {
          d.querySelector('#imp-tpl-x').onclick = () => FX.xlsx.download(FX.xlsx.write([{ name: 'Stok', rows: templateRows() }]), 'Templat_Stok_Fluxora.xlsx');
          d.querySelector('#imp-tpl-c').onclick = () =>
            FX.xlsx.download(new Blob(['﻿' + templateRows().map((r) => r.map((c) => (/[",;\n]/.test(String(c)) ? '"' + String(c).replace(/"/g, '""') + '"' : c)).join(',')).join('\r\n')], { type: 'text/csv' }), 'Templat_Stok_Fluxora.csv');
          const prev = d.querySelector('#imp-preview');
          const go = d.querySelector('#imp-go');
          d.querySelector('#imp-file').onchange = async (e) => {
            const file = e.target.files[0];
            result = null;
            go.disabled = true;
            if (!file) return (prev.innerHTML = '');
            prev.innerHTML = '<div class="muted">Membaca berkas…</div>';
            try {
              const v = validate(await readFile(file));
              if (v.error) return (prev.innerHTML = '<div class="callout critical">' + esc(v.error) + '</div>');
              result = v.rows;
              const ok = result.filter((r) => !r.error);
              const bad = result.filter((r) => r.error);
              const changes = FX.sum(ok, (r) => r.changes.length);
              prev.innerHTML =
                '<div class="callout' + (bad.length ? ' warning' : '') + '"><b>' + ok.length + ' baris valid</b>, ' + changes + ' ukuran berubah' + (bad.length ? '; <b>' + bad.length + ' baris bermasalah</b> tidak akan diterapkan.' : '.') + '</div>' +
                '<div class="scroll-x"><table class="t" style="font-size:13px"><thead><tr><th class="r">Baris</th><th>SKU</th><th>Perubahan</th></tr></thead><tbody>' +
                result.map((r) => '<tr' + (r.error ? ' class="row-bad"' : '') + '><td class="r num">' + r.line + '</td><td class="mono">' + esc(r.sku || '—') + '</td><td>' + (r.error ? '<span class="bad-text">' + esc(r.error) + '</span>' : r.changes.length ? r.changes.map((c) => c.size + ' ' + c.from + ' → <b>' + c.to + '</b>').join(', ') : '<span class="muted">tidak berubah</span>') + '</td></tr>').join('') +
                '</tbody></table></div>';
              go.disabled = !changes;
              go.textContent = changes ? 'Terapkan ' + changes + ' perubahan' : 'Tidak ada perubahan';
            } catch (err) {
              prev.innerHTML = '<div class="callout critical">' + esc(err.message || 'Berkas tidak dapat dibaca.') + '</div>';
            }
          };
          go.onclick = () => {
            if (!result) return;
            let n = 0;
            S.replay(Date.now(), null, () =>
              result.filter((r) => !r.error).forEach((r) =>
                r.changes.forEach((c) => {
                  S.adjustStock(r.product.id, c.size, c.to, 'Impor spreadsheet stok');
                  n++;
                }),
              ),
            );
            S.logEvent('Impor spreadsheet stok: ' + n + ' ukuran diperbarui dari berkas.');
            ui.closeDrawer();
            ui.toast(n + ' ukuran diperbarui dari spreadsheet. Listing di kedua marketplace ikut menyesuaikan.', '', 'Impor stok');
          };
        },
      });
    },
    validate,
  };
})();
