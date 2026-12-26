# Monitoring CS In-House InKes WDH (`monitoring-cs-inkes`)

Aplikasi web operasional (PWA / GitHub Pages) untuk monitoring kebersihan lapangan, absensi harian, inspeksi fasilitas, pengambilan foto/video ber-*timestamp watermark*, papan informasi & panduan kerja, serta verifikasi keaslian media untuk tim *Cleaning Service* / *Building Coordinator* di **Institut Widya Dharma Husada (InKes WDH)**, Tangerang Selatan.

* **Versi aktif**: `V68` (`20261226-68` / `r2`)
* **Cache Service Worker**: `monitoring-cs-inkes-v20261226-68-r2`
* **Backend**: Firebase (`monitoring-db057`), Google Apps Script (`Code_GAS_Drive.txt`, versi `2026.12.23`), dan Google Drive
* **Riwayat perubahan lengkap**: lihat [`CHANGELOG.md`](./CHANGELOG.md)

---

## Ringkasan Fitur & Alur Halaman

### 1. Halaman Utama & Dasbor (`index.html`, `app.js`, `style.css`)
* **Navigasi Drawer Samping (`#leftDrawer`)**: Menu teks ringkas tanpa bungkus kartu dengan penanda aktif garis vertikal `3px` di tepi kiri (`Dasbor`, `Info & Panduan Kerja`, `Monitoring Tim (SPV)`, serta menu aksi cepat berkartu: Foto/Kirim Laporan, Rekam Video Laporan, Laporan Bulanan CS-INKES, dan Cek Keaslian Foto & Video).
* **Kartu Jadwal Rutin Aktif (sejak `V67`)**:
  * **Standby**: Kartu putih polos saat di luar jam jadwal rutin.
  * **Aktif**: Garis tepi hijau neon ketika sesi rutin sedang berlangsung, dilengkapi bilah progres waktu (`Sisa X mnt (Y%)`) yang berubah penanda saat sisa waktu `≤ 15 menit`.
  * **Chip Area Profil**: Menampilkan daftar area tugas dari profil pengguna dengan status pelaporan hari ini (`is-done` / `is-pending`), sambil melewati label area umum seperti `Semua Area` atau `Seluruh Gedung`.
  * **Sesi Kerja Terjadwal**:
    * `Jadwal Pagi 1 | Opening Routine (06:00 - 08:30)`
    * `Jadwal Pagi 2 | Sesi Pagi Lanjutan (09:00 - 11:30)`
    * `Jadwal Siang | Pembersihan & Cek AC (12:30 - 17:00)`
    * `Jadwal Malam 1 | Cek AC Kelas (18:00 - 19:00)`
    * `Jadwal Malam 2 | Closing Operasional (21:00 - 22:00)`
    * `Laporan Khusus / Temuan Kerusakan Sarpras / Event`
* **Info & Panduan Kerja (`#viewJadwal`)**:
  * Terbagi atas tab **Info Personil**, **Himbauan**, dan **Panduan Kerja**.
  * **Kartu Urgensi Himbauan**: Garis keliling menyesuaikan prioritas (`PENTING`, `PENGINGAT`, `INFO`).
  * **Kartu Profil SPV**: Sorotan aksen krem + *gold stabilo* + efek kilau kaca `2,5s` (terbatas pada sapaan dasbor, popup himbauan penting, header/tab halaman Info, dan kartu SPV).
  * **Notifikasi Real-Time & Konfirmasi Wajib Dibaca (`#infoAckModal`)**: Himbauan prioritas `PENTING` yang belum dikonfirmasi tampil otomatis dalam antrean popup dan menyimpan tanda baca per pengguna ke Firestore (`users/{uid}.ackAnnouncements`) serta `localStorage` (`wdh_ack_ann_<uid>`).
* **Monitoring Tim (SPV)**: Panel pemantauan kehadiran/laporan harian per tanggal (`#spvDateFilter` dengan kontras penuh di mode terang & gelap), cetak/unduh poster QR Laporan, serta pengaturan integrasi Google Drive.
* **Setting Sistem (Footer Drawer)**:
  * **Integrasi GDrive** (khusus SPV), **Edit Profil**, **Tema Terang / Gelap** (`wdh_app_theme`), **Tentang Kami**, dan **Last Update (V68)**.

