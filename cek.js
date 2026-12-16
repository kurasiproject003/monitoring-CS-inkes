import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDfeYeDK1vJ5tBW9nmFl5CoGC5ql3bTpis",
  authDomain: "monitoring-db057.firebaseapp.com",
  projectId: "monitoring-db057",
  storageBucket: "monitoring-db057.firebasestorage.app",
  messagingSenderId: "1022876805782",
  appId: "1:1022876805782:web:9a79a931445bdda4b570b7"
};

const app = initializeApp(FIREBASE_CONFIG);
const db = getFirestore(app);

const form = document.getElementById("verifyForm");
const codeInput = document.getElementById("codeInput");
const btnCheck = document.getElementById("btnCheckCode");
const resultBox = document.getElementById("resultContainer");
const btnPickCheckPhoto = document.getElementById("btnPickCheckPhoto");
const photoCheckInput = document.getElementById("photoCheckInput");
const photoScanBox = document.getElementById("photoScanBox");
const uploadedCheckPreview = document.getElementById("uploadedCheckPreview");
const photoScanStatus = document.getElementById("photoScanStatus");

let tesseractPromise = null;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getDriveFallbackUrl(url) {
  const match = String(url || "").match(/drive\.google\.com\/thumbnail\?id=([-\w]+)/);
  return match ? `https://lh3.googleusercontent.com/d/${match[1]}=w1200` : "";
}

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tesseractPromise) return tesseractPromise;

  tesseractPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
    script.async = true;
    script.onload = () => resolve(window.Tesseract);
    script.onerror = () => reject(new Error("Gagal memuat modul pembaca teks foto (OCR)."));
    document.head.appendChild(script);
  });

  return tesseractPromise;
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function extractVerifyCode(text) {
  const cleaned = String(text || "").toUpperCase();
  const direct = cleaned.match(/WDH[-_\s]*(\d{8})[-_\s]*([A-Z0-9]{6})/);
  if (direct) {
    return `WDH-${direct[1]}-${direct[2]}`;
  }

  const compact = cleaned.replace(/[^A-Z0-9]/g, "");
  const loose = compact.match(/WDH(\d{8})([A-Z0-9]{6})/);
  if (loose) {
    return `WDH-${loose[1]}-${loose[2]}`;
  }
  return "";
}

