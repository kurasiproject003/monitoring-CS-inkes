import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  browserLocalPersistence,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
  deleteDoc,
  collection,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDfeYeDK1vJ5tBW9nmFl5CoGC5ql3bTpis",
  authDomain: "monitoring-db057.firebaseapp.com",
  projectId: "monitoring-db057",
  storageBucket: "monitoring-db057.firebasestorage.app",
  messagingSenderId: "1022876805782",
  appId: "1:1022876805782:web:9a79a931445bdda4b570b7"
};

const DEFAULT_SPV_EMAILS = [
  "khusnuladim3@gmail.com",
  "khusnuladim@gmail.com"
];

const CAMPUS_ADDRESS =
  "Jl. Pajajaran No.1, Pamulang Bar., Kec. Pamulang, Kota Tangerang Selatan, Banten 15417";

const VIDEO_CAMERA_APP_URL = "./kamera.html";

const UPLOADED_HASH_KEY_PREFIX = "cs_inkes_uploaded_drive_v1_";
const MAX_HASH_HISTORY_DAYS = 3;
const MAX_HASH_HISTORY_ITEMS = 150;

const WORKDAY_SESSIONS = [
  { id: "pagi-opening", label: "Jadwal Pagi 1 — Opening Routine (06:00 - 08:30)", startMin: 360, endMin: 510 },
  { id: "pagi-lanjutan", label: "Jadwal Pagi 2 — Sesi Pagi Lanjutan (09:00 - 11:30)", startMin: 540, endMin: 690 },
  { id: "siang-rutin", label: "Jadwal Siang — Pembersihan & Cek AC (12:30 - 17:00)", startMin: 750, endMin: 1020 },
  { id: "malam-sore", label: "Jadwal Malam 1 — Cek AC Kelas (18:00 - 19:00)", startMin: 1080, endMin: 1140 },
  { id: "malam-closing", label: "Jadwal Malam 2 — Closing Operasional (21:00 - 22:00)", startMin: 1260, endMin: 1320 },
  { id: "temuan-khusus", label: "Laporan Rutin / Temuan Sarpras / Event", startMin: -1, endMin: -1 }
];

const QUICK_TEMPLATES = [
  "Area sudah bersih & rapi",
  "Toilet bersih, kering & wangi",
  "Tempat sampah sudah dikosongkan",
  "AC & lampu sudah dicek / dimatikan",
  "Lift / pompa air dicek & normal",
  "Temuan kerusakan / butuh tindak lanjut Sarpras"
];

const BULAN_INDO = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];
const HARI_INDO = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });


let currentUser = null;
let currentProfile = null;
let isSpvUser = false;
let accountReady = false;
let activeStep = 1;
let activeJobId = null;
let wakeLockSentinel = null;
let cachedTimemarkLogos = null;
let isUploadingNow = false;
let isSuccessScreenVisible = false;
let lastUploadSummaryNote = "";

let systemConfig = {
  gasUrl: "https://script.google.com/macros/s/AKfycbyA7uIBmIYFDGHcXSrTdedwkD107b6e3g9ZvEeiGcdRAk_3L2qmMcSe0Zm25__C1HBb/exec",
  driveFolderUrl: "",
  spvEmails: [...DEFAULT_SPV_EMAILS]
};

let queuedPhotos = [];
let pendingSubmitSnapshot = [];
let lastSubmittedReport = null;
let selectedTemplates = new Set();

// Auto-save & pemulihan draft laporan lokal (IndexedDB) agar foto aman saat tab reload / pindah ke Rekam Video
const DRAFT_IDB_NAME = "cs_inkes_lapor_draft_db_v1";
const DRAFT_IDB_STORE = "drafts";
const DRAFT_IDB_KEY = "active_draft_v1";
const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
let restoredDraftNoticeCount = 0;
let draftRestoreDone = false;
let draftSaveTimer = null;

function openDraftDB() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB tidak tersedia"));
      return;
    }
    const req = indexedDB.open(DRAFT_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(DRAFT_IDB_STORE)) {
        idb.createObjectStore(DRAFT_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Gagal membuka IndexedDB"));
  });
}