### 2. Alur Pelaporan 4 Tahap (`lapor.html`, `lapor.js`)
* **Navigasi 4 Tahap**: `Akun` → `Area` → `Foto/Video` → `Keterangan`, dilengkapi tombol **Langsung Rekam Video Area Ini**, **Ubah Foto**, toggle pratinjau **Tampilkan Foto Tersimpan**, serta tombol **Upload ke Drive & Kirim**.
* **Template Watermark**: Pilihan cepat antara **`Armor Polos`**, **`Armor InKes`**, dan **`Lama Soft`**.
* **Panel *Collapsible* Pengaturan Watermark & Lokasi (`<details>`)**:
  * Slider **Transparansi Kepala Iron Man** (`0%–100%`) dan **Transparansi Latar Kartu** (`0%–100%`).
  * Input **Judul Header Kartu** kustom (default: `LAPORAN HARIAN`) + tombol **Reset**.
  * Toggle ON/OFF **Tampilkan Alamat** dan **Tampilkan Koordinat**.
  * Input koordinat / tautan Google Maps (`@lat,lng`, `?q=lat,lng`, `ll=`), tombol **Refresh GPS** (konversi ke format DMS), dan **Ambil Alamat** (*reverse geocoding*).
* **Keterangan Opsional & Pengaman Kirim**: Dropdown template `#qrTemplateSelect` (mencakup opsi operasional dan `Done ✅`) tersinkronisasi dua arah dengan `#qrOptionalNote` serta tetap mengizinkan pengiriman tanpa keterangan.
* **Subfolder Video Otomatis**: Menandai pengiriman video ke subfolder `Video_Laporan` (`wdh_video_subfolder_v1`).
* **Bebas Peringatan Keluar Palsu (`wdh-no-leave-warn-v60`)**: Menekan dialog `beforeunload` / `onbeforeunload` yang tidak diperlukan saat berpindah antar-halaman di perangkat mobile.

### 3. Kamera Foto & Video Terpadu (`kamera.html`, `kamera.js`, `kamera.css`)
* **Mode FOTO**: Memakai kamera bawaan HP (`<input type="file" capture="environment">`) tanpa *crop*/*zoom* WebRTC, lalu distempel watermark sesuai rasio asli foto.
* **Mode VIDEO**: Perekaman langsung via `MediaRecorder` + WebRTC *live canvas* dengan output utama `.mp4` (kompatibel WhatsApp) dan fallback `.webm`.
* **Tombol Cepat Template (`V68`)**: 3 pilihan instan di mode foto (`Armor Polos`, `Armor InKes`, `Lama Soft`) yang tersinkronisasi dengan `lapor.html`.
* **Parameter URL**: `?area=<NAMA_AREA_ENCODE>&from=<index|lapor>&mode=<photo|video>`.

### 4. Mesin Watermark & Timestamp (`watermark.js`)
* **Tipografi Offline**: Menggunakan font lokal **`Noto Sans ExtraCondensed`** (`Medium 500`, `SemiBold 600`, `Bold 700`) dalam format `.woff2` yang di-*precache* oleh `sw.js`.
* **Strip Kaca Gelap Adaptif (`V59`)**: Latar strip gelap mengikuti panjang teks tiap baris dengan opasitas adaptif (`0.48–0.72`) berdasarkan *luminance* foto.
* **Badge Saturn Verified & Teks Tepi Kanan (`V68`)**: Stempel kanan atas menampilkan ikon planet Saturnus (`drawSaturnBadge`) + `"Saturn verified"`, serta teks vertikal tepi kanan `"🛡️ 100% asli terverifikasi sistem"`, keduanya tanpa garis biru dan dilengkapi *outline* serta *shadow* tipis tegas agar tetap kontras di berbagai latar.
* **Riwayat Teks Tepi Polos (`V66`)**: Sempat diubah putih polos tanpa *outline*/*shadow* sebelum dipertegas kembali pada `V68`.
* **Kotak Kode Asli Ramah OCR (`V66`)**: Memakai font monospace lebar normal (`Bold 34 cU`) dengan *padding* putih kiri/kanan lebih lega di dalam kotak putih solid agar terbaca akurat oleh pemindai OCR.
* **Template**:
  * `armor_clean` (*Armor Polos*): Tema Iron Man tanpa nama/logo institusi.
  * `armor` (*Armor InKes*): Tema futuristik dengan logo InKes WDH & K3.
  * `classic` (*Lama Soft*): Desain lama semi-transparan.

