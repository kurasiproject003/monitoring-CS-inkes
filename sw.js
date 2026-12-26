const CACHE_NAME = "monitoring-cs-inkes-v20261226-68-r4";
const OFFLINE_APP_ASSETS = [
  "./cek.html",
  "./cek.js",
  "./watermark.js",
  "./kamera.html",
  "./kamera.js",
  "./firebase-config.js"
];
const OFFLINE_APP_FILENAMES = [
  "/cek.html",
  "/cek.js",
  "/watermark.js",
  "/kamera.html",
  "/kamera.js",
  "/firebase-config.js"
];
const FONT_ASSETS = [
  "./NotoSansExtraCondensed-Medium.woff2",
  "./NotoSansExtraCondensed-SemiBold.woff2",
  "./NotoSansExtraCondensed-Bold.woff2"
];
const FONT_FILENAMES = [
  "/NotoSansExtraCondensed-Medium.woff2",
  "/NotoSansExtraCondensed-SemiBold.woff2",
  "/NotoSansExtraCondensed-Bold.woff2"
];
const ICON_ASSETS = [
  "./manifest.json",
  "./ironman-head.webp",
  "./logo-saturnus.webp",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./notif-icon.png",
  ...FONT_ASSETS
];
const ICON_FILENAMES = [
  "/manifest.json",
  "/ironman-head.webp",
  "/logo-saturnus.webp",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/notif-icon.png"
];
const UPLOAD_NOTIF_TAG = "cs-qr-upload-progress";
const FIRESTORE_BASE_URL =
  "https://firestore.googleapis.com/v1/projects/monitoring-db057/databases/(default)/documents";
const FIRESTORE_REPORTS_URL = `${FIRESTORE_BASE_URL}/reports`;
const FIRESTORE_VERIFICATIONS_URL = `${FIRESTORE_BASE_URL}/photo_verifications`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          [...ICON_ASSETS, ...OFFLINE_APP_ASSETS].map((assetUrl) => cache.add(new Request(assetUrl, { cache: "reload" })))
        )
      )
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }
  if (url.origin !== self.location.origin) return;
  const isFontAsset = FONT_FILENAMES.some((suffix) => url.pathname.endsWith(suffix));
  if (isFontAsset) {
    // Cache-first agar font watermark langsung tampil cepat & stabil meski sinyal lemah/offline
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }
  const isOfflineAppAsset = OFFLINE_APP_FILENAMES.some((suffix) => url.pathname.endsWith(suffix));
  const isIconOrManifest = ICON_FILENAMES.some((suffix) => url.pathname.endsWith(suffix));
  if (!isIconOrManifest && !isOfflineAppAsset) return;
  const cacheKey = isOfflineAppAsset ? new Request(url.origin + url.pathname) : req;
  // Network-first: selalu ambil versi terbaru saat online, pakai cache hanya saat offline
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(cacheKey, { ignoreSearch: true }).then((hit) => hit || caches.match(req, { ignoreSearch: true })))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
          })
        )
      )
      .catch(() => {})
      .then(() => self.clients.claim())
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const notifData = (event.notification && event.notification.data) || {};
  const hasCustomTarget =
    typeof notifData.targetUrl === "string" && notifData.targetUrl.trim().length > 0;
  const targetRel = hasCustomTarget
    ? notifData.targetUrl.trim()
    : "./lapor.html?step=3&direct=foto";
  const isInfoTarget =
    notifData.kind === "info-announcement" ||
    (hasCustomTarget && targetRel.includes("viewJadwal"));

  let targetFullUrl = targetRel;
  try {
    targetFullUrl = new URL(targetRel, self.registration.scope).href;
  } catch (_) {}

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      if (isInfoTarget) {
        const indexClient = clientList.find((c) => {
          const u = String(c.url || "").toLowerCase();
          return u.includes("/index.html") || (!u.includes("lapor.html") && !u.includes("kamera.html") && u.startsWith(String(self.registration.scope || "").toLowerCase()));
        });
        if (indexClient && "focus" in indexClient) {
          try {
            indexClient.postMessage({
              type: "OPEN_INFO_BOARD",
              tab: notifData.infoTab || "himbauan",
              announcementId: notifData.announcementId || ""
            });
          } catch (_) {}
          return indexClient.focus();
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetFullUrl);
        }
      }
      for (const client of clientList) {
        if ("focus" in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetFullUrl);
      }
    })
  );
});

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
    photos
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
        const safeFileName = `${timeStr.replace(":", "-")}_${personName}_${area}${suffix}.jpg`;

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

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data && data.type === "START_QR_UPLOAD") {
    event.waitUntil(runBackgroundQrUpload(data));
  }
});
