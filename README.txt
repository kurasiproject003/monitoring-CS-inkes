# Panduan & Monitoring Kerja Rutin — CS In-House InKes WDH

Sistem monitoring operasional harian berbasis web (**GitHub Pages + Firebase + Google Apps Script**) untuk unit **CS In-House Institut Kesehatan Widya Dharma Husada (InKes WDH)**. Aplikasi ini dirancang untuk mempermudah absensi masuk harian, pengingat jadwal kerja rutin *real-time*, pelaporan bukti foto lapangan (baik melalui dasbor web maupun **Scan QR Code**), serta pemantauan kinerja personil oleh Supervisor (SPV).

---

## Fitur Utama

### 1. Autentikasi Google Sekali (*Persistent Login*) & Kontrol Hak Akses
* **Login Sekali di HP:** Sesi akun Google tersimpan otomatis di browser perangkat, sehingga personil tidak perlu login ulang setiap kali membuka aplikasi atau memindai QR Code.
* **Pembatasan Peran Otomatis (Personil vs SPV):**
  * **Akun Personil:** Hanya mengakses dasbor kerja pribadi, absensi masuk, pengiriman laporan foto/ZIP, dan riwayat laporan harian sendiri.
  * **Akun SPV / Koordinator:** Memiliki akses penuh ke **Dashboard Monitoring Tim**, **Generator Poster QR Laporan**, serta **Pengaturan Sistem** (integrasi Google Drive & manajemen daftar email SPV).

### 2. Absensi Masuk & Pengingat Jadwal Rutin *Real-Time*
* **Deteksi Sesi Otomatis:** Menyesuaikan panduan checklist pekerjaan secara *real-time* berdasarkan jam operasional (*Opening Pagi*, *Pagi Lanjutan*, *Siang Rutin*, *Malam Cek AC*, *Closing Operasional*, serta *Laporan Khusus / Temuan Sarpras*).
* **Notifikasi Suara & Popup Sistem:** Menggunakan *Service Worker* (`sw.js`) dan *Web Audio Chime* untuk memberikan pengingat saat pergantian sesi jadwal kerja.

### 3. Antarmuka Laporan Cepat via Scan QR (`lapor.html`)
* **Tampilan Ringan Khusus HP:** Saat personil memindai (*scan*) QR Code, layar langsung menampilkan formulir ringkas tanpa menu yang rumit.
* **Registrasi Biodata Otomatis:** Personil baru yang pertama kali scan akan diminta melengkapi biodata singkat (Nama Panggilan Kerja, Shift, Zona Tugas, dan No. WhatsApp) satu kali saja.
* **Sinkronisasi Waktu & Watermark Otomatis:** Jam, hari, tanggal, bulan, dan tahun terkunci otomatis mengikuti waktu *real-time* dan dicetak sebagai *watermark* pada setiap foto bukti.
* **Upload Foto Satuan & Multi-Upload:** Mendukung pengambilan foto langsung dari kamera HP maupun pemilihan banyak foto sekaligus dari galeri dengan kompresi otomatis.
* **Template Keterangan Tinggal Klik:** Personil cukup mengetuk pilihan template pekerjaan yang tersedia dan dapat menambahkan catatan opsional bila diperlukan.

### 4. Generator & Cetak Poster QR Code (Khusus SPV)
* SPV dapat membuat dan mengunduh poster QR Code siap cetak (format `.png`) langsung dari dashboard dalam dua mode:
  * **1 QR Umum:** Berlaku untuk semua personil dan seluruh area gedung.
  * **QR Khusus Titik Lokasi / Lantai:** Otomatis mengisi nama lokasi/lantai saat QR dipindai di titik tertentu (misalnya *Toilet Lt.3* atau *Koridor Lt.2*).

### 5. Dashboard Monitoring SPV & Arsip Google Drive
* **Ringkasan KPI Harian:** Menampilkan jumlah total personil, jumlah sudah absen masuk, belum absen, dan total laporan foto masuk pada tanggal yang dipilih.
* **Detail Lini Masa & Zoom Foto:** Klik kartu nama personil untuk melihat jam absen masuk, riwayat foto kerja dengan fitur *Zoom In / Zoom Out*, serta tombol pengingat cepat via WhatsApp.
* **Arsip Otomatis Terstruktur:** Setiap foto atau file ZIP yang dikirim otomatis tersimpan ke Google Drive dengan susunan folder `Bulan Tahun / Hari, Tanggal / Nama Personil`.

---

## Struktur File Repositori

