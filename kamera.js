/**
 * kamera.js — Modul Kamera Foto & Video Terpadu untuk monitoring-CS-inkes
 *
 * Fitur & kontrak integrasi yang dijaga:
 *  - Mode FOTO memakai kamera bawaan HP (<input type="file" capture="environment">)
 *    tanpa crop/zoom WebRTC, lalu distempel watermark sesuai rasio asli foto.
 *  - Mode VIDEO tetap memakai kamera live canvas (MediaRecorder + WebRTC).
 *  - Satu template watermark identik (window.WdhWatermark.draw) untuk FOTO & VIDEO
 *    (Logo CS-InKes di kanan atas sebelah kiri tulisan CS-INKES WDH,
 *     Logo InKes WDH di kiri header kartu, Logo K3 di kanan header kartu).
 *  - Query param: ?area=<NAMA_AREA_ENCODE>&from=<index|lapor>&mode=<photo|video>
 *  - Firebase bersama: project monitoring-db057 (via window.WDH_FIREBASE_CONFIG).
 *  - Koleksi Firestore:
 *      * users/{uid}
 *      * settings/general (gasUrl, driveFolderUrl, spvEmails)
 *      * photo_verifications/{code}  (status: "captured" -> "archived")
 *      * reports/{docId} (dengan verifyCodes: [code] + videos[] / photos[])
 *  - Google Apps Script Bridge:
 *      POST gasUrl (Content-Type: text/plain;charset=utf-8) dengan fileName berekstensi
 *      .mp4 (utama, kompatibel WA) / .webm (fallback) / .jpg & mimeType sesuai agar aman di Code_GAS_Drive.txt.
 */
