import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const FIREBASE_CONFIG = window.WDH_FIREBASE_CONFIG;
if (!FIREBASE_CONFIG || !FIREBASE_CONFIG.apiKey) {
  throw new Error("Konfigurasi Firebase belum dimuat (firebase-config.js tidak ditemukan).");
}

const app = initializeApp(FIREBASE_CONFIG);
const db = getFirestore(app);

const form = document.getElementById("verifyForm");
const codeInput = document.getElementById("codeInput");
const btnCheck = document.getElementById("btnCheckCode");
const resultBox = document.getElementById("resultContainer");
const btnPickCheckPhoto = document.getElementById("btnPickCheckPhoto");
const photoCheckInput = document.getElementById("photoCheckInput");
const photoScanBox = document.getElementById("photoScanBox");
const uploadedCheckPreview = document.getElementById("uploadedCheckPreview");
const photoScanStatus = document.getElementById("photoScanStatus");
const manualCropWrap = document.getElementById("manualCropWrap");
const manualCropImg = document.getElementById("manualCropImg");

const VALID_SUFFIX_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DATE_OCR_MAP = { O: "0", Q: "0", D: "0", I: "1", L: "1", Z: "2", S: "5", G: "6", B: "8" };
const ILLEGAL_SUFFIX_REPAIRS = {
  "0": ["D", "Q", "G"],
  "O": ["D", "Q", "G"],
  "1": ["L", "T", "J"],
  "I": ["L", "T", "J"]
};
const SUFFIX_CONFUSIONS = {
  "5": ["S"], "S": ["5"],
  "2": ["Z"], "Z": ["2"],
  "8": ["B"], "B": ["8"],
  "6": ["G"], "G": ["6", "C"],
  "C": ["G"],
  "U": ["V"], "V": ["U", "Y"],
  "Y": ["V"],
  "M": ["N", "W"], "N": ["M"],
  "W": ["M"],
  "P": ["R"], "R": ["P"],
  "E": ["F"], "F": ["E"],
  "K": ["X"], "X": ["K"],
  "D": ["Q"], "Q": ["D"]
};
const OCR_WHITELIST = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-";

let tesseractPromise = null;
let ocrWorkerPromise = null;
let currentPreviewUrl = "";
let currentCropUrl = "";

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getDriveFallbackUrl(url) {
  const match = String(url || "").match(/drive\.google\.com\/thumbnail\?id=([-\w]+)/);
  return match ? `https://lh3.googleusercontent.com/d/${match[1]}=w1200` : "";
}

function setPreviewObjectUrl(file) {
  if (currentPreviewUrl) {
    try { URL.revokeObjectURL(currentPreviewUrl); } catch (_) {}
    currentPreviewUrl = "";
  }
  currentPreviewUrl = URL.createObjectURL(file);
  uploadedCheckPreview.src = currentPreviewUrl;
}

function clearManualCropPreview() {
  if (currentCropUrl) {
    try { URL.revokeObjectURL(currentCropUrl); } catch (_) {}
    currentCropUrl = "";
  }
  if (manualCropWrap) manualCropWrap.classList.add("hidden");
  if (manualCropImg) manualCropImg.removeAttribute("src");
}

function showManualCropPreview(canvas) {
  if (!manualCropWrap || !manualCropImg || !canvas) return;
  try {
    canvas.toBlob((blob) => {
      if (!blob) return;
      if (currentCropUrl) {
        try { URL.revokeObjectURL(currentCropUrl); } catch (_) {}
      }
      currentCropUrl = URL.createObjectURL(blob);
      manualCropImg.src = currentCropUrl;
      manualCropWrap.classList.remove("hidden");
    }, "image/png");
  } catch (_) {}
}

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tesseractPromise) return tesseractPromise;

  tesseractPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
    script.async = true;
    script.onload = () => resolve(window.Tesseract);
    script.onerror = () => {
      tesseractPromise = null;
      reject(new Error("Gagal memuat modul pembaca teks foto (OCR)."));
    };
    document.head.appendChild(script);
  });

  return tesseractPromise;
}

async function getOcrWorker() {
  if (ocrWorkerPromise) return ocrWorkerPromise;
  const Tesseract = await loadTesseract();
  if (typeof Tesseract.createWorker !== "function") return null;

  ocrWorkerPromise = Tesseract.createWorker("eng").catch(() => {
    ocrWorkerPromise = null;
    return null;
  });
  return ocrWorkerPromise;
}

window.addEventListener("beforeunload", () => {
  if (currentPreviewUrl) {
    try { URL.revokeObjectURL(currentPreviewUrl); } catch (_) {}
  }
  if (currentCropUrl) {
    try { URL.revokeObjectURL(currentCropUrl); } catch (_) {}
  }
  if (ocrWorkerPromise) {
    ocrWorkerPromise.then((w) => {
      if (w && typeof w.terminate === "function") w.terminate();
    }).catch(() => {});
  }
});