async function saveDraftToIDB() {
  if (isSuccessScreenVisible) return;
  if (!draftRestoreDone && queuedPhotos.length === 0) return;
  try {
    const idb = await openDraftDB();
    const areaVal = (document.getElementById("qrAreaInput")?.value || "").trim();
    const noteVal = (document.getElementById("qrOptionalNote")?.value || "").trim();
    const payload = {
      uid: currentUser?.uid || "",
      area: areaVal,
      note: noteVal,
      selectedTemplates: Array.from(selectedTemplates),
      queuedPhotos: queuedPhotos.map((p) => ({
        name: p.name || "",
        dataUrl: p.dataUrl || "",
        verifyCode: p.verifyCode || "",
        fingerprint: p.fingerprint || ""
      })),
      savedAt: Date.now()
    };
    await new Promise((resolve, reject) => {
      const tx = idb.transaction(DRAFT_IDB_STORE, "readwrite");
      tx.objectStore(DRAFT_IDB_STORE).put(payload, DRAFT_IDB_KEY);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    idb.close();
  } catch (_) {}
}

function scheduleDraftSave() {
  if (isSuccessScreenVisible) return;
  if (!draftRestoreDone && queuedPhotos.length === 0) return;
  if (draftSaveTimer) clearTimeout(draftSaveTimer);
  draftSaveTimer = setTimeout(() => {
    draftSaveTimer = null;
    saveDraftToIDB();
  }, 250);
}

async function clearDraftFromIDB() {
  restoredDraftNoticeCount = 0;
  if (draftSaveTimer) {
    clearTimeout(draftSaveTimer);
    draftSaveTimer = null;
  }
  try {
    const idb = await openDraftDB();
    await new Promise((resolve, reject) => {
      const tx = idb.transaction(DRAFT_IDB_STORE, "readwrite");
      tx.objectStore(DRAFT_IDB_STORE).delete(DRAFT_IDB_KEY);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    idb.close();
  } catch (_) {}
}

async function restoreDraftForCurrentUser() {
  if (queuedPhotos.length > 0) {
    draftRestoreDone = true;
    return;
  }
  try {
    const idb = await openDraftDB();
    const draft = await new Promise((resolve, reject) => {
      const tx = idb.transaction(DRAFT_IDB_STORE, "readonly");
      const req = tx.objectStore(DRAFT_IDB_STORE).get(DRAFT_IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    idb.close();

    if (!draft || typeof draft.savedAt !== "number") return;
    if (Date.now() - draft.savedAt > DRAFT_MAX_AGE_MS) {
      await clearDraftFromIDB();
      return;
    }
    if (draft.uid && currentUser?.uid && draft.uid !== currentUser.uid) return;

    if (Array.isArray(draft.queuedPhotos) && draft.queuedPhotos.length > 0) {
      queuedPhotos = draft.queuedPhotos.filter((p) => p && p.dataUrl);
      restoredDraftNoticeCount = queuedPhotos.length;
    }
    if (!qrPresetArea && draft.area) {
      const areaInput = document.getElementById("qrAreaInput");
      if (areaInput) areaInput.value = draft.area;
      try { localStorage.setItem("wdh_wm_custom_area_v1", draft.area); } catch (_) {}
      const gSel = document.getElementById("qrGedungSelectStep3");
      const aSel = document.getElementById("qrAreaSelectStep3");
      if (draft.area.indexOf(" - ") !== -1) {
        const parts = draft.area.split(" - ");
        if (gSel) gSel.value = parts[0].trim();
        if (aSel) aSel.value = parts.slice(1).join(" - ").trim();
      } else if (draft.area === "Gedung RS" || draft.area === "Gedung K") {
        if (gSel) gSel.value = draft.area;
      } else {
        if (aSel) aSel.value = draft.area;
      }
    }
    if (typeof draft.note === "string" && draft.note) {
      const noteEl = document.getElementById("qrOptionalNote");
      if (noteEl) noteEl.value = draft.note;
    }
    if (Array.isArray(draft.selectedTemplates)) {
      selectedTemplates = new Set(draft.selectedTemplates);
    }
  } catch (_) {
  } finally {
    draftRestoreDone = true;
  }
}

window.__wdhSaveLaporDraft = saveDraftToIDB;
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && queuedPhotos.length > 0 && !isSuccessScreenVisible) {
    saveDraftToIDB();
  }
});
window.addEventListener("pagehide", () => {
  if (queuedPhotos.length > 0 && !isSuccessScreenVisible) {
    saveDraftToIDB();
  }
});
let clockInterval = null;
let unsubTodayAtt = null;

const urlParams = new URLSearchParams(window.location.search);
const qrPresetArea = (urlParams.get("area") || "").trim();
const qrDirectStepParam = (urlParams.get("step") || "").trim();
const qrDirectModeParam = (urlParams.get("direct") || "").trim().toLowerCase();
const isDirectPhotoMode =
  qrDirectStepParam === "3" ||
  qrDirectModeParam === "foto" ||
  qrDirectModeParam === "photo";

const STEP_DISPLAY_NUM = { 1: "1", 2: "2", 3: "2", 4: "3" };

function isStep2HiddenMode() {
  const pillStep2 = document.getElementById("pillStep2");
  return isDirectPhotoMode || !pillStep2 || pillStep2.classList.contains("hidden");
}

function getEffectiveAreaValue() {
  const inputVal = (document.getElementById("qrAreaInput")?.value || "").trim();
  if (inputVal) return inputVal;
  if (qrPresetArea) return qrPresetArea;
  const gVal = (document.getElementById("qrGedungSelectStep3")?.value || "").trim();
  const aVal = (document.getElementById("qrAreaSelectStep3")?.value || "").trim();
  if (gVal && aVal) return `${gVal} - ${aVal}`;
  if (gVal || aVal) return gVal || aVal;
  try {
    const saved = (localStorage.getItem("wdh_wm_custom_area_v1") || "").trim();
    if (saved) return saved;
  } catch (_) {}
  return "All Area";
}

function focusStep3AreaSelector() {
  const box = document.getElementById("step3AreaEditBox");
  const target = document.getElementById("qrGedungSelectStep3") || document.getElementById("qrAreaSelectStep3");
  if (box) {
    box.scrollIntoView({ behavior: "smooth", block: "center" });
    box.classList.add("v52-focus-flash");
    setTimeout(() => box.classList.remove("v52-focus-flash"), 1400);
  }
  if (target) target.focus();
}

function isDriveUploadConfigured() {
  return Boolean(systemConfig.gasUrl && systemConfig.driveFolderUrl);
}

// =========================================================================
// DETEKSI DUPLIKAT FOTO (SHA-256) & RIWAYAT UPLOAD GOOGLE DRIVE
// =========================================================================
function getHistoryStorageKey() {
  const uidPart = currentUser?.uid || "guest";
  return `${UPLOADED_HASH_KEY_PREFIX}${uidPart}`;
}

function loadUploadedHistory() {
  try {
    const raw = localStorage.getItem(getHistoryStorageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - MAX_HASH_HISTORY_DAYS * 24 * 60 * 60 * 1000;
    return parsed.filter((item) => item && item.hash && (item.ts || 0) >= cutoff);
  } catch (_) {
    return [];
  }
}

function saveUploadedHistoryEntries(entries) {
  if (!Array.isArray(entries) || !entries.length) return;
  try {
    const existing = loadUploadedHistory();
    const byHash = new Map();
    existing.forEach((e) => byHash.set(e.hash, e));
    entries.forEach((e) => {
      if (e && e.hash) byHash.set(e.hash, e);
    });
    const merged = Array.from(byHash.values())
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .slice(0, MAX_HASH_HISTORY_ITEMS);
    localStorage.setItem(getHistoryStorageKey(), JSON.stringify(merged));
  } catch (_) {}
}

function findUploadedRecordByHash(hash) {
  if (!hash) return null;
  const list = loadUploadedHistory();
  return list.find((item) => item.hash === hash) || null;
}

async function computeFileFingerprint(file) {
  try {
    if (window.crypto?.subtle && file.arrayBuffer) {
      const buf = await file.arrayBuffer();
      const digest = await window.crypto.subtle.digest("SHA-256", buf);
      const arr = Array.from(new Uint8Array(digest));
      return arr.map((b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch (_) {}
  return `fb_${file.name || "img"}_${file.size || 0}_${file.lastModified || 0}`;
}

// Peringatkan user jika menutup/me-refresh tab saat foto belum di-upload ke Google Drive
window.addEventListener("beforeunload", (e) => {
  if (isUploadingNow || (queuedPhotos.length > 0 && !isSuccessScreenVisible)) {
    e.preventDefault();
    e.returnValue = "Anda belum menyelesaikan upload foto ke Google Drive!";
    return e.returnValue;
  }
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
  navigator.serviceWorker.addEventListener("message", (event) => {
    const msg = event.data;
    if (!msg || (activeJobId && msg.jobId && msg.jobId !== activeJobId)) return;

    if (msg.type === "QR_UPLOAD_PROGRESS") {
      updateProgressUI(msg.percent, msg.statusText);
    } else if (msg.type === "QR_UPLOAD_DONE") {
      releaseWakeLock();
      showUploadSuccess(msg.summary || {});
    } else if (msg.type === "QR_UPLOAD_ERROR") {
      isUploadingNow = false;
      pendingSubmitSnapshot = [];
      const btnSubmit = document.getElementById("btnQrSubmit");
      if (btnSubmit) btnSubmit.disabled = false;
      releaseWakeLock();
      goToStep(4);
      const statusEl = document.getElementById("qrSubmitStatus");
      statusEl.style.color = "#b91c1c";
      statusEl.textContent = "❌ Belum masuk Google Drive — Gagal mengunggah: " + (msg.error || "Terjadi kesalahan jaringan.");
    }
  });
}

function openQrVideoCameraApp() {
  if (queuedPhotos.length > 0 && !isSuccessScreenVisible) {
    const lanjut = confirm(
      `⚠️ ANDA BELUM UPLOAD KE GOOGLE DRIVE!\n\n` +
      `Masih ada ${queuedPhotos.length} foto yang belum dikirim ke Google Drive.\n` +
      `• Tekan "Batal" untuk upload foto dulu di Tahap 3.\n` +
      `• Tekan "OK" untuk tetap membuka Kamera Rekam Video Live.`
    );
    if (!lanjut) return;
  }
  const areaVal = (document.getElementById("qrAreaInput")?.value || "").trim();
  if (!areaVal) {
    alert("Isi atau pilih Gedung/Lantai area pekerjaan terlebih dahulu sebelum merekam video.");
    goToStep(3);
    focusStep3AreaSelector();
    return;
  }
  const qs = new URLSearchParams();
  qs.set("area", areaVal);
  qs.set("from", "lapor");
  qs.set("mode", "video");
  window.location.href = `${VIDEO_CAMERA_APP_URL}?${qs.toString()}`;
}

const btnQrVideoCam = document.getElementById("btnQrVideoCam");
if (btnQrVideoCam) {
  btnQrVideoCam.addEventListener("click", openQrVideoCameraApp);
}

const btnQrVideoFromStep2 = document.getElementById("btnQrVideoFromStep2");
if (btnQrVideoFromStep2) {
  btnQrVideoFromStep2.addEventListener("click", openQrVideoCameraApp);
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function loadFirstAvailableImage(candidates) {
  for (const url of candidates) {
    try {
      const img = await loadImageElement(url);
      if (img && img.width > 0 && img.height > 0) return img;
    } catch (_) {}
  }
  return null;
}

async function getTimemarkLogos() {
  if (cachedTimemarkLogos) return cachedTimemarkLogos;

  if (window.WdhWatermark && typeof window.WdhWatermark.loadLogos === "function") {
    const shared = await window.WdhWatermark.loadLogos();
    cachedTimemarkLogos = {
      ...shared,
      inkes: shared.inkes || null,
      k3: shared.k3 || null,
      helmet: shared.helmet || null,
      csInkes: null,
      logoLeft: shared.inkes || null,
      logoK3: shared.k3 || null
    };
    return cachedTimemarkLogos;
  }

  const [logoLeft, logoK3] = await Promise.all([
    loadFirstAvailableImage([
      "./logo-INKES.webp",
      "./logo-INKES.png",
      "./logo-INKES.jpg",
      "./notif-icon.png",
      "./notif-icon.webp",
      "./logo-inkes.webp",
      "./logo-inkes.png"
    ]),
    loadFirstAvailableImage([
      "./logo-K3.png",
      "./logo-K3.webp",
      "./logo-K3.jpg",
      "./logo-k3.png",
      "./logo-k3.webp",
      "./logo-k3.jpg",
      "./logo-k3.jpeg",
      "./logo-k3.svg"
    ])
  ]);

  cachedTimemarkLogos = { inkes: logoLeft, k3: logoK3, csInkes: null, logoLeft, logoK3 };
  return cachedTimemarkLogos;
}

function getTodayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatTimeWIB(d = new Date()) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function formatLiveFullWIB(d = new Date()) {
  const hari = HARI_INDO[d.getDay()];
  const tgl = String(d.getDate()).padStart(2, "0");
  const bln = BULAN_INDO[d.getMonth()];
  const thn = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hari}, ${tgl} ${bln} ${thn} • ${hh}:${mm}:${ss} WIB`;
}

function formatTimemarkDateTime(d = new Date()) {
  const hari = HARI_INDO[d.getDay()];
  const tgl = String(d.getDate()).padStart(2, "0");
  const bln = BULAN_INDO[d.getMonth()];
  const thn = d.getFullYear();
  return `${hari}, ${tgl} ${bln} ${thn} ${formatTimeWIB(d)} WIB`;
}

function generatePhotoAuthCode(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `WDH-${y}${m}${d}-${suffix}`;
}

function formatIndoDateFolder(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  return `${HARI_INDO[dt.getDay()]}, ${String(d).padStart(2, "0")}-${String(m).padStart(2, "0")}-${y}`;
}

function getMonthFolderLabel(dateStr) {
  const [y, m] = dateStr.split("-").map(Number);
  return `${BULAN_INDO[m - 1]} ${y}`;
}

function getCurrentActiveSession(now = new Date()) {
  const mins = now.getHours() * 60 + now.getMinutes();
  return (
    WORKDAY_SESSIONS.find((s) => s.startMin >= 0 && mins >= s.startMin && mins <= s.endMin) ||
    WORKDAY_SESSIONS[WORKDAY_SESSIONS.length - 1]
  );
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getFallbackAvatar(name) {
  const initial = (String(name || "CS").trim()[0] || "C").toUpperCase();
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'><rect width='64' height='64' rx='32' fill='#0f766e'/><text x='50%' y='54%' dominant-baseline='middle' text-anchor='middle' font-family='sans-serif' font-size='28' font-weight='bold' fill='#ffffff'>${initial}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// =========================================================================
// GANTI LABEL "BUKTI KERJA" -> "BUKTI LAPORAN" & BAGIKAN BANYAK FOTO KE WA
// =========================================================================
function replaceBuktiKerjaLabels(root = document.body) {
  if (!root) return;
  const matchFn = (m) => {
    if (m === m.toUpperCase()) return "BUKTI LAPORAN";
    if (m[0] === "B" && m[6] === "K") return "Bukti Laporan";
    if (m[0] === "B") return "Bukti laporan";
    return "bukti laporan";
  };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  let node;
  while ((node = walker.nextNode())) {
    if (/bukti\s+kerja/i.test(node.nodeValue)) {
      node.nodeValue = node.nodeValue.replace(/bukti\s+kerja/gi, matchFn);
    }
  }
  root.querySelectorAll("[alt],[title],[aria-label],[placeholder]").forEach((el) => {
    ["alt", "title", "aria-label", "placeholder"].forEach((attr) => {
      const val = el.getAttribute(attr);
      if (val && /bukti\s+kerja/i.test(val)) {
        el.setAttribute(attr, val.replace(/bukti\s+kerja/gi, matchFn));
      }
    });
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => replaceBuktiKerjaLabels());
} else {
  replaceBuktiKerjaLabels();
}

async function dataUrlToJpegFile(dataUrl, fileName) {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], fileName, { type: blob.type || "image/jpeg" });
}

async function sharePhotosBatchToWhatsApp(photoItems, metaInfo = {}, triggerBtn = null) {
  if (!Array.isArray(photoItems) || !photoItems.length) {
    alert("Belum ada foto yang siap dibagikan.");
    return;
  }

  const origHtml = triggerBtn ? triggerBtn.innerHTML : "";
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.innerHTML = `⏳ Menyiapkan ${photoItems.length} foto...`;
  }

  try {
    const files = [];
    for (let i = 0; i < photoItems.length; i++) {
      const item = photoItems[i];
      const code = item.verifyCode || `FOTO_${i + 1}`;
      const fname = `CS_INKES_${code}.jpg`;
      const f = await dataUrlToJpegFile(item.dataUrl || item.photoUrl, fname);
      files.push(f);
    }

    const personName = metaInfo.personName || currentProfile?.name || "Personil CS";
    const area = metaInfo.area || document.getElementById("qrAreaInput")?.value.trim() || "-";
    const timeStr = metaInfo.timeStr || formatTimeWIB(new Date());
    const driveLine = metaInfo.uploadedToDrive
      ? "• Status Google Drive: SUDAH di-upload ✓"
      : "• Status Google Drive: BELUM di-upload ⚠️";

    const caption =
      `*BUKTI LAPORAN CS-INKES WDH*\n` +
      `• Personil: ${personName}\n` +
      `• Area: ${area}\n` +
      `• Waktu: ${timeStr} WIB\n` +
      `• Total Foto: ${files.length} foto terverifikasi\n` +
      driveLine;

    if (navigator.canShare && navigator.canShare({ files })) {
      await navigator.share({
        files,
        title: "Bukti Laporan CS-INKES WDH",
        text: caption
      });
    } else {
      files.forEach((f) => {
        const url = URL.createObjectURL(f);
        const a = document.createElement("a");
        a.href = url;
        a.download = f.name;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          if (a.parentNode) document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }, 1500);
      });
      alert(
        `${files.length} foto telah diunduh ke perangkat Anda.\nSilakan lampirkan seluruh foto tersebut sekaligus di WhatsApp.`
      );
    }
  } catch (err) {
    if (err && err.name !== "AbortError") {
      alert("Gagal membagikan foto: " + (err.message || err));
    }
  } finally {
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.innerHTML = origHtml;
    }
  }
}

// =========================================================================
// UPDATE BANNER STATUS GOOGLE DRIVE (TAHAP 3 & TAHAP 4)
// =========================================================================
function updateDriveStatusBanners() {
  const banner3 = document.getElementById("qrDriveStatusBannerStep3");
  const icon3 = document.getElementById("qrDriveStatusIconStep3");
  const title3 = document.getElementById("qrDriveStatusTitleStep3");
  const desc3 = document.getElementById("qrDriveStatusDescStep3");

  if (banner3) {
    if (queuedPhotos.length > 0) {
      banner3.classList.remove("hidden", "done", "warning");
      banner3.classList.add("pending");
      icon3.textContent = "⚠️";
      title3.textContent = "Anda BELUM upload ke Google Drive!";
      desc3.innerHTML = isDriveUploadConfigured()
        ? `${queuedPhotos.length} foto di bawah baru tersimpan sementara di halaman ini. Lanjut ke <b>Tahap 3</b> lalu tekan <b>Upload ke Drive &amp; Kirim</b>.`
        : `${queuedPhotos.length} foto di bawah belum dikirim (dan Link Folder Google Drive belum diatur SPV).`;
    } else if (lastUploadSummaryNote) {
      banner3.classList.remove("hidden", "pending", "warning");
      banner3.classList.add("done");
      icon3.textContent = "✅";
      title3.textContent = "Laporan sebelumnya SUDAH upload ke Google Drive!";
      desc3.textContent = lastUploadSummaryNote;
    } else {
      banner3.classList.add("hidden");
    }
  }

  const banner4 = document.getElementById("qrDriveStatusBannerStep4");
  const icon4 = document.getElementById("qrDriveStatusIconStep4");
  const title4 = document.getElementById("qrDriveStatusTitleStep4");
  const desc4 = document.getElementById("qrDriveStatusDescStep4");
  const btnSubmit = document.getElementById("btnQrSubmit");

  if (banner4) {
    if (isDriveUploadConfigured()) {
      banner4.classList.remove("done", "warning");
      banner4.classList.add("pending");
      icon4.textContent = "⚠️";
      title4.textContent = "Anda BELUM upload ke Google Drive!";
      desc4.innerHTML = `${queuedPhotos.length} foto baru akan masuk ke Google Drive &amp; Web Monitoring setelah Anda menekan tombol di bawah.`;
      if (btnSubmit && !isUploadingNow) btnSubmit.textContent = "🚀 Upload ke Drive & Kirim";
    } else {
      banner4.classList.remove("done", "pending");
      banner4.classList.add("warning");
      icon4.textContent = "⚠️";
      title4.textContent = "Link Folder Google Drive belum diatur SPV";
      desc4.textContent = "Laporan akan masuk ke Web Monitoring saja (belum tersimpan di folder Google Drive).";
      if (btnSubmit && !isUploadingNow) btnSubmit.textContent = "🚀 Kirim Laporan";
    }
  }
}

// =========================================================================
// NAVIGASI 4 TAHAP (1: AKUN -> 2: AREA -> 3: FOTO/VIDEO -> 4: KETERANGAN)
// =========================================================================
function hideAllCards() {
  ["step1Card", "step2Card", "step3Card", "step4Card", "uploadProgressCard", "qrSuccessCard"].forEach((id) => {
    document.getElementById(id).classList.add("hidden");
  });
}

function goToStep(stepNum) {
  activeStep = stepNum;
  isSuccessScreenVisible = false;
  hideAllCards();

  const cardMap = {
    1: "step1Card",
    2: "step2Card",
    3: "step3Card",
    4: "step4Card"
  };
  document.getElementById(cardMap[stepNum]).classList.remove("hidden");

  for (let s = 1; s <= 4; s++) {
    const pill = document.getElementById(`pillStep${s}`);
    const numEl = document.getElementById(`numStep${s}`);
    pill.classList.remove("active", "done");

    const displayNum = isStep2HiddenMode() ? (STEP_DISPLAY_NUM[s] || String(s)) : String(s);
    if (s < stepNum || (s === 1 && accountReady && stepNum > 1)) {
      pill.classList.add("done");
      numEl.textContent = "✓";
    } else if (s === stepNum) {
      pill.classList.add("active");
      numEl.textContent = displayNum;
    } else {
      numEl.textContent = displayNum;
    }
  }

  if (stepNum === 3) {
    const areaVal = document.getElementById("qrAreaInput").value.trim() || "-";
    document.getElementById("step3AreaSummary").textContent = `📍 Area: ${areaVal}`;
    renderQueuedPhotos();
  } else if (stepNum === 4) {
    const areaVal = document.getElementById("qrAreaInput").value.trim() || "-";
    document.getElementById("step4FullSummary").textContent = `📍 ${areaVal} • 📸 ${queuedPhotos.length} Foto`;
    renderTemplateChips();
    updateDriveStatusBanners();
  }
}

function resetForNewReport(targetStep = 3) {
  queuedPhotos = [];
  pendingSubmitSnapshot = [];
  selectedTemplates.clear();
  activeJobId = null;
  isUploadingNow = false;
  isSuccessScreenVisible = false;
  clearDraftFromIDB();

  const btnSubmit = document.getElementById("btnQrSubmit");
  if (btnSubmit) btnSubmit.disabled = false;

  document.getElementById("qrOptionalNote").value = "";
  document.getElementById("qrSubmitStatus").textContent = "";
  const resolvedTarget = isStep2HiddenMode() && targetStep === 2 ? 3 : targetStep;
  if (resolvedTarget === 2 && !qrPresetArea) {
    document.getElementById("qrAreaInput").value = "";
    document.querySelectorAll("#quickAreaChips .area-chip").forEach((c) => c.classList.remove("active"));
  } else if (resolvedTarget === 3 && !document.getElementById("qrAreaInput").value.trim()) {
    document.getElementById("qrAreaInput").value = getEffectiveAreaValue();
  }
  updateProgressUI(0, "Menyiapkan unggahan (0%)...");
  renderQueuedPhotos();
  renderTemplateChips();
  goToStep(resolvedTarget);
}

[1, 2, 3, 4].forEach((s) => {
  document.getElementById(`pillStep${s}`).addEventListener("click", () => {
    if (isUploadingNow) return;
    if (s === 1 && accountReady) {
      openBiodataForm(currentProfile);
      return;
    }
    if (isSuccessScreenVisible) {
      if (s === 4) {
        alert("✅ Anda SUDAH upload laporan ini ke Google Drive!\nTekan tombol 'Buat Laporan Baru (Tahap 2)' untuk mengirim laporan baru agar tidak duplikat.");
        return;
      }
      resetForNewReport(isStep2HiddenMode() && s === 2 ? 3 : s);
      return;
    }
    if (accountReady && s < activeStep) {
      goToStep(s);
    }
  });
});

function showStep1SubView(subId) {
  goToStep(1);
  ["step1Loading", "step1Login", "step1Biodata"].forEach((id) => {
    document.getElementById(id).classList.toggle("hidden", id !== subId);
  });
}

// =========================================================================
// TAHAP 1: AUTENTIKASI OTOMATIS (SKIP KE TAHAP 2 JIKA SUDAH LOGIN)
// =========================================================================
startRealTimeClock();

document.getElementById("btnQrGoogleLogin").addEventListener("click", async () => {
  const btn = document.getElementById("btnQrGoogleLogin");
  const msg = document.getElementById("qrAuthMsg");
  btn.disabled = true;
  msg.style.color = "#0f766e";
  msg.textContent = "Membuka akun Google...";
  try {
    await signInWithPopup(auth, provider);
    msg.textContent = "";
  } catch (err) {
    const code = err?.code || "";
    if (
      code === "auth/popup-blocked" ||
      code === "auth/popup-closed-by-user" ||
      code === "auth/cancelled-popup-request"
    ) {
      try {
        await signInWithRedirect(auth, provider);
        return;
      } catch (rErr) {
        msg.style.color = "#b91c1c";
        msg.textContent = "Gagal login: " + (rErr.code || rErr.message);
      }
    } else {
      msg.style.color = "#b91c1c";
      msg.textContent = "Gagal login: " + (code || err.message);
    }
  } finally {
    btn.disabled = false;
  }
});

async function handleAuthUser(user) {
  if (!user) {
    if (unsubTodayAtt) {
      unsubTodayAtt();
      unsubTodayAtt = null;
    }
    currentUser = null;
    currentProfile = null;
    isSpvUser = false;
    accountReady = false;
    queuedPhotos = [];
    pendingSubmitSnapshot = [];
    draftRestoreDone = false;
    restoredDraftNoticeCount = 0;
    try {
      localStorage.removeItem("wdh_user_role");
      sessionStorage.removeItem("wdh_user_role");
    } catch (_) {}
    document.getElementById("btnEditBioQuick").classList.add("hidden");
    syncLaporSettingControls();
    showStep1SubView("step1Login");
    return;
  }

  currentUser = user;
  await loadSystemConfig();
  getTimemarkLogos();

  const emailLower = (user.email || "").toLowerCase().trim();
  isSpvUser = DEFAULT_SPV_EMAILS.includes(emailLower) || systemConfig.spvEmails.includes(emailLower);
  try {
    const roleVal = isSpvUser ? "spv" : "staff";
    localStorage.setItem("wdh_user_role", roleVal);
    sessionStorage.setItem("wdh_user_role", roleVal);
  } catch (_) {}
  syncLaporSettingControls();

  const userRef = doc(db, "users", user.uid);
  const snap = await getDoc(userRef);

  if (!snap.exists()) {
    accountReady = false;
    openBiodataForm({
      name: user.displayName || emailLower.split("@")[0] || "",
      shift: isSpvUser ? "Supervisor (SPV)" : "Pagi (06:00 - 14:00)",
      zone: "",
      whatsapp: ""
    });
    return;
  }

  currentProfile = snap.data();
  if (!isSpvUser && currentProfile.shift === "Supervisor (SPV)") {
    currentProfile.shift = "Pagi (06:00 - 14:00)";
    await setDoc(userRef, { shift: "Pagi (06:00 - 14:00)", role: "staff" }, { merge: true });
  }

  if (!currentProfile.name || !String(currentProfile.name).trim()) {
    accountReady = false;
    openBiodataForm(currentProfile);
    return;
  }

  await completeStep1AndJumpToStep2();
}

async function initAuthAndListen() {
  try {
    await getRedirectResult(auth);
  } catch (_) {}

  if (typeof auth.authStateReady === "function") {
    try { await auth.authStateReady(); } catch (_) {}
  }

  // Fallback jika sesi lama tersimpan oleh browserLocalPersistence (localStorage)
  if (!auth.currentUser) {
    try {
      const legacyKey = `firebase:authUser:${FIREBASE_CONFIG.apiKey}:[DEFAULT]`;
      if (localStorage.getItem(legacyKey)) {
        await setPersistence(auth, browserLocalPersistence);
        if (typeof auth.authStateReady === "function") {
          await auth.authStateReady();
        }
      }
    } catch (_) {}
  }

  onAuthStateChanged(auth, handleAuthUser);
}

initAuthAndListen();

async function loadSystemConfig() {
  try {
    const snap = await getDoc(doc(db, "settings", "general"));
    if (snap.exists()) {
      const data = snap.data();
      if (data.gasUrl) systemConfig.gasUrl = data.gasUrl;
      if (data.driveFolderUrl !== undefined) systemConfig.driveFolderUrl = data.driveFolderUrl;
      if (Array.isArray(data.spvEmails) && data.spvEmails.length) {
        systemConfig.spvEmails = data.spvEmails.map((e) => e.toLowerCase().trim()).filter(Boolean);
      }
    }
  } catch (_) {}
}

function openBiodataForm(prefill) {
  const shiftSel = document.getElementById("bioShiftSelect");
  let spvOpt = shiftSel.querySelector('option[value="Supervisor (SPV)"]');
  if (isSpvUser && !spvOpt) {
    spvOpt = document.createElement("option");
    spvOpt.value = "Supervisor (SPV)";
    spvOpt.textContent = "Supervisor (SPV)";
    shiftSel.appendChild(spvOpt);
  } else if (!isSpvUser && spvOpt) {
    spvOpt.remove();
  }

  document.getElementById("bioNameInput").value = prefill.name || "";
  document.getElementById("bioShiftSelect").value = prefill.shift || "Pagi (06:00 - 14:00)";
  document.getElementById("bioZoneInput").value = prefill.zone || "";
  document.getElementById("bioWaInput").value = prefill.whatsapp || "";
  showStep1SubView("step1Biodata");
}

document.getElementById("btnSaveBiodata").addEventListener("click", async () => {
  const name = document.getElementById("bioNameInput").value.trim();
  if (!name) {
    alert("Nama personil wajib diisi.");
    return;
  }
  const btn = document.getElementById("btnSaveBiodata");
  btn.disabled = true;
  btn.textContent = "⏳ Menyimpan biodata...";

  try {
    let shift = document.getElementById("bioShiftSelect").value;
    if (!isSpvUser && shift === "Supervisor (SPV)") {
      shift = "Pagi (06:00 - 14:00)";
    }

    const profileData = {
      uid: currentUser.uid,
      name: name,
      email: currentUser.email || "",
      photoUrl: currentProfile?.photoUrl || currentUser.photoURL || "",
      shift: shift,
      zone: document.getElementById("bioZoneInput").value.trim() || "Area Umum",
      whatsapp: document.getElementById("bioWaInput").value.trim(),
      role: isSpvUser ? "spv" : "staff",
      biodataCompleted: true,
      updatedAt: serverTimestamp()
    };

    await setDoc(doc(db, "users", currentUser.uid), profileData, { merge: true });
    currentProfile = { ...currentProfile, ...profileData };
    completeStep1AndJumpToStep2();
  } catch (err) {
    alert("Gagal menyimpan biodata: " + (err.code || err.message));
  } finally {
    btn.disabled = false;
    btn.textContent = "Simpan Biodata & Lanjut ke Tahap 2 →";
  }
});

async function completeStep1AndJumpToStep2() {
  accountReady = true;

  const userPill = document.getElementById("btnEditBioQuick");
  userPill.classList.remove("hidden");
  const avatarEl = document.getElementById("qrUserAvatar");
  const fb = getFallbackAvatar(currentProfile.name);
  avatarEl.onerror = () => {
    avatarEl.src = fb;
  };
  avatarEl.src = currentProfile.photoUrl || currentUser.photoURL || fb;
  document.getElementById("qrUserName").textContent = currentProfile.name;

  if (qrPresetArea) {
    document.getElementById("qrLockedAreaText").textContent = `📍 ${qrPresetArea}`;
    document.getElementById("qrAreaInput").value = qrPresetArea;
    document.getElementById("qrLockedAreaBox").classList.remove("hidden");
    document.getElementById("qrManualAreaBox").classList.add("hidden");
  } else {
    document.getElementById("qrLockedAreaBox").classList.add("hidden");
    document.getElementById("qrManualAreaBox").classList.remove("hidden");
  }

  if (!draftRestoreDone) {
    await restoreDraftForCurrentUser();
  }
  syncLaporSettingControls();
  listenTodayAttendanceMini();
  if (isStep2HiddenMode()) {
    if (!document.getElementById("qrAreaInput").value.trim()) {
      document.getElementById("qrAreaInput").value = getEffectiveAreaValue();
    }
    goToStep(3);
  } else {
    goToStep(2);
  }
}

document.getElementById("btnEditBioQuick").addEventListener("click", () => {
  if (currentProfile) openBiodataForm(currentProfile);
});

// =========================================================================
// V53: SINKRONISASI SETTING SISTEM (SPV, GDRIVE, EDIT PROFIL, LOGOUT)
// =========================================================================
function syncLaporSettingControls() {
  const btnGdrive = document.getElementById("btnSettingGdrive");
  const btnAuth = document.getElementById("btnSettingAuth");
  const loggedIn = Boolean(currentUser);

  if (btnGdrive) {
    const allowSpv = loggedIn && isSpvUser;
    btnGdrive.classList.toggle("hidden", !allowSpv);
    btnGdrive.setAttribute("aria-hidden", String(!allowSpv));
  }

  if (btnAuth) {
    const labelSpan = btnAuth.querySelector("span") || btnAuth;
    if (loggedIn) {
      labelSpan.textContent = "Keluar Akun";
      btnAuth.classList.add("danger");
    } else {
      labelSpan.textContent = "Login / Masuk Akun";
      btnAuth.classList.remove("danger");
    }
  }
}

(function bindLaporSettingControls() {
  const btnGdrive = document.getElementById("btnSettingGdrive");
  const btnEditProfil = document.getElementById("btnSettingEditProfil");
  const btnAuth = document.getElementById("btnSettingAuth");

  const closeDropdown = () => {
    if (typeof window.__wdhCloseSettingDropdown === "function") {
      window.__wdhCloseSettingDropdown();
    }
  };
  const openInfo = (title, html) => {
    if (typeof window.__wdhOpenInfoModal === "function") {
      window.__wdhOpenInfoModal(title, html);
    } else {
      alert(title);
    }
  };

  if (btnGdrive) {
    btnGdrive.addEventListener("click", () => {
      closeDropdown();
      if (!currentUser || !isSpvUser) return;
      const gasOk = Boolean(systemConfig.gasUrl && systemConfig.gasUrl.trim());
      const folderOk = Boolean(systemConfig.driveFolderUrl && systemConfig.driveFolderUrl.trim());
      const statusHtml =
        `<p>Pengaturan koneksi Google Drive &amp; GAS khusus akun <strong>SPV</strong>.</p>` +
        `<p style="margin:6px 0;">URL Apps Script (GAS): <strong>${gasOk ? "Terpasang" : "Belum diatur"}</strong><br>` +
        `Folder Tujuan Drive: <strong>${folderOk ? "Terpasang" : "Belum diatur"}</strong></p>` +
        `<div style="margin-top:12px;">` +
        `<a href="index.html?view=viewSettings" style="display:inline-flex;align-items:center;justify-content:center;width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;background:#0f766e;color:#ffffff;font-weight:800;font-size:0.86rem;text-decoration:none;">Buka Pengaturan GDrive &rarr;</a>` +
        `</div>`;
      openInfo("Integrasi GDrive", statusHtml);
    });
  }

  if (btnEditProfil) {
    btnEditProfil.addEventListener("click", () => {
      closeDropdown();
      if (!currentUser) {
        openInfo(
          "Edit Profil",
          "<p>Silakan masuk dengan akun Google terlebih dahulu untuk mengubah profil Anda.</p>"
        );
        return;
      }
      if (currentProfile) {
        openBiodataForm(currentProfile);
      } else {
        openBiodataForm({
          name: currentUser.displayName || (currentUser.email || "").split("@")[0] || "",
          shift: isSpvUser ? "Supervisor (SPV)" : "Pagi (06:00 - 14:00)",
          zone: "",
          whatsapp: ""
        });
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  if (btnAuth) {
    btnAuth.addEventListener("click", async () => {
      closeDropdown();
      if (!currentUser) {
        showStep1SubView("step1Login");
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      const acctLabel = currentProfile?.name || currentUser.email || "akun ini";
      const extraWarn =
        queuedPhotos.length > 0 && !isSuccessScreenVisible
          ? `\n\nAda ${queuedPhotos.length} foto yang belum dikirim (draft lokal tetap tersimpan untuk akun Anda).`
          : "";
      if (!confirm(`Keluar dari ${acctLabel}?${extraWarn}`)) return;

      btnAuth.disabled = true;
      try {
        if (unsubTodayAtt) {
          unsubTodayAtt();
          unsubTodayAtt = null;
        }
        try {
          localStorage.removeItem("wdh_user_role");
          sessionStorage.removeItem("wdh_user_role");
        } catch (_) {}
        await signOut(auth);
      } catch (err) {
        alert("Gagal keluar akun: " + (err?.code || err?.message || err));
      } finally {
        btnAuth.disabled = false;
      }
    });
  }

  syncLaporSettingControls();
})();

// =========================================================================
// REAL-TIME CLOCK & ABSEN MASUK MINI
// =========================================================================
function startRealTimeClock() {
  const update = () => {
    const now = new Date();
    document.getElementById("qrLiveClock").textContent = formatLiveFullWIB(now);
    const active = getCurrentActiveSession(now);
    const shortName = active.label.split("—")[0].trim();
    document.getElementById("qrActiveSessionBadge").textContent = shortName;
  };
  update();
  if (clockInterval) clearInterval(clockInterval);
  clockInterval = setInterval(update, 1000);
}

function listenTodayAttendanceMini() {
  if (unsubTodayAtt) unsubTodayAtt();
  const todayKey = getTodayKey();
  const attRef = doc(db, "attendance", `${todayKey}_${currentUser.uid}`);
  unsubTodayAtt = onSnapshot(attRef, (snap) => {
    document.getElementById("qrAttReminder").classList.toggle("hidden", snap.exists());
  });
}

document.getElementById("btnQrQuickClockIn").addEventListener("click", async () => {
  const btn = document.getElementById("btnQrQuickClockIn");
  btn.disabled = true;
  btn.textContent = "⏳...";
  try {
    const now = new Date();
    const todayKey = getTodayKey(now);
    await setDoc(doc(db, "attendance", `${todayKey}_${currentUser.uid}`), {
      uid: currentUser.uid,
      name: currentProfile.name,
      dateKey: todayKey,
      clockInTime: formatTimeWIB(now),
      timestamp: serverTimestamp()
    });
  } catch (err) {
    alert("Gagal absen masuk: " + (err.code || err.message));
  } finally {
    btn.disabled = false;
    btn.textContent = "✅ Absen Masuk";
  }
});

// =========================================================================
// TAHAP 2: ISI AREA
// =========================================================================
document.getElementById("btnUnlockArea").addEventListener("click", () => {
  document.getElementById("qrLockedAreaBox").classList.add("hidden");
  document.getElementById("qrManualAreaBox").classList.remove("hidden");
  document.getElementById("qrAreaInput").focus();
});

document.querySelectorAll("#quickAreaChips .area-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll("#quickAreaChips .area-chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    const input = document.getElementById("qrAreaInput");
    input.value = chip.dataset.area + " ";
    input.focus();
  });
});

document.getElementById("btnToStep3").addEventListener("click", () => {
  const area = document.getElementById("qrAreaInput").value.trim();
  if (!area) {
    alert("Isi atau pilih lokasi/area pekerjaan terlebih dahulu.");
    document.getElementById("qrAreaInput").focus();
    return;
  }
  goToStep(3);
});

// =========================================================================
// TAHAP 3: ISI FOTO (WATERMARK + ANTI-DUPLIKAT + STATUS GOOGLE DRIVE)
// =========================================================================
document.getElementById("btnEditAreaFromStep3").addEventListener("click", () => {
  if (isStep2HiddenMode()) {
    focusStep3AreaSelector();
  } else {
    goToStep(2);
  }
});
document.getElementById("btnBackToStep2").addEventListener("click", () => {
  if (isStep2HiddenMode()) {
    if (queuedPhotos.length > 0 && !isSuccessScreenVisible) {
      const leave = confirm(
        `Masih ada ${queuedPhotos.length} foto yang belum di-upload ke Google Drive.\nKembali ke Dasbor sekarang?`
      );
      if (!leave) return;
    }
    window.location.href = "index.html";
  } else {
    goToStep(2);
  }
});

document.getElementById("btnQrCamera").addEventListener("click", () => {
  document.getElementById("qrCameraInput").click();
});

document.getElementById("btnQrGallery").addEventListener("click", () => {
  document.getElementById("qrGalleryInput").click();
});

async function registerPhotoVerification(meta) {
  if (!meta || !meta.verifyCode || !currentUser) return;
  try {
    await setDoc(
      doc(db, "photo_verifications", meta.verifyCode),
      {
        code: meta.verifyCode,
        uid: currentUser.uid,
        personName: meta.personil || currentProfile?.name || "Personil CS",
        dateKey: meta.dateKey || getTodayKey(new Date()),
        timeStr: meta.timeStr || formatTimeWIB(new Date()),
        waktuLabel: meta.waktu || "",
        area: meta.area || "-",
        status: "captured",
        driveUrl: "",
        photoUrl: "",
        sessionLabel: "",
        note: "",
        capturedAt: serverTimestamp()
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("Gagal mencatat kode keaslian otomatis:", err);
  }
}

async function removePhotoVerification(code) {
  if (!code || !currentUser) return;
  try {
    await deleteDoc(doc(db, "photo_verifications", code));
  } catch (_) {}
}

async function handleSelectedFiles(fileList) {
  const files = Array.from(fileList || []).filter((f) => f.type.startsWith("image/"));
  if (!files.length) return;

  const countLabel = document.getElementById("qrPhotoCountLabel");
  countLabel.textContent = `⏳ Memeriksa duplikat & memproses ${files.length} foto...`;

  const now = new Date();
  const areaVal = (document.getElementById("qrAreaInput").value || "").trim() || currentProfile.zone || "Area Umum";
  const waktuLabel = formatTimemarkDateTime(now);
  let skippedDupCount = 0;

  for (const file of files) {
    const fingerprint = await computeFileFingerprint(file);

    // 1. Cek duplikat di antrian saat ini (belum di-upload ke Drive)
    const inQueue = queuedPhotos.find((q) => q.fingerprint === fingerprint);
    if (inQueue) {
      skippedDupCount++;
      alert(
        `⚠️ Foto "${file.name}" sudah ada di daftar antrian (kode: ${inQueue.verifyCode}) dan BELUM Anda upload ke Google Drive.\n\nFoto duplikat dilewati otomatis.`
      );
      continue;
    }

    // 2. Cek apakah sudah pernah di-upload ke Google Drive sebelumnya (3 hari terakhir)
    const prevUpload = findUploadedRecordByHash(fingerprint);
    if (prevUpload) {
      const tglLabel = prevUpload.dateKey ? formatIndoDateFolder(prevUpload.dateKey) : "sebelumnya";
      const allowReupload = confirm(
        `⚠️ FOTO DUPLIKAT TERDETEKSI!\n\n` +
        `Foto "${file.name}" SUDAH pernah Anda upload ke Google Drive:\n` +
        `• Waktu: ${tglLabel}, ${prevUpload.timeStr || "-"} WIB\n` +
        `• Area: ${prevUpload.area || "-"}\n` +
        `• Kode: ${prevUpload.verifyCode || "-"}\n\n` +
        `Tekan "Batal" untuk menghindari duplikat di Google Drive.\n` +
        `Tekan "OK" hanya jika Anda memang ingin upload ulang foto ini.`
      );
      if (!allowReupload) {
        skippedDupCount++;
        continue;
      }
    }

    const authCode = generatePhotoAuthCode(now);
    const timemarkMeta = {
      waktu: waktuLabel,
      personil: currentProfile.name,
      area: areaVal,
      alamat: CAMPUS_ADDRESS,
      verifyCode: authCode
    };
    const compressed = await compressImage(file, 1080, 0.78, timemarkMeta);
    await registerPhotoVerification({
      ...timemarkMeta,
      dateKey: getTodayKey(now),
      timeStr: formatTimeWIB(now)
    });
    queuedPhotos.push({
      name: file.name || `foto_${queuedPhotos.length + 1}.jpg`,
      dataUrl: compressed,
      verifyCode: authCode,
      fingerprint
    });
  }

  renderQueuedPhotos(skippedDupCount);
  restoredDraftNoticeCount = 0;
  await saveDraftToIDB();
}

document.getElementById("qrCameraInput").addEventListener("change", async (e) => {
  await handleSelectedFiles(e.target.files);
  e.target.value = "";
});

document.getElementById("qrGalleryInput").addEventListener("change", async (e) => {
  await handleSelectedFiles(e.target.files);
  e.target.value = "";
});

function renderQueuedPhotos(skippedDupCount = 0) {
  const grid = document.getElementById("qrPhotoPreviewGrid");
  const countLabel = document.getElementById("qrPhotoCountLabel");

  let shareWrap = document.getElementById("qrBatchShareWrap");
  if (!shareWrap && grid && grid.parentNode) {
    shareWrap = document.createElement("div");
    shareWrap.id = "qrBatchShareWrap";
    shareWrap.style.marginTop = "10px";
    grid.parentNode.insertBefore(shareWrap, grid.nextSibling);
  }

  updateDriveStatusBanners();

  if (!queuedPhotos.length) {
    grid.classList.add("hidden");
    grid.innerHTML = "";
    if (shareWrap) {
      shareWrap.classList.add("hidden");
      shareWrap.innerHTML = "";
    }
    countLabel.textContent = skippedDupCount > 0
      ? `ℹ️ ${skippedDupCount} foto duplikat dilewati. Silakan ambil/pilih foto baru.`
      : "Ambil foto kamera, pilih galeri, atau rekam video live dengan watermark otomatis.";
    return;
  }

  const dupInfo = skippedDupCount > 0 ? ` (${skippedDupCount} duplikat dilewati)` : "";
  countLabel.textContent = restoredDraftNoticeCount > 0
    ? `♻️ ${queuedPhotos.length} foto dipulihkan otomatis dari draft lokal${dupInfo} — belum dikirim ke Google Drive.`
    : `✅ ${queuedPhotos.length} foto siap dengan Kode Keaslian${dupInfo} — belum dikirim ke Google Drive.`;
  grid.classList.remove("hidden");
  grid.innerHTML = queuedPhotos
    .map(
      (p, idx) => `
      <div class="photo-thumb-card">
        <img src="${escapeHtml(p.dataUrl)}" data-idx="${idx}" alt="Bukti Laporan ${idx + 1}" title="Ketuk untuk memperbesar" draggable="false" />
        <span class="thumb-drive-pill">Belum Drive</span>
        <span style="position:absolute; left:4px; bottom:4px; background:rgba(15,23,42,0.82); color:#facc15; font-size:9px; font-family:monospace; font-weight:700; padding:1px 5px; border-radius:4px; pointer-events:none;">${escapeHtml(p.verifyCode || "")}</span>
        <button type="button" class="btn-remove-thumb" data-idx="${idx}" title="Hapus foto">&times;</button>
      </div>
    `
    )
    .join("");

  if (shareWrap) {
    shareWrap.classList.remove("hidden");
    const btnText =
      queuedPhotos.length > 1
        ? `📤 Bagikan (${queuedPhotos.length}) ke WA • Belum Upload Drive`
        : "📤 Bagikan ke WA • Belum Upload Drive";
    shareWrap.innerHTML = `
      <button
        type="button"
        id="btnShareQueuedWa"
        style="width:100%; padding:11px 14px; border-radius:12px; border:1px solid #f59e0b; background:#fffbeb; color:#92400e; font-weight:700; font-size:13px; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:8px;"
      >
        ${btnText}
      </button>
    `;
    document.getElementById("btnShareQueuedWa").addEventListener("click", (ev) => {
      const lanjut = confirm(
        `⚠️ ANDA BELUM UPLOAD KE GOOGLE DRIVE!\n\n` +
        `${queuedPhotos.length} foto ini BELUM masuk ke Google Drive & Web Monitoring.\n\n` +
        `• Tekan "Batal" untuk lanjut ke Tahap 3 & upload ke Google Drive terlebih dahulu.\n` +
        `• Tekan "OK" jika tetap ingin membagikan ke WA sekarang (jangan lupa kembali untuk upload ke Google Drive).`
      );
      if (!lanjut) return;

      sharePhotosBatchToWhatsApp(
        queuedPhotos,
        {
          personName: currentProfile?.name,
          area: document.getElementById("qrAreaInput")?.value.trim(),
          timeStr: formatTimeWIB(new Date()),
          uploadedToDrive: false
        },
        ev.currentTarget
      );
    });
  }

  grid.querySelectorAll(".photo-thumb-card img").forEach((imgEl) => {
    imgEl.addEventListener("click", () => {
      openPhotoLightbox(Number(imgEl.dataset.idx));
    });
    imgEl.addEventListener("contextmenu", (e) => {
      e.preventDefault();
    });
  });

  grid.querySelectorAll(".btn-remove-thumb").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const removed = queuedPhotos.splice(Number(btn.dataset.idx), 1)[0];
      if (removed && removed.verifyCode) {
        removePhotoVerification(removed.verifyCode);
      }
      restoredDraftNoticeCount = 0;
      renderQueuedPhotos();
      saveDraftToIDB();
    });
  });
}

document.getElementById("btnToStep4").addEventListener("click", () => {
  if (!queuedPhotos.length) {
    alert("Ambil atau pilih minimal 1 foto bukti laporan terlebih dahulu (atau gunakan tombol Rekam Video Live).");
    return;
  }
  goToStep(4);
});

function drawRoundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawFallbackK3Logo(ctx, cx, cy, radius) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "#16a34a";

  const teeth = 11;
  const outerR = radius * 0.92;
  const innerR = radius * 0.72;
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / teeth - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#16a34a";
  const armW = radius * 0.24;
  const armL = radius * 0.78;
  ctx.fillRect(-armW / 2, -armL / 2, armW, armL);
  ctx.fillRect(-armL / 2, -armW / 2, armL, armW);
  ctx.restore();
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function renderTimemarkOverlay(ctx, canvasW, canvasH, meta) {
  const logos = await getTimemarkLogos();
  const personilText = meta.area ? `${meta.personil} • ${meta.area}` : meta.personil;
  const authCode = meta.verifyCode || "WDH-2026-ASLI";

  // Gunakan renderer tunggal window.WdhWatermark agar foto & video 100% identik
  if (window.WdhWatermark && typeof window.WdhWatermark.draw === "function") {
    window.WdhWatermark.draw(
      ctx,
      canvasW,
      canvasH,
      {
        waktuText: meta.waktu,
        personilText,
        alamatText: meta.alamat || window.WdhWatermark.DEFAULT_ADDRESS || CAMPUS_ADDRESS,
        kodeAsli: authCode
      },
      logos
    );
    return;
  }

  // Fallback jika watermark.js tidak termuat (tema soft maroon-kuning-biru muda identik, tanpa logo kanan atas)
  const u = Math.min(canvasW, canvasH) / 1080;
  ctx.save();
  ctx.textBaseline = "middle";

  // Kanan atas
  const trRight = canvasW - 22 * u;
  ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
  ctx.shadowBlur = 8 * u;
  ctx.shadowOffsetY = 2 * u;
  ctx.textAlign = "right";
  ctx.font = `800 ${32 * u}px sans-serif`;
  const wdhW = ctx.measureText("WDH").width;
  ctx.fillStyle = "#ffffff";
  ctx.fillText("WDH", trRight, 34 * u);
  ctx.fillStyle = "#fde047";
  ctx.fillText("CS-INKES ", trRight - wdhW, 34 * u);
  ctx.font = `700 ${18.5 * u}px sans-serif`;
  ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
  ctx.fillText("100% Asli • Terverifikasi Sistem", trRight, 61 * u);

  // Tepi kanan vertikal
  const vertText = `${authCode}  •  CS-INKES WDH 100% Asli`;
  ctx.save();
  ctx.translate(canvasW - 18 * u, canvasH * 0.45);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.font = `700 ${18.5 * u}px monospace`;
  ctx.lineWidth = 2.6 * u;
  ctx.strokeStyle = "rgba(15, 23, 42, 0.56)";
  ctx.strokeText(vertText, 0, 0);
  ctx.fillStyle = "rgba(255, 255, 255, 0.98)";
  ctx.fillText(vertText, 0, 0);
  ctx.restore();

  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Kartu identitas kiri bawah (skala seragam 1.00x, sinkron dengan watermark.js)
  const targetScale = 1.00;
  const baseCardW = 650;
  const baseCardH = 318;
  const maxScaleW = (canvasW - 64 * u) / (baseCardW * u);
  const maxScaleH = (canvasH * 0.36 - 22 * u) / (baseCardH * u);
  const cardScale = Math.min(targetScale, maxScaleW, Math.max(1.0, maxScaleH));
  const cU = u * cardScale;

  const cardW = baseCardW * cU;
  const headerH = 102 * cU;
  const radius = 20 * cU;
  const cardX = 18 * u;
  const padX = 20 * cU;
  const padTop = 18 * cU;
  const padBottom = 18 * cU;
  const lineH = 28 * cU;
  const rowGap = 10 * cU;
  const labelW = 116 * cU;
  const colonX = cardX + padX + labelW;
  const valX = colonX + 18 * cU;
  const valMaxW = cardX + cardW - valX - 18 * cU;

  ctx.font = `700 ${20 * cU}px sans-serif`;
  const waktuLines = wrapCanvasText(ctx, meta.waktu, valMaxW);
  const personilLines = wrapCanvasText(ctx, personilText, valMaxW);
  const alamatLines = wrapCanvasText(ctx, meta.alamat || CAMPUS_ADDRESS, valMaxW);
  const codePillH = 38 * cU;
  const bodyH =
    padTop +
    waktuLines.length * lineH +
    rowGap +
    personilLines.length * lineH +
    rowGap +
    alamatLines.length * lineH +
    rowGap +
    codePillH +
    padBottom;
  const cardH = headerH + bodyH;
  const cardY = Math.max(18 * u, canvasH - cardH - 22 * u);
  const bodyY = cardY + headerH;

  ctx.save();
  drawRoundRectPath(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.clip();

  const hdrGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
  hdrGrad.addColorStop(0, "rgba(128, 0, 32, 0.72)");
  hdrGrad.addColorStop(1, "rgba(96, 12, 36, 0.66)");
  ctx.fillStyle = hdrGrad;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  const bodyGrad = ctx.createLinearGradient(cardX, bodyY, cardX, bodyY + bodyH);
  bodyGrad.addColorStop(0, "rgba(186, 230, 253, 0.56)");
  bodyGrad.addColorStop(1, "rgba(224, 242, 254, 0.48)");
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(cardX, bodyY, cardW, bodyH);

  ctx.fillStyle = "rgba(253, 224, 71, 0.78)";
  ctx.fillRect(cardX, bodyY - 1.5 * cU, cardW, 2.8 * cU);
  ctx.restore();

  drawRoundRectPath(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.strokeStyle = "rgba(253, 224, 71, 0.78)";
  ctx.lineWidth = 2.4 * cU;
  ctx.stroke();

  const drawLogoCircle = (img, cx, cy, r, fallbackFn) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
    ctx.fill();
    ctx.strokeStyle = "rgba(253, 224, 71, 0.55)";
    ctx.lineWidth = 1.8 * cU;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    if (img) {
      const box = (r - r * 0.12) * 2;
      const ratio = Math.min(box / img.width, box / img.height);
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    } else if (fallbackFn) {
      fallbackFn(cx, cy, r);
    }
    ctx.restore();
  };

  drawLogoCircle(logos.logoLeft || logos.inkes, cardX + 54 * cU, cardY + headerH / 2, 33 * cU, null);
  drawLogoCircle(logos.logoK3 || logos.k3, cardX + cardW - 54 * cU, cardY + headerH / 2, 33 * cU, (cx, cy, r) =>
    drawFallbackK3Logo(ctx, cx, cy, r * 0.85)
  );

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${28.5 * cU}px sans-serif`;
  ctx.fillText("InKes WDH", cardX + cardW / 2, cardY + headerH * 0.41);
  ctx.fillStyle = "#fde047";
  ctx.font = `700 ${15.5 * cU}px sans-serif`;
  ctx.fillText("LAPORAN CS-INKES", cardX + cardW / 2, cardY + headerH * 0.71);

  ctx.textAlign = "left";
  ctx.font = `700 ${20 * cU}px sans-serif`;
  let curY = bodyY + padTop + lineH / 2;
  const rows = [
    ["Waktu", waktuLines],
    ["Personil", personilLines],
    ["Alamat", alamatLines]
  ];
  rows.forEach(([lbl, lns]) => {
    ctx.fillStyle = "#0f172a";
    ctx.fillText(lbl, cardX + padX, curY);
    ctx.fillText(":", colonX, curY);
    lns.forEach((ln, idx) => ctx.fillText(ln, valX, curY + idx * lineH));
    curY += lns.length * lineH + rowGap;
    ctx.fillStyle = "rgba(15, 23, 42, 0.10)";
    ctx.fillRect(cardX + padX, curY - rowGap / 2 - 0.5 * cU, cardW - padX * 2, 1 * cU);
  });

  const pillCenterY = bodyY + bodyH - padBottom - codePillH / 2;
  ctx.fillStyle = "#0f172a";
  ctx.fillText("Kode Asli", cardX + padX, pillCenterY);
  ctx.fillText(":", colonX, pillCenterY);
  ctx.font = `800 ${20 * cU}px monospace`;
  const pillW = Math.min(valMaxW + 8 * cU, ctx.measureText(authCode).width + 22 * cU);
  drawRoundRectPath(ctx, valX - 4 * cU, pillCenterY - codePillH / 2, pillW, codePillH, 8 * cU);
  ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
  ctx.fill();
  ctx.strokeStyle = "rgba(253, 224, 71, 0.55)";
  ctx.lineWidth = 1.5 * cU;
  ctx.stroke();
  ctx.fillStyle = "#0f172a";
  ctx.fillText(authCode, valX + 7 * cU, pillCenterY);
  ctx.restore();
}

function compressImage(file, maxWidth, quality, timemarkMeta) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = async () => {
        try {
          let w = img.width;
          let h = img.height;
          if (w > maxWidth) {
            h = Math.round((h * maxWidth) / w);
            w = maxWidth;
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);

          if (timemarkMeta && typeof timemarkMeta === "object") {
            await renderTimemarkOverlay(ctx, w, h, timemarkMeta);
          }

          resolve(canvas.toDataURL("image/jpeg", quality));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// =========================================================================
// TAHAP 4: KETERANGAN & BACKGROUND UPLOAD (BISA MINIMIZE / HOME)
// =========================================================================
document.getElementById("btnEditPhotoFromStep4").addEventListener("click", () => goToStep(3));
document.getElementById("btnBackToStep3").addEventListener("click", () => goToStep(3));

function renderTemplateChips() {
  const listEl = document.getElementById("qrTemplateList");
  listEl.innerHTML = QUICK_TEMPLATES.map((text, idx) => {
    const active = selectedTemplates.has(text);
    return `
      <button type="button" class="tpl-chip ${active ? "selected" : ""}" data-idx="${idx}">
        <span class="chk-dot">✓</span>
        <span>${escapeHtml(text)}</span>
      </button>
    `;
  }).join("");

  listEl.querySelectorAll(".tpl-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const text = QUICK_TEMPLATES[Number(btn.dataset.idx)];
      if (selectedTemplates.has(text)) {
        selectedTemplates.delete(text);
      } else {
        selectedTemplates.add(text);
      }
      renderTemplateChips();
      saveDraftToIDB();
    });
  });
}

async function requestNotificationPermissionSafely() {
  try {
    if ("Notification" in window && Notification.permission === "default") {
      await Notification.requestPermission();
    }
  } catch (_) {}
}

async function acquireWakeLock() {
  try {
    if ("wakeLock" in navigator) {
      wakeLockSentinel = await navigator.wakeLock.request("screen");
    }
  } catch (_) {}
}

function releaseWakeLock() {
  try {
    if (wakeLockSentinel) {
      wakeLockSentinel.release();
      wakeLockSentinel = null;
    }
  } catch (_) {}
}

function updateProgressUI(percent, statusText) {
  const pct = Math.max(0, Math.min(100, Math.round(percent || 0)));
  document.getElementById("uploadProgressFill").style.width = `${pct}%`;
  document.getElementById("uploadPercentLabel").textContent = `${pct}%`;
  if (statusText) {
    document.getElementById("uploadProgressText").textContent = statusText;
  }
}

function showUploadSuccess(summary) {
  hideAllCards();
  isUploadingNow = false;
  isSuccessScreenVisible = true;

  const btnSubmit = document.getElementById("btnQrSubmit");
  if (btnSubmit) btnSubmit.disabled = false;

  // Tandai seluruh tahap menjadi centang hijau ✓
  for (let s = 1; s <= 4; s++) {
    const pill = document.getElementById(`pillStep${s}`);
    const numEl = document.getElementById(`numStep${s}`);
    pill.classList.remove("active");
    pill.classList.add("done");
    numEl.textContent = "✓";
  }

  const uploadedToDrive = summary.driveUploaded !== undefined
    ? Boolean(summary.driveUploaded)
    : isDriveUploadConfigured();

  const sourceBatch = pendingSubmitSnapshot.length
    ? [...pendingSubmitSnapshot]
    : [...queuedPhotos];

  const todayKey = summary.dateKey || getTodayKey(new Date());
  const timeStr = summary.timeStr || formatTimeWIB(new Date());
  const area = summary.area || "-";
  const photoCount = summary.photoCount || sourceBatch.length;

  if (sourceBatch.length) {
    lastSubmittedReport = {
      photos: [...sourceBatch],
      personName: summary.personName || currentProfile?.name || "Personil CS",
      area,
      timeStr,
      dateFolder: summary.dateFolder || formatIndoDateFolder(todayKey),
      note: summary.note || "-",
      uploadedToDrive
    };

    // Catat sidik jari foto yang sudah berhasil di-upload ke Google Drive (anti-duplikat)
    if (uploadedToDrive) {
      const nowTs = Date.now();
      saveUploadedHistoryEntries(
        sourceBatch
          .filter((p) => p && p.fingerprint)
          .map((p) => ({
            hash: p.fingerprint,
            name: p.name || "",
            verifyCode: p.verifyCode || "",
            dateKey: todayKey,
            timeStr,
            area,
            ts: nowTs
          }))
      );
      lastUploadSummaryNote = `${photoCount} foto area ${area} pukul ${timeStr} WIB sudah tersimpan di Google Drive.`;
    } else {
      lastUploadSummaryNote = "";
    }

    sourceBatch.forEach((p) => {
      if (p.verifyCode) {
        setDoc(
          doc(db, "photo_verifications", p.verifyCode),
          {
            status: "archived",
            area,
            note: summary.note || "-",
            archivedAt: serverTimestamp()
          },
          { merge: true }
        ).catch(() => {});
      }
    });
  }

  // Kosongkan antrian agar mengetuk Tahap 2 (Foto/Video) tidak memunculkan foto lama lagi (mencegah duplikat)
  queuedPhotos = [];
  pendingSubmitSnapshot = [];
  selectedTemplates.clear();
  document.getElementById("qrOptionalNote").value = "";
  clearDraftFromIDB();
  renderQueuedPhotos();

  // Atur banner status Google Drive di layar sukses
  const successDriveBanner = document.getElementById("qrSuccessDriveBanner");
  const successDriveIcon = document.getElementById("qrSuccessDriveIcon");
  const successDriveTitle = document.getElementById("qrSuccessDriveTitle");
  const successDriveDesc = document.getElementById("qrSuccessDriveDesc");

  if (successDriveBanner) {
    successDriveBanner.classList.remove("pending", "warning", "done");
    if (uploadedToDrive) {
      successDriveBanner.classList.add("done");
      successDriveIcon.textContent = "✅";
      successDriveTitle.textContent = "Anda SUDAH upload ke Google Drive!";
      successDriveDesc.textContent = `${photoCount} foto sudah aman tersimpan di Google Drive & Web Monitoring. Jangan upload ulang foto yang sama agar tidak duplikat.`;
    } else {
      successDriveBanner.classList.add("warning");
      successDriveIcon.textContent = "⚠️";
      successDriveTitle.textContent = "Anda BELUM upload ke Google Drive!";
      successDriveDesc.textContent = "Laporan tersimpan di Web Monitoring, tetapi file belum masuk folder Google Drive (pastikan Link Folder Drive sudah diatur SPV).";
    }
  }

  const hasPhotos = lastSubmittedReport && lastSubmittedReport.photos.length > 0;
  const shareBtnHtml = hasPhotos
    ? `<div style="margin-top:12px;">
        <button
          type="button"
          id="btnShareSuccessWa"
          style="width:100%; padding:11px 14px; border-radius:12px; border:1px solid #16a34a; background:#16a34a; color:#ffffff; font-weight:700; font-size:13.5px; cursor:pointer;"
        >
          📤 Bagikan ${lastSubmittedReport.photos.length > 1 ? `Semua Foto (${lastSubmittedReport.photos.length})` : "Foto"} ke WhatsApp
        </button>
      </div>`
    : "";

  const dateFolderLabel = summary.dateFolder || formatIndoDateFolder(todayKey);
  document.getElementById("qrSuccessCard").classList.remove("hidden");
  document.getElementById("qrSuccessSummary").innerHTML =
    `<b>${escapeHtml(summary.personName || currentProfile?.name || "Personil")}</b> • ${escapeHtml(area)}<br>` +
    `${photoCount} foto terkirim pada <b>${escapeHtml(timeStr)} WIB</b><br>` +
    `<span style="color:#64748b; font-size:0.78rem;">${escapeHtml(dateFolderLabel)}</span><br>` +
    `<span style="color:#0f766e; font-weight:600;">${escapeHtml(summary.note || "-")}</span>` +
    shareBtnHtml;

  const btnShareSuccess = document.getElementById("btnShareSuccessWa");
  if (btnShareSuccess && hasPhotos) {
    btnShareSuccess.addEventListener("click", (ev) => {
      sharePhotosBatchToWhatsApp(
        lastSubmittedReport.photos,
        {
          personName: lastSubmittedReport.personName,
          area: lastSubmittedReport.area,
          timeStr: lastSubmittedReport.timeStr,
          uploadedToDrive: lastSubmittedReport.uploadedToDrive
        },
        ev.currentTarget
      );
    });
  }
}

document.getElementById("btnQrSubmit").addEventListener("click", async () => {
  if (isUploadingNow) return;
  if (isSuccessScreenVisible) {
    alert("✅ Anda SUDAH upload laporan ini ke Google Drive! Tidak perlu kirim ulang.");
    return;
  }

  const area = document.getElementById("qrAreaInput").value.trim();
  const optionalNote = document.getElementById("qrOptionalNote").value.trim();
  const chosenTemplates = Array.from(selectedTemplates);

  if (!area) {
    if (isStep2HiddenMode()) {
      goToStep(3);
      focusStep3AreaSelector();
    } else {
      goToStep(2);
    }
    return;
  }
  if (!queuedPhotos.length) {
    alert("Belum ada foto baru untuk di-upload ke Google Drive.");
    goToStep(3);
    return;
  }
  if (!chosenTemplates.length && !optionalNote) {
    alert("Klik minimal 1 template keterangan pekerjaan (atau isi keterangan tambahan).");
    return;
  }

  isUploadingNow = true;
  const btnSubmit = document.getElementById("btnQrSubmit");
  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.innerHTML = '<span class="btn-spin-inline" aria-hidden="true"></span>Mengupload ke Drive...';
  }

  await requestNotificationPermissionSafely();
  await acquireWakeLock();

  const now = new Date();
  const todayKey = getTodayKey(now);
  const timeStr = formatTimeWIB(now);
  const activeSession = getCurrentActiveSession(now);
  const dateFolder = formatIndoDateFolder(todayKey);
  const combinedNote = optionalNote ? optionalNote : chosenTemplates.join(" • ");
  const verifyCodes = queuedPhotos.map((p) => p.verifyCode || generatePhotoAuthCode(now));

  // Simpan snapshot antrian agar pencatatan SHA-256 & share WA tetap aman saat SW selesai
  pendingSubmitSnapshot = queuedPhotos.map((p) => ({ ...p }));

  hideAllCards();
  document.getElementById("uploadProgressCard").classList.remove("hidden");
  updateProgressUI(5, `Memulai unggahan ${queuedPhotos.length} foto ke Google Drive...`);

  if ("serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.active) {
        const idToken = await currentUser.getIdToken();
        activeJobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

        reg.active.postMessage({
          type: "START_QR_UPLOAD",
          jobId: activeJobId,
          payload: {
            idToken,
            gasUrl: systemConfig.gasUrl,
            driveFolderUrl: systemConfig.driveFolderUrl,
            monthFolder: getMonthFolderLabel(todayKey),
            dateFolder,
            personName: currentProfile.name,
            uid: currentUser.uid,
            todayKey,
            timeStr,
            sessionId: activeSession.id,
            sessionLabel: activeSession.label,
            area,
            tasks: chosenTemplates.length ? chosenTemplates : [optionalNote],
            note: combinedNote,
            verifyCodes,
            photos: queuedPhotos
          }
        });
        return;
      }
    } catch (_) {}
  }

  try {
    const uploadedPhotos = [];
    const totalSteps = queuedPhotos.length + 1;

    for (let i = 0; i < queuedPhotos.length; i++) {
      const item = queuedPhotos[i];
      const code = verifyCodes[i];
      const pct = Math.round((i / totalSteps) * 100);
      updateProgressUI(pct, `Mengunggah foto ${i + 1} dari ${queuedPhotos.length} ke Google Drive...`);

      let finalUrl = item.dataUrl;
      let driveUrl = "";

      if (isDriveUploadConfigured()) {
        const suffix = queuedPhotos.length > 1 ? `_${i + 1}` : "";
        const safeFileName = `${timeStr.replace(":", "-")}_${currentProfile.name}_${area}${suffix}.jpg`;

        const res = await fetch(systemConfig.gasUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            parentFolderUrl: systemConfig.driveFolderUrl,
            monthFolder: getMonthFolderLabel(todayKey),
            dateFolder,
            personName: currentProfile.name,
            fileName: safeFileName,
            mimeType: "image/jpeg",
            base64Data: item.dataUrl
          })
        });

        const rawText = await res.text();
        const result = JSON.parse(rawText);
        if (result.status === "success") {
          driveUrl = result.driveUrl || "";
          if (result.imageUrl) finalUrl = result.imageUrl;
        } else {
          throw new Error(result.message || "Gagal mengunggah foto ke Google Drive.");
        }
      }

      uploadedPhotos.push({
        photoUrl: finalUrl,
        driveUrl,
        fileName: item.name,
        verifyCode: code
      });
    }

    updateProgressUI(90, "Menyimpan data laporan ke Web Monitoring...");
    await addDoc(collection(db, "reports"), {
      uid: currentUser.uid,
      personName: currentProfile.name,
      dateKey: todayKey,
      timeStr,
      sessionId: activeSession.id,
      sessionLabel: activeSession.label,
      area,
      tasks: chosenTemplates.length ? chosenTemplates : [optionalNote],
      note: combinedNote,
      photoUrl: uploadedPhotos[0]?.photoUrl || "",
      photos: uploadedPhotos,
      verifyCodes,
      driveUrl: uploadedPhotos[0]?.driveUrl || "",
      source: "qr-scan",
      createdAt: serverTimestamp()
    });

    for (const up of uploadedPhotos) {
      if (up.verifyCode) {
        setDoc(
          doc(db, "photo_verifications", up.verifyCode),
          {
            status: "archived",
            area,
            sessionLabel: activeSession.label,
            note: combinedNote,
            driveUrl: up.driveUrl || "",
            photoUrl: up.photoUrl || "",
            archivedAt: serverTimestamp()
          },
          { merge: true }
        ).catch(() => {});
      }
    }

    const driveUploadedAll = isDriveUploadConfigured() && uploadedPhotos.every((p) => Boolean(p.driveUrl));

    releaseWakeLock();
    showUploadSuccess({
      personName: currentProfile.name,
      area,
      photoCount: uploadedPhotos.length,
      dateKey: todayKey,
      timeStr,
      dateFolder,
      note: combinedNote,
      driveUploaded: driveUploadedAll
    });
  } catch (err) {
    isUploadingNow = false;
    pendingSubmitSnapshot = [];
    if (btnSubmit) btnSubmit.disabled = false;
    releaseWakeLock();
    goToStep(4);
    const statusEl = document.getElementById("qrSubmitStatus");
    statusEl.style.color = "#b91c1c";
    statusEl.textContent = "❌ Belum masuk Google Drive — Gagal mengirim: " + (err.code || err.message || err);
  }
});

document.getElementById("btnQrSendAnother").addEventListener("click", () => {
  resetForNewReport(isStep2HiddenMode() ? 3 : 2);
});

document.getElementById("btnQrGoWeb").addEventListener("click", () => {
  window.location.href = "index.html";
});


// =========================================================================
// LIGHTBOX PRATINJAU FOTO KLIK 1× (TAP THUMBNAIL UNTUK MEMPERBESAR)
// =========================================================================
let lightboxIndex = -1;
let lbTouchStartX = 0;

function getLightboxEls() {
  return {
    root: document.getElementById("qrPhotoLightbox"),
    img: document.getElementById("lbImage"),
    counter: document.getElementById("lbCounter"),
    code: document.getElementById("lbCodeBadge"),
    caption: document.getElementById("lbCaption"),
    prev: document.getElementById("lbPrevBtn"),
    next: document.getElementById("lbNextBtn"),
    close: document.getElementById("lbCloseBtn")
  };
}

function renderPhotoLightbox() {
  const lb = getLightboxEls();
  if (!lb.root || !lb.img) return;
  if (!queuedPhotos.length || lightboxIndex < 0 || lightboxIndex >= queuedPhotos.length) {
    closePhotoLightbox();
    return;
  }
  const item = queuedPhotos[lightboxIndex];
  lb.img.src = item.dataUrl;
  lb.img.alt = `Bukti Laporan ${lightboxIndex + 1}`;
  if (lb.counter) lb.counter.textContent = `${lightboxIndex + 1} / ${queuedPhotos.length}`;
  if (lb.code) lb.code.textContent = item.verifyCode || "-";
  if (lb.caption) {
    lb.caption.textContent =
      queuedPhotos.length > 1 ? "Geser / panah untuk pindah foto" : "Ketuk luar foto untuk tutup";
  }
  const multi = queuedPhotos.length > 1;
  if (lb.prev) lb.prev.classList.toggle("hidden", !multi);
  if (lb.next) lb.next.classList.toggle("hidden", !multi);
}

function openPhotoLightbox(idx) {
  const lb = getLightboxEls();
  if (!lb.root || !queuedPhotos.length) return;
  lightboxIndex = Math.max(0, Math.min(queuedPhotos.length - 1, Number(idx) || 0));
  renderPhotoLightbox();
  lb.root.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closePhotoLightbox() {
  const lb = getLightboxEls();
  lightboxIndex = -1;
  if (lb.root) lb.root.classList.add("hidden");
  if (lb.img) lb.img.src = "";
  document.body.style.overflow = "";
}

function navigatePhotoLightbox(delta) {
  if (lightboxIndex < 0 || queuedPhotos.length < 2) return;
  lightboxIndex = (lightboxIndex + delta + queuedPhotos.length) % queuedPhotos.length;
  renderPhotoLightbox();
}

(function bindPhotoLightboxEvents() {
  const lb = getLightboxEls();
  if (!lb.root) return;

  if (lb.close) lb.close.addEventListener("click", closePhotoLightbox);
  if (lb.prev) {
    lb.prev.addEventListener("click", (e) => {
      e.stopPropagation();
      navigatePhotoLightbox(-1);
    });
  }
  if (lb.next) {
    lb.next.addEventListener("click", (e) => {
      e.stopPropagation();
      navigatePhotoLightbox(1);
    });
  }
  lb.root.addEventListener("click", (e) => {
    if (e.target === lb.root || e.target.id === "lbStage") {
      closePhotoLightbox();
    }
  });
  lb.root.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches && e.touches.length === 1) {
        lbTouchStartX = e.touches[0].clientX;
      }
    },
    { passive: true }
  );
  lb.root.addEventListener(
    "touchend",
    (e) => {
      if (!lbTouchStartX || !e.changedTouches || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - lbTouchStartX;
      lbTouchStartX = 0;
      if (Math.abs(dx) > 50 && queuedPhotos.length > 1) {
        navigatePhotoLightbox(dx < 0 ? 1 : -1);
      }
    },
    { passive: true }
  );

  document.addEventListener("keydown", (e) => {
    if (lightboxIndex < 0) return;
    if (e.key === "Escape") closePhotoLightbox();
    else if (e.key === "ArrowLeft") navigatePhotoLightbox(-1);
    else if (e.key === "ArrowRight") navigatePhotoLightbox(1);
  });
})();


// Sinkron otomatis draft saat area atau keterangan diubah manual
["qrAreaInput", "qrOptionalNote"].forEach((id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener("input", scheduleDraftSave);
  el.addEventListener("change", scheduleDraftSave);
});
