# Monitoring CS InKes (`monitoring-cs-inkes`)

Aplikasi web monitoring lapangan, inspeksi fasilitas, kamera *timestamp watermark*, dan verifikasi laporan untuk tim *Cleaning Service* / *Building Coordinator* di **Institut Widya Dharma Husada (InKes)**, Tangerang Selatan. Aplikasi ini berjalan ringan di browser mobile (PWA / GitHub Pages) dengan dukungan **Firebase (`monitoring-db057`)**, **Google Apps Script**, dan **Google Drive**.

---

## Ringkasan Fitur & Menu Navigasi

### 1. Navigasi Antar-Halaman (Multi-View / PWA)
* **Beranda (`index.html`)**: Halaman masuk utama untuk mengarahkan operator ke alur pelaporan, kamera lapangan, maupun verifikasi kode.
* **Laporan (`lapor.html`)**: Alur pelaporan 4 tahap dengan *step bar* navigasi (`Akun` → `Area` → `Foto/Video` → `Keterangan`), dilengkapi tombol kembali antar-tahap (`← Kembali`), tombol `Ubah Foto`, banner peringatan status upload Google Drive, serta tautan **Buka Web Monitoring Lengkap →**.
* **Kamera (`kamera.html`, `kamera.js`, `kamera.css`)**: Antarmuka pengambilan foto/video lapangan langsung dengan *watermark* sebelum diteruskan ke alur laporan.
* **Verifikasi / Cek (`cek.html`, `cek.js`)**: Pencarian/pembacaan kode verifikasi unik (`WDH-...`), tampilan status keaslian laporan, rincian metadata (personil, tanggal & jam WIB, area, sesi jadwal, keterangan), pratinjau media ber-*watermark*, serta tautan **Buka File Asli di Google Drive**.

### 2. Kontrol & Menu di Dalam `lapor.html`
* **Pemilih Template Watermark**: Pilihan cepat antar-tema **`Armor Polos`**, **`Armor InKes`**, dan **`Lama Soft`**.
* **Panel *Collapsible* `⚙️ Atur Transparansi, Judul & Lokasi GMaps` (`<details>`)**:
  * **Transparansi Kepala Iron Man**: Slider `0% (Solid)` – `100% (Hilang)`.
  * **Transparansi Latar Kartu**: Slider `0% (Solid)` – `100% (Tembus)`.
  * **Judul Header Kartu**: Input teks kustom (default `LAPORAN HARIAN`) + tombol **Reset**.
  * **Toggle Tampilan Baris**: Checkbox ON/OFF **Tampilkan Alamat** dan **Tampilkan Koordinat**.
  * **Koordinat / Link Google Maps**: Input *paste* link GMaps (`@lat,lng`, `?q=lat,lng`, `ll=`) atau pasangan `lat, lng` manual, tombol **📍 Refresh GPS** (konversi ke format DMS), tombol **🔎 Ambil Alamat** (*reverse geocoding*), serta teks status lokasi.
* **Tahap 4 (Keterangan & Pengiriman)**:
  * Dropdown template **`#qrTemplateSelect`** (mencakup opsi standar operasional dan **`Done ✅`**) yang menggantikan tampilan *chips* lama.
  * **Sinkronisasi dua arah / pengaman**: Mengisi otomatis ke `#qrOptionalNote` saat pilihan berubah, saat halaman/tab dimuat (`load` & `pageshow`), serta *safety net* pada fase *capture* klik **🚀 Upload ke Drive & Kirim**.
  * **Edit manual & *skip* opsional**: Pengguna tetap bebas mengetik/mengedit catatan manual dan **tetap dapat mengunggah/membagikan laporan tanpa mengisi keterangan**.

### 3. Mesin Watermark & Timestamp (`watermark.js` — `v20261222-20`, `cacheKey: v20`)
* **Struktur bingkai**: Garis tepi kuning emas difokuskan pada kotak header, garis pemisah emas tipis di bawah header (`divGrad`) dipertahankan, sedangkan bingkai luar/dalam di sekitar papan keterangan dihapus agar latar menyatu.
* **Batas & *wrapping***: Batas kanan kartu dikunci agar tidak menabrak teks vertikal di tepi kanan, dengan *wrapping* baris otomatis untuk alamat/koordinat panjang.
* **Tipografi**: Menggunakan *Roboto Condensed* (dengan *fallback* *condensed* & sans-serif) agar padat dan mudah dibaca di layar kecil.

