// Service Worker — monitoring-CS-inkes
// Gabungan caching offline + background upload QR & sinkronisasi Firestore REST API
// Naikkan angka versi CACHE_NAME setiap kali ada update file agar cache lama terhapus otomatis
const CACHE_NAME = "monitoring-cs-inkes-v20261218-1";

// Aset inti aplikasi (selain sw.js dan Code_GAS_Drive.txt)
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./lapor.html",
  "./kamera.html",
  "./style.css",
  "./kamera.css",
  "./app.js",
  "./lapor.js",
  "./kamera.js",
  "./watermark.js",
  "./firebase-config.js"
];

// Aset pendukung (manifest, logo watermark, ikon aplikasi & ikon notifikasi)
// Dimuat dengan Promise.allSettled agar instalasi SW tetap berhasil meski ada file yang belum ada/beda nama
const OPTIONAL_ASSETS = [
  "./manifest.json",
  "./logo-INKES.webp",
  "./logo-K3.png",
  "./logo-CS-INHOUSE.webp",
  "./icon-kamera.svg",
  "./icon.png",
  "./notif-icon.png",
  "./notif-badge.png"
];

const STATIC_EXT_REGEX = /\.(?:webp|png|jpe?g|svg|ico|woff2?|ttf)$/i;

const UPLOAD_NOTIF_TAG = "cs-qr-upload-progress";
const FIRESTORE_BASE_URL =
  "https://firestore.googleapis.com/v1/projects/monitoring-db057/databases/(default)/documents";
const FIRESTORE_REPORTS_URL = `${FIRESTORE_BASE_URL}/reports`;
const FIRESTORE_VERIFICATIONS_URL = `${FIRESTORE_BASE_URL}/photo_verifications`;

// Precache satu per satu (cache: "reload" mencegah GitHub Pages memberi versi basi)
async function precacheAssets(cache, urls) {
  await Promise.allSettled(
    urls.map(async (url) => {
      try {
        const response = await fetch(new Request(url, { cache: "reload" }));
        if (response && response.ok && response.status === 200 && response.type === "basic") {
          await cache.put(url, response.clone());
        } else {
          console.warn(
            "[SW] Precache dilewati (status " + (response ? response.status : "unknown") + "):",
            url
          );
        }
      } catch (err) {
        console.warn("[SW] Gagal precache:", url, err);
      }
    })
  );
}

// 1. INSTALL
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => precacheAssets(cache, [...CORE_ASSETS, ...OPTIONAL_ASSETS]))
      .then(() => self.skipWaiting())
  );
});

// 2. ACTIVATE — bersihkan cache versi lama & langsung aktif di tab terbuka
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

// 3. FETCH
self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Hanya tangani GET (POST upload Drive/GAS & REST Firestore langsung ke jaringan)
  if (request.method !== "GET") return;

  // Lewati range request agar pemutaran rekaman video di Chrome/Android tidak bermasalah
  if (request.headers.get("range")) return;

  const url = new URL(request.url);

  // Lewati blob:, data:, chrome-extension:
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // Lewati domain eksternal (Firestore, Auth, GAS Drive, Geocoding API, CDN)
  if (url.origin !== self.location.origin) return;

  // Jangan pernah cache sw.js dan file skrip backend Code_GAS_Drive.txt
  const pathLower = url.pathname.toLowerCase();
  if (pathLower.endsWith("/sw.js") || pathLower.endsWith("/code_gas_drive.txt")) {
    return;
  }

  const cacheKey = url.origin + url.pathname;

  // Strategi A: Stale-While-Revalidate untuk logo watermark, gambar, ikon notifikasi, dan font
  if (STATIC_EXT_REGEX.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request, { ignoreSearch: true });
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.status === 200 && response.type === "basic") {
              cache.put(cacheKey, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => cached || new Response("Offline", { status: 503 }));

        return cached || networkPromise;
      })
    );
    return;
  }

  // Strategi B: Network-First (fallback ke cache) untuk HTML, JS, CSS, JSON
  // Mengabaikan query string (mis. parameter QR pada lapor.html) agar cache tetap cocok
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok && response.status === 200 && response.type === "basic") {
          const clone = response.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(cacheKey, clone))
            .catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;

        if (request.mode === "navigate") {
          const fallback = await caches.match("./index.html", { ignoreSearch: true });
          if (fallback) return fallback;
        }

        return new Response("Offline — file belum tersedia di cache.", {
          status: 503,
          statusText: "Service Unavailable",
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      })
  );
});