async function recognizeCanvas(canvas, psm, useWhitelist) {
  const worker = await getOcrWorker();
  const params = {
    tessedit_pageseg_mode: String(psm || "7"),
    tessedit_char_whitelist: useWhitelist ? OCR_WHITELIST : ""
  };

  if (worker) {
    try {
      await worker.setParameters(params);
      const res = await worker.recognize(canvas);
      return res?.data?.text || "";
    } catch (_) {
      // Fallback ke Tesseract.recognize jika worker gagal
    }
  }

  const Tesseract = await loadTesseract();
  const res = await Tesseract.recognize(canvas, "eng", params);
  return res?.data?.text || "";
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function normalizeDateToken(raw) {
  const mapped = raw
    .toUpperCase()
    .split("")
    .map((ch) => (/\d/.test(ch) ? ch : DATE_OCR_MAP[ch] || ""))
    .join("");
  if (mapped.length !== 8) return "";
  const yyyy = Number(mapped.slice(0, 4));
  const mm = Number(mapped.slice(4, 6));
  const dd = Number(mapped.slice(6, 8));
  if (yyyy < 2025 || yyyy > 2035) return "";
  if (mm < 1 || mm > 12) return "";
  if (dd < 1 || dd > 31) return "";
  return mapped;
}

function expandSuffixCandidates(rawSuffix, maxVariants = 16) {
  const s = String(rawSuffix || "").toUpperCase();
  if (s.length !== 6) return [];

  const results = [];
  const seen = new Set();
  const push = (val) => {
    if (val.length !== 6 || seen.has(val) || results.length >= maxVariants) return;
    seen.add(val);
    results.push(val);
  };

  // 1) Nilai mentah (berjaga bila ada kode lama)
  push(s);

  // 2) Perbaikan karakter yang tidak ada di alfabet kode (0/O/1/I)
  let repairedBases = [s];
  for (let i = 0; i < 6; i++) {
    const ch = s[i];
    const reps = ILLEGAL_SUFFIX_REPAIRS[ch];
    if (!reps) continue;
    const next = [];
    for (const base of repairedBases) {
      for (const r of reps) {
        if (next.length < 12) {
          next.push(base.slice(0, i) + r + base.slice(i + 1));
        }
      }
    }
    if (next.length) repairedBases = next;
  }

  for (const rb of repairedBases) {
    if (rb.split("").every((c) => VALID_SUFFIX_CHARS.includes(c))) {
      push(rb);
    }
  }

  // 3) Variasi 1 karakter mirip OCR (mis. 5<->S, 8<->B, 2<->Z, 6<->G)
  const basesForConfusion = results.slice(0, 4);
  for (const base of basesForConfusion) {
    for (let i = 0; i < 6 && results.length < maxVariants; i++) {
      const alts = SUFFIX_CONFUSIONS[base[i]];
      if (!alts) continue;
      for (const alt of alts) {
        push(base.slice(0, i) + alt + base.slice(i + 1));
      }
    }
  }

  return results;
}

function extractVerifyCodeCandidates(text, maxTotal = 24) {
  const cleaned = String(text || "")
    .toUpperCase()
    .replace(/[–—−_·•]/g, "-")
    .replace(/[|!]/g, "1")
    .replace(/[^A-Z0-9\-\s:]/g, " ");

  const rawPairs = [];
  const addPair = (dateRaw, suffixRaw, priority) => {
    const dateStr = normalizeDateToken(dateRaw);
    if (!dateStr) return;
    const sfx = String(suffixRaw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (sfx.length !== 6) return;
    rawPairs.push({ dateStr, sfx, priority });
  };

  // Pola utama dengan prefiks WDH atau mirip OCR
  const reDirect = /(?:^|[^A-Z0-9])(WDH|WOH|W0H|MDH|WDN|WDM|VDH|VVDH)[-\s:]*([0-9OQDLIZSGB]{8})[-\s:]*([A-Z0-9]{6})(?=$|[^A-Z0-9])/g;
  let m;
  while ((m = reDirect.exec(cleaned)) !== null) {
    addPair(m[2], m[3], m[1] === "WDH" ? 1 : 2);
  }

  // Pola rapat tanpa pemisah
  const compact = cleaned.replace(/[^A-Z0-9]/g, "");
  const reCompact = /(WDH|WOH|W0H|MDH|WDN|WDM)([0-9OQDLIZSGB]{8})([A-Z0-9]{6})/g;
  while ((m = reCompact.exec(compact)) !== null) {
    addPair(m[2], m[3], m[1] === "WDH" ? 2 : 3);
  }

  // Cadangan bila "W" atau "WDH" terpotong siku biru [ ] pada crop ketat
  const reDateSuffix = /(?:^|[^A-Z0-9])([0-9OQDLIZSGB]{8})[-\s:]+([A-Z0-9]{6})(?=$|[^A-Z0-9])/g;
  while ((m = reDateSuffix.exec(cleaned)) !== null) {
    addPair(m[1], m[2], 4);
  }

  // Cadangan sangat rapat bila hanya tersisa YYYYMMDDXXXXXX di kotak Kode Asli
  const reBareCompact = /(20[23][0-9][01][0-9][0-3][0-9])([A-Z0-9]{6})/g;
  while ((m = reBareCompact.exec(compact)) !== null) {
    addPair(m[1], m[2], 5);
  }

  rawPairs.sort((a, b) => a.priority - b.priority);

  const out = [];
  const seen = new Set();
  for (const pair of rawPairs) {
    const exactCode = `WDH-${pair.dateStr}-${pair.sfx}`;
    if (!seen.has(exactCode) && out.length < maxTotal) {
      seen.add(exactCode);
      out.push(exactCode);
    }
    const expanded = expandSuffixCandidates(pair.sfx, 14);
    for (const sfxCand of expanded) {
      const code = `WDH-${pair.dateStr}-${sfxCand}`;
      if (!seen.has(code) && out.length < maxTotal) {
        seen.add(code);
        out.push(code);
      }
    }
  }
  return out;
}

function createCroppedCanvas(img, sxPx, syPx, swPx, shPx) {
  const sx = Math.max(0, Math.min(img.width - 1, Math.round(sxPx)));
  const sy = Math.max(0, Math.min(img.height - 1, Math.round(syPx)));
  const sw = Math.max(1, Math.min(img.width - sx, Math.round(swPx)));
  const sh = Math.max(1, Math.min(img.height - sy, Math.round(shPx)));

  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas;
}

function createCroppedRatioCanvas(img, sxRatio, syRatio, swRatio, shRatio) {
  return createCroppedCanvas(
    img,
    img.width * sxRatio,
    img.height * syRatio,
    img.width * swRatio,
    img.height * shRatio
  );
}

// Teks vertikal di watermark.js diputar -90°, sehingga perlu diputar +90° searah jarum jam
function rotateCanvas90CW(src) {
  const out = document.createElement("canvas");
  out.width = src.height;
  out.height = src.width;
  const ctx = out.getContext("2d");
  ctx.translate(out.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(src, 0, 0);
  return out;
}

function computeOtsuThreshold(hist, total) {
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sumB = 0;
  let wB = 0;
  let varMax = -1;
  let threshold = 140;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const varBetween = wB * wF * (mB - mF) * (mB - mF);
    if (varBetween > varMax) {
      varMax = varBetween;
      threshold = t;
    }
  }
  return threshold;
}

function preprocessForOcr(srcCanvas, opts = {}) {
  const {
    targetHeight = 0,
    maxSide = 0,
    scale = 1,
    pad = 24,
    invert = false,
    binarize = false
  } = opts;

  let w = srcCanvas.width;
  let h = srcCanvas.height;
  let effScale = scale;
  if (targetHeight > 0 && h > 0) {
    effScale = targetHeight / h;
  }
  if (maxSide > 0) {
    const biggest = Math.max(w * effScale, h * effScale);
    if (biggest > maxSide) {
      effScale *= maxSide / biggest;
    }
  }
  effScale = Math.max(0.25, Math.min(6.0, effScale));

  const innerW = Math.max(1, Math.round(w * effScale));
  const innerH = Math.max(1, Math.round(h * effScale));

  const work = document.createElement("canvas");
  work.width = innerW;
  work.height = innerH;
  const wctx = work.getContext("2d", { willReadFrequently: true });
  wctx.imageSmoothingEnabled = true;
  wctx.imageSmoothingQuality = "high";
  wctx.drawImage(srcCanvas, 0, 0, innerW, innerH);

  const imgData = wctx.getImageData(0, 0, innerW, innerH);
  const data = imgData.data;
  const total = innerW * innerH;
  const gray = new Uint8Array(total);
  const rawHist = new Int32Array(256);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    let g = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
    if (invert) g = 255 - g;
    gray[i] = g;
    rawHist[g]++;
  }

  // Peregangan kontras persentil 2% - 98%
  const lowTarget = Math.floor(total * 0.02);
  const highTarget = Math.floor(total * 0.98);
  let acc = 0;
  let pLow = 0;
  let pHigh = 255;
  for (let v = 0; v < 256; v++) {
    acc += rawHist[v];
    if (acc >= lowTarget) { pLow = v; break; }
  }
  acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += rawHist[v];
    if (acc >= highTarget) { pHigh = v; break; }
  }
  const span = Math.max(16, pHigh - pLow);
  const stretchHist = new Int32Array(256);

  for (let i = 0; i < total; i++) {
    let g = Math.round(((gray[i] - pLow) * 255) / span);
    if (g < 0) g = 0;
    else if (g > 255) g = 255;
    gray[i] = g;
    stretchHist[g]++;
  }

  if (binarize) {
    const thr = computeOtsuThreshold(stretchHist, total);
    let brightCount = 0;
    for (let i = 0; i < total; i++) {
      const b = gray[i] >= thr ? 255 : 0;
      gray[i] = b;
      if (b === 255) brightCount++;
    }
    // Pastikan latar dominan berwarna putih & teks berwarna hitam
    if (brightCount < total * 0.5) {
      for (let i = 0; i < total; i++) gray[i] = 255 - gray[i];
    }
  }

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const g = gray[i];
    data[p] = g;
    data[p + 1] = g;
    data[p + 2] = g;
    data[p + 3] = 255;
  }
  wctx.putImageData(imgData, 0, 0);

  if (pad <= 0) return work;

  const out = document.createElement("canvas");
  out.width = innerW + pad * 2;
  out.height = innerH + pad * 2;
  const octx = out.getContext("2d");
  octx.fillStyle = "#ffffff";
  octx.fillRect(0, 0, out.width, out.height);
  octx.drawImage(work, pad, pad);
  return out;
}

