import { drawQrToCanvas } from "./qrcode-gen.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// =========================================================================
// 1. KONFIGURASI FIREBASE (Terhubung ke proyek monitoring-db057)
// =========================================================================
const FIREBASE_CONFIG = window.WDH_FIREBASE_CONFIG;
if (!FIREBASE_CONFIG || !FIREBASE_CONFIG.apiKey) {
  throw new Error("Konfigurasi Firebase belum dimuat (firebase-config.js tidak ditemukan).");
}

const PRIMARY_SPV_EMAIL = "khusnuladim3@gmail.com";
const DEFAULT_SPV_EMAILS = [PRIMARY_SPV_EMAIL];
const LEADER_EMAILS = ["khusnuladim4@gmail.com"];
const EXCLUDED_SPV_EMAILS = ["khusnuladim@gmail.com"];

function sanitizeSpvEmails(list) {
  const cleaned = (Array.isArray(list) ? list : [])
    .map((e) => String(e || "").toLowerCase().trim())
    .filter((e) => e && !EXCLUDED_SPV_EMAILS.includes(e) && !LEADER_EMAILS.includes(e));
  if (!cleaned.includes(PRIMARY_SPV_EMAIL)) {
    cleaned.unshift(PRIMARY_SPV_EMAIL);
  }
  return [...new Set(cleaned)];
}

const CAMPUS_ADDRESS =
  "Jl. Pajajaran No.1, Pamulang Bar., Kec. Pamulang, Kota Tangerang Selatan, Banten 15417";

const VIDEO_CAMERA_APP_URL = "./kamera.html";

// =========================================================================
// 2. DATA JADWAL RUTIN (Panduan Kerja Workday CS In-House)
// =========================================================================
const WORKDAY_SESSIONS = [
  {
    id: "pagi-opening",
    label: "Jadwal Pagi 1 | Opening Routine (06:00 - 08:30)",
    startMin: 6 * 60,
    endMin: 8 * 60 + 30,
    tasks: [
      "Membuka semua pintu akses Lt.1, B1, & B2",
      "Menyalakan lampu koridor",
      "Menyalakan AC kelas Lt.2 s.d. Lt.8",
      "Mengaktifkan lift (melaporkan kondisi lift)",
      "Me-nonaktifkan mesin pompa limbah air di B2 (melaporkan kondisi mesin)",
      "Cleaning area & standby"
    ]
  },
  {
    id: "pagi-lanjutan",
    label: "Jadwal Pagi 2 | Sesi Pagi Lanjutan (09:00 - 11:30)",
    startMin: 9 * 60,
    endMin: 11 * 60 + 30,
    tasks: [
      "Membersihkan tangga & sawang-sawang (tangga Lt.8 & rooftop, tangga Lt.4 s/d B1)",
      "Membersihkan toilet (kloset, urinal, dinding, wastafel, lantai)",
      "Membersihkan lift (sangkar atau pintu lift)",
      "Membersihkan ruangan Dosen",
      "Standby area"
    ]
  },
  {
    id: "siang-rutin",
    label: "Jadwal Siang | Pembersihan & Cek AC (12:30 - 17:00)",
    startMin: 12 * 60 + 30,
    endMin: 17 * 60,
    tasks: [
      "Ambil / kosongkan tong sampah di area kerja",
      "Cek kebersihan area kerja (terutama koridor & toilet)",
      "Membersihkan Ruangan Dosen / lab",
      "Mengecek & mematikan AC yang tidak terpakai",
      "Standby area"
    ]
  },
  {
    id: "malam-sore",
    label: "Jadwal Malam 1 | Cek AC Kelas (18:00 - 19:00)",
    startMin: 18 * 60,
    endMin: 19 * 60,
    tasks: [
      "Mengecek & mematikan semua AC kelas yang sudah tidak terpakai",
      "Standby area"
    ]
  },
  {
    id: "malam-closing",
    label: "Jadwal Malam 2 | Closing Operasional (21:00 - 22:00)",
    startMin: 21 * 60,
    endMin: 22 * 60,
    tasks: [
      "Cek akhir semua lampu & AC Gedung RK & RS",
      "Menonaktifkan semua LIFT",
      "Mengunci semua akses Lt.1, Lt.B1, & B2",
      "Menyalakan mesin Pompa Air Limbah B2",
      "Close operasional"
    ]
  },
  {
    id: "temuan-khusus",
    label: "Laporan Khusus / Temuan Kerusakan Sarpras / Event",
    startMin: -1,
    endMin: -1,
    tasks: [
      "Pengamanan area (pasang tanda lantai licin / amankan komponen)",
      "Dokumentasi kerusakan fasilitas untuk Sarpras",
      "Persiapan / pembersihan area Event / Aula / OSCE"
    ]
  }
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
let isLeaderUser = false;
let systemConfig = {
  gasUrl: "https://script.google.com/macros/s/AKfycbyA7uIBmIYFDGHcXSrTdedwkD107b6e3g9ZvEeiGcdRAk_3L2qmMcSe0Zm25__C1HBb/exec",
  driveFolderUrl: "",
  spvEmails: [...DEFAULT_SPV_EMAILS]
};

let pendingReportAttachments = [];
let pendingProfilePhotoDataUrl = null;
let allUsersMap = {};
let spvAttendanceMap = {};
let spvReportsList = [];
let selectedDetailUid = null;
let lastNotifiedSlotId = "";
let currentZoomScale = 1;
let workspaceInitialized = false;
let swRegistration = null;
let toastTimer = null;
let cachedNotifAssets = null;
let cachedTimemarkLogos = null;

let unsubMyAtt = null;
let unsubMyRep = null;
let latestMyTodayReports = [];
let unsubSpvUsers = null;
let unsubSpvAtt = null;
let unsubSpvRep = null;
let unsubSettingsGeneral = null;

// State Informasi Personil, Himbauan & Panduan Kerja (V61)
let activeInfoTab = "personil";
let infoBoardLoadedFromServer = false;
let infoBoardState = null;
let expandedGuideIds = {};
let infoEditorCtx = null; // { mode: "personil"|"himbauan"|"panduan", id: string|null }
let infoBoardUiBound = false;
// State Notifikasi Real-Time & Konfirmasi Dibaca Himbauan (V63 — Level 1)
let lastAnnouncementSigMap = null;
let ackAnnouncementsMap = {};
let expandedAckIds = {};
let pendingAckQueue = [];
let pendingInfoRoute = null;
let justSavedInfoAt = 0;
let infoAckUiBound = false;

// =========================================================================
// 3. UTILITAS TANGGAL, JAM, SUARA & IKON NOTIFIKASI PROPORSIONAL
// =========================================================================
if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("./sw.js")
    .then((reg) => {
      swRegistration = reg;
    })
    .catch(() => {});
  navigator.serviceWorker.addEventListener("message", (event) => {
    const data = event.data || {};
    if (data.type === "OPEN_INFO_BOARD") {
      const targetTab = data.tab || "himbauan";
      if (!currentUser) {
        pendingInfoRoute = { tab: targetTab, announcementId: data.announcementId || "" };
        return;
      }
      if (typeof switchActiveView === "function") switchActiveView("viewJadwal");
      if (typeof setActiveInfoTab === "function") setActiveInfoTab(targetTab);
      if (typeof renderInfoBoard === "function") renderInfoBoard();
    }
  });
}

function openVideoCameraApp() {
  const areaVal = (document.getElementById("reportAreaInput")?.value || "").trim();
  const qs = new URLSearchParams();
  if (areaVal) qs.set("area", areaVal);
  qs.set("from", "index");
  qs.set("mode", "video");
  window.location.href = `${VIDEO_CAMERA_APP_URL}?${qs.toString()}`;
}

function openQuickPhotoReportApp() {
  const areaVal = (document.getElementById("reportAreaInput")?.value || "").trim();
  const targetUrl = areaVal
    ? `./lapor.html?step=3&direct=foto&area=${encodeURIComponent(areaVal)}`
    : "./lapor.html?step=3&direct=foto";
  window.location.href = targetUrl;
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

  const [logoLeft, logoK3, logoCs] = await Promise.all([
    loadFirstAvailableImage([
      "logo-INKES.webp",
      "logo-INKES.png",
      "logo-INKES.jpg",
      "notif-icon.png",
      "notif-icon.webp",
      "notif-icon.jpg",
      "logo-inkes.webp",
      "logo-inkes.png"
    ]),
    loadFirstAvailableImage([
      "logo-K3.png",
      "logo-K3.webp",
      "logo-K3.jpg",
      "logo-K3.jpeg",
      "logo-K3.svg",
      "logo-k3.png",
      "logo-k3.webp",
      "logo-k3.jpg",
      "logo-k3.jpeg",
      "logo-k3.svg"
    ]),
    loadFirstAvailableImage([
      "logo-CS-INHOUSE.webp",
      "logo-CS-INKES.webp",
      "logo-CS-INHOUSE.png",
      "logo-CS-INKES.png",
      "logo-cs-inhouse.webp",
      "logo-cs-inkes.webp",
      "logo-cs-inhouse.png",
      "logo-cs-inkes.png"
    ])
  ]);

  cachedTimemarkLogos = { logoLeft, logoK3, logoCs };
  return cachedTimemarkLogos;
}

async function getNotificationAssets() {
  if (cachedNotifAssets) return cachedNotifAssets;

  const candidates = [
    "logo-CS-INHOUSE.webp",
    "logo-CS-INKES.webp",
    "logo-CS-INHOUSE.png",
    "logo-CS-INKES.png",
    "notif-icon.png"
  ];

  const logoImg = await loadFirstAvailableImage(candidates);

  if (!logoImg) {
    cachedNotifAssets = { icon: "notif-icon.png", badge: "notif-badge.png" };
    return cachedNotifAssets;
  }

  try {
    const iconSize = 256;
    const iconCanvas = document.createElement("canvas");
    iconCanvas.width = iconSize;
    iconCanvas.height = iconSize;
    const ictx = iconCanvas.getContext("2d");

    ictx.fillStyle = "#ffffff";
    ictx.beginPath();
    ictx.roundRect(0, 0, iconSize, iconSize, 48);
    ictx.fill();

    const maxDraw = 204;
    const scale = Math.min(maxDraw / logoImg.width, maxDraw / logoImg.height);
    const dw = Math.round(logoImg.width * scale);
    const dh = Math.round(logoImg.height * scale);
    const dx = Math.round((iconSize - dw) / 2);
    const dy = Math.round((iconSize - dh) / 2);
    ictx.drawImage(logoImg, dx, dy, dw, dh);
    const squareIconDataUrl = iconCanvas.toDataURL("image/png");

    const badgeSize = 96;
    const badgeCanvas = document.createElement("canvas");
    badgeCanvas.width = badgeSize;
    badgeCanvas.height = badgeSize;
    const bctx = badgeCanvas.getContext("2d");

    const bMax = 80;
    const bScale = Math.min(bMax / logoImg.width, bMax / logoImg.height);
    const bw = Math.round(logoImg.width * bScale);
    const bh = Math.round(logoImg.height * bScale);
    const bx = Math.round((badgeSize - bw) / 2);
    const by = Math.round((badgeSize - bh) / 2);
    bctx.drawImage(logoImg, bx, by, bw, bh);

    const imgData = bctx.getImageData(0, 0, badgeSize, badgeSize);
    const d = imgData.data;

    const bgR = d[0], bgG = d[1], bgB = d[2], bgA = d[3];
    const hasSolidBg = bgA > 200 && bgR > 220 && bgG > 220 && bgB > 220;

    let visiblePixels = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
      if (a < 40) {
        d[i + 3] = 0;
        continue;
      }
      if (hasSolidBg && r > 228 && g > 228 && b > 228) {
        d[i + 3] = 0;
        continue;
      }
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
      d[i + 3] = a;
      visiblePixels++;
    }
    bctx.putImageData(imgData, 0, 0);

    const badgeDataUrl = visiblePixels > 40 ? badgeCanvas.toDataURL("image/png") : "notif-badge.png";
    cachedNotifAssets = { icon: squareIconDataUrl, badge: badgeDataUrl };
    return cachedNotifAssets;
  } catch (_) {
    cachedNotifAssets = { icon: "notif-icon.png", badge: "notif-badge.png" };
    return cachedNotifAssets;
  }
}