// 4. NOTIFICATION CLICK
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow("./lapor.html");
      }
    })
  );
});

// 5. BACKGROUND QR UPLOAD & FIRESTORE REST SYNC
function buildTextProgressBar(percent) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const filled = Math.round(clamped / 10);
  const empty = 10 - filled;
  return `${"█".repeat(filled)}${"░".repeat(empty)} ${clamped}%`;
}

async function updateSystemNotification(title, body, isFinished = false) {
  try {
    if (self.Notification && Notification.permission !== "granted") return;
    await self.registration.showNotification(title, {
      body: body,
      icon: "notif-icon.png",
      badge: "notif-badge.png",
      tag: UPLOAD_NOTIF_TAG,
      renotify: isFinished,
      requireInteraction: false,
      silent: !isFinished
    });
  } catch (_) {}
}

async function broadcastToClients(msg) {
  try {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clients) {
      client.postMessage(msg);
    }
  } catch (_) {}
}

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === "string") return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof val === "object") {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

async function saveReportToFirestoreRest(idToken, reportDoc) {
  const fields = {};
  for (const [k, v] of Object.entries(reportDoc)) {
    fields[k] = toFirestoreValue(v);
  }
  fields.createdAt = { timestampValue: new Date().toISOString() };

  const res = await fetch(FIRESTORE_REPORTS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify({ fields })
  });

  if (!res.ok) {
    const errTxt = await res.text();
    throw new Error(`Firestore HTTP ${res.status}: ${errTxt.slice(0, 140)}`);
  }
  return res.json();
}

async function archivePhotoVerificationRest(idToken, code, meta) {
  if (!code) return;
  const fields = {
    status: toFirestoreValue("archived"),
    area: toFirestoreValue(meta.area || "-"),
    sessionLabel: toFirestoreValue(meta.sessionLabel || ""),
    note: toFirestoreValue(meta.note || "-"),
    driveUrl: toFirestoreValue(meta.driveUrl || ""),
    photoUrl: toFirestoreValue(meta.photoUrl || ""),
    archivedAt: { timestampValue: new Date().toISOString() }
  };

  const maskParams = Object.keys(fields)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join("&");

  const url = `${FIRESTORE_VERIFICATIONS_URL}/${encodeURIComponent(code)}?${maskParams}`;
  const res = await fetch(url, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify({ fields })
  });

  if (!res.ok) {
    const errTxt = await res.text().catch(() => "");
    throw new Error(`Verification PATCH HTTP ${res.status}: ${errTxt.slice(0, 120)}`);
  }
  return res.json();
}

