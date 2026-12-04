/* Aktivitas (audit + sync log) and Pengaturan (parameters, photos, access). */
(function () {
  const FX = window.FX;
  const S = FX.store;
  const ui = FX.ui;
  const esc = FX.esc;
  let seenSync = null;

  FX.views.aktivitas = {
    render() {
      const st = S.state;
      const newest = st.sync[0] && st.sync[0].id;
      const fresh = seenSync ? st.sync.slice(0, st.sync.findIndex((x) => x.id === seenSync)).map((x) => x.id) : [];
      seenSync = newest;
      return (
        '<div class="grid g-2">' +
        '<section class="panel"><div class="panel-h"><h2>Jejak aktivitas</h2><span class="meta">siapa melakukan apa</span></div><div class="feed">' +
        st.activity
          .slice(0, 80)
          .map((a) => '<div class="feed-i ' + (a.kind === 'block' ? 'block' : '') + '"><span class="tm">' + FX.fmtTime(a.at) + '<br><span style="font-size:10.5px">' + FX.fmtDate(a.at) + '</span></span><span><b>' + esc(a.who) + '</b> — ' + esc(a.text) + '</span></div>')
          .join('') +
        '</div></section>' +
        '<section class="panel"><div class="panel-h"><h2>Log sinkronisasi</h2><span class="meta">setiap angka yang dikirim ke marketplace</span></div><div class="feed">' +
        st.sync
          .slice(0, 80)
          .map(
            (x) =>
              '<div class="feed-i ' + (x.kind === 'block' ? 'block ' : '') + (fresh.includes(x.id) ? 'new' : '') + '"><span class="tm">' + FX.fmtTime(x.at) + '</span><span>' +
              (x.channel === 'all' ? '<span class="ch all">Semua</span> ' : ui.ch(x.channel) + ' ') +
              '<span class="mono" style="font-size:12.5px">' + esc(x.text.replace(/^(Shopee|Tokopedia) /, '')) + '</span></span></div>',
          )
          .join('') +
        '</div></section></div>'
      );
    },
  };

  FX.views.pengaturan = {
    render() {
      const st = S.state;
      const set = st.settings;
      const owner = S.role === 'owner';
      const canEdit = S.can('product.edit');
      // Columns follow S.ROLES: Owner, PIC Gudang, PIC Admin, PIC Keuangan, Staf Gudang, Staf Admin, Staf Keuangan
      const perms = [
        ['Melihat stok', 1, 1, 1, 1, 1, 1, 1],
        ['Melihat antrean pesanan', 1, 1, 1, 0, 1, 1, 0],
        ['Melihat buku kas', 1, 0, 0, 1, 0, 0, 1],
        ['Cek fisik pesanan dan lapor selisih stok', 0, 0, 0, 0, 1, 0, 0],
        ['Lapor kendala pesanan atau listing', 0, 0, 0, 0, 0, 1, 0],
        ['Lapor selisih kas', 0, 0, 0, 0, 0, 0, 1],
        ['Menindaklanjuti laporan staf', 1, 1, 1, 1, 0, 0, 0],
        ['Mencatat barang masuk dan opname', 1, 1, 0, 0, 0, 0, 0],
        ['Mengemas dan menyerahkan ke kurir', 1, 1, 0, 0, 0, 0, 0],
        ['Membatalkan pesanan', 1, 0, 1, 0, 0, 0, 0],
        ['Mengubah listing dan foto', 1, 0, 1, 0, 0, 0, 0],
        ['Membuat entri kas manual', 1, 0, 0, 1, 0, 0, 0],
        ['Membuat PO ke maklon', 1, 0, 0, 0, 0, 0, 0],
        ['Impor stok dari spreadsheet', 1, 1, 0, 0, 0, 0, 0],
        ['Melihat dan mengunduh laporan bulanan', 1, 0, 0, 1, 0, 0, 1],
        ['Mengganti kata sandi sendiri', 1, 1, 1, 1, 1, 1, 1],
        ['Mengatur ulang kata sandi akun lain', 1, 0, 0, 0, 0, 0, 0],
      ];
      return (
        '<section class="panel"><div class="panel-h"><h2>Foto dan listing produk</h2><span class="meta">unggah foto produk asli dari perangkat, atau tempel alamat gambar dari toko Shopee Beckycoo</span></div>' +
        '<div class="scroll-x"><table class="t"><thead><tr><th>Model</th><th>Foto produk</th><th class="r">Harga jual</th><th class="r">HPP</th><th></th></tr></thead><tbody>' +
        st.products
          .map(
            (p) =>
              '<tr><td>' + ui.prod(p) + '</td>' +
              '<td style="min-width:300px"><div class="thumb-upload">' + (canEdit ? '<label class="btn sm">Unggah foto<input type="file" accept="image/*" data-up="' + p.id + '"></label>' : '') +
              '<input class="search" style="flex:1;min-width:0" data-img="' + p.id + '" placeholder="atau tempel URL gambar" value="' + esc(/^data:/.test(p.img || '') ? '' : p.img) + '"' + (/^data:/.test(p.img || '') ? ' data-has-upload="1"' : '') + (canEdit ? '' : ' disabled') + '>' +
              (p.img ? '<button class="btn sm ghost" data-rmimg="' + p.id + '" title="Hapus foto">Hapus</button>' : '') + '</div>' +
              (/^data:/.test(p.img || '') ? '<div class="muted" style="font-size:12px;margin-top:4px">Foto unggahan tersimpan</div>' : '') + '</td>' +
              '<td class="r"><input class="search num" style="min-width:0;width:110px;text-align:right" data-price="' + p.id + '" type="number" step="1000" value="' + p.price + '"' + (canEdit ? '' : ' disabled') + '></td>' +
              '<td class="r num muted">' + FX.rp(p.cost) + '</td>' +
              '<td class="r">' + (canEdit ? '<button class="btn sm" data-save="' + p.id + '">Simpan</button>' : '') + '</td></tr>',
          )
          .join('') +
        '</tbody></table></div></section>' +

        (owner
          ? '<div class="grid g-2"><section class="panel"><div class="panel-h"><h2>Parameter forecast & stok</h2></div><div class="panel-b"><div class="form-grid">' +
            field('leadTimeDays', 'Waktu produksi maklon (hari)', set.leadTimeDays, 'Dari PO dikirim sampai barang di gudang') +
            field('reviewDays', 'Siklus tinjau PO (hari)', set.reviewDays, 'Seberapa sering Owner memutuskan PO') +
            field('serviceZ', 'Faktor layanan z', set.serviceZ, '1,28 ≈ 90%, 1,65 ≈ 95%, 2,05 ≈ 98% peluang tidak kehabisan', 0.01) +
            field('moq', 'MOQ maklon (pcs per model)', set.moq, '') +
            field('lowStock', 'Batas stok menipis', set.lowStock, 'Per ukuran') +
            '<label class="field"><span>Pesanan contoh saat masuk</span><select id="set-login"><option value="1"' + (set.loginOrders !== false ? ' selected' : '') + '>Aktif, bertambah tiap kali masuk</option><option value="0"' + (set.loginOrders === false ? ' selected' : '') + '>Mati</option></select><span class="hint">' + ((st.logins && st.logins.count) || 0) + ' kali masuk sejauh ini</span></label>' +
            field('loginOrdersMax', 'Maksimum pesanan per masuk', set.loginOrdersMax || 12, 'Mulai dari 3, naik 1–2 pesanan setiap kali masuk') +
            '<label class="field"><span>Antisipasi tanggal kembar</span><select id="set-twin"><option value="1"' + (set.twinUplift ? ' selected' : '') + '>Ya — tambahkan lonjakan 12.12</option><option value="0"' + (set.twinUplift ? '' : ' selected') + '>Tidak</option></select></label>' +
            field('feeShopee', 'Biaya layanan Shopee (%)', +(set.fees.shopee * 100).toFixed(2), '', 0.1) +
            field('feeTokopedia', 'Biaya layanan Tokopedia (%)', +(set.fees.tokopedia * 100).toFixed(2), '', 0.1) +
            '</div><div class="btns" style="margin-top:16px"><button class="btn primary" id="set-save">Simpan parameter</button></div></div></section>' +
            '<section class="panel"><div class="panel-h"><h2>Data simulasi</h2><span class="meta">' + esc(FX.DEMO.label) + '</span></div><div class="panel-b"><p class="ink2" style="margin-top:0">Seluruh halaman membaca kondisi awal dari <b>satu berkas data simulasi terpusat</b>: katalog ' + st.products.length + ' model, riwayat penjualan 12 minggu, buku kas, ' + FX.DEMO.openOrders.length + ' pesanan berjalan, dan ' + FX.DEMO.purchaseOrders.length + ' PO dalam produksi. Setiap browser memulai dengan angka yang sama.</p>' +
            '<p class="ink2">Perubahan selama demo disimpan di browser ini. Tombol di bawah mengembalikan semua data ke kondisi awal dari berkas tersebut.</p>' +
            '<p class="ink2">Pada tahap integrasi, pesanan akan diterima dari <b>Shopee Open Platform</b> dan <b>Tokopedia Open API</b> melalui proses yang sama dengan tombol simulasi, dan setiap perubahan stok dikirim kembali ke masing-masing marketplace.</p>' +
            '<button class="btn danger" id="reset">Atur ulang data demo</button></div></section></div>'
          : '') +

        (owner
          ? '<section class="panel scroll-x"><div class="panel-h"><h2>Akun dan kata sandi</h2><span class="meta">kata sandi disimpan dalam bentuk hash, tidak pernah sebagai teks biasa</span></div><table class="t"><thead><tr><th>Akun</th><th>Peran</th><th>Kata sandi</th><th></th></tr></thead><tbody>' +
            FX.auth.ACCOUNTS.map((a) => '<tr><td><b>' + esc(a.name) + '</b><div class="muted" style="font-size:12px">' + esc(a.email) + '</div></td><td>' + esc(S.ROLES[a.role].label) + '</td><td>' + (FX.auth.passwordInfo(a.email) || '<span class="muted">kata sandi awal</span>') + '</td><td class="r"><button class="btn sm" data-pwreset="' + a.email + '">Atur ulang</button></td></tr>').join('') +
            '</tbody></table><div class="panel-b muted" style="font-size:13px">Setiap pengguna dapat mengganti kata sandinya sendiri lewat ikon kunci di kartu akun. Sesi berakhir otomatis setelah 30 menit tanpa aktivitas.</div></section>'
          : '') +
        '<section class="panel"><div class="panel-h"><h2>Sistem desain</h2><span class="meta">token, komponen, dan semua state yang dipakai layar ini</span><span class="spacer"></span><a class="btn sm" href="docs/design-system.html">Buka sistem desain</a></div></section>' +
        '<section class="panel scroll-x"><div class="panel-h"><h2>Hak akses</h2><span class="meta">ringkasan wewenang ketujuh akun simulasi</span></div><table class="t perm-table"><thead><tr><th>Aksi</th>' +
        Object.values(S.ROLES).map((r) => '<th>' + r.label + '</th>').join('') + '</tr></thead><tbody>' +
        perms.map((r) => '<tr><td>' + r[0] + '</td>' + r.slice(1).map((v) => '<td>' + (v ? '<span class="yes">✓</span>' : '<span class="no">—</span>') + '</td>').join('') + '</tr>').join('') +
        '</tbody></table></section>'
      );
    },
    mount(el) {
      el.querySelectorAll('[data-save]').forEach(
        (b) =>
          (b.onclick = () => {
            const id = b.dataset.save;
            const img = el.querySelector('[data-img="' + id + '"]').value;
            const price = parseFloat(el.querySelector('[data-price="' + id + '"]').value);
            const p = S.product(id);
            const keepUpload = /^data:/.test(p.img || '') && !img.trim();
            if (!keepUpload && img.trim() !== p.img) S.setProductImage(id, img);
            if (price && price !== p.price) S.updateProduct(id, { price });
            ui.toast('Listing ' + p.sku + ' telah disimpan dan dikirim ke kedua marketplace.', '', 'Listing');
          }),
      );
      el.querySelectorAll('[data-up]').forEach(
        (inp) =>
          (inp.onchange = () => {
            const file = inp.files[0];
            if (!file) return;
            if (!/^image\//.test(file.type)) return ui.toast('Pilih berkas gambar (JPG, PNG, atau WebP).', 'bad');
            const img = new Image();
            img.onload = () => {
              // Resize to at most 480 px so photos stay small in browser storage.
              const k = Math.min(1, 480 / Math.max(img.width, img.height));
              const c = document.createElement('canvas');
              c.width = Math.round(img.width * k);
              c.height = Math.round(img.height * k);
              c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
              URL.revokeObjectURL(img.src);
              S.setProductImage(inp.dataset.up, c.toDataURL('image/jpeg', 0.85));
              ui.toast('Foto ' + S.product(inp.dataset.up).sku + ' telah diunggah dan tampil di Stok, Pesanan, dan Laporan.', '', 'Foto produk');
            };
            img.onerror = () => ui.toast('Gambar tidak dapat dibaca. Coba berkas lain.', 'bad');
            img.src = URL.createObjectURL(file);
          }),
      );
      el.querySelectorAll('[data-rmimg]').forEach((b) => (b.onclick = () => (S.setProductImage(b.dataset.rmimg, ''), ui.toast('Foto dihapus. Siluet ditampilkan kembali.', '', 'Foto produk'))));
      el.querySelectorAll('[data-pwreset]').forEach(
        (b) =>
          (b.onclick = () => {
            const acc = FX.auth.ACCOUNTS.find((a) => a.email === b.dataset.pwreset);
            ui.confirm('Atur ulang kata sandi ' + acc.name + '?', 'Kata sandi akun ini kembali ke kata sandi awal. Sampaikan kepada pemilik akun agar segera menggantinya.', 'Atur ulang', () => {
              FX.auth.resetPassword(acc.email);
              S.logEvent('Owner mengatur ulang kata sandi akun ' + acc.name + '.');
              ui.toast('Kata sandi ' + acc.name + ' telah diatur ulang.', '', 'Akun');
            });
          }),
      );
      const save = el.querySelector('#set-save');
      if (save)
        save.onclick = () => {
          const v = (k) => parseFloat(el.querySelector('[data-set="' + k + '"]').value);
          S.updateSettings({
            leadTimeDays: v('leadTimeDays'),
            reviewDays: v('reviewDays'),
            serviceZ: v('serviceZ'),
            moq: v('moq'),
            lowStock: v('lowStock'),
            twinUplift: el.querySelector('#set-twin').value === '1',
            loginOrders: el.querySelector('#set-login').value === '1',
            loginOrdersMax: Math.max(3, Math.min(40, v('loginOrdersMax') || 12)),
            fees: { shopee: v('feeShopee') / 100, tokopedia: v('feeTokopedia') / 100 },
          });
          ui.toast('Parameter telah disimpan. Forecast dan peringatan stok dihitung ulang.', '', 'Pengaturan');
        };
      const reset = el.querySelector('#reset');
      if (reset) reset.onclick = () => ui.confirm('Atur ulang data demo?', 'Semua pesanan, PO, dan entri kas yang dibuat selama demo akan dihapus, lalu data dimuat ulang dari berkas data simulasi.', 'Atur ulang', () => (S.reset(), ui.toast('Data demo telah dikembalikan ke kondisi awal.', '', 'Atur ulang')));
    },
  };

  function field(k, label, val, hint, step) {
    return '<label class="field"><span>' + label + '</span><input type="number" data-set="' + k + '" value="' + val + '" step="' + (step || 1) + '">' + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</label>';
  }
})();
