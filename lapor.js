import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  browserLocalPersistence,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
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

setPersistence(auth, browserLocalPersistence).catch(() => {});

let currentUser = null;
let currentProfile = null;
let isSpvUser = false;
let accountReady = false;
let activeStep = 1;
let activeJobId = null;
let wakeLockSentinel = null;
let cachedTimemarkLogos = null;

let systemConfig = {
  gasUrl: "https://script.google.com/macros/s/AKfycbyA7uIBmIYFDGHcXSrTdedwkD107b6e3g9ZvEeiGcdRAk_3L2qmMcSe0Zm25__C1HBb/exec",
  driveFolderUrl: "",
  spvEmails: [...DEFAULT_SPV_EMAILS]
};

let queuedPhotos = [];
let selectedTemplates = new Set();
let clockInterval = null;
let unsubTodayAtt = null;

const urlParams = new URLSearchParams(window.location.search);
const qrPresetArea = (urlParams.get("area") || "").trim();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
  navigator.serviceWorker.addEventListener("message", (event) => {
    const msg = event.data;
    if (!msg || (activeJobId && msg.jobId && msg.jobId !== activeJobId)) return;

    if (msg.type === "QR_UPLOAD_PROGRESS") {
      updateProgressUI(msg.percent, msg.statusText);
    } else if (msg.type === "QR_UPLOAD_DONE") {
      releaseWakeLock();
      showUploadSuccess(msg.summary);
    } else if (msg.type === "QR_UPLOAD_ERROR") {
      releaseWakeLock();
      goToStep(4);
      const statusEl = document.getElementById("qrSubmitStatus");
      statusEl.style.color = "#b91c1c";
      statusEl.textContent = "❌ Gagal mengunggah: " + (msg.error || "Terjadi kesalahan jaringan.");
    }
  });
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

  const [logoLeft, logoK3] = await Promise.all([
    loadFirstAvailableImage([
      "notif-icon.png",
      "notif-icon.webp",
      "notif-icon.jpg",
      "logo-inkes.webp",
      "logo-inkes.png"
    ]),
    loadFirstAvailableImage([
      "logo-k3.png",
      "logo-k3.webp",
      "logo-k3.jpg",
      "logo-k3.jpeg",
      "logo-k3.svg"
    ])
  ]);

  cachedTimemarkLogos = { logoLeft, logoK3 };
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
// NAVIGASI 4 TAHAP (1: AKUN -> 2: AREA -> 3: FOTO -> 4: KETERANGAN)
// =========================================================================
function hideAllCards() {
  ["step1Card", "step2Card", "step3Card", "step4Card", "uploadProgressCard", "qrSuccessCard"].forEach((id) => {
    document.getElementById(id).classList.add("hidden");
  });
}

function goToStep(stepNum) {
  activeStep = stepNum;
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

    if (s < stepNum || (s === 1 && accountReady && stepNum > 1)) {
      pill.classList.add("done");
      numEl.textContent = "✓";
    } else if (s === stepNum) {
      pill.classList.add("active");
      numEl.textContent = String(s);
    } else {
      numEl.textContent = String(s);
    }
  }

  if (stepNum === 3) {
    const areaVal = document.getElementById("qrAreaInput").value.trim() || "-";
    document.getElementById("step3AreaSummary").textContent = `📍 Area: ${areaVal}`;
  } else if (stepNum === 4) {
    const areaVal = document.getElementById("qrAreaInput").value.trim() || "-";
    document.getElementById("step4FullSummary").textContent = `📍 ${areaVal} • 📸 ${queuedPhotos.length} Foto`;
    renderTemplateChips();
  }
}