// Deteksi otomatis kotak putih solid "Kode Asli" di bagian kiri bawah foto
function findWhiteBoxesAtThreshold(img, minLuma, maxSat) {
  const scanW = Math.min(640, img.width);
  const scale = scanW / img.width;
  const scanH = Math.max(1, Math.round(img.height * scale));
  const startY = Math.floor(scanH * 0.50);
  const roiH = scanH - startY;
  if (roiH < 12 || scanW < 40) return [];

  const c = document.createElement("canvas");
  c.width = scanW;
  c.height = roiH;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, img.height * (startY / scanH), img.width, img.height * (roiH / scanH), 0, 0, scanW, roiH);
  const data = ctx.getImageData(0, 0, scanW, roiH).data;

  const total = scanW * roiH;
  const mask = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    if (luma >= minLuma && sat <= maxSat) mask[i] = 1;
  }

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const boxes = [];

  for (let y = 0; y < roiH; y++) {
    for (let x = 0; x < scanW; x++) {
      const idx = y * scanW + x;
      if (!mask[idx] || visited[idx]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = idx;
      visited[idx] = 1;

      let minX = x, maxX = x, minY = y, maxY = y;
      let count = 0;

      while (head < tail) {
        const cur = queue[head++];
        const cy = Math.floor(cur / scanW);
        const cx = cur - cy * scanW;
        count++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        if (cx > 0 && mask[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; queue[tail++] = cur - 1; }
        if (cx + 1 < scanW && mask[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; queue[tail++] = cur + 1; }
        if (cy > 0 && mask[cur - scanW] && !visited[cur - scanW]) { visited[cur - scanW] = 1; queue[tail++] = cur - scanW; }
        if (cy + 1 < roiH && mask[cur + scanW] && !visited[cur + scanW]) { visited[cur + scanW] = 1; queue[tail++] = cur + scanW; }
      }

      if (count < 40) continue;
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const aspect = bw / bh;
      const fillRatio = count / (bw * bh);
      const centerY = startY + (minY + maxY) * 0.5;

      if (bw < scanW * 0.16 || bw > scanW * 0.78) continue;
      if (bh < scanH * 0.014 || bh > scanH * 0.12) continue;
      if (aspect < 2.6 || aspect > 14.0) continue;
      if (fillRatio < 0.45) continue;
      if (minX > scanW * 0.60) continue;
      if (centerY < scanH * 0.62) continue;

      const aspectScore = 1 - Math.min(1, Math.abs(aspect - 6.8) / 6.8);
      const fillScore = Math.min(1, fillRatio / 0.85);
      const posScore = (centerY / scanH) * 0.65 + (1 - minX / scanW) * 0.35;
      const score = aspectScore * 0.42 + fillScore * 0.33 + posScore * 0.25;

      boxes.push({
        sx: minX / scale,
        sy: (startY + minY) / scale,
        sw: bw / scale,
        sh: bh / scale,
        score
      });
    }
  }

  boxes.sort((a, b) => b.score - a.score);
  return boxes;
}

function boxIoU(a, b) {
  const x1 = Math.max(a.sx, b.sx);
  const y1 = Math.max(a.sy, b.sy);
  const x2 = Math.min(a.sx + a.sw, b.sx + b.sw);
  const y2 = Math.min(a.sy + a.sh, b.sy + b.sh);
  if (x2 <= x1 || y2 <= y1) return 0;
  const inter = (x2 - x1) * (y2 - y1);
  return inter / (a.sw * a.sh + b.sw * b.sh - inter);
}

function detectWhiteCodeBoxes(img) {
  const all = [
    ...findWhiteBoxesAtThreshold(img, 208, 42),
    ...findWhiteBoxesAtThreshold(img, 175, 58)
  ];
  all.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const b of all) {
    if (picked.every((p) => boxIoU(p, b) < 0.45)) {
      picked.push(b);
      if (picked.length >= 3) break;
    }
  }
  return picked;
}

async function findVerifiedCodeMatch(candidates) {
  if (!candidates || !candidates.length) return "";
  const list = candidates.slice(0, 24);

  // 1) Cek cepat langsung ke photo_verifications/{code} secara paralel (chunk 6)
  for (let i = 0; i < list.length; i += 6) {
    const chunk = list.slice(i, i + 6);
    try {
      const snaps = await Promise.all(
        chunk.map((code) => getDoc(doc(db, "photo_verifications", code)).catch(() => null))
      );
      for (let j = 0; j < chunk.length; j++) {
        if (snaps[j] && snaps[j].exists()) {
          return chunk[j];
        }
      }
    } catch (_) {}
  }

  // 2) Cadangan ke koleksi reports (array-contains-any per chunk 10)
  for (let i = 0; i < list.length; i += 10) {
    const chunk = list.slice(i, i + 10);
    try {
      const q = query(collection(db, "reports"), where("verifyCodes", "array-contains-any", chunk));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const d = snap.docs[0].data();
        const codes = Array.isArray(d.verifyCodes) ? d.verifyCodes.map((c) => String(c).toUpperCase()) : [];
        for (const c of chunk) {
          if (codes.includes(c)) return c;
        }
        return chunk[0];
      }
    } catch (_) {
      break;
    }
  }

  return "";
}