function getTodayKey(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatTimeWIB(dateObj = new Date()) {
  const hh = String(dateObj.getHours()).padStart(2, "0");
  const mm = String(dateObj.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatIndoDateFull(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  return `${HARI_INDO[dt.getDay()]}, ${String(d).padStart(2, "0")}-${String(m).padStart(2, "0")}-${y}`;
}

function formatTimemarkDateTime(dateObj = new Date()) {
  const hari = HARI_INDO[dateObj.getDay()];
  const tgl = String(dateObj.getDate()).padStart(2, "0");
  const bln = BULAN_INDO[dateObj.getMonth()];
  const thn = dateObj.getFullYear();
  return `${hari}, ${tgl} ${bln} ${thn} ${formatTimeWIB(dateObj)} WIB`;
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

function getMonthFolderLabel(dateStr) {
  const [y, m] = dateStr.split("-").map(Number);
  return `${BULAN_INDO[m - 1]} ${y}`;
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
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96' viewBox='0 0 96 96'><rect width='96' height='96' rx='48' fill='#0f766e'/><text x='50%' y='54%' dominant-baseline='middle' text-anchor='middle' font-family='sans-serif' font-size='40' font-weight='bold' fill='#ffffff'>${initial}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function getSafeAvatar(url, name) {
  return url && String(url).trim() ? url : getFallbackAvatar(name);
}

function parseJsonSafe(rawText, fallbackMsg) {
  try {
    return JSON.parse(rawText);
  } catch (_) {
    throw new Error(fallbackMsg);
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => resolve(ev.target.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const NOTIF_ENABLED_KEY = "wdh_notif_enabled";
const NOTIF_SOUND_KEY = "wdh_notif_sound";
const NOTIF_SOUND_OPTIONS = {
  chime: {
    label: "Chime Lembut",
    notes: [
      { freq: 523.25, t: 0, dur: 0.28, type: "sine", vol: 0.18 },
      { freq: 659.25, t: 0.14, dur: 0.28, type: "sine", vol: 0.18 },
      { freq: 783.99, t: 0.28, dur: 0.34, type: "sine", vol: 0.2 }
    ]
  },
  bell: {
    label: "Lonceng Kampus",
    notes: [
      { freq: 880, t: 0, dur: 0.52, type: "triangle", vol: 0.18 },
      { freq: 1318.5, t: 0.18, dur: 0.65, type: "sine", vol: 0.15 }
    ]
  },
  pulse: {
    label: "Beep Ganda",
    notes: [
      { freq: 1174.66, t: 0, dur: 0.14, type: "triangle", vol: 0.17 },
      { freq: 1479.98, t: 0.22, dur: 0.18, type: "triangle", vol: 0.18 }
    ]
  },
  radar: {
    label: "Nada Cepat",
    notes: [
      { freq: 659.25, t: 0, dur: 0.1, type: "sine", vol: 0.15 },
      { freq: 783.99, t: 0.11, dur: 0.1, type: "sine", vol: 0.16 },
      { freq: 987.77, t: 0.22, dur: 0.1, type: "sine", vol: 0.17 },
      { freq: 1318.5, t: 0.33, dur: 0.24, type: "sine", vol: 0.19 }
    ]
  },
  silent: {
    label: "Senyap",
    notes: []
  }
};

function isNotifEnabled() {
  try {
    return localStorage.getItem(NOTIF_ENABLED_KEY) !== "0";
  } catch (_) {
    return true;
  }
}

function setNotifEnabled(enabled) {
  try {
    localStorage.setItem(NOTIF_ENABLED_KEY, enabled ? "1" : "0");
  } catch (_) {}
}

function getSelectedNotifSound() {
  try {
    const val = localStorage.getItem(NOTIF_SOUND_KEY) || "chime";
    return Object.prototype.hasOwnProperty.call(NOTIF_SOUND_OPTIONS, val) ? val : "chime";
  } catch (_) {
    return "chime";
  }
}

function setSelectedNotifSound(soundKey) {
  const validKey = Object.prototype.hasOwnProperty.call(NOTIF_SOUND_OPTIONS, soundKey) ? soundKey : "chime";
  try {
    localStorage.setItem(NOTIF_SOUND_KEY, validKey);
  } catch (_) {}
  return validKey;
}

function playReminderChime(force = false, soundOverride = null) {
  if (!force && !isNotifEnabled()) return;
  const soundKey = soundOverride && Object.prototype.hasOwnProperty.call(NOTIF_SOUND_OPTIONS, soundOverride)
    ? soundOverride
    : getSelectedNotifSound();
  const preset = NOTIF_SOUND_OPTIONS[soundKey] || NOTIF_SOUND_OPTIONS.chime;
  if (!preset.notes || preset.notes.length === 0) return;

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    let maxEnd = 0.5;
    preset.notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type || "sine";
      osc.frequency.value = n.freq;
      const start = ctx.currentTime + (n.t || 0);
      const dur = n.dur || 0.25;
      const end = start + dur;
      if ((n.t || 0) + dur > maxEnd) maxEnd = (n.t || 0) + dur;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(n.vol || 0.18, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, end);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(end + 0.03);
    });
    setTimeout(() => {
      try {
        if (ctx.state !== "closed" && typeof ctx.close === "function") {
          ctx.close().catch(() => {});
        }
      } catch (_) {}
    }, Math.ceil((maxEnd + 0.35) * 1000));
  } catch (_) {}
}

function showInAppToast(title, htmlBody, durationMs = 7000) {
  const toast = document.getElementById("inAppToast");
  if (!toast) return;
  document.getElementById("inAppToastTitle").textContent = title;
  document.getElementById("inAppToastBody").innerHTML = htmlBody;
  toast.classList.remove("hidden");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, durationMs);
}

document.getElementById("btnCloseToast").addEventListener("click", () => {
  document.getElementById("inAppToast").classList.add("hidden");
});

async function showSystemNotification(title, body, force = false, options = {}) {
  if (!force && !isNotifEnabled()) return;
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const assets = await getNotificationAssets();
  const opts = options && typeof options === "object" ? options : {};
  const tag = opts.tag || "cs-inhouse-reminder";
  const renotify = opts.renotify !== undefined ? Boolean(opts.renotify) : true;
  const requireInteraction = Boolean(opts.requireInteraction);
  const notifOptions = {
    body: body,
    icon: assets.icon,
    badge: assets.badge,
    tag,
    renotify,
    requireInteraction
  };
  if (opts.data && typeof opts.data === "object") {
    notifOptions.data = opts.data;
  }
  if (opts.silent !== undefined) {
    notifOptions.silent = Boolean(opts.silent);
  }
  try {
    const reg = swRegistration || (await navigator.serviceWorker?.getRegistration());
    if (reg && reg.showNotification) {
      await reg.showNotification(title, notifOptions);
      return;
    }
  } catch (_) {}

  try {
    new Notification(title, {
      body,
      icon: assets.icon,
      badge: assets.badge,
      tag,
      requireInteraction
    });
  } catch (_) {}
}

function updateNotifButtonState() {
  const btn = document.getElementById("btnEnableNotif");
  const enabled = isNotifEnabled();
  const hasPerm = !("Notification" in window) || Notification.permission === "granted";
  const soundKey = getSelectedNotifSound();
  const soundMeta = NOTIF_SOUND_OPTIONS[soundKey] || NOTIF_SOUND_OPTIONS.chime;

  if (btn) {
    btn.classList.toggle("notif-active-btn", enabled && hasPerm);
    btn.classList.toggle("notif-muted-btn", !enabled);
    btn.title = enabled
      ? `Notifikasi Aktif • Suara: ${soundMeta.label} (Ketuk untuk menu)`
      : "Notifikasi Dimatikan (Ketuk untuk menu)";
  }

  const toggleState = document.getElementById("notifToggleState");
  if (toggleState) {
    toggleState.textContent = enabled ? "ON" : "OFF";
    toggleState.classList.toggle("off", !enabled);
  }

  const soundLabel = document.getElementById("notifSoundLabel");
  if (soundLabel) {
    soundLabel.textContent = `Suara: ${soundMeta.label}`;
  }

  document.querySelectorAll(".notif-sound-option").forEach((opt) => {
    opt.classList.toggle("active", opt.dataset.sound === soundKey);
  });
}

// =========================================================================
// GANTI LABEL "BUKTI KERJA" -> "BUKTI LAPORAN" & BAGIKAN MEDIA KE WA
// =========================================================================
window._timelineReportsMap = window._timelineReportsMap || {};

function replaceBuktiKerjaLabelsApp(root = document.body) {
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
  document.addEventListener("DOMContentLoaded", () => replaceBuktiKerjaLabelsApp());
} else {
  replaceBuktiKerjaLabelsApp();
}

function extractGoogleDriveFileId(url) {
  const s = String(url || "");
  let m = s.match(/\/file\/d\/([-\w]+)/);
  if (m) return m[1];
  m = s.match(/[?&]id=([-\w]+)/);
  if (m) return m[1];
  m = s.match(/lh3\.googleusercontent\.com\/d\/([-\w]+)/);
  if (m) return m[1];
  return "";
}

function isVideoMediaEntry(entry, parentItem = null) {
  if (!entry && !parentItem) return false;
  const e = entry || {};
  const p = parentItem || {};
  if (e.kind === "video" || e.mediaType === "video" || e.type === "video") return true;
  if (p.mediaType === "video" || p.type === "video" || Boolean(p.videoUrl)) return true;
  if (/^video\//i.test(e.mimeType || p.mimeType || "")) return true;
  const probe = `${e.fileName || ""} ${e.videoUrl || ""} ${e.photoUrl || ""} ${p.videoUrl || ""}`;
  if (/\.(mp4|webm|mov|mkv|3gp)(\?|$)/i.test(probe)) return true;
  return false;
}

function getVideoPosterSvgDataUrl() {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='220' viewBox='0 0 320 220'>
    <defs>
      <linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>
        <stop offset='0%' stop-color='#0f172a'/>
        <stop offset='100%' stop-color='#134e4a'/>
      </linearGradient>
    </defs>
    <rect width='320' height='220' fill='url(#g)'/>
    <circle cx='160' cy='96' r='30' fill='rgba(255,255,255,0.16)' stroke='#5eead4' stroke-width='2.5'/>
    <polygon points='152,82 152,110 176,96' fill='#ffffff'/>
    <text x='160' y='152' text-anchor='middle' font-family='sans-serif' font-size='14' font-weight='bold' fill='#ffffff'>VIDEO BUKTI LAPORAN</text>
    <text x='160' y='172' text-anchor='middle' font-family='sans-serif' font-size='11' fill='#99f6e4'>Ketuk untuk memutar video</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function buildReportMediaList(item) {
  if (!item || typeof item !== "object") return [];
  const rawList = [];

  if (Array.isArray(item.videos) && item.videos.length) {
    item.videos.forEach((v) => {
      rawList.push({
        ...(typeof v === "string" ? { videoUrl: v } : v),
        kind: "video"
      });
    });
  }

  if (Array.isArray(item.photos) && item.photos.length) {
    item.photos.forEach((p) => {
      rawList.push(typeof p === "string" ? { photoUrl: p } : { ...p });
    });
  }

  if (Array.isArray(item.media) && item.media.length) {
    item.media.forEach((m) => {
      rawList.push(typeof m === "string" ? { photoUrl: m } : { ...m });
    });
  }

  if (!rawList.length) {
    if (isVideoMediaEntry(null, item) && (item.videoUrl || item.driveUrl || item.photoUrl)) {
      rawList.push({
        kind: "video",
        videoUrl: item.videoUrl || item.driveUrl || item.photoUrl,
        driveUrl: item.driveUrl || item.videoUrl || "",
        photoUrl: item.photoUrl || "",
        verifyCode: (item.verifyCodes || [])[0] || item.verifyCode || ""
      });
    } else if (item.photoUrl) {
      rawList.push({
        kind: "image",
        photoUrl: item.photoUrl,
        driveUrl: item.driveUrl || "",
        verifyCode: (item.verifyCodes || [])[0] || item.verifyCode || ""
      });
    }
  }

  return rawList;
}

async function fetchImageUrlAsJpegFile(url, fileName) {
  const candidates = [url];
  const fb = getDriveFallbackUrl(url);
  if (fb && fb !== url) candidates.push(fb);

  for (const candidate of candidates) {
    try {
      const res = await fetch(candidate);
      if (!res.ok) continue;
      const blob = await res.blob();
      if (blob && blob.size > 0) {
        return new File([blob], fileName, { type: blob.type || "image/jpeg" });
      }
    } catch (_) {}
  }
  throw new Error("CORS_OR_NETWORK");
}

async function shareMultipleImagesToWaApp(photoList, metaInfo = {}, triggerBtn = null) {
  const validMedia = (photoList || []).filter((p) => p && (p.dataUrl || p.photoUrl || p.videoUrl || p.driveUrl));
  if (!validMedia.length) {
    alert("Belum ada media yang dapat dibagikan.");
    return;
  }

  const hasVideo = validMedia.some((m) => isVideoMediaEntry(m));
  if (hasVideo) {
    const personName = metaInfo.personName || currentProfile?.name || "Personil CS";
    const area = metaInfo.area || "-";
    const timeStr = metaInfo.timeStr || formatTimeWIB(new Date());
    const lines = validMedia.map((m, idx) => {
      const label = isVideoMediaEntry(m) ? `Video ${idx + 1}` : `Foto ${idx + 1}`;
      const codePart = m.verifyCode ? ` [${m.verifyCode}]` : "";
      const link = m.driveUrl || m.videoUrl || m.photoUrl || "-";
      return `• ${label}${codePart}: ${link}`;
    });
    const waText = encodeURIComponent(
      `*BUKTI LAPORAN VIDEO CS-INKES WDH*\n` +
      `• Personil: ${personName}\n` +
      `• Area: ${area}\n` +
      `• Waktu: ${timeStr} WIB\n` +
      `${lines.join("\n")}`
    );
    window.open(`https://wa.me/?text=${waText}`, "_blank");
    return;
  }

  const origHtml = triggerBtn ? triggerBtn.innerHTML : "";
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.innerHTML = `⏳ Menyiapkan ${validMedia.length} foto...`;
  }

  try {
    const files = [];
    for (let i = 0; i < validMedia.length; i++) {
      const p = validMedia[i];
      const src = p.dataUrl || p.photoUrl;
      const code = p.verifyCode || `FOTO_${i + 1}`;
      const fname = `CS_INKES_${code}.jpg`;
      const f = await fetchImageUrlAsJpegFile(src, fname);
      files.push(f);
    }

    const personName = metaInfo.personName || currentProfile?.name || "Personil CS";
    const area = metaInfo.area || "-";
    const timeStr = metaInfo.timeStr || formatTimeWIB(new Date());
    const caption =
      `*BUKTI LAPORAN CS-INKES WDH*\n` +
      `• Personil: ${personName}\n` +
      `• Area: ${area}\n` +
      `• Waktu: ${timeStr} WIB\n` +
      `• Jumlah Foto: ${files.length} foto`;

    if (navigator.canShare && navigator.canShare({ files })) {
      await navigator.share({
        files,
        title: "Bukti Laporan CS-INKES WDH",
        text: caption
      });
    } else {
      files.forEach((f) => {
        const blobUrl = URL.createObjectURL(f);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = f.name;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          if (a.parentNode) document.body.removeChild(a);
          URL.revokeObjectURL(blobUrl);
        }, 1500);
      });
      alert(
        `${files.length} foto telah diunduh.\nSilakan kirim seluruh foto tersebut sekaligus melalui WhatsApp.`
      );
    }
  } catch (err) {
    if (err && err.name === "AbortError") return;
    if (err && err.message === "CORS_OR_NETWORK") {
      const personName = metaInfo.personName || currentProfile?.name || "Personil CS";
      const area = metaInfo.area || "-";
      const timeStr = metaInfo.timeStr || "-";
      const links = validMedia
        .map((p, idx) => `Foto ${idx + 1}: ${p.driveUrl || p.photoUrl}`)
        .join("\n");
      const waText = encodeURIComponent(
        `*BUKTI LAPORAN CS-INKES WDH*\n• Personil: ${personName}\n• Area: ${area}\n• Waktu: ${timeStr} WIB\n${links}`
      );
      window.open(`https://wa.me/?text=${waText}`, "_blank");
    } else {
      alert("Gagal membagikan media: " + (err.message || err));
    }
  } finally {
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.innerHTML = origHtml;
    }
  }
}

window.shareReportPhotosToWa = (reportId, btnEl) => {
  const item = window._timelineReportsMap[reportId];
  if (!item) return;
  const gallery = buildReportMediaList(item);
  shareMultipleImagesToWaApp(
    gallery,
    {
      personName: item.personName,
      area: item.area,
      timeStr: item.timeStr
    },
    btnEl
  );
};

// =========================================================================
// 4. AUTENTIKASI GOOGLE & PROFIL PERSONIL
// =========================================================================
document.getElementById("btnGoogleLogin").addEventListener("click", async () => {
  const notice = document.getElementById("authNotice");
  const btn = document.getElementById("btnGoogleLogin");
  btn.disabled = true;
  notice.style.color = "#0f766e";
  notice.textContent = "Membuka login Google...";

  try {
    await signInWithPopup(auth, provider);
    notice.textContent = "";
  } catch (err) {
    const code = err?.code || "";
    if (
      code === "auth/popup-blocked" ||
      code === "auth/popup-closed-by-user" ||
      code === "auth/cancelled-popup-request"
    ) {
      notice.textContent = "Mengalihkan ke halaman login Google...";
      try {
        await signInWithRedirect(auth, provider);
        return;
      } catch (redirErr) {
        notice.style.color = "#b91c1c";
        notice.textContent = "Login gagal: " + (redirErr.code || redirErr.message || redirErr);
      }
    } else {
      notice.style.color = "#b91c1c";
      notice.textContent = "Login gagal: " + (code || err.message || err);
    }
  } finally {
    btn.disabled = false;
  }
});

getRedirectResult(auth).catch((err) => {
  const notice = document.getElementById("authNotice");
  if (notice && err) {
    notice.style.color = "#b91c1c";
    notice.textContent = "Gagal memproses login Google: " + (err.code || err.message || err);
  }
});

document.getElementById("btnLogout").addEventListener("click", () => {
  if (unsubMyAtt) unsubMyAtt();
  if (unsubMyRep) unsubMyRep();
  if (unsubSpvUsers) unsubSpvUsers();
  if (unsubSpvAtt) unsubSpvAtt();
  if (unsubSpvRep) unsubSpvRep();
  if (unsubSettingsGeneral) { unsubSettingsGeneral(); unsubSettingsGeneral = null; }
  signOut(auth);
});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    currentUser = null;
    currentProfile = null;
    isSpvUser = false;
    isLeaderUser = false;
    latestMyTodayReports = [];
    if (typeof renderSessionAreaChips === "function") renderSessionAreaChips();
    if (unsubSettingsGeneral) { unsubSettingsGeneral(); unsubSettingsGeneral = null; }
    infoBoardLoadedFromServer = false;
    infoBoardState = null;
    lastAnnouncementSigMap = null;
    ackAnnouncementsMap = {};
    expandedAckIds = {};
    pendingAckQueue = [];
    document.getElementById("infoAckModal")?.classList.add("hidden");
    try {
      localStorage.removeItem("wdh_user_role");
      sessionStorage.removeItem("wdh_user_role");
    } catch (_) {}
    applyRoleAccess();
    document.getElementById("authScreen").classList.remove("hidden");
    document.getElementById("appShell").classList.add("hidden");
    return;
  }

  currentUser = user;
  document.getElementById("authScreen").classList.add("hidden");
  document.getElementById("appShell").classList.remove("hidden");

  try {
    await loadSystemConfig();
    await loadOrCreateUserProfile(user);
    try {
      const roleVal = isSpvUser ? "spv" : (isLeaderUser ? "leader" : "staff");
      localStorage.setItem("wdh_user_role", roleVal);
      sessionStorage.setItem("wdh_user_role", roleVal);
    } catch (_) {}
    applyRoleAccess();
    updateNotifButtonState();
    getNotificationAssets();
    getTimemarkLogos();
    initWorkspace();
    try {
      const reqUrl = new URL(window.location.href);
      const reqView = reqUrl.searchParams.get("view");
      const reqInfoTab = reqUrl.searchParams.get("infoTab");
      if (reqView === "viewJadwal") {
        switchActiveView("viewJadwal");
        if (reqInfoTab && typeof setActiveInfoTab === "function") {
          setActiveInfoTab(reqInfoTab);
        }
        reqUrl.searchParams.delete("view");
        reqUrl.searchParams.delete("infoTab");
        window.history.replaceState({}, "", reqUrl.toString());
      } else if (isSpvUser && (reqView === "viewSettings" || reqView === "viewSpv")) {
        switchActiveView(reqView);
        reqUrl.searchParams.delete("view");
        window.history.replaceState({}, "", reqUrl.toString());
      } else if (pendingInfoRoute) {
        switchActiveView("viewJadwal");
        if (typeof setActiveInfoTab === "function") {
          setActiveInfoTab(pendingInfoRoute.tab || "himbauan");
        }
        pendingInfoRoute = null;
      }
    } catch (_) {}
  } catch (err) {
    console.error("Gagal inisialisasi sesi:", err);
    alert("Terjadi kendala saat memuat data akun (" + (err.code || err.message || err) + ").");
  }
});

async function loadSystemConfig() {
  try {
    const snap = await getDoc(doc(db, "settings", "general"));
    if (snap.exists()) {
      const data = snap.data();
      if (data.gasUrl) systemConfig.gasUrl = data.gasUrl;
      if (data.driveFolderUrl !== undefined) systemConfig.driveFolderUrl = data.driveFolderUrl;
      if (Array.isArray(data.spvEmails) && data.spvEmails.length) {
        systemConfig.spvEmails = sanitizeSpvEmails(data.spvEmails);
      }
      if (data.infoBoard && typeof data.infoBoard === "object") {
        infoBoardState = normalizeInfoBoard(data.infoBoard);
        infoBoardLoadedFromServer = true;
      }
    }
  } catch (err) {
    console.warn("Gagal memuat settings/general:", err);
  }
}

async function loadOrCreateUserProfile(user) {
  const userRef = doc(db, "users", user.uid);
  const snap = await getDoc(userRef);
  const emailLower = (user.email || "").toLowerCase().trim();
  const allowedAsSpv =
    emailLower === PRIMARY_SPV_EMAIL ||
    (systemConfig.spvEmails.includes(emailLower) &&
      !EXCLUDED_SPV_EMAILS.includes(emailLower) &&
      !LEADER_EMAILS.includes(emailLower));
  const allowedAsLeader = !allowedAsSpv && LEADER_EMAILS.includes(emailLower);
  const expectedRole = allowedAsSpv ? "spv" : (allowedAsLeader ? "leader" : "staff");
  const defaultShift = allowedAsSpv
    ? "Supervisor (SPV)"
    : (allowedAsLeader ? "Leader" : "Pagi (06:00 - 14:00)");
  const defaultZone = allowedAsSpv
    ? "Seluruh Gedung"
    : (allowedAsLeader ? "Koordinasi Lapangan" : "Area Umum");

  if (!snap.exists()) {
    currentProfile = {
      uid: user.uid,
      name: user.displayName || emailLower.split("@")[0] || "Personil",
      email: user.email || "",
      photoUrl: user.photoURL || "",
      shift: defaultShift,
      zone: defaultZone,
      whatsapp: "",
      role: expectedRole,
      createdAt: serverTimestamp()
    };
    await setDoc(userRef, currentProfile);
    isSpvUser = allowedAsSpv;
    isLeaderUser = allowedAsLeader;
    syncShiftSelectOptions();
    openProfileModal();
  } else {
    currentProfile = snap.data();
    const patch = {};

    if (currentProfile.role !== expectedRole) {
      patch.role = expectedRole;
      currentProfile.role = expectedRole;
    }

    if (!allowedAsSpv && currentProfile.shift === "Supervisor (SPV)") {
      patch.shift = defaultShift;
      currentProfile.shift = defaultShift;
    }

    if (allowedAsLeader && !currentProfile.shift) {
      patch.shift = "Leader";
      currentProfile.shift = "Leader";
    }

    if (Object.keys(patch).length > 0) {
      await setDoc(userRef, patch, { merge: true });
    }
  }

  isSpvUser = allowedAsSpv;
  isLeaderUser = allowedAsLeader;
  loadAckAnnouncementsForUser(user.uid, currentProfile?.ackAnnouncements);
  syncShiftSelectOptions();
  updateHeaderProfileUI();
}

function syncShiftSelectOptions() {
  const shiftSelect = document.getElementById("profShiftSelect");
  if (!shiftSelect) return;

  let spvOpt = shiftSelect.querySelector('option[value="Supervisor (SPV)"]');
  let leaderOpt = shiftSelect.querySelector('option[value="Leader"]');

  if (isSpvUser) {
    if (!spvOpt) {
      spvOpt = document.createElement("option");
      spvOpt.value = "Supervisor (SPV)";
      spvOpt.textContent = "Supervisor (SPV)";
      spvOpt.id = "optShiftSpv";
      shiftSelect.appendChild(spvOpt);
    }
  } else if (spvOpt) {
    spvOpt.remove();
  }

  if (isLeaderUser) {
    if (!leaderOpt) {
      leaderOpt = document.createElement("option");
      leaderOpt.value = "Leader";
      leaderOpt.textContent = "Leader";
      leaderOpt.id = "optShiftLeader";
      shiftSelect.appendChild(leaderOpt);
    }
  } else if (leaderOpt) {
    leaderOpt.remove();
  }

  if (!isSpvUser && shiftSelect.value === "Supervisor (SPV)") {
    shiftSelect.value = isLeaderUser ? "Leader" : "Pagi (06:00 - 14:00)";
  }
  if (!isLeaderUser && shiftSelect.value === "Leader") {
    shiftSelect.value = isSpvUser ? "Supervisor (SPV)" : "Pagi (06:00 - 14:00)";
  }
  if (!shiftSelect.value) {
    shiftSelect.value = isLeaderUser ? "Leader" : "Pagi (06:00 - 14:00)";
  }
}

function updateHeaderProfileUI() {
  const avatarEl = document.getElementById("headerAvatar");
  const fallback = getFallbackAvatar(currentProfile.name);
  avatarEl.onerror = () => {
    avatarEl.src = fallback;
  };
  avatarEl.src = getSafeAvatar(currentProfile.photoUrl || currentUser.photoURL, currentProfile.name);
  document.getElementById("headerUserName").textContent = currentProfile.name;
  document.getElementById("headerRoleBadge").textContent = isSpvUser
    ? "SPV / KOORDINATOR"
    : (isLeaderUser ? "LEADER CS" : "PERSONIL CS");
  document.getElementById("greetingTitle").textContent = `Halo, ${currentProfile.name}!`;
  if (typeof renderSessionAreaChips === "function") renderSessionAreaChips();
}

function syncSpvDrawerButtonsVisibility() {
  const spvButtonIds = ["btnDrawerMonthlyReport", "btnDrawerCheckPhoto", "btnSettingGdrive"];
  spvButtonIds.forEach((id) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    if (isSpvUser) {
      btn.classList.remove("hidden");
      btn.style.display = "flex";
      btn.setAttribute("aria-hidden", "false");
    } else {
      btn.classList.add("hidden");
      btn.style.display = "none";
      btn.setAttribute("aria-hidden", "true");
    }
  });
}

function applyRoleAccess() {
  syncShiftSelectOptions();
  ensureDrawerNavButtons();
  const tabSpv = document.getElementById("tabSpv");
  const tabSettings = document.getElementById("tabSettings");
  const btnDrawerOpenQr = document.getElementById("btnDrawerOpenQr");
  const viewSpv = document.getElementById("viewSpv");
  const viewSettings = document.getElementById("viewSettings");

  if (isSpvUser) {
    tabSpv.classList.remove("hidden");
    tabSpv.style.display = "";
    if (tabSettings) {
      if (tabSettings.dataset.v52Moved === "1") {
        tabSettings.classList.add("hidden");
        tabSettings.style.display = "none";
        tabSettings.setAttribute("aria-hidden", "true");
        tabSettings.tabIndex = -1;
      } else {
        tabSettings.classList.remove("hidden");
        tabSettings.style.display = "";
      }
    }
    if (btnDrawerOpenQr) {
      btnDrawerOpenQr.classList.remove("hidden");
      btnDrawerOpenQr.style.display = "";
    }
    syncSpvDrawerButtonsVisibility();
    document.getElementById("cfgGasUrl").value = systemConfig.gasUrl || "";
    document.getElementById("cfgDriveFolder").value = systemConfig.driveFolderUrl || "";
    document.getElementById("cfgSpvEmails").value = sanitizeSpvEmails(systemConfig.spvEmails).join(", ");
  } else {
    tabSpv.classList.add("hidden");
    tabSpv.style.display = "none";
    tabSettings.classList.add("hidden");
    tabSettings.style.display = "none";
    if (btnDrawerOpenQr) {
      btnDrawerOpenQr.classList.add("hidden");
      btnDrawerOpenQr.style.display = "none";
    }
    syncSpvDrawerButtonsVisibility();

    viewSpv.classList.add("hidden");
    viewSpv.classList.remove("active");
    viewSpv.style.display = "none";

    viewSettings.classList.add("hidden");
    viewSettings.classList.remove("active");
    viewSettings.style.display = "none";

    document.getElementById("cfgGasUrl").value = "";
    document.getElementById("cfgDriveFolder").value = "";
    document.getElementById("cfgSpvEmails").value = "";

    switchActiveView("viewKerja");
  }
  if (typeof renderInfoBoard === "function") {
    renderInfoBoard();
  }
}