(function () {
  "use strict";

  var WM = window.WdhWatermark;
  if (!WM) {
    console.error("WdhWatermark (watermark.js) belum dimuat.");
    return;
  }

  // Konfigurasi foto kamera bawaan HP (rasio asli penuh, tanpa crop/zoom)
  var MAX_PHOTO_DIM = 1440;
  var PHOTO_JPEG_QUALITY = 0.86;
  var DRAFT_STORAGE_KEY = "wdh_kamera_draft_v1";
  var DRAFT_MAX_AGE_MS = 30 * 60 * 1000;

  // Konfigurasi batas rekaman video agar aman diunggah base64 lewat Google Apps Script
  var MAX_VIDEO_SECONDS = 60;
  var SOFT_MAX_VIDEO_MB = 20;
  var TARGET_FPS = 30;
  var VIDEO_BITRATE = 1500000; // ~1.5 Mbps -> ~11 MB / 60 detik (jernih & ringan untuk HP/GAS)
  var AUDIO_BITRATE = 96000;   // ~96 kbps AAC/Opus agar suara jernih & kompatibel WhatsApp

  // Ambil parameter URL
  var params = new URLSearchParams(window.location.search);
  var initialArea = (params.get("area") || "").trim();
  var fromPage = (params.get("from") || "").trim().toLowerCase();
  var initialMode = (params.get("mode") || "photo").toLowerCase() === "video" ? "video" : "photo";

  // State aplikasi
  var state = {
    mode: initialMode,
    facingMode: "environment", // "environment" | "user"
    aspect: "portrait",        // "portrait" (720x1280) | "landscape" (1280x720)
    micEnabled: true,
    torchOn: false,
    includeVideoSeconds: true,
    area: initialArea || "SEMUA AREA",
    personName: "Personil",
    personNameCustom: false,
    note: "",
    currentCode: WM.generateVerifyCode(new Date()),
    capturedAtDate: null,
    isRecording: false,
    isProcessingNativePhoto: false,
    recordStartMs: 0,
    recordDurationSec: 0,
    logos: { inkes: null, k3: null, helmet: null, csInkes: null },
    logosPromise: null,
    stream: null,
    cameraSessionId: 0,
    mediaRecorder: null,
    recordedChunks: [],
    activeMimeType: "video/webm",
    activeFullMimeType: "video/webm",
    rafId: null,
    fallbackTimer: null,
    recTimerId: null,
    capturedBlob: null,
    capturedKind: "photo", // "photo" | "video"
    capturedObjectUrl: null,
    capturedFileName: "",
    capturedMimeType: "image/jpeg",
    capturedWidth: 0,
    capturedHeight: 0,
    capturedCode: "",
    capturedParts: null,
    // Firebase
    fbReady: false,
    auth: null,
    db: null,
    user: null,
    userProfile: null,
    settings: null,
  };

  // Elemen DOM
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
    // Meta modal
    metaModal: document.getElementById("metaModal"),
    inputArea: document.getElementById("inputArea"),
    inputPerson: document.getElementById("inputPerson"),
    inputNote: document.getElementById("inputNote"),
    chkVideoSeconds: document.getElementById("chkVideoSeconds"),
    btnMetaCancel: document.getElementById("btnMetaCancel"),
    btnMetaSave: document.getElementById("btnMetaSave"),
    // Preview modal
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

  // ---------------------------------------------------------------------------
  // Utilitas UI
  // ---------------------------------------------------------------------------

  var busyOverlayEl = document.getElementById("wdhBusyOverlay");
  var busyTitleEl = document.getElementById("wdhBusyTitle");
  var busySubEl = document.getElementById("wdhBusySub");

  function setBusyState(active, title, sub, btnEl, btnLabel) {
    if (busyOverlayEl) {
      busyOverlayEl.hidden = !active;
    }
    if (active) {
      if (busyTitleEl && title) busyTitleEl.textContent = title;
      if (busySubEl && sub) busySubEl.textContent = sub;
      if (btnEl) {
        btnEl.disabled = true;
        btnEl.innerHTML = '<span class="btn-spin-inline" aria-hidden="true"></span>' + (btnLabel || "Memproses...");
      }
    } else if (btnEl && typeof btnLabel === "string") {
      btnEl.textContent = btnLabel;
    }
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

  // ---------------------------------------------------------------------------
  // Firebase Init (project monitoring-db057 via window.WDH_FIREBASE_CONFIG)
  // ---------------------------------------------------------------------------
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

  // ---------------------------------------------------------------------------
  // Kamera & MediaStream
  // ---------------------------------------------------------------------------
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
        width: { ideal: 1280, max: 1920 },
        height: { ideal: 720, max: 1080 },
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
        // Fallback tanpa audio bila izin mikrofon ditolak / bermasalah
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

  // ---------------------------------------------------------------------------
  // Loop Render Live Canvas + Watermark Identik
  // ---------------------------------------------------------------------------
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
      if (typeof WM.drawMediaFit === "function") {
        WM.drawMediaFit(ctx, el.video, cw, ch, state.facingMode === "user", {
          blurPx: 16,
          dimAlpha: 0.28
        });
      } else {
        WM.drawMediaCover(ctx, el.video, cw, ch, state.facingMode === "user");
      }
    } else {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, cw, ch);
    }

    var showSeconds = Boolean(state.includeVideoSeconds);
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

  // ---------------------------------------------------------------------------
  // Pencatatan Firestore: photo_verifications/{code}
  // ---------------------------------------------------------------------------
  function recordCapturedVerification(code, parts, mediaKind) {
    if (!state.fbReady || !state.db || !state.user) return Promise.resolve();

    var docData = {
      code: code,
      uid: state.user.uid,
      personName: state.personName,
      dateKey: parts.dateKey,
      timeStr: mediaKind === "video" ? parts.timeHms : parts.timeHm,
      waktuLabel: mediaKind === "video" ? parts.waktuVideo : parts.waktuPhoto,
      area: state.area || "SEMUA AREA",
      mediaType: mediaKind,
      status: "captured",
      driveUrl: "",
      photoUrl: "",
      sessionLabel: "",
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

  // ---------------------------------------------------------------------------
  // Ambil FOTO lewat Kamera Bawaan HP (rasio asli penuh, tanpa crop/zoom)
  // ---------------------------------------------------------------------------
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

        // Pertahankan rasio asli penuh kamera HP (tanpa crop/zoom & tanpa mirror paksa)
        var scale = Math.min(1, MAX_PHOTO_DIM / Math.max(srcW, srcH));
        var destW = Math.max(1, Math.round(srcW * scale));
        var destH = Math.max(1, Math.round(srcH * scale));

        var now = new Date();
        var parts = WM.getJakartaParts(now);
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
        state.capturedFileName = fileName;
        state.capturedMimeType = "image/jpeg";
        state.capturedWidth = result.width;
        state.capturedHeight = result.height;
        state.capturedCode = result.code;
        state.capturedParts = result.parts;
        state.recordDurationSec = 0;

        el.loading.hidden = true;
        state.isProcessingNativePhoto = false;
        recordCapturedVerification(result.code, result.parts, "photo");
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

  // ---------------------------------------------------------------------------
  // Rekam VIDEO (Canvas stream + Audio mikrofon)
  // ---------------------------------------------------------------------------
  function getVideoMimeCandidates(hasAudio) {
    // Prioritaskan MP4 (H.264/avc1 + AAC/mp4a) agar video bisa langsung dikirim & diputar di WhatsApp.
    // Level 3.1 (0x1F) diprioritaskan karena resolusi video potret 720x1280 / lanskap 1280x720.
    return hasAudio
      ? [
          "video/mp4;codecs=avc1.42E01F,mp4a.40.2",
          "video/mp4;codecs=avc1.42001F,mp4a.40.2",
          "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
          "video/mp4;codecs=avc1.42001E,mp4a.40.2",
          "video/mp4;codecs=avc1.4d002a,mp4a.40.2",
          "video/mp4;codecs=avc1.640028,mp4a.40.2",
          "video/mp4;codecs=avc1,mp4a.40.2",
          "video/mp4;codecs=h264,aac",
          "video/mp4;codecs=avc1,mp4a",
          "video/mp4",
          "video/webm;codecs=vp8,opus",
          "video/webm;codecs=vp9,opus",
          "video/webm",
        ]
      : [
          "video/mp4;codecs=avc1.42E01F",
          "video/mp4;codecs=avc1.42001F",
          "video/mp4;codecs=avc1.42E01E",
          "video/mp4;codecs=avc1.42001E",
          "video/mp4;codecs=avc1.4d002a",
          "video/mp4;codecs=avc1.640028",
          "video/mp4;codecs=avc1",
          "video/mp4;codecs=h264",
          "video/mp4",
          "video/webm;codecs=vp8",
          "video/webm;codecs=vp9",
          "video/webm",
        ];
  }

  function createBestMediaRecorder(canvasStream, hasAudio) {
    var candidates = getVideoMimeCandidates(hasAudio);
    var supported = [];
    if (typeof MediaRecorder !== "undefined" && typeof MediaRecorder.isTypeSupported === "function") {
      for (var i = 0; i < candidates.length; i++) {
        try {
          if (MediaRecorder.isTypeSupported(candidates[i])) {
            supported.push(candidates[i]);
          }
        } catch (e) {}
      }
    }

    for (var j = 0; j < supported.length; j++) {
      var cand = supported[j];
      var optAttempts = hasAudio
        ? [
            { mimeType: cand, videoBitsPerSecond: VIDEO_BITRATE, audioBitsPerSecond: AUDIO_BITRATE },
            { mimeType: cand, videoBitsPerSecond: VIDEO_BITRATE },
            { mimeType: cand },
          ]
        : [
            { mimeType: cand, videoBitsPerSecond: VIDEO_BITRATE },
            { mimeType: cand },
          ];
      for (var k = 0; k < optAttempts.length; k++) {
        try {
          var rec = new MediaRecorder(canvasStream, optAttempts[k]);
          return { recorder: rec, chosenMime: cand };
        } catch (err) {}
      }
    }

    // Fallback terakhir bila isTypeSupported tidak tersedia / semua kandidat gagal
    var fallbackRec = new MediaRecorder(canvasStream);
    return { recorder: fallbackRec, chosenMime: fallbackRec.mimeType || "video/webm" };
  }

  function detectContainerMimeFromBytes(buf, fallbackMime) {
    if (buf && buf.byteLength >= 8) {
      var bytes = new Uint8Array(buf);
      // MP4 ISO BMFF signature: bytes 4..7 == "ftyp"
      if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
        return "video/mp4";
      }
      // WebM / EBML signature: bytes 0..3 == 1A 45 DF A3
      if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
        return "video/webm";
      }
    }
    return fallbackMime || "video/webm";
  }

  function extractCodecSummary(fullMime) {
    var m = String(fullMime || "").match(/codecs\s*=\s*"?([^";]+)"?/i);
    return m ? m[1].trim() : "";
  }

  function resolveRecordedVideoMime(rawBlob, fallbackFullMime) {
    return new Promise(function (resolve) {
      var fallbackBase = String(fallbackFullMime || "video/webm").split(";")[0].trim().toLowerCase() || "video/webm";
      if (!rawBlob || typeof FileReader === "undefined") {
        resolve(fallbackBase);
        return;
      }
      try {
        var reader = new FileReader();
        reader.onload = function () {
          resolve(detectContainerMimeFromBytes(reader.result, fallbackBase));
        };
        reader.onerror = function () {
          resolve(fallbackBase);
        };
        reader.readAsArrayBuffer(rawBlob.slice(0, 16));
      } catch (e) {
        resolve(fallbackBase);
      }
    });
  }

  function startVideoRecording() {
    if (typeof MediaRecorder === "undefined" || !el.canvas.captureStream) {
      showBanner("Browser HP ini belum mendukung perekaman video Canvas (MediaRecorder).", true);
      return;
    }

    var now = new Date();
    var parts = WM.getJakartaParts(now);
    var code = state.currentCode;

    state.capturedCode = code;
    state.capturedParts = parts;
    state.recordedChunks = [];

    renderFrame();
    var canvasStream = el.canvas.captureStream(TARGET_FPS);
    var hasAudio = false;
    if (state.micEnabled && state.stream) {
      var audioTracks = state.stream.getAudioTracks();
      audioTracks.forEach(function (track) {
        if (track.enabled && track.readyState === "live") {
          canvasStream.addTrack(track.clone());
          hasAudio = true;
        }
      });
    }

    try {
      var recInfo = createBestMediaRecorder(canvasStream, hasAudio);
      state.mediaRecorder = recInfo.recorder;
      var actualFullMime = (recInfo.recorder.mimeType || recInfo.chosenMime || "video/webm").toLowerCase();
      state.activeFullMimeType = actualFullMime;
      state.activeMimeType = actualFullMime.split(";")[0].trim() || "video/webm";
    } catch (err) {
      canvasStream.getTracks().forEach(function (t) {
        try {
          t.stop();
        } catch (e) {}
      });
      showBanner("Gagal memulai perekaman video: " + (err.message || err), true);
      return;
    }

    state.mediaRecorder.ondataavailable = function (ev) {
      if (ev.data && ev.data.size > 0) {
        state.recordedChunks.push(ev.data);
      }
    };

    state.mediaRecorder.onerror = function (ev) {
      console.error("MediaRecorder error:", ev);
      showBanner("Terjadi gangguan saat merekam video. Silakan coba rekam ulang.", true);
      if (state.isRecording) {
        stopVideoRecording();
      }
    };

    state.mediaRecorder.onstop = function () {
      // Bersihkan cloned audio tracks lebih dulu
      canvasStream.getTracks().forEach(function (t) {
        try {
          t.stop();
        } catch (e) {}
      });

      var rawBlob = new Blob(state.recordedChunks, { type: state.activeMimeType || "video/webm" });
      if (!rawBlob || rawBlob.size === 0) {
        showBanner("Hasil rekaman video kosong. Pastikan izin kamera aktif lalu rekam minimal 2 detik.", true);
        return;
      }

      var fullMimeHint = state.activeFullMimeType || state.activeMimeType || "video/webm";
      resolveRecordedVideoMime(rawBlob, fullMimeHint).then(function (verifiedBaseMime) {
        var blob = rawBlob.type === verifiedBaseMime ? rawBlob : new Blob(state.recordedChunks, { type: verifiedBaseMime });
        var ext = verifiedBaseMime.indexOf("mp4") !== -1 ? "mp4" : "webm";
        var safePerson = sanitizeFilePart(state.personName, "Personil");
        var safeArea = sanitizeFilePart(state.area, "Area");
        var fileName = state.capturedParts.fileTime + "_" + safePerson + "_" + safeArea + "." + ext;

        state.activeMimeType = verifiedBaseMime;
        if (state.activeFullMimeType.indexOf(verifiedBaseMime) !== 0) {
          state.activeFullMimeType = verifiedBaseMime;
        }
        state.capturedBlob = blob;
        state.capturedKind = "video";
        state.capturedFileName = fileName;
        state.capturedMimeType = verifiedBaseMime;
        state.capturedWidth = el.canvas.width;
        state.capturedHeight = el.canvas.height;

        openPreviewModal();
      });
    };

    // Simpan status "captured" ke photo_verifications sejak rekaman dimulai
    recordCapturedVerification(code, parts, "video");

    var isMp4Start = (state.activeMimeType || "").indexOf("mp4") !== -1;
    try {
      if (isMp4Start) {
        state.mediaRecorder.start();
      } else {
        state.mediaRecorder.start(1000);
      }
    } catch (startErr) {
      canvasStream.getTracks().forEach(function (t) {
        try {
          t.stop();
        } catch (e) {}
      });
      showBanner("Gagal menjalankan perekaman video: " + (startErr.message || startErr), true);
      return;
    }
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
        var isMp4Stop = (state.activeMimeType || "").indexOf("mp4") !== -1;
        if (
          !isMp4Stop &&
          state.mediaRecorder.state === "recording" &&
          typeof state.mediaRecorder.requestData === "function"
        ) {
          state.mediaRecorder.requestData();
        }
        state.mediaRecorder.stop();
      } catch (e) {}
    }
  }

  // ---------------------------------------------------------------------------
  // Preview Modal, Unduh Lokal, & Upload Google Drive + Firestore
  // ---------------------------------------------------------------------------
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

    var fmtLine = "";
    var isMp4Video = isVideo && String(state.capturedMimeType || "").indexOf("mp4") !== -1;
    var codecSummary = isVideo ? extractCodecSummary(state.activeFullMimeType) : "";
    if (isVideo) {
      fmtLine =
        "Format: " +
        (isMp4Video ? "MP4" : "WEBM") +
        (codecSummary ? " (" + escapeHtml(codecSummary) + ")" : "") +
        " • ";
    }

    el.previewMeta.innerHTML =
      "<strong>" + escapeHtml(state.personName) + "</strong> • " + escapeHtml(state.area) + "<br>" +
      durLine + resLine + fmtLine + "Ukuran: " + sizeText + " • File: " + escapeHtml(state.capturedFileName);

    el.previewNote.value = state.note || "";
    el.uploadStatus.hidden = true;
    el.uploadStatus.classList.remove("error", "warn");
    el.btnUploadDrive.disabled = false;
    el.btnUploadDrive.textContent = "Kirim Laporan";

    if (isVideo && sizeMb > SOFT_MAX_VIDEO_MB) {
      showUploadStatus(
        "Ukuran video (" + sizeMb.toFixed(1) + " MB) cukup besar untuk upload Apps Script. Jika gagal terkirim, gunakan 'Simpan HP' lalu unggah manual ke Drive.",
        true
      );
    } else if (isVideo && !isMp4Video) {
      showUploadStatus(
        "Catatan WA: Browser HP ini masih merekam .webm (galeri WhatsApp menolak .webm). Untuk kirim ke WA sekarang, lampirkan lewat ikon klip → Dokumen, atau buka lewat Google Chrome terbaru agar otomatis merekam .mp4.",
        "warn"
      );
    } else if (isVideo && isMp4Video && /(vp8|vp9|av01|opus)/i.test(codecSummary)) {
      showUploadStatus(
        "Catatan WA: Browser ini merekam MP4 dengan codec " + codecSummary + ". Jika WhatsApp tetap menolak video ini, coba matikan mikrofon saat merekam atau kirim lewat Dokumen di WA.",
        "warn"
      );
    }

    el.previewModal.hidden = false;
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showUploadStatus(msg, mode) {
    el.uploadStatus.hidden = false;
    el.uploadStatus.textContent = msg;
    el.uploadStatus.classList.toggle("error", mode === true || mode === "error");
    el.uploadStatus.classList.toggle("warn", mode === "warn");
  }

  function closePreviewAndPrepareNext() {
    el.previewModal.hidden = true;
    clearPreviewObjectUrl();
    state.capturedBlob = null;
    // Generate kode keaslian baru untuk jepretan/rekaman berikutnya
    state.currentCode = WM.generateVerifyCode(new Date());
    refreshChips();
  }

  function downloadLocalBackup() {
    setBusyState(
      true,
      "Menyimpan ke HP...",
      "Sedang menyiapkan file ke penyimpanan perangkat.",
      el.btnDownloadLocal,
      "Menyimpan..."
    );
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
    setBusyState(false, "", "", el.btnDownloadLocal, "Simpan HP");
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
    var parts = state.capturedParts;
    var code = state.capturedCode;

    el.btnRetake.disabled = true;
    setBusyState(
      true,
      state.capturedType === "video" ? "Mengupload video..." : "Mengirim laporan...",
      "Sedang mengirim file ke Google Drive & menyimpan data ke database.",
      el.btnUploadDrive,
      "Mengunggah..."
    );
    showUploadStatus("1/2 Mengunggah " + (isVideo ? "video" : "foto") + " ke Google Drive...", false);

    blobToDataUrl(state.capturedBlob)
      .then(function (base64Data) {
        var videoSubFolder = (params.get("videoSubFolder") || params.get("subfolder") || "").trim();
        if (!videoSubFolder) {
          try { videoSubFolder = String(window.localStorage.getItem("wdh_video_subfolder_v1") || "").trim(); } catch (e) {}
        }
        if (!videoSubFolder) videoSubFolder = "Video_Laporan";

        var payload = {
          parentFolderUrl: driveFolderUrl,
          monthFolder: parts.monthFolder,
          dateFolder: parts.dateFolder,
          personName: state.personName,
          fileName: state.capturedFileName,
          mimeType: state.capturedMimeType,
          isVideo: isVideo,
          folderType: isVideo ? "video" : "photo",
          videoSubFolder: videoSubFolder,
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
        return res.json();
      })
      .then(function (json) {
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

        var reportDoc = {
          uid: state.user.uid,
          personName: state.personName,
          email: state.user.email || "",
          role: (state.userProfile && state.userProfile.role) || "staff",
          shift: (state.userProfile && state.userProfile.shift) || "",
          zone: (state.userProfile && state.userProfile.zone) || "",
          area: state.area || "SEMUA AREA",
          note: noteFinal,
          dateKey: parts.dateKey,
          timeStr: isVideo ? parts.timeHms : parts.timeHm,
          waktuLabel: isVideo ? parts.waktuVideo : parts.waktuPhoto,
          source: "kamera-terpadu",
          verifyCode: code,
          verifyCodes: [code], // WAJIB agar cek.html menemukan laporan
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
          driveUrl: driveUrl,
          photoUrl: isVideo ? thumbUrl : mediaItem.photoUrl,
          note: noteFinal,
          mediaType: isVideo ? "video" : "photo",
          archivedAt: firebase.firestore.FieldValue.serverTimestamp(),
        };

        return Promise.all([
          state.db.collection("reports").add(reportDoc),
          state.db.collection("photo_verifications").doc(code).set(verifyUpdate, { merge: true }),
        ]);
      })
      .then(function () {
        showUploadStatus(
          "Berhasil terkirim! Kode " + code + " sudah tersimpan di Drive, Dashboard Utama, dan cek.html.",
          false
        );
        setBusyState(false, "", "", el.btnUploadDrive, "Terkirim ✓");
        el.btnRetake.disabled = false;
        el.btnRetake.textContent = "Rekam / Foto Lagi";

        // Beri waktu singkat lalu arahkan opsional kembali jika dibuka dari lapor.html
        setTimeout(function () {
          if (fromPage === "lapor" && state.area && state.area !== "SEMUA AREA") {
            el.btnRetake.textContent = "Tutup / Lagi";
          }
        }, 400);
      })
      .catch(function (err) {
        console.error("Upload laporan gagal:", err);
        showUploadStatus("Gagal mengirim: " + (err.message || err), true);
        setBusyState(false, "", "", el.btnUploadDrive, "Coba Lagi");
        el.btnUploadDrive.disabled = false;
        el.btnRetake.disabled = false;
      });
  }

  // ---------------------------------------------------------------------------
  // Event Listener UI
  // ---------------------------------------------------------------------------
  var isInIframe = false;
  try {
    isInIframe = window.self !== window.top;
  } catch (e) {
    isInIframe = true;
  }

  function stopAllForOverlay() {
    stopRenderLoop();
    if (state.recTimerId) {
      clearInterval(state.recTimerId);
      state.recTimerId = null;
    }
    if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
      try {
        state.mediaRecorder.onstop = null;
        state.mediaRecorder.stop();
      } catch (e) {}
    }
    state.isRecording = false;
    if (el.recIndicator) el.recIndicator.hidden = true;
    if (el.btnShutter) el.btnShutter.classList.remove("recording");
    stopCameraStream();
    clearPreviewObjectUrl();
  }

  window.__wdhStopKameraOverlay = stopAllForOverlay;
  window.addEventListener("message", function (ev) {
    if (ev.origin !== window.location.origin) return;
    if (ev.data && ev.data.type === "WDH_STOP_CAMERA") {
      stopAllForOverlay();
    }
  });

  el.btnBack.addEventListener("click", function () {
    if (state.isRecording) {
      if (!window.confirm("Rekaman sedang berjalan. Hentikan dan kembali?")) return;
    }
    stopAllForOverlay();

    if (isInIframe) {
      try {
        window.parent.postMessage({ type: "WDH_CLOSE_VIDEO_OVERLAY" }, window.location.origin);
      } catch (e) {}
      return;
    }

    if (fromPage === "lapor_overlay") {
      try { window.close(); } catch (e) {}
      setTimeout(function () {
        if (!window.closed) {
          showBanner("Rekaman selesai/ditutup. Silakan tutup tab browser ini untuk kembali ke halaman laporan foto.", false);
        }
      }, 250);
      return;
    }

    if (fromPage === "lapor") {
      var target = "./lapor.html" + (state.area && state.area !== "SEMUA AREA" ? "?area=" + encodeURIComponent(state.area) : "");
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

  // ---------------------------------------------------------------------------
  // Kontrol Triple Template Watermark (sinkron dengan lapor.html via localStorage)
  // ---------------------------------------------------------------------------
  var wmTemplateSelect = document.getElementById("wmTemplateSelect");
  var wmArmorControls = document.getElementById("wmArmorControls");
  var wmHelmetAlphaRange = document.getElementById("wmHelmetAlphaRange");
  var wmHelmetAlphaVal = document.getElementById("wmHelmetAlphaVal");
  var wmPanelAlphaRange = document.getElementById("wmPanelAlphaRange");
  var wmPanelAlphaVal = document.getElementById("wmPanelAlphaVal");
  var wmCardScaleRange = document.getElementById("wmCardScaleRange");
  var wmCardScaleVal = document.getElementById("wmCardScaleVal");
  var btnResetCardScale = document.getElementById("btnResetCardScale");
  var wmQuickBtns = document.querySelectorAll("[data-wm-quick]");

  function readWmState() {
    return {
      template: typeof WM.getTemplate === "function" ? WM.getTemplate() : "armor_clean",
      alpha: typeof WM.getHelmetAlpha === "function" ? WM.getHelmetAlpha() : 0.25,
      panelAlpha: typeof WM.getPanelAlpha === "function" ? WM.getPanelAlpha() : 0.72,
      scale: typeof WM.getCardScale === "function" ? WM.getCardScale() : 1.00,
    };
  }

  function syncWmControlsUI() {
    var cur = readWmState();
    for (var i = 0; i < wmQuickBtns.length; i++) {
      var b = wmQuickBtns[i];
      b.classList.toggle("active", b.getAttribute("data-wm-quick") === cur.template);
    }
    if (wmTemplateSelect) wmTemplateSelect.value = cur.template;
    if (wmArmorControls) {
      var isArmorCur = typeof WM.isArmorTemplate === "function"
        ? WM.isArmorTemplate(cur.template)
        : (cur.template === "armor" || cur.template === "armor_clean");
      wmArmorControls.style.display = isArmorCur ? "block" : "none";
    }
    var helmetTransPct = Math.round((1 - Math.max(0, Math.min(1, cur.alpha))) * 100);
    var panelTransPct = Math.round((1 - Math.max(0, Math.min(1, cur.panelAlpha))) * 100);
    if (wmHelmetAlphaRange) wmHelmetAlphaRange.value = String(helmetTransPct);
    if (wmHelmetAlphaVal) wmHelmetAlphaVal.textContent = helmetTransPct + "%";
    if (wmPanelAlphaRange) wmPanelAlphaRange.value = String(panelTransPct);
    if (wmPanelAlphaVal) wmPanelAlphaVal.textContent = panelTransPct + "%";
    if (wmCardScaleRange) wmCardScaleRange.value = Number(cur.scale).toFixed(2);
    if (wmCardScaleVal) wmCardScaleVal.textContent = Number(cur.scale).toFixed(2) + "×";
    if (state.mode === "video" && state.stream) renderFrame();
  }

  for (var qi = 0; qi < wmQuickBtns.length; qi++) {
    wmQuickBtns[qi].addEventListener("click", function () {
      var tpl = this.getAttribute("data-wm-quick");
      if (typeof WM.setTemplate === "function") WM.setTemplate(tpl);
      syncWmControlsUI();
    });
  }

  if (wmTemplateSelect) {
    wmTemplateSelect.addEventListener("change", function () {
      if (wmArmorControls) {
        var isArmorSel = typeof WM.isArmorTemplate === "function"
          ? WM.isArmorTemplate(this.value)
          : (this.value === "armor" || this.value === "armor_clean");
        wmArmorControls.style.display = isArmorSel ? "block" : "none";
      }
    });
  }
  if (wmHelmetAlphaRange && wmHelmetAlphaVal) {
    wmHelmetAlphaRange.addEventListener("input", function () {
      wmHelmetAlphaVal.textContent = Math.round(parseFloat(this.value || "0")) + "%";
    });
  }
  if (wmPanelAlphaRange && wmPanelAlphaVal) {
    wmPanelAlphaRange.addEventListener("input", function () {
      wmPanelAlphaVal.textContent = Math.round(parseFloat(this.value || "0")) + "%";
    });
  }
  if (wmCardScaleRange && wmCardScaleVal) {
    wmCardScaleRange.addEventListener("input", function () {
      wmCardScaleVal.textContent = parseFloat(this.value || "1.00").toFixed(2) + "×";
    });
  }
  if (btnResetCardScale && wmCardScaleRange && wmCardScaleVal) {
    btnResetCardScale.addEventListener("click", function () {
      wmCardScaleRange.value = "1.00";
      wmCardScaleVal.textContent = "1.00×";
    });
  }

  el.btnEditArea.addEventListener("click", syncWmControlsUI);
  el.btnNoteToggle.addEventListener("click", syncWmControlsUI);
  el.btnMetaSave.addEventListener("click", function () {
    if (wmTemplateSelect && typeof WM.setTemplate === "function") {
      WM.setTemplate(wmTemplateSelect.value);
    }
    if (wmHelmetAlphaRange && typeof WM.setHelmetAlpha === "function") {
      WM.setHelmetAlpha(1 - (parseFloat(wmHelmetAlphaRange.value || "0") / 100));
    }
    if (wmPanelAlphaRange && typeof WM.setPanelAlpha === "function") {
      WM.setPanelAlpha(1 - (parseFloat(wmPanelAlphaRange.value || "0") / 100));
    }
    if (wmCardScaleRange && typeof WM.setCardScale === "function") {
      WM.setCardScale(parseFloat(wmCardScaleRange.value));
    }
    syncWmControlsUI();
  });

  window.addEventListener("storage", syncWmControlsUI);
  window.addEventListener("pageshow", syncWmControlsUI);
  syncWmControlsUI();

  // ---------------------------------------------------------------------------
  // Inisialisasi
  // ---------------------------------------------------------------------------
  restoreDraft();
  syncCanvasSize();
  setMode(state.mode, { skipCameraStart: true });
  refreshChips();
  initFirebase();

  el.loadingText.textContent = "Memuat logo watermark InKes WDH & K3...";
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