async function scanCodeFromUploadedPhoto(file) {
  photoScanBox.classList.remove("hidden");
  clearManualCropPreview();
  setPreviewObjectUrl(file);
  btnPickCheckPhoto.disabled = true;
  btnPickCheckPhoto.textContent = "⏳ Memindai Foto...";
  photoScanStatus.textContent = "Mendeteksi kotak Kode Asli & teks tepi kanan foto...";

  try {
    const img = await loadImageFromFile(file);
    await loadTesseract();

    const tasks = [];
    const whiteBoxes = detectWhiteCodeBoxes(img);

    // Prioritas 1: Kotak putih solid "Kode Asli" yang terdeteksi otomatis
    whiteBoxes.forEach((box, idx) => {
      const trimX = box.sw * 0.015;
      const trimY = box.sh * 0.08;
      const rawCrop = createCroppedCanvas(
        img,
        box.sx + trimX,
        box.sy + trimY,
        box.sw - trimX * 2,
        box.sh - trimY * 2
      );
      tasks.push({
        label: `kotak Kode Asli #${idx + 1} (tajam)`,
        canvas: preprocessForOcr(rawCrop, { targetHeight: 108, pad: 24, binarize: true }),
        psm: "7",
        whitelist: true
      });
      tasks.push({
        label: `kotak Kode Asli #${idx + 1} (grayscale)`,
        canvas: preprocessForOcr(rawCrop, { targetHeight: 108, pad: 24, binarize: false }),
        psm: "7",
        whitelist: true
      });
    });

    // Prioritas 2: Teks vertikal tepi kanan — WAJIB diputar +90° searah jarum jam
    const edgeNarrow = rotateCanvas90CW(createCroppedRatioCanvas(img, 0.89, 0.08, 0.11, 0.82));
    tasks.push({
      label: "tepi kanan vertikal (inversi)",
      canvas: preprocessForOcr(edgeNarrow, { targetHeight: 96, pad: 22, invert: true, binarize: false }),
      psm: "7",
      whitelist: true
    });
    tasks.push({
      label: "tepi kanan vertikal (biner)",
      canvas: preprocessForOcr(edgeNarrow, { targetHeight: 96, pad: 22, invert: true, binarize: true }),
      psm: "7",
      whitelist: true
    });

    const edgeWide = rotateCanvas90CW(createCroppedRatioCanvas(img, 0.80, 0.05, 0.20, 0.90));
    tasks.push({
      label: "tepi kanan lebar (inversi)",
      canvas: preprocessForOcr(edgeWide, { targetHeight: 130, pad: 20, invert: true, binarize: false }),
      psm: "6",
      whitelist: true
    });

    // Prioritas 3: Strip kiri bawah tempat panel Kode Asli berada
    const bottomLeft = createCroppedRatioCanvas(img, 0.0, 0.78, 0.92, 0.22);
    tasks.push({
      label: "area kiri bawah",
      canvas: preprocessForOcr(bottomLeft, { maxSide: 1600, scale: 2.0, pad: 16, binarize: false }),
      psm: "6",
      whitelist: true
    });

    // Prioritas 4: Pemindaian seluruh gambar sebagai cadangan terakhir
    const fullCrop = createCroppedRatioCanvas(img, 0.0, 0.0, 1.0, 1.0);
    tasks.push({
      label: "seluruh gambar",
      canvas: preprocessForOcr(fullCrop, { maxSide: 1600, scale: 1.0, pad: 8, binarize: false }),
      psm: "11",
      whitelist: false
    });

    let verifiedCode = "";
    let matchedSource = "";
    let wasAutoCorrected = false;
    let bestUnverified = "";

    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      photoScanStatus.textContent = `Memindai ${task.label} (${i + 1}/${tasks.length})...`;
      const text = await recognizeCanvas(task.canvas, task.psm, task.whitelist);
      const candidates = extractVerifyCodeCandidates(text);
      if (!candidates.length) continue;

      if (!bestUnverified) bestUnverified = candidates[0];

      const matched = await findVerifiedCodeMatch(candidates);
      if (matched) {
        verifiedCode = matched;
        matchedSource = task.label;
        wasAutoCorrected = matched !== candidates[0];
        break;
      }
    }

    if (verifiedCode) {
      codeInput.value = verifiedCode;
      const fixNote = wasAutoCorrected ? " (koreksi OCR otomatis)" : "";
      photoScanStatus.innerHTML =
        `Kode terbaca dari <b>${escapeHtml(matchedSource)}</b>${fixNote}: <b style="font-family:monospace; color:#0f766e;">${escapeHtml(verifiedCode)}</b>. Menampilkan hasil...`;
      await verifyPhotoCode(verifiedCode);
      return;
    }

    if (bestUnverified) {
      codeInput.value = bestUnverified;
      const zoomBox = whiteBoxes[0]
        ? createCroppedCanvas(img, whiteBoxes[0].sx - 12, whiteBoxes[0].sy - 12, whiteBoxes[0].sw + 24, whiteBoxes[0].sh + 24)
        : createCroppedRatioCanvas(img, 0.0, 0.80, 0.86, 0.20);
      showManualCropPreview(zoomBox);
      photoScanStatus.innerHTML =
        `Terbaca <b style="font-family:monospace; color:#b45309;">${escapeHtml(bestUnverified)}</b>, namun belum cocok otomatis di database. Periksa potongan gambar di bawah lalu koreksi bila ada 1 karakter keliru.`;
      await verifyPhotoCode(bestUnverified);
      return;
    }

    const fallbackZoom = whiteBoxes[0]
      ? createCroppedCanvas(img, whiteBoxes[0].sx - 12, whiteBoxes[0].sy - 12, whiteBoxes[0].sw + 24, whiteBoxes[0].sh + 24)
      : createCroppedRatioCanvas(img, 0.0, 0.80, 0.86, 0.20);
    showManualCropPreview(fallbackZoom);
    photoScanStatus.innerHTML =
      `<span style="color:#b91c1c; font-weight:700;">Kode keaslian belum terbaca otomatis.</span> Lihat potongan <b>Kode Asli</b> yang diperbesar di bawah lalu ketik pada kolom di atas.`;
  } catch (err) {
    photoScanStatus.innerHTML =
      `<span style="color:#b91c1c; font-weight:700;">Gagal memindai foto:</span> ${escapeHtml(err.message || err)}`;
  } finally {
    btnPickCheckPhoto.disabled = false;
    btnPickCheckPhoto.textContent = "📤 Pilih / Upload Foto";
  }
}