// =========================================================================
// 5. NAVIGASI SLIDE DRAWER (HAMBURGER) & PENGINGAT REAL-TIME
// =========================================================================
const leftDrawerEl = document.getElementById("leftDrawer");
const drawerBackdropEl = document.getElementById("drawerBackdrop");

function clearDrawerInlineStyles() {
  if (leftDrawerEl) {
    leftDrawerEl.style.transition = "";
    leftDrawerEl.style.transform = "";
  }
  if (drawerBackdropEl) {
    drawerBackdropEl.style.transition = "";
    drawerBackdropEl.style.opacity = "";
  }
}

function openLeftDrawer() {
  clearDrawerInlineStyles();
  leftDrawerEl.classList.add("open");
  leftDrawerEl.setAttribute("aria-hidden", "false");
  drawerBackdropEl.classList.remove("hidden");
}

function closeLeftDrawer() {
  clearDrawerInlineStyles();
  leftDrawerEl.classList.remove("open");
  leftDrawerEl.setAttribute("aria-hidden", "true");
  drawerBackdropEl.classList.add("hidden");
}

function switchActiveView(viewId) {
  if (!isSpvUser && (viewId === "viewSpv" || viewId === "viewSettings")) {
    viewId = "viewKerja";
  }
  document.querySelectorAll(".nav-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === viewId);
  });
  document.querySelectorAll(".view-pane").forEach((p) => {
    const isTarget = p.id === viewId;
    p.classList.toggle("active", isTarget);
    p.classList.toggle("hidden", !isTarget);
    p.style.display = isTarget ? "" : "none";
  });
  closeLeftDrawer();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.getElementById("btnOpenDrawer").addEventListener("click", openLeftDrawer);
document.getElementById("btnCloseDrawer").addEventListener("click", closeLeftDrawer);
drawerBackdropEl.addEventListener("click", closeLeftDrawer);

const drawerSwipeState = {
  active: false,
  mode: null,
  locked: false,
  startX: 0,
  startY: 0,
  lastX: 0,
  lastTime: 0,
  velocityX: 0,
  drawerWidth: 280
};

function hasHorizontalScrollAncestor(el) {
  let node = el;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.nodeType === 1 && node.scrollWidth > node.clientWidth + 2) {
      const overflowX = window.getComputedStyle(node).overflowX;
      if (overflowX === "auto" || overflowX === "scroll") {
        return true;
      }
    }
    node = node.parentNode;
  }
  return false;
}

function canStartDrawerSwipe(target, isOpen, startX) {
  if (!leftDrawerEl || !drawerBackdropEl) return false;
  const appShell = document.getElementById("appShell");
  if (!appShell || appShell.classList.contains("hidden")) return false;
  if (document.querySelector(".modal-backdrop:not(.hidden), .zoom-modal:not(.hidden)")) return false;

  if (!isOpen) {
    if (startX > window.innerWidth - 16) return false;
    if (target && target.closest("input, textarea, select, [contenteditable='true'], [data-no-drawer-swipe]")) {
      return false;
    }
    if (hasHorizontalScrollAncestor(target)) return false;
  }
  return true;
}

function resetDrawerSwipeState() {
  drawerSwipeState.active = false;
  drawerSwipeState.mode = null;
  drawerSwipeState.locked = false;
  drawerSwipeState.velocityX = 0;
}

document.addEventListener("touchstart", (e) => {
  if (e.touches.length !== 1) {
    if (drawerSwipeState.locked) {
      const shouldKeepOpen = drawerSwipeState.mode === "close";
      clearDrawerInlineStyles();
      if (shouldKeepOpen) openLeftDrawer();
      else closeLeftDrawer();
    }
    resetDrawerSwipeState();
    return;
  }

  const touch = e.touches[0];
  const isOpen = leftDrawerEl.classList.contains("open");
  if (!canStartDrawerSwipe(e.target, isOpen, touch.clientX)) {
    resetDrawerSwipeState();
    return;
  }

  drawerSwipeState.active = true;
  drawerSwipeState.mode = isOpen ? "close" : "open";
  drawerSwipeState.locked = false;
  drawerSwipeState.startX = touch.clientX;
  drawerSwipeState.startY = touch.clientY;
  drawerSwipeState.lastX = touch.clientX;
  drawerSwipeState.lastTime = Date.now();
  drawerSwipeState.velocityX = 0;
  drawerSwipeState.drawerWidth = leftDrawerEl.getBoundingClientRect().width || 280;
}, { passive: true });

document.addEventListener("touchmove", (e) => {
  if (!drawerSwipeState.active) return;
  if (e.touches.length !== 1) {
    const wasLocked = drawerSwipeState.locked;
    const shouldKeepOpen = drawerSwipeState.mode === "close";
    resetDrawerSwipeState();
    clearDrawerInlineStyles();
    if (wasLocked) {
      if (shouldKeepOpen) openLeftDrawer();
      else closeLeftDrawer();
    }
    return;
  }

  const touch = e.touches[0];
  const dx = touch.clientX - drawerSwipeState.startX;
  const dy = touch.clientY - drawerSwipeState.startY;

  if (!drawerSwipeState.locked) {
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    if (drawerSwipeState.mode === "open") {
      if (dx <= 0 || Math.abs(dy) > Math.abs(dx) * 0.9) {
        resetDrawerSwipeState();
        return;
      }
    } else {
      if (dx >= 0 || Math.abs(dy) > Math.abs(dx) * 0.9) {
        resetDrawerSwipeState();
        return;
      }
    }
    drawerSwipeState.locked = true;
    leftDrawerEl.style.transition = "none";
    drawerBackdropEl.classList.remove("hidden");
    drawerBackdropEl.style.transition = "none";
  }

  if (e.cancelable) e.preventDefault();

  const now = Date.now();
  const dt = now - drawerSwipeState.lastTime;
  if (dt > 0) {
    drawerSwipeState.velocityX = (touch.clientX - drawerSwipeState.lastX) / dt;
  }
  drawerSwipeState.lastX = touch.clientX;
  drawerSwipeState.lastTime = now;

  const w = drawerSwipeState.drawerWidth;
  const offset = drawerSwipeState.mode === "open"
    ? Math.max(-w, Math.min(0, -w + dx))
    : Math.max(-w, Math.min(0, dx));
  const progress = Math.max(0, Math.min(1, 1 + offset / w));

  leftDrawerEl.style.transform = `translate3d(${offset}px, 0, 0)`;
  drawerBackdropEl.style.opacity = String(progress);
}, { passive: false });

function finishDrawerSwipe(e) {
  if (!drawerSwipeState.active) return;
  const { locked, mode, startX, lastX, lastTime, drawerWidth, velocityX } = drawerSwipeState;
  resetDrawerSwipeState();
  if (!locked) return;

  const dx = lastX - startX;
  const recentVelocity = Date.now() - lastTime <= 120 ? velocityX : 0;
  const isCancel = e && e.type === "touchcancel";

  void leftDrawerEl.offsetWidth;

  if (mode === "open") {
    const shouldOpen = isCancel
      ? dx >= drawerWidth * 0.5
      : dx >= Math.min(85, drawerWidth * 0.3) || (recentVelocity > 0.4 && dx > 30);
    if (shouldOpen) openLeftDrawer();
    else closeLeftDrawer();
  } else {
    const shouldClose = isCancel
      ? dx <= -drawerWidth * 0.5
      : dx <= -Math.min(70, drawerWidth * 0.25) || (recentVelocity < -0.4 && dx < -30);
    if (shouldClose) closeLeftDrawer();
    else openLeftDrawer();
  }
}

document.addEventListener("touchend", finishDrawerSwipe, { passive: true });
document.addEventListener("touchcancel", finishDrawerSwipe, { passive: true });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeLeftDrawer();
    window.closeVideoPlayer();
  }
});

document.getElementById("brandHomeBtn").addEventListener("click", () => {
  switchActiveView("viewKerja");
});

document.getElementById("btnDrawerProfile").addEventListener("click", () => {
  closeLeftDrawer();
  openProfileModal();
});

document.getElementById("btnDrawerLogout").addEventListener("click", () => {
  closeLeftDrawer();
  document.getElementById("btnLogout").click();
});

document.querySelectorAll(".nav-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    switchActiveView(btn.dataset.view);
  });
});

const btnJumpToJadwal = document.getElementById("btnJumpToJadwal");
if (btnJumpToJadwal) {
  btnJumpToJadwal.addEventListener("click", () => {
    switchActiveView("viewJadwal");
  });
}

const btnBackFromJadwal = document.getElementById("btnBackFromJadwal");
if (btnBackFromJadwal) {
  btnBackFromJadwal.addEventListener("click", () => {
    switchActiveView("viewKerja");
  });
}

function initWorkspace() {
  const todayKey = getTodayKey();
  document.getElementById("todayDateLabel").textContent = formatIndoDateFull(todayKey);

  if (!workspaceInitialized) {
    initInfoBoardControls();
    updateLiveClockAndReminder(true);
    setInterval(() => updateLiveClockAndReminder(false), 30000);
    workspaceInitialized = true;
  } else {
    updateLiveClockAndReminder(true);
  }

  listenSettingsGeneral();
  renderInfoBoard();
  listenTodayAttendance();
  listenMyTodayReports();

  if (isSpvUser) {
    const spvDateInput = document.getElementById("spvDateFilter");
    spvDateInput.value = todayKey;
    spvDateInput.onchange = () => loadSpvMonitoringData(spvDateInput.value);
    document.getElementById("spvSearchInput").oninput = renderSpvStaffGrid;
    loadSpvMonitoringData(todayKey);
  }
}

function getCurrentActiveSession(now = new Date()) {
  const nowMins = now.getHours() * 60 + now.getMinutes();
  return WORKDAY_SESSIONS.find(
    (s) => s.startMin >= 0 && nowMins >= s.startMin && nowMins <= s.endMin
  );
}

function formatMinutesHHMM(totalMins) {
  const clamped = ((totalMins % 1440) + 1440) % 1440;
  const h = String(Math.floor(clamped / 60)).padStart(2, "0");
  const m = String(clamped % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function normalizeAreaText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/\.\s+/g, ".")
    .replace(/\s+/g, " ")
    .trim();
}

function parseProfileZones(rawZone) {
  const txt = String(rawZone || "").trim();
  if (!txt || txt === "-") return [];
  const genericWhole = /^(semua(\s*area)?|seluruh\s*gedung|all\s*areas?|area\s*umum|koordinasi\s*lapangan)$/i;
  if (genericWhole.test(txt)) return [];
  const parts = txt
    .split(/[,/;|]+|\s+&\s+|\s+dan\s+/i)
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && p !== "-" && !genericWhole.test(p));
  // Deduplikasi case-insensitive sambil mempertahankan urutan & kapitalisasi asli
  const seen = new Set();
  const out = [];
  for (const p of parts) {
    const key = normalizeAreaText(p);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}

function isZoneReportedToday(zoneLabel, reports) {
  const target = normalizeAreaText(zoneLabel);
  if (!target || !Array.isArray(reports) || reports.length === 0) return false;
  return reports.some((r) => {
    const haystack = normalizeAreaText([
      r.area || "",
      r.location || "",
      r.note || "",
      Array.isArray(r.tasks) ? r.tasks.join(" ") : (r.tasks || "")
    ].join(" "));
    return haystack.includes(target);
  });
}

function renderSessionAreaChips() {
  const chipsEl = document.getElementById("activeSessionChips");
  if (!chipsEl) return;
  const zones = parseProfileZones(currentProfile?.zone);
  if (!zones.length) {
    chipsEl.innerHTML = "";
    chipsEl.classList.add("hidden");
    return;
  }
  chipsEl.innerHTML = zones.map((zone) => {
    const done = isZoneReportedToday(zone, latestMyTodayReports);
    const cls = done ? "session-chip is-done" : "session-chip is-pending";
    const icon = done ? "✓" : "⏳";
    return `<span class="${cls}" title="${done ? "Sudah ada laporan hari ini" : "Belum ada laporan hari ini"}">${icon} ${escapeHtml(zone)}</span>`;
  }).join("");
  chipsEl.classList.remove("hidden");
}

function updateLiveClockAndReminder(isInitial) {
  const now = new Date();
  const timeStr = formatTimeWIB(now);
  const clockEl = document.getElementById("liveClockLabel");
  if (clockEl) {
    clockEl.textContent = `${formatIndoDateFull(getTodayKey(now))} • ${timeStr} WIB`;
  }

  const activeSlot = getCurrentActiveSession(now);
  const bannerEl = document.getElementById("activeSessionBanner");
  const pillEl = document.getElementById("activeSessionPill");
  const clockIconEl = document.getElementById("activeSessionClockIcon");
  const progressWrapEl = document.getElementById("activeSessionProgressWrap");
  const timeMetaEl = document.getElementById("activeSessionTimeMeta");
  const progressBarEl = document.getElementById("activeSessionProgressBar");
  const progressFillEl = document.getElementById("activeSessionProgressFill");
  const titleEl = document.getElementById("activeSessionTitle");
  const descEl = document.getElementById("activeSessionDesc");

  if (!titleEl || !descEl) return;

  if (activeSlot) {
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const totalMins = Math.max(1, activeSlot.endMin - activeSlot.startMin);
    const elapsedMins = Math.max(0, Math.min(totalMins, nowMins - activeSlot.startMin));
    const remainingMins = Math.max(0, activeSlot.endMin - nowMins);
    const pct = Math.max(0, Math.min(100, Math.round((elapsedMins / totalMins) * 100)));
    const cleanTitle = String(activeSlot.label || "")
      .replace(/\s*\(\d{2}:\d{2}\s*-\s*\d{2}:\d{2}\)\s*$/, "")
      .replace(/\s*—\s*/g, " | ");

    bannerEl?.classList.add("is-active");
    pillEl?.classList.remove("hidden");
    clockIconEl?.classList.remove("hidden");
    progressWrapEl?.classList.remove("hidden");

    titleEl.textContent = cleanTitle;
    if (timeMetaEl) {
      const startStr = formatMinutesHHMM(activeSlot.startMin);
      const endStr = formatMinutesHHMM(activeSlot.endMin);
      timeMetaEl.textContent = `${startStr} – ${endStr} WIB • Sisa ${remainingMins} mnt (${pct}%)`;
    }
    if (progressFillEl) {
      progressFillEl.style.width = `${pct}%`;
      progressFillEl.classList.toggle("is-ending", remainingMins <= 15);
    }
    if (progressBarEl) {
      progressBarEl.setAttribute("aria-valuenow", String(pct));
    }

    descEl.textContent = "Tugas utama: " + activeSlot.tasks.slice(0, 3).join(" • ") + "...";
    if (isInitial) {
      expandedGuideIds[`guide-${activeSlot.id}`] = true;
    }
    if (lastNotifiedSlotId !== activeSlot.id) {
      lastNotifiedSlotId = activeSlot.id;
      if (isNotifEnabled()) {
        playReminderChime();
        triggerBrowserReminder(activeSlot.label, descEl.textContent);
      }
    }
  } else {
    bannerEl?.classList.remove("is-active");
    pillEl?.classList.add("hidden");
    clockIconEl?.classList.add("hidden");
    progressWrapEl?.classList.add("hidden");

    titleEl.textContent = "Di Luar Jam Sesi Utama | Standby & Kontrol Area";
    descEl.textContent = "Pastikan area tugas Anda dalam kondisi bersih serta terkendali.";
  }

  renderSessionAreaChips();
}

(function initNotifDropdown() {
  const wrap = document.getElementById("notifDropdownWrap");
  const bellBtn = document.getElementById("btnEnableNotif");
  const menu = document.getElementById("notifDropdownMenu");
  const btnCheck = document.getElementById("btnNotifCheckTask");
  const btnToggle = document.getElementById("btnNotifToggle");
  const btnSoundToggle = document.getElementById("btnNotifSoundToggle");
  const soundList = document.getElementById("notifSoundList");
  const soundChevron = document.getElementById("notifSoundChevron");
  if (!bellBtn || !menu) return;

  function positionMenu() {
    const rect = bellBtn.getBoundingClientRect();
    const topPx = Math.max(52, Math.round(rect.bottom + 8));
    const rightPx = Math.max(12, Math.round(window.innerWidth - rect.right - 24));
    const maxRight = Math.max(12, window.innerWidth - 272);
    menu.style.top = `${topPx}px`;
    menu.style.right = `${Math.min(rightPx, maxRight)}px`;
  }

  function closeMenu() {
    menu.classList.add("hidden");
    bellBtn.setAttribute("aria-expanded", "false");
    if (soundList) soundList.classList.add("hidden");
    if (btnSoundToggle) btnSoundToggle.setAttribute("aria-expanded", "false");
    if (soundChevron) soundChevron.textContent = "▾";
  }

  bellBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const willOpen = menu.classList.contains("hidden");
    if (willOpen) {
      updateNotifButtonState();
      positionMenu();
      menu.classList.remove("hidden");
      bellBtn.setAttribute("aria-expanded", "true");
    } else {
      closeMenu();
    }
  });

  window.addEventListener("resize", () => {
    if (!menu.classList.contains("hidden")) positionMenu();
  });

  document.addEventListener("click", (e) => {
    if (wrap && !wrap.contains(e.target)) closeMenu();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  });

  btnCheck?.addEventListener("click", () => {
    closeMenu();
    const now = new Date();
    const activeSlot = getCurrentActiveSession(now);
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const nextSlot = !activeSlot
      ? WORKDAY_SESSIONS.find((s) => s.startMin > nowMins)
      : null;

    let sessionHtml = "";
    if (activeSlot) {
      const taskItems = activeSlot.tasks.map((t) => `• ${escapeHtml(t)}`).join("<br>");
      sessionHtml = `<b>Jadwal Aktif:</b> ${escapeHtml(activeSlot.label)}<br><div style="margin-top:4px; color:#e2e8f0;">${taskItems}</div>`;
    } else {
      sessionHtml = `<b>Status Jadwal:</b> Di Luar Jam Sesi Utama (Standby &amp; Kontrol Area)`;
      if (nextSlot) {
        sessionHtml += `<br><b>Sesi Berikutnya:</b> ${escapeHtml(nextSlot.label)}`;
      }
    }

    const attBtn = document.getElementById("btnClockIn");
    const attInfo = attBtn && attBtn.disabled
      ? "✅ Absen masuk hari ini sudah tercatat."
      : "⚠️ Anda belum klik <b>Absen Masuk Sekarang</b> hari ini.";

    if (isNotifEnabled()) playReminderChime();
    showInAppToast("📋 Cek Tugas / Pekerjaan Sekarang", `${sessionHtml}<div style="margin-top:6px;">${attInfo}</div>`, 10000);
  });

  btnToggle?.addEventListener("click", async () => {
    const nextEnabled = !isNotifEnabled();
    setNotifEnabled(nextEnabled);

    if (!nextEnabled) {
      updateNotifButtonState();
      showInAppToast("🔕 Notifikasi Dimatikan", "Pengingat suara & notifikasi otomatis sementara OFF.", 4500);
      return;
    }

    let permMsg = "";
    if ("Notification" in window) {
      let perm = Notification.permission;
      if (perm === "default") {
        try {
          perm = await Notification.requestPermission();
        } catch (_) {}
      }
      if (perm === "granted") {
        const activeSlot = getCurrentActiveSession(new Date());
        await showSystemNotification(
          "🔔 Pengingat CS In-House Aktif",
          activeSlot ? `Sesi saat ini: ${activeSlot.label}` : "Notifikasi jadwal rutin & absensi CS In-House aktif.",
          true
        );
      } else {
        permMsg = '<br><small style="color:#fbbf24;">Izin popup sistem browser diblokir. Aktifkan di ikon setelan/gembok browser bila ingin popup HP.</small>';
      }
    }

    updateNotifButtonState();
    playReminderChime(true);
    const soundMeta = NOTIF_SOUND_OPTIONS[getSelectedNotifSound()] || NOTIF_SOUND_OPTIONS.chime;
    showInAppToast(
      "🔔 Notifikasi Diaktifkan",
      `Pengingat otomatis ON • Suara: <b>${escapeHtml(soundMeta.label)}</b>.${permMsg}`,
      6000
    );
  });

  btnSoundToggle?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!soundList) return;
    const isHidden = soundList.classList.toggle("hidden");
    btnSoundToggle.setAttribute("aria-expanded", String(!isHidden));
    if (soundChevron) soundChevron.textContent = isHidden ? "▾" : "▴";
  });

  document.querySelectorAll(".notif-sound-option").forEach((opt) => {
    opt.addEventListener("click", (e) => {
      e.stopPropagation();
      const chosen = setSelectedNotifSound(opt.dataset.sound || "chime");
      updateNotifButtonState();
      playReminderChime(true, chosen);
      const soundMeta = NOTIF_SOUND_OPTIONS[chosen] || NOTIF_SOUND_OPTIONS.chime;
      showInAppToast(
        "🎵 Suara Notifikasi Diubah",
        chosen === "silent"
          ? "Dering notifikasi diatur ke <b>Senyap</b> (tanpa suara)."
          : `Dering aktif: <b>${escapeHtml(soundMeta.label)}</b>.`,
        3500
      );
    });
  });

  updateNotifButtonState();
})();

