import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  browserLocalPersistence,
  signInWithPopup,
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

// Register Service Worker immediately for background upload & notification bar progress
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
    const areaVal = getComposedAreaValue() || "-";
    document.getElementById("step3AreaSummary").textContent = `📍 Area: ${areaVal}`;
  } else if (stepNum === 4) {
    const areaVal = getComposedAreaValue() || "-";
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
  msg.textContent = "Membuka jendela login Google...";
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
      msg.style.color = "#b91c1c";
      msg.textContent = "Jendela popup login tertutup atau diblokir. Izinkan popup di browser lalu ketuk tombol lagi.";
    } else {
      msg.style.color = "#b91c1c";
      msg.textContent = "Gagal login: " + (code || err.message);
    }
  } finally {
    btn.disabled = false;
  }
});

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
  avatarEl.onerror = () => { avatarEl.src = fb; };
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
// TAHAP 2: ISI AREA (DROPDOWN KATEGORI + DETAIL OPSIONAL)
// =========================================================================
function getComposedAreaValue() {
  const lockedVisible = !document.getElementById("qrLockedAreaBox").classList.contains("hidden");
  const detail = document.getElementById("qrAreaInput").value.trim();
  if (lockedVisible && qrPresetArea) {
    return detail || qrPresetArea;
  }
  const dropdownEl = document.getElementById("qrAreaDropdown");
  const cat = dropdownEl ? dropdownEl.value.trim() : "";
  if (cat && detail) {
    const lowerCat = cat.toLowerCase();
    const lowerDet = detail.toLowerCase();
    return lowerDet.startsWith(lowerCat) ? detail : `${cat} ${detail}`;
  }
  return cat || detail;
}

document.getElementById("btnUnlockArea").addEventListener("click", () => {
  document.getElementById("qrLockedAreaBox").classList.add("hidden");
  document.getElementById("qrManualAreaBox").classList.remove("hidden");
  const dropdownEl = document.getElementById("qrAreaDropdown");
  if (dropdownEl) {
    dropdownEl.focus();
  } else {
    document.getElementById("qrAreaInput").focus();
  }
});

const qrAreaDropdownEl = document.getElementById("qrAreaDropdown");
if (qrAreaDropdownEl) {
  qrAreaDropdownEl.addEventListener("change", () => {
    if (qrAreaDropdownEl.value) {
      document.getElementById("qrAreaInput").focus();
    }
  });
}

document.getElementById("btnToStep3").addEventListener("click", () => {
  const area = getComposedAreaValue();
  if (!area) {
    alert("Pilih kategori area atau isi lokasi pekerjaan terlebih dahulu.");
    const dropdownEl = document.getElementById("qrAreaDropdown");
    if (dropdownEl) dropdownEl.focus();
    else document.getElementById("qrAreaInput").focus();
    return;
  }
  goToStep(3);
});