function extractGoogleDriveFileId(url) {
  const s = String(url || "").trim();
  if (!s) return "";
  const m1 = s.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m1) return m1[1];
  const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (m2) return m2[1];
  return "";
}

function formatDurationSec(sec) {
  const total = Math.max(0, Math.round(Number(sec) || 0));
  if (!total) return "";
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m} mnt ${String(s).padStart(2, "0")} dtk` : `${s} dtk`;
}

function formatFileSize(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return "";
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

function buildVideoPreviewHtml(videoUrl, driveUrl, thumbUrl) {
  const playUrl = String(videoUrl || driveUrl || "").trim();
  const driveId = extractGoogleDriveFileId(driveUrl) || extractGoogleDriveFileId(playUrl);
  const isDirectVideo = /\.(mp4|webm|mov|mkv|3gp)(\?|$)/i.test(playUrl) || /^blob:|^data:video\//i.test(playUrl);
  if (isDirectVideo) {
    return `<div class="photo-preview"><video src="${escapeHtml(playUrl)}" controls playsinline preload="metadata" style="width:100%; max-height:420px; background:#000;"></video></div>`;
  }
  if (driveId) {
    const embedUrl = `https://drive.google.com/file/d/${driveId}/preview`;
    return `<div class="photo-preview"><iframe src="${escapeHtml(embedUrl)}" allow="autoplay; fullscreen" allowfullscreen loading="lazy" style="width:100%; height:320px; border:0; background:#000;"></iframe></div>`;
  }
  if (thumbUrl) {
    const fallbackUrl = getDriveFallbackUrl(thumbUrl);
    const onerrorAttr = fallbackUrl
      ? `onerror="if(!this.dataset.f){this.dataset.f='1';this.src='${escapeHtml(fallbackUrl)}';}"`
      : "";
    return `<div class="photo-preview"><img src="${escapeHtml(thumbUrl)}" ${onerrorAttr} alt="Pratinjau Video Terverifikasi" /></div>`;
  }
  return "";
}