function triggerBrowserReminder(title, body) {
  showInAppToast(`⏰ ${escapeHtml(title)}`, escapeHtml(body), 8000);
  showSystemNotification(`⏰ Pengingat: ${title}`, body);
}

// =========================================================================
// 6. ABSENSI MASUK HARIAN
// =========================================================================
function listenTodayAttendance() {
  if (unsubMyAtt) unsubMyAtt();
  const todayKey = getTodayKey();
  const attRef = doc(db, "attendance", `${todayKey}_${currentUser.uid}`);
  unsubMyAtt = onSnapshot(attRef, (snap) => {
    const btn = document.getElementById("btnClockIn");
    const box = document.getElementById("clockInDisplay");
    const valEl = document.getElementById("clockInTimeValue");
    const statusText = document.getElementById("attendanceStatusText");

    if (snap.exists()) {
      const data = snap.data();
      btn.textContent = "✓ Sudah Absen Masuk";
      btn.disabled = true;
      box.classList.remove("hidden");
      valEl.textContent = `${data.clockInTime} WIB`;
      statusText.textContent = `Kehadiran tercatat pada pukul ${data.clockInTime} WIB (${currentProfile.shift}).`;
    } else {
      btn.textContent = "✅ Absen Masuk Sekarang";
      btn.disabled = false;
      box.classList.add("hidden");
      statusText.textContent = "Anda belum melakukan absen masuk hari ini.";
    }
  });
}

document.getElementById("btnClockIn").addEventListener("click", async () => {
  const btn = document.getElementById("btnClockIn");
  btn.disabled = true;
  btn.textContent = "⏳ Mencatat absen...";

  try {
    const now = new Date();
    const todayKey = getTodayKey(now);
    const clockInTime = formatTimeWIB(now);
    const attRef = doc(db, "attendance", `${todayKey}_${currentUser.uid}`);

    await setDoc(attRef, {
      uid: currentUser.uid,
      name: currentProfile.name,
      dateKey: todayKey,
      clockInTime: clockInTime,
      timestamp: serverTimestamp()
    });
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "✅ Absen Masuk Sekarang";
    alert("Gagal mencatat absen: " + (err.code || err.message || err));
  }
});

