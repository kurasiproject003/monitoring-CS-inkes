import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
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

async function verifyPhotoCode(rawCode) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!code) return;

  btnCheck.disabled = true;
  btnCheck.textContent = "⏳ Mengecek...";
  resultBox.classList.remove("hidden");
  resultBox.innerHTML = `<div style="color:#64748b; font-size:14px;">Mencari kode <b>${escapeHtml(code)}</b> di database Monitoring...</div>`;

  try {
    const q = query(collection(db, "reports"), where("verifyCodes", "array-contains", code));
    const snap = await getDocs(q);

    if (snap.empty) {
      resultBox.innerHTML = `
        <div class="result-box result-err">
          <div style="font-weight:800; font-size:15px; margin-bottom:4px;">❌ Kode Tidak Ditemukan / Belum Terdaftar</div>
          <div style="font-size:13px;">
            Kode <b>${escapeHtml(code)}</b> tidak ditemukan pada database laporan Web Monitoring CS-INKES WDH.
            Pastikan penulisan kode sudah benar atau foto memang dikirim melalui sistem resmi.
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

form.addEventListener("submit", (e) => {
  e.preventDefault();
  verifyPhotoCode(codeInput.value);
});

const initialCode = new URLSearchParams(window.location.search).get("code");
if (initialCode) {
  codeInput.value = initialCode.toUpperCase();
  verifyPhotoCode(initialCode);
}
