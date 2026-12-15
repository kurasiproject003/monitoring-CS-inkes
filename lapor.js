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
let systemConfig = {
  gasUrl: "https://script.google.com/macros/s/AKfycbyA7uIBmIYFDGHcXSrTdedwkD107b6e3g9ZvEeiGcdRAk_3L2qmMcSe0Zm25__C1HBb/exec",
  driveFolderUrl: "",
  spvEmails: [...DEFAULT_SPV_EMAILS]
};

let queuedPhotos = [];
let selectedTemplates = new Set();
let clockInterval = null;
let unsubTodayAtt = null;

// Read ?area=... from QR URL if present
const urlParams = new URLSearchParams(window.location.search);
const qrPresetArea = (urlParams.get("area") || "").trim();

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

function showScreen(screenId) {
  ["qrLoadingCard", "qrLoginCard", "qrBiodataCard", "qrReportShell"].forEach((id) => {
    document.getElementById(id).classList.toggle("hidden", id !== screenId);
  });
}

// =========================================================================
// 1. AUTENTIKASI OTOMATIS & CEK BIODATA
// =========================================================================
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
    showScreen("qrLoginCard");
    return;
  }

  currentUser = user;
  await loadSystemConfig();

  const emailLower = (user.email || "").toLowerCase().trim();
  isSpvUser = DEFAULT_SPV_EMAILS.includes(emailLower) || systemConfig.spvEmails.includes(emailLower);

  const userRef = doc(db, "users", user.uid);
  const snap = await getDoc(userRef);

  if (!snap.exists()) {
    // Personil baru -> minta isi biodata singkat dulu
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
    openBiodataForm(currentProfile);
    return;
  }

  enterQuickReportUI();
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
  showScreen("qrBiodataCard");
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
    enterQuickReportUI();
  } catch (err) {
    alert("Gagal menyimpan biodata: " + (err.code || err.message));
  } finally {
    btn.disabled = false;
    btn.textContent = "Simpan Biodata & Lanjut Lapor";
  }
});

// =========================================================================
// 2. ANTARMUKA SIMPLE QUICK-REPORT & REAL-TIME SYNC
// =========================================================================
function enterQuickReportUI() {
  showScreen("qrReportShell");

  const avatarEl = document.getElementById("qrUserAvatar");
  const fb = getFallbackAvatar(currentProfile.name);
  avatarEl.onerror = () => { avatarEl.src = fb; };
  avatarEl.src = currentProfile.photoUrl || currentUser.photoURL || fb;
  document.getElementById("qrUserName").textContent = currentProfile.name;

  // Area preset from QR URL (?area=...)
  if (qrPresetArea) {
    document.getElementById("qrLockedAreaText").textContent = `📍 ${qrPresetArea}`;
    document.getElementById("qrAreaInput").value = qrPresetArea;
    document.getElementById("qrLockedAreaBox").classList.remove("hidden");
    document.getElementById("qrManualAreaBox").classList.add("hidden");
  } else {
    document.getElementById("qrLockedAreaBox").classList.add("hidden");
    document.getElementById("qrManualAreaBox").classList.remove("hidden");
  }

  renderTemplateChips();
  startRealTimeClock();
  listenTodayAttendanceMini();
}

document.getElementById("btnEditBioQuick").addEventListener("click", () => {
  openBiodataForm(currentProfile);
});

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
// 3. TEMPLATE KETERANGAN TINGGAL KLIK
// =========================================================================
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