// =========================================================================
// 7. KOMPRESI FOTO (WATERMARK CS-INKES WDH + KODE KEASLIAN), ZIP & DRIVE
// =========================================================================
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
  const { logoLeft, logoK3, logoCs } = await getTimemarkLogos();
  const baseDim = Math.min(canvasW, canvasH);

  ctx.save();
  const topMargin = Math.round(baseDim * 0.044);
  const rightMargin = Math.round(baseDim * 0.026);
  const brandSize = Math.round(baseDim * 0.032);
  const subSize = Math.round(baseDim * 0.019);
  const subGap = Math.round(baseDim * 0.029);
  const subText = "100% Asli • Terverifikasi Sistem";

  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  ctx.font = `800 ${brandSize}px sans-serif`;
  ctx.textAlign = "right";
  const wdhW = ctx.measureText(" WDH").width;
  const brandLineW = ctx.measureText("CS-INKES WDH").width;

  ctx.fillStyle = "#ffffff";
  ctx.fillText(" WDH", canvasW - rightMargin, topMargin);

  ctx.fillStyle = "#facc15";
  ctx.fillText("CS-INKES", canvasW - rightMargin - wdhW, topMargin);

  ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
  ctx.font = `600 ${subSize}px sans-serif`;
  const subLineW = ctx.measureText(subText).width;
  ctx.fillText(subText, canvasW - rightMargin, topMargin + subGap);

  // Logo CS-InKes tepat di sebelah kiri tulisan CS-INKES WDH
  const textBlockW = Math.max(brandLineW, subLineW);
  const csLogoR = Math.max(14, Math.round(baseDim * 0.027));
  const csLogoGap = Math.max(8, Math.round(baseDim * 0.013));
  const csLogoCx = canvasW - rightMargin - textBlockW - csLogoGap - csLogoR;
  const csLogoCy = Math.max(
    csLogoR + Math.round(baseDim * 0.01),
    Math.round(topMargin + (subGap - brandSize * 0.72 + subSize * 0.18) / 2)
  );

  ctx.save();
  ctx.beginPath();
  ctx.arc(csLogoCx, csLogoCy, csLogoR, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "rgba(253, 224, 71, 0.88)";
  ctx.lineWidth = Math.max(1.5, Math.round(baseDim * 0.002));
  ctx.stroke();

  // Matikan bayangan agar logo di dalam lingkaran tetap tajam
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  ctx.beginPath();
  ctx.arc(csLogoCx, csLogoCy, csLogoR, 0, Math.PI * 2);
  ctx.clip();

  if (logoCs && logoCs.width > 0 && logoCs.height > 0) {
    const innerPad = csLogoR * 0.10;
    const box = (csLogoR - innerPad) * 2;
    const ratio = Math.min(box / logoCs.width, box / logoCs.height);
    const dw = logoCs.width * ratio;
    const dh = logoCs.height * ratio;
    ctx.drawImage(logoCs, csLogoCx - dw / 2, csLogoCy - dh / 2, dw, dh);
  } else {
    ctx.fillStyle = "#0b6b5d";
    ctx.font = `800 ${Math.max(8, Math.round(csLogoR * 0.48))}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CS", csLogoCx, csLogoCy);
  }
  ctx.restore();
  ctx.restore();

  const authCode = meta.verifyCode || generatePhotoAuthCode();
  ctx.save();
  const sideFontSize = Math.max(13, Math.round(baseDim * 0.0185));
  const verifyLabel = `${authCode}  •  CS-INKES WDH 100% Asli`;
  const sideX = canvasW - Math.round(baseDim * 0.016);
  const sideCenterY = Math.round(canvasH * 0.5);

  ctx.translate(sideX, sideCenterY);
  ctx.rotate(-Math.PI / 2);
  ctx.font = `700 ${sideFontSize}px monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  ctx.fillStyle = "#ffffff";
  ctx.fillText(verifyLabel, 0, 0);
  ctx.restore();

  const cardW = Math.round(baseDim * 0.53);
  const padX = Math.round(baseDim * 0.022);
  const padY = Math.round(baseDim * 0.016);
  const headerH = Math.round(baseDim * 0.105);
  const fontSize = Math.round(baseDim * 0.0205);
  const lineH = Math.round(baseDim * 0.0285);
  const rowGap = Math.round(baseDim * 0.0085);
  const cornerRadius = Math.round(baseDim * 0.022);

  ctx.font = `700 ${fontSize}px sans-serif`;
  const labelColW = Math.round(baseDim * 0.124);
  const colonGap = Math.round(baseDim * 0.016);
  const valMaxW = cardW - padX * 2 - labelColW - colonGap;

  const personilWithArea = meta.area ? `${meta.personil} • ${meta.area}` : meta.personil;
  const waktuLines = wrapCanvasText(ctx, meta.waktu, valMaxW);
  const personilLines = wrapCanvasText(ctx, personilWithArea, valMaxW);
  const alamatLines = wrapCanvasText(ctx, meta.alamat, valMaxW);
  const kodeLines = [authCode];

  const totalLines = waktuLines.length + personilLines.length + alamatLines.length + kodeLines.length;
  const bodyH = padY * 2 + totalLines * lineH + rowGap * 3;
  const cardH = headerH + bodyH;
  const cardX = Math.round(baseDim * 0.024);
  const cardY = canvasH - cardH - Math.round(baseDim * 0.024);

  ctx.save();
  drawRoundRectPath(ctx, cardX, cardY, cardW, cardH, cornerRadius);
  ctx.clip();

  const hdrGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
  hdrGrad.addColorStop(0, "rgba(13, 110, 102, 0.78)");
  hdrGrad.addColorStop(1, "rgba(17, 94, 89, 0.82)");
  ctx.fillStyle = hdrGrad;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  const accentH = Math.max(2, Math.round(baseDim * 0.0035));
  ctx.fillStyle = "#facc15";
  ctx.fillRect(cardX, cardY + headerH - accentH, cardW, accentH);

  const bodyY = cardY + headerH;
  ctx.fillStyle = "rgba(186, 230, 253, 0.78)";
  ctx.fillRect(cardX, bodyY, cardW, bodyH);

  const logoBoxSize = Math.round(headerH * 0.70);
  const leftLogoX = cardX + padX;
  const headerCenterX = cardX + Math.round(cardW / 2);

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = Math.round(baseDim * 0.004);

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${Math.round(baseDim * 0.0255)}px sans-serif`;
  ctx.fillText("InKes WDH", headerCenterX, cardY + Math.round(headerH * 0.37));

  ctx.fillStyle = "#fde047";
  ctx.font = `700 ${Math.round(baseDim * 0.0155)}px sans-serif`;
  ctx.fillText("LAPORAN CS-INKES", headerCenterX, cardY + Math.round(headerH * 0.70));
  ctx.restore();

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  let curRowTopY = bodyY + padY;

  const rows = [
    { label: "Waktu", lines: waktuLines, isCode: false },
    { label: "Personil", lines: personilLines, isCode: false },
    { label: "Alamat", lines: alamatLines, isCode: false },
    { label: "Kode Asli", lines: kodeLines, isCode: true }
  ];

  rows.forEach((row, rIdx) => {
    const firstLineCenterY = curRowTopY + lineH / 2;

    ctx.fillStyle = "#000000";
    ctx.font = `700 ${fontSize}px sans-serif`;
    ctx.fillText(row.label, cardX + padX, firstLineCenterY);
    ctx.fillText(":", cardX + padX + labelColW, firstLineCenterY);

    const valStartX = cardX + padX + labelColW + colonGap;
    if (row.isCode) {
      ctx.font = `800 ${fontSize}px monospace`;
      row.lines.forEach((ln, idx) => {
        const lineCenterY = curRowTopY + idx * lineH + lineH / 2;
        const textW = ctx.measureText(ln).width;
        const boxPadX = Math.round(fontSize * 0.48);
        const boxH = Math.round(fontSize * 1.48);
        const boxW = Math.round(textW + boxPadX * 2);
        const boxX = valStartX;
        const boxY = Math.round(lineCenterY - boxH / 2);

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(boxX, boxY, boxW, boxH);

        ctx.fillStyle = "#000000";
        ctx.fillText(ln, boxX + boxPadX, lineCenterY);
      });
    } else {
      ctx.fillStyle = "#000000";
      ctx.font = `700 ${fontSize}px sans-serif`;
      row.lines.forEach((ln, idx) => {
        const lineCenterY = curRowTopY + idx * lineH + lineH / 2;
        ctx.fillText(ln, valStartX, lineCenterY);
      });
    }

    curRowTopY += row.lines.length * lineH + rowGap;

    if (rIdx < rows.length - 1) {
      const divY = Math.round(curRowTopY - rowGap / 2);
      ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
      ctx.fillRect(cardX + padX, divY, cardW - padX * 2, 1);
    }
  });

  ctx.restore();

  ctx.save();
  drawRoundRectPath(ctx, cardX, cardY, cardW, cardH, cornerRadius);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
  ctx.lineWidth = Math.max(1.2, baseDim * 0.002);
  ctx.stroke();
  ctx.restore();

  const logoBoxY = cardY + Math.round((headerH - logoBoxSize) / 2);
  const rightLogoX = cardX + cardW - padX - logoBoxSize;
  const logoBoxRad = Math.round(logoBoxSize * 0.24);

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#ffffff";
  drawRoundRectPath(ctx, leftLogoX, logoBoxY, logoBoxSize, logoBoxSize, logoBoxRad);
  ctx.fill();
  drawRoundRectPath(ctx, rightLogoX, logoBoxY, logoBoxSize, logoBoxSize, logoBoxRad);
  ctx.fill();

  if (logoLeft) {
    const innerPad = Math.round(logoBoxSize * 0.12);
    const maxS = logoBoxSize - innerPad * 2;
    const s = Math.min(maxS / logoLeft.width, maxS / logoLeft.height);
    const dw = logoLeft.width * s;
    const dh = logoLeft.height * s;
    ctx.drawImage(
      logoLeft,
      leftLogoX + (logoBoxSize - dw) / 2,
      logoBoxY + (logoBoxSize - dh) / 2,
      dw,
      dh
    );
  }

  if (logoK3) {
    const innerPad = Math.round(logoBoxSize * 0.12);
    const maxS = logoBoxSize - innerPad * 2;
    const s = Math.min(maxS / logoK3.width, maxS / logoK3.height);
    const dw = logoK3.width * s;
    const dh = logoK3.height * s;
    ctx.drawImage(
      logoK3,
      rightLogoX + (logoBoxSize - dw) / 2,
      logoBoxY + (logoBoxSize - dh) / 2,
      dw,
      dh
    );
  } else {
    drawFallbackK3Logo(
      ctx,
      rightLogoX + logoBoxSize / 2,
      logoBoxY + logoBoxSize / 2,
      logoBoxSize * 0.42
    );
  }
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
// 7B. INFO PERSONIL, HIMBAUAN & PANDUAN KERJA (V61 — settings/general.infoBoard)
// =========================================================================
function buildDefaultInfoBoard() {
  const workdayGuides = WORKDAY_SESSIONS.map((s) => ({
    id: `guide-${s.id}`,
    title: s.label,
    category: s.startMin >= 0 ? "Jadwal Rutin" : "Kondisi Khusus",
    sessionId: s.id,
    steps: [...s.tasks]
  }));

  workdayGuides.push({
    id: "guide-pelaporan",
    title: "Alur Pelaporan Bukti Foto, Video & Lokasi Kampus",
    category: "SOP Pelaporan",
    sessionId: "",
    steps: [
      "Gunakan menu Foto / Kirim Laporan di drawer untuk mengirim bukti utama (live watermark & kode keaslian otomatis).",
      "Gunakan menu Rekam Video Laporan bila memerlukan dokumentasi video sebagai pelengkap.",
      "Pastikan selalu melakukan Absen Masuk di Dasbor sebelum memulai operasional.",
      `Alamat resmi kampus: ${CAMPUS_ADDRESS}`
    ]
  });

  return {
    personnel: [],
    announcements: [
      {
        id: "ann-default-bukti",
        title: "Prioritas Bukti Foto & Video Laporan",
        priority: "penting",
        dateLabel: "Bawaan Sistem",
        content:
          "Gunakan menu Foto / Kirim Laporan di menu navigasi sebagai bukti utama pekerjaan lapangan (watermark & kode keaslian otomatis tersimpan ke Drive). Rekam Video Laporan digunakan sebagai pelengkap saat dibutuhkan.",
        pinned: true
      },
      {
        id: "ann-default-opening",
        title: "Disiplin Absen Masuk & Kontrol Operasional",
        priority: "pengingat",
        dateLabel: "Bawaan Sistem",
        content:
          "Lakukan Absen Masuk di Dasbor setiap awal kerja. Pastikan pembukaan kampus mulai pukul 06:00 WIB, pengecekan lampu koridor, AC kelas, kondisi lift, dan pompa air limbah B2 berjalan tertib.",
        pinned: false
      },
      {
        id: "ann-default-sarpras",
        title: "Pelaporan Temuan Kerusakan Sarpras & K3",
        priority: "info",
        dateLabel: "Bawaan Sistem",
        content:
          "Jika menemukan kebocoran, lampu/AC bermasalah, gangguan lift, atau lantai licin, segera amankan area lalu dokumentasikan melalui foto/video dengan keterangan lokasi lantai yang jelas.",
        pinned: false
      }
    ],
    guides: workdayGuides,
    updatedAt: "",
    updatedBy: ""
  };
}

function normalizeInfoBoard(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const personnel = Array.isArray(src.personnel)
    ? src.personnel
        .filter((p) => p && typeof p === "object" && String(p.name || "").trim())
        .map((p, idx) => ({
          id: String(p.id || `p_${idx}`),
          name: String(p.name || "").trim(),
          role: String(p.role || "Personil CS").trim(),
          shift: String(p.shift || "-").trim(),
          zone: String(p.zone || "-").trim(),
          whatsapp: String(p.whatsapp || "").trim(),
          note: String(p.note || "").trim()
        }))
    : [];

  const announcements = Array.isArray(src.announcements)
    ? src.announcements
        .filter((a) => a && typeof a === "object" && String(a.title || "").trim())
        .map((a, idx) => ({
          id: String(a.id || `a_${idx}`),
          title: String(a.title || "").trim(),
          priority: ["penting", "pengingat", "info"].includes(a.priority) ? a.priority : "info",
          dateLabel: String(a.dateLabel || "").trim(),
          content: String(a.content || "").trim(),
          pinned: Boolean(a.pinned),
          updatedAtTs: Number(a.updatedAtTs) > 0 ? Number(a.updatedAtTs) : 0,
          updatedByUid: String(a.updatedByUid || "").trim()
        }))
    : [];

  const guides = Array.isArray(src.guides)
    ? src.guides
        .filter((g) => g && typeof g === "object" && String(g.title || "").trim())
        .map((g, idx) => ({
          id: String(g.id || `g_${idx}`),
          title: String(g.title || "").trim(),
          category: String(g.category || "Panduan Kerja").trim(),
          sessionId: String(g.sessionId || "").trim(),
          steps: Array.isArray(g.steps)
            ? g.steps.map((st) => String(st || "").trim()).filter(Boolean)
            : String(g.steps || "")
                .split(/\n+/)
                .map((st) => st.trim())
                .filter(Boolean)
        }))
    : [];

  return {
    personnel,
    announcements,
    guides,
    updatedAt: String(src.updatedAt || "").trim(),
    updatedBy: String(src.updatedBy || "").trim()
  };
}

function getCurrentInfoBoard() {
  if (infoBoardLoadedFromServer && infoBoardState) {
    return infoBoardState;
  }
  return buildDefaultInfoBoard();
}

function cloneBoardForEdit() {
  const cur = getCurrentInfoBoard();
  return {
    personnel: cur.personnel.map((p) => ({ ...p })),
    announcements: cur.announcements.map((a) => ({ ...a })),
    guides: cur.guides.map((g) => ({ ...g, steps: [...g.steps] })),
    updatedAt: cur.updatedAt,
    updatedBy: cur.updatedBy
  };
}

// --- V63 Level 1: Deteksi Update Himbauan Real-Time & Konfirmasi Dibaca ---
function getAckStorageKey(uid) {
  return `wdh_ack_ann_${uid || "anon"}`;
}

function getAnnouncementSig(a) {
  if (!a || typeof a !== "object") return "";
  const base = `${a.id || ""}|${a.priority || ""}|${a.title || ""}|${a.dateLabel || ""}|${a.content || ""}|${a.pinned ? 1 : 0}`;
  let h = 5381;
  for (let i = 0; i < base.length; i++) {
    h = ((h << 5) + h + base.charCodeAt(i)) >>> 0;
  }
  return a.updatedAtTs ? `${a.updatedAtTs}_${h.toString(36)}` : `h_${h.toString(36)}`;
}

function isSystemDefaultAnnouncement(a) {
  return (
    String(a?.id || "").startsWith("ann-default-") &&
    String(a?.dateLabel || "").trim() === "Bawaan Sistem"
  );
}

function loadAckAnnouncementsForUser(uid, serverAck) {
  const merged = {};
  try {
    const raw = localStorage.getItem(getAckStorageKey(uid));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        Object.entries(parsed).forEach(([k, v]) => {
          if (v && typeof v === "object" && v.sig) merged[k] = v;
        });
      }
    }
  } catch (_) {}
  if (serverAck && typeof serverAck === "object") {
    Object.entries(serverAck).forEach(([k, v]) => {
      if (!v || typeof v !== "object" || !v.sig) return;
      const cur = merged[k];
      if (!cur || Number(v.readAt || 0) >= Number(cur.readAt || 0)) {
        merged[k] = v;
      }
    });
  }
  ackAnnouncementsMap = merged;
  try {
    localStorage.setItem(getAckStorageKey(uid), JSON.stringify(ackAnnouncementsMap));
  } catch (_) {}
}

function isAnnouncementAckedByMe(a) {
  if (!a || !a.id) return true;
  const sig = getAnnouncementSig(a);
  return ackAnnouncementsMap[a.id]?.sig === sig;
}

function isAnnouncementMandatoryForUser(a) {
  if (!currentUser || !infoBoardLoadedFromServer) return false;
  if (!a || a.priority !== "penting") return false;
  if (isSystemDefaultAnnouncement(a)) return false;
  if (isSpvUser && a.updatedByUid && a.updatedByUid === currentUser.uid) return false;
  return !isAnnouncementAckedByMe(a);
}

async function markAnnouncementAcknowledged(ann) {
  if (!currentUser || !ann || !ann.id) return;
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  const entry = {
    sig: getAnnouncementSig(ann),
    readAt: now.getTime(),
    readAtText: `${dd}-${mm}-${yyyy} ${formatTimeWIB(now)} WIB`,
    title: String(ann.title || "").slice(0, 120)
  };
  ackAnnouncementsMap[ann.id] = entry;
  try {
    localStorage.setItem(getAckStorageKey(currentUser.uid), JSON.stringify(ackAnnouncementsMap));
  } catch (_) {}
  try {
    if (currentProfile) {
      currentProfile.ackAnnouncements = {
        ...(currentProfile.ackAnnouncements || {}),
        [ann.id]: entry
      };
    }
    await setDoc(
      doc(db, "users", currentUser.uid),
      { ackAnnouncements: { [ann.id]: entry } },
      { merge: true }
    );
  } catch (err) {
    console.warn("Konfirmasi dibaca tersimpan lokal (Firestore tidak mengizinkan field):", err?.code || err?.message || err);
  }
}

function getAnnouncementAckStatsForSpv(ann) {
  const sig = getAnnouncementSig(ann);
  const members = Object.values(allUsersMap || {}).filter((u) => {
    const email = String(u?.email || "").toLowerCase().trim();
    if (!email || EXCLUDED_SPV_EMAILS.includes(email)) return false;
    if (email === PRIMARY_SPV_EMAIL || u.role === "spv") return false;
    return true;
  });
  const readList = [];
  const unreadList = [];
  members.forEach((u) => {
    const rec = u.ackAnnouncements && u.ackAnnouncements[ann.id];
    if (rec && rec.sig === sig) {
      readList.push({ name: u.name || u.email || "Personil", readAtText: rec.readAtText || "" });
    } else {
      unreadList.push({ name: u.name || u.email || "Personil" });
    }
  });
  readList.sort((a, b) => a.name.localeCompare(b.name, "id"));
  unreadList.sort((a, b) => a.name.localeCompare(b.name, "id"));
  return { total: members.length, readList, unreadList };
}

function buildAnnouncementSigMap(board) {
  const map = {};
  (board?.announcements || []).forEach((a) => {
    map[a.id] = {
      sig: getAnnouncementSig(a),
      priority: a.priority,
      title: a.title,
      content: a.content,
      dateLabel: a.dateLabel,
      updatedByUid: a.updatedByUid || ""
    };
  });
  return map;
}

function renderMandatoryAckModal() {
  const modal = document.getElementById("infoAckModal");
  if (!modal) return;
  if (!pendingAckQueue.length) {
    modal.classList.add("hidden");
    return;
  }
  const board = getCurrentInfoBoard();
  // Prune IDs that no longer exist or are already acked
  pendingAckQueue = pendingAckQueue.filter((id) => {
    const found = board.announcements.find((a) => a.id === id);
    return found && isAnnouncementMandatoryForUser(found);
  });
  if (!pendingAckQueue.length) {
    modal.classList.add("hidden");
    return;
  }
  const currentAnn = board.announcements.find((a) => a.id === pendingAckQueue[0]);
  if (!currentAnn) {
    modal.classList.add("hidden");
    return;
  }
  const countEl = document.getElementById("infoAckCounter");
  const titleEl = document.getElementById("infoAckTitle");
  const dateEl = document.getElementById("infoAckDate");
  const bodyEl = document.getElementById("infoAckBody");
  const btnEl = document.getElementById("btnConfirmInfoAck");
  if (countEl) {
    countEl.textContent = pendingAckQueue.length > 1
      ? `PENTING • 1 dari ${pendingAckQueue.length} belum dibaca`
      : "HIMBAUAN PENTING";
  }
  if (titleEl) titleEl.textContent = currentAnn.title;
  if (dateEl) dateEl.textContent = currentAnn.dateLabel || "";
  if (bodyEl) bodyEl.textContent = currentAnn.content;
  if (btnEl) {
    btnEl.disabled = false;
    btnEl.dataset.annId = currentAnn.id;
    btnEl.textContent = pendingAckQueue.length > 1
      ? "✓ Sudah Dibaca & Lanjut"
      : "✓ Sudah Dibaca & Paham";
  }
  modal.classList.remove("hidden");
}

function checkMandatoryAnnouncementModal() {
  if (!currentUser || !infoBoardLoadedFromServer) return;
  const board = getCurrentInfoBoard();
  const unreadIds = board.announcements
    .filter((a) => isAnnouncementMandatoryForUser(a))
    .map((a) => a.id);
  pendingAckQueue = unreadIds;
  renderMandatoryAckModal();
}

function notifyAnnouncementUpdates(prevMap, nextBoard) {
  if (!prevMap || !nextBoard) return;
  const fresh = [];
  (nextBoard.announcements || []).forEach((a) => {
    if (isSystemDefaultAnnouncement(a)) return;
    const sig = getAnnouncementSig(a);
    const old = prevMap[a.id];
    if (!old || old.sig !== sig) {
      if (a.updatedByUid && a.updatedByUid === currentUser?.uid && Date.now() - justSavedInfoAt < 10000) {
        return;
      }
      fresh.push(a);
    }
  });
  if (!fresh.length) return;
  const batch = fresh.slice(0, 3);
  if (isNotifEnabled()) playReminderChime();
  batch.forEach((a) => {
    const prefix = a.priority === "penting" ? "🚨 PENTING: " : a.priority === "pengingat" ? "📌 Pengingat: " : "ℹ️ Info Baru: ";
    const snippet = String(a.content || "").replace(/\s+/g, " ").slice(0, 140);
    const more = String(a.content || "").length > 140 ? "..." : "";
    showInAppToast(
      `${prefix}${a.title}`,
      `${escapeHtml(snippet + more)}<div style="margin-top:6px; font-size:0.78rem; color:#5eead4;">Buka menu Info &amp; Panduan Kerja → Himbauan untuk detail.</div>`,
      a.priority === "penting" ? 10000 : 7500
    );
    showSystemNotification(
      `${prefix}${a.title}`,
      snippet + more,
      false,
      {
        tag: `cs-info-${a.id}`,
        renotify: true,
        requireInteraction: a.priority === "penting",
        data: {
          kind: "info-announcement",
          targetUrl: "./index.html?view=viewJadwal&infoTab=himbauan",
          infoTab: "himbauan",
          announcementId: a.id
        }
      }
    );
  });
}

function listenSettingsGeneral() {
  if (unsubSettingsGeneral) {
    unsubSettingsGeneral();
    unsubSettingsGeneral = null;
  }
  unsubSettingsGeneral = onSnapshot(
    doc(db, "settings", "general"),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() || {};
      if (data.gasUrl) systemConfig.gasUrl = data.gasUrl;
      if (data.driveFolderUrl !== undefined) systemConfig.driveFolderUrl = data.driveFolderUrl;
      if (Array.isArray(data.spvEmails) && data.spvEmails.length) {
        systemConfig.spvEmails = sanitizeSpvEmails(data.spvEmails);
      }
      if (data.infoBoard && typeof data.infoBoard === "object") {
        const nextBoard = normalizeInfoBoard(data.infoBoard);
        const prevSigMap = lastAnnouncementSigMap;
        infoBoardState = nextBoard;
        infoBoardLoadedFromServer = true;
        if (prevSigMap !== null) {
          notifyAnnouncementUpdates(prevSigMap, nextBoard);
        }
        lastAnnouncementSigMap = buildAnnouncementSigMap(nextBoard);
        checkMandatoryAnnouncementModal();
      }
      renderInfoBoard();
    },
    (err) => {
      console.warn("Gagal sinkronisasi real-time settings/general:", err);
    }
  );
}

async function saveInfoBoardToFirestore(nextBoard) {
  if (!isSpvUser) {
    throw new Error("Hanya akun SPV yang dapat mengubah informasi ini.");
  }
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  const payload = {
    personnel: nextBoard.personnel,
    announcements: nextBoard.announcements,
    guides: nextBoard.guides,
    updatedAt: `${dd}-${mm}-${yyyy} ${formatTimeWIB(now)} WIB`,
    updatedBy: currentProfile?.name || "SPV"
  };

  justSavedInfoAt = Date.now();
  await setDoc(doc(db, "settings", "general"), { infoBoard: payload }, { merge: true });
  infoBoardState = normalizeInfoBoard(payload);
  infoBoardLoadedFromServer = true;
  lastAnnouncementSigMap = buildAnnouncementSigMap(infoBoardState);
  renderInfoBoard();
}

function setActiveInfoTab(tabKey) {
  activeInfoTab = ["personil", "himbauan", "panduan"].includes(tabKey) ? tabKey : "personil";
  const tabMap = {
    personil: { btn: "infoTabPersonil", pane: "infoPanePersonil" },
    himbauan: { btn: "infoTabHimbauan", pane: "infoPaneHimbauan" },
    panduan: { btn: "infoTabPanduan", pane: "infoPanePanduan" }
  };
  Object.entries(tabMap).forEach(([key, ids]) => {
    const isAct = key === activeInfoTab;
    const b = document.getElementById(ids.btn);
    const p = document.getElementById(ids.pane);
    if (b) {
      b.classList.toggle("active", isAct);
      b.setAttribute("aria-selected", String(isAct));
    }
    if (p) {
      p.classList.toggle("hidden", !isAct);
    }
  });
}

function formatWaLink(rawPhone, name) {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (!digits) return "";
  const phone = digits.startsWith("0") ? "62" + digits.slice(1) : digits;
  const msg = encodeURIComponent(`Halo ${name || "rekan"}, koordinasi tugas CS In-House InKes WDH.`);
  return `https://wa.me/${phone}?text=${msg}`;
}

function renderInfoBoard() {
  const metaEl = document.getElementById("infoBoardUpdatedMeta");
  const selfEl = document.getElementById("infoSelfSummary");
  const pList = document.getElementById("infoPersonilList");
  const hList = document.getElementById("infoHimbauanList");
  const gList = document.getElementById("infoPanduanList");
  if (!pList || !hList || !gList) return;

  const board = getCurrentInfoBoard();
  const canEdit = Boolean(isSpvUser);

  ["infoPersonilToolbar", "infoHimbauanToolbar", "infoPanduanToolbar"].forEach((tid) => {
    const tb = document.getElementById(tid);
    if (tb) tb.classList.toggle("hidden", !canEdit);
  });

  if (metaEl) {
    metaEl.textContent =
      infoBoardLoadedFromServer && board.updatedAt
        ? `Diperbarui: ${board.updatedAt}${board.updatedBy ? ` oleh ${board.updatedBy}` : ""}`
        : "Menampilkan data awal sistem — SPV dapat mengedit langsung dari halaman ini.";
  }

  // Update tab label counts concisely (plain text)
  const tabH = document.getElementById("infoTabHimbauan");
  if (tabH) tabH.textContent = `Himbauan (${board.announcements.length})`;
  const tabP = document.getElementById("infoTabPersonil");
  if (tabP) tabP.textContent = board.personnel.length ? `Info Personil (${board.personnel.length})` : "Info Personil";
  const tabG = document.getElementById("infoTabPanduan");
  if (tabG) tabG.textContent = `Panduan Kerja (${board.guides.length})`;

  // Self summary line
  if (selfEl && currentProfile) {
    const roleText = isSpvUser ? "SPV" : isLeaderUser ? "Leader CS" : "Personil CS";
    selfEl.innerHTML = `
      <div>
        <strong>${escapeHtml(currentProfile.name)}</strong> (${escapeHtml(roleText)}) • ${escapeHtml(currentProfile.shift || "-")} • ${escapeHtml(currentProfile.zone || "-")}
      </div>
      <button type="button" id="btnInfoEditSelfProfile" class="info-text-btn">Edit Profil</button>
    `;
    document.getElementById("btnInfoEditSelfProfile")?.addEventListener("click", openProfileModal);
  }

  // 1. Render Informasi Personil
  if (!board.personnel.length) {
    pList.innerHTML = canEdit
      ? `<div class="info-empty">Belum ada daftar personil yang dipublikasikan. Klik <strong>+ Tambah Personil</strong> atau <strong>↺ Tarik dari Akun Login</strong> di atas untuk mengisi daftar tim agar bisa dilihat semua personil.</div>`
      : `<div class="info-empty">Daftar informasi personil belum dipublikasikan oleh SPV.</div>`;
  } else {
    pList.innerHTML = board.personnel
      .map((p) => {
        const waUrl = formatWaLink(p.whatsapp, p.name);
        const waHtml = waUrl
          ? `<a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="info-text-btn wa">Chat WA (${escapeHtml(p.whatsapp)})</a>`
          : "";
        const roleLower = String(p.role || "").toLowerCase();
        const isSpvPersonilCard = /\bspv\b|supervisor/.test(roleLower) && !/\bleader\b/.test(roleLower);
        const spvActions = canEdit
          ? `<button type="button" class="info-text-btn secondary" data-info-action="edit" data-mode="personil" data-id="${escapeHtml(p.id)}">Edit</button>
             <button type="button" class="info-text-btn danger" data-info-action="delete" data-mode="personil" data-id="${escapeHtml(p.id)}">Hapus</button>`
          : "";
        return `
          <div class="info-row${isSpvPersonilCard ? " is-spv-card" : ""}">
            <div class="info-row-head">
              <span class="info-row-title">${escapeHtml(p.name)}</span>
              <span class="info-role-plain">${escapeHtml(p.role || "Personil CS")}</span>
            </div>
            <div class="info-row-sub">${escapeHtml(p.shift || "-")} • Area: ${escapeHtml(p.zone || "-")}</div>
            ${p.note ? `<div class="info-row-body">${escapeHtml(p.note)}</div>` : ""}
            ${waHtml || spvActions ? `<div class="info-row-actions">${waHtml}${spvActions}</div>` : ""}
          </div>
        `;
      })
      .join("");
  }

  // 2. Render Himbauan
  if (!board.announcements.length) {
    hList.innerHTML = `<div class="info-empty">Belum ada himbauan aktif saat ini.</div>`;
  } else {
    const prioRank = { penting: 0, pengingat: 1, info: 2 };
    const prioLabel = { penting: "PENTING", pengingat: "PENGINGAT", info: "INFO" };
    const sorted = [...board.announcements].sort((a, b) => {
      if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
      return (prioRank[a.priority] ?? 2) - (prioRank[b.priority] ?? 2);
    });
    hList.innerHTML = sorted
      .map((a) => {
        let ackHtml = "";
        if (infoBoardLoadedFromServer && a.priority === "penting" && !isSystemDefaultAnnouncement(a)) {
          if (canEdit) {
            const stats = getAnnouncementAckStatsForSpv(a);
            const isAckOpen = Boolean(expandedAckIds[a.id]);
            const readNames = stats.readList.map((r) => `${escapeHtml(r.name)}${r.readAtText ? ` <span class="info-ack-time">(${escapeHtml(r.readAtText)})</span>` : ""}`).join(", ");
            const unreadNames = stats.unreadList.map((r) => escapeHtml(r.name)).join(", ");
            const detailList = isAckOpen
              ? `<div class="info-ack-detail">
                   <div><strong>Sudah baca (${stats.readList.length}):</strong> ${readNames || "-"}</div>
                   <div style="margin-top:3px;"><strong>Belum baca (${stats.unreadList.length}):</strong> ${unreadNames || "-"}</div>
                 </div>`
              : "";
            ackHtml = stats.total > 0
              ? `<div class="info-ack-bar">
                   <span class="info-ack-status">Dibaca: <strong>${stats.readList.length}/${stats.total}</strong> personil</span>
                   <button type="button" class="info-text-btn secondary" data-ack-toggle="${escapeHtml(a.id)}">${isAckOpen ? "Tutup daftar ▴" : "Lihat daftar ▾"}</button>
                 </div>${detailList}`
              : `<div class="info-ack-bar"><span class="info-ack-status">Status baca muncul setelah data akun dimuat.</span></div>`;
          } else if (isAnnouncementAckedByMe(a)) {
            ackHtml = `<div class="info-ack-bar"><span class="info-ack-status done">✓ Sudah dibaca${ackAnnouncementsMap[a.id]?.readAtText ? ` • ${escapeHtml(ackAnnouncementsMap[a.id].readAtText)}` : ""}</span></div>`;
          } else {
            ackHtml = `<div class="info-ack-bar">
                         <span class="info-ack-status unread">• Belum dikonfirmasi</span>
                         <button type="button" class="info-text-btn" data-ack-confirm="${escapeHtml(a.id)}">✓ Sudah Dibaca &amp; Paham</button>
                       </div>`;
          }
        }
        const spvActions = canEdit
          ? `<div class="info-row-actions">
               <button type="button" class="info-text-btn secondary" data-info-action="edit" data-mode="himbauan" data-id="${escapeHtml(a.id)}">Edit</button>
               <button type="button" class="info-text-btn danger" data-info-action="delete" data-mode="himbauan" data-id="${escapeHtml(a.id)}">Hapus</button>
             </div>`
          : "";
        const prioClass = ["penting", "pengingat", "info"].includes(String(a.priority || "").toLowerCase())
          ? String(a.priority).toLowerCase()
          : "info";
        return `
          <div class="info-row prio-${prioClass}">
            <div class="info-row-head">
              <span class="info-priority-plain ${escapeHtml(a.priority)}">${a.pinned ? "📌 " : ""}${escapeHtml(prioLabel[a.priority] || "INFO")}</span>
              ${a.dateLabel ? `<span class="info-row-sub">${escapeHtml(a.dateLabel)}</span>` : ""}
            </div>
            <div class="info-row-title">${escapeHtml(a.title)}</div>
            <div class="info-row-body">${escapeHtml(a.content)}</div>
            ${ackHtml}
            ${spvActions}
          </div>
        `;
      })
      .join("");
  }

  // 3. Render Panduan Kerja (collapsible mobile-friendly accordion)
  if (!board.guides.length) {
    gList.innerHTML = `<div class="info-empty">Belum ada panduan kerja yang ditambahkan.</div>`;
  } else {
    const activeSlot = getCurrentActiveSession(new Date());
    const hasAnyExpanded = board.guides.some((g) => expandedGuideIds[g.id]);
    if (!hasAnyExpanded && board.guides.length > 0) {
      const matchActive = activeSlot ? board.guides.find((g) => g.sessionId === activeSlot.id) : null;
      expandedGuideIds[(matchActive || board.guides[0]).id] = true;
    }

    gList.innerHTML = board.guides
      .map((g) => {
        const isOpen = Boolean(expandedGuideIds[g.id]);
        const isActiveNow = activeSlot && g.sessionId && g.sessionId === activeSlot.id;
        const stepsHtml = g.steps.length
          ? `<ol class="info-guide-steps">${g.steps.map((st) => `<li>${escapeHtml(st)}</li>`).join("")}</ol>`
          : `<div class="info-row-sub">Belum ada rincian langkah.</div>`;
        const spvActions = canEdit
          ? `<div class="info-row-actions">
               <button type="button" class="info-text-btn secondary" data-info-action="edit" data-mode="panduan" data-id="${escapeHtml(g.id)}">Edit</button>
               <button type="button" class="info-text-btn danger" data-info-action="delete" data-mode="panduan" data-id="${escapeHtml(g.id)}">Hapus</button>
             </div>`
          : "";
        return `
          <div class="info-row">
            <button type="button" class="info-accordion-btn" data-guide-toggle="${escapeHtml(g.id)}" aria-expanded="${String(isOpen)}">
              <div>
                <div class="info-row-title">${escapeHtml(g.title)}${isActiveNow ? `<span class="info-active-tag">• Aktif sekarang</span>` : ""}</div>
                <div class="info-row-sub">${escapeHtml(g.category || "Panduan Kerja")} • ${g.steps.length} poin</div>
              </div>
              <span class="info-accordion-chevron" aria-hidden="true">${isOpen ? "▴" : "▾"}</span>
            </button>
            <div class="${isOpen ? "" : "hidden"}">
              ${stepsHtml}
              ${spvActions}
            </div>
          </div>
        `;
      })
      .join("");
  }
}

function openInfoEditorModal(mode, itemId = null) {
  if (!isSpvUser) return;
  const modal = document.getElementById("infoBoardEditorModal");
  const titleEl = document.getElementById("infoEditorTitle");
  const bodyEl = document.getElementById("infoEditorBody");
  const fbEl = document.getElementById("infoEditorFeedback");
  if (!modal || !titleEl || !bodyEl) return;

  infoEditorCtx = { mode, id: itemId };
  if (fbEl) {
    fbEl.textContent = "";
    fbEl.style.color = "";
  }

  const board = getCurrentInfoBoard();

  if (mode === "personil") {
    const existing = itemId ? board.personnel.find((p) => p.id === itemId) : null;
    titleEl.textContent = existing ? "Edit Informasi Personil" : "Tambah Informasi Personil";
    bodyEl.innerHTML = `
      <div class="form-group">
        <label for="ieName">Nama Personil</label>
        <input type="text" id="ieName" value="${escapeHtml(existing?.name || "")}" placeholder="Nama lengkap / panggilan kerja" />
      </div>
      <div class="form-grid" style="margin-top:10px;">
        <div class="form-group">
          <label for="ieRole">Peran / Jabatan</label>
          <input type="text" id="ieRole" value="${escapeHtml(existing?.role || "Personil CS")}" placeholder="SPV / Leader CS / Personil CS" />
        </div>
        <div class="form-group">
          <label for="ieShift">Shift / Jam Kerja</label>
          <input type="text" id="ieShift" value="${escapeHtml(existing?.shift || "")}" placeholder="Contoh: Long Shift (06:00)" />
        </div>
      </div>
      <div class="form-grid" style="margin-top:10px;">
        <div class="form-group">
          <label for="ieZone">Area / Zona Tugas</label>
          <input type="text" id="ieZone" value="${escapeHtml(existing?.zone || "")}" placeholder="Contoh: Lt.1 - Lt.4 / Gedung RK" />
        </div>
        <div class="form-group">
          <label for="ieWa">Nomor WhatsApp (opsional)</label>
          <input type="tel" id="ieWa" value="${escapeHtml(existing?.whatsapp || "")}" placeholder="0812..." />
        </div>
      </div>
      <div class="form-group" style="margin-top:10px;">
        <label for="ieNote">Catatan / Info Tambahan (opsional)</label>
        <textarea id="ieNote" rows="2" placeholder="Contoh: Penanggung jawab kunci Lt.1 & B2 / Status aktif">${escapeHtml(existing?.note || "")}</textarea>
      </div>
    `;
  } else if (mode === "himbauan") {
    const existing = itemId ? board.announcements.find((a) => a.id === itemId) : null;
    const todayDmy = (() => {
      const d = new Date();
      return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
    })();
    titleEl.textContent = existing ? "Edit Himbauan" : "Tambah Himbauan";
    bodyEl.innerHTML = `
      <div class="form-group">
        <label for="ieAnnTitle">Judul Himbauan</label>
        <input type="text" id="ieAnnTitle" value="${escapeHtml(existing?.title || "")}" placeholder="Judul singkat pengumuman" />
      </div>
      <div class="form-grid" style="margin-top:10px;">
        <div class="form-group">
          <label for="ieAnnPrio">Prioritas</label>
          <select id="ieAnnPrio">
            <option value="penting" ${existing?.priority === "penting" ? "selected" : ""}>Penting</option>
            <option value="pengingat" ${!existing || existing?.priority === "pengingat" ? "selected" : ""}>Pengingat</option>
            <option value="info" ${existing?.priority === "info" ? "selected" : ""}>Info Umum</option>
          </select>
          <small class="info-hint-note" style="display:block; margin-top:4px;">Prioritas <b>Penting</b> otomatis mengirim notifikasi &amp; konfirmasi wajib Sudah Dibaca.</small>
        </div>
        <div class="form-group">
          <label for="ieAnnDate">Label Tanggal</label>
          <input type="text" id="ieAnnDate" value="${escapeHtml(existing?.dateLabel || todayDmy)}" placeholder="Contoh: 25-12-2026" />
        </div>
      </div>
      <div class="form-group" style="margin-top:10px;">
        <label for="ieAnnContent">Isi Himbauan</label>
        <textarea id="ieAnnContent" rows="4" placeholder="Tulis himbauan atau arahan operasional untuk seluruh personil...">${escapeHtml(existing?.content || "")}</textarea>
      </div>
      <label style="display:flex; align-items:center; gap:8px; margin-top:10px; font-size:0.86rem; cursor:pointer;">
        <input type="checkbox" id="ieAnnPinned" ${existing?.pinned ? "checked" : ""} />
        <span>Sematkan di bagian paling atas</span>
      </label>
    `;
  } else {
    const existing = itemId ? board.guides.find((g) => g.id === itemId) : null;
    titleEl.textContent = existing ? "Edit Panduan Kerja" : "Tambah Panduan Kerja";
    bodyEl.innerHTML = `
      <div class="form-group">
        <label for="ieGuideTitle">Judul Panduan</label>
        <input type="text" id="ieGuideTitle" value="${escapeHtml(existing?.title || "")}" placeholder="Contoh: Jadwal Pagi 1 | Opening Routine" />
      </div>
      <div class="form-group" style="margin-top:10px;">
        <label for="ieGuideCat">Kategori / Waktu</label>
        <input type="text" id="ieGuideCat" value="${escapeHtml(existing?.category || "Panduan Kerja")}" placeholder="Contoh: Jadwal Rutin / SOP Kebersihan / K3" />
      </div>
      <div class="form-group" style="margin-top:10px;">
        <label for="ieGuideSteps">Poin Panduan (1 baris = 1 langkah)</label>
        <textarea id="ieGuideSteps" rows="6" placeholder="Tulis setiap langkah di baris terpisah...">${escapeHtml((existing?.steps || []).join("\n"))}</textarea>
      </div>
    `;
  }

  modal.classList.remove("hidden");
}

function closeInfoEditorModal() {
  infoEditorCtx = null;
  document.getElementById("infoBoardEditorModal")?.classList.add("hidden");
}

async function handleSaveInfoEditor() {
  if (!isSpvUser || !infoEditorCtx) return;
  const fbEl = document.getElementById("infoEditorFeedback");
  const saveBtn = document.getElementById("btnSaveInfoEditor");
  const { mode, id } = infoEditorCtx;
  const next = cloneBoardForEdit();

  if (mode === "personil") {
    const name = (document.getElementById("ieName")?.value || "").trim();
    if (!name) {
      if (fbEl) { fbEl.style.color = "#b91c1c"; fbEl.textContent = "Nama personil wajib diisi."; }
      return;
    }
    const entry = {
      id: id || `p_${Date.now()}`,
      name,
      role: (document.getElementById("ieRole")?.value || "").trim() || "Personil CS",
      shift: (document.getElementById("ieShift")?.value || "").trim() || "-",
      zone: (document.getElementById("ieZone")?.value || "").trim() || "-",
      whatsapp: (document.getElementById("ieWa")?.value || "").trim(),
      note: (document.getElementById("ieNote")?.value || "").trim()
    };
    const idx = id ? next.personnel.findIndex((p) => p.id === id) : -1;
    if (idx >= 0) next.personnel[idx] = entry;
    else next.personnel.push(entry);
  } else if (mode === "himbauan") {
    const title = (document.getElementById("ieAnnTitle")?.value || "").trim();
    const content = (document.getElementById("ieAnnContent")?.value || "").trim();
    if (!title || !content) {
      if (fbEl) { fbEl.style.color = "#b91c1c"; fbEl.textContent = "Judul dan isi himbauan wajib diisi."; }
      return;
    }
    const entry = {
      id: id || `a_${Date.now()}`,
      title,
      priority: document.getElementById("ieAnnPrio")?.value || "info",
      dateLabel: (document.getElementById("ieAnnDate")?.value || "").trim(),
      content,
      pinned: Boolean(document.getElementById("ieAnnPinned")?.checked),
      updatedAtTs: Date.now(),
      updatedByUid: currentUser?.uid || ""
    };
    const idx = id ? next.announcements.findIndex((a) => a.id === id) : -1;
    if (idx >= 0) next.announcements[idx] = entry;
    else next.announcements.unshift(entry);
  } else {
    const title = (document.getElementById("ieGuideTitle")?.value || "").trim();
    const steps = (document.getElementById("ieGuideSteps")?.value || "")
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!title || !steps.length) {
      if (fbEl) { fbEl.style.color = "#b91c1c"; fbEl.textContent = "Judul dan minimal 1 poin panduan wajib diisi."; }
      return;
    }
    const existing = id ? next.guides.find((g) => g.id === id) : null;
    const entry = {
      id: id || `g_${Date.now()}`,
      title,
      category: (document.getElementById("ieGuideCat")?.value || "").trim() || "Panduan Kerja",
      sessionId: existing?.sessionId || "",
      steps
    };
    const idx = id ? next.guides.findIndex((g) => g.id === id) : -1;
    if (idx >= 0) next.guides[idx] = entry;
    else next.guides.push(entry);
    expandedGuideIds[entry.id] = true;
  }

  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = "Menyimpan...";
  }
  if (fbEl) {
    fbEl.style.color = "#0f766e";
    fbEl.textContent = "⏳ Menyimpan ke server...";
  }

  try {
    await saveInfoBoardToFirestore(next);
    closeInfoEditorModal();
    showInAppToast("✅ Tersimpan", "Pembaruan informasi telah dipublikasikan untuk seluruh personil.", 4000);
  } catch (err) {
    if (fbEl) {
      fbEl.style.color = "#b91c1c";
      fbEl.textContent = "Gagal menyimpan: " + (err?.code || err?.message || err);
    }
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = "Simpan";
    }
  }
}