[1, 2, 3, 4].forEach((s) => {
  document.getElementById(`pillStep${s}`).addEventListener("click", () => {
    if (s === 1 && accountReady) {
      openBiodataForm(currentProfile);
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

getRedirectResult(auth).catch(() => {});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    currentUser = null;
    currentProfile = null;
    accountReady = false;
    document.getElementById("btnEditBioQuick").classList.add("hidden");
    showStep1SubView("step1Login");
    return;
  }

  currentUser = user;
  await loadSystemConfig();
  getTimemarkLogos();

  const emailLower = (user.email || "").toLowerCase().trim();
  isSpvUser = DEFAULT_SPV_EMAILS.includes(emailLower) || systemConfig.spvEmails.includes(emailLower);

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

  completeStep1AndJumpToStep2();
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

function completeStep1AndJumpToStep2() {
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

  listenTodayAttendanceMini();
  goToStep(2);
}

document.getElementById("btnEditBioQuick").addEventListener("click", () => {
  if (currentProfile) openBiodataForm(currentProfile);
});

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
// TAHAP 3: ISI FOTO (WATERMARK CS-INKES WDH + KODE KEASLIAN)
// =========================================================================
document.getElementById("btnEditAreaFromStep3").addEventListener("click", () => goToStep(2));
document.getElementById("btnBackToStep2").addEventListener("click", () => goToStep(2));

document.getElementById("btnQrCamera").addEventListener("click", () => {
  document.getElementById("qrCameraInput").click();
});

document.getElementById("btnQrGallery").addEventListener("click", () => {
  document.getElementById("qrGalleryInput").click();
});

async function handleSelectedFiles(fileList) {
  const files = Array.from(fileList || []).filter((f) => f.type.startsWith("image/"));
  if (!files.length) return;

  const countLabel = document.getElementById("qrPhotoCountLabel");
  countLabel.textContent = `⏳ Memproses ${files.length} foto...`;

  const now = new Date();
  const areaVal = (document.getElementById("qrAreaInput").value || "").trim() || currentProfile.zone || "Area Umum";
  const waktuLabel = formatTimemarkDateTime(now);

  for (const file of files) {
    const authCode = generatePhotoAuthCode(now);
    const timemarkMeta = {
      waktu: waktuLabel,
      personil: currentProfile.name,
      area: areaVal,
      alamat: CAMPUS_ADDRESS,
      verifyCode: authCode
    };
    const compressed = await compressImage(file, 1080, 0.78, timemarkMeta);
    queuedPhotos.push({
      name: file.name || `foto_${queuedPhotos.length + 1}.jpg`,
      dataUrl: compressed,
      verifyCode: authCode
    });
  }

  renderQueuedPhotos();
}

document.getElementById("qrCameraInput").addEventListener("change", async (e) => {
  await handleSelectedFiles(e.target.files);
  e.target.value = "";
});

document.getElementById("qrGalleryInput").addEventListener("change", async (e) => {
  await handleSelectedFiles(e.target.files);
  e.target.value = "";
});

function renderQueuedPhotos() {
  const grid = document.getElementById("qrPhotoPreviewGrid");
  const countLabel = document.getElementById("qrPhotoCountLabel");

  if (!queuedPhotos.length) {
    grid.classList.add("hidden");
    grid.innerHTML = "";
    countLabel.textContent = "Ambil foto kamera atau pilih 1 maupun banyak foto sekaligus.";
    return;
  }

  countLabel.textContent = `✅ ${queuedPhotos.length} foto siap dengan Kode Keaslian (bisa tambah lagi atau lanjut ke Tahap 4)`;
  grid.classList.remove("hidden");
  grid.innerHTML = queuedPhotos
    .map(
      (p, idx) => `
      <div class="photo-thumb-card">
        <img src="${escapeHtml(p.dataUrl)}" alt="Foto ${idx + 1}" />
        <span style="position:absolute; left:4px; bottom:4px; background:rgba(15,23,42,0.82); color:#facc15; font-size:9px; font-family:monospace; font-weight:700; padding:1px 5px; border-radius:4px;">${escapeHtml(p.verifyCode || "")}</span>
        <button type="button" class="btn-remove-thumb" data-idx="${idx}" title="Hapus foto">&times;</button>
      </div>
    `
    )
    .join("");

  grid.querySelectorAll(".btn-remove-thumb").forEach((btn) => {
    btn.addEventListener("click", () => {
      queuedPhotos.splice(Number(btn.dataset.idx), 1);
      renderQueuedPhotos();
    });
  });
}

document.getElementById("btnToStep4").addEventListener("click", () => {
  if (!queuedPhotos.length) {
    alert("Ambil atau pilih minimal 1 foto bukti pekerjaan terlebih dahulu.");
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
  const { logoLeft, logoK3 } = await getTimemarkLogos();
  const baseDim = Math.min(canvasW, canvasH);

  // =====================================================================
  // 1. WATERMARK POJOK KANAN ATAS: "CS-INKES WDH" & "100% Asli"
  // =====================================================================
  ctx.save();
  const topMargin = Math.round(baseDim * 0.046);
  const rightMargin = Math.round(baseDim * 0.026);
  const brandSize = Math.round(baseDim * 0.033);
  const subSize = Math.round(baseDim * 0.0195);

  ctx.shadowColor = "rgba(0, 0, 0, 0.80)";
  ctx.shadowBlur = Math.round(baseDim * 0.008);
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.round(baseDim * 0.002);

  ctx.font = `800 ${brandSize}px sans-serif`;
  ctx.textAlign = "right";
  const wdhW = ctx.measureText(" WDH").width;

  ctx.fillStyle = "#ffffff";
  ctx.fillText(" WDH", canvasW - rightMargin, topMargin);

  ctx.fillStyle = "#facc15";
  ctx.fillText("CS-INKES", canvasW - rightMargin - wdhW, topMargin);

  ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
  ctx.font = `600 ${subSize}px sans-serif`;
  ctx.fillText("100% Asli • Terverifikasi Sistem", canvasW - rightMargin, topMargin + Math.round(baseDim * 0.030));
  ctx.restore();

  // =====================================================================
  // 2. CAP KODE KEASLIAN VERTIKAL DI TEPI KANAN FOTO (BINGKAI KOTAK SIKU PUTIH)
  // =====================================================================
  const authCode = meta.verifyCode || "WDH-2026-ASLI";
  ctx.save();
  const sideFontSize = Math.max(13, Math.round(baseDim * 0.0185));
  const verifyLabel = `${authCode}  •  CS-INKES WDH 100% Asli`;
  const sideX = canvasW - Math.round(baseDim * 0.020);
  const sideCenterY = Math.round(canvasH * 0.5);

  ctx.translate(sideX, sideCenterY);
  ctx.rotate(-Math.PI / 2);
  ctx.font = `700 ${sideFontSize}px monospace`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  const iconR = sideFontSize * 0.54;
  const gapIconText = Math.round(sideFontSize * 0.55);
  const textW = ctx.measureText(verifyLabel).width;
  const contentW = iconR * 2 + gapIconText + textW;
  const padX = Math.round(sideFontSize * 0.72);
  const padY = Math.round(sideFontSize * 0.42);
  const boxW = Math.round(contentW + padX * 2);
  const boxH = Math.round(sideFontSize + padY * 2);
  const boxX = Math.round(-boxW / 2);
  const boxY = Math.round(-boxH / 2);

  // Bingkai kotak siku putih solid + border putih tegas
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(2, baseDim * 0.0024);
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  const iconCx = boxX + padX + iconR;
  ctx.beginPath();
  ctx.arc(iconCx, 0, iconR, 0, Math.PI * 2);
  ctx.fillStyle = "#0f766e";
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(iconCx - iconR * 0.42, 0);
  ctx.lineTo(iconCx - iconR * 0.08, iconR * 0.36);
  ctx.lineTo(iconCx + iconR * 0.48, -iconR * 0.34);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(1.5, baseDim * 0.0022);
  ctx.stroke();

  ctx.fillStyle = "#0f172a";
  ctx.fillText(verifyLabel, iconCx + iconR + gapIconText, 0);
  ctx.restore();

  // =====================================================================
  // 3. PANEL KARTU TRANSPARAN DI POJOK KIRI BAWAH (LOGO TETAP JELAS)
  // =====================================================================
  const cardW = Math.round(baseDim * 0.53);
  const pad = Math.round(baseDim * 0.018);
  const headerH = Math.round(baseDim * 0.132);
  const fontSize = Math.round(baseDim * 0.0215);
  const lineH = Math.round(baseDim * 0.029);
  const cornerRadius = Math.round(baseDim * 0.022);

  ctx.font = `600 ${fontSize}px sans-serif`;
  const labelColW = Math.round(baseDim * 0.105);
  const colonColW = Math.round(baseDim * 0.016);
  const valMaxW = cardW - pad * 2 - labelColW - colonColW;

  const personilWithArea = meta.area ? `${meta.personil} • ${meta.area}` : meta.personil;
  const waktuLines = wrapCanvasText(ctx, meta.waktu, valMaxW);
  const personilLines = wrapCanvasText(ctx, personilWithArea, valMaxW);
  const alamatLines = wrapCanvasText(ctx, meta.alamat, valMaxW);
  const kodeLines = [authCode];

  const totalLines = waktuLines.length + personilLines.length + alamatLines.length + kodeLines.length;
  const rowGap = Math.round(baseDim * 0.005);
  const bodyH = pad * 2 + totalLines * lineH + rowGap * 3;
  const cardH = headerH + bodyH;
  const cardX = Math.round(baseDim * 0.022);
  const cardY = canvasH - cardH - Math.round(baseDim * 0.022);

  // Latar belakang papan panel dibuat semi-transparan agar foto di baliknya tetap terlihat
  ctx.save();
  drawRoundRectPath(ctx, cardX, cardY, cardW, cardH, cornerRadius);
  ctx.clip();

  const hdrGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
  hdrGrad.addColorStop(0, "rgba(15, 118, 110, 0.54)");
  hdrGrad.addColorStop(1, "rgba(29, 78, 216, 0.54)");
  ctx.fillStyle = hdrGrad;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  const bodyY = cardY + headerH;
  ctx.fillStyle = "rgba(255, 255, 255, 0.44)";
  ctx.fillRect(cardX, bodyY, cardW, bodyH);

  ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
  ctx.fillRect(cardX, bodyY, cardW, Math.max(1, Math.round(baseDim * 0.0015)));

  ctx.save();
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0, 0, 0, 0.70)";
  ctx.shadowBlur = Math.round(baseDim * 0.006);

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${Math.round(baseDim * 0.027)}px sans-serif`;
  ctx.fillText("InKes WDH", cardX + cardW / 2, cardY + Math.round(headerH * 0.46));

  ctx.fillStyle = "#fef08a";
  ctx.font = `700 ${Math.round(baseDim * 0.0175)}px sans-serif`;
  ctx.fillText("laporan CS-INKes", cardX + cardW / 2, cardY + Math.round(headerH * 0.77));
  ctx.restore();

  ctx.textAlign = "left";
  let curY = bodyY + pad + fontSize - Math.round(baseDim * 0.003);
  const rows = [
    { label: "Waktu", lines: waktuLines, isCode: false },
    { label: "Personil", lines: personilLines, isCode: false },
    { label: "Alamat", lines: alamatLines, isCode: false },
    { label: "Kode Asli", lines: kodeLines, isCode: true }
  ];

  for (const row of rows) {
    ctx.save();
    ctx.shadowColor = "rgba(255, 255, 255, 0.85)";
    ctx.shadowBlur = Math.round(baseDim * 0.004);
    ctx.fillStyle = "#0f172a";
    ctx.font = `700 ${fontSize}px sans-serif`;
    ctx.fillText(row.label, cardX + pad, curY);
    ctx.fillText(":", cardX + pad + labelColW, curY);

    const valStartX = cardX + pad + labelColW + colonColW;
    if (row.isCode) {
      ctx.font = `800 ${fontSize}px monospace`;
      row.lines.forEach((ln, idx) => {
        const lineY = curY + idx * lineH;
        const boxPadX = Math.round(fontSize * 0.45);
        const boxPadY = Math.round(fontSize * 0.2);
        const boxW = Math.round(ctx.measureText(ln).width + boxPadX * 2);
        const boxH = Math.round(fontSize * 1.15 + boxPadY * 2);
        const boxX = valStartX - boxPadX;
        const boxY = lineY - fontSize + boxPadY;

        ctx.save();
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        drawRoundRectPath(ctx, boxX, boxY, boxW, boxH, Math.round(fontSize * 0.35));
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.strokeStyle = "#10b981";
        ctx.lineWidth = Math.max(1.2, baseDim * 0.0016);
        ctx.stroke();

        ctx.fillStyle = "#064e3b";
        ctx.fillText(ln, valStartX, lineY);
        ctx.restore();
      });
    } else {
      ctx.fillStyle = "#0f172a";
      ctx.font = `600 ${fontSize}px sans-serif`;
      row.lines.forEach((ln, idx) => {
        ctx.fillText(ln, valStartX, curY + idx * lineH);
      });
    }
    ctx.restore();
    curY += row.lines.length * lineH + rowGap;
  }

  ctx.restore();

  // Bingkai luar papan panel transparan
  ctx.save();
  drawRoundRectPath(ctx, cardX, cardY, cardW, cardH, cornerRadius);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = Math.max(1.2, baseDim * 0.0018);
  ctx.stroke();
  ctx.restore();

  // Logo digambar terpisah dengan opasitas penuh (100%) agar tetap tajam & jelas
  const logoBoxSize = Math.round(headerH * 0.72);
  const logoBoxY = cardY + Math.round((headerH - logoBoxSize) / 2);
  const leftLogoX = cardX + pad;
  const rightLogoX = cardX + cardW - pad - logoBoxSize;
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
  document.getElementById("qrSuccessCard").classList.remove("hidden");
  document.getElementById("qrSuccessSummary").innerHTML =
    `<b>${escapeHtml(summary.personName)}</b> • ${escapeHtml(summary.area)}<br>` +
    `${summary.photoCount} foto terkirim pada <b>${escapeHtml(summary.timeStr)} WIB</b> (${escapeHtml(summary.dateFolder)})<br>` +
    `<span style="color:#0f766e; font-weight:600;">${escapeHtml(summary.note)}</span>`;
}

document.getElementById("btnQrSubmit").addEventListener("click", async () => {
  const area = document.getElementById("qrAreaInput").value.trim();
  const optionalNote = document.getElementById("qrOptionalNote").value.trim();
  const chosenTemplates = Array.from(selectedTemplates);

  if (!area) {
    goToStep(2);
    return;
  }
  if (!queuedPhotos.length) {
    goToStep(3);
    return;
  }
  if (!chosenTemplates.length && !optionalNote) {
    alert("Klik minimal 1 template keterangan pekerjaan (atau isi keterangan tambahan).");
    return;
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

  hideAllCards();
  document.getElementById("uploadProgressCard").classList.remove("hidden");
  updateProgressUI(5, `Memulai unggahan ${queuedPhotos.length} foto...`);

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
      updateProgressUI(pct, `Mengunggah foto ${i + 1} dari ${queuedPhotos.length}...`);

      let finalUrl = item.dataUrl;
      let driveUrl = "";

      if (systemConfig.gasUrl && systemConfig.driveFolderUrl) {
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

    releaseWakeLock();
    showUploadSuccess({
      personName: currentProfile.name,
      area,
      photoCount: uploadedPhotos.length,
      timeStr,
      dateFolder,
      note: combinedNote
    });
  } catch (err) {
    releaseWakeLock();
    goToStep(4);
    const statusEl = document.getElementById("qrSubmitStatus");
    statusEl.style.color = "#b91c1c";
    statusEl.textContent = "❌ Gagal mengirim: " + (err.code || err.message || err);
  }
});

document.getElementById("btnQrSendAnother").addEventListener("click", () => {
  queuedPhotos = [];
  selectedTemplates.clear();
  activeJobId = null;
  document.getElementById("qrOptionalNote").value = "";
  document.getElementById("qrSubmitStatus").textContent = "";
  if (!qrPresetArea) {
    document.getElementById("qrAreaInput").value = "";
    document.querySelectorAll("#quickAreaChips .area-chip").forEach((c) => c.classList.remove("active"));
  }
  renderQueuedPhotos();
  renderTemplateChips();
  goToStep(2);
});

document.getElementById("btnQrGoWeb").addEventListener("click", () => {
  window.location.href = "index.html";
});
