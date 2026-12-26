# Changelog — Monitoring CS In-House InKes WDH (`monitoring-cs-inkes`)

Seluruh perubahan utama yang tercatat di bawah ini disusun secara kronologis terbalik berdasarkan kode sumber dan arsip patch yang terverifikasi hingga rilis **V68 (`20261226-68` / `r2`)**.

> **Cakupan Arsip**: Rincian di bawah berfokus pada versi yang terekam langsung dalam kode sumber/patch (`V5–V10`, `V20`, `V27–V28`, `V56–V68`). Detail mikro di antara `V21–V26` dan `V29–V55` tidak dicantumkan agar tetap akurat tanpa asumsi.

---

## V68 (`20261226-68` / `CACHE_NAME: monitoring-cs-inkes-v20261226-68-r2`)
**Ditambahkan & Diperbarui**
* **Badge Saturn Verified di Watermark (`watermark.js`)**:
  * Menambahkan fungsi `drawSaturnBadge(...)` (ikon planet Saturnus dengan cincin belakang/depan & pita tipis menyesuaikan tema `armor_clean`, `armor`, dan `classic`) disertai label **`Saturn verified`** di kanan atas.
  * Mengubah teks vertikal tepi kanan menjadi **`🛡️ 100% asli terverifikasi sistem`** (tanpa garis aksen biru).
  * Menerapkan *outline* (`rgba(2, 6, 23, 0.88)`) dan *shadow* tipis tegas (`shadowBlur: 4.5`) pada kedua teks tepi agar tetap tajam di latar terang maupun gelap.
* **Tombol Cepat Template di Kamera (`kamera.html`)**: Menambahkan tombol cepat ke-3 **`Armor Polos`** (`data-wm-quick="armor_clean"`) pada `.wm-quick-switch` serta menyelaraskan label menjadi **`Armor Polos`**, **`Armor InKes`**, dan **`Lama Soft`** seperti di `lapor.html` (default aktif `armor_clean`).
* **Sinkronisasi Penuh Rilis `V68 r2` (10 File)**:
  * Menyelaraskan tombol `Last Update (V68)`, modal versi (`V68` / `20261226-68`), tautan *cache-buster* kamera & muat ulang (`v=20261226-68`), `cek.html`, dan `manifest.json`.
  * Memperbarui query font `.woff2?v=20261226-68`, header dokumentasi, dan `cacheKey` layer statis `watermark.js` (`"v59"` → `"v68"`).
  * Menaikkan `CACHE_NAME` di `sw.js` dari `-r1` ke `monitoring-cs-inkes-v20261226-68-r2` serta memperbarui `README.md` dan `CHANGELOG.md`.

**Catatan Aset Repositori**
* Berkas referensi `logo-INKES.webp` belum ada dengan nama persis tersebut di root arsip (yang tersedia: `(logo-INKES.webp`, `logo_INKES.webp`, dan fallback aktif `logo-INKES.png`). Tidak diubah pada rilis ini agar aman; perapihan nama file dapat dilakukan terpisah.

---

## V67 (`20261226-67` / `CACHE_NAME: monitoring-cs-inkes-v20261226-67-r1`)
**Ditambahkan & Diperbarui**
* **Kartu Jadwal Rutin Aktif di Dasbor (`index.html`, `app.js`)**:
  * Mode **Standby** tampil putih polos bersih (`#ffffff`, border abu-abu netral).
  * Mode **Aktif** menonjol dengan garis tepi hijau neon ketika salah satu sesi `WORKDAY_SESSIONS` sedang berlangsung.
  * Menambahkan **bilah progres waktu sesi** (`#activeSessionProgressWrap`, `#activeSessionProgressBar`, `#activeSessionProgressFill`) beserta teks sisa waktu `HH:MM – HH:MM WIB • Sisa X mnt (Y%)` dan penanda `.is-ending` saat sisa waktu `≤ 15 menit`.
  * Menambahkan **chip status area profil** (`#activeSessionChips`) yang membaca daftar zona dari profil personil dan menandai area sudah/belum dilaporkan hari ini (`session-chip is-done` / `is-pending`), sambil melewati label generik (`Semua Area`, `Seluruh Gedung`, `Area Umum`, `Koordinasi Lapangan`).
* **Sinkronisasi Rilis V67 (11 File)**: Menyamakan label `Last Update (V67)`, modal versi (`V67 / 20261226-67`), query parameter aset `?v=20261226-67`, dan cache Service Worker `monitoring-cs-inkes-v20261226-67-r1` di `app.js`, `cek.html`, `cek.js`, `firebase-config.js`, `index.html`, `kamera.html`, `lapor.html`, `lapor.js`, `manifest.json`, `sw.js`, dan `watermark.js`.
* **Dokumentasi**: Pembaruan penuh `README.md` (sebelumnya baseline `V20`) dan penambahan `CHANGELOG.md`.