async function handleDeleteInfoItem(mode, id) {
  if (!isSpvUser || !id) return;
  const labelMap = { personil: "data personil", himbauan: "himbauan", panduan: "panduan kerja" };
  if (!confirm(`Hapus ${labelMap[mode] || "item"} ini dari tampilan seluruh personil?`)) return;

  const next = cloneBoardForEdit();
  if (mode === "personil") next.personnel = next.personnel.filter((p) => p.id !== id);
  else if (mode === "himbauan") next.announcements = next.announcements.filter((a) => a.id !== id);
  else next.guides = next.guides.filter((g) => g.id !== id);

  try {
    await saveInfoBoardToFirestore(next);
    showInAppToast("🗑️ Dihapus", "Item berhasil dihapus dan disinkronkan.", 3500);
  } catch (err) {
    alert("Gagal menghapus: " + (err?.code || err?.message || err));
  }
}

async function handleSyncPersonnelFromUsers() {
  if (!isSpvUser) return;
  const users = Object.values(allUsersMap || {});
  if (!users.length) {
    alert("Data akun personil belum selesai dimuat. Tunggu beberapa saat lalu coba lagi.");
    return;
  }

  const next = cloneBoardForEdit();
  const existingNoteMap = {};
  next.personnel.forEach((p) => {
    existingNoteMap[p.id] = p.note || "";
  });

  const synced = users
    .filter((u) => {
      const email = (u.email || "").toLowerCase().trim();
      return email && !EXCLUDED_SPV_EMAILS.includes(email);
    })
    .map((u) => {
      const email = (u.email || "").toLowerCase().trim();
      const isSpvAcc = email === PRIMARY_SPV_EMAIL;
      const isLeaderAcc = LEADER_EMAILS.includes(email);
      const role = isSpvAcc ? "Supervisor (SPV)" : isLeaderAcc ? "Leader CS" : "Personil CS";
      const pid = `u_${u.uid}`;
      return {
        id: pid,
        name: u.name || email.split("@")[0] || "Personil",
        role,
        shift: isSpvAcc ? "Supervisor (SPV)" : isLeaderAcc ? "Leader" : (u.shift || "-"),
        zone: u.zone || "-",
        whatsapp: u.whatsapp || "",
        note: existingNoteMap[pid] || ""
      };
    });

  const roleRank = (r) => (r.includes("SPV") ? 0 : r.includes("Leader") ? 1 : 2);
  synced.sort((a, b) => roleRank(a.role) - roleRank(b.role) || a.name.localeCompare(b.name, "id"));

  const manualEntries = next.personnel.filter((p) => !String(p.id || "").startsWith("u_"));
  if (!confirm(`Tarik ${synced.length} akun terdaftar ke daftar Info Personil untuk dilihat semua pengguna?`)) return;

  next.personnel = [...synced, ...manualEntries];
  try {
    await saveInfoBoardToFirestore(next);
    showInAppToast("✅ Tersinkron", `${synced.length} akun berhasil ditarik ke Info Personil.`, 4000);
  } catch (err) {
    alert("Gagal menyinkronkan: " + (err?.code || err?.message || err));
  }
}

function initInfoBoardControls() {
  if (infoBoardUiBound) return;
  infoBoardUiBound = true;

  document.querySelectorAll(".info-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => setActiveInfoTab(btn.dataset.infoTab || "personil"));
  });

  document.getElementById("btnAddInfoPersonil")?.addEventListener("click", () => openInfoEditorModal("personil"));
  document.getElementById("btnSyncInfoPersonil")?.addEventListener("click", handleSyncPersonnelFromUsers);
  document.getElementById("btnAddInfoHimbauan")?.addEventListener("click", () => openInfoEditorModal("himbauan"));
  document.getElementById("btnAddInfoPanduan")?.addEventListener("click", () => openInfoEditorModal("panduan"));

  document.getElementById("btnCloseInfoEditor")?.addEventListener("click", closeInfoEditorModal);
  document.getElementById("btnCancelInfoEditor")?.addEventListener("click", closeInfoEditorModal);
  document.getElementById("btnSaveInfoEditor")?.addEventListener("click", handleSaveInfoEditor);
  document.getElementById("infoBoardEditorModal")?.addEventListener("click", (e) => {
    if (e.target.id === "infoBoardEditorModal") closeInfoEditorModal();
  });
  if (!infoAckUiBound) {
    infoAckUiBound = true;
    document.getElementById("btnConfirmInfoAck")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      const annId = btn?.dataset?.annId || pendingAckQueue[0];
      if (!annId) return;
      const ann = getCurrentInfoBoard().announcements.find((x) => x.id === annId);
      if (!ann) {
        pendingAckQueue = pendingAckQueue.filter((x) => x !== annId);
        renderMandatoryAckModal();
        return;
      }
      btn.disabled = true;
      btn.textContent = "Menyimpan...";
      await markAnnouncementAcknowledged(ann);
      pendingAckQueue = pendingAckQueue.filter((x) => x !== annId);
      renderMandatoryAckModal();
      renderInfoBoard();
      if (!pendingAckQueue.length) {
        showInAppToast("✓ Terima kasih", "Himbauan penting telah dikonfirmasi sudah dibaca.", 3000);
      }
    });
  }

  const viewJadwal = document.getElementById("viewJadwal");
  viewJadwal?.addEventListener("click", (e) => {
    const ackToggleBtn = e.target.closest("[data-ack-toggle]");
    if (ackToggleBtn) {
      const aid = ackToggleBtn.getAttribute("data-ack-toggle");
      if (aid) {
        expandedAckIds[aid] = !expandedAckIds[aid];
        renderInfoBoard();
      }
      return;
    }
    const ackConfirmBtn = e.target.closest("[data-ack-confirm]");
    if (ackConfirmBtn) {
      const aid = ackConfirmBtn.getAttribute("data-ack-confirm");
      const ann = getCurrentInfoBoard().announcements.find((x) => x.id === aid);
      if (ann) {
        ackConfirmBtn.disabled = true;
        markAnnouncementAcknowledged(ann).then(() => {
          pendingAckQueue = pendingAckQueue.filter((x) => x !== aid);
          renderMandatoryAckModal();
          renderInfoBoard();
          showInAppToast("✓ Dikonfirmasi", "Himbauan ditandai sudah dibaca &amp; dipahami.", 3000);
        });
      }
      return;
    }
    const toggleBtn = e.target.closest("[data-guide-toggle]");
    if (toggleBtn) {
      const gid = toggleBtn.getAttribute("data-guide-toggle");
      if (gid) {
        expandedGuideIds[gid] = !expandedGuideIds[gid];
        renderInfoBoard();
      }
      return;
    }

    const actBtn = e.target.closest("[data-info-action]");
    if (!actBtn) return;
    const action = actBtn.getAttribute("data-info-action");
    const mode = actBtn.getAttribute("data-mode");
    const id = actBtn.getAttribute("data-id");
    if (action === "edit") openInfoEditorModal(mode, id);
    else if (action === "delete") handleDeleteInfoItem(mode, id);
  });
}

function listenMyTodayReports() {
  if (unsubMyRep) unsubMyRep();
  const todayKey = getTodayKey();
  const q = query(
    collection(db, "reports"),
    where("uid", "==", currentUser.uid),
    where("dateKey", "==", todayKey)
  );
  unsubMyRep = onSnapshot(q, (snap) => {
    const items = [];
    snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
    items.sort((a, b) => {
      const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
      const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
      if (tb !== ta) return tb - ta;
      return (b.timeStr || "").localeCompare(a.timeStr || "");
    });

    latestMyTodayReports = items;
    if (typeof renderSessionAreaChips === "function") renderSessionAreaChips();
    document.getElementById("myReportCountBadge").textContent = `${items.length} laporan`;
    renderTimelineList(document.getElementById("myReportsList"), items);
  });
}

function getDriveFallbackUrl(url) {
  const match = String(url || "").match(/drive\.google\.com\/thumbnail\?id=([-\w]+)/);
  return match ? `https://lh3.googleusercontent.com/d/${match[1]}=w1200` : "";
}

