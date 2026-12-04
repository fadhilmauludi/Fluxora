# Definition of Done — Fluxora

Sebuah item Product Backlog (user story atau perbaikan) dinyatakan **selesai** bila semua poin di bawah terpenuhi.

## Fungsional
1. Seluruh Acceptance Criteria pada user story terpenuhi dan diperiksa oleh Product Owner.
2. Alur utama (*happy path*) berjalan tanpa error pada semua peran yang terkait.
3. Minimal satu skenario gagal diuji, misalnya stok habis, input kosong, atau jumlah tidak valid, dan sistem menolaknya dengan pesan yang jelas.
4. Perubahan data saling konsisten: stok, listing kedua marketplace, buku kas, dan catatan Aktivitas tetap cocok setelah tindakan dilakukan.

## Kualitas
5. Tidak ada error di konsol browser pada layar yang diubah.
6. Tampilan diperiksa di layar desktop (≥ 1280 px) dan ponsel (≤ 640 px).
7. Teks antarmuka memakai bahasa Indonesia baku yang mudah dipahami, dan istilahnya sama dengan menu Panduan.
8. Hak akses diperiksa: menu dan tombol hanya tampil untuk peran yang berwenang.

## Dokumentasi dan rilis
9. Panduan atau modul belajar diperbarui bila alur pengguna berubah.
10. Perubahan disimpan di repositori dengan pesan commit yang jelas, lalu dirilis ke situs demo dan diperiksa langsung di sana.
11. Temuan yang belum diperbaiki dicatat di log bug beserta penanggung jawab dan target sprint.