**Catatan Teknis Kecil**
* Komentar header baris atas di `watermark.js` masih mencantumkan teks `(V66)` di samping stempel versi `v20261226-67`; tidak memengaruhi rendering maupun fungsi aplikasi.

---

## V66 (`20261225-66` / `r2`)
**Diperbarui**
* **Pembersihan Teks Tepi Watermark (`watermark.js`)**: Menghapus garis biru aksen, auto-scrim gelap, outline, dan shadow pada dua teks tepi kanan atas dan tepi kanan vertikal sehingga tampil putih polos (`#ffffff`).
* **Optimasi Kotak Kode Asli untuk OCR (`watermark.js`)**: Mengganti font Kode Asli ke monospace lebar normal (`Bold 34 cU`) dengan *padding* putih kiri/kanan lebih lega di dalam kotak putih solid agar terbaca akurat oleh `cek.html`.
* **Perombakan Pemindai OCR (`cek.js`, `cek.html`)**:
  * Pemrosesan OCR multi-pass (`preprocessForOcr`: target tinggi/skala, *padding*, *invert*, *binarize*) dengan Tesseract.js (`eng`).
  * Validasi dan perbaikan otomatis karakter ilegal pada suffix kode (`VALID_SUFFIX_CHARS`, `DATE_OCR_MAP`, `ILLEGAL_SUFFIX_REPAIRS`).
  * Penambahan pratinjau hasil *crop* manual (`#manualCropWrap` / `#manualCropImg`) untuk membantu pengecekan visual.
* **Sentralisasi Konfigurasi Firebase (`cek.js`)**: Menggunakan `window.WDH_FIREBASE_CONFIG` dari `firebase-config.js`.
* **Label Navigasi**: Pembaruan label menjadi `Last Update (V66)` dan paket lengkap 11 file (`r2`).

---

## V65 (`20261225-65`)
**Diperbarui**
* **Pembatasan Efek Gold Stabilo + Krem + Kilau Kaca `2,5s` (`index.html`, `app.js`)**: Diterapkan khusus pada:
  1. Sapaan Dasbor Personil (`.attendance-card`).
  2. Popup Himbauan Penting (`#infoAckModal .modal-box`).
  3. Blok Header & Tab Halaman Info (`.info-hero-gold`).
  4. Kartu Profil SPV (`#infoPersonilList .info-row.is-spv-card` dan `#spvLeadershipGrid .staff-card.is-spv-card`).
* **Border Kartu Himbauan Berbasis Urgensi (`index.html`, `app.js`)**: Kartu pada `#infoHimbauanList .info-row` memakai garis keliling sesuai tingkat prioritas (`PENTING`: merah `#dc2626` / `#f87171`, `PENGINGAT`: kuning tua `#b45309` / `#fbbf24`, `INFO`: teal `#0f766e` / `#5eead4`).
* **Penyelarasan Kontras Detail Konfirmasi**: Penyesuaian kontras panel `.info-ack-detail` di mode terang maupun gelap.

---

## V64 (`20261225-64`)
**Diperbarui**
* **Kartu Seragam Krem + Gold Neon Keliling + Kilau Kaca `2,5s` (`index.html`)**: Diterapkan tanpa garis warna tepi kiri pada popup himbauan penting, kartu sapaan/absensi, banner jadwal aktif, daftar himbauan, dan daftar info personil.
* **Pembaruan Versi**: Sinkronisasi label `Last Update (V64)` dan cache `sw.js`.

---

## V63 (`20261225-63`)
**Ditambahkan**
* **Notifikasi Real-Time & Konfirmasi Wajib Dibaca (`index.html`, `app.js`)**:
  * Antrean popup wajib dibaca (`#infoAckModal`) untuk himbauan dengan prioritas `PENTING` yang belum dikonfirmasi pengguna.
  * Tombol konfirmasi `#btnConfirmInfoAck` menyimpan status baca ke Firestore (`users/{uid}.ackAnnouncements`) serta cache lokal per pengguna (`wdh_ack_ann_<uid>`).
  * Menampilkan indikator status baca (`info-ack-status`, waktu konfirmasi, dan rincian panel `.info-ack-detail`) pada daftar himbauan.

---

## V62
**Diperbarui**
* **Navigasi Drawer Minimalis (`index.html`)**: Meniadakan blok hijau penuh pada item aktif di drawer dan menggantinya dengan garis aksen vertikal `3px` di tepi kiri (`#0f766e` terang / `#5eead4` gelap).
* **Kontras Input Tanggal & Waktu (`index.html`)**: Perbaikan `color-scheme`, warna teks (`-webkit-text-fill-color`), dan ikon pemilih kalender untuk `#spvDateFilter`, `input[type="date"]`, `input[type="time"]`, dan `input[type="datetime-local"]` di mode terang & gelap.

---