function renderTimelineList(container, items) {
  if (!items.length) {
    container.innerHTML = `<div class="empty-state">Belum ada laporan pekerjaan pada tanggal ini.</div>`;
    return;
  }

  container.innerHTML = items
    .map((item) => {
      const gallery = buildReportMediaList(item);
      const hasVideoItem = gallery.some((g) => isVideoMediaEntry(g, item));

      const thumbsHtml = gallery
        .map((g) => {
          const isVideo = isVideoMediaEntry(g, item);
          const codeBadge = g.verifyCode
            ? isSpvUser
              ? `<a href="cek.html?code=${encodeURIComponent(g.verifyCode)}" style="text-decoration:none; font-size:10px; font-family:monospace; font-weight:700; color:#0f766e; background:#f0fdfa; border:1px solid #99f6e4; border-radius:6px; padding:1px 6px;">✓ ${escapeHtml(g.verifyCode)}</a>`
              : `<span style="font-size:10px; font-family:monospace; font-weight:700; color:#0f766e; background:#f0fdfa; border:1px solid #99f6e4; border-radius:6px; padding:1px 6px;">✓ ${escapeHtml(g.verifyCode)}</span>`
            : "";

          if (isVideo) {
            const playUrl = g.videoUrl || g.driveUrl || g.photoUrl || item.videoUrl || item.driveUrl || "";
            const driveUrl = g.driveUrl || item.driveUrl || playUrl;
            const driveId = extractGoogleDriveFileId(driveUrl) || extractGoogleDriveFileId(playUrl);
            const fallbackPoster = getVideoPosterSvgDataUrl();
            const posterSrc = g.thumbnailUrl
              ? g.thumbnailUrl
              : driveId
                ? `https://drive.google.com/thumbnail?id=${driveId}&sz=w640`
                : fallbackPoster;
            const videoModalTitle = `${item.personName || "Personil"} — ${item.area || "-"} (${item.timeStr || "-"} WIB)`;

            return `
              <div style="display:flex; flex-direction:column; align-items:flex-start; gap:4px;">
                <div
                  class="video-thumb-card"
                  title="Ketuk untuk memutar video bukti laporan"
                  onclick="window.openVideoPlayer('${escapeHtml(playUrl)}', '${escapeHtml(driveUrl)}', '${escapeHtml(videoModalTitle)}')"
                >
                  <img
                    src="${escapeHtml(posterSrc)}"
                    onerror="this.onerror=null;this.src='${escapeHtml(fallbackPoster)}';"
                    alt="Video Bukti Laporan"
                  />
                  <span class="video-thumb-badge">🔴 VIDEO</span>
                  <div class="video-thumb-play"><span>▶</span></div>
                </div>
                ${codeBadge}
              </div>
            `;
          }

          const fallbackUrl = getDriveFallbackUrl(g.photoUrl);
          const onerrorAttr = fallbackUrl
            ? `onerror="if(!this.dataset.f){this.dataset.f='1';this.src='${escapeHtml(fallbackUrl)}';}"`
            : "";

          return `
            <div style="display:flex; flex-direction:column; align-items:flex-start; gap:4px;">
              <img
                src="${escapeHtml(g.photoUrl)}"
                ${onerrorAttr}
                alt="Bukti Laporan"
                class="report-thumb"
                title="Ketuk untuk zoom in / perbesar"
                onclick="window.openPhotoZoom(this.src, '${escapeHtml(item.personName)} — ${escapeHtml(item.area)} (${escapeHtml(item.timeStr)} WIB)')"
              />
              ${codeBadge}
            </div>
          `;
        })
        .join("");

      if (item.id) {
        window._timelineReportsMap[item.id] = item;
      }

      const shareLabel = hasVideoItem
        ? "📤 Bagikan Link Video ke WhatsApp"
        : `📤 Bagikan ${gallery.length > 1 ? `Semua Foto (${gallery.length})` : "Foto"} ke WhatsApp`;

      const shareGalleryBtnHtml =
        gallery.length > 0 && item.id
          ? `<div style="margin-top:8px;">
              <button
                type="button"
                class="btn-plain-wa"
                onclick="window.shareReportPhotosToWa('${escapeHtml(item.id)}', this)"
              >
                ${shareLabel}
              </button>
            </div>`
          : "";

      const zipBadgeHtml = item.zipFileName
        ? `<div style="margin-top:6px;"><a href="${escapeHtml(item.driveUrl || "#")}" target="_blank" rel="noopener" class="badge-teal">📦 Arsip ZIP: ${escapeHtml(item.zipFileName)}</a></div>`
        : "";

      const videoHeaderPill = hasVideoItem
        ? `<span style="background:#fef2f2; color:#dc2626; border:1px solid #fecaca; font-size:11px; font-weight:800; padding:2px 8px; border-radius:999px;">🔴 LAPORAN VIDEO</span>`
        : "";

      return `
        <div class="report-item">
          ${thumbsHtml ? `<div style="display:flex; gap:8px; flex-wrap:wrap;">${thumbsHtml}</div>` : ""}
          <div class="report-body">
            <div class="report-meta">
              <span class="report-time">🕒 ${escapeHtml(item.timeStr)} WIB</span>
              ${videoHeaderPill}
              <span class="badge-teal">${escapeHtml(item.sessionLabel)}</span>
            </div>
            <div class="report-area">Lokasi: ${escapeHtml(item.area)}</div>
            <div class="report-tasks"><b>Tugas:</b> ${escapeHtml((item.tasks || []).join(", ") || "-")}</div>
            <div class="report-note"><b>Keterangan:</b> ${escapeHtml(item.note || "-")}</div>
            ${shareGalleryBtnHtml}
            ${zipBadgeHtml}
          </div>
        </div>
      `;
    })
    .join("");
}

// =========================================================================
// 8. DASHBOARD MONITORING SPV (KLIK PERSONIL -> DETAIL ABSEN & FOTO/VIDEO)
// =========================================================================
function loadSpvMonitoringData(dateKey) {
  if (!isSpvUser) return;
  if (unsubSpvUsers) unsubSpvUsers();
  if (unsubSpvAtt) unsubSpvAtt();
  if (unsubSpvRep) unsubSpvRep();

  unsubSpvUsers = onSnapshot(collection(db, "users"), (usersSnap) => {
    allUsersMap = {};
    usersSnap.forEach((d) => {
      allUsersMap[d.id] = d.data();
    });
    renderSpvStaffGrid();
    if (typeof renderInfoBoard === "function") renderInfoBoard();
    if (selectedDetailUid) openSpvPersonDetail(selectedDetailUid);
  });

  const attQuery = query(collection(db, "attendance"), where("dateKey", "==", dateKey));
  unsubSpvAtt = onSnapshot(attQuery, (snap) => {
    spvAttendanceMap = {};
    snap.forEach((d) => {
      const data = d.data();
      spvAttendanceMap[data.uid] = data;
    });
    renderSpvStaffGrid();
    if (selectedDetailUid) openSpvPersonDetail(selectedDetailUid);
  });

  const repQuery = query(collection(db, "reports"), where("dateKey", "==", dateKey));
  unsubSpvRep = onSnapshot(repQuery, (snap) => {
    spvReportsList = [];
    snap.forEach((d) => spvReportsList.push({ id: d.id, ...d.data() }));
    renderSpvStaffGrid();
    if (selectedDetailUid) openSpvPersonDetail(selectedDetailUid);
  });
}

function buildStaffCardHtml(u, labelOverride = null, extraClass = "") {
  const att = spvAttendanceMap[u.uid];
  const userReports = spvReportsList.filter((r) => r.uid === u.uid);
  const isSelected = selectedDetailUid === u.uid;
  const avatarSrc = getSafeAvatar(u.photoUrl, u.name);
  const fallbackSrc = getFallbackAvatar(u.name);
  const shiftLabel = labelOverride || (u.shift === "Supervisor (SPV)" ? "Personil CS" : (u.shift || "-"));
  const safeUidAttr = escapeHtml(String(u.uid || "")).replace(/'/g, "&#39;");
  const extraCls = extraClass ? ` ${extraClass}` : "";

  return `
    <div class="staff-card ${isSelected ? "selected" : ""}${extraCls}" onclick="window.selectStaffForDetail('${safeUidAttr}')">
      <div class="staff-card-top">
        <img src="${escapeHtml(avatarSrc)}" onerror="this.src='${escapeHtml(fallbackSrc)}'" alt="${escapeHtml(u.name)}" />
        <div>
          <div class="staff-name">${escapeHtml(u.name)}</div>
          <div class="staff-sub">${escapeHtml(shiftLabel)} • ${escapeHtml(u.zone || "-")}</div>
        </div>
      </div>
      <div class="staff-badges">
        ${
          att
            ? `<span class="pill-hadir">✓ Masuk ${escapeHtml(att.clockInTime)} WIB</span>`
            : `<span class="pill-belum">✕ Belum Absen</span>`
        }
        <span class="pill-count">📸 ${userReports.length} Laporan</span>
      </div>
    </div>
  `;
}

function renderSpvStaffGrid() {
  const keyword = (document.getElementById("spvSearchInput").value || "").toLowerCase().trim();
  const allUsers = Object.values(allUsersMap);
  const getEmail = (u) => (u.email || "").toLowerCase().trim();

  // Hanya 1 profil SPV (khusnuladim3@gmail.com) & 1 Leader (khusnuladim4@gmail.com)
  const spvAcc = allUsers.find((u) => getEmail(u) === PRIMARY_SPV_EMAIL) || null;
  const leaderAcc = allUsers.find((u) => LEADER_EMAILS.includes(getEmail(u))) || null;

  // Pisahkan personil CS; sembunyikan akun SPV lama (khusnuladim@gmail.com) jika tidak ada absen/laporan
  const staffOnly = allUsers.filter((u) => {
    const email = getEmail(u);
    if (email === PRIMARY_SPV_EMAIL || LEADER_EMAILS.includes(email)) return false;
    if (EXCLUDED_SPV_EMAILS.includes(email)) {
      const hasAtt = !!spvAttendanceMap[u.uid];
      const hasRep = spvReportsList.some((r) => r.uid === u.uid);
      return hasAtt || hasRep;
    }
    return true;
  });

  // Hitung KPI dari akun aktif (SPV + Leader terdaftar + Personil CS)
  const countedUsers = [
    ...(spvAcc ? [spvAcc] : []),
    ...(leaderAcc ? [leaderAcc] : []),
    ...staffOnly
  ];
  const presentCount = countedUsers.filter((u) => !!spvAttendanceMap[u.uid]).length;
  document.getElementById("kpiTotalStaff").textContent = countedUsers.length;
  document.getElementById("kpiPresentStaff").textContent = presentCount;
  document.getElementById("kpiAbsentStaff").textContent = Math.max(0, countedUsers.length - presentCount);
  document.getElementById("kpiTotalReports").textContent = spvReportsList.length;

  // Render blok Profil SPV & Leader
  const leadershipGrid = document.getElementById("spvLeadershipGrid");
  if (leadershipGrid) {
    const cards = [];
    if (spvAcc) {
      cards.push(buildStaffCardHtml(spvAcc, "Supervisor (SPV)", "is-spv-card"));
    }
    if (leaderAcc) {
      cards.push(buildStaffCardHtml(leaderAcc, "Leader CS"));
    } else {
      cards.push(`
        <div class="staff-card leadership-placeholder">
          <div class="staff-card-top">
            <img src="${escapeHtml(getFallbackAvatar("Leader CS"))}" alt="Leader CS" />
            <div>
              <div class="staff-name">Leader CS</div>
              <div class="staff-sub">khusnuladim4@gmail.com • Belum login pertama</div>
            </div>
          </div>
          <div class="staff-badges">
            <span class="pill-belum">Menunggu akun login</span>
          </div>
        </div>
      `);
    }
    leadershipGrid.innerHTML = cards.join("");
  }

  // Render daftar Personil CS sesuai kata kunci pencarian
  const filtered = staffOnly.filter((u) => {
    if (!keyword) return true;
    return (
      (u.name || "").toLowerCase().includes(keyword) ||
      (u.zone || "").toLowerCase().includes(keyword) ||
      (u.shift || "").toLowerCase().includes(keyword)
    );
  });

  const grid = document.getElementById("spvStaffGrid");
  if (!filtered.length) {
    grid.innerHTML = `<div class="empty-state">Tidak ada data personil yang cocok.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((u) => buildStaffCardHtml(u)).join("");
}

window.selectStaffForDetail = (uid) => {
  selectedDetailUid = uid;
  renderSpvStaffGrid();
  openSpvPersonDetail(uid);
};

function openSpvPersonDetail(uid) {
  const user = allUsersMap[uid];
  if (!user) return;

  const panel = document.getElementById("spvDetailCard");
  panel.classList.remove("hidden");

  const att = spvAttendanceMap[uid];
  const userReports = spvReportsList
    .filter((r) => r.uid === uid)
    .sort((a, b) => {
      const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
      const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
      if (tb !== ta) return tb - ta;
      return (b.timeStr || "").localeCompare(a.timeStr || "");
    });

  const detailAvatar = document.getElementById("detailAvatar");
  const fallbackSrc = getFallbackAvatar(user.name);
  detailAvatar.onerror = () => {
    detailAvatar.src = fallbackSrc;
  };
  detailAvatar.src = getSafeAvatar(user.photoUrl, user.name);

  document.getElementById("detailName").textContent = user.name;
  const detailEmail = (user.email || "").toLowerCase().trim();
  const detailShiftLabel =
    detailEmail === PRIMARY_SPV_EMAIL
      ? "Supervisor (SPV)"
      : (LEADER_EMAILS.includes(detailEmail)
          ? "Leader CS"
          : (user.shift === "Supervisor (SPV)" ? "Personil CS" : (user.shift || "Personil")));
  document.getElementById("detailShiftBadge").textContent = detailShiftLabel;
  document.getElementById("detailMeta").textContent = `Zona: ${user.zone || "-"} • ${user.email || "-"}`;
  document.getElementById("detailAttendancePill").textContent = att
    ? `✅ Absen Masuk: Pukul ${att.clockInTime} WIB`
    : "⚠️ Belum melakukan absen masuk pada tanggal ini";

  const waBtn = document.getElementById("btnDetailWaRemind");
  waBtn.onclick = () => {
    const phone = String(user.whatsapp || "").replace(/\D/g, "").replace(/^0/, "62");
    const msg = encodeURIComponent(
      `Halo ${user.name}, mengingatkan untuk absen masuk dan update laporan foto/video pekerjaan rutin CS In-House sesuai jadwal hari ini ya. Terima kasih.`
    );
    window.open(phone ? `https://wa.me/${phone}?text=${msg}` : `https://wa.me/?text=${msg}`, "_blank");
  };

  renderTimelineList(document.getElementById("detailTimelineList"), userReports);
  panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

document.getElementById("btnCloseDetail").addEventListener("click", () => {
  selectedDetailUid = null;
  document.getElementById("spvDetailCard").classList.add("hidden");
  renderSpvStaffGrid();
});

// =========================================================================
// 9. EDIT PROFIL & FOTO PROFIL PERSONIL
// =========================================================================
document.getElementById("btnOpenProfile").addEventListener("click", openProfileModal);
document.getElementById("btnCloseProfileModal").addEventListener("click", () => {
  document.getElementById("profileModal").classList.add("hidden");
});

function openProfileModal() {
  syncShiftSelectOptions();
  pendingProfilePhotoDataUrl = null;
  const modalAvatar = document.getElementById("profileModalAvatar");
  const fallbackSrc = getFallbackAvatar(currentProfile.name);
  modalAvatar.onerror = () => {
    modalAvatar.src = fallbackSrc;
  };
  modalAvatar.src = getSafeAvatar(currentProfile.photoUrl || currentUser.photoURL, currentProfile.name);
  document.getElementById("profNameInput").value = currentProfile.name || "";

  let initialShift = currentProfile.shift || (isLeaderUser ? "Leader" : "Pagi (06:00 - 14:00)");
  if (!isSpvUser && initialShift === "Supervisor (SPV)") {
    initialShift = isLeaderUser ? "Leader" : "Pagi (06:00 - 14:00)";
  }
  if (!isLeaderUser && initialShift === "Leader") {
    initialShift = isSpvUser ? "Supervisor (SPV)" : "Pagi (06:00 - 14:00)";
  }
  document.getElementById("profShiftSelect").value = initialShift;
  document.getElementById("profZoneInput").value = currentProfile.zone || "";
  document.getElementById("profWaInput").value = currentProfile.whatsapp || "";
  document.getElementById("profileModal").classList.remove("hidden");
}

document.getElementById("btnChangeProfilePhoto").addEventListener("click", () => {
  document.getElementById("profilePhotoInput").click();
});

document.getElementById("profilePhotoInput").addEventListener("change", async (e) => {
  const file = (e.target.files || [])[0];
  if (!file) return;
  pendingProfilePhotoDataUrl = await compressImage(file, 320, 0.78, null);
  document.getElementById("profileModalAvatar").src = pendingProfilePhotoDataUrl;
});

document.getElementById("btnSaveProfile").addEventListener("click", async () => {
  const name = document.getElementById("profNameInput").value.trim();
  if (!name) {
    alert("Nama personil tidak boleh kosong.");
    return;
  }

  const btn = document.getElementById("btnSaveProfile");
  btn.disabled = true;
  btn.textContent = "⏳ Menyimpan profil...";

  try {
    let finalPhotoUrl = currentProfile.photoUrl || currentUser.photoURL || "";
    if (pendingProfilePhotoDataUrl) {
      finalPhotoUrl = pendingProfilePhotoDataUrl;
      if (systemConfig.gasUrl && systemConfig.driveFolderUrl) {
        try {
          const res = await fetch(systemConfig.gasUrl, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
              isProfilePhoto: true,
              parentFolderUrl: systemConfig.driveFolderUrl,
              fileName: `profil_${currentUser.uid}.jpg`,
              mimeType: "image/jpeg",
              base64Data: pendingProfilePhotoDataUrl
            })
          });
          const rawText = await res.text();
          const r = parseJsonSafe(rawText, "Respon GAS tidak valid.");
          if (r.status === "success" && r.imageUrl) finalPhotoUrl = r.imageUrl;
        } catch (_) {}
      }
    }

    let chosenShift = document.getElementById("profShiftSelect").value;
    if (!isSpvUser && (chosenShift === "Supervisor (SPV)" || !chosenShift)) {
      chosenShift = isLeaderUser ? "Leader" : "Pagi (06:00 - 14:00)";
    }
    if (!isLeaderUser && chosenShift === "Leader") {
      chosenShift = isSpvUser ? "Supervisor (SPV)" : "Pagi (06:00 - 14:00)";
    }

    const updates = {
      name: name,
      shift: chosenShift,
      zone: document.getElementById("profZoneInput").value.trim() || (isLeaderUser ? "Koordinasi Lapangan" : "Area Umum"),
      whatsapp: document.getElementById("profWaInput").value.trim(),
      photoUrl: finalPhotoUrl,
      role: isSpvUser ? "spv" : (isLeaderUser ? "leader" : "staff")
    };

    await setDoc(doc(db, "users", currentUser.uid), updates, { merge: true });
    currentProfile = { ...currentProfile, ...updates };
    updateHeaderProfileUI();
    document.getElementById("profileModal").classList.add("hidden");
  } catch (err) {
    alert("Gagal menyimpan profil: " + (err.code || err.message || err));
  } finally {
    btn.disabled = false;
    btn.textContent = "Simpan Profil";
  }
});

