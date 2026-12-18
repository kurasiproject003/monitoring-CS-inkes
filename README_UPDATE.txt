PAKET UPDATE monitoring-CS-inkes (18 Desember 2026 - v20261218-4)
================================================================

Daftar File di ZIP Ini (timpa langsung ke root repo monitoring-CS-inkes):
1. watermark.js  - Renderer watermark tunggal (soft translucent maroon-kuning-biru muda)
                   * Header maroon lembut transparan + gradasi halus
                   * Garis bingkai & pemisah kuning lembut (2.4*u)
                   * Body biru muda lembut transparan + garis pemisah baris tipis
                   * Logo asli logo-INKES.webp (kiri) & logo-K3.png (kanan)
                   * Logo kanan atas tetap dihilangkan (teks CS-INKES WDH saja)
                   * Baris Waktu berdetik (HH:mm:ss WIB) muat 1 baris rapi
                   * Teks vertikal tepi kanan dipertegas shadow & outline halus
2. sw.js         - Menambahkan CACHE_NAME = "monitoring-cs-inkes-v20261218-4"
                   & pembersihan cache lama saat activate (logika background upload utuh)
3. lapor.html    - Memuat ./watermark.js?v=20261218-4, bump lapor.js?v=20261218-4,
                   menambahkan modal Lightbox pratinjau foto klik 1x + anti long-press CSS
4. lapor.js      - Memakai window.WdhWatermark.draw agar foto QR identik dengan kamera/video,
                   event klik 1x thumbnail -> perbesar foto penuh (geser/panah/Esc/tutup luar),
                   dan stopPropagation pada tombol hapus (x)
5. kamera.html   - Bump versi asset ?v=20261218-4
6. kamera.css    - Area preview #liveCanvas disesuaikan di antara HUD atas & kontrol bawah
                   agar kartu watermark kiri bawah tampil utuh di layar preview
7. kamera.js     - Perbaikan MediaRecorder (pilihan codec otomatis tanpa opus bila mikrofon mati),
                   requestData() sebelum stop, error handler, dan guard rekaman kosong

File Repo yang Tidak Diubah (biarkan tetap di repo GitHub):
- index.html, app.js, cek.html, firebase-config.js, manifest.json, dan file logo (.webp/.png)

Langkah Deploy Cepat:
1. Ekstrak seluruh isi ZIP lalu timpa ke root repositori monitoring-CS-inkes di GitHub.
2. Tunggu GitHub Pages selesai deploy (~1 menit).
3. Di HP, tutup tab lama lalu buka ulang / hard refresh agar Service Worker menghapus cache lama.

Catatan Lanjutan (To-Do Berikutnya):
- Jika index.html / app.js masih punya fungsi watermark sendiri, kirim filenya untuk disatukan ke window.WdhWatermark.
- Jika ingin memindahkan UI repo lama (video-recording-) seperti batas 15s, zoom 1.0x, dan bottom sheet Menu & Verifikasi ke kamera.html, tinggal kirim kode app.js dari repo video-recording-.
- Atur transparansi warna kapan saja lewat objek WM_THEME di bagian atas watermark.js.