// =========================================================================
// 4. UPLOAD FOTO SATUAN / MULTI-UPLOAD + KOMPRESI & WATERMARK REAL-TIME
// =========================================================================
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
  const stampText = `${currentProfile.name} • ${formatIndoDateFolder(getTodayKey(now))} ${formatTimeWIB(now)} WIB`;

  for (const file of files) {
    const compressed = await compressImage(file, 1080, 0.78, stampText);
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

  countLabel.textContent = `✅ ${queuedPhotos.length} foto siap dikirim (ketuk kamera/galeri lagi untuk tambah foto)`;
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

function compressImage(file, maxWidth, quality, watermarkText) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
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

        if (watermarkText) {
          const barH = Math.max(26, Math.round(h * 0.045));
          ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
          ctx.fillRect(0, h - barH, w, barH);
          ctx.fillStyle = "#ffffff";
          ctx.font = `bold ${Math.max(12, Math.round(barH * 0.48))}px sans-serif`;
          ctx.fillText(watermarkText, 10, h - Math.round(barH * 0.3));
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

// =========================================================================
// 5. KIRIM LAPORAN KE GOOGLE DRIVE & WEB MONITORING (FIRESTORE)
// =========================================================================
document.getElementById("btnQrSubmit").addEventListener("click", async () => {
  const area = document.getElementById("qrAreaInput").value.trim();
  const optionalNote = document.getElementById("qrOptionalNote").value.trim();
  const chosenTemplates = Array.from(selectedTemplates);
  const statusEl = document.getElementById("qrSubmitStatus");
  const btn = document.getElementById("btnQrSubmit");

  if (!area) {
    alert("Pilih atau ketik lokasi/area pekerjaan terlebih dahulu.");
    document.getElementById("qrAreaInput").focus();
    return;
  }
  if (!queuedPhotos.length) {
    alert("Ambil atau pilih minimal 1 foto bukti pekerjaan.");
    return;
  }
  if (!chosenTemplates.length && !optionalNote) {
    alert("Klik minimal 1 template keterangan pekerjaan (atau isi keterangan tambahan).");
    return;
  }

  btn.disabled = true;
  statusEl.style.color = "#0f766e";
  statusEl.textContent = "⏳ Mengirim foto ke Google Drive & Web Monitoring...";

  try {
    const now = new Date();
    const todayKey = getTodayKey(now);
    const timeStr = formatTimeWIB(now);
    const activeSession = getCurrentActiveSession(now);
    const uploadedPhotos = [];

    for (let i = 0; i < queuedPhotos.length; i++) {
      const item = queuedPhotos[i];
      statusEl.textContent = `⏳ Mengunggah foto ${i + 1} dari ${queuedPhotos.length}...`;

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
            dateFolder: formatIndoDateFolder(todayKey),
            personName: currentProfile.name,
            fileName: safeFileName,
            mimeType: "image/jpeg",
            base64Data: item.dataUrl
          })
        });

        const rawText = await res.text();
        let result = null;
        try {
          result = JSON.parse(rawText);
        } catch (_) {
          throw new Error("Respon Google Apps Script tidak valid.");
        }

        if (result.status === "success") {
          driveUrl = result.driveUrl || "";
          if (result.imageUrl) finalUrl = result.imageUrl;
        } else {
          throw new Error(result.message || "Gagal mengunggah foto ke Google Drive.");
        }
      }

      uploadedPhotos.push({
        photoUrl: finalUrl,
        driveUrl: driveUrl,
        fileName: item.name
      });
    }

    const combinedNote = optionalNote
      ? optionalNote
      : chosenTemplates.join(" • ");

    await addDoc(collection(db, "reports"), {
      uid: currentUser.uid,
      personName: currentProfile.name,
      dateKey: todayKey,
      timeStr: timeStr,
      sessionId: activeSession.id,
      sessionLabel: activeSession.label,
      area: area,
      tasks: chosenTemplates.length ? chosenTemplates : [optionalNote],
      note: combinedNote,
      photoUrl: uploadedPhotos[0]?.photoUrl || "",
      photos: uploadedPhotos,
      driveUrl: uploadedPhotos[0]?.driveUrl || "",
      source: "qr-scan",
      createdAt: serverTimestamp()
    });

    // Show success screen
    document.getElementById("qrFormCard").classList.add("hidden");
    document.getElementById("qrSuccessCard").classList.remove("hidden");
    document.getElementById("qrSuccessSummary").innerHTML =
      `<b>${escapeHtml(currentProfile.name)}</b> • ${escapeHtml(area)}<br>` +
      `${uploadedPhotos.length} foto terkirim pada <b>${timeStr} WIB</b> (${escapeHtml(formatIndoDateFolder(todayKey))})<br>` +
      `<span style="color:#0f766e; font-weight:600;">${escapeHtml(chosenTemplates.join(", ") || optionalNote)}</span>`;
    statusEl.textContent = "";
  } catch (err) {
    statusEl.style.color = "#b91c1c";
    statusEl.textContent = "❌ Gagal mengirim: " + (err.code || err.message || err);
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("btnQrSendAnother").addEventListener("click", () => {
  queuedPhotos = [];
  selectedTemplates.clear();
  document.getElementById("qrOptionalNote").value = "";
  if (!qrPresetArea) {
    document.getElementById("qrAreaInput").value = "";
    document.querySelectorAll("#quickAreaChips .area-chip").forEach((c) => c.classList.remove("active"));
  }
  renderQueuedPhotos();
  renderTemplateChips();
  document.getElementById("qrSuccessCard").classList.add("hidden");
  document.getElementById("qrFormCard").classList.remove("hidden");
});

document.getElementById("btnQrGoWeb").addEventListener("click", () => {
  window.location.href = "index.html";
});