function createCroppedCanvas(img, sxRatio, syRatio, swRatio, shRatio, scale = 1.6) {
  const sx = Math.max(0, Math.round(img.width * sxRatio));
  const sy = Math.max(0, Math.round(img.height * syRatio));
  const sw = Math.min(img.width - sx, Math.round(img.width * swRatio));
  const sh = Math.min(img.height - sy, Math.round(img.height * shRatio));

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function scanCodeFromUploadedPhoto(file) {
  photoScanBox.classList.remove("hidden");
  uploadedCheckPreview.src = URL.createObjectURL(file);
  btnPickCheckPhoto.disabled = true;
  btnPickCheckPhoto.textContent = "⏳ Memindai Foto...";
  photoScanStatus.textContent = "Membaca kode keaslian dari panel bawah & tepi kanan foto...";

  try {
    const img = await loadImageFromFile(file);
    const Tesseract = await loadTesseract();

    const regions = [
      createCroppedCanvas(img, 0.0, 0.65, 0.65, 0.35, 1.8),
      createCroppedCanvas(img, 0.75, 0.15, 0.25, 0.75, 1.8),
      createCroppedCanvas(img, 0.0, 0.0, 1.0, 1.0, 1.0)
    ];

    let foundCode = "";
    for (let i = 0; i < regions.length; i++) {
      photoScanStatus.textContent = `Memindai area kode (${i + 1}/${regions.length})...`;
      const res = await Tesseract.recognize(regions[i], "eng");
      const candidate = extractVerifyCode(res?.data?.text || "");
      if (candidate) {
        foundCode = candidate;
        break;
      }
    }

    if (!foundCode) {
      photoScanStatus.innerHTML =
        `<span style="color:#b91c1c; font-weight:700;">Kode keaslian tidak terbaca otomatis dari foto.</span> Silakan ketik kode secara manual pada kolom di atas.`;
      return;
    }

    codeInput.value = foundCode;
    photoScanStatus.innerHTML =
      `Kode terbaca: <b style="font-family:monospace; color:#0f766e;">${escapeHtml(foundCode)}</b>. Memverifikasi ke database...`;
    await verifyPhotoCode(foundCode);
  } catch (err) {
    photoScanStatus.innerHTML =
      `<span style="color:#b91c1c; font-weight:700;">Gagal memindai foto:</span> ${escapeHtml(err.message || err)}`;
  } finally {
    btnPickCheckPhoto.disabled = false;
    btnPickCheckPhoto.textContent = "📤 Pilih / Upload Foto";
  }
}

async function verifyPhotoCode(rawCode) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!code) {
    alert("Masukkan kode keaslian foto atau pilih foto yang ingin dicek.");
    codeInput.focus();
    return;
  }

  btnCheck.disabled = true;
  btnCheck.textContent = "⏳ Mengecek...";
  resultBox.classList.remove("hidden");
  resultBox.innerHTML = `<div style="color:#64748b; font-size:14px;">Mencari kode <b>${escapeHtml(code)}</b> di database Monitoring...</div>`;

  try {
    const q = query(collection(db, "reports"), where("verifyCodes", "array-contains", code));
    const snap = await getDocs(q);

    if (snap.empty) {
      const verifySnap = await getDoc(doc(db, "photo_verifications", code));
      if (verifySnap.exists()) {
        const vData = verifySnap.data();
        const isArchived = vData.status === "archived";
        const statusDesc = isArchived
          ? "Sudah dikirim & terarsip pada laporan resmi"
          : "Tercatat otomatis saat pengambilan foto (belum diunggah ke arsip Google Drive)";
        const vDriveLink = vData.driveUrl
          ? `<div style="margin-top:10px;"><a href="${escapeHtml(vData.driveUrl)}" target="_blank" rel="noopener" style="color:#0f766e; font-weight:700; font-size:13px;">🔗 Buka File Asli di Google Drive</a></div>`
          : "";

        resultBox.innerHTML = `
          <div class="result-box result-ok">
            <span class="badge-verified">✓ ASLI • TERVERIFIKASI SISTEM CS-INKES WDH</span>
            <div style="font-size:14px; font-weight:700;">
              Foto dengan kode <span style="font-family:monospace;">${escapeHtml(code)}</span> resmi diambil melalui sistem.
            </div>

            <div class="meta-grid">
              <div class="meta-key">Personil</div>
              <div>${escapeHtml(vData.personName || "-")}</div>

              <div class="meta-key">Tanggal & Jam</div>
              <div>${escapeHtml(vData.dateKey || "-")} • ${escapeHtml(vData.timeStr || "-")} WIB</div>

              <div class="meta-key">Lokasi / Area</div>
              <div>${escapeHtml(vData.area || "-")}</div>

              <div class="meta-key">Status Arsip</div>
              <div>${escapeHtml(statusDesc)}</div>
            </div>
            ${vDriveLink}
          </div>
        `;
        return;
      }

      resultBox.innerHTML = `
        <div class="result-box result-err">
          <div style="font-weight:800; font-size:15px; margin-bottom:4px;">❌ Kode Tidak Ditemukan / Belum Terdaftar</div>
          <div style="font-size:13px;">
            Kode <b>${escapeHtml(code)}</b> tidak ditemukan pada database laporan Web Monitoring CS-INKES WDH.
            Pastikan penulisan kode sudah benar atau foto memang diambil melalui sistem resmi.
          </div>
        </div>
      `;
      return;
    }

    const docData = snap.docs[0].data();
    const photos = Array.isArray(docData.photos) ? docData.photos : [];
    const matchedPhoto =
      photos.find((p) => String(p.verifyCode || "").toUpperCase() === code) ||
      photos[0] ||
      { photoUrl: docData.photoUrl || "", driveUrl: docData.driveUrl || "" };

    const imgUrl = matchedPhoto.photoUrl || docData.photoUrl || "";
    const fallbackUrl = getDriveFallbackUrl(imgUrl);
    const onerrorAttr = fallbackUrl
      ? `onerror="if(!this.dataset.f){this.dataset.f='1';this.src='${escapeHtml(fallbackUrl)}';}"`
      : "";

    const driveLinkHtml = matchedPhoto.driveUrl || docData.driveUrl
      ? `<div style="margin-top:10px;"><a href="${escapeHtml(matchedPhoto.driveUrl || docData.driveUrl)}" target="_blank" rel="noopener" style="color:#0f766e; font-weight:700; font-size:13px;">🔗 Buka File Asli di Google Drive</a></div>`
      : "";

    resultBox.innerHTML = `
      <div class="result-box result-ok">
        <span class="badge-verified">✓ ASLI • TERVERIFIKASI WEB MONITORING</span>
        <div style="font-size:14px; font-weight:700;">
          Foto dengan kode <span style="font-family:monospace;">${escapeHtml(code)}</span> resmi tercatat di sistem.
        </div>

        <div class="meta-grid">
          <div class="meta-key">Personil</div>
          <div>${escapeHtml(docData.personName || "-")}</div>

          <div class="meta-key">Tanggal & Jam</div>
          <div>${escapeHtml(docData.dateKey || "-")} • ${escapeHtml(docData.timeStr || "-")} WIB</div>

          <div class="meta-key">Lokasi / Area</div>
          <div>${escapeHtml(docData.area || "-")}</div>

          <div class="meta-key">Sesi Jadwal</div>
          <div>${escapeHtml(docData.sessionLabel || "-")}</div>

          <div class="meta-key">Keterangan</div>
          <div>${escapeHtml(docData.note || "-")}</div>
        </div>

        ${
          imgUrl
            ? `<div class="photo-preview"><img src="${escapeHtml(imgUrl)}" ${onerrorAttr} alt="Foto Terverifikasi" /></div>`
            : ""
        }
        ${driveLinkHtml}
      </div>
    `;
  } catch (err) {
    resultBox.innerHTML = `
      <div class="result-box result-err">
        <div style="font-weight:800; font-size:14px;">⚠️ Gagal Memverifikasi</div>
        <div style="font-size:13px; margin-top:4px;">${escapeHtml(err.code || err.message || err)}</div>
      </div>
    `;
  } finally {
    btnCheck.disabled = false;
    btnCheck.textContent = "Cek Keaslian";
  }
}

function handlePickPhotoClick(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const inputEl = document.getElementById("photoCheckInput");
  if (!inputEl) return;
  try {
    inputEl.value = "";
  } catch (_) {}
  if (typeof inputEl.showPicker === "function") {
    try {
      inputEl.showPicker();
      return;
    } catch (_) {}
  }
  inputEl.click();
}

function handlePhotoFileChange(e) {
  const files = e && e.target && e.target.files ? Array.from(e.target.files) : [];
  const file = files[0];
  if (!file) return;
  scanCodeFromUploadedPhoto(file).finally(() => {
    try {
      e.target.value = "";
    } catch (_) {}
  });
}

if (btnPickCheckPhoto) {
  btnPickCheckPhoto.addEventListener("click", handlePickPhotoClick);
}
if (photoCheckInput) {
  photoCheckInput.addEventListener("change", handlePhotoFileChange);
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  verifyPhotoCode(codeInput.value);
});

const initialCode = new URLSearchParams(window.location.search).get("code");
if (initialCode) {
  codeInput.value = initialCode.toUpperCase();
  verifyPhotoCode(initialCode);
}