## V61
**Diperbarui**
* **Tombol Teks Tanpa Bungkus Kartu (`index.html`)**: Menyederhanakan tombol header, drawer footer, dan aksi di konten utama/modal menjadi teks polos, dengan pengecualian 4 tombol aksi utama drawer yang tetap berkartu (`#btnDrawerQuickPhoto`, `#btnDrawerVideoCam`, `#btnDrawerMonthlyReport`, `#btnDrawerCheckPhoto`).
* **Rombak Penuh Info Personil, Himbauan & Panduan Kerja (`#viewJadwal`)**: Tab garis bawah bersih, baris info tanpa kotak berat, daftar panduan *accordion*, dan tautan teks aksi cepat (WA/Edit/Hapus).
* **Ringkasan Jumlah Laporan Harian**: Ditampilkan ringkas sebagai teks polos (`.report-count-plain`).

---

## V60
**Diperbaiki**
* **Penghapusan Dialog Peringatan Keluar Halaman (`lapor.html`)**: Penambahan skrip `wdh-no-leave-warn-v60` untuk mencegah munculnya dialog konfirmasi `beforeunload` / `onbeforeunload` yang mengganggu navigasi pengguna di browser HP.

---

## V59 (`20261225-59`)
**Diperbarui**
* **Strip Kaca Gelap Adaptif per Baris (`watermark.js`)**: Menghapus kotak penuh Auto-Scrim dan menggantinya dengan strip gelap menyatu sesuai panjang teks tiap baris (opasitas adaptif `0.48–0.72`).
* **Penyederhanaan Aksen Bingkai**: Menghapus 3 garis aksen kecil tepi biru neon pada sudut kartu (garis emas horizontal di bawah header `LAPORAN HARIAN` dipertahankan).
* **Perataan Header `armor_clean`**: Sisi kiri pill header disejajarkan dengan strip baris isi, dan batas radial scrim stempel kanan atas dihaluskan.

---

## V58 (`20261225-58`)
**Ditambahkan**
* **Auto-Scrim Cerdas 2D (`watermark.js`)**: Sampling *luminance* foto asli (`grid 4x2`) agar teks tetap terbaca meski latar kartu transparan penuh.
* **Keterbacaan Font Ramping**: *Dual-layer soft halo*, *micro-stroke* tipis, alas kaca gelap untuk baris Personil & Area, serta penyangga gelap di balik pembatas vertikal neon.

---

## V57 (`20261225-57`)
**Diperbarui**
* **Font Lokal Offline (`watermark.js`, `sw.js`)**: Migrasi tipografi isi papan watermark ke **`Noto Sans ExtraCondensed`** lokal (`.woff2`, bobot 500/600/700) dengan *preloader* `FontFace`.
* **Tata Letak Waktu & Spasi Baris**: Label zona waktu `WIB/WITA/WIT` disembunyikan dari tampilan papan (tetap tersimpan di metadata log) dan diganti pembatas vertikal biru neon; perbaikan jarak baris Koordinat & Kode Asli.

---

## V56 (`20261225-56`)
**Diperbarui**
* **Aksen Biru Stabilo & Auto-Fit Jam (`watermark.js`)**: Teks Jam, Personil, dan Area diubah ke `#00e5ff`; ukuran Jam diperbesar otomatis hingga `104 cU`.
* **Warna Judul `armor_clean`**: Kombinasi Maroon terang (`#c8103c`, outline putih) dan Krem tegas (`#fff4d1`, outline emas).

---

## V28 (`20261223-28`)
**Ditambahkan**
* **Pemisahan Subfolder Video (`Code_GAS_Drive.txt`, `Code_GAS_Drive_PATCH_v28.txt`, `lapor.html`)**: Pengiriman rekaman video otomatis diarahkan ke subfolder `Video_Laporan` di Google Drive, disinkronkan dengan alur Rekam Video non-destruktif.

---

## V27 (`20261223-27`)
**Ditambahkan**
* **Alamat & Koordinat Kustom + Toggle Baris (`watermark.js`, `lapor.html`)**: Mendukung `wdh_wm_custom_coords_v1`, `wdh_wm_custom_address_v1`, serta sakelar ON/OFF `wdh_wm_show_address_v1` dan `wdh_wm_show_coords_v1`.

---

## V20 (`20261222-20`) — Baseline Dokumentasi Awal
* Pembaruan struktur bingkai emas pada header watermark, *wrapping* alamat/koordinat panjang, navigasi pelaporan 4 tahap, kontrol transparansi/judul header, serta dropdown template `#qrTemplateSelect` yang tersinkronisasi dengan `#qrOptionalNote`.

---

## V5 – V10 (`20261221`)
* **V10**: Fitur edit teks judul header manual (`LAPORAN HARIAN` sebagai default).
* **V9**: Pembesaran teks isi panel timestamp sekitar `+30%` dan pelebaran kartu (`cardW 696 → 920`).
* **V8**: Kontrol transparansi latar kartu (`panelAlpha`) terpisah dari overlay helm (`helmetAlpha`), serta kotak Kode Asli putih solid (`#ffffff`).
* **V5**: Penambahan template default baru **`armor_clean`** (tema Iron Man polos tanpa nama/logo institusi).