// =========================================================================
// TAHAP 3: ISI FOTO HD (SATUAN / MULTI-UPLOAD) & STAMP KARTU TIMEMARK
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
  countLabel.textContent = `⏳ Memproses ${files.length} foto HD...`;

  const now = new Date();
  const areaLabel = getComposedAreaValue();
  const stampText = `${currentProfile.name} • ${formatIndoDateFolder(getTodayKey(now))} ${formatTimeWIB(now)} WIB`;
  const stampMeta = {
    personName: currentProfile.name || "Personil CS",
    zone: areaLabel || currentProfile.zone || "Area Umum",
    dateObj: now
  };

  for (const file of files) {
    const compressed = await compressImage(file, 1920, 0.9, stampText, stampMeta);
    queuedPhotos.push({
      name: file.name || `foto_${queuedPhotos.length + 1}.jpg`,
      dataUrl: compressed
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

  countLabel.textContent = `✅ ${queuedPhotos.length} foto HD siap (bisa tambah foto lagi atau lanjut ke Tahap 4)`;
  grid.classList.remove("hidden");
  grid.innerHTML = queuedPhotos
    .map(
      (p, idx) => `
      <div class="photo-thumb-card">
        <img src="${escapeHtml(p.dataUrl)}" alt="Foto ${idx + 1}" />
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

const LOGO_KIRI_CANDIDATES = ["logo-INKES.webp", "logo-INKES.png", "logo-inkes.webp", "logo-inkes.png"];
const LOGO_KANAN_CANDIDATES = ["logo-K3.png", "logo-k3.png", "logo-CS-INHOUSE.webp"];

function loadFirstAvailableImage(candidates) {
  return new Promise((resolve) => {
    let idx = 0;
    function tryNext() {
      if (idx >= candidates.length) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (img.naturalWidth > 0) {
          resolve(img);
        } else {
          idx++;
          tryNext();
        }
      };
      img.onerror = () => {
        idx++;
        tryNext();
      };
      img.src = candidates[idx];
    }
    tryNext();
  });
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (!words.length) return ["-"];
  const lines = [];
  let currentLine = words[0];
  for (let i = 1; i < words.length; i++) {
    const testLine = currentLine + " " + words[i];
    if (ctx.measureText(testLine).width <= maxWidth) {
      currentLine = testLine;
    } else {
      lines.push(currentLine);
      currentLine = words[i];
    }
  }
  lines.push(currentLine);
  return lines;
}

function formatTimemarkWaktuWIB(d = new Date()) {
  const hari = HARI_INDO[d.getDay()];
  const tgl = String(d.getDate()).padStart(2, "0");
  const bln = BULAN_INDO[d.getMonth()];
  const thn = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hari}, ${tgl} ${bln} ${thn} ${hh}:${mm} WIB`;
}

async function drawTimemarkWatermarkCard(ctx, w, h, watermarkText, watermarkMeta = {}) {
  const [logoKiri, logoKanan] = await Promise.all([
    loadFirstAvailableImage(LOGO_KIRI_CANDIDATES),
    loadFirstAvailableImage(LOGO_KANAN_CANDIDATES)
  ]);

  const shortSide = Math.min(w, h);
  const margin = Math.max(12, Math.round(shortSide * 0.026));

  // 1. Stempel verifikasi pojok kanan atas
  ctx.save();
  const topTitleSize = Math.max(11, Math.round(shortSide * 0.024));
  const topSubSize = Math.max(9, Math.round(shortSide * 0.019));
  ctx.textAlign = "right";
  ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 1;

  ctx.fillStyle = "#facc15";
  ctx.font = `bold ${topTitleSize}px sans-serif`;
  ctx.fillText("CS IN-HOUSE", w - margin, margin + topTitleSize);

  ctx.fillStyle = "#ffffff";
  ctx.font = `600 ${topSubSize}px sans-serif`;
  ctx.fillText("InKes WDH • Verified", w - margin, margin + topTitleSize + Math.round(topSubSize * 1.35));
  ctx.restore();

  // 2. Kartu Timemark pojok kiri bawah
  const cardW = Math.max(225, Math.min(460, Math.round(shortSide * 0.48)));
  const pad = Math.max(8, Math.round(cardW * 0.038));
  const radius = Math.max(8, Math.round(cardW * 0.032));
  const gap = Math.max(6, Math.round(cardW * 0.026));

  const boxW = Math.floor((cardW - pad * 2 - gap) / 2);
  const boxH = Math.round(boxW * 0.42);
  const titleFontSize = Math.max(11, Math.round(cardW * 0.056));
  const headerH = pad + boxH + Math.round(titleFontSize * 1.55);

  const bodyFontSize = Math.max(9, Math.round(cardW * 0.041));
  const lineHeight = Math.round(bodyFontSize * 1.38);
  const rowGap = Math.round(lineHeight * 0.22);

  const dt = watermarkMeta.dateObj instanceof Date ? watermarkMeta.dateObj : new Date();
  const waktuStr = formatTimemarkWaktuWIB(dt);
  const personName = (watermarkMeta.personName || String(watermarkText || "").split("•")[0] || "Personil CS").trim();
  const zoneStr = (watermarkMeta.zone || "").trim();
  const personilStr = zoneStr ? `${personName} (${zoneStr})` : personName;
  const alamatStr = "Jl. Pajajaran No.1, Pamulang Bar., Kec. Pamulang, Kota Tangerang Selatan, Banten 15417";

  ctx.font = `600 ${bodyFontSize}px sans-serif`;
  const colonOffset = Math.round(cardW * 0.23);
  const valOffset = colonOffset + Math.round(bodyFontSize * 0.65);
  const maxValW = cardW - pad - valOffset;

  const rows = [
    { label: "Waktu", lines: wrapCanvasText(ctx, waktuStr, maxValW) },
    { label: "Personil", lines: wrapCanvasText(ctx, personilStr, maxValW) },
    { label: "Alamat", lines: wrapCanvasText(ctx, alamatStr, maxValW) }
  ];

  const totalTextLines = rows.reduce((sum, r) => sum + r.lines.length, 0);
  const bodyH = pad + totalTextLines * lineHeight + (rows.length - 1) * rowGap + pad;
  const cardH = headerH + bodyH;
  const cardX = margin;
  const cardY = h - margin - cardH;

  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.35)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 3;

  ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.clip();

  // Header biru Timemark
  ctx.fillStyle = "#1d4ed8";
  ctx.fillRect(cardX, cardY, cardW, headerH);

  // Kotak putih logo kiri & logo kanan
  const innerRadius = Math.max(4, Math.round(radius * 0.55));
  const leftBoxX = cardX + pad;
  const rightBoxX = cardX + pad + boxW + gap;
  const boxY = cardY + pad;

  ctx.fillStyle = "#ffffff";
  drawRoundedRectPath(ctx, leftBoxX, boxY, boxW, boxH, innerRadius);
  ctx.fill();

  drawRoundedRectPath(ctx, rightBoxX, boxY, boxW, boxH, innerRadius);
  ctx.fill();

  const drawLogoCentered = (img, bx, by, bw, bh) => {
    if (!img) return;
    const innerPad = Math.max(3, Math.round(bh * 0.1));
    const availW = bw - innerPad * 2;
    const availH = bh - innerPad * 2;
    const scale = Math.min(availW / img.width, availH / img.height);
    const dw = Math.round(img.width * scale);
    const dh = Math.round(img.height * scale);
    const dx = bx + Math.round((bw - dw) / 2);
    const dy = by + Math.round((bh - dh) / 2);
    ctx.drawImage(img, dx, dy, dw, dh);
  };

  drawLogoCentered(logoKiri, leftBoxX, boxY, boxW, boxH);
  drawLogoCentered(logoKanan, rightBoxX, boxY, boxW, boxH);

  // Judul "InKes WDH" di header biru
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold ${titleFontSize}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("InKes WDH", cardX + cardW / 2, boxY + boxH + Math.round(titleFontSize * 1.15));

  // Isi teks Waktu, Personil, Alamat
  ctx.textAlign = "left";
  ctx.fillStyle = "#1e293b";
  let curY = cardY + headerH + pad + bodyFontSize;

  rows.forEach((row) => {
    ctx.font = `bold ${bodyFontSize}px sans-serif`;
    ctx.fillText(row.label, cardX + pad, curY);
    ctx.fillText(":", cardX + pad + colonOffset, curY);

    ctx.font = `600 ${bodyFontSize}px sans-serif`;
    row.lines.forEach((lineText, idx) => {
      ctx.fillText(lineText, cardX + pad + valOffset, curY + idx * lineHeight);
    });

    curY += row.lines.length * lineHeight + rowGap;
  });

  ctx.restore();
}

function compressImage(file, maxWidth, quality, watermarkText, watermarkMeta = {}) {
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
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, w, h);

          if (watermarkText) {
            await drawTimemarkWatermarkCard(ctx, w, h, watermarkText, watermarkMeta);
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
  const area = getComposedAreaValue();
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
        fileName: item.name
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
    const dropdownEl = document.getElementById("qrAreaDropdown");
    if (dropdownEl) dropdownEl.value = "";
    document.getElementById("qrAreaInput").value = "";
  }
  renderQueuedPhotos();
  renderTemplateChips();
  goToStep(2);
});

document.getElementById("btnQrGoWeb").addEventListener("click", () => {
  window.location.href = "index.html";
});