### 5. Verifikasi Keaslian Media (`cek.html`, `cek.js`)
* **Pencarian Kode Manual**: Memvalidasi kode unik `WDH-...` langsung ke Firestore (`photo_verifications` & `reports`).
* **Pemindai OCR Otomatis**: Menggunakan *worker* Tesseract.js (`eng`) multi-pass pada beberapa potongan dan praproses citra (`preprocessForOcr`, invert/binarize/scale), disertai perbaikan karakter ambigu (`VALID_SUFFIX_CHARS`).
* **Bantuan Potongan Manual (`#manualCropWrap`)**: Menampilkan hasil *crop* kotak kode saat pemindaian perlu diperiksa ulang oleh pengguna.
* **Tautan Media Asli**: Menampilkan rincian laporan dan tautan langsung **Buka File Asli di Google Drive** (`driveUrl`).

### 6. Dukungan PWA & Service Worker (`manifest.json`, `sw.js`)
* Nama aplikasi: **`Monitoring CS In-House InKes WDH`** (`short_name: CS-InKes`, mode `standalone`, `theme_color: #0f766e`).
* **Pre-cache Terkelompok**:
  * `OFFLINE_APP_ASSETS`: `cek.html`, `cek.js`, `watermark.js`, `kamera.html`, `kamera.js`, `firebase-config.js`
  * `FONT_ASSETS`: 3 berkas `.woff2` `NotoSansExtraCondensed`
  * `ICON_ASSETS`: `manifest.json`, `ironman-head.webp`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `notif-icon.png`
* **Notifikasi Upload**: Menggunakan `UPLOAD_NOTIF_TAG` dan *handler* `notificationclick` pada Service Worker, disertai tombol **Hapus Cache & Muat Ulang** (`#btnResetSwCache`).

---

## Struktur Repositori

