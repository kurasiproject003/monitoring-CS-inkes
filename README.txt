====================================================================
PANDUAN SINGKAT PEMASANGAN — MONITORING CS IN-HOUSE INKES WDH
====================================================================

Isi Paket ZIP:
1. index.html          -> Halaman utama web (Login Google, Personil, & Dashboard SPV)
2. style.css           -> Tampilan responsif HP & PC
3. app.js              -> Logika Firebase Auth/Firestore, pengingat jadwal, & upload foto
4. Code_GAS_Drive.txt  -> Kode Google Apps Script untuk simpan foto otomatis ke Google Drive

Langkah Cepat:
1. Buat proyek di Firebase Console (https://console.firebase.google.com):
   - Aktifkan Authentication -> Sign-in method -> Google.
   - Aktifkan Cloud Firestore.
   - Tambahkan domain GitHub Pages Anda ke Authentication -> Settings -> Authorized domains.
   - Salin firebaseConfig lalu tempel ke bagian atas file app.js (FIREBASE_CONFIG).
2. Buka https://script.google.com -> Proyek Baru -> tempel isi Code_GAS_Drive.txt ->
   Deploy sebagai Web App (Execute as: Me | Who has access: Anyone) -> salin URL /exec.
3. Upload index.html, style.css, app.js (serta file logo PNG Anda) ke repositori GitHub Pages.
4. Login dengan akun Google SPV (khusnuladim@gmail.com), buka tab Pengaturan Sistem,
   lalu masukkan URL Web App /exec dan Link Folder Induk Google Drive.
