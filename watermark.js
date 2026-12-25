/**
 * watermark.js — Triple Template Renderer (Identik untuk FOTO & VIDEO)
 * Versi: v20261225-56 (V56)
 *
 * Pembaruan V56 (v20261225-56):
 *  - Teks Jam, Personil, dan Area diubah ke biru stabilo (#00e5ff) dengan outline gelap tipis.
 *  - Ukuran Jam diperbesar otomatis (auto-fit hingga 104 cU; label zona waktu 0.48x) memenuhi ruang kosong
 *    di baris Waktu tanpa background krem; warna hari/tanggal/tahun tetap (#f8fafc).
 *  - Background krem pada Judul Laporan, Personil, dan Area menjadi 60% tembus pandang (rgba(245, 232, 200, 0.40)).
 *  - Judul Laporan (armor_clean): kombinasi Maroon terang (#c8103c, outline putih) + Krem tegas (#fff4d1, outline emas menyala).
 *  - Kotak Kode Asli tetap putih solid (#ffffff) dengan siku cyan.
 *
 * Pembaruan v20261223-28:
 *  - Sinkronisasi versi & cacheKey v28 dengan update alur Rekam Video non-destruktif
 *    di lapor.html dan pemisahan subfolder Video_Laporan di Code_GAS_Drive.
 *  - Seluruh fitur terkunci v20261223-27 dipertahankan 100% tanpa perubahan visual.
 *
 * Pembaruan v20261223-27:
 *  - Membaca koordinat & alamat kustom dari localStorage
 *    (wdh_wm_custom_coords_v1, wdh_wm_custom_address_v1).
 *  - Menambahkan toggle ON/OFF baris Alamat & Koordinat
 *    (getShowAddress/setShowAddress, getShowCoords/setShowCoords).
 *  - Menampilkan baris 'Koordinat' di kartu watermark (classic & armor)
 *    saat toggle ON dan nilai koordinat terisi.
 *  - Mempertahankan template armor, batas v20261221-12, font v20261221-13.
 *  - Menaikkan cacheKey ke v10.
 *
 * Pembaruan v20261221-10:
 *  - Menambahkan kembali fitur edit teks header manual (getHeaderTitle / setHeaderTitle
 *    serta dukungan meta.headerTitle) dengan default "LAPORAN HARIAN".
 *  - Mempertahankan ukuran teks isi panel yang sudah diperbesar (+30%, cardW 920)
 *    dari v20261221-9 serta menaikkan cacheKey ke v6.
 *
 * Pembaruan v20261221-9:
 *  - Memperbesar teks isi panel timestamp (Waktu, Personil, Alamat, Kode Asli)
 *    sekitar +30% (bodyFont 24.5 → 32.0, codeFont 23.0 → 30.0) beserta
 *    pelebaran panel (cardW 696 → 920) dan jarak baris/label proporsional
 *    di seluruh template (armor_clean, armor, classic).
 *  - Menyatukan codeFont dari computeCardMetrics & menaikkan cacheKey ke v5.
 *
 * Pembaruan v20261221-8:
 *  - Menambah kontrol transparansi latar kartu (panelAlpha) terpisah dari helm
 *    beserta scrim gelap pelindung baca & outline tipis teks keterangan.
 *  - Menaikkan STORAGE_KEY_ALPHA ke v2 agar nilai solid 1.0 lama tidak menimpa
 *    default baru (helmetAlpha: 0.25 = 75% transparan, panelAlpha: 0.72 = 28% transparan).
 *  - Memberi background putih solid (#ffffff) dan teks gelap (#0f172a) pada
 *    kotak Kode Asli untuk seluruh template (armor_clean, armor, classic).
 *
 * Pembaruan v20261221-5:
 *  - Menambahkan template "armor_clean" (tema Iron Man tanpa nama Institut,
 *    tanpa logo InKes/K3, header tunggal "LAPORAN KERJA", serta stamp kanan
 *    atas & tepi kanan tanpa teks "CS-INKES WDH").
 *  - STORAGE_KEY_TPL dinaikkan ke v2 agar "armor_clean" langsung aktif
 *    sebagai default; pengguna tetap bisa beralih ke "armor" / "classic".
 *  - cacheKey offscreen canvas dinaikkan ke v3 dengan menyertakan tplName.
 *
 * Template tersedia:
 *  - "armor_clean" : Armor Polos Iron Man (Header "LAPORAN KERJA")
 *  - "armor"       : Armor Futuristik InKes WDH (Logo InKes + K3)
 *  - "classic"     : Desain lama (Soft Translucent Maroon–Kuning–Biru Muda)
 */