async function runBackgroundQrUpload(job) {
  const { jobId, payload } = job;
  const {
    idToken,
    gasUrl,
    driveFolderUrl,
    monthFolder,
    dateFolder,
    personName,
    uid,
    todayKey,
    timeStr,
    sessionId,
    sessionLabel,
    area,
    tasks,
    note,
    verifyCodes = [],
    photos = []
  } = payload;

  const totalSteps = photos.length + 1; // N photos + 1 Firestore save
  const uploadedPhotos = [];

  try {
    for (let i = 0; i < photos.length; i++) {
      const item = photos[i];
      const verifyCode =
        (Array.isArray(verifyCodes) && verifyCodes[i]) ||
        item.verifyCode ||
        "";
      const pct = Math.round((i / totalSteps) * 100);
      const stepLabel = `Mengunggah foto ${i + 1} dari ${photos.length} (${area})...`;

      await updateSystemNotification(
        `Mengunggah Laporan (${i + 1}/${photos.length})`,
        `${buildTextProgressBar(pct)} • ${area}`,
        false
      );
      await broadcastToClients({
        type: "QR_UPLOAD_PROGRESS",
        jobId,
        percent: pct,
        statusText: stepLabel
      });

      let finalUrl = item.dataUrl;
      let driveUrl = "";

      if (gasUrl && driveFolderUrl) {
        const suffix = photos.length > 1 ? `_${i + 1}` : "";
        const safeTime = String(timeStr || "").replace(/:/g, "-");
        const safeFileName = `${safeTime}_${personName}_${area}${suffix}.jpg`;

        const res = await fetch(gasUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            parentFolderUrl: driveFolderUrl,
            monthFolder,
            dateFolder,
            personName,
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
        fileName: item.name || `foto_${i + 1}.jpg`,
        verifyCode: verifyCode
      });
    }

    const savePct = Math.round((photos.length / totalSteps) * 100);
    await updateSystemNotification(
      "Menyimpan ke Web Monitoring...",
      `${buildTextProgressBar(savePct)} • ${area}`,
      false
    );
    await broadcastToClients({
      type: "QR_UPLOAD_PROGRESS",
      jobId,
      percent: savePct,
      statusText: "Menyimpan data laporan ke Web Monitoring..."
    });

    const resolvedVerifyCodes = uploadedPhotos
      .map((up) => up.verifyCode)
      .filter(Boolean);

    const reportDoc = {
      uid,
      personName,
      dateKey: todayKey,
      timeStr,
      sessionId,
      sessionLabel,
      area,
      tasks,
      note,
      photoUrl: uploadedPhotos[0]?.photoUrl || "",
      photos: uploadedPhotos,
      verifyCodes: resolvedVerifyCodes,
      driveUrl: uploadedPhotos[0]?.driveUrl || "",
      source: "qr-scan"
    };

    await saveReportToFirestoreRest(idToken, reportDoc);

    await Promise.allSettled(
      uploadedPhotos
        .filter((up) => Boolean(up.verifyCode))
        .map((up) =>
          archivePhotoVerificationRest(idToken, up.verifyCode, {
            area,
            sessionLabel,
            note,
            driveUrl: up.driveUrl || "",
            photoUrl: up.photoUrl || ""
          })
        )
    );

    const driveUploadedAll =
      Boolean(gasUrl && driveFolderUrl) &&
      uploadedPhotos.length > 0 &&
      uploadedPhotos.every((p) => Boolean(p.driveUrl));

    await updateSystemNotification(
      "✅ Laporan Berhasil Terkirim!",
      `${personName} • ${area} (${photos.length} foto) pada ${timeStr} WIB`,
      true
    );
    await broadcastToClients({
      type: "QR_UPLOAD_DONE",
      jobId,
      percent: 100,
      summary: {
        personName,
        area,
        photoCount: uploadedPhotos.length,
        dateKey: todayKey,
        timeStr,
        dateFolder,
        note,
        driveUploaded: driveUploadedAll
      }
    });
  } catch (err) {
    const errMsg = err?.message || String(err);
    await updateSystemNotification(
      "❌ Gagal Mengunggah Laporan",
      `${area}: ${errMsg}`,
      true
    );
    await broadcastToClients({
      type: "QR_UPLOAD_ERROR",
      jobId,
      error: errMsg
    });
  }
}

// 6. MESSAGE — pertahankan START_QR_UPLOAD + tambah pemicu update/reset cache manual
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data) return;

  if (data.type === "START_QR_UPLOAD") {
    event.waitUntil(runBackgroundQrUpload(data));
    return;
  }

  if (data.type === "SKIP_WAITING" || data === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (data.type === "CLEAR_CACHE") {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
    );
  }
});