// =========================================================================
// 10. SIMPAN PENGATURAN SISTEM (KHUSUS SPV)
// =========================================================================
document.getElementById("btnSaveSystemConfig").addEventListener("click", async () => {
  if (!isSpvUser) {
    alert("Akses ditolak: hanya akun SPV yang dapat mengubah pengaturan sistem.");
    return;
  }

  const feedback = document.getElementById("cfgSaveFeedback");
  const btn = document.getElementById("btnSaveSystemConfig");
  const gasUrl = document.getElementById("cfgGasUrl").value.trim();
  const driveFolderUrl = document.getElementById("cfgDriveFolder").value.trim();
  const spvEmails = sanitizeSpvEmails(
    document
      .getElementById("cfgSpvEmails")
      .value.split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
  document.getElementById("cfgSpvEmails").value = spvEmails.join(", ");

  btn.disabled = true;
  feedback.style.color = "#0f766e";
  feedback.textContent = "⏳ Menyimpan pengaturan ke server...";

  try {
    await setDoc(
      doc(db, "settings", "general"),
      { gasUrl, driveFolderUrl, spvEmails },
      { merge: true }
    );

    systemConfig = { gasUrl, driveFolderUrl, spvEmails };
    feedback.style.color = "#15803d";
    feedback.textContent = "✅ Pengaturan Drive & akses SPV berhasil disimpan untuk seluruh personil.";
  } catch (err) {
    feedback.style.color = "#b91c1c";
    feedback.textContent =
      "❌ Gagal menyimpan (" +
      (err.code || err.message || err) +
      "). Pastikan Anda login menggunakan akun SPV utama (khusnuladim3@gmail.com) dan Firestore Rules sudah di-Publish.";
  } finally {
    btn.disabled = false;
  }
});

// =========================================================================
// 11. MODAL ZOOM IN / ZOOM OUT FOTO & PEMUTAR VIDEO IN-APP
// =========================================================================
function setPhotoZoom(scale) {
  currentZoomScale = Math.min(4, Math.max(0.5, Number(scale.toFixed(2))));
  const img = document.getElementById("photoZoomImg");
  const lbl = document.getElementById("photoZoomLevel");
  img.style.transform = `scale(${currentZoomScale})`;
  img.style.cursor = currentZoomScale > 1 ? "zoom-out" : "zoom-in";
  lbl.textContent = `${Math.round(currentZoomScale * 100)}%`;
}

window.openPhotoZoom = (url, title) => {
  const modal = document.getElementById("photoZoomModal");
  document.getElementById("photoZoomImg").src = url;
  document.getElementById("photoZoomTitle").textContent = title || "Preview Foto";
  setPhotoZoom(1);
  modal.classList.remove("hidden");
};

document.getElementById("btnZoomIn").onclick = () => setPhotoZoom(currentZoomScale + 0.35);
document.getElementById("btnZoomOut").onclick = () => setPhotoZoom(currentZoomScale - 0.35);
document.getElementById("btnZoomReset").onclick = () => setPhotoZoom(1);
document.getElementById("btnZoomClose").onclick = () => {
  document.getElementById("photoZoomModal").classList.add("hidden");
};
document.getElementById("photoZoomImg").onclick = () => {
  setPhotoZoom(currentZoomScale > 1 ? 1 : 2);
};
document.getElementById("photoZoomModal").onclick = (e) => {
  if (e.target.id === "photoZoomModal") {
    document.getElementById("photoZoomModal").classList.add("hidden");
  }
};

window.openVideoPlayer = (playUrl, driveUrl, title) => {
  const modal = document.getElementById("videoPlayerModal");
  const viewport = document.getElementById("videoPlayerViewport");
  const titleEl = document.getElementById("videoPlayerTitle");
  const driveBtn = document.getElementById("btnOpenVideoDrive");
  if (!modal || !viewport) return;

  titleEl.textContent = `🔴 ${title || "Pemutar Video Laporan"}`;
  const externalLink = driveUrl || playUrl || "#";
  if (driveBtn) {
    driveBtn.href = externalLink;
    driveBtn.style.display = externalLink && externalLink !== "#" ? "inline-block" : "none";
  }

  const driveId = extractGoogleDriveFileId(driveUrl) || extractGoogleDriveFileId(playUrl);
  const isDirectVideo = /\.(mp4|webm|mov|mkv|3gp)(\?|$)/i.test(playUrl) || /^blob:|^data:video\//i.test(playUrl);

  if (isDirectVideo) {
    viewport.innerHTML = `
      <video
        src="${escapeHtml(playUrl)}"
        controls
        autoplay
        playsinline
        style="width:100%; max-width:920px; max-height:74vh; border-radius:12px; background:#000;"
      ></video>
    `;
  } else if (driveId) {
    const embedUrl = `https://drive.google.com/file/d/${driveId}/preview`;
    viewport.innerHTML = `
      <iframe
        src="${escapeHtml(embedUrl)}"
        allow="autoplay; fullscreen"
        allowfullscreen
        style="width:100%; max-width:920px; height:68vh; border:0; border-radius:12px; background:#000;"
      ></iframe>
      <p style="color:#cbd5e1; font-size:0.8rem; margin-top:8px; text-align:center;">
        Jika video masih diproses Google Drive, ketuk tombol <b>↗ Buka di Drive</b> di pojok kanan atas.
      </p>
    `;
  } else {
    viewport.innerHTML = `
      <div style="color:#fff; text-align:center; padding:24px;">
        <p style="margin-bottom:12px;">Tautan video tersedia di Google Drive:</p>
        <a href="${escapeHtml(externalLink)}" target="_blank" rel="noopener noreferrer" class="btn-plain-video-link" style="text-decoration:none;">
          ▶️ Buka Video Sekarang
        </a>
      </div>
    `;
  }

  modal.classList.remove("hidden");
};

window.closeVideoPlayer = () => {
  const modal = document.getElementById("videoPlayerModal");
  const viewport = document.getElementById("videoPlayerViewport");
  if (viewport) viewport.innerHTML = "";
  if (modal) modal.classList.add("hidden");
};

const btnVideoModalClose = document.getElementById("btnVideoModalClose");
if (btnVideoModalClose) {
  btnVideoModalClose.addEventListener("click", window.closeVideoPlayer);
}
const videoPlayerModalEl = document.getElementById("videoPlayerModal");
if (videoPlayerModalEl) {
  videoPlayerModalEl.addEventListener("click", (e) => {
    if (e.target.id === "videoPlayerModal") {
      window.closeVideoPlayer();
    }
  });
}

// =========================================================================
// 12. GENERATOR & UNDUH POSTER QR CODE LAPORAN CEPAT (KHUSUS SPV)
// =========================================================================
function getQrTargetUrl() {
  const baseDir = window.location.href.split("?")[0].split("#")[0].replace(/[^/]*$/, "");
  const qrType = document.getElementById("qrTypeSelect")?.value || "general";
  const areaVal = (document.getElementById("qrCustomAreaInput")?.value || "").trim();
  if (qrType === "area" && areaVal) {
    return `${baseDir}lapor.html?step=3&direct=foto&area=${encodeURIComponent(areaVal)}`;
  }
  return `${baseDir}lapor.html?step=3&direct=foto`;
}

function renderQrPosterPreview() {
  const posterCanvas = document.getElementById("qrPosterCanvas");
  if (!posterCanvas) return;

  const targetUrl = getQrTargetUrl();
  const qrType = document.getElementById("qrTypeSelect").value;
  const areaVal = (document.getElementById("qrCustomAreaInput").value || "").trim();
  const areaTitle = qrType === "area" && areaVal ? areaVal.toUpperCase() : "SEMUA AREA / PERSONIL";

  const qrOffscreen = document.createElement("canvas");
  drawQrToCanvas(qrOffscreen, targetUrl, { size: 360, quietZone: 3, darkColor: "#0f172a", lightColor: "#ffffff" });

  const W = 480;
  const H = 620;
  posterCanvas.width = W;
  posterCanvas.height = H;
  const ctx = posterCanvas.getContext("2d");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#0f766e";
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, W - 24, H - 24);

  ctx.fillStyle = "#0f766e";
  ctx.fillRect(12, 12, W - 24, 92);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("CS IN-HOUSE • INKES WDH", W / 2, 52);

  ctx.fillStyle = "#ccfbf1";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("SCAN QR UNTUK KIRIM LAPORAN FOTO", W / 2, 82);

  const qrSize = 330;
  ctx.drawImage(qrOffscreen, (W - qrSize) / 2, 124, qrSize, qrSize);

  ctx.fillStyle = "#f0fdfa";
  ctx.fillRect(36, 472, W - 72, 46);
  ctx.strokeStyle = "#5eead4";
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 472, W - 72, 46);

  ctx.fillStyle = "#0f766e";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText(`LOKASI: ${areaTitle.slice(0, 32)}`, W / 2, 501);

  ctx.fillStyle = "#334155";
  ctx.font = "14px sans-serif";
  ctx.fillText("1. Scan QR pakai Kamera HP / Google Lens", W / 2, 546);
  ctx.fillText("2. Upload Foto & Klik Template Keterangan", W / 2, 570);

  document.getElementById("qrGeneratedUrlLabel").textContent = targetUrl;
}

function openQrGeneratorModal() {
  if (!isSpvUser) return;
  closeLeftDrawer();
  document.getElementById("qrGeneratorModal").classList.remove("hidden");
  renderQrPosterPreview();
}

const btnOpenQrModal = document.getElementById("btnOpenQrModal");
if (btnOpenQrModal) btnOpenQrModal.addEventListener("click", openQrGeneratorModal);

const btnDrawerOpenQrEl = document.getElementById("btnDrawerOpenQr");
if (btnDrawerOpenQrEl) btnDrawerOpenQrEl.addEventListener("click", openQrGeneratorModal);

const btnCloseQrModal = document.getElementById("btnCloseQrModal");
if (btnCloseQrModal) {
  btnCloseQrModal.addEventListener("click", () => {
    document.getElementById("qrGeneratorModal").classList.add("hidden");
  });
}

const qrTypeSelect = document.getElementById("qrTypeSelect");
if (qrTypeSelect) {
  qrTypeSelect.addEventListener("change", () => {
    const isArea = qrTypeSelect.value === "area";
    document.getElementById("qrAreaNameGroup").classList.toggle("hidden", !isArea);
    renderQrPosterPreview();
  });
}

const qrCustomAreaInput = document.getElementById("qrCustomAreaInput");
if (qrCustomAreaInput) {
  qrCustomAreaInput.addEventListener("input", renderQrPosterPreview);
}

const btnDownloadQrPoster = document.getElementById("btnDownloadQrPoster");
if (btnDownloadQrPoster) {
  btnDownloadQrPoster.addEventListener("click", () => {
    const canvas = document.getElementById("qrPosterCanvas");
    if (!canvas) return;
    const qrType = document.getElementById("qrTypeSelect").value;
    const areaVal = (document.getElementById("qrCustomAreaInput").value || "").trim().replace(/[^a-zA-Z0-9_-]+/g, "_");
    const fname = qrType === "area" && areaVal ? `QR_Laporan_${areaVal}.png` : "QR_Laporan_CS_InHouse.png";

    const origText = btnDownloadQrPoster.textContent;
    btnDownloadQrPoster.disabled = true;
    btnDownloadQrPoster.textContent = "⏳ Menyiapkan PNG...";

    const triggerBlobDownload = (blob) => {
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.style.display = "none";
      link.href = blobUrl;
      link.download = fname;
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        if (link.parentNode) document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
      }, 2000);
    };

    if (canvas.toBlob) {
      canvas.toBlob(async (blob) => {
        try {
          if (!blob) throw new Error("Blob kosong");
          triggerBlobDownload(blob);

          const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
          if (isMobile && navigator.canShare && navigator.share) {
            const file = new File([blob], fname, { type: "image/png" });
            if (navigator.canShare({ files: [file] })) {
              try {
                await navigator.share({
                  files: [file],
                  title: "QR Laporan CS In-House",
                  text: "Poster QR Code Laporan Cepat CS In-House InKes WDH"
                });
              } catch (_) {}
            }
          }
          btnDownloadQrPoster.textContent = "✓ PNG Siap / Tersimpan";
        } catch (_) {
          const dataUrl = canvas.toDataURL("image/png");
          window.open(dataUrl, "_blank");
          btnDownloadQrPoster.textContent = "✓ Dibuka di Tab Baru";
        } finally {
          setTimeout(() => {
            btnDownloadQrPoster.disabled = false;
            btnDownloadQrPoster.textContent = origText;
          }, 2200);
        }
      }, "image/png");
    } else {
      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = fname;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      btnDownloadQrPoster.disabled = false;
      btnDownloadQrPoster.textContent = origText;
    }
  });
}

const btnCopyQrLink = document.getElementById("btnCopyQrLink");
if (btnCopyQrLink) {
  btnCopyQrLink.addEventListener("click", async () => {
    const url = getQrTargetUrl();
    try {
      await navigator.clipboard.writeText(url);
      btnCopyQrLink.textContent = "✓ Link Tersalin!";
      setTimeout(() => {
        btnCopyQrLink.textContent = "📋 Salin Link QR";
      }, 2200);
    } catch (_) {
      prompt("Salin tautan QR di bawah ini:", url);
    }
  });
}

// =========================================================================
// TOMBOL MENU NAVIGASI (DRAWER): REKAM VIDEO, CEK KEASLIAN & LAPORAN BULANAN
// =========================================================================
const MONTHLY_REPORT_URL = "https://kurasiproject003.github.io/laporan-bulanan-cs-inkes/";
const CAM_IRIS_ICON_SVG = '<svg class="cam-iris-icon" viewBox="0 0 32 28" width="21" height="19" aria-hidden="true" style="flex-shrink:0;display:block;"><rect x="6" y="4.6" width="4.4" height="2.4" rx="1" fill="#d97706"/><path d="M10.5 7 L12.2 3.6 Q12.6 3 13.4 3 H18.6 Q19.4 3 19.8 3.6 L21.5 7 Z" fill="#1e293b"/><rect x="2.5" y="7" width="27" height="17" rx="3.4" fill="#1e293b"/><circle cx="25.6" cy="10.2" r="1.2" fill="#fef08a"/><circle cx="16" cy="15.5" r="7.4" fill="#fefce8" stroke="#d97706" stroke-width="0.9"/><g stroke="#fefce8" stroke-width="0.7" stroke-linejoin="round"><path d="M18.37,16.13 L16.63,17.87 L13.16,21.34 A6.50,6.50 0 0,0 19.64,20.89 Z" fill="#b45309"/><path d="M18.37,16.13 L16.63,17.87 L13.16,21.34 A6.50,6.50 0 0,0 19.64,20.89 Z" fill="#f59e0b" transform="rotate(60 16 15.5)"/><path d="M18.37,16.13 L16.63,17.87 L13.16,21.34 A6.50,6.50 0 0,0 19.64,20.89 Z" fill="#d97706" transform="rotate(120 16 15.5)"/><path d="M18.37,16.13 L16.63,17.87 L13.16,21.34 A6.50,6.50 0 0,0 19.64,20.89 Z" fill="#fbbf24" transform="rotate(180 16 15.5)"/><path d="M18.37,16.13 L16.63,17.87 L13.16,21.34 A6.50,6.50 0 0,0 19.64,20.89 Z" fill="#b45309" transform="rotate(240 16 15.5)"/><path d="M18.37,16.13 L16.63,17.87 L13.16,21.34 A6.50,6.50 0 0,0 19.64,20.89 Z" fill="#f59e0b" transform="rotate(300 16 15.5)"/></g></svg>';

function createDrawerActionButton(id, label, styles) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = id;
  btn.textContent = label;
  btn.style.cssText = styles.join(";");
  return btn;
}

function ensureDrawerNavButtons() {
  const drawer = document.getElementById("leftDrawer");
  if (!drawer) return;

  const actionsSlot = document.getElementById("v52DrawerActionsSlot");
  const profileBtn = document.getElementById("btnDrawerProfile");
  const fallbackAnchor = profileBtn && profileBtn.parentNode ? profileBtn : null;
  const mountDrawerActionBtn = (btn) => {
    if (actionsSlot) {
      actionsSlot.appendChild(btn);
    } else if (fallbackAnchor) {
      fallbackAnchor.parentNode.insertBefore(btn, fallbackAnchor);
    } else {
      drawer.appendChild(btn);
    }
  };

  if (!document.getElementById("btnDrawerQuickPhoto")) {
    const quickPhotoBtn = createDrawerActionButton(
      "btnDrawerQuickPhoto",
      "Foto / Kirim Laporan",
      ["display:flex"]
    );
    quickPhotoBtn.innerHTML = CAM_IRIS_ICON_SVG + "<span>Foto / Kirim Laporan</span>";
    quickPhotoBtn.classList.add("v52-slot-btn", "v52-slot-btn-photo");
    quickPhotoBtn.addEventListener("click", () => {
      closeLeftDrawer();
      openQuickPhotoReportApp();
    });
    mountDrawerActionBtn(quickPhotoBtn);
  }

  if (!document.getElementById("btnDrawerVideoCam")) {
    const videoCamBtn = createDrawerActionButton(
      "btnDrawerVideoCam",
      "🔴 Rekam Video Laporan",
      ["display:flex"]
    );
    videoCamBtn.classList.add("v52-slot-btn", "v52-slot-btn-video");
    videoCamBtn.addEventListener("click", () => {
      closeLeftDrawer();
      openVideoCameraApp();
    });
    mountDrawerActionBtn(videoCamBtn);
  }

  if (!document.getElementById("btnDrawerMonthlyReport")) {
    const monthlyBtn = createDrawerActionButton(
      "btnDrawerMonthlyReport",
      "📊 Laporan Bulanan CS-INKES",
      ["display:none"]
    );
    monthlyBtn.classList.add("v52-slot-btn", "v52-slot-btn-monthly", "hidden");
    monthlyBtn.setAttribute("aria-hidden", "true");
    monthlyBtn.addEventListener("click", () => {
      if (!isSpvUser) return;
      closeLeftDrawer();
      window.open(MONTHLY_REPORT_URL, "_blank", "noopener,noreferrer");
    });
    mountDrawerActionBtn(monthlyBtn);
  }

  if (!document.getElementById("btnDrawerCheckPhoto")) {
    const checkBtn = createDrawerActionButton(
      "btnDrawerCheckPhoto",
      "🛡️ Cek Keaslian Foto & Video",
      ["display:none"]
    );
    checkBtn.classList.add("v52-slot-btn", "v52-slot-btn-check", "hidden");
    checkBtn.setAttribute("aria-hidden", "true");
    checkBtn.addEventListener("click", () => {
      if (!isSpvUser) return;
      closeLeftDrawer();
      window.location.href = "./cek.html";
    });
    mountDrawerActionBtn(checkBtn);
  }

  syncSpvDrawerButtonsVisibility();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", ensureDrawerNavButtons);
} else {
  ensureDrawerNavButtons();
}


// =========================================================================
// V52: SETTING SISTEM DROPDOWN, TEMA GELAP/TERANG, TENTANG KAMI & UPDATE
// =========================================================================
(function initV52NavigationControls() {
  const toggleBtn = document.getElementById("btnSettingSistemToggle");
  const dropdown = document.getElementById("v52SettingDropdown");
  const gdriveBtn = document.getElementById("btnSettingGdrive");
  const profileBtn = document.getElementById("btnDrawerProfile");
  const logoutBtn = document.getElementById("btnDrawerLogout");
  const lightBtn = document.getElementById("btnThemeLight");
  const darkBtn = document.getElementById("btnThemeDark");
  const tentangBtn = document.getElementById("btnNavTentang");
  const updateBtn = document.getElementById("btnNavUpdateVersion");
  const infoModal = document.getElementById("v52InfoModal");
  const infoTitle = document.getElementById("v52InfoTitle");
  const infoBody = document.getElementById("v52InfoBody");
  const infoClose = document.getElementById("v52InfoClose");
  const infoOk = document.getElementById("v52InfoOk");

  function closeDropdown() {
    if (!dropdown || !toggleBtn) return;
    dropdown.classList.add("hidden");
    toggleBtn.setAttribute("aria-expanded", "false");
  }

  function openInfo(title, html) {
    if (!infoModal || !infoTitle || !infoBody) return;
    infoTitle.textContent = title;
    infoBody.innerHTML = html;
    infoModal.classList.remove("hidden");
  }

  function closeInfo() {
    if (infoModal) infoModal.classList.add("hidden");
  }

  infoClose?.addEventListener("click", closeInfo);
  infoOk?.addEventListener("click", closeInfo);
  infoModal?.addEventListener("click", (e) => {
    if (e.target === infoModal) closeInfo();
  });

  toggleBtn?.addEventListener("click", () => {
    if (!dropdown) return;
    const isHidden = dropdown.classList.toggle("hidden");
    toggleBtn.setAttribute("aria-expanded", String(!isHidden));
  });

  gdriveBtn?.addEventListener("click", () => {
    if (!isSpvUser) return;
    closeDropdown();
    if (typeof switchActiveView === "function") {
      switchActiveView("viewSettings");
      if (typeof closeLeftDrawer === "function") closeLeftDrawer();
    } else {
      openInfo("Integrasi GDrive", "<p>Pengaturan koneksi Google Drive &amp; GAS khusus akun SPV.</p>");
    }
  });

  profileBtn?.addEventListener("click", closeDropdown);
  logoutBtn?.addEventListener("click", closeDropdown);

  function applyTheme(mode) {
    const isDark = mode === "dark";
    document.body.classList.toggle("wdh-theme-dark", isDark);
    darkBtn?.classList.toggle("active", isDark);
    lightBtn?.classList.toggle("active", !isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", isDark ? "#0b1220" : "#0f766e");
    try {
      localStorage.setItem("wdh_app_theme", isDark ? "dark" : "light");
    } catch (_) {}
  }

  let savedTheme = "light";
  try {
    savedTheme = localStorage.getItem("wdh_app_theme") || "light";
  } catch (_) {}
  applyTheme(savedTheme);

  lightBtn?.addEventListener("click", () => applyTheme("light"));
  darkBtn?.addEventListener("click", () => applyTheme("dark"));

  tentangBtn?.addEventListener("click", () => {
    closeDropdown();
    openInfo(
      "Tentang Kami",
      "<p><strong>Institut Kesehatan (InKes) — Tim Fasilitas &amp; Kebersihan</strong></p>" +
      "<p>Sistem monitoring kehadiran, inspeksi gedung, dokumentasi foto/video ber-watermark, dan verifikasi terintegrasi Google Drive &amp; Firebase.</p>" +
      "<p style=\"font-size:0.8rem; opacity:0.8; margin-bottom:0;\">Versi aplikasi: <strong>V67</strong> (<code>20261226-67</code>)</p>"
    );
  });

  updateBtn?.addEventListener("click", async () => {
    updateBtn.disabled = true;
    updateBtn.textContent = "Memperbarui...";
    try {
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const r of regs) {
          try { await r.update(); } catch (_) {}
          try { await r.unregister(); } catch (_) {}
        }
      }
      if ("caches" in window) {
        const keys = await caches.keys();
        for (const k of keys) {
          try { await caches.delete(k); } catch (_) {}
        }
      }
    } catch (_) {}
    const url = new URL(window.location.href);
    url.searchParams.set("v", "20261226-67");
    url.searchParams.set("_upd", String(Date.now()));
    window.location.replace(url.toString());
  });
})();