(function (root) {
  "use strict";

  var STORAGE_KEY_TPL = "wdh_wm_template_v2";
  // Dinaikkan ke v2 agar nilai solid 1.0 lama di browser tidak menimpa default baru
  var STORAGE_KEY_ALPHA = "wdh_wm_helmet_alpha_v2";
  var STORAGE_KEY_CUSTOM_BG = "wdh_wm_custom_bg_v1";
  var customBgImg = null;
  var customBgDataUrl = "";
  function loadCustomBgImage(dataUrl) {
    customBgDataUrl = String(dataUrl || "").trim();
    if (!customBgDataUrl) {
      customBgImg = null;
      frameCache.key = "";
      return null;
    }
    var img = new Image();
    img.onload = function () { frameCache.key = ""; };
    img.src = customBgDataUrl;
    customBgImg = img;
    frameCache.key = "";
    return img;
  }
  function getCustomBg() {
    if (!customBgDataUrl) {
      customBgDataUrl = readStorage(STORAGE_KEY_CUSTOM_BG, "");
      if (customBgDataUrl && !customBgImg) loadCustomBgImage(customBgDataUrl);
    }
    return customBgDataUrl;
  }
  function setCustomBg(dataUrl) {
    var clean = String(dataUrl || "").trim();
    writeStorage(STORAGE_KEY_CUSTOM_BG, clean);
    loadCustomBgImage(clean);
    return clean;
  }
  var STORAGE_KEY_PANEL_ALPHA = "wdh_wm_panel_alpha_v1";
  // Dinaikkan ke v2 agar skala lama (1.47) di localStorage tidak menimpa ukuran baru
  var STORAGE_KEY_SCALE = "wdh_wm_card_scale_v2";
  var STORAGE_KEY_HEADER = "wdh_wm_header_title_v1";

  var DEFAULT_ADDRESS =
    "Jl. Pajajaran No.1, Pamulang Bar., Kec. Pamulang, Kota Tangerang Selatan, Banten 15417";

  var DEFAULT_CONFIG = {
    template: "armor_clean", // "armor_clean" | "armor" | "classic"
    cardScale: 1.00,         // 1.00x = lebar ~85.2% di potret 9:16
    stampScale: 1.24,        // skala stempel kanan atas
    vertScale: 1.12,         // skala teks vertikal tepi kanan
    maxLandscapeRatio: 0.44,
    helmetAlpha: 0.25,       // opasitas helm (0.25 = 75% transparan)
    panelAlpha: 0.72,        // opasitas latar kartu (0.72 = 28% transparan)
    headerTitle: "LAPORAN HARIAN",
  };

  var STABILO_BLUE = "#00e5ff";
  var CREAM_PILL_BG = "rgba(245, 232, 200, 0.40)"; // 60% tembus pandang (opasitas 40%)

  var TEMPLATES = {
    classic: {
      id: "classic",
      label: "Lama (Soft Maroon–Biru)",
      headerMaroon: "rgba(128, 0, 32, 0.72)",
      headerMaroonEnd: "rgba(96, 12, 36, 0.66)",
      yellowLine: "rgba(253, 224, 71, 0.78)",
      yellowLineSoft: "rgba(253, 224, 71, 0.55)",
      bodyLightBlue: "rgba(186, 230, 253, 0.56)",
      bodyTintBottom: "rgba(224, 242, 254, 0.48)",
      solidWhite: "#ffffff",
      pillWhite: "#ffffff",
      bodyText: "#0f172a",
      rowDivider: "rgba(15, 23, 42, 0.10)",
    },
    armor: {
      id: "armor",
      label: "Armor InKes WDH",
      goldOuter: "#facc15",
      goldMid: "#d97706",
      goldDeep: "#92400e",
      goldGlow: "rgba(251, 191, 36, 0.70)",
      armorRedLight: "rgba(176, 24, 34, 0.92)",
      armorRedDark: "rgba(92, 12, 22, 0.90)",
      bodyBgTop: "rgba(104, 18, 26, 0.82)",
      bodyBgBottom: "rgba(56, 9, 15, 0.87)",
      cyan: "#38bdf8",
      cyanBright: "#7dd3fc",
      cyanGlow: "rgba(56, 189, 248, 0.80)",
      labelGold: "#fcd34d",
      valueWhite: "#ffffff",
      codeBoxBg: "#ffffff",
      codeText: "#0f172a",
      divider: "rgba(251, 191, 36, 0.42)",
    },
    armor_clean: {
      id: "armor_clean",
      label: "Armor Polos (Header Editable)",
      cleanHeader: true,
      goldOuter: "#facc15",
      goldMid: "#d97706",
      goldDeep: "#92400e",
      goldGlow: "rgba(251, 191, 36, 0.70)",
      armorRedLight: "rgba(176, 24, 34, 0.92)",
      armorRedDark: "rgba(92, 12, 22, 0.90)",
      bodyBgTop: "rgba(104, 18, 26, 0.82)",
      bodyBgBottom: "rgba(56, 9, 15, 0.87)",
      cyan: "#38bdf8",
      cyanBright: "#7dd3fc",
      cyanGlow: "rgba(56, 189, 248, 0.80)",
      labelGold: "#fcd34d",
      valueWhite: "#ffffff",
      codeBoxBg: "#ffffff",
      codeText: "#0f172a",
      divider: "rgba(251, 191, 36, 0.42)",
    },
  };

  var DEFAULT_LOGO_PATHS = {
    inkes: [
      "./logo-INKES.webp",
      "./logo-INKES.png",
      "./logo-INKES.jpg",
      "./notif-icon.png",
      "./logo-inkes.webp",
      "./logo-inkes.png",
    ],
    k3: [
      "./logo-K3.png",
      "./logo-K3.webp",
      "./logo-K3.jpg",
      "./logo-k3.png",
      "./logo-k3.webp",
    ],
    // Unggah file transparan (no-BG) ke root repo dengan salah satu nama di bawah
    helmet: [
      "./ironman-head.webp",
      "./ironman-helmet.webp",
      "./helmet-ironman.webp",
      "./kepala-ironman.webp",
      "./ironman-head.png",
      "./ironman-helmet.png",
    ],
  };

  // Cache offscreen canvas agar perekaman video HP tetap ringan
  var frameCache = { key: "", canvas: null, pad: 0 };

  function isArmorTemplate(name) {
    return name === "armor" || name === "armor_clean";
  }

  function readStorage(key, fallback) {
    try {
      var val = root.localStorage ? root.localStorage.getItem(key) : null;
      return val !== null && val !== "" ? val : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeStorage(key, val) {
    try {
      if (root.localStorage) root.localStorage.setItem(key, String(val));
    } catch (_) {}
  }

  function getTemplate() {
    var saved = readStorage(STORAGE_KEY_TPL, DEFAULT_CONFIG.template);
    return TEMPLATES[saved] ? saved : DEFAULT_CONFIG.template;
  }

  function setTemplate(name) {
    if (!TEMPLATES[name]) return getTemplate();
    writeStorage(STORAGE_KEY_TPL, name);
    frameCache.key = "";
    return name;
  }

  function getHelmetAlpha() {
    var raw = parseFloat(readStorage(STORAGE_KEY_ALPHA, DEFAULT_CONFIG.helmetAlpha));
    if (isNaN(raw)) return DEFAULT_CONFIG.helmetAlpha;
    return Math.max(0, Math.min(1, raw));
  }

  function setHelmetAlpha(alpha) {
    var num = parseFloat(alpha);
    if (isNaN(num)) return getHelmetAlpha();
    var clamped = Math.max(0, Math.min(1, num));
    writeStorage(STORAGE_KEY_ALPHA, clamped);
    frameCache.key = "";
    return clamped;
  }

  function rgbaStr(r, g, b, a) {
    var clamped = Math.max(0, Math.min(1, a));
    return "rgba(" + r + ", " + g + ", " + b + ", " + clamped.toFixed(2) + ")";
  }

  function getPanelAlpha() {
    var raw = parseFloat(readStorage(STORAGE_KEY_PANEL_ALPHA, DEFAULT_CONFIG.panelAlpha));
    if (isNaN(raw)) return DEFAULT_CONFIG.panelAlpha;
    return Math.max(0, Math.min(1, raw));
  }

  function setPanelAlpha(alpha) {
    var num = parseFloat(alpha);
    if (isNaN(num)) return getPanelAlpha();
    var clamped = Math.max(0, Math.min(1, num));
    writeStorage(STORAGE_KEY_PANEL_ALPHA, clamped);
    frameCache.key = "";
    return clamped;
  }

  function getCardScale() {
    var raw = parseFloat(readStorage(STORAGE_KEY_SCALE, DEFAULT_CONFIG.cardScale));
    if (isNaN(raw)) return DEFAULT_CONFIG.cardScale;
    return Math.max(0.75, Math.min(1.45, raw));
  }

  function setCardScale(scale) {
    var num = parseFloat(scale);
    if (isNaN(num)) return getCardScale();
    var clamped = Math.max(0.75, Math.min(1.45, num));
    writeStorage(STORAGE_KEY_SCALE, clamped);
    frameCache.key = "";
    return clamped;
  }

  function getHeaderTitle() {
    var saved = readStorage(STORAGE_KEY_HEADER, DEFAULT_CONFIG.headerTitle);
    var clean = String(saved == null ? "" : saved).trim();
    return clean || DEFAULT_CONFIG.headerTitle;
  }

  function setHeaderTitle(title) {
    var clean = String(title == null ? "" : title).trim() || DEFAULT_CONFIG.headerTitle;
    writeStorage(STORAGE_KEY_HEADER, clean);
    frameCache.key = "";
    return clean;
  }

  var STORAGE_KEY_SHOW_ADDR = "wdh_wm_show_address_v1";
  var STORAGE_KEY_SHOW_COORDS = "wdh_wm_show_coords_v1";
  var STORAGE_KEY_CUSTOM_ADDR = "wdh_wm_custom_address_v1";
  var STORAGE_KEY_CUSTOM_COORDS = "wdh_wm_custom_coords_v1";

  function getShowAddress() {
    var saved = readStorage(STORAGE_KEY_SHOW_ADDR, "1");
    return String(saved) !== "0" && String(saved) !== "false";
  }

  function setShowAddress(val) {
    var on = !!val;
    writeStorage(STORAGE_KEY_SHOW_ADDR, on ? "1" : "0");
    frameCache.key = "";
    return on;
  }

  function getShowCoords() {
    var saved = readStorage(STORAGE_KEY_SHOW_COORDS, "1");
    return String(saved) !== "0" && String(saved) !== "false";
  }

  function setShowCoords(val) {
    var on = !!val;
    writeStorage(STORAGE_KEY_SHOW_COORDS, on ? "1" : "0");
    frameCache.key = "";
    return on;
  }

  function getCustomAddress() {
    var saved = readStorage(STORAGE_KEY_CUSTOM_ADDR, "");
    return String(saved == null ? "" : saved).trim();
  }

  function setCustomAddress(addr) {
    var clean = String(addr == null ? "" : addr).trim();
    writeStorage(STORAGE_KEY_CUSTOM_ADDR, clean);
    frameCache.key = "";
    return clean;
  }

  function getCustomCoords() {
    var saved = readStorage(STORAGE_KEY_CUSTOM_COORDS, "");
    return String(saved == null ? "" : saved).trim();
  }

  function setCustomCoords(coords) {
    var clean = String(coords == null ? "" : coords).trim();
    writeStorage(STORAGE_KEY_CUSTOM_COORDS, clean);
    frameCache.key = "";
    return clean;
  }


  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawChamferRect(ctx, x, y, w, h, cut) {
    ctx.beginPath();
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + cut);
    ctx.lineTo(x + w, y + h - cut);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x + cut, y + h);
    ctx.lineTo(x, y + h - cut);
    ctx.lineTo(x, y + cut);
    ctx.closePath();
  }

  function wrapTextLines(ctx, text, maxWidth) {
    var clean = String(text == null ? "" : text).trim();
    if (!clean) return ["-"];
    var words = clean.split(/\s+/);
    var lines = [];
    var line = "";
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines.length ? lines : ["-"];
  }

  function drawCircleLogo(ctx, img, cx, cy, r, opts) {
    opts = opts || {};
    var padRatio = typeof opts.padRatio === "number" ? opts.padRatio : 0.11;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.fill();
    if (opts.ringColor) {
      ctx.strokeStyle = opts.ringColor;
      ctx.lineWidth = opts.ringWidth || 1.8;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    if (img && img.complete && img.naturalWidth > 0) {
      var pad = r * padRatio;
      var box = (r - pad) * 2;
      var ratio = Math.min(box / img.naturalWidth, box / img.naturalHeight);
      var dw = img.naturalWidth * ratio;
      var dh = img.naturalHeight * ratio;
      ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    } else if (opts.fallbackText) {
      ctx.fillStyle = opts.fallbackColor || "#800020";
      ctx.font = "800 " + Math.max(8, r * 0.46) + "px system-ui, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(opts.fallbackText, cx, cy);
    }
    ctx.restore();
  }

  function drawHudRing(ctx, cx, cy, outerR, cU, theme) {
    ctx.save();
    ctx.translate(cx, cy);

    // Glow lembut cincin luar
    ctx.shadowColor = theme.cyanGlow;
    ctx.shadowBlur = 10 * cU;
    ctx.strokeStyle = theme.cyanBright;
    ctx.lineWidth = 2.6 * cU;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();

    // Segmen busur cyan
    ctx.shadowBlur = 5 * cU;
    ctx.lineWidth = 3.5 * cU;
    var segs = 6;
    var step = (Math.PI * 2) / segs;
    for (var i = 0; i < segs; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, outerR - 5.8 * cU, i * step + 0.14, (i + 1) * step - 0.14);
      ctx.strokeStyle = i % 2 === 0 ? theme.cyan : theme.cyanBright;
      ctx.stroke();
    }

    // Ring tipis dalam
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(0, 0, outerR - 11.0 * cU, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(186, 230, 253, 0.58)";
    ctx.lineWidth = 1.4 * cU;
    ctx.stroke();

    ctx.restore();
  }

  // Fallback vektor helm armor merah–emas bermata cyan (otomatis terganti jika file WebP diunggah)
  function drawArmorHelmetFallback(ctx, cx, cy, targetH, alpha, theme) {
    if (alpha <= 0) return;
    var s = targetH / 260;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.globalAlpha = Math.min(1, alpha * 1.35);

    ctx.save();
    var flare = ctx.createRadialGradient(84, -8, 6, 84, -8, 72);
    flare.addColorStop(0, "rgba(125, 211, 252, 0.45)");
    flare.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(84, -8, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(0, -124);
    ctx.bezierCurveTo(58, -124, 92, -88, 92, -24);
    ctx.lineTo(96, 18);
    ctx.lineTo(84, 62);
    ctx.lineTo(54, 106);
    ctx.lineTo(26, 122);
    ctx.lineTo(-26, 122);
    ctx.lineTo(-54, 106);
    ctx.lineTo(-84, 62);
    ctx.lineTo(-96, 18);
    ctx.lineTo(-92, -24);
    ctx.bezierCurveTo(-92, -88, -58, -124, 0, -124);
    ctx.closePath();

    var domeGrad = ctx.createLinearGradient(-90, -120, 90, 110);
    domeGrad.addColorStop(0, "#dc2626");
    domeGrad.addColorStop(0.45, "#991b1b");
    domeGrad.addColorStop(1, "#450a0a");
    ctx.fillStyle = domeGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(253, 224, 71, 0.55)";
    ctx.stroke();

    ctx.strokeStyle = "rgba(20, 4, 6, 0.55)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-88, -18);
    ctx.lineTo(-76, 36);
    ctx.lineTo(-56, 78);
    ctx.moveTo(88, -18);
    ctx.lineTo(76, 36);
    ctx.lineTo(56, 78);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-42, -96);
    ctx.lineTo(-16, -96);
    ctx.lineTo(-12, -80);
    ctx.lineTo(12, -80);
    ctx.lineTo(16, -96);
    ctx.lineTo(42, -96);
    ctx.lineTo(66, -54);
    ctx.lineTo(68, -6);
    ctx.lineTo(56, 46);
    ctx.lineTo(36, 98);
    ctx.lineTo(20, 108);
    ctx.lineTo(-20, 108);
    ctx.lineTo(-36, 98);
    ctx.lineTo(-56, 46);
    ctx.lineTo(-68, -6);
    ctx.lineTo(-66, -54);
    ctx.closePath();

    var faceGrad = ctx.createLinearGradient(-64, -90, 64, 105);
    faceGrad.addColorStop(0, "#fde047");
    faceGrad.addColorStop(0.5, "#d97706");
    faceGrad.addColorStop(1, "#92400e");
    ctx.fillStyle = faceGrad;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "rgba(255, 251, 235, 0.60)";
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-66, -34);
    ctx.lineTo(-18, -22);
    ctx.lineTo(18, -22);
    ctx.lineTo(66, -34);
    ctx.strokeStyle = "rgba(69, 10, 10, 0.62)";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = "rgba(127, 29, 29, 0.70)";
    ctx.beginPath();
    ctx.moveTo(-68, 6);
    ctx.lineTo(-42, 22);
    ctx.lineTo(-40, 56);
    ctx.lineTo(-56, 44);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(68, 6);
    ctx.lineTo(42, 22);
    ctx.lineTo(40, 56);
    ctx.lineTo(56, 44);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(69, 10, 10, 0.72)";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-42, 68);
    ctx.lineTo(-18, 62);
    ctx.lineTo(18, 62);
    ctx.lineTo(42, 68);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-24, 72);
    ctx.lineTo(24, 72);
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = "rgba(28, 6, 8, 0.85)";
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = theme.cyanGlow;
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#e0f2fe";
    ctx.beginPath();
    ctx.moveTo(-54, -22);
    ctx.lineTo(-14, -14);
    ctx.lineTo(-16, -2);
    ctx.lineTo(-50, -8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(54, -22);
    ctx.lineTo(14, -14);
    ctx.lineTo(16, -2);
    ctx.lineTo(50, -8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function loadImageOnce(src) {
    return new Promise(function (resolve) {
      if (!src) return resolve(null);
      var img = new Image();
      img.decoding = "async";
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  function loadFirstLogo(candidates) {
    var list = Array.isArray(candidates) ? candidates : [candidates];
    var idx = 0;
    function next() {
      if (idx >= list.length) return Promise.resolve(null);
      return loadImageOnce(list[idx++]).then(function (img) {
        return img && img.naturalWidth > 0 ? img : next();
      });
    }
    return next();
  }

  function loadLogos(paths) {
    var p = Object.assign({}, DEFAULT_LOGO_PATHS, paths || {});
    return Promise.all([
      loadFirstLogo(p.inkes),
      loadFirstLogo(p.k3),
      loadFirstLogo(p.helmet),
    ]).then(function (res) {
      return {
        inkes: res[0],
        k3: res[1],
        helmet: res[2],
        csInkes: null,
      };
    });
  }

  function getJakartaParts(date) {
    var d = date instanceof Date ? date : new Date();
    var fmt = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    var parts = fmt.formatToParts(d);
    var map = {};
    for (var i = 0; i < parts.length; i++) map[parts[i].type] = parts[i].value;
    var ymd = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d).split("-");
    var hour = map.hour === "24" ? "00" : map.hour;

    return {
      weekday: map.weekday,
      day: ymd[2],
      monthNum: ymd[1],
      monthName: map.month,
      year: ymd[0],
      hour: hour,
      minute: map.minute,
      second: map.second,
      dateKey: ymd[0] + "-" + ymd[1] + "-" + ymd[2],
      compactDate: ymd[0] + ymd[1] + ymd[2],
      monthFolder: map.month + " " + ymd[0],
      dateFolder: map.weekday + ", " + ymd[2] + "-" + ymd[1] + "-" + ymd[0],
      timeHm: hour + ":" + map.minute,
      timeHms: hour + ":" + map.minute + ":" + map.second,
      fileTime: hour + "-" + map.minute,
      waktuPhoto: map.weekday + ", " + ymd[2] + " " + map.month + " " + ymd[0] + " " + hour + ":" + map.minute + " WIB",
      waktuVideo: map.weekday + ", " + ymd[2] + " " + map.month + " " + ymd[0] + " " + hour + ":" + map.minute + ":" + map.second + " WIB",
    };
  }

  function formatWaktuWib(date, includeSeconds) {
    var p = getJakartaParts(date);
    return includeSeconds ? p.waktuVideo : p.waktuPhoto;
  }

  function generateVerifyCode(date) {
    var p = getJakartaParts(date);
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var suffix = "";
    if (root.crypto && root.crypto.getRandomValues) {
      var buf = new Uint8Array(6);
      root.crypto.getRandomValues(buf);
      for (var i = 0; i < 6; i++) suffix += alphabet.charAt(buf[i] % alphabet.length);
    } else {
      for (var j = 0; j < 6; j++) suffix += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    }
    return "WDH-" + p.compactDate + "-" + suffix;
  }

  function drawMediaCover(ctx, media, destW, destH, mirrorX) {
    var srcW = media.videoWidth || media.naturalWidth || media.width || 0;
    var srcH = media.videoHeight || media.naturalHeight || media.height || 0;
    if (!srcW || !srcH) return;
    var srcRatio = srcW / srcH;
    var destRatio = destW / destH;
    var sx = 0, sy = 0, sw = srcW, sh = srcH;
    if (srcRatio > destRatio) {
      sw = srcH * destRatio;
      sx = (srcW - sw) / 2;
    } else {
      sh = srcW / destRatio;
      sy = (srcH - sh) / 2;
    }
    ctx.save();
    if (mirrorX) {
      ctx.translate(destW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(media, sx, sy, sw, sh, 0, 0, destW, destH);
    ctx.restore();
  }

  function drawMediaFit(ctx, media, destW, destH, mirrorX, opts) {
    var srcW = media.videoWidth || media.naturalWidth || media.width || 0;
    var srcH = media.videoHeight || media.naturalHeight || media.height || 0;
    if (!srcW || !srcH) return;
    var cfg = opts || {};
    var bgTop = cfg.bgTop || "#0b1324";
    var bgBottom = cfg.bgBottom || "#020617";
    var blurPx = typeof cfg.blurPx === "number" ? cfg.blurPx : 18;
    var dimAlpha = typeof cfg.dimAlpha === "number" ? cfg.dimAlpha : 0.35;

    ctx.save();
    var grad = ctx.createLinearGradient(0, 0, 0, destH);
    grad.addColorStop(0, bgTop);
    grad.addColorStop(1, bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, destW, destH);

    // Latar blur proporsional (cover) agar tidak ada bar hitam kosong
    var srcRatio = srcW / srcH;
    var destRatio = destW / destH;
    var sx = 0, sy = 0, sw = srcW, sh = srcH;
    if (srcRatio > destRatio) {
      sw = srcH * destRatio;
      sx = (srcW - sw) / 2;
    } else {
      sh = srcW / destRatio;
      sy = (srcH - sh) / 2;
    }
    ctx.save();
    if (mirrorX) {
      ctx.translate(destW, 0);
      ctx.scale(-1, 1);
    }
    if (blurPx > 0 && "filter" in ctx) {
      try { ctx.filter = "blur(" + blurPx + "px) saturate(1.1)"; } catch (e) {}
    }
    var pad = Math.max(12, blurPx * 2);
    ctx.drawImage(media, sx, sy, sw, sh, -pad, -pad, destW + pad * 2, destH + pad * 2);
    ctx.restore();

    if (dimAlpha > 0) {
      ctx.fillStyle = "rgba(2, 6, 23, " + dimAlpha + ")";
      ctx.fillRect(0, 0, destW, destH);
    }

    // Frame utama fit penuh (contain) agar tidak terpotong/zoom
    var scale = Math.min(destW / srcW, destH / srcH);
    var drawW = srcW * scale;
    var drawH = srcH * scale;
    var dx = (destW - drawW) / 2;
    var dy = (destH - drawH) / 2;

    if (mirrorX) {
      ctx.translate(destW, 0);
      ctx.scale(-1, 1);
      dx = destW - dx - drawW;
    }
    ctx.drawImage(media, 0, 0, srcW, srcH, dx, dy, drawW, drawH);
    ctx.restore();
  }

  // =========================================================================
  // STAMP KANAN ATAS & TEKS VERTIKAL TEPI KANAN
  // =========================================================================
  function drawCornerAndEdge(ctx, width, height, u, kodeAsli, tplName) {
    var isArmor = isArmorTemplate(tplName);
    var isClean = tplName === "armor_clean";
    var sU = u * DEFAULT_CONFIG.stampScale;
    var vU = u * DEFAULT_CONFIG.vertScale;

    // 1) Stempel kanan atas
    var trRight = width - 22 * u;
    var trLine1Y = 26 * sU;
    var trLine2Y = isClean ? 24 * sU : trLine1Y + 23 * sU;
    var line1Font = "800 " + 28 * sU + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';
    var line2Font = "700 " + 13.5 * sU + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';

    ctx.save();
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0, 0, 0, 0.80)";
    ctx.shadowBlur = 7 * u;
    ctx.shadowOffsetY = 2 * u;

    if (!isClean) {
      ctx.font = line1Font;
      var wdhW = ctx.measureText("WDH").width;
      ctx.fillStyle = "#ffffff";
      ctx.fillText("WDH", trRight, trLine1Y);
      ctx.fillStyle = isArmor ? "#facc15" : "#fde047";
      ctx.fillText("CS-INKES ", trRight - wdhW, trLine1Y);
    }

    ctx.font = line2Font;
    var subText = isArmor ? "100% ASLI • TERVERIFIKASI SISTEM" : "100% Asli • Terverifikasi Sistem";
    var subW = ctx.measureText(subText).width;
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.fillText(subText, trRight, trLine2Y);

    if (isArmor) {
      var barY = trLine2Y + 13 * sU;
      var barLeft = trRight - subW - 14 * sU;
      ctx.shadowColor = TEMPLATES.armor.cyanGlow;
      ctx.shadowBlur = 7 * u;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = TEMPLATES.armor.cyanBright;
      ctx.lineWidth = 2.0 * u;
      ctx.beginPath();
      ctx.moveTo(barLeft - 8 * sU, barY - 6 * sU);
      ctx.lineTo(barLeft, barY);
      ctx.lineTo(trRight, barY);
      ctx.lineTo(trRight + 8 * sU, barY - 6 * sU);
      ctx.stroke();
    }
    ctx.restore();

    var trBottomY = trLine2Y + 22 * sU;

    // 2) Teks vertikal tepi kanan
    var vertText = isClean
      ? kodeAsli + "  •  100% ASLI"
      : isArmor
        ? kodeAsli + "  •  CS-INKES WDH 100% ASLI"
        : kodeAsli + "  •  CS-INKES WDH 100% Asli";
    var vertFont = "700 " + 15.5 * vU + "px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.save();
    ctx.font = vertFont;
    var textLen = ctx.measureText(vertText).width;
    var vertHalf = textLen / 2;
    var centerY = height * 0.42;
    var minY = trBottomY + 26 * u + vertHalf;
    var maxY = height - 48 * u - vertHalf;
    if (minY <= maxY) centerY = Math.max(minY, Math.min(maxY, centerY));

    var edgeX = width - 22 * u;

    if (isArmor) {
      var railTop = centerY - vertHalf - 22 * u;
      var railBot = centerY + vertHalf + 22 * u;
      ctx.save();
      ctx.strokeStyle = TEMPLATES.armor.cyan;
      ctx.shadowColor = TEMPLATES.armor.cyanGlow;
      ctx.shadowBlur = 6 * u;
      ctx.lineWidth = 1.6 * u;
      ctx.beginPath();
      ctx.moveTo(edgeX - 15 * vU, railTop);
      ctx.lineTo(edgeX + 9 * vU, railTop + 14 * u);
      ctx.lineTo(edgeX + 9 * vU, railBot - 14 * u);
      ctx.lineTo(edgeX - 15 * vU, railBot);
      ctx.stroke();
      ctx.restore();
    }

    ctx.translate(edgeX, centerY);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = vertFont;
    ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
    ctx.shadowBlur = 6 * u;
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.fillText(vertText, 0, 0);
    ctx.restore();
  }

  // =========================================================================
  // UKURAN KARTU: LEBAR TETAP (920 u = ~85.2% potret 9:16, teks isi +30%)
  // armor_clean memakai header ramping 112 u (~524 u total tinggi kartu)
  // =========================================================================
  function computeCardMetrics(ctx, width, height, u, meta, tplName) {
    var isClean = tplName === "armor_clean";
    var baseScale = getCardScale();
    var isWideOrSquare = width >= height * 0.95;
    var estBaseCardH = (isClean ? 524 : 558) * u;
    var effScale = isWideOrSquare
      ? Math.min(baseScale, (height * DEFAULT_CONFIG.maxLandscapeRatio) / estBaseCardH)
      : baseScale;

    var cU = u * effScale;
    var maxCardW = width - 64 * u;
    var cardW = Math.min(960 * cU, maxCardW);

    var headerH = (isClean ? 112 : 146) * cU;
    var padX = 24 * cU;
    var padTop = 30 * cU;
    var padBottom = 30 * cU;
    var lineH = 62 * cU;
    var rowGap = 16 * cU;
    var codePillH = 74 * cU;
    var labelW = 192 * cU;
    var colonX = padX + labelW;
    var valX = colonX + 20 * cU;
    var valMaxW = Math.max(240 * cU, cardW - valX - padX - 16 * cU);

    var bodyFont = "800 " + 46 * cU + 'px "Roboto Condensed", "Arial Narrow", "DIN Alternate", "Roboto", sans-serif';
    var subMetaFont = "800 " + 42 * cU + 'px "Roboto Condensed", "Arial Narrow", "Roboto", sans-serif';
    var labelFont = "800 " + 40 * cU + 'px "Roboto Condensed", "Arial Narrow", "Roboto", sans-serif';
    var codeFont = "800 " + 32.0 * cU + 'px "Roboto Condensed", "Arial Narrow", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

    var rawWaktu = String(meta.waktuText || "").trim();
    var timeMatch = rawWaktu.match(/(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s*(?:WIB|WITA|WIT))?)/i);
    var clockText = timeMatch ? timeMatch[1].replace(/\./g, ":") : rawWaktu;
    var datePartText = timeMatch ? rawWaktu.replace(timeMatch[0], "").replace(/^[\s,•\-|]+|[\s,•\-|]+$/g, "") : "";
    if (!datePartText && timeMatch) datePartText = rawWaktu;

    var splitClk = clockText.match(/^(\d{1,2}:\d{2}(?::\d{2})?)\s*(WIB|WITA|WIT)?$/i);
    var clockMainText = splitClk ? splitClk[1] : clockText;
    var clockTzText = (splitClk && splitClk[2]) ? splitClk[2].toUpperCase() : "";

    var waktuValMaxW = Math.max(240 * cU, cardW - valX - 8 * cU);
    var dateGap = 14 * cU;
    var clockTzGap = 8 * cU;
    var clockFontFamily = '"Roboto Condensed", "DIN Alternate", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    var clockSize = 104 * cU;
    var clockTzSize = Math.round(clockSize * 0.48);
    var clockMainFont = "900 " + clockSize + "px " + clockFontFamily;
    var clockTzFont = "900 " + clockTzSize + "px " + clockFontFamily;
    var clockWidth = 0;
    var clockMainWidth = 0;
    var waktuLines = [];

    // V56: Auto-fit ukuran jam terbesar yang tetap menjaga tanggal <= 2 baris rapi
    while (clockSize >= 68 * cU) {
      clockTzSize = Math.round(clockSize * 0.48);
      clockMainFont = "900 " + clockSize + "px " + clockFontFamily;
      clockTzFont = "900 " + clockTzSize + "px " + clockFontFamily;

      ctx.font = clockMainFont;
      clockMainWidth = ctx.measureText(clockMainText).width;
      var tzW = 0;
      if (clockTzText) {
        ctx.font = clockTzFont;
        tzW = clockTzGap + ctx.measureText(clockTzText).width;
      }
      clockWidth = clockMainWidth + tzW;

      var dateAvailW = Math.max(120 * cU, waktuValMaxW - clockWidth - dateGap);
      ctx.font = subMetaFont;
      waktuLines = datePartText
        ? wrapTextLines(ctx, datePartText, dateAvailW)
        : wrapTextLines(ctx, rawWaktu, waktuValMaxW);

      var allFit = true;
      for (var wi = 0; wi < waktuLines.length; wi++) {
        if (ctx.measureText(waktuLines[wi]).width > dateAvailW + 1) {
          allFit = false;
          break;
        }
      }
      if (!datePartText || (waktuLines.length <= 2 && allFit)) break;
      clockSize -= 2 * cU;
    }
    var clockFont = clockMainFont;

    var rawPersonil = String(meta.personilText || "").trim();
    var personilParts = rawPersonil.split("•");
    var cleanPersonil = personilParts[0].trim();
    var fallbackArea = personilParts.length > 1 ? personilParts.slice(1).join("•").trim() : "";
    var areaText = (meta.areaText || readStorage("wdh_wm_custom_area_v1", "") || fallbackArea || "").trim();
    meta.personilText = cleanPersonil || rawPersonil;

    ctx.font = bodyFont;
    var personilLines = wrapTextLines(ctx, meta.personilText, valMaxW);
    var areaLines = areaText ? wrapTextLines(ctx, areaText, valMaxW) : [];

    var rawAlamat = String(meta.alamatText || "").trim();
    var compactAlamat = rawAlamat
      .replace(/,\s*Indonesia$/i, "")
      .replace(/,\s*15417/i, "")
      .replace(/,\s*Pamulang Barat/i, "")
      .replace(/,\s*Kota Tangerang Selatan/i, " • Tangsel")
      .replace(/,\s*Tangerang Selatan/i, " • Tangsel");
    ctx.font = subMetaFont;
    function fitLinesStrict(linesArr, maxLines) {
      var out = [];
      var lim = Math.min(linesArr.length, maxLines);
      for (var li = 0; li < lim; li++) {
        var s = String(linesArr[li] || "").trim();
        while (s.length > 4 && ctx.measureText(s).width > valMaxW) {
          s = s.slice(0, -1).trim();
        }
        if (li === lim - 1 && linesArr.length > maxLines && !s.endsWith("…")) {
          s = s.slice(0, -1) + "…";
        }
        out.push(s);
      }
      return out;
    }
    var alamatLines = (meta.showAddress && compactAlamat) ? fitLinesStrict(wrapTextLines(ctx, compactAlamat, valMaxW), 2) : [];
    var coordsLines = (meta.showCoords && meta.coordsText) ? fitLinesStrict(wrapTextLines(ctx, meta.coordsText, valMaxW), 1) : [];

    var dateLineH = 48 * cU;
    var clockRowH = Math.max(lineH * 1.24, clockSize * 0.96, waktuLines.length * dateLineH + 14 * cU);
    var subRowH = Math.max(lineH * 0.84, 46 * cU);
    var bodyH =
      padTop +
      clockRowH +
      rowGap * 1.55 +
      personilLines.length * lineH +
      (areaLines.length ? (rowGap + areaLines.length * lineH) : 0) +
      (alamatLines.length ? (rowGap * 0.75 + alamatLines.length * subRowH) : 0) +
      (coordsLines.length ? (rowGap * 0.75 + coordsLines.length * subRowH) : 0) +
      rowGap +
      codePillH +
      padBottom;

    var cardH = headerH + bodyH;
    var cardX = 16 * u;
    var cardY = Math.max(16 * u, height - cardH - 18 * u);

    return {
      cU: cU,
      cardX: cardX,
      cardY: cardY,
      cardW: cardW,
      cardH: cardH,
      headerH: headerH,
      bodyY: cardY + headerH,
      bodyH: bodyH,
      padX: padX,
      padTop: padTop,
      padBottom: padBottom,
      lineH: lineH,
      dateLineH: dateLineH,
      rowGap: rowGap,
      codePillH: codePillH,
      colonX: colonX,
      valX: valX,
      valMaxW: valMaxW,
      bodyFont: bodyFont,
      clockFont: clockFont,
      clockMainFont: clockMainFont,
      clockTzFont: clockTzFont,
      clockSize: clockSize,
      clockTzSize: clockTzSize,
      clockTzGap: clockTzGap,
      clockMainWidth: clockMainWidth,
      clockWidth: clockWidth,
      dateGap: dateGap,
      subMetaFont: subMetaFont,
      labelFont: labelFont,
      codeFont: codeFont,
      clockText: clockText,
      clockMainText: clockMainText,
      clockTzText: clockTzText,
      clockRowH: clockRowH,
      subRowH: subRowH,
      waktuLines: waktuLines,
      personilLines: personilLines,
      areaLines: areaLines,
      alamatLines: alamatLines,
      coordsLines: coordsLines,
    };
  }

  // =========================================================================
  // TEMPLATE LAMA: CLASSIC (Soft Translucent Maroon–Kuning–Biru Muda)
  // =========================================================================
  function drawClassicCard(ctx, m, meta, logos) {
    var t = TEMPLATES.classic;
    var cU = m.cU;
    var radius = 22 * cU;

    ctx.save();
    ctx.shadowColor = "rgba(15, 23, 42, 0.28)";
    ctx.shadowBlur = 18 * cU;
    ctx.shadowOffsetY = 6 * cU;
    drawRoundedRect(ctx, m.cardX, m.cardY, m.cardW, m.cardH, radius);
    ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, m.cardX, m.cardY, m.cardW, m.cardH, radius);
    ctx.clip();

    var hdrGrad = ctx.createLinearGradient(m.cardX, m.cardY, m.cardX + m.cardW, m.bodyY);
    hdrGrad.addColorStop(0, t.headerMaroon);
    hdrGrad.addColorStop(1, t.headerMaroonEnd);
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(m.cardX, m.cardY, m.cardW, m.headerH);

    var bodyGrad = ctx.createLinearGradient(m.cardX, m.bodyY, m.cardX, m.bodyY + m.bodyH);
    bodyGrad.addColorStop(0, t.bodyLightBlue);
    bodyGrad.addColorStop(1, t.bodyTintBottom);
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(m.cardX, m.bodyY, m.cardW, m.bodyH);

    ctx.fillStyle = t.yellowLine;
    ctx.fillRect(m.cardX, m.bodyY - 1.5 * cU, m.cardW, 3.0 * cU);
    ctx.restore();

    drawRoundedRect(ctx, m.cardX, m.cardY, m.cardW, m.cardH, radius);
    ctx.strokeStyle = t.yellowLine;
    ctx.lineWidth = 2.6 * cU;
    ctx.stroke();

    var logoR = 45 * cU;
    drawCircleLogo(ctx, logos.inkes, m.cardX + 68 * cU, m.cardY + m.headerH / 2, logoR, {
      ringColor: t.yellowLineSoft,
      ringWidth: 2.0 * cU,
      fallbackText: "WDH",
      fallbackColor: "#800020",
    });
    drawCircleLogo(ctx, logos.k3, m.cardX + m.cardW - 68 * cU, m.cardY + m.headerH / 2, logoR, {
      ringColor: t.yellowLineSoft,
      ringWidth: 2.0 * cU,
      fallbackText: "K3",
      fallbackColor: "#15803d",
    });

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0, 0, 0, 0.25)";
    ctx.shadowBlur = 4 * cU;
    ctx.fillStyle = t.solidWhite;
    ctx.font = "800 " + 38.0 * cU + 'px "Roboto Condensed", "Arial Narrow", "DIN Alternate", "Roboto", sans-serif';
    ctx.fillText("InKes WDH", m.cardX + m.cardW / 2, m.cardY + m.headerH * 0.40);
    ctx.fillStyle = "#fde047";
    ctx.font = "700 " + 18.5 * cU + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';
    ctx.fillText("LAPORAN CS-INKES", m.cardX + m.cardW / 2, m.cardY + m.headerH * 0.70);
    ctx.restore();

    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = m.labelFont || m.bodyFont;
    var curY = m.bodyY + m.padTop + m.clockRowH * 0.52;
    ctx.save();
    ctx.font = m.labelFont || m.bodyFont;
    ctx.fillStyle = t.bodyText;
    ctx.fillText("Waktu", m.cardX + m.padX, curY);
    ctx.fillText(":", m.cardX + m.colonX, curY);
    var clsMainTxt = m.clockMainText || m.clockText || "";
    var clsTzTxt = m.clockTzText || "";
    var clsMainSz = m.clockSize || 64 * cU;
    var clsTzSz = m.clockTzSize || Math.round(clsMainSz * 0.48);
    var clsTzGap = m.clockTzGap || 8 * cU;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.strokeStyle = "rgba(2, 6, 23, 0.94)";
    ctx.font = m.clockMainFont || m.clockFont || m.bodyFont;
    ctx.lineWidth = Math.max(5.0 * cU, clsMainSz * 0.068);
    ctx.strokeText(clsMainTxt, m.cardX + m.valX, curY);
    ctx.fillStyle = STABILO_BLUE;
    ctx.fillText(clsMainTxt, m.cardX + m.valX, curY);
    var clkW = ctx.measureText(clsMainTxt).width;
    if (clsTzTxt) {
      ctx.font = m.clockTzFont || m.clockFont || m.bodyFont;
      var clsTzY = curY + (clsMainSz - clsTzSz) * 0.30;
      ctx.lineWidth = Math.max(4.0 * cU, clsTzSz * 0.088);
      ctx.strokeText(clsTzTxt, m.cardX + m.valX + clkW + clsTzGap, clsTzY);
      ctx.fillStyle = STABILO_BLUE;
      ctx.fillText(clsTzTxt, m.cardX + m.valX + clkW + clsTzGap, clsTzY);
      clkW += clsTzGap + ctx.measureText(clsTzTxt).width;
    }
    ctx.restore();
    var dateStr = (m.waktuLines && m.waktuLines.length) ? m.waktuLines.join(" ").trim() : "";
    if (dateStr) {
      ctx.font = m.subMetaFont || m.bodyFont;
      ctx.fillStyle = "#0f172a";
      var dateX = m.cardX + m.valX + clkW + (m.dateGap || 14 * cU);
      var maxDateW = (m.cardX + m.cardW - m.padX - 8 * cU) - dateX;
      if (maxDateW > 40 * cU) {
        var clippedDate = dateStr;
        while (clippedDate.length > 3 && ctx.measureText(clippedDate).width > maxDateW) {
          clippedDate = clippedDate.slice(0, -1);
        }
        if (clippedDate !== dateStr) clippedDate += "…";
        ctx.fillText(clippedDate, dateX, curY);
      }
    }
    ctx.restore();
    curY += m.clockRowH * 0.52 + m.rowGap * 0.65;
    ctx.font = m.bodyFont;

    function row(label, lines) {
      ctx.fillStyle = t.bodyText;
      ctx.fillText(label, m.cardX + m.padX, curY);
      ctx.fillText(":", m.cardX + m.colonX, curY);
      var usePill = (label === "Personil" || label === "Area") && lines.length > 0;
      if (usePill) {
        var maxLineW = 0;
        for (var j = 0; j < lines.length; j++) {
          var lw = ctx.measureText(lines[j]).width;
          if (lw > maxLineW) maxLineW = lw;
        }
        var pPadX = 8 * cU;
        var pPadY = 3.5 * cU;
        var pX = m.cardX + m.valX - pPadX;
        var pY = curY - m.lineH * 0.45 - pPadY;
        var pW = Math.min(maxLineW + pPadX * 2, m.cardW - m.valX - m.padX + pPadX * 2);
        var pH = lines.length * m.lineH - m.lineH * 0.08 + pPadY * 2;
        var pR = 7 * cU;
        ctx.save();
        ctx.fillStyle = CREAM_PILL_BG;
        ctx.beginPath();
        ctx.moveTo(pX + pR, pY);
        ctx.lineTo(pX + pW - pR, pY);
        ctx.quadraticCurveTo(pX + pW, pY, pX + pW, pY + pR);
        ctx.lineTo(pX + pW, pY + pH - pR);
        ctx.quadraticCurveTo(pX + pW, pY + pH, pX + pW - pR, pY + pH);
        ctx.lineTo(pX + pR, pY + pH);
        ctx.quadraticCurveTo(pX, pY + pH, pX, pY + pH - pR);
        ctx.lineTo(pX, pY + pR);
        ctx.quadraticCurveTo(pX, pY, pX + pR, pY);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      if (usePill) {
        ctx.save();
        ctx.lineJoin = "round";
        ctx.miterLimit = 2;
        ctx.lineWidth = 4.6 * cU;
        ctx.strokeStyle = "rgba(2, 6, 23, 0.94)";
        ctx.fillStyle = STABILO_BLUE;
        for (var i = 0; i < lines.length; i++) {
          ctx.strokeText(lines[i], m.cardX + m.valX, curY + i * m.lineH);
          ctx.fillText(lines[i], m.cardX + m.valX, curY + i * m.lineH);
        }
        ctx.restore();
      } else {
        ctx.fillStyle = t.bodyText;
        for (var i = 0; i < lines.length; i++) {
          ctx.fillText(lines[i], m.cardX + m.valX, curY + i * m.lineH);
        }
      }
      curY += lines.length * m.lineH + m.rowGap;
      ctx.fillStyle = t.rowDivider;
      ctx.fillRect(m.cardX + m.padX, curY - m.rowGap / 2 - 0.5 * cU, m.cardW - m.padX * 2, 1 * cU);
    }

    row("Personil", m.personilLines);
    if (m.areaLines && m.areaLines.length) row("Area", m.areaLines);
    if (m.alamatLines && m.alamatLines.length) row("Alamat", m.alamatLines);
    if (m.coordsLines && m.coordsLines.length) row("Koordinat", m.coordsLines);

    var pillCenterY = m.bodyY + m.bodyH - m.padBottom - m.codePillH / 2;
    ctx.fillStyle = t.bodyText;
    ctx.fillText("Kode Asli", m.cardX + m.padX, pillCenterY);
    ctx.fillText(":", m.cardX + m.colonX, pillCenterY);

    ctx.font = m.codeFont;
    var pillW = Math.min(m.valMaxW + 8 * cU, ctx.measureText(meta.kodeAsli).width + 30 * cU);
    var pillX = m.cardX + m.valX - 4 * cU;
    var pillY = pillCenterY - m.codePillH / 2;

    drawRoundedRect(ctx, pillX, pillY, pillW, m.codePillH, 10 * cU);
    ctx.fillStyle = t.pillWhite;
    ctx.fill();
    ctx.strokeStyle = t.yellowLineSoft;
    ctx.lineWidth = 1.8 * cU;
    ctx.stroke();

    ctx.fillStyle = t.bodyText;
    ctx.fillText(meta.kodeAsli, pillX + 15 * cU, pillCenterY);
    ctx.restore();
  }

  // =========================================================================
  // TEMPLATE ARMOR & ARMOR_CLEAN (Emas–Maroon–Cyan + WebP / Vektor Helm)
  // =========================================================================
  function getOrBuildArmorStaticLayer(m, logos, tplName, headerTitle) {
    var isClean = tplName === "armor_clean";
    var alpha = getHelmetAlpha();
    var panelAlpha = getPanelAlpha();
    getCustomBg();
    var activeBgImg = (customBgImg && customBgImg.complete && customBgImg.naturalWidth > 0) ? customBgImg : logos.helmet;
    var hasHelmetImg = !!(activeBgImg && activeBgImg.complete && activeBgImg.naturalWidth > 0);
    var resolvedHeader = String(headerTitle || getHeaderTitle()).trim() || DEFAULT_CONFIG.headerTitle;
    var cacheKey = [
      "v56",
      resolvedHeader,
      tplName,
      Math.round(m.cardW),
      Math.round(m.cardH),
      "v56",
      Math.round(m.headerH),
      Math.round(m.cU * 100),
      alpha.toFixed(2),
      panelAlpha.toFixed(2),
      isClean ? 0 : (logos.inkes ? 1 : 0),
      isClean ? 0 : (logos.k3 ? 1 : 0),
      (activeBgImg === customBgImg ? ("c" + customBgDataUrl.length) : (hasHelmetImg ? 2 : 1)),
    ].join("|");

    if (frameCache.key === cacheKey && frameCache.canvas) {
      return frameCache;
    }

    var t = isClean ? TEMPLATES.armor_clean : TEMPLATES.armor;
    var cU = m.cU;
    var pad = Math.ceil(16 * cU);
    var off = document.createElement("canvas");
    off.width = Math.ceil(m.cardW + pad * 2);
    off.height = Math.ceil(m.cardH + pad * 2);
    var octx = off.getContext("2d");

    var x = pad;
    var y = pad;
    var w = m.cardW;
    var h = m.cardH;
    var hdrH = m.headerH;
    var bodyY = y + hdrH;
    var cut = 24 * cU;



    // 2) Isi panel clipped
    octx.save();
    drawChamferRect(octx, x + 2 * cU, y + 2 * cU, w - 4 * cU, h - 4 * cU, cut - 1.5 * cU);
    octx.clip();

    // Header gradient maroon metalik (mengikuti transparansi latar kartu)
    var hdrGrad = octx.createLinearGradient(x, y, x, bodyY);
    hdrGrad.addColorStop(0, rgbaStr(176, 24, 34, panelAlpha));
    hdrGrad.addColorStop(1, rgbaStr(92, 12, 22, panelAlpha * 0.96));
    octx.fillStyle = hdrGrad;
    octx.fillRect(x, y, w, hdrH);

    // Body gradient maroon gelap (mengikuti transparansi latar kartu)
    var bodyInnerH = h - hdrH;
    var bodyGrad = octx.createLinearGradient(x, bodyY, x + w, y + h);
    bodyGrad.addColorStop(0, rgbaStr(92, 14, 22, panelAlpha * 0.96));
    bodyGrad.addColorStop(1, rgbaStr(42, 7, 13, panelAlpha));
    octx.fillStyle = bodyGrad;
    octx.fillRect(x, bodyY, w, bodyInnerH);

    // Overlay kepala Iron Man (mengikuti 92% tinggi body)
    if (alpha > 0) {
      var targetH = bodyInnerH * 0.92;
      if (hasHelmetImg) {
        octx.save();
        octx.globalAlpha = alpha;
        var ratio = activeBgImg.naturalWidth / activeBgImg.naturalHeight;
        var dw = targetH * ratio;
        var dh = targetH;
        var dx = x + w - dw - 14 * cU;
        var dy = bodyY + (bodyInnerH - dh) / 2;
        octx.drawImage(activeBgImg, dx, dy, dw, dh);
        octx.restore();
      } else {
        drawArmorHelmetFallback(
          octx,
          x + w - targetH * 0.44 - 16 * cU,
          bodyY + bodyInnerH / 2 + 2 * cU,
          targetH,
          alpha,
          t
        );
      }

      // Lapisan gelap pelindung baca (scrim) agar teks keterangan tetap jelas terbaca
      var scrimStrength = Math.min(0.68, 0.24 + alpha * 0.40) * panelAlpha;
      var scrimGrad = octx.createLinearGradient(x, bodyY, x + w, bodyY);
      scrimGrad.addColorStop(0.0, rgbaStr(24, 4, 9, scrimStrength * 0.92));
      scrimGrad.addColorStop(0.60, rgbaStr(24, 4, 9, scrimStrength * 0.78));
      scrimGrad.addColorStop(1.0, rgbaStr(24, 4, 9, scrimStrength * 0.28));
      octx.fillStyle = scrimGrad;
      octx.fillRect(x, bodyY, w, bodyInnerH);
    }

    // Garis pemisah metalik tipis di bawah header
    var divGrad = octx.createLinearGradient(x, bodyY, x + w, bodyY);
    divGrad.addColorStop(0, "rgba(251, 191, 36, 0.15)");
    divGrad.addColorStop(0.5, t.goldOuter);
    divGrad.addColorStop(1, "rgba(251, 191, 36, 0.15)");
    octx.fillStyle = divGrad;
    octx.fillRect(x, bodyY - 1.4 * cU, w, 2.8 * cU);

    if (!isClean) {
      // Pelat header tengah dengan bevel emas & siku cyan (khusus template armor InKes)
      var plateW = Math.min(w * 0.56, 390 * cU);
      var plateH = hdrH * 0.72;
      var plateX = x + (w - plateW) / 2;
      var plateY = y + (hdrH - plateH) / 2;
      var plateCut = 12 * cU;

      drawChamferRect(octx, plateX, plateY, plateW, plateH, plateCut);
      var plateAlpha = panelAlpha > 0 ? Math.min(1, panelAlpha + 0.08) : 0;
      octx.fillStyle = rgbaStr(122, 16, 26, plateAlpha);
      octx.fill();
      var titleScrim = octx.createLinearGradient(plateX, plateY, plateX, plateY + plateH);
      titleScrim.addColorStop(0, "rgba(10, 12, 18, 0.42)");
      titleScrim.addColorStop(0.5, "rgba(10, 12, 18, 0.62)");
      titleScrim.addColorStop(1, "rgba(10, 12, 18, 0.48)");
      octx.fillStyle = titleScrim;
      octx.fill();
      octx.save();
      octx.shadowColor = t.goldGlow;
      octx.shadowBlur = 8 * cU;
      octx.strokeStyle = "rgba(251, 191, 36, 0.85)";
      octx.lineWidth = 2.2 * cU;
      octx.stroke();
      octx.restore();

      octx.save();
      octx.strokeStyle = t.cyanBright;
      octx.shadowColor = t.cyanGlow;
      octx.shadowBlur = 7 * cU;
      octx.lineWidth = 2.4 * cU;
      var bOff1 = 8 * cU;
      var bOff2 = 18 * cU;
      var bTop = 14 * cU;
      var bMid = 22 * cU;
      octx.beginPath();
      octx.moveTo(plateX - bOff1, plateY + bTop);
      octx.lineTo(plateX - bOff2, plateY + bMid);
      octx.lineTo(plateX - bOff2, plateY + plateH - bMid);
      octx.lineTo(plateX - bOff1, plateY + plateH - bTop);
      octx.stroke();
      octx.beginPath();
      octx.moveTo(plateX + plateW + bOff1, plateY + bTop);
      octx.lineTo(plateX + plateW + bOff2, plateY + bMid);
      octx.lineTo(plateX + plateW + bOff2, plateY + plateH - bMid);
      octx.lineTo(plateX + plateW + bOff1, plateY + plateH - bTop);
      octx.stroke();
      octx.restore();
    }

    octx.restore();



    // 4) Aksen garis cahaya cyan pada pinggiran bingkai
    octx.save();
    octx.strokeStyle = t.cyanBright;
    octx.shadowColor = t.cyanGlow;
    octx.shadowBlur = 8 * cU;
    octx.lineWidth = 2.6 * cU;
    octx.beginPath();
    octx.moveTo(x + cut + 4 * cU, y);
    octx.lineTo(x + cut + 80 * cU, y);
    octx.stroke();
    octx.beginPath();
    octx.moveTo(x + w, bodyY + 20 * cU);
    octx.lineTo(x + w, bodyY + 125 * cU);
    octx.stroke();
    octx.beginPath();
    octx.moveTo(x + cut + 6 * cU, y + h);
    octx.lineTo(x + cut + 68 * cU, y + h);
    octx.stroke();
    octx.restore();

    // 5) Logo kiri (InKes) & kanan (K3) + ring segmen cyan (hanya pada template "armor")
    if (!isClean) {
      var outerRingR = 49 * cU;
      var logoR = 34 * cU;
      var leftCx = x + 70 * cU;
      var rightCx = x + w - 70 * cU;
      var logoCy = y + hdrH / 2;

      drawHudRing(octx, leftCx, logoCy, outerRingR, cU, t);
      drawCircleLogo(octx, logos.inkes, leftCx, logoCy, logoR, {
        ringColor: "#ffffff",
        ringWidth: 1.6 * cU,
        fallbackText: "WDH",
        fallbackColor: "#800020",
      });

      drawHudRing(octx, rightCx, logoCy, outerRingR, cU, t);
      drawCircleLogo(octx, logos.k3, rightCx, logoCy, logoR, {
        ringColor: "#ffffff",
        ringWidth: 1.6 * cU,
        fallbackText: "K3",
        fallbackColor: "#15803d",
      });
    }

    // 6) Judul header tengah
    octx.save();
    octx.textBaseline = "middle";
    if (isClean) {
      // V56: Rata kiri, krem 60% transparan, Maroon terang (outline putih) + Krem tegas (outline emas menyala)
      var cleanFontSize = 45.0 * cU;
      var cleanPadX = 22 * cU;
      var cleanMaxW = w - m.padX * 2 - cleanPadX * 2 - 6 * cU;
      var cleanUpper = resolvedHeader.toUpperCase();
      var cleanWords = cleanUpper.split(/\s+/);
      var cA = cleanWords.length > 1 ? cleanWords.slice(0, -1).join(" ") + " " : "";
      var cB = cleanWords.length > 1 ? cleanWords[cleanWords.length - 1] : cleanUpper;
      var cGap = cA ? 4 * cU : 0;
      var cleanFont = "900 " + cleanFontSize + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';
      octx.font = cleanFont;
      while (((cA ? octx.measureText(cA).width : 0) + cGap + octx.measureText(cB).width) > cleanMaxW && cleanFontSize > 22 * cU) {
        cleanFontSize -= 2 * cU;
        cleanFont = "900 " + cleanFontSize + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';
        octx.font = cleanFont;
      }
      var cAW = cA ? octx.measureText(cA).width : 0;
      var cBW = octx.measureText(cB).width;
      var cTotalW = cAW + cGap + cBW;
      var silX = x + m.padX;
      var silH = hdrH * 0.68;
      var silY = y + (hdrH - silH) / 2;
      var silW = Math.min(w - m.padX * 2, cTotalW + cleanPadX * 2);
      var silR = 12 * cU;

      // Siluet krem 60% tembus pandang (opasitas 40%), tanpa garis tepi
      octx.save();
      drawRoundedRect(octx, silX, silY, silW, silH, silR);
      octx.fillStyle = CREAM_PILL_BG;
      octx.fill();
      octx.restore();

      var cStartX = silX + cleanPadX;
      var cCenterY = y + hdrH / 2;
      octx.textAlign = "left";
      octx.lineJoin = "round";
      octx.miterLimit = 2;

      if (cA) {
        // Kata pertama: Maroon terang + outline putih tegas
        octx.save();
        octx.lineWidth = 5.4 * cU;
        octx.strokeStyle = "#ffffff";
        octx.shadowColor = "rgba(15, 23, 42, 0.48)";
        octx.shadowBlur = 5 * cU;
        octx.strokeText(cA, cStartX, cCenterY);
        octx.shadowBlur = 0;
        octx.shadowColor = "transparent";
        octx.fillStyle = "#c8103c";
        octx.fillText(cA, cStartX, cCenterY);
        octx.restore();
      }

      // Kata kedua: Krem tegas + outline emas menyala berlapis
      var cBX = cStartX + cAW + cGap;
      octx.save();
      octx.lineWidth = 8.4 * cU;
      octx.strokeStyle = "rgba(69, 26, 3, 0.55)";
      octx.shadowColor = "rgba(250, 204, 21, 0.95)";
      octx.shadowBlur = 14 * cU;
      octx.strokeText(cB, cBX, cCenterY);

      octx.lineWidth = 5.4 * cU;
      octx.strokeStyle = "#f59e0b";
      octx.shadowColor = "rgba(253, 224, 71, 0.95)";
      octx.shadowBlur = 9 * cU;
      octx.strokeText(cB, cBX, cCenterY);

      octx.shadowBlur = 0;
      octx.shadowColor = "transparent";
      octx.lineWidth = 3.0 * cU;
      octx.strokeStyle = "#d97706";
      octx.strokeText(cB, cBX, cCenterY);

      octx.fillStyle = "#fff4d1";
      octx.fillText(cB, cBX, cCenterY);
      octx.restore();
    } else {
      var titleFont = "800 " + 38.0 * cU + 'px "Roboto Condensed", "Arial Narrow", "DIN Alternate", "Roboto", sans-serif';
      octx.font = titleFont;
      var partA = "InKes ";
      var partB = "WDH";
      var totalW = octx.measureText(partA + partB).width;
      var startX = x + (w - totalW) / 2;
      octx.textAlign = "left";
      octx.shadowColor = "rgba(0, 0, 0, 0.48)";
      octx.shadowBlur = 5 * cU;
      octx.fillStyle = "#ffffff";
      octx.fillText(partA, startX, y + hdrH * 0.40);
      octx.fillStyle = t.goldOuter;
      octx.fillText(partB, startX + octx.measureText(partA).width, y + hdrH * 0.40);

      octx.textAlign = "center";
      octx.font = "700 " + 18.5 * cU + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';
      octx.fillStyle = "rgba(255, 255, 255, 0.92)";
      octx.fillText("LAPORAN CS-INKES", x + w / 2, y + hdrH * 0.70);
    }
    octx.restore();

    frameCache = { key: cacheKey, canvas: off, pad: pad };
    return frameCache;
  }

  function drawArmorCard(ctx, m, meta, logos, tplName) {
    var t = tplName === "armor_clean" ? TEMPLATES.armor_clean : TEMPLATES.armor;
    var cU = m.cU;
    var layer = getOrBuildArmorStaticLayer(m, logos, tplName, meta.headerTitle);

    ctx.drawImage(layer.canvas, m.cardX - layer.pad, m.cardY - layer.pad);

    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = m.bodyFont;
    ctx.lineJoin = "round";

    function drawReadableText(txt, tx, ty, fillColor, isSub, customStrokeW) {
      ctx.save();
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;
      ctx.lineWidth = (typeof customStrokeW === "number" && customStrokeW > 0)
        ? customStrokeW
        : (isSub ? 4.2 : 5.4) * cU;
      ctx.strokeStyle = "rgba(2, 6, 23, 0.94)";
      ctx.strokeText(txt, tx, ty);
      ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
      ctx.shadowBlur = 4 * cU;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 1.5 * cU;
      ctx.fillStyle = fillColor;
      ctx.fillText(txt, tx, ty);
      ctx.restore();
    }

    var waktuTopY = m.bodyY + m.padTop;
    var clockMidY = waktuTopY + m.clockRowH * 0.5;
    ctx.save();
    ctx.font = m.labelFont || m.bodyFont;
    drawReadableText("Waktu", m.cardX + m.padX, clockMidY, t.labelGold, false);
    drawReadableText(":", m.cardX + m.colonX, clockMidY, t.labelGold, false);

    // V56: Jam biru stabilo besar tanpa background krem; hari/tanggal/tahun tetap putih
    var mainTxt = m.clockMainText || m.clockText || "";
    var tzTxt = m.clockTzText || "";
    var mainSz = m.clockSize || 64 * cU;
    var tzSz = m.clockTzSize || Math.round(mainSz * 0.48);
    var tzGap = m.clockTzGap || 8 * cU;

    ctx.font = m.clockMainFont || m.clockFont || m.bodyFont;
    drawReadableText(mainTxt, m.cardX + m.valX, clockMidY, STABILO_BLUE, false, Math.max(5.6 * cU, mainSz * 0.072));
    var totalClkW = ctx.measureText(mainTxt).width;
    if (tzTxt) {
      ctx.font = m.clockTzFont || m.clockFont || m.bodyFont;
      var tzY = clockMidY + (mainSz - tzSz) * 0.30;
      drawReadableText(tzTxt, m.cardX + m.valX + totalClkW + tzGap, tzY, STABILO_BLUE, false, Math.max(4.4 * cU, tzSz * 0.092));
      totalClkW += tzGap + ctx.measureText(tzTxt).width;
    }

    var dateLines = (m.waktuLines && m.waktuLines.length) ? m.waktuLines : [];
    if (dateLines.length) {
      ctx.font = m.subMetaFont || m.bodyFont;
      var dateX = m.cardX + m.valX + totalClkW + (m.dateGap || 14 * cU);
      var dLineH = m.dateLineH || (48 * cU);
      var dateBlockH = dateLines.length * dLineH;
      var dateStartY = dateLines.length === 1
        ? clockMidY
        : waktuTopY + Math.max(dLineH * 0.5, (m.clockRowH - dateBlockH) / 2 + dLineH * 0.5);
      for (var dli = 0; dli < dateLines.length; dli++) {
        drawReadableText(dateLines[dli], dateX, dateStartY + dli * dLineH, "#f8fafc", true);
      }
    }
    ctx.restore();
    var curY = waktuTopY + m.clockRowH + m.rowGap * 1.55 + m.lineH * 0.48;
    ctx.font = m.bodyFont;

    function row(label, lines) {
      drawReadableText(label, m.cardX + m.padX, curY, t.labelGold);
      drawReadableText(":", m.cardX + m.colonX, curY, t.labelGold);
      var usePill = (label === "Personil" || label === "Area") && lines.length > 0;
      var valColor = usePill ? STABILO_BLUE : "#ffffff";
      if (usePill) {
        var maxLineW = 0;
        for (var j = 0; j < lines.length; j++) {
          var lw = ctx.measureText(lines[j]).width;
          if (lw > maxLineW) maxLineW = lw;
        }
        var pPadX = 10 * cU;
        var pPadY = 4 * cU;
        var pX = m.cardX + m.valX - pPadX;
        var pY = curY - m.lineH * 0.45 - pPadY;
        var pW = Math.min(maxLineW + pPadX * 2, m.cardW - m.valX - m.padX + pPadX * 2);
        var pH = lines.length * m.lineH - m.lineH * 0.08 + pPadY * 2;
        var pR = 8 * cU;
        ctx.save();
        drawRoundedRect(ctx, pX, pY, pW, pH, pR);
        ctx.fillStyle = CREAM_PILL_BG;
        ctx.fill();
        ctx.restore();
      }
      for (var i = 0; i < lines.length; i++) {
        if (usePill) {
          drawReadableText(lines[i], m.cardX + m.valX, curY + i * m.lineH, valColor, false, 4.8 * cU);
        } else {
          drawReadableText(lines[i], m.cardX + m.valX, curY + i * m.lineH, valColor);
        }
      }
      curY += lines.length * m.lineH + m.rowGap;
    }

    row("Personil", m.personilLines);
    if (m.areaLines && m.areaLines.length) row("Area", m.areaLines);
    if (m.alamatLines && m.alamatLines.length) row("Alamat", m.alamatLines);
    if (m.coordsLines && m.coordsLines.length) row("Koordinat", m.coordsLines);

    // Baris Kode Asli — background putih solid + siku cyan menyala [ ... ]
    var pillCenterY = m.bodyY + m.bodyH - m.padBottom - m.codePillH / 2;
    drawReadableText("Kode Asli", m.cardX + m.padX, pillCenterY, t.labelGold);
    drawReadableText(":", m.cardX + m.colonX, pillCenterY, t.labelGold);

    ctx.font = m.codeFont;
    var pillW = Math.min(m.valMaxW + 8 * cU, ctx.measureText(meta.kodeAsli).width + 32 * cU);
    var pillX = m.cardX + m.valX - 4 * cU;
    var pillY = pillCenterY - m.codePillH / 2;

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";
    ctx.fillStyle = t.codeBoxBg || "#ffffff";
    ctx.fillRect(pillX, pillY, pillW, m.codePillH);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    ctx.lineWidth = 1.4 * cU;
    ctx.strokeRect(pillX, pillY, pillW, m.codePillH);

    // Siku cyan menyala [ ]
    ctx.strokeStyle = t.cyanBright;
    ctx.shadowColor = t.cyanGlow;
    ctx.shadowBlur = 7 * cU;
    ctx.lineWidth = 2.6 * cU;
    var brk = 13 * cU;
    ctx.beginPath();
    ctx.moveTo(pillX + brk, pillY);
    ctx.lineTo(pillX, pillY);
    ctx.lineTo(pillX, pillY + m.codePillH);
    ctx.lineTo(pillX + brk, pillY + m.codePillH);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pillX + pillW - brk, pillY);
    ctx.lineTo(pillX + pillW, pillY);
    ctx.lineTo(pillX + pillW, pillY + m.codePillH);
    ctx.lineTo(pillX + pillW - brk, pillY + m.codePillH);
    ctx.stroke();
    ctx.restore();

    // Teks kode unik gelap pekat tanpa shadow agar tajam di atas putih solid
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";
    ctx.fillStyle = t.codeText || "#0f172a";
    ctx.fillText(meta.kodeAsli, pillX + 16 * cU, pillCenterY);
    ctx.restore();

    ctx.restore();
  }

  function draw(ctx, width, height, meta, logos) {
    meta = meta || {};
    logos = logos || {};

    var tplName = meta.template && TEMPLATES[meta.template] ? meta.template : getTemplate();
    var u = Math.min(width, height) / 1080;

    var resolvedMeta = {
      waktuText: meta.waktuText || formatWaktuWib(new Date(), false),
      personilText: meta.personilText || "Personil • AREA",
      alamatText: getCustomAddress() || meta.alamatText || DEFAULT_ADDRESS,
      kodeAsli: meta.kodeAsli || "WDH-00000000-XXXXXX",
      headerTitle: meta.headerTitle || getHeaderTitle(),
      showAddress: (typeof meta.showAddress === "boolean") ? meta.showAddress : getShowAddress(),
      showCoords: (typeof meta.showCoords === "boolean") ? meta.showCoords : getShowCoords(),
      coordsText: (meta.coordsText != null && String(meta.coordsText).trim()) ? String(meta.coordsText).trim() : getCustomCoords(),
    };

    drawCornerAndEdge(ctx, width, height, u, resolvedMeta.kodeAsli, tplName);

    var metrics = computeCardMetrics(ctx, width, height, u, resolvedMeta, tplName);
    if (isArmorTemplate(tplName)) {
      drawArmorCard(ctx, metrics, resolvedMeta, logos, tplName);
    } else {
      drawClassicCard(ctx, metrics, resolvedMeta, logos);
    }
  }

  var api = {
    DEFAULT_ADDRESS: DEFAULT_ADDRESS,
    DEFAULT_LOGO_PATHS: DEFAULT_LOGO_PATHS,
    THEME: TEMPLATES.classic,
    TEMPLATES: TEMPLATES,
    isArmorTemplate: isArmorTemplate,
    getTemplate: getTemplate,
    setTemplate: setTemplate,
    getHelmetAlpha: getHelmetAlpha,
    setHelmetAlpha: setHelmetAlpha,
    getCustomBg: getCustomBg,
    setCustomBg: setCustomBg,
    getPanelAlpha: getPanelAlpha,
    setPanelAlpha: setPanelAlpha,
    getCardScale: getCardScale,
    setCardScale: setCardScale,
    getHeaderTitle: getHeaderTitle,
    setHeaderTitle: setHeaderTitle,
    getShowAddress: getShowAddress,
    setShowAddress: setShowAddress,
    getShowCoords: getShowCoords,
    setShowCoords: setShowCoords,
    getCustomAddress: getCustomAddress,
    setCustomAddress: setCustomAddress,
    getCustomCoords: getCustomCoords,
    setCustomCoords: setCustomCoords,
    loadLogos: loadLogos,
    getJakartaParts: getJakartaParts,
    formatWaktuWib: formatWaktuWib,
    generateVerifyCode: generateVerifyCode,
    drawMediaCover: drawMediaCover,
    drawMediaFit: drawMediaFit,
    draw: draw,
  };

  root.WdhWatermark = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