| File / Aset | Fungsi |
| :--- | :--- |
| `index.html`, `app.js`, `style.css` | Beranda, dasbor jadwal rutin V67, papan info & konfirmasi wajib dibaca, panel SPV, dan drawer navigasi. |
| `lapor.html`, `lapor.js` | Alur pelaporan 4 tahap, kontrol watermark, parser GMaps/GPS, dan pengiriman laporan. |
| `kamera.html`, `kamera.js`, `kamera.css` | Modul kamera foto (native capture) dan video (live canvas `MediaRecorder`). |
| `watermark.js` | Renderer Canvas 3 template (`armor_clean`, `armor`, `classic`), strip adaptif, dan API `localStorage`. |
| `cek.html`, `cek.js` | Verifikasi kode `WDH-...`, pemindai OCR Tesseract.js multi-pass, dan pratinjau *crop* manual. |
| `qrcode-gen.js` | Generator QR Code di sisi klien untuk poster QR laporan. |
| `firebase-config.js` | Konfigurasi Firebase terpusat (`monitoring-db057`). |
| `manifest.json`, `sw.js` | Konfigurasi instalasi PWA dan *service worker* cache (`monitoring-cs-inkes-v20261226-68-r2`). |
| `Code_GAS_Drive.txt` | Kode Google Apps Script (*Drive Bridge* versi `2026.12.23`) untuk foto, `Video_Laporan`, ZIP, dan foto profil. |
| `Code_GAS_Drive_PATCH_v28.txt` | Arsip potongan patch pemisahan subfolder `Video_Laporan` (v28). |
| `NotoSansExtraCondensed-{Medium,SemiBold,Bold}.woff2` | Font lokal offline untuk teks isi kartu watermark. |
| `logo-INKES.webp`, `logo-CS-INHOUSE.webp`, `logo-K3.png`, `ironman-head.webp` | Aset logo institusi dan overlay visual template armor. |
| `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `notif-icon.png`, `notif-badge.png` | Ikon PWA, shortcut, splash screen, dan notifikasi. |
| `README.md`, `CHANGELOG.md` | Dokumentasi proyek dan riwayat pembaruan versi. |

> **Catatan Kebersihan Repositori**: Jika melakukan unggah manual dari arsip cadangan lokal, pastikan tidak ada berkas duplikat berawalan tanda kurung (mis. `(icon-192.png`, `((icon-512.png`, `(((ironman-head.webp`) yang ikut terunggah ke root repositori.

---

## Integrasi Backend & Struktur Data

### 1. Koleksi Firestore (`monitoring-db057`)
* `users`: Profil personil, area tugas, peran, serta objek `ackAnnouncements` (tanda konfirmasi baca himbauan `PENTING`).
* `attendance`: Catatan absensi harian.
* `reports`: Metadata laporan harian/khusus, tautan media (`photos[]`, `videos[]`), serta array `verifyCodes`.
* `photo_verifications`: Dokumen kode verifikasi unik `WDH-...` (`status: "captured"` → `"archived"`).
* `settings/general`: Pengaturan URL Google Apps Script (`gasUrl`), folder induk Google Drive (`driveFolderUrl`), dan daftar email SPV (`spvEmails`).

> **Catatan Keamanan (`firestore.rules`)**: Berkas aturan Firestore tidak dibundel dalam paket rilis statis web, namun tetap harus dipelihara di Firebase Console / CLI untuk membatasi akses tulis/hapus per peran dan memastikan `cek.html` hanya membaca data verifikasi yang diperlukan.

### 2. Google Apps Script Bridge (`Code_GAS_Drive.txt`)
* Berfungsi sebagai *endpoint serverless* (`doGet`, `doPost`) untuk menerima payload Base64 (`text/plain;charset=utf-8`), membuat subfolder tujuan (`resolveTargetFolder`, termasuk pemisahan otomatis `Video_Laporan`), menyimpan berkas ke Google Drive dengan izin *Anyone with link*, dan mengembalikan tautan berkas ke klien.
* **Prosedur Pembaruan**: Simpan perubahan di `Kode.gs`, lalu buka **Terapkan → Kelola deployment → Edit → Versi baru** (tetap gunakan *Execute as: Me*).

---

## Kunci `localStorage`

| Kunci | Fungsi |
| :--- | :--- |
| `wdh_wm_template_v2` | Template watermark aktif (`armor_clean` / `armor` / `classic`). |
| `wdh_wm_helmet_alpha_v2` | Opasitas overlay kepala Iron Man. |
| `wdh_wm_panel_alpha_v1` | Opasitas latar kartu watermark. |
| `wdh_wm_card_scale_v2` | Skala ukuran kartu watermark. |
| `wdh_wm_header_title_v1` | Judul header kustom (default: `LAPORAN HARIAN`). |
| `wdh_wm_custom_bg_v1` | Data URL gambar latar kustom (helm/overlay). |
| `wdh_wm_show_address_v1` | Status ON/OFF baris Alamat (`"1"` / `"0"`). |
| `wdh_wm_show_coords_v1` | Status ON/OFF baris Koordinat (`"1"` / `"0"`). |
| `wdh_wm_custom_address_v1` | Alamat kustom hasil *reverse geocoding* atau input manual. |
| `wdh_wm_custom_coords_v1` | Koordinat kustom hasil GPS/parser GMaps (format DMS). |
| `wdh_app_theme` | Preferensi tema UI (`light` / `dark`). |
| `wdh_video_subfolder_v1` | Penanda subfolder video Google Drive (`Video_Laporan`). |
| `wdh_ack_ann_<uid>` | Cache lokal riwayat konfirmasi baca himbauan `PENTING` per pengguna. |

---

## Deployment & Troubleshooting Cache

1. **Unggah Berkas Rilis**: Timpa seluruh berkas yang diperbarui dari paket rilis `V68 r2` (`index.html`, `app.js`, `lapor.html`, `kamera.html`, `cek.html`, `manifest.json`, `watermark.js`, `sw.js`, `README.md`, `CHANGELOG.md`) ke root repositori GitHub Pages.
2. **Sinkronisasi Versi**: Pastikan parameter query `?v=20261226-68` pada berkas HTML/manifest/watermark konsisten dengan `CACHE_NAME` di `sw.js` (`monitoring-cs-inkes-v20261226-68-r2`).
3. **Pembaruan di HP Pengguna**: Jika tampilan lama masih muncul setelah deploy, lakukan *hard refresh*, tekan **Hapus Cache & Muat Ulang** (`#btnResetSwCache`), atau pastikan versi `CACHE_NAME` di `sw.js` sudah dinaikkan.
