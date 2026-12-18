/**
 * kamera.js — Modul Kamera Foto & Video Terpadu untuk monitoring-CS-inkes
 */
(function () {
  "use strict";

  var WM = window.WdhWatermark;
  if (!WM) {
    console.error("WdhWatermark (watermark.js) belum dimuat.");
    return;
  }

  var PRIMARY_SPV_EMAIL = "khusnuladim3@gmail.com";
  var LEADER_EMAILS = ["khusnuladim4@gmail.com"];
  var EXCLUDED_SPV_EMAILS = ["khusnuladim@gmail.com"];

  var WORKDAY_SESSIONS = [
    { id: "pagi-opening", label: "Jadwal Pagi 1 — Opening Routine (06:00 - 08:30)", startMin: 360, endMin: 510 },
    { id: "pagi-lanjutan", label: "Jadwal Pagi 2 — Sesi Pagi Lanjutan (09:00 - 11:30)", startMin: 540, endMin: 690 },
    { id: "siang-rutin", label: "Jadwal Siang — Pembersihan & Cek AC (12:30 - 17:00)", startMin: 750, endMin: 1020 },
    { id: "malam-sore", label: "Jadwal Malam 1 — Cek AC Kelas (18:00 - 19:00)", startMin: 1080, endMin: 1140 },
    { id: "malam-closing", label: "Jadwal Malam 2 — Closing Operasional (21:00 - 22:00)", startMin: 1260, endMin: 1320 },
    { id: "temuan-khusus", label: "Laporan Rutin / Temuan Sarpras / Event", startMin: -1, endMin: -1 },
  ];

  var MAX_PHOTO_DIM = 1440;
  var PHOTO_JPEG_QUALITY = 0.86;
  var DRAFT_STORAGE_KEY = "wdh_kamera_draft_v1";
  var DRAFT_MAX_AGE_MS = 30 * 60 * 1000;

  var MAX_VIDEO_SECONDS = 60;
  var SOFT_MAX_VIDEO_MB = 20;
  var TARGET_FPS = 30;
  var VIDEO_BITRATE = 1500000;

  var params = new URLSearchParams(window.location.search);
  var initialArea = (params.get("area") || "").trim();
  var fromPage = (params.get("from") || "").trim().toLowerCase();
  var initialMode = (params.get("mode") || "photo").toLowerCase() === "video" ? "video" : "photo";

  var state = {
    mode: initialMode,
    facingMode: "environment",
    aspect: "portrait",
    micEnabled: true,
    torchOn: false,
    includeVideoSeconds: true,
    area: initialArea || "SEMUA AREA",
    personName: "Personil",
    personNameCustom: false,
    note: "",
    currentCode: WM.generateVerifyCode(new Date()),
    isRecording: false,
    isProcessingNativePhoto: false,
    recordStartMs: 0,
    recordDurationSec: 0,
    logos: { inkes: null, k3: null, csInkes: null },
    logosPromise: null,
    stream: null,
    cameraSessionId: 0,
    mediaRecorder: null,
    recordedChunks: [],
    activeMimeType: "video/webm",
    rafId: null,
    fallbackTimer: null,
    recTimerId: null,
    capturedBlob: null,
    capturedKind: "photo",
    capturedIncludeSeconds: false,
    capturedObjectUrl: null,
    capturedFileName: "",
    capturedMimeType: "image/jpeg",
    capturedWidth: 0,
    capturedHeight: 0,
    capturedCode: "",
    capturedParts: null,
    capturedSession: null,
    capturedUploaded: false,
    fbReady: false,
    auth: null,
    db: null,
    user: null,
    userProfile: null,
    settings: null,
  };

  var el = {
    video: document.getElementById("cameraVideo"),
    canvas: document.getElementById("liveCanvas"),
    nativePhotoInput: document.getElementById("nativePhotoInput"),
    nativePhotoStage: document.getElementById("nativePhotoStage"),
    btnNativePhotoLaunch: document.getElementById("btnNativePhotoLaunch"),
    loading: document.getElementById("camLoading"),
    loadingText: document.getElementById("camLoadingText"),
    banner: document.getElementById("camBanner"),
    connPill: document.getElementById("connPill"),
    recIndicator: document.getElementById("recIndicator"),
    recTimer: document.getElementById("recTimer"),
    btnBack: document.getElementById("btnBack"),
    btnMic: document.getElementById("btnMic"),
    btnTorch: document.getElementById("btnTorch"),
    btnSwitchCam: document.getElementById("btnSwitchCam"),
    btnEditArea: document.getElementById("btnEditArea"),
    areaChipText: document.getElementById("areaChipText"),
    codeChip: document.getElementById("codeChip"),
    modePhoto: document.getElementById("modePhoto"),
    modeVideo: document.getElementById("modeVideo"),
    btnOrientation: document.getElementById("btnOrientation"),
    orientationLabel: document.getElementById("orientationLabel"),
    btnShutter: document.getElementById("btnShutter"),
    btnNoteToggle: document.getElementById("btnNoteToggle"),
    camHint: document.getElementById("camHint"),
    metaModal: document.getElementById("metaModal"),
    inputArea: document.getElementById("inputArea"),
    inputPerson: document.getElementById("inputPerson"),
    inputNote: document.getElementById("inputNote"),
    chkVideoSeconds: document.getElementById("chkVideoSeconds"),
    btnMetaCancel: document.getElementById("btnMetaCancel"),
    btnMetaSave: document.getElementById("btnMetaSave"),
    previewModal: document.getElementById("previewModal"),
    previewTitle: document.getElementById("previewTitle"),
    previewCode: document.getElementById("previewCode"),
    previewImg: document.getElementById("previewImg"),
    previewVideo: document.getElementById("previewVideo"),
    previewMeta: document.getElementById("previewMeta"),
    previewNote: document.getElementById("previewNote"),
    uploadStatus: document.getElementById("uploadStatus"),
    btnRetake: document.getElementById("btnRetake"),
    btnDownloadLocal: document.getElementById("btnDownloadLocal"),
    btnUploadDrive: document.getElementById("btnUploadDrive"),
  };

  var ctx = el.canvas.getContext("2d", { alpha: false });

  function getActiveSession(parts) {
    var p = parts || WM.getJakartaParts(new Date());
    var mins = parseInt(p.hour, 10) * 60 + parseInt(p.minute, 10);
    for (var i = 0; i < WORKDAY_SESSIONS.length; i++) {
      var s = WORKDAY_SESSIONS[i];
      if (s.startMin >= 0 && mins >= s.startMin && mins <= s.endMin) return s;
    }
    return WORKDAY_SESSIONS[WORKDAY_SESSIONS.length - 1];
  }

  function resolveUserRoleAndShift() {
    var emailLower = String((state.user && state.user.email) || "").toLowerCase().trim();
    var spvList =
      state.settings && Array.isArray(state.settings.spvEmails)
        ? state.settings.spvEmails.map(function (e) {
            return String(e || "").toLowerCase().trim();
          })
        : [PRIMARY_SPV_EMAIL];
    var isSpv =
      emailLower === PRIMARY_SPV_EMAIL ||
      (spvList.indexOf(emailLower) !== -1 &&
        EXCLUDED_SPV_EMAILS.indexOf(emailLower) === -1 &&
        LEADER_EMAILS.indexOf(emailLower) === -1);
    var isLeader = !isSpv && LEADER_EMAILS.indexOf(emailLower) !== -1;

    var profileRole = state.userProfile && state.userProfile.role ? state.userProfile.role : "";
    var profileShift = state.userProfile && state.userProfile.shift ? state.userProfile.shift : "";

    var role = isSpv ? "spv" : isLeader ? "leader" : profileRole === "spv" ? "staff" : profileRole || "staff";
    var shift = isSpv
      ? "Supervisor (SPV)"
      : isLeader
        ? "Leader"
        : profileShift === "Supervisor (SPV)"
          ? "Personil CS"
          : profileShift || "";

    return { role: role, shift: shift };
  }

  function parseJsonSafe(rawText, fallbackMsg) {
    try {
      return JSON.parse(rawText);
    } catch (e) {
      throw new Error(fallbackMsg);
    }
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showBanner(msg, isError) {
    if (!msg) {
      el.banner.hidden = true;
      el.banner.textContent = "";
      el.banner.classList.remove("error");
      return;
    }
    el.banner.hidden = false;
    el.banner.textContent = msg;
    el.banner.classList.toggle("error", Boolean(isError));
  }

  function setConnPill(text, level) {
    el.connPill.textContent = text;
    el.connPill.classList.remove("ok", "warn");
    if (level) el.connPill.classList.add(level);
  }

  function sanitizeFilePart(str, fallback) {
    var cleaned = String(str || "")
      .replace(/[\\/:*?"<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return cleaned || fallback || "data";
  }

  function formatDuration(sec) {
    var s = Math.max(0, Math.floor(sec));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
  }

  function extractDriveFileId(url) {
    if (!url) return "";
    var s = String(url);
    var m = s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (m) return m[1];
    m = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (m) return m[1];
    m = s.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
    if (m) return m[1];
    return "";
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        resolve(reader.result);
      };
      reader.onerror = function () {
        reject(new Error("Gagal membaca file hasil kamera."));
      };
      reader.readAsDataURL(blob);
    });
  }

  function saveDraft() {
    try {
      var payload = {
        sourceUrlArea: initialArea,
        area: state.area,
        personName: state.personName,
        personNameCustom: Boolean(state.personNameCustom),
        note: state.note,
        includeVideoSeconds: Boolean(state.includeVideoSeconds),
        savedAt: Date.now(),
      };
      window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {}
  }

  function restoreDraft() {
    try {
      var raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      var draft = JSON.parse(raw);
      if (!draft || typeof draft.savedAt !== "number") return;
      if (Date.now() - draft.savedAt > DRAFT_MAX_AGE_MS) {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        return;
      }
      var sameUrlContext = !initialArea || draft.sourceUrlArea === initialArea;
      if (sameUrlContext && draft.area) {
        state.area = String(draft.area).trim() || state.area;
      }
      if (sameUrlContext && typeof draft.note === "string") {
        state.note = draft.note;
      }
      if (typeof draft.includeVideoSeconds === "boolean") {
        state.includeVideoSeconds = draft.includeVideoSeconds;
      }
      if (draft.personNameCustom && draft.personName) {
        state.personName = String(draft.personName).trim() || state.personName;
        state.personNameCustom = true;
      }
    } catch (e) {}
  }

  function refreshChips() {
    el.areaChipText.textContent = state.area || "SEMUA AREA";
    el.codeChip.textContent = state.currentCode;
    el.orientationLabel.textContent =
      state.mode === "photo" ? "ASLI" : state.aspect === "portrait" ? "9:16" : "16:9";
  }

  function setMode(newMode, opts) {
    opts = opts || {};
    if (state.isRecording || state.isProcessingNativePhoto) return;
    state.mode = newMode === "video" ? "video" : "photo";
    var isVideo = state.mode === "video";

    el.modePhoto.classList.toggle("active", !isVideo);
    el.modePhoto.setAttribute("aria-selected", String(!isVideo));
    el.modeVideo.classList.toggle("active", isVideo);
    el.modeVideo.setAttribute("aria-selected", String(isVideo));
    el.btnShutter.classList.toggle("video-mode", isVideo);
    el.btnShutter.setAttribute("aria-label", isVideo ? "Mulai Rekam Video" : "Buka Kamera HP untuk Foto");

    el.nativePhotoStage.hidden = isVideo;
    el.canvas.hidden = !isVideo;
    el.btnMic.style.display = isVideo ? "inline-flex" : "none";
    el.btnSwitchCam.style.display = isVideo ? "inline-flex" : "none";

    if (isVideo) {
      el.btnOrientation.disabled = false;
      el.btnOrientation.classList.remove("is-native-ratio");
      el.btnOrientation.title = "Ganti Rasio Potret / Lanskap";
      el.camHint.textContent =
        "Ketuk tombol merah untuk mulai merekam video ber-watermark (maks. " + MAX_VIDEO_SECONDS + " dtk)";
      syncCanvasSize();
      refreshChips();
      if (!opts.skipCameraStart && !state.stream) {
        startCamera();
      }
    } else {
      stopRenderLoop();
      stopCameraStream();
      el.loading.hidden = true;
      el.btnTorch.hidden = true;
      el.btnOrientation.disabled = true;
      el.btnOrientation.classList.add("is-native-ratio");
      el.btnOrientation.title = "Rasio mengikuti foto asli kamera bawaan HP";
      el.camHint.textContent =
        "Ketuk tombol putih untuk membuka kamera bawaan HP (rasio asli, tanpa crop/zoom)";
      refreshChips();
      showBanner("", false);
      if (state.fbReady && !state.user) {
        showBanner(
          "Anda belum login di Web Monitoring Utama. Hasil tetap bisa diunduh ke HP, atau login dulu agar otomatis terkirim ke Drive & Dashboard.",
          false
        );
      } else if (state.fbReady && state.user && (!state.settings || !state.settings.gasUrl)) {
        showBanner(
          "Pengaturan gasUrl pada settings/general belum terbaca. Pastikan SPV sudah mengatur link Apps Script Drive.",
          false
        );
      }
    }
  }

  function syncCanvasSize() {
    if (state.aspect === "portrait") {
      el.canvas.width = 720;
      el.canvas.height = 1280;
    } else {
      el.canvas.width = 1280;
      el.canvas.height = 720;
    }
  }

  function initFirebase() {
    var cfg = window.WDH_FIREBASE_CONFIG;
    var hasValidCfg =
      cfg &&
      cfg.projectId &&
      cfg.apiKey &&
      String(cfg.apiKey).indexOf("ISI_DARI_") === -1 &&
      typeof window.firebase !== "undefined";

    if (!hasValidCfg) {
      setConnPill("Mode Lokal", "warn");
      showBanner(
        "firebase-config.js belum diisi API Key dari app.js web induk. Kamera & watermark tetap bisa dicoba dan disimpan ke HP.",
        false
      );
      return;
    }

    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(cfg);
      }
      state.auth = firebase.auth();
      state.db = firebase.firestore();
      state.fbReady = true;

      setConnPill("Cek Akun...", "warn");

      state.auth.onAuthStateChanged(function (user) {
        state.user = user || null;
        if (!user) {
          setConnPill("Belum Login", "warn");
          showBanner(
            "Anda belum login di Web Monitoring Utama. Hasil tetap bisa diunduh ke HP, atau login dulu agar otomatis terkirim ke Drive & Dashboard.",
            false
          );
          return;
        }
        showBanner("", false);
        loadUserAndSettings(user);
      });
    } catch (err) {
      console.error("Gagal inisialisasi Firebase:", err);
      setConnPill("Error DB", "warn");
      showBanner("Koneksi database gagal: " + (err.message || err), true);
    }
  }

  function loadUserAndSettings(user) {
    Promise.all([
      state.db.collection("users").doc(user.uid).get(),
      state.db.collection("settings").doc("general").get(),
    ])
      .then(function (results) {
        var userSnap = results[0];
        var settingsSnap = results[1];

        if (userSnap.exists) {
          state.userProfile = userSnap.data() || {};
          if (!state.personNameCustom && state.userProfile.name) {
            state.personName = state.userProfile.name;
          }
        } else if (!state.personNameCustom) {
          state.personName = user.displayName || user.email || "Personil";
        }

        if (settingsSnap.exists) {
          state.settings = settingsSnap.data() || {};
        }

        var shortName = state.personName.split(" ")[0];
        setConnPill("● " + shortName, "ok");
        refreshChips();

        if (!state.settings || !state.settings.gasUrl) {
          showBanner(
            "Pengaturan gasUrl pada settings/general belum terbaca. Pastikan SPV sudah mengatur link Apps Script Drive.",
            false
          );
        }
      })
      .catch(function (err) {
        console.warn("Gagal memuat profil/pengaturan:", err);
        setConnPill("Profil ?", "warn");
      });
  }

  function stopCameraStream() {
    state.cameraSessionId += 1;
    if (state.stream) {
      state.stream.getTracks().forEach(function (t) {
        try {
          t.stop();
        } catch (e) {}
      });
      state.stream = null;
    }
    el.video.srcObject = null;
    state.torchOn = false;
    el.btnTorch.classList.remove("active");
    el.btnTorch.hidden = true;
  }

  function updateTorchAvailability() {
    if (!state.stream) {
      el.btnTorch.hidden = true;
      return;
    }
    var track = state.stream.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== "function") {
      el.btnTorch.hidden = true;
      return;
    }
    try {
      var caps = track.getCapabilities();
      el.btnTorch.hidden = !caps.torch;
    } catch (e) {
      el.btnTorch.hidden = true;
    }
  }

  function startCamera() {
    if (state.mode !== "video") return Promise.resolve();
    stopCameraStream();
    var sessionId = state.cameraSessionId;
    el.loading.hidden = false;
    el.loadingText.textContent = "Membuka kamera " + (state.facingMode === "user" ? "depan" : "belakang") + "...";

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      el.loading.hidden = true;
      showBanner("Browser ini tidak mendukung akses kamera (wajib HTTPS / GitHub Pages).", true);
      return Promise.resolve();
    }

    var idealW = state.aspect === "portrait" ? 720 : 1280;
    var idealH = state.aspect === "portrait" ? 1280 : 720;

    var constraints = {
      video: {
        facingMode: { ideal: state.facingMode },
        width: { ideal: idealW },
        height: { ideal: idealH },
        frameRate: { ideal: TARGET_FPS, max: 30 },
      },
      audio: state.micEnabled
        ? {
            echoCancellation: true,
            noiseSuppression: true,
          }
        : false,
    };

    return navigator.mediaDevices
      .getUserMedia(constraints)
      .catch(function (err) {
        if (constraints.audio) {
          console.warn("Mikrofon gagal diakses, mencoba video saja:", err);
          state.micEnabled = false;
          el.btnMic.classList.add("muted");
          el.btnMic.textContent = "🔇";
          return navigator.mediaDevices.getUserMedia({ video: constraints.video, audio: false });
        }
        throw err;
      })
      .then(function (stream) {
        if (sessionId !== state.cameraSessionId || state.mode !== "video") {
          stream.getTracks().forEach(function (t) {
            try {
              t.stop();
            } catch (e) {}
          });
          return false;
        }
        state.stream = stream;
        el.video.srcObject = stream;
        return el.video.play().then(function () {
          return true;
        });
      })
      .then(function (active) {
        if (!active || sessionId !== state.cameraSessionId || state.mode !== "video") return;
        updateTorchAvailability();
        el.loading.hidden = true;
        startRenderLoop();
      })
      .catch(function (err) {
        if (sessionId !== state.cameraSessionId || state.mode !== "video") return;
        el.loading.hidden = true;
        console.error("Gagal membuka kamera:", err);
        showBanner(
          "Tidak bisa mengakses kamera: " +
            (err.name === "NotAllowedError"
              ? "izin kamera ditolak di pengaturan browser HP."
              : err.message || err),
          true
        );
      });
  }

  function buildCurrentMeta(nowDate, includeSeconds) {
    return {
      waktuText: WM.formatWaktuWib(nowDate, includeSeconds),
      personilText: state.personName + " • " + (state.area || "SEMUA AREA"),
      alamatText: WM.DEFAULT_ADDRESS,
      kodeAsli: state.currentCode,
      topRightLogoBackdrop: true,
    };
  }

  function renderFrame() {
    var cw = el.canvas.width;
    var ch = el.canvas.height;

    if (el.video.readyState >= 2) {
      WM.drawMediaCover(ctx, el.video, cw, ch, state.facingMode === "user");
    } else {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, cw, ch);
    }

    var showSeconds = state.isRecording ? Boolean(state.capturedIncludeSeconds) : Boolean(state.includeVideoSeconds);
    var meta = buildCurrentMeta(new Date(), showSeconds);
    WM.draw(ctx, cw, ch, meta, state.logos);
  }

  function stopRenderLoop() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    if (state.fallbackTimer) {
      clearInterval(state.fallbackTimer);
      state.fallbackTimer = null;
    }
  }

  function startRenderLoop() {
    stopRenderLoop();
    function tick() {
      if (state.mode !== "video") return;
      renderFrame();
      state.rafId = requestAnimationFrame(tick);
    }
    state.rafId = requestAnimationFrame(tick);
  }

  function recordCapturedVerification(code, parts, mediaKind, includeSeconds, sessionObj) {
    if (!state.fbReady || !state.db || !state.user) return Promise.resolve();

    var useSec = mediaKind === "video" && Boolean(includeSeconds);
    var docData = {
      code: code,
      uid: state.user.uid,
      personName: state.personName,
      dateKey: parts.dateKey,
      timeStr: useSec ? parts.timeHms : parts.timeHm,
      waktuLabel: useSec ? parts.waktuVideo : parts.waktuPhoto,
      area: state.area || "SEMUA AREA",
      mediaType: mediaKind,
      status: "captured",
      driveUrl: "",
      photoUrl: "",
      sessionLabel: (sessionObj && sessionObj.label) || "",
      note: state.note || "",
      capturedAt: firebase.firestore.FieldValue.serverTimestamp(),
      archivedAt: null,
    };

    return state.db
      .collection("photo_verifications")
      .doc(code)
      .set(docData, { merge: true })
      .catch(function (err) {
        console.warn("Gagal menyimpan status captured ke photo_verifications:", err);
      });
  }

  function removeCapturedVerification(code) {
    if (!code || !state.fbReady || !state.db || !state.user) return Promise.resolve();
    return state.db
      .collection("photo_verifications")
      .doc(code)
      .delete()
      .catch(function () {});
  }

  function openNativeCamera() {
    if (state.isProcessingNativePhoto || state.isRecording) return;
    stopRenderLoop();
    stopCameraStream();
    saveDraft();
    el.nativePhotoInput.value = "";
    el.nativePhotoInput.click();
  }

  function loadPhotoViaImage(file) {
    return new Promise(function (resolve, reject) {
      var objUrl = URL.createObjectURL(file);
      var img = new Image();
      img.decoding = "async";
      img.onload = function () {
        resolve({
          source: img,
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
          cleanup: function () {
            URL.revokeObjectURL(objUrl);
          },
        });
      };
      img.onerror = function () {
        URL.revokeObjectURL(objUrl);
        reject(new Error("File foto tidak dapat dibaca oleh browser."));
      };
      img.src = objUrl;
    });
  }

  function loadPhotoSource(file) {
    if (typeof window.createImageBitmap === "function") {
      try {
        return window
          .createImageBitmap(file, { imageOrientation: "from-image" })
          .then(function (bitmap) {
            return {
              source: bitmap,
              width: bitmap.width,
              height: bitmap.height,
              cleanup: function () {
                try {
                  if (typeof bitmap.close === "function") bitmap.close();
                } catch (e) {}
              },
            };
          })
          .catch(function () {
            return loadPhotoViaImage(file);
          });
      } catch (e) {
        return loadPhotoViaImage(file);
      }
    }
    return loadPhotoViaImage(file);
  }

  function handleNativePhotoFile(file) {
    if (!file || state.isProcessingNativePhoto) return;

    var looksLikeImage =
      (file.type && file.type.indexOf("image/") === 0) ||
      /\.(jpe?g|png|webp|heic|heif|bmp)$/i.test(file.name || "");
    if (!looksLikeImage) {
      showBanner("File yang dikembalikan bukan gambar valid. Silakan ambil foto ulang.", true);
      return;
    }

    state.isProcessingNativePhoto = true;
    el.loading.hidden = false;
    el.loadingText.textContent = "Memproses foto & memasang watermark InKes WDH...";
    showBanner("", false);

    var loaded = null;
    var logosReady = state.logosPromise || Promise.resolve(state.logos);

    Promise.all([loadPhotoSource(file), logosReady])
      .then(function (results) {
        loaded = results[0];
        var logos = results[1] || state.logos;
        var srcW = loaded.width;
        var srcH = loaded.height;
        if (!srcW || !srcH) {
          throw new Error("Dimensi foto tidak valid.");
        }

        var scale = Math.min(1, MAX_PHOTO_DIM / Math.max(srcW, srcH));
        var destW = Math.max(1, Math.round(srcW * scale));
        var destH = Math.max(1, Math.round(srcH * scale));

        var now = new Date();
        var parts = WM.getJakartaParts(now);
        var sessionObj = getActiveSession(parts);
        var code = state.currentCode;

        var snapCanvas = document.createElement("canvas");
        snapCanvas.width = destW;
        snapCanvas.height = destH;
        var sctx = snapCanvas.getContext("2d", { alpha: false });
        sctx.fillStyle = "#000000";
        sctx.fillRect(0, 0, destW, destH);
        sctx.drawImage(loaded.source, 0, 0, destW, destH);

        loaded.cleanup();
        loaded = null;

        WM.draw(
          sctx,
          destW,
          destH,
          {
            waktuText: parts.waktuPhoto,
            personilText: state.personName + " • " + (state.area || "SEMUA AREA"),
            alamatText: WM.DEFAULT_ADDRESS,
            kodeAsli: code,
            topRightLogoBackdrop: true,
          },
          logos
        );

        return new Promise(function (resolve, reject) {
          snapCanvas.toBlob(
            function (blob) {
              if (!blob) {
                reject(new Error("Gagal mengonversi foto ber-watermark ke JPEG."));
                return;
              }
              resolve({
                blob: blob,
                parts: parts,
                sessionObj: sessionObj,
                code: code,
                width: destW,
                height: destH,
              });
            },
            "image/jpeg",
            PHOTO_JPEG_QUALITY
          );
        });
      })
      .then(function (result) {
        var safePerson = sanitizeFilePart(state.personName, "Personil");
        var safeArea = sanitizeFilePart(state.area, "Area");
        var fileName = result.parts.fileTime + "_" + safePerson + "_" + safeArea + ".jpg";

        state.capturedBlob = result.blob;
        state.capturedKind = "photo";
        state.capturedIncludeSeconds = false;
        state.capturedUploaded = false;
        state.capturedFileName = fileName;
        state.capturedMimeType = "image/jpeg";
        state.capturedWidth = result.width;
        state.capturedHeight = result.height;
        state.capturedCode = result.code;
        state.capturedParts = result.parts;
        state.capturedSession = result.sessionObj;
        state.recordDurationSec = 0;

        el.loading.hidden = true;
        state.isProcessingNativePhoto = false;
        recordCapturedVerification(result.code, result.parts, "photo", false, result.sessionObj);
        openPreviewModal();
      })
      .catch(function (err) {
        if (loaded) {
          loaded.cleanup();
          loaded = null;
        }
        el.loading.hidden = true;
        state.isProcessingNativePhoto = false;
        console.error("Gagal memproses foto bawaan:", err);
        showBanner("Gagal memproses foto dari kamera HP: " + (err.message || err), true);
      });
  }

  function pickSupportedVideoMime() {
    var candidates = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4",
    ];
    if (typeof MediaRecorder === "undefined") return "";
    for (var i = 0; i < candidates.length; i++) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(candidates[i])) {
        return candidates[i];
      }
    }
    return "";
  }

  function startVideoRecording() {
    if (typeof MediaRecorder === "undefined" || !el.canvas.captureStream) {
      showBanner("Browser HP ini belum mendukung perekaman video Canvas (MediaRecorder).", true);
      return;
    }

    var now = new Date();
    var parts = WM.getJakartaParts(now);
    var sessionObj = getActiveSession(parts);
    var code = state.currentCode;
    var useSec = Boolean(state.includeVideoSeconds);

    state.capturedCode = code;
    state.capturedParts = parts;
    state.capturedSession = sessionObj;
    state.capturedIncludeSeconds = useSec;
    state.capturedUploaded = false;
    state.recordedChunks = [];

    var canvasStream = el.canvas.captureStream(TARGET_FPS);
    if (state.micEnabled && state.stream) {
      var audioTracks = state.stream.getAudioTracks();
      audioTracks.forEach(function (track) {
        if (track.enabled && track.readyState === "live") {
          canvasStream.addTrack(track.clone());
        }
      });
    }

    var mimeType = pickSupportedVideoMime();
    state.activeMimeType = mimeType ? mimeType.split(";")[0] : "video/webm";

    var options = { videoBitsPerSecond: VIDEO_BITRATE };
    if (mimeType) options.mimeType = mimeType;

    try {
      state.mediaRecorder = new MediaRecorder(canvasStream, options);
    } catch (err) {
      try {
        state.mediaRecorder = new MediaRecorder(canvasStream);
        state.activeMimeType = (state.mediaRecorder.mimeType || "video/webm").split(";")[0];
      } catch (err2) {
        showBanner("Gagal memulai perekaman video: " + (err2.message || err2), true);
        return;
      }
    }

    state.mediaRecorder.ondataavailable = function (ev) {
      if (ev.data && ev.data.size > 0) {
        state.recordedChunks.push(ev.data);
      }
    };

    state.mediaRecorder.onstop = function () {
      var blobType = state.activeMimeType || "video/webm";
      var blob = new Blob(state.recordedChunks, { type: blobType });
      var ext = blobType.indexOf("mp4") !== -1 ? "mp4" : "webm";
      var safePerson = sanitizeFilePart(state.personName, "Personil");
      var safeArea = sanitizeFilePart(state.area, "Area");
      var fileName = state.capturedParts.fileTime + "_" + safePerson + "_" + safeArea + "." + ext;

      state.capturedBlob = blob;
      state.capturedKind = "video";
      state.capturedFileName = fileName;
      state.capturedMimeType = blobType;
      state.capturedWidth = el.canvas.width;
      state.capturedHeight = el.canvas.height;

      canvasStream.getTracks().forEach(function (t) {
        try {
          t.stop();
        } catch (e) {}
      });

      openPreviewModal();
    };

    recordCapturedVerification(code, parts, "video", useSec, sessionObj);

    state.mediaRecorder.start(1000);
    state.isRecording = true;
    state.recordStartMs = Date.now();
    state.recordDurationSec = 0;

    el.recIndicator.hidden = false;
    el.recTimer.textContent = "00:00";
    el.btnShutter.classList.add("recording");
    el.btnShutter.setAttribute("aria-label", "Hentikan Rekaman");
    el.modePhoto.disabled = true;
    el.modeVideo.disabled = true;
    el.btnOrientation.disabled = true;
    el.btnSwitchCam.disabled = true;
    el.camHint.textContent = "Sedang merekam... ketuk tombol kotak merah untuk selesai";

    state.recTimerId = setInterval(function () {
      state.recordDurationSec = (Date.now() - state.recordStartMs) / 1000;
      el.recTimer.textContent = formatDuration(state.recordDurationSec);
      if (state.recordDurationSec >= MAX_VIDEO_SECONDS) {
        stopVideoRecording();
      }
    }, 250);
  }

  function stopVideoRecording() {
    if (!state.isRecording) return;
    state.isRecording = false;
    if (state.recTimerId) {
      clearInterval(state.recTimerId);
      state.recTimerId = null;
    }
    el.recIndicator.hidden = true;
    el.btnShutter.classList.remove("recording");
    el.btnShutter.setAttribute("aria-label", "Mulai Rekam Video");
    el.modePhoto.disabled = false;
    el.modeVideo.disabled = false;
    el.btnOrientation.disabled = false;
    el.btnSwitchCam.disabled = false;
    setMode("video");

    if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
      try {
        state.mediaRecorder.stop();
      } catch (e) {}
    }
  }

  function clearPreviewObjectUrl() {
    if (state.capturedObjectUrl) {
      URL.revokeObjectURL(state.capturedObjectUrl);
      state.capturedObjectUrl = null;
    }
    el.previewImg.src = "";
    el.previewVideo.src = "";
  }

  function openPreviewModal() {
    clearPreviewObjectUrl();
    state.capturedObjectUrl = URL.createObjectURL(state.capturedBlob);

    var isVideo = state.capturedKind === "video";
    el.previewTitle.textContent = isVideo ? "Pratinjau Video" : "Pratinjau Foto";
    el.previewCode.textContent = state.capturedCode;

    el.previewImg.hidden = isVideo;
    el.previewVideo.hidden = !isVideo;
    if (isVideo) {
      el.previewVideo.src = state.capturedObjectUrl;
    } else {
      el.previewImg.src = state.capturedObjectUrl;
    }

    var sizeMb = state.capturedBlob.size / (1024 * 1024);
    var sizeText = sizeMb < 1 ? (state.capturedBlob.size / 1024).toFixed(0) + " KB" : sizeMb.toFixed(2) + " MB";
    var durLine = isVideo ? "Durasi: " + formatDuration(state.recordDurationSec) + " • " : "";
    var resLine =
      state.capturedWidth && state.capturedHeight
        ? "Resolusi: " + state.capturedWidth + "×" + state.capturedHeight + " • "
        : "";

    el.previewMeta.innerHTML =
      "<strong>" + escapeHtml(state.personName) + "</strong> • " + escapeHtml(state.area) + "<br>" +
      durLine + resLine + "Ukuran: " + sizeText + " • File: " + escapeHtml(state.capturedFileName);

    el.previewNote.value = state.note || "";
    el.uploadStatus.hidden = true;
    el.uploadStatus.classList.remove("error");
    el.btnUploadDrive.disabled = false;
    el.btnUploadDrive.textContent = "Kirim Laporan";
    el.btnRetake.textContent = "Ulangi";

    if (isVideo && sizeMb > SOFT_MAX_VIDEO_MB) {
      showUploadStatus(
        "Ukuran video (" + sizeMb.toFixed(1) + " MB) cukup besar untuk upload Apps Script. Jika gagal terkirim, gunakan 'Simpan HP' lalu unggah manual ke Drive.",
        true
      );
    }

    el.previewModal.hidden = false;
  }

  function showUploadStatus(msg, isError) {
    el.uploadStatus.hidden = false;
    el.uploadStatus.textContent = msg;
    el.uploadStatus.classList.toggle("error", Boolean(isError));
  }

  function closePreviewAndPrepareNext() {
    if (!state.capturedUploaded && state.capturedCode) {
      removeCapturedVerification(state.capturedCode);
    }
    el.previewModal.hidden = true;
    clearPreviewObjectUrl();
    state.capturedBlob = null;
    state.capturedUploaded = false;
    state.capturedSession = null;
    state.currentCode = WM.generateVerifyCode(new Date());
    refreshChips();
  }

  function downloadLocalBackup() {
    if (!state.capturedBlob) return;
    var a = document.createElement("a");
    a.href = URL.createObjectURL(state.capturedBlob);
    a.download = state.capturedFileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
  }

  function uploadAndSaveReport() {
    if (!state.capturedBlob) return;
    if (!state.fbReady || !state.user) {
      showUploadStatus(
        "Belum terhubung/login ke Firebase monitoring-db057. Gunakan 'Simpan HP' atau login dulu di Web Monitoring Utama.",
        true
      );
      return;
    }

    var gasUrl = state.settings && state.settings.gasUrl;
    var driveFolderUrl = state.settings && state.settings.driveFolderUrl;
    if (!gasUrl || !driveFolderUrl) {
      showUploadStatus(
        "gasUrl atau driveFolderUrl belum ditemukan di Firestore settings/general. Hubungi SPV.",
        true
      );
      return;
    }

    var noteFinal = (el.previewNote.value || "").trim();
    var isVideo = state.capturedKind === "video";
    var useSec = isVideo && Boolean(state.capturedIncludeSeconds);
    var parts = state.capturedParts;
    var sessionObj = state.capturedSession || getActiveSession(parts);
    var code = state.capturedCode;
    var roleInfo = resolveUserRoleAndShift();

    el.btnUploadDrive.disabled = true;
    el.btnRetake.disabled = true;
    el.btnUploadDrive.textContent = "Mengunggah...";
    showUploadStatus("1/2 Mengunggah " + (isVideo ? "video" : "foto") + " ke Google Drive...", false);

    blobToDataUrl(state.capturedBlob)
      .then(function (base64Data) {
        var payload = {
          parentFolderUrl: driveFolderUrl,
          monthFolder: parts.monthFolder,
          dateFolder: parts.dateFolder,
          personName: state.personName,
          fileName: state.capturedFileName,
          mimeType: state.capturedMimeType,
          base64Data: base64Data,
        };

        return fetch(gasUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload),
        });
      })
      .then(function (res) {
        if (!res.ok) throw new Error("Server Drive merespons HTTP " + res.status);
        return res.text();
      })
      .then(function (rawText) {
        var json = parseJsonSafe(
          rawText,
          "Respon Google Apps Script tidak valid. Pastikan saat Deploy dipilih 'Yang memiliki akses: Siapa saja (Anyone)'."
        );
        if (!json || json.status !== "success") {
          throw new Error((json && (json.message || json.error)) || "Gagal mengunggah ke Google Drive.");
        }

        showUploadStatus("2/2 Menyimpan laporan & kode keaslian ke Dashboard...", false);

        var fileId = json.fileId || extractDriveFileId(json.driveUrl);
        var driveUrl = json.driveUrl || (fileId ? "https://drive.google.com/file/d/" + fileId + "/view" : "");
        var thumbUrl = fileId
          ? "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w640"
          : json.imageUrl || "";

        var mediaItem = isVideo
          ? {
              kind: "video",
              mediaType: "video",
              type: "video",
              videoUrl: driveUrl,
              driveUrl: driveUrl,
              thumbnailUrl: thumbUrl,
              verifyCode: code,
              fileName: state.capturedFileName,
              mimeType: state.capturedMimeType,
              durationSec: Math.round(state.recordDurationSec),
              sizeBytes: state.capturedBlob.size,
            }
          : {
              kind: "photo",
              mediaType: "photo",
              type: "photo",
              photoUrl: json.imageUrl || thumbUrl || driveUrl,
              driveUrl: driveUrl,
              thumbnailUrl: thumbUrl,
              verifyCode: code,
              fileName: state.capturedFileName,
              mimeType: state.capturedMimeType,
              sizeBytes: state.capturedBlob.size,
            };

        var timeStr = useSec ? parts.timeHms : parts.timeHm;
        var waktuLabel = useSec ? parts.waktuVideo : parts.waktuPhoto;

        var reportDoc = {
          uid: state.user.uid,
          personName: state.personName,
          email: state.user.email || "",
          role: roleInfo.role,
          shift: roleInfo.shift,
          zone: (state.userProfile && state.userProfile.zone) || "",
          area: state.area || "SEMUA AREA",
          sessionId: sessionObj.id,
          sessionLabel: sessionObj.label,
          tasks: [],
          note: noteFinal || "-",
          dateKey: parts.dateKey,
          timeStr: timeStr,
          waktuLabel: waktuLabel,
          source: "kamera-terpadu",
          verifyCode: code,
          verifyCodes: [code],
          driveUrl: driveUrl,
          mediaType: isVideo ? "video" : "photo",
          type: isVideo ? "video" : "photo",
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        };

        if (isVideo) {
          reportDoc.videoUrl = driveUrl;
          reportDoc.thumbnailUrl = thumbUrl;
          reportDoc.videos = [mediaItem];
        } else {
          reportDoc.photoUrl = mediaItem.photoUrl;
          reportDoc.thumbnailUrl = thumbUrl;
          reportDoc.photos = [mediaItem];
        }

        var verifyUpdate = {
          status: "archived",
          area: state.area || "SEMUA AREA",
          sessionLabel: sessionObj.label,
          timeStr: timeStr,
          waktuLabel: waktuLabel,
          driveUrl: driveUrl,
          photoUrl: isVideo ? thumbUrl : mediaItem.photoUrl,
          note: noteFinal || "-",
          mediaType: isVideo ? "video" : "photo",
          archivedAt: firebase.firestore.FieldValue.serverTimestamp(),
        };

        return Promise.all([
          state.db.collection("reports").add(reportDoc),
          state.db.collection("photo_verifications").doc(code).set(verifyUpdate, { merge: true }),
        ]);
      })
      .then(function () {
        state.capturedUploaded = true;
        showUploadStatus(
          "Berhasil terkirim! Kode " + code + " sudah tersimpan di Drive, Dashboard Utama, dan cek.html.",
          false
        );
        el.btnUploadDrive.textContent = "Terkirim ✓";
        el.btnRetake.disabled = false;
        el.btnRetake.textContent = "Rekam / Foto Lagi";

        setTimeout(function () {
          if (fromPage === "lapor" && state.area && state.area !== "SEMUA AREA") {
            el.btnRetake.textContent = "Tutup / Lagi";
          }
        }, 400);
      })
      .catch(function (err) {
        console.error("Upload laporan gagal:", err);
        showUploadStatus("Gagal mengirim: " + (err.message || err), true);
        el.btnUploadDrive.disabled = false;
        el.btnUploadDrive.textContent = "Coba Lagi";
        el.btnRetake.disabled = false;
      });
  }

  el.btnBack.addEventListener("click", function () {
    if (state.isRecording) {
      if (!window.confirm("Rekaman sedang berjalan. Hentikan dan kembali?")) return;
      stopVideoRecording();
    }
    stopRenderLoop();
    stopCameraStream();
    if (fromPage === "lapor") {
      var target =
        "./lapor.html" + (state.area && state.area !== "SEMUA AREA" ? "?area=" + encodeURIComponent(state.area) : "");
      window.location.href = target;
    } else if (window.history.length > 1 && document.referrer && document.referrer.indexOf(window.location.origin) === 0) {
      window.history.back();
    } else {
      window.location.href = "./index.html";
    }
  });

  el.modePhoto.addEventListener("click", function () {
    setMode("photo");
  });
  el.modeVideo.addEventListener("click", function () {
    setMode("video");
  });

  el.btnNativePhotoLaunch.addEventListener("click", openNativeCamera);

  el.nativePhotoInput.addEventListener("change", function () {
    var files = el.nativePhotoInput.files;
    var file = files && files[0] ? files[0] : null;
    el.nativePhotoInput.value = "";
    if (!file) return;
    handleNativePhotoFile(file);
  });

  el.btnShutter.addEventListener("click", function () {
    if (state.mode === "photo") {
      openNativeCamera();
    } else if (state.isRecording) {
      stopVideoRecording();
    } else {
      startVideoRecording();
    }
  });

  el.btnSwitchCam.addEventListener("click", function () {
    if (state.isRecording || state.mode !== "video") return;
    state.facingMode = state.facingMode === "environment" ? "user" : "environment";
    startCamera();
  });

  el.btnOrientation.addEventListener("click", function () {
    if (state.isRecording || state.mode !== "video") return;
    state.aspect = state.aspect === "portrait" ? "landscape" : "portrait";
    syncCanvasSize();
    refreshChips();
    startCamera();
  });

  el.btnMic.addEventListener("click", function () {
    if (state.isRecording || state.mode !== "video") return;
    state.micEnabled = !state.micEnabled;
    el.btnMic.classList.toggle("muted", !state.micEnabled);
    el.btnMic.textContent = state.micEnabled ? "🎤" : "🔇";
    startCamera();
  });

  el.btnTorch.addEventListener("click", function () {
    if (!state.stream) return;
    var track = state.stream.getVideoTracks()[0];
    if (!track || typeof track.applyConstraints !== "function") return;
    state.torchOn = !state.torchOn;
    track
      .applyConstraints({ advanced: [{ torch: state.torchOn }] })
      .then(function () {
        el.btnTorch.classList.toggle("active", state.torchOn);
      })
      .catch(function () {
        state.torchOn = false;
        el.btnTorch.classList.remove("active");
      });
  });

  function openMetaModal() {
    if (state.isRecording) return;
    el.inputArea.value = state.area;
    el.inputPerson.value = state.personName;
    el.inputNote.value = state.note;
    el.chkVideoSeconds.checked = state.includeVideoSeconds;
    el.metaModal.hidden = false;
  }

  el.btnEditArea.addEventListener("click", openMetaModal);
  el.btnNoteToggle.addEventListener("click", openMetaModal);
  el.btnMetaCancel.addEventListener("click", function () {
    el.metaModal.hidden = true;
  });
  el.btnMetaSave.addEventListener("click", function () {
    var nextPerson = (el.inputPerson.value || "").trim();
    state.area = (el.inputArea.value || "").trim() || "SEMUA AREA";
    if (nextPerson && nextPerson !== state.personName) {
      state.personName = nextPerson;
      state.personNameCustom = true;
    } else if (nextPerson) {
      state.personName = nextPerson;
    }
    state.note = (el.inputNote.value || "").trim();
    state.includeVideoSeconds = Boolean(el.chkVideoSeconds.checked);
    saveDraft();
    el.metaModal.hidden = true;
    refreshChips();
  });

  el.btnRetake.addEventListener("click", function () {
    el.btnRetake.textContent = "Ulangi";
    closePreviewAndPrepareNext();
  });
  el.btnDownloadLocal.addEventListener("click", downloadLocalBackup);
  el.btnUploadDrive.addEventListener("click", uploadAndSaveReport);

  window.addEventListener("beforeunload", function () {
    stopRenderLoop();
    if (state.recTimerId) clearInterval(state.recTimerId);
    stopCameraStream();
    clearPreviewObjectUrl();
  });

  restoreDraft();
  syncCanvasSize();
  setMode(state.mode, { skipCameraStart: true });
  refreshChips();
  initFirebase();

  el.loadingText.textContent = "Memuat logo watermark InKes WDH, K3 & CS-InKes...";
  state.logosPromise = WM.loadLogos()
    .then(function (logos) {
      state.logos = logos;
      return logos;
    })
    .catch(function (err) {
      console.error("Init logo error:", err);
      return state.logos;
    });

  if (state.mode === "photo") {
    el.loading.hidden = true;
  }

  state.logosPromise.then(function () {
    if (state.mode === "video" && !state.stream) {
      startCamera();
    }
  });
})();
