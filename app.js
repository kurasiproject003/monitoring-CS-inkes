import { drawQrToCanvas } from "./qrcode-gen.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// =========================================================================
// 1. KONFIGURASI FIREBASE (Terhubung ke proyek monitoring-db057)
// =========================================================================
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

// =========================================================================
// 2. DATA JADWAL RUTIN (Panduan Kerja Workday CS In-House)
// =========================================================================
const WORKDAY_SESSIONS = [
  {
    id: "pagi-opening",
    label: "Jadwal Pagi 1 — Opening Routine (06:00 - 08:30)",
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
    label: "Jadwal Pagi 2 — Sesi Pagi Lanjutan (09:00 - 11:30)",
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
    label: "Jadwal Siang — Pembersihan & Cek AC (12:30 - 17:00)",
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
    label: "Jadwal Malam 1 — Cek AC Kelas (18:00 - 19:00)",
    startMin: 18 * 60,
    endMin: 19 * 60,
    tasks: [
      "Mengecek & mematikan semua AC kelas yang sudah tidak terpakai",
      "Standby area"
    ]
  },
  {
    id: "malam-closing",
    label: "Jadwal Malam 2 — Closing Operasional (21:00 - 22:00)",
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

let unsubMyAtt = null;
let unsubMyRep = null;
let unsubSpvUsers = null;
let unsubSpvAtt = null;
let unsubSpvRep = null;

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

async function getNotificationAssets() {
  if (cachedNotifAssets) return cachedNotifAssets;

  const candidates = [
    "logo-CS-INHOUSE.webp",
    "logo-CS-INKES.webp",
    "logo-CS-INHOUSE.png",
    "logo-CS-INKES.png",
    "notif-icon.png"
  ];

  let logoImg = null;
  for (const url of candidates) {
    try {
      logoImg = await loadImageElement(url);
      if (logoImg && logoImg.width > 0 && logoImg.height > 0) break;
    } catch (_) {}
  }

  if (!logoImg) {
    cachedNotifAssets = { icon: "notif-icon.png", badge: "notif-badge.png" };
    return cachedNotifAssets;
  }

  try {
    // 1. Right-side notification icon: 256x256 square (1:1) with proportional padding so Android never squishes/stretches it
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

    // 2. Left-side Android badge: 96x96 alpha-transparent monochrome white silhouette of logo-CS-INHOUSE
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

    // Sample corner pixel to detect if logo has a solid white/light background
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
      // Convert foreground logo pixel to crisp white for Android monochrome badge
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

function playReminderChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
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

async function showSystemNotification(title, body) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const assets = await getNotificationAssets();
  try {
    const reg = swRegistration || (await navigator.serviceWorker?.getRegistration());
    if (reg && reg.showNotification) {
      await reg.showNotification(title, {
        body: body,
        icon: assets.icon,
        badge: assets.badge,
        tag: "cs-inhouse-reminder",
        renotify: true
      });
      return;
    }
  } catch (_) {}

  try {
    new Notification(title, { body, icon: assets.icon, badge: assets.badge });
  } catch (_) {}
}

function updateNotifButtonState() {
  const btn = document.getElementById("btnEnableNotif");
  if (!btn) return;
  const granted = "Notification" in window && Notification.permission === "granted";
  btn.classList.toggle("notif-active-btn", granted);
  btn.title = granted
    ? "Pengingat Notifikasi & Suara Aktif (Ketuk untuk cek pengingat)"
    : "Ketuk untuk Mengaktifkan Pengingat Suara & Notifikasi";
}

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
      notice.style.color = "#b91c1c";
      notice.textContent = "Popup login diblokir atau tertutup. Izinkan popup di browser atau ketuk tombol Masuk lagi.";
    } else {
      notice.style.color = "#b91c1c";
      notice.textContent = "Login gagal: " + (code || err.message || err);
    }
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("btnLogout").addEventListener("click", () => {
  if (unsubMyAtt) unsubMyAtt();
  if (unsubMyRep) unsubMyRep();
  if (unsubSpvUsers) unsubSpvUsers();
  if (unsubSpvAtt) unsubSpvAtt();
  if (unsubSpvRep) unsubSpvRep();
  signOut(auth);
});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    currentUser = null;
    currentProfile = null;
    isSpvUser = false;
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
    applyRoleAccess();
    updateNotifButtonState();
    getNotificationAssets();
    initWorkspace();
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
        systemConfig.spvEmails = data.spvEmails.map((e) => e.toLowerCase().trim()).filter(Boolean);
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
  const emailIsDefaultSpv = DEFAULT_SPV_EMAILS.includes(emailLower);
  const emailIsConfigSpv = systemConfig.spvEmails.includes(emailLower);
  const allowedAsSpv = emailIsDefaultSpv || emailIsConfigSpv;

  if (!snap.exists()) {
    const initialRole = allowedAsSpv ? "spv" : "staff";
    currentProfile = {
      uid: user.uid,
      name: user.displayName || emailLower.split("@")[0] || "Personil",
      email: user.email || "",
      photoUrl: user.photoURL || "",
      shift: initialRole === "spv" ? "Supervisor (SPV)" : "Pagi (06:00 - 14:00)",
      zone: initialRole === "spv" ? "Seluruh Gedung" : "Area Umum",
      whatsapp: "",
      role: initialRole,
      createdAt: serverTimestamp()
    };
    await setDoc(userRef, currentProfile);
    isSpvUser = allowedAsSpv;
    syncShiftSelectOptions();
    openProfileModal();
  } else {
    currentProfile = snap.data();
    const expectedRole = allowedAsSpv ? "spv" : "staff";
    const patch = {};

    if (currentProfile.role !== expectedRole) {
      patch.role = expectedRole;
      currentProfile.role = expectedRole;
    }

    // Jika akun non-SPV sebelumnya sempat memilih shift "Supervisor (SPV)", otomatis kembalikan ke shift reguler
    if (!allowedAsSpv && currentProfile.shift === "Supervisor (SPV)") {
      patch.shift = "Pagi (06:00 - 14:00)";
      currentProfile.shift = "Pagi (06:00 - 14:00)";
    }

    if (Object.keys(patch).length > 0) {
      await setDoc(userRef, patch, { merge: true });
    }
  }

  isSpvUser = allowedAsSpv;
  syncShiftSelectOptions();
  updateHeaderProfileUI();
}

function syncShiftSelectOptions() {
  const shiftSelect = document.getElementById("profShiftSelect");
  if (!shiftSelect) return;
  let spvOpt = shiftSelect.querySelector('option[value="Supervisor (SPV)"]');

  if (isSpvUser) {
    if (!spvOpt) {
      spvOpt = document.createElement("option");
      spvOpt.value = "Supervisor (SPV)";
      spvOpt.textContent = "Supervisor (SPV)";
      spvOpt.id = "optShiftSpv";
      shiftSelect.appendChild(spvOpt);
    }
  } else {
    if (spvOpt) {
      spvOpt.remove();
    }
    if (shiftSelect.value === "Supervisor (SPV)" || !shiftSelect.value) {
      shiftSelect.value = "Pagi (06:00 - 14:00)";
    }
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
  document.getElementById("headerRoleBadge").textContent = isSpvUser ? "SPV / KOORDINATOR" : "PERSONIL CS";
  document.getElementById("greetingTitle").textContent = `Halo, ${currentProfile.name}!`;
}

function applyRoleAccess() {
  syncShiftSelectOptions();
  const tabSpv = document.getElementById("tabSpv");
  const tabSettings = document.getElementById("tabSettings");
  const btnDrawerOpenQr = document.getElementById("btnDrawerOpenQr");
  const viewSpv = document.getElementById("viewSpv");
  const viewSettings = document.getElementById("viewSettings");

  if (isSpvUser) {
    tabSpv.classList.remove("hidden");
    tabSpv.style.display = "";
    tabSettings.classList.remove("hidden");
    tabSettings.style.display = "";
    if (btnDrawerOpenQr) { btnDrawerOpenQr.classList.remove("hidden"); btnDrawerOpenQr.style.display = ""; }
    document.getElementById("cfgGasUrl").value = systemConfig.gasUrl || "";
    document.getElementById("cfgDriveFolder").value = systemConfig.driveFolderUrl || "";
    document.getElementById("cfgSpvEmails").value = systemConfig.spvEmails.join(", ");
  } else {
    tabSpv.classList.add("hidden");
    tabSpv.style.display = "none";
    tabSettings.classList.add("hidden");
    tabSettings.style.display = "none";
    if (btnDrawerOpenQr) { btnDrawerOpenQr.classList.add("hidden"); btnDrawerOpenQr.style.display = "none"; }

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
}

// =========================================================================
// 5. NAVIGASI SLIDE DRAWER (HAMBURGER) & PENGINGAT REAL-TIME
// =========================================================================
const leftDrawerEl = document.getElementById("leftDrawer");
const drawerBackdropEl = document.getElementById("drawerBackdrop");

function openLeftDrawer() {
  leftDrawerEl.classList.add("open");
  leftDrawerEl.setAttribute("aria-hidden", "false");
  drawerBackdropEl.classList.remove("hidden");
}

function closeLeftDrawer() {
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
}

document.getElementById("btnOpenDrawer").addEventListener("click", openLeftDrawer);
document.getElementById("btnCloseDrawer").addEventListener("click", closeLeftDrawer);
drawerBackdropEl.addEventListener("click", closeLeftDrawer);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeLeftDrawer();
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

function initWorkspace() {
  const todayKey = getTodayKey();
  document.getElementById("todayDateLabel").textContent = formatIndoDateFull(todayKey);

  const select = document.getElementById("reportSessionSelect");
  if (!workspaceInitialized) {
    select.innerHTML = WORKDAY_SESSIONS.map(
      (s) => `<option value="${s.id}">${escapeHtml(s.label)}</option>`
    ).join("");
    select.addEventListener("change", () => renderSessionChecklist(select.value));

    updateLiveClockAndReminder(true);
    setInterval(() => updateLiveClockAndReminder(false), 30000);
    workspaceInitialized = true;
  } else {
    updateLiveClockAndReminder(true);
  }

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

function updateLiveClockAndReminder(isInitial) {
  const now = new Date();
  const timeStr = formatTimeWIB(now);
  document.getElementById("liveClockLabel").textContent = `${formatIndoDateFull(getTodayKey(now))} • ${timeStr} WIB`;

  const activeSlot = getCurrentActiveSession(now);
  const titleEl = document.getElementById("activeSessionTitle");
  const descEl = document.getElementById("activeSessionDesc");
  const select = document.getElementById("reportSessionSelect");

  if (activeSlot) {
    titleEl.textContent = activeSlot.label;
    descEl.textContent = "Tugas utama: " + activeSlot.tasks.slice(0, 3).join(" • ") + "...";
    if (isInitial && select) {
      select.value = activeSlot.id;
      renderSessionChecklist(activeSlot.id);
    }
    if (lastNotifiedSlotId !== activeSlot.id) {
      lastNotifiedSlotId = activeSlot.id;
      playReminderChime();
      triggerBrowserReminder(activeSlot.label, descEl.textContent);
    }
  } else {
    titleEl.textContent = "Di Luar Jam Sesi Utama — Standby & Kontrol Area";
    descEl.textContent = "Pastikan area koridor, toilet, lift, dan kelas dalam kondisi bersih serta terkendali.";
    if (isInitial && select) {
      renderSessionChecklist(select.value);
    }
  }
}

function renderSessionChecklist(sessionId) {
  const slot = WORKDAY_SESSIONS.find((s) => s.id === sessionId) || WORKDAY_SESSIONS[0];
  const box = document.getElementById("sessionChecklistBox");
  box.innerHTML = slot.tasks
    .map(
      (task, idx) => `
      <label class="check-item">
        <input type="checkbox" value="${escapeHtml(task)}" ${idx === 0 ? "checked" : ""} />
        <span>${escapeHtml(task)}</span>
      </label>
    `
    )
    .join("");
}

document.getElementById("btnEnableNotif").addEventListener("click", async () => {
  playReminderChime();

  const activeSlot = getCurrentActiveSession(new Date());
  const sessionSummary = activeSlot
    ? `<b>Jadwal Aktif:</b> ${escapeHtml(activeSlot.label)}`
    : `<b>Status Jadwal:</b> Di Luar Jam Sesi Utama (Standby & Kontrol Area)`;

  const attBtn = document.getElementById("btnClockIn");
  const attInfo = attBtn && attBtn.disabled
    ? "✅ Absen masuk hari ini sudah tercatat."
    : "⚠️ Anda belum klik <b>Absen Masuk Sekarang</b> hari ini.";

  if (!("Notification" in window)) {
    showInAppToast(
      "🔔 Pengingat Suara Aktif",
      `${sessionSummary}<br>${attInfo}<br><small style="color:#94a3b8;">Browser ini menggunakan pengingat suara & banner dalam aplikasi.</small>`
    );
    return;
  }

  let perm = Notification.permission;
  if (perm === "default") {
    perm = await Notification.requestPermission();
  }
  updateNotifButtonState();

  if (perm === "granted") {
    await showSystemNotification(
      "🔔 Pengingat CS In-House Aktif",
      activeSlot
        ? `Sesi saat ini: ${activeSlot.label}`
        : "Notifikasi jadwal rutin & absensi CS In-House aktif."
    );
    showInAppToast(
      "🔔 Notifikasi & Suara Pengingat Aktif",
      `${sessionSummary}<br>${attInfo}`
    );
  } else {
    showInAppToast(
      "🔕 Izin Notifikasi Browser Diblokir",
      `${sessionSummary}<br>${attInfo}<br><small style="color:#fbbf24;">Untuk memunculkan popup sistem HP, ketuk ikon gembok/setelan di sebelah alamat web browser lalu izinkan Notifikasi.</small>`,
      9000
    );
  }
});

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
// 7. KOMPRESI FOTO / FILE ZIP, UPLOAD KE GOOGLE DRIVE & SIMPAN KE FIRESTORE
// =========================================================================
document.getElementById("btnPickReportPhoto").addEventListener("click", () => {
  document.getElementById("reportPhotoInput").click();
});

document.getElementById("reportPhotoInput").addEventListener("change", async (e) => {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;

  const previewList = document.getElementById("reportMultiPreviewList");
  const previewWrap = document.getElementById("reportPhotoPreviewWrap");
  const nameLabel = document.getElementById("reportPhotoName");

  const zipFiles = files.filter(
    (f) => f.name.toLowerCase().endsWith(".zip") || f.type.includes("zip")
  );
  const imageFiles = files.filter((f) => f.type.startsWith("image/"));

  if (zipFiles.length > 0) {
    const zf = zipFiles[0];
    if (zf.size > 25 * 1024 * 1024) {
      alert("Ukuran file ZIP maksimal 25 MB agar unggahan ke Google Drive tidak gagal.");
      e.target.value = "";
      return;
    }
    nameLabel.textContent = `Membaca file ZIP: ${zf.name}...`;
    const zipDataUrl = await readFileAsDataUrl(zf);
    pendingReportAttachments = [
      { kind: "zip", name: zf.name, mimeType: "application/zip", dataUrl: zipDataUrl }
    ];
    nameLabel.textContent = `1 File ZIP: ${zf.name} (${(zf.size / (1024 * 1024)).toFixed(2)} MB)`;
    previewList.innerHTML = `<div class="badge-teal">📦 ${escapeHtml(zf.name)}</div>`;
    previewWrap.classList.remove("hidden");
    return;
  }

  if (!imageFiles.length) {
    alert("Pilih minimal satu file gambar atau satu file .zip.");
    return;
  }

  nameLabel.textContent = `Mengompresi ${imageFiles.length} foto...`;
  const nowDt = new Date();
  const areaInputVal = (document.getElementById("reportAreaInput")?.value || "").trim();
  const stampMeta = {
    waktuText: `${formatIndoDateFull(getTodayKey(nowDt))} ${formatTimeWIB(nowDt)} WIB`,
    personilText: areaInputVal ? `${currentProfile.name} (${areaInputVal})` : currentProfile.name,
    alamatText: "Jl. Pajajaran No.1, Pamulang Bar., Kec. Pamulang, Kota Tangerang Selatan, Banten 15417"
  };

  const processed = [];
  for (const file of imageFiles) {
    const compressedUrl = await compressImage(file, 1920, 0.9, stampMeta);
    processed.push({
      kind: "image",
      name: file.name,
      mimeType: "image/jpeg",
      dataUrl: compressedUrl
    });
  }

  pendingReportAttachments = processed;
  nameLabel.textContent = `${processed.length} foto siap dikirim`;
  previewList.innerHTML = processed
    .map(
      (p) => `
      <img
        src="${escapeHtml(p.dataUrl)}"
        alt="${escapeHtml(p.name)}"
        style="width:92px; height:72px; object-fit:cover; border-radius:8px; border:1px solid #cbd5e1;"
      />
    `
    )
    .join("");
  previewWrap.classList.remove("hidden");
});

document.getElementById("btnClearReportPhoto").addEventListener("click", () => {
  pendingReportAttachments = [];
  document.getElementById("reportPhotoInput").value = "";
  document.getElementById("reportPhotoName").textContent = "Belum ada file dipilih";
  document.getElementById("reportMultiPreviewList").innerHTML = "";
  document.getElementById("reportPhotoPreviewWrap").classList.add("hidden");
});

// =========================================================================
// WATERMARK KARTU KAMPUS (GAYA TIMEMARK INKES WDH + CS IN-HOUSE)
// =========================================================================
let cachedWatermarkLogos = null;

function loadImageSafe(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function getWatermarkLogos() {
  if (cachedWatermarkLogos) return cachedWatermarkLogos;
  const [inkesImg, csImg] = await Promise.all([
    loadImageSafe("logo-INKES.webp"),
    loadImageSafe("logo-CS-INHOUSE.webp")
  ]);
  cachedWatermarkLogos = { inkesImg, csImg };
  return cachedWatermarkLogos;
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawImageContain(ctx, img, boxX, boxY, boxW, boxH) {
  if (!img || !img.naturalWidth || !img.naturalHeight) return;
  const scale = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  const dx = boxX + (boxW - drawW) / 2;
  const dy = boxY + (boxH - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

function wrapCanvasLines(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

async function drawTimemarkStyleCard(ctx, w, h, meta) {
  const logos = await getWatermarkLogos();
  const shortSide = Math.min(w, h);
  const scale = Math.max(0.55, shortSide / 720);

  const margin = Math.round(14 * scale);
  const cardW = Math.min(Math.round(335 * scale), w - margin * 2);
  const padX = Math.round(12 * scale);
  const padY = Math.round(10 * scale);
  const headerH = Math.round(78 * scale);

  const fontSize = Math.max(11, Math.round(14.5 * scale));
  const lineH = Math.round(fontSize * 1.32);
  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;

  const labelColW = Math.round(74 * scale);
  const colonColW = Math.round(12 * scale);
  const valueMaxW = cardW - padX * 2 - labelColW - colonColW;

  const waktuText = meta?.waktuText || "";
  const personilText = meta?.personilText || "-";
  const alamatText =
    meta?.alamatText ||
    "Jl. Pajajaran No.1, Pamulang Bar., Kec. Pamulang, Kota Tangerang Selatan, Banten 15417";

  const waktuLines = wrapCanvasLines(ctx, waktuText, valueMaxW);
  const personilLines = wrapCanvasLines(ctx, personilText, valueMaxW);
  const alamatLines = wrapCanvasLines(ctx, alamatText, valueMaxW);

  const rowGap = Math.round(6 * scale);
  const bodyH =
    padY * 2 +
    waktuLines.length * lineH +
    rowGap +
    personilLines.length * lineH +
    rowGap +
    alamatLines.length * lineH;

  const totalH = headerH + bodyH;
  const x = margin;
  const y = Math.max(margin, h - margin - totalH);
  const radius = Math.round(10 * scale);

  ctx.save();

  // Soft shadow behind card
  ctx.shadowColor = "rgba(15, 23, 42, 0.35)";
  ctx.shadowBlur = Math.round(10 * scale);
  ctx.shadowOffsetY = Math.round(3 * scale);

  // Clip rounded card
  drawRoundedRectPath(ctx, x, y, cardW, totalH, radius);
  ctx.clip();

  ctx.shadowColor = "transparent";

  // Top Blue Banner (InKes WDH + Dual Logo Boxes)
  ctx.fillStyle = "rgba(30, 64, 175, 0.90)";
  ctx.fillRect(x, y, cardW, headerH);

  const logoBoxGap = Math.round(8 * scale);
  const logoBoxW = Math.floor((cardW - padX * 2 - logoBoxGap) / 2);
  const logoBoxH = Math.round(42 * scale);
  const logoBoxY = y + Math.round(8 * scale);

  // Left white pill box (Logo InKes WDH)
  ctx.fillStyle = "#ffffff";
  drawRoundedRectPath(ctx, x + padX, logoBoxY, logoBoxW, logoBoxH, Math.round(4 * scale));
  ctx.fill();
  drawImageContain(
    ctx,
    logos.inkesImg,
    x + padX + Math.round(4 * scale),
    logoBoxY + Math.round(3 * scale),
    logoBoxW - Math.round(8 * scale),
    logoBoxH - Math.round(6 * scale)
  );

  // Right white pill box (Logo CS In-House / K3)
  const rightBoxX = x + padX + logoBoxW + logoBoxGap;
  ctx.fillStyle = "#ffffff";
  drawRoundedRectPath(ctx, rightBoxX, logoBoxY, logoBoxW, logoBoxH, Math.round(4 * scale));
  ctx.fill();
  drawImageContain(
    ctx,
    logos.csImg,
    rightBoxX + Math.round(4 * scale),
    logoBoxY + Math.round(3 * scale),
    logoBoxW - Math.round(8 * scale),
    logoBoxH - Math.round(6 * scale)
  );

  // Title "InKes WDH" centered under logos
  const titleFontSize = Math.max(12, Math.round(16 * scale));
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${titleFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("InKes WDH", x + cardW / 2, logoBoxY + logoBoxH + Math.round(14 * scale));

  // Bottom Translucent Light Body (Waktu, Personil, Alamat)
  ctx.fillStyle = "rgba(241, 245, 249, 0.86)";
  ctx.fillRect(x, y + headerH, cardW, bodyH);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#0f172a";
  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;

  let curY = y + headerH + padY;

  const drawMetaRow = (label, lines) => {
    ctx.fillText(label, x + padX, curY);
    ctx.fillText(":", x + padX + labelColW, curY);
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, x + padX + labelColW + colonColW, curY + idx * lineH);
    });
    curY += lines.length * lineH + rowGap;
  };

  drawMetaRow("Waktu", waktuLines);
  drawMetaRow("Personil", personilLines);
  drawMetaRow("Alamat", alamatLines);

  ctx.restore();

  // Subtle top-right verification badge
  ctx.save();
  const badgeFont = Math.max(11, Math.round(13.5 * scale));
  ctx.font = `700 ${badgeFont}px sans-serif`;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 4;
  ctx.fillStyle = "#facc15";
  ctx.fillText("CS IN-HOUSE", w - margin, margin);
  ctx.font = `600 ${Math.max(9, Math.round(10.5 * scale))}px sans-serif`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText("InKes WDH • Verified", w - margin, margin + badgeFont + 3);
  ctx.restore();
}

function compressImage(file, maxWidth, quality, watermarkMeta) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = async () => {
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
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, w, h);

        if (watermarkMeta) {
          const metaObj =
            typeof watermarkMeta === "string"
              ? { waktuText: watermarkMeta, personilText: "-", alamatText: "" }
              : watermarkMeta;
          await drawTimemarkStyleCard(ctx, w, h, metaObj);
        }

        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

document.getElementById("btnSubmitReport").addEventListener("click", async () => {
  const feedback = document.getElementById("submitProgressText");
  const btn = document.getElementById("btnSubmitReport");

  const sessionId = document.getElementById("reportSessionSelect").value;
  const sessionObj = WORKDAY_SESSIONS.find((s) => s.id === sessionId) || WORKDAY_SESSIONS[0];
  const area = document.getElementById("reportAreaInput").value.trim();
  const note = document.getElementById("reportNoteInput").value.trim();
  const checkedTasks = Array.from(
    document.querySelectorAll("#sessionChecklistBox input[type='checkbox']:checked")
  ).map((el) => el.value);

  if (!area) {
    alert("Isi terlebih dahulu lokasi / lantai pekerjaan (misalnya: Koridor Lt.3 atau Toilet Lt.8).");
    return;
  }
  if (!pendingReportAttachments.length) {
    alert("Silakan pilih minimal satu foto bukti atau file .zip terlebih dahulu.");
    return;
  }

  btn.disabled = true;
  feedback.style.color = "#0f766e";
  feedback.textContent = "⏳ Mengunggah file & menyimpan laporan...";

  try {
    const now = new Date();
    const todayKey = getTodayKey(now);
    const timeStr = formatTimeWIB(now);
    const uploadedPhotos = [];
    let zipDriveUrl = "";
    let zipFileName = "";

    for (let i = 0; i < pendingReportAttachments.length; i++) {
      const att = pendingReportAttachments[i];
      feedback.textContent = `⏳ Mengunggah ${i + 1}/${pendingReportAttachments.length}: ${att.name}...`;

      if (att.kind === "zip" && (!systemConfig.gasUrl || !systemConfig.driveFolderUrl)) {
        throw new Error(
          "Untuk mengirim file ZIP, pastikan SPV sudah mengisi Link Folder Induk Google Drive di menu Pengaturan Sistem."
        );
      }

      let finalUrl = att.dataUrl;
      let driveUrl = "";

      if (systemConfig.gasUrl && systemConfig.driveFolderUrl) {
        const suffix = pendingReportAttachments.length > 1 ? `_${i + 1}` : "";
        const ext = att.kind === "zip" ? ".zip" : ".jpg";
        const safeFileName = `${timeStr.replace(":", "-")}_${currentProfile.name}_${area}${suffix}${ext}`;

        const res = await fetch(systemConfig.gasUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            parentFolderUrl: systemConfig.driveFolderUrl,
            monthFolder: getMonthFolderLabel(todayKey),
            dateFolder: formatIndoDateFull(todayKey),
            personName: currentProfile.name,
            fileName: safeFileName,
            mimeType: att.mimeType,
            base64Data: att.dataUrl
          })
        });

        const rawText = await res.text();
        const result = parseJsonSafe(
          rawText,
          "Respon Google Apps Script tidak valid. Pastikan saat Deploy dipilih 'Yang memiliki akses: Siapa saja (Anyone)'."
        );

        if (result.status === "success") {
          driveUrl = result.driveUrl || "";
          if (att.kind === "zip") {
            zipDriveUrl = driveUrl;
            zipFileName = safeFileName;
          } else if (result.imageUrl) {
            finalUrl = result.imageUrl;
          }
        } else {
          throw new Error(result.message || "Gagal mengunggah file ke Google Drive.");
        }
      }

      if (att.kind === "image") {
        uploadedPhotos.push({
          photoUrl: finalUrl,
          driveUrl: driveUrl,
          fileName: att.name
        });
      }
    }

    const primaryPhotoUrl = uploadedPhotos[0]?.photoUrl || "";
    const primaryDriveUrl = zipDriveUrl || uploadedPhotos[0]?.driveUrl || "";

    await addDoc(collection(db, "reports"), {
      uid: currentUser.uid,
      personName: currentProfile.name,
      dateKey: todayKey,
      timeStr: timeStr,
      sessionId: sessionObj.id,
      sessionLabel: sessionObj.label,
      area: area,
      tasks: checkedTasks,
      note: note || "-",
      photoUrl: primaryPhotoUrl,
      photos: uploadedPhotos,
      driveUrl: primaryDriveUrl,
      zipFileName: zipFileName,
      createdAt: serverTimestamp()
    });

    document.getElementById("reportAreaInput").value = "";
    document.getElementById("reportNoteInput").value = "";
    document.getElementById("btnClearReportPhoto").click();

    feedback.style.color = "#15803d";
    feedback.textContent = "✅ Laporan berhasil dikirim dan tercatat di dashboard SPV!";
  } catch (err) {
    feedback.style.color = "#b91c1c";
    feedback.textContent = "❌ Gagal mengirim laporan: " + (err.code || err.message || err);
  } finally {
    btn.disabled = false;
  }
});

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
    items.sort((a, b) => (a.timeStr || "").localeCompare(b.timeStr || ""));

    document.getElementById("myReportCountBadge").textContent = `${items.length} Laporan`;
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
      const gallery =
        Array.isArray(item.photos) && item.photos.length
          ? item.photos
          : item.photoUrl
            ? [{ photoUrl: item.photoUrl }]
            : [];

      const thumbsHtml = gallery
        .map((g) => {
          const fallbackUrl = getDriveFallbackUrl(g.photoUrl);
          const onerrorAttr = fallbackUrl
            ? `onerror="if(!this.dataset.f){this.dataset.f='1';this.src='${escapeHtml(fallbackUrl)}';}"`
            : "";
          return `
            <img
              src="${escapeHtml(g.photoUrl)}"
              ${onerrorAttr}
              alt="Bukti Kerja"
              class="report-thumb"
              title="Ketuk untuk zoom in / perbesar"
              onclick="window.openPhotoZoom(this.src, '${escapeHtml(item.personName)} — ${escapeHtml(item.area)} (${escapeHtml(item.timeStr)} WIB)')"
            />
          `;
        })
        .join("");

      const zipBadgeHtml = item.zipFileName
        ? `<div style="margin-top:6px;"><a href="${escapeHtml(item.driveUrl || "#")}" target="_blank" rel="noopener" class="badge-teal">📦 Arsip ZIP: ${escapeHtml(item.zipFileName)}</a></div>`
        : "";

      return `
        <div class="report-item">
          ${thumbsHtml ? `<div style="display:flex; gap:8px; flex-wrap:wrap;">${thumbsHtml}</div>` : ""}
          <div class="report-body">
            <div class="report-meta">
              <span class="report-time">🕒 ${escapeHtml(item.timeStr)} WIB</span>
              <span class="badge-teal">${escapeHtml(item.sessionLabel)}</span>
            </div>
            <div class="report-area">Lokasi: ${escapeHtml(item.area)}</div>
            <div class="report-tasks"><b>Tugas:</b> ${escapeHtml((item.tasks || []).join(", ") || "-")}</div>
            <div class="report-note"><b>Keterangan:</b> ${escapeHtml(item.note || "-")}</div>
            ${zipBadgeHtml}
          </div>
        </div>
      `;
    })
    .join("");
}

// =========================================================================
// 8. DASHBOARD MONITORING SPV (KLIK PERSONIL -> DETAIL ABSEN & FOTO)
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

function renderSpvStaffGrid() {
  const keyword = (document.getElementById("spvSearchInput").value || "").toLowerCase().trim();
  const allStaff = Object.values(allUsersMap);

  const presentCount = allStaff.filter((u) => !!spvAttendanceMap[u.uid]).length;
  document.getElementById("kpiTotalStaff").textContent = allStaff.length;
  document.getElementById("kpiPresentStaff").textContent = presentCount;
  document.getElementById("kpiAbsentStaff").textContent = Math.max(0, allStaff.length - presentCount);
  document.getElementById("kpiTotalReports").textContent = spvReportsList.length;

  const filtered = allStaff.filter((u) => {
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

  grid.innerHTML = filtered
    .map((u) => {
      const att = spvAttendanceMap[u.uid];
      const userReports = spvReportsList.filter((r) => r.uid === u.uid);
      const isSelected = selectedDetailUid === u.uid;
      const avatarSrc = getSafeAvatar(u.photoUrl, u.name);
      const fallbackSrc = getFallbackAvatar(u.name);

      return `
        <div class="staff-card ${isSelected ? "selected" : ""}" onclick="window.selectStaffForDetail('${u.uid}')">
          <div class="staff-card-top">
            <img src="${escapeHtml(avatarSrc)}" onerror="this.src='${escapeHtml(fallbackSrc)}'" alt="${escapeHtml(u.name)}" />
            <div>
              <div class="staff-name">${escapeHtml(u.name)}</div>
              <div class="staff-sub">${escapeHtml(u.shift || "-")} • ${escapeHtml(u.zone || "-")}</div>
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
    })
    .join("");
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
    .sort((a, b) => (a.timeStr || "").localeCompare(b.timeStr || ""));

  const detailAvatar = document.getElementById("detailAvatar");
  const fallbackSrc = getFallbackAvatar(user.name);
  detailAvatar.onerror = () => {
    detailAvatar.src = fallbackSrc;
  };
  detailAvatar.src = getSafeAvatar(user.photoUrl, user.name);

  document.getElementById("detailName").textContent = user.name;
  document.getElementById("detailShiftBadge").textContent = user.shift || "Personil";
  document.getElementById("detailMeta").textContent = `Zona: ${user.zone || "-"} • ${user.email || "-"}`;
  document.getElementById("detailAttendancePill").textContent = att
    ? `✅ Absen Masuk: Pukul ${att.clockInTime} WIB`
    : "⚠️ Belum melakukan absen masuk pada tanggal ini";

  const waBtn = document.getElementById("btnDetailWaRemind");
  waBtn.onclick = () => {
    const phone = String(user.whatsapp || "").replace(/\D/g, "").replace(/^0/, "62");
    const msg = encodeURIComponent(
      `Halo ${user.name}, mengingatkan untuk absen masuk dan update laporan foto pekerjaan rutin CS In-House sesuai jadwal hari ini ya. Terima kasih.`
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

  let initialShift = currentProfile.shift || "Pagi (06:00 - 14:00)";
  if (!isSpvUser && initialShift === "Supervisor (SPV)") {
    initialShift = "Pagi (06:00 - 14:00)";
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
  pendingProfilePhotoDataUrl = await compressImage(file, 320, 0.78, "");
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
      chosenShift = "Pagi (06:00 - 14:00)";
    }

    const updates = {
      name: name,
      shift: chosenShift,
      zone: document.getElementById("profZoneInput").value.trim() || "Area Umum",
      whatsapp: document.getElementById("profWaInput").value.trim(),
      photoUrl: finalPhotoUrl,
      role: isSpvUser ? "spv" : "staff"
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
  const spvEmails = document
    .getElementById("cfgSpvEmails")
    .value.split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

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
// 11. MODAL ZOOM IN / ZOOM OUT FOTO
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


// =========================================================================
// 12. GENERATOR & UNDUH POSTER QR CODE LAPORAN CEPAT (KHUSUS SPV)
// =========================================================================
function getQrTargetUrl() {
  const baseDir = window.location.href.split("?")[0].split("#")[0].replace(/[^/]*$/, "");
  const qrType = document.getElementById("qrTypeSelect")?.value || "general";
  const areaVal = (document.getElementById("qrCustomAreaInput")?.value || "").trim();
  if (qrType === "area" && areaVal) {
    return `${baseDir}lapor.html?area=${encodeURIComponent(areaVal)}`;
  }
  return `${baseDir}lapor.html`;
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

  // Clean white card background with teal border
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#0f766e";
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, W - 24, H - 24);

  // Header band
  ctx.fillStyle = "#0f766e";
  ctx.fillRect(12, 12, W - 24, 92);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("CS IN-HOUSE • INKES WDH", W / 2, 52);

  ctx.fillStyle = "#ccfbf1";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("SCAN QR UNTUK KIRIM LAPORAN FOTO", W / 2, 82);

  // Draw QR Code centered
  const qrSize = 330;
  ctx.drawImage(qrOffscreen, (W - qrSize) / 2, 124, qrSize, qrSize);

  // Area badge
  ctx.fillStyle = "#f0fdfa";
  ctx.fillRect(36, 472, W - 72, 46);
  ctx.strokeStyle = "#5eead4";
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 472, W - 72, 46);

  ctx.fillStyle = "#0f766e";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText(`LOKASI: ${areaTitle.slice(0, 32)}`, W / 2, 501);

  // Footer instruction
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

          // Jika dibuka di HP/WebView yang memblokir auto-download, tawarkan Web Share API sebagai cadangan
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
      setTimeout(() => { btnCopyQrLink.textContent = "📋 Salin Link QR"; }, 2200);
    } catch (_) {
      prompt("Salin tautan QR di bawah ini:", url);
    }
  });
}