function isVideoRecord(entry, parent) {
  const e = entry || {};
  const p = parent || {};
  if (e.kind === "video" || e.mediaType === "video" || e.type === "video" || Boolean(e.videoUrl)) return true;
  if (p.mediaType === "video" || p.type === "video" || Boolean(p.videoUrl)) return true;
  const probe = `${e.fileName || ""} ${e.mimeType || ""} ${e.videoUrl || ""} ${p.videoUrl || ""}`;
  return /\bvideo\/|\.(mp4|webm|mov|mkv|3gp)(\?|$)/i.test(probe);
}

async function verifyPhotoCode(rawCode) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!code) {
    alert("Masukkan kode keaslian foto/video atau pilih foto yang ingin dicek.");
    codeInput.focus();
    return;
  }

  btnCheck.disabled = true;
  btnCheck.textContent = "⏳ Mengecek...";
  resultBox.classList.remove("hidden");
  resultBox.innerHTML = `<div style="color:#64748b; font-size:14px;">Mencari kode <b>${escapeHtml(code)}</b> di database Monitoring...</div>`;

  try {
    const q = query(collection(db, "reports"), where("verifyCodes", "array-contains", code));
    const snap = await getDocs(q);

    if (snap.empty) {
      const verifySnap = await getDoc(doc(db, "photo_verifications", code));
      if (verifySnap.exists()) {
        const vData = verifySnap.data();
        const isVideo = isVideoRecord(vData, null);
        const mediaLabel = isVideo ? "Video" : "Foto";
        const isArchived = vData.status === "archived";
        const statusDesc = isArchived
          ? "Sudah dikirim & terarsip pada laporan resmi"
          : isVideo
            ? "Tercatat otomatis saat perekaman video (belum diunggah ke arsip Google Drive)"
            : "Tercatat otomatis saat pengambilan foto (belum diunggah ke arsip Google Drive)";
        const vDriveUrl = vData.driveUrl || vData.videoUrl || "";
        const vThumbUrl = vData.thumbnailUrl || vData.photoUrl || "";
        const vPreviewHtml = isVideo
          ? buildVideoPreviewHtml(vData.videoUrl, vDriveUrl, vThumbUrl)
          : vThumbUrl
            ? (() => {
                const fb = getDriveFallbackUrl(vThumbUrl);
                const oa = fb
                  ? `onerror="if(!this.dataset.f){this.dataset.f='1';this.src='${escapeHtml(fb)}';}"`
                  : "";
                return `<div class="photo-preview"><img src="${escapeHtml(vThumbUrl)}" ${oa} alt="Foto Terverifikasi" /></div>`;
              })()
            : "";
        const vDriveLink = vDriveUrl
          ? `<div style="margin-top:10px;"><a href="${escapeHtml(vDriveUrl)}" target="_blank" rel="noopener" style="color:#0f766e; font-weight:700; font-size:13px;">🔗 Buka ${mediaLabel} Asli di Google Drive</a></div>`
          : "";

        resultBox.innerHTML = `
          <div class="result-box result-ok">
            <span class="badge-verified">✓ ASLI • TERVERIFIKASI SISTEM CS-INKES WDH</span>
            <div style="font-size:14px; font-weight:700;">
              ${mediaLabel} dengan kode <span style="font-family:monospace;">${escapeHtml(code)}</span> resmi diambil melalui sistem.
            </div>

            <div class="meta-grid">
              <div class="meta-key">Jenis Media</div>
              <div>${isVideo ? "🎥 Video Live Watermark" : "📷 Foto Watermark"}</div>

              <div class="meta-key">Personil</div>
              <div>${escapeHtml(vData.personName || "-")}</div>

              <div class="meta-key">Tanggal & Jam</div>
              <div>${escapeHtml(vData.dateKey || "-")} • ${escapeHtml(vData.timeStr || "-")} WIB</div>

              <div class="meta-key">Lokasi / Area</div>
              <div>${escapeHtml(vData.area || "-")}</div>

              <div class="meta-key">Status Arsip</div>
              <div>${escapeHtml(statusDesc)}</div>
            </div>
            ${vPreviewHtml}
            ${vDriveLink}
          </div>
        `;
        return;
      }

      resultBox.innerHTML = `
        <div class="result-box result-err">
          <div style="font-weight:800; font-size:15px; margin-bottom:4px;">❌ Kode Tidak Ditemukan / Belum Terdaftar</div>
          <div style="font-size:13px;">
            Kode <b>${escapeHtml(code)}</b> tidak ditemukan pada database laporan Web Monitoring CS-INKES WDH.
            Pastikan penulisan kode sudah benar atau foto/video memang diambil melalui sistem resmi.
          </div>
        </div>
      `;
      return;
    }

    const docData = snap.docs[0].data();
    const videos = Array.isArray(docData.videos) ? docData.videos : [];
    const photos = Array.isArray(docData.photos) ? docData.photos : [];
    const matchedVideo =
      videos.find((v) => String((v && v.verifyCode) || "").toUpperCase() === code) ||
      (isVideoRecord(null, docData) ? videos[0] || null : null);
    const matchedPhoto =
      photos.find((p) => String((p && p.verifyCode) || "").toUpperCase() === code) ||
      photos[0] ||
      { photoUrl: docData.photoUrl || "", driveUrl: docData.driveUrl || "" };

    const isVideo = Boolean(matchedVideo) || isVideoRecord(matchedPhoto, docData);
    const mediaLabel = isVideo ? "Video" : "Foto";
    const resolvedDriveUrl = isVideo
      ? (matchedVideo && (matchedVideo.driveUrl || matchedVideo.videoUrl)) || docData.driveUrl || docData.videoUrl || ""
      : matchedPhoto.driveUrl || docData.driveUrl || "";
    const resolvedVideoUrl = isVideo
      ? (matchedVideo && (matchedVideo.videoUrl || matchedVideo.driveUrl)) || docData.videoUrl || docData.driveUrl || ""
      : "";
    const resolvedThumbUrl = isVideo
      ? (matchedVideo && (matchedVideo.thumbnailUrl || matchedVideo.photoUrl)) || docData.thumbnailUrl || docData.photoUrl || ""
      : matchedPhoto.photoUrl || docData.photoUrl || "";
    const durationText = isVideo ? formatDurationSec(matchedVideo && matchedVideo.durationSec) : "";
    const sizeText = isVideo ? formatFileSize(matchedVideo && matchedVideo.sizeBytes) : "";
    const extraMetaRows = isVideo
      ? `${durationText ? `<div class="meta-key">Durasi</div><div>${escapeHtml(durationText)}</div>` : ""}${sizeText ? `<div class="meta-key">Ukuran File</div><div>${escapeHtml(sizeText)}</div>` : ""}`
      : "";

    let previewHtml = "";
    if (isVideo) {
      previewHtml = buildVideoPreviewHtml(resolvedVideoUrl, resolvedDriveUrl, resolvedThumbUrl);
    } else if (resolvedThumbUrl) {
      const fallbackUrl = getDriveFallbackUrl(resolvedThumbUrl);
      const onerrorAttr = fallbackUrl
        ? `onerror="if(!this.dataset.f){this.dataset.f='1';this.src='${escapeHtml(fallbackUrl)}';}"`
        : "";
      previewHtml = `<div class="photo-preview"><img src="${escapeHtml(resolvedThumbUrl)}" ${onerrorAttr} alt="Foto Terverifikasi" /></div>`;
    }

    const driveLinkHtml = resolvedDriveUrl
      ? `<div style="margin-top:10px;"><a href="${escapeHtml(resolvedDriveUrl)}" target="_blank" rel="noopener" style="color:#0f766e; font-weight:700; font-size:13px;">🔗 Buka ${mediaLabel} Asli di Google Drive</a></div>`
      : "";

    resultBox.innerHTML = `
      <div class="result-box result-ok">
        <span class="badge-verified">✓ ASLI • TERVERIFIKASI WEB MONITORING</span>
        <div style="font-size:14px; font-weight:700;">
          ${mediaLabel} dengan kode <span style="font-family:monospace;">${escapeHtml(code)}</span> resmi tercatat di sistem.
        </div>

        <div class="meta-grid">
          <div class="meta-key">Jenis Media</div>
          <div>${isVideo ? "🎥 Video Live Watermark" : "📷 Foto Watermark"}</div>

          <div class="meta-key">Personil</div>
          <div>${escapeHtml(docData.personName || "-")}</div>

          <div class="meta-key">Tanggal & Jam</div>
          <div>${escapeHtml(docData.dateKey || "-")} • ${escapeHtml(docData.timeStr || "-")} WIB</div>

          <div class="meta-key">Lokasi / Area</div>
          <div>${escapeHtml(docData.area || "-")}</div>

          <div class="meta-key">Sesi Jadwal</div>
          <div>${escapeHtml(docData.sessionLabel || "-")}</div>

          <div class="meta-key">Keterangan</div>
          <div>${escapeHtml(docData.note || "-")}</div>
          ${extraMetaRows}
        </div>

        ${previewHtml}
        ${driveLinkHtml}
      </div>
    `;
  } catch (err) {
    resultBox.innerHTML = `
      <div class="result-box result-err">
        <div style="font-weight:800; font-size:14px;">⚠️ Gagal Memverifikasi</div>
        <div style="font-size:13px; margin-top:4px;">${escapeHtml(err.code || err.message || err)}</div>
      </div>
    `;
  } finally {
    btnCheck.disabled = false;
    btnCheck.textContent = "Cek Keaslian";
  }
}

function handlePickPhotoClick(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const inputEl = document.getElementById("photoCheckInput");
  if (!inputEl) return;
  try {
    inputEl.value = "";
  } catch (_) {}
  if (typeof inputEl.showPicker === "function") {
    try {
      inputEl.showPicker();
      return;
    } catch (_) {}
  }
  inputEl.click();
}

function handlePhotoFileChange(e) {
  const files = e && e.target && e.target.files ? Array.from(e.target.files) : [];
  const file = files[0];
  if (!file) return;
  scanCodeFromUploadedPhoto(file).finally(() => {
    try {
      e.target.value = "";
    } catch (_) {}
  });
}

if (btnPickCheckPhoto) {
  btnPickCheckPhoto.addEventListener("click", handlePickPhotoClick);
}
if (photoCheckInput) {
  photoCheckInput.addEventListener("change", handlePhotoFileChange);
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  verifyPhotoCode(codeInput.value);
});

const initialCode = new URLSearchParams(window.location.search).get("code");
if (initialCode) {
  codeInput.value = initialCode.toUpperCase();
  verifyPhotoCode(initialCode);
}