---

## Struktur Repositori

| File / Aset | Fungsi |
| :--- | :--- |
| `index.html` | Beranda dan navigasi utama aplikasi. |
| `lapor.html` | Alur laporan 4 tahap, kontrol watermark, GPS/GMaps, dan tombol kirim. |
| `watermark.js` | Renderer Canvas, tema armor/klasik, *frame cache*, dan API `localStorage`. |
| `kamera.html`, `kamera.js`, `kamera.css` | Mode kamera lapangan dan gaya kontrolnya. |
| `cek.html`, `cek.js` | Verifikasi kode `WDH-...` dan tautan file asli Google Drive. |
| `firebase-config.js` | Inisialisasi SDK Firebase (`monitoring-db057`). |
| `firestore.rules` | Aturan akses baca/tulis/ubah/hapus koleksi Firestore. |
| `manifest.json`, `sw.js` | Konfigurasi PWA dan *service worker* cache. |
| `ironman-head.webp` | Aset overlay visual template armor. |
| `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Ikon PWA untuk *shortcut*, *splash screen*, dan *safe-zone maskable*. |

---

## Integrasi Backend: Google Apps Script (`script.google.com`)

Google Apps Script berperan sebagai *endpoint serverless* antara klien GitHub Pages dan **Google Drive**:

* **Alur data**:
  1. Klien (`lapor.html` / `kamera.html`) mengirim payload media ber-*watermark* beserta metadata (`kodeAsli`, `personil`, `area`, `sesi`, `waktuWib`, `keterangan`).
  2. `doPost(e)` menyimpan berkas ke folder Google Drive yang dituju dan mengembalikan tautan/ID file untuk disimpan di metadata verifikasi (`cek.html`).
* **Praktik operasional**:
  * Publikasikan sebagai **Web App** (*Execute as: Me*) dan buat **Deployment Version baru** setiap ada perubahan skrip.
  * Validasi tipe/ukuran payload, tangani *timeout* jaringan mobile, dan hindari menaruh kredensial sensitif di kode sisi klien.

---

## Keamanan Data: Firestore Rules (`firestore.rules`)

`firestore.rules` mengontrol hak akses dokumen laporan di proyek `monitoring-db057`:

* **Pemisahan hak akses**: Batasi `create`/`update`/`delete` agar tidak terbuka bebas untuk penimpaan massal; jika `cek.html` memerlukan pengecekan kode tanpa login, batasi pembacaan pada dokumen/proyeksi yang memang diperlukan.
* **Validasi skema**: Periksa keberadaan *field* wajib, tipe data (string/timestamp/number), dan batas panjang teks.
* **Siklus rilis**: Uji skenario di **Rules Playground**, deploy via Firebase CLI/Console, lalu pastikan `firebase-config.js` menunjuk ke proyek yang sama.

---

## Kunci `localStorage`

* `wdh_wm_header_title_v1`: Judul header kartu (default: `LAPORAN HARIAN`).
* `wdh_wm_custom_coords_v1`: Koordinat kustom hasil GPS/parser GMaps (format DMS).
* `wdh_wm_custom_address_v1`: Alamat kustom hasil *reverse geocoding* atau input manual.
* `wdh_wm_show_address_v1` & `wdh_wm_show_coords_v1`: Status ON/OFF baris Alamat dan Koordinat.

---

## Deployment & Troubleshooting Cache

1. **Unggah & sinkronkan**: Timpa file di GitHub Pages dan pastikan versi query `watermark.js` di `lapor.html` (`v20261222-20`) serta `cacheKey` di `watermark.js` (`v20`) selaras.
2. **Bersihkan cache HP**: Jika tampilan lama masih muncul, lakukan *hard refresh*, pakai **Hapus Cache & Muat Ulang**, atau naikkan versi cache di `sw.js`.
3. **Catatan baseline lokal**: Jika memelihara cabang/catatan revisi lokal (misalnya seri `V33`), audit ulang *handler* submit/share di `lapor.html` sebelum menimpa rilis produksi.