| Nama File | Fungsi Utama |
| :--- | :--- |
| `index.html` | Halaman utama aplikasi web (Login Google, Dasbor Personil, Monitoring SPV, Pengaturan Sistem, & Modal Generator QR). |
| `style.css` | Lembar gaya responsif untuk tampilan perangkat seluler (HP) maupun desktop. |
| `app.js` | Logika inti Firebase Auth/Firestore, kontrol peran SPV, pengingat jadwal, kompresi & unggah laporan, serta pembuat poster QR. |
| `lapor.html` | Antarmuka simpel khusus mode *Scan QR* untuk pengiriman laporan cepat oleh personil. |
| `lapor.js` | Logika halaman *Scan QR* (cek akun otomatis, pengisian biodata baru, waktu *real-time*, *multi-upload* foto, dan template keterangan). |
| `qrcode-gen.js` | Generator QR Code murni JavaScript (ISO/IEC 18004) untuk mencetak poster QR tanpa bergantung pada layanan pihak ketiga. |
| `sw.js` | *Service Worker* untuk menampilkan notifikasi sistem di browser Android/Chrome dan desktop. |
| `notif-badge.png` | Ikon monokrom berlatar transparan (`96×96 px`) untuk ikon kecil di bilah notifikasi Android. |
| `notif-icon.png` | Ikon logo persegi proporsional (`256×256 px`) untuk pratinjau notifikasi sistem. |
| `Code_GAS_Drive.txt` | Kode *Google Apps Script* sebagai penghubung penyimpanan file laporan ke folder Google Drive. |
| `firestore.rules` | Aturan keamanan (*Security Rules*) database Cloud Firestore. |
| `logo-INKES.webp` & `logo-CS-INHOUSE.webp` | Aset logo institusi dan unit CS In-House. |

---

## Panduan Pemasangan & Konfigurasi

### Langkah 1 — Siapkan Proyek Firebase
1. Buka [Firebase Console](https://console.firebase.google.com) dan buat/pilih proyek Firebase Anda.
2. Masuk ke **Authentication → Sign-in method**, lalu aktifkan penyedia **Google**.
3. Masuk ke **Authentication → Settings → Authorized domains**, lalu tambahkan domain GitHub Pages Anda (contoh: `username.github.io`).
4. Aktifkan **Cloud Firestore** dan terapkan aturan keamanan sesuai file `firestore.rules`, lalu klik **Publish**.
5. Pastikan objek `FIREBASE_CONFIG` di bagian atas `app.js` dan `lapor.js` sudah sesuai dengan konfigurasi proyek Firebase Anda.

### Langkah 2 — Deploy Google Apps Script (Arsip Google Drive)
1. Buka [Google Apps Script](https://script.google.com) dan buat **Proyek Baru**.
2. Salin seluruh isi file `Code_GAS_Drive.txt` ke dalam editor skrip.
3. Klik **Deploy → New deployment**, pilih jenis **Web app**:
   * **Execute as:** `Me` (akun Google pemilik folder arsip Drive)
   * **Who has access:** `Anyone`
4. Salin **URL Web App (`/exec`)** yang dihasilkan.

### Langkah 3 — Unggah File ke GitHub Pages
1. Unggah seluruh file proyek (`index.html`, `style.css`, `app.js`, `lapor.html`, `lapor.js`, `qrcode-gen.js`, `sw.js`, `notif-badge.png`, `notif-icon.png`, serta file logo `.webp`) ke repositori GitHub Anda.
2. Aktifkan **Settings → Pages** pada cabang utama (`main` / `root`) dan tunggu hingga alamat situs aktif.

### Langkah 4 — Konfigurasi Awal oleh SPV
1. Buka situs web monitoring dan masuk menggunakan akun Google SPV utama.
2. Buka menu navigasi kiri (`☰`) → **Pengaturan Sistem**.
3. Masukkan **URL Web App Google Apps Script (`/exec`)**, **Link / ID Folder Induk Google Drive**, dan **Daftar Email SPV** (pisahkan dengan koma), lalu klik **Simpan Pengaturan Sistem**.

---

## Alur Penggunaan Singkat

* **Untuk Personil CS:**
  1. Buka aplikasi web atau **Scan QR Code** yang terpasang di area kerja.
  2. Login menggunakan akun Google (cukup sekali pada perangkat pertama kali) dan lengkapi biodata singkat bila diminta.
  3. Tekan **Absen Masuk** di awal shift, lalu kirim bukti foto pekerjaan melalui tombol kamera/galeri beserta pilihan keterangan yang sesuai.
* **Untuk Supervisor (SPV):**
  1. Buka menu **Monitoring Tim (SPV)** untuk memantau kehadiran dan laporan foto seluruh personil secara *real-time*.
  2. Gunakan tombol **QR Laporan** untuk mengunduh dan mencetak poster QR Code umum maupun khusus per lantai/lokasi.
