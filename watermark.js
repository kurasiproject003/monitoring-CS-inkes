/**
 * watermark.js — Triple Template Renderer (Identik untuk FOTO & VIDEO)
 * Versi: v20261226-68-r4 (V68 — Saturn Verified, r4)
 * Pembaruan V68 r4 (v20261226-68-r4):
 *  - Menambahkan fitur Logo Kustom di atas judul laporan kiri bawah (`getCustomTopLogo`,
 *    `setCustomTopLogo`, `getTopLogoAlpha`, `setTopLogoAlpha`, `drawCustomTopLogo`),
 *    sejajar kiri dengan pembungkus teks laporan & mepet tepat di atas judul.
 * Pembaruan V68 r3 (v20261226-68):
 *  - Mendukung logo kustom `./logo-saturnus.webp` pada badge kanan atas Watermark
 *    dengan fallback otomatis ke `drawSaturnBadge(...)` jika file tidak tersedia.
 * Pembaruan V68 (v20261226-68):
 *  - Menambahkan badge planet Saturnus (`drawSaturnBadge`) + teks "Saturn verified" di kanan atas
 *    dan teks vertikal "🛡️ 100% asli terverifikasi sistem" di tepi kanan dengan outline & shadow tipis tegas.
 *  - Sinkronisasi query font offline `.woff2?v=20261226-68` dan cacheKey layer statis menjadi "v68".
 *
 * Pembaruan V66 (v20261226-67):
 *  - Menghilangkan garis biru aksen, auto-scrim gelap, outline, dan shadow pada dua teks
 *    tepi kanan atas & tepi kanan vertikal sehingga hanya tampil teks putih polos (#ffffff).
 *  - Mengoptimalkan keterbacaan kotak Kode Asli untuk OCR cek.html: memakai font monospace
 *    lebar normal (Bold 34 cU) dengan padding putih kiri/kanan lebih lega di dalam kotak putih
 *    tanpa mengubah desain kartu kiri bawah.
 *
 * Pembaruan V59 (v20261225-59):
 *  - Menghapus kotak penuh Auto-Scrim gelap di belakang kartu (header & grid 4x2 body),
 *    diganti strip kaca gelap menyatu per baris teks yang mengikuti panjang teksnya sendiri
 *    (Waktu, Personil, Area, Alamat 2-baris stepped mulus, Koordinat, & label Kode Asli).
 *  - Opasitas tiap strip adaptif per posisi luminance (0.48 - 0.72) tanpa membuat latar penuh:
 *    jernih di area gelap, otomatis sedikit lebih pekat hanya di baris yang menimpa latar silau/putih.
 *  - Menghapus 3 garis aksen kecil tepi biru neon pada bingkai kartu (kiri atas, kanan atas,
 *    kiri bawah). Garis tipis emas horizontal di bawah header LAPORAN HARIAN tetap dipertahankan.
 *  - Meratakan sisi kiri pill header LAPORAN HARIAN (armor_clean) sejajar dengan strip baris isi.
 *  - Menghaluskan batas bawah radial scrim stempel kanan atas agar tidak muncul garis potong tipis.
 *
 * Pembaruan V58 (v20261225-58):
 *  - Auto-Scrim Cerdas 2D (grid 4x2 halus) berbasis sampling luminance foto asli & overlay
 *    (helm / logo custom berlatar putih). Independen dari panelAlpha sehingga latar kartu tetap
 *    bisa transparan penuh tanpa membuat tulisan hilang di atas area putih/silau.
 *  - Dual-Layer Soft Halo + Micro-Stroke super tipis + Tight Shadow di drawReadableText()
 *    agar font ramping Noto Sans ExtraCondensed tetap tajam di atas latar terang maupun gelap.
 *  - Alas Personil & Area diganti kaca gelap transparan (DARK_GLASS_PILL_BG) agar biru stabilo
 *    (#00e5ff) tetap kontras tinggi (> 6:1) di atas area putih/stempel.
 *  - Penyangga gelap tipis di balik pembatas vertikal neon, outer dark stroke pada kata kedua
 *    judul header armor_clean (mis. "HARIAN"), serta auto-scrim lembut di stempel kanan atas
 *    & teks vertikal tepi kanan.
 *
 * Pembaruan V57 (v20261225-57):
 *  - Font teks isi papan diubah ke Noto Sans ExtraCondensed lokal (.woff2 offline via sw.js)
 *    dengan bobot ramping (500 Medium / 600 SemiBold / 700 Bold) & preloader FontFace otomatis.
 *  - Teks isi papan (Waktu, Personil, Area, Alamat, Koordinat, label Kode Asli) tanpa outline,
 *    cukup shadow hitam tipis agar ramping, bersih, dan tajam.
 *  - Judul laporan (LAPORAN HARIAN di armor_clean) tetap seperti V56.
 *  - Label zona waktu WIB/WITA/WIT disembunyikan dari tampilan papan (tetap tersimpan di
 *    formatWaktuWib/metadata log), diganti pembatas vertikal biru neon transparan di antara
 *    jam dan hari/tanggal/tahun (serasi dengan aksen garis kanan tanggal).
 *  - Perbaikan jarak baris Koordinat & Kode Asli (zero-drift row metrics, gap bersih ~24-34 cU)
 *    serta labelW dinamis agar label "Koordinat :" tidak berdempetan.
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
  var STORAGE_KEY_CUSTOM_TOP_LOGO = "wdh_wm_custom_top_logo_v1";
  var STORAGE_KEY_TOP_LOGO_ALPHA = "wdh_wm_top_logo_alpha_v1";
  var customTopLogoImg = null;
  var customTopLogoDataUrl = "";
  var customTopLogoReady = null;
  function loadCustomTopLogoImage(dataUrl) {
    customTopLogoDataUrl = String(dataUrl || "").trim();
    if (!customTopLogoDataUrl) {
      customTopLogoImg = null;
      customTopLogoReady = Promise.resolve(null);
      return customTopLogoReady;
    }
    var img = new Image();
    img.decoding = "async";
    customTopLogoReady = new Promise(function (resolve) {
      var settled = false;
      function done(result) {
        if (!settled) {
          settled = true;
          resolve(result);
        }
      }
      img.onload = function () { done(img); };
      img.onerror = function () { done(null); };
      img.src = customTopLogoDataUrl;
      if (img.complete && img.naturalWidth > 0) done(img);
    });
    customTopLogoImg = img;
    return customTopLogoReady;
  }
  function getCustomTopLogo() {
    if (!customTopLogoDataUrl) {
      customTopLogoDataUrl = readStorage(STORAGE_KEY_CUSTOM_TOP_LOGO, "");
      if (customTopLogoDataUrl && !customTopLogoImg) {
        loadCustomTopLogoImage(customTopLogoDataUrl);
      }
    }
    return customTopLogoDataUrl;
  }
  function ensureCustomTopLogoLoaded() {
    var src = getCustomTopLogo();
    if (!src) return Promise.resolve(null);
    if (customTopLogoImg && customTopLogoImg.complete && customTopLogoImg.naturalWidth > 0) {
      return Promise.resolve(customTopLogoImg);
    }
    return customTopLogoReady || loadCustomTopLogoImage(src);
  }
  function setCustomTopLogo(dataUrl) {
    var clean = String(dataUrl || "").trim();
    writeStorage(STORAGE_KEY_CUSTOM_TOP_LOGO, clean);
    loadCustomTopLogoImage(clean);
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
    topLogoAlpha: 1.00,      // opasitas logo kustom di atas judul (1.00 = 0% transparan / solid)
    panelAlpha: 0.72,        // opasitas latar kartu (0.72 = 28% transparan)
    headerTitle: "LAPORAN HARIAN",
  };

  var STABILO_BLUE = "#00e5ff";
  var CREAM_PILL_BG = "rgba(245, 232, 200, 0.40)"; // 60% tembus pandang (opasitas 40%, header armor_clean)
  var DARK_GLASS_PILL_BG = "rgba(10, 16, 28, 0.56)"; // kaca gelap lembut (default / classic)
  var DARK_GLASS_BORDER = "rgba(125, 211, 252, 0.28)";
  var STRIP_BORDER_COLOR = "rgba(125, 211, 252, 0.22)"; // border tipis seragam untuk strip V59

  // Sampling luminance foto & overlay logo untuk opasitas strip adaptif V59 (tanpa kotak penuh)
  var _sampleCanvas = null;
  var _sampleCtx = null;
  var _lumaCache = {
    ts: 0, w: 0, h: 0,
    hdr: 0.45,
    grid: [0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 0.45],
    tr: 0.35,
    edge: 0.35,
  };
  var _overlayGridCache = { key: "", luma: null, cov: null };

  function getSampleCtx(w, h) {
    if (typeof document === "undefined") return null;
    if (!_sampleCanvas) {
      _sampleCanvas = document.createElement("canvas");
      _sampleCtx = _sampleCanvas.getContext("2d", { willReadFrequently: true });
    }
    if (!_sampleCtx) return null;
    if (_sampleCanvas.width !== w) _sampleCanvas.width = w;
    if (_sampleCanvas.height !== h) _sampleCanvas.height = h;
    return _sampleCtx;
  }


  function calcBlendedLuma(values) {
    if (!values || !values.length) return 0.45;
    var sum = 0;
    for (var i = 0; i < values.length; i++) sum += values[i];
    var mean = sum / values.length;
    values.sort(function (a, b) { return a - b; });
    var p80 = values[Math.min(values.length - 1, Math.floor(values.length * 0.80))];
    return 0.45 * mean + 0.55 * p80;
  }

  function sampleGridLuma(ctx, x, y, w, h, cols, rows) {
    var sw = Math.max(cols * 4, 4);
    var sh = Math.max(rows * 4, 4);
    var sctx = getSampleCtx(sw, sh);
    if (!sctx || !ctx || !ctx.canvas || w <= 2 || h <= 2) return null;
    try {
      var cw = ctx.canvas.width;
      var ch = ctx.canvas.height;
      if (cw <= 0 || ch <= 0) return null;
      var sx = Math.max(0, Math.min(cw - 1, x));
      var sy = Math.max(0, Math.min(ch - 1, y));
      var rx = Math.max(1, Math.min(cw - sx, w));
      var ry = Math.max(1, Math.min(ch - sy, h));
      sctx.clearRect(0, 0, sw, sh);
      sctx.drawImage(ctx.canvas, sx, sy, rx, ry, 0, 0, sw, sh);
      var data = sctx.getImageData(0, 0, sw, sh).data;
      var cellW = sw / cols;
      var cellH = sh / rows;
      var out = [];
      for (var r = 0; r < rows; r++) {
        var y0 = Math.floor(r * cellH);
        var y1 = Math.floor((r + 1) * cellH);
        for (var c = 0; c < cols; c++) {
          var x0 = Math.floor(c * cellW);
          var x1 = Math.floor((c + 1) * cellW);
          var vals = [];
          for (var py = y0; py < y1; py++) {
            for (var px = x0; px < x1; px++) {
              var idx = (py * sw + px) * 4;
              var l = (0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2]) / 255;
              vals.push(l);
            }
          }
          out.push(calcBlendedLuma(vals));
        }
      }
      return out;
    } catch (_) {
      return null;
    }
  }

  function getOverlayGridStats(img, bodyW, bodyH, cU) {
    var empty = {
      luma: [0, 0, 0, 0, 0, 0, 0, 0],
      cov: [0, 0, 0, 0, 0, 0, 0, 0],
    };
    if (!img || !img.complete || !img.naturalWidth || !img.naturalHeight || bodyW <= 2 || bodyH <= 2) {
      return empty;
    }
    var srcId = (img.currentSrc || img.src || "");
    if (srcId.length > 96) srcId = srcId.length + ":" + srcId.slice(0, 48) + ":" + srcId.slice(-24);
    var key = [
      srcId,
      img.naturalWidth,
      img.naturalHeight,
      Math.round((bodyW / bodyH) * 20),
    ].join("|");
    if (_overlayGridCache.key === key && _overlayGridCache.luma) {
      return _overlayGridCache;
    }
    var cols = 4;
    var rows = 2;
    var sw = 24;
    var sh = 12;
    var sctx = getSampleCtx(sw, sh);
    if (!sctx) return empty;
    try {
      var targetH = bodyH * 0.92;
      var ratio = img.naturalWidth / img.naturalHeight;
      var dw = targetH * ratio;
      var dh = targetH;
      var dx = bodyW - dw - 14 * cU;
      var dy = (bodyH - dh) / 2;

      sctx.clearRect(0, 0, sw, sh);
      sctx.drawImage(
        img,
        (dx / bodyW) * sw,
        (dy / bodyH) * sh,
        (dw / bodyW) * sw,
        (dh / bodyH) * sh
      );
      var data = sctx.getImageData(0, 0, sw, sh).data;
      var cellW = sw / cols;
      var cellH = sh / rows;
      var lumas = [];
      var covs = [];
      for (var r = 0; r < rows; r++) {
        var y0 = Math.floor(r * cellH);
        var y1 = Math.floor((r + 1) * cellH);
        for (var c = 0; c < cols; c++) {
          var x0 = Math.floor(c * cellW);
          var x1 = Math.floor((c + 1) * cellW);
          var vals = [];
          var opqSum = 0;
          var tot = 0;
          for (var py = y0; py < y1; py++) {
            for (var px = x0; px < x1; px++) {
              var idx = (py * sw + px) * 4;
              var a = data[idx + 3] / 255;
              tot++;
              if (a > 0.12) {
                opqSum += a;
                vals.push((0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2]) / 255);
              }
            }
          }
          lumas.push(vals.length ? calcBlendedLuma(vals) : 0);
          covs.push(tot ? (opqSum / tot) : 0);
        }
      }
      _overlayGridCache = { key: key, luma: lumas, cov: covs };
      return _overlayGridCache;
    } catch (_) {
      _overlayGridCache = { key: key, luma: empty.luma, cov: empty.cov };
      return _overlayGridCache;
    }
  }

  function calcScrimAlpha(effLuma, targetCeil, maxAlpha) {
    if (effLuma <= targetCeil) return 0;
    return Math.min(maxAlpha, Math.max(0, 1 - (targetCeil / effLuma)));
  }

  function getSceneLuma(ctx, width, height, m) {
    var now = Date.now();
    var sameSize = (_lumaCache.w === width && _lumaCache.h === height);
    var dt = now - _lumaCache.ts;
    if (sameSize && dt >= 0 && dt < 75) return _lumaCache;

    var hdrArr = sampleGridLuma(ctx, m.cardX, m.cardY, m.cardW, m.headerH, 1, 1) || [0.55];
    var gridArr = sampleGridLuma(ctx, m.cardX, m.bodyY, m.cardW, m.bodyH, 4, 2) || [0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55];
    var trArr = sampleGridLuma(ctx, width * 0.58, 0, width * 0.42, Math.max(40, height * 0.085), 1, 1) || [0.40];
    var edgeArr = sampleGridLuma(ctx, Math.max(0, width - 72), height * 0.14, 72, height * 0.58, 1, 1) || [0.40];

    var isLive = sameSize && dt >= 0 && dt < 450;
    function smoothVal(oldV, newV) {
      if (!isLive || Math.abs(newV - oldV) > 0.20) return newV;
      return oldV + (newV - oldV) * 0.45;
    }

    _lumaCache.ts = now;
    _lumaCache.w = width;
    _lumaCache.h = height;
    _lumaCache.hdr = smoothVal(_lumaCache.hdr, hdrArr[0]);
    for (var i = 0; i < 8; i++) {
      _lumaCache.grid[i] = smoothVal(_lumaCache.grid[i], gridArr[i]);
    }
    _lumaCache.tr = smoothVal(_lumaCache.tr, trArr[0]);
    _lumaCache.edge = smoothVal(_lumaCache.edge, edgeArr[0]);
    return _lumaCache;
  }
  var EXTRA_COND_FAMILY = '"Noto Sans ExtraCondensed", "Roboto Condensed", "Arial Narrow", sans-serif';
  var CLOCK_FONT_FAMILY = '"Noto Sans ExtraCondensed", "Roboto Condensed", "Arial Narrow", sans-serif';
  var CODE_FONT_FAMILY = 'ui-monospace, SFMono-Regular, "Liberation Mono", Menlo, Consolas, "Courier New", monospace';

  var wmFontsPromise = null;
  var wmFontsReady = false;
  function ensureWatermarkFonts() {
    if (wmFontsPromise) return wmFontsPromise;
    if (typeof document === "undefined" || !document.fonts || !document.fonts.load) {
      return Promise.resolve(false);
    }
    var specs = [
      { weight: "500", file: "./NotoSansExtraCondensed-Medium.woff2?v=20261226-68" },
      { weight: "600", file: "./NotoSansExtraCondensed-SemiBold.woff2?v=20261226-68" },
      { weight: "700", file: "./NotoSansExtraCondensed-Bold.woff2?v=20261226-68" },
    ];
    wmFontsPromise = Promise.all(
      specs.map(function (sp) {
        var hasDeclared = false;
        try {
          document.fonts.forEach(function (ff) {
            var fam = String(ff.family || "").replace(/["']/g, "").trim().toLowerCase();
            if (fam === "noto sans extracondensed" && String(ff.weight) === sp.weight) {
              hasDeclared = true;
            }
          });
        } catch (_) {}
        if (!hasDeclared && typeof FontFace === "function") {
          try {
            var face = new FontFace(
              "Noto Sans ExtraCondensed",
              'url("' + sp.file + '") format("woff2")',
              { style: "normal", weight: sp.weight, display: "block" }
            );
            document.fonts.add(face);
            return face.load().catch(function () { return null; });
          } catch (_) {}
        }
        return document.fonts
          .load(sp.weight + ' 44px "Noto Sans ExtraCondensed"')
          .catch(function () { return null; });
      })
    ).then(function () {
      wmFontsReady = true;
      frameCache.key = "";
      return true;
    }).catch(function () {
      return false;
    });
    return wmFontsPromise;
  }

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
    saturn: [
      "./logo-saturnus.webp",
      "./logo-Saturnus.webp",
      "./logo-saturnus.png",
      "./logo-saturnus.jpg",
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

  function getTopLogoAlpha() {
    var raw = parseFloat(readStorage(STORAGE_KEY_TOP_LOGO_ALPHA, DEFAULT_CONFIG.topLogoAlpha));
    if (isNaN(raw)) return DEFAULT_CONFIG.topLogoAlpha;
    return Math.max(0, Math.min(1, raw));
  }

  function setTopLogoAlpha(alpha) {
    var num = parseFloat(alpha);
    if (isNaN(num)) return getTopLogoAlpha();
    var clamped = Math.max(0, Math.min(1, num));
    writeStorage(STORAGE_KEY_TOP_LOGO_ALPHA, clamped);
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
      loadFirstLogo(p.saturn),
      ensureCustomTopLogoLoaded(),
      ensureWatermarkFonts(),
    ]).then(function (res) {
      return {
        inkes: res[0],
        k3: res[1],
        helmet: res[2],
        saturn: res[3],
        topLogo: res[4],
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
  function drawSaturnBadge(ctx, cx, cy, r, tplName) {
    var isArmor = isArmorTemplate(tplName);
    var isClean = tplName === "armor_clean";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowColor = "rgba(2, 6, 23, 0.72)";
    ctx.shadowBlur = r * 0.35;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = r * 0.1;

    // Cincin belakang Saturnus
    ctx.save();
    ctx.rotate(-0.34);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.62, r * 0.42, 0, Math.PI, Math.PI * 2);
    ctx.strokeStyle = isClean ? "rgba(255, 255, 255, 0.90)" : "rgba(250, 204, 21, 0.94)";
    ctx.lineWidth = Math.max(1.6, r * 0.2);
    ctx.stroke();
    ctx.restore();

    // Bola planet Saturnus
    var grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    if (isClean) {
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.65, "#e2e8f0");
      grad.addColorStop(1, "#64748b");
    } else if (isArmor) {
      grad.addColorStop(0, "#fef08a");
      grad.addColorStop(0.55, "#eab308");
      grad.addColorStop(1, "#854d0e");
    } else {
      grad.addColorStop(0, "#fde68a");
      grad.addColorStop(0.6, "#f59e0b");
      grad.addColorStop(1, "#9f1239");
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
    ctx.lineWidth = Math.max(1.0, r * 0.08);
    ctx.stroke();

    // Pita tipis pada planet
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
    ctx.fillRect(-r, -r * 0.14, r * 2, r * 0.14);
    ctx.fillRect(-r, r * 0.18, r * 2, r * 0.1);
    ctx.restore();

    // Cincin depan Saturnus
    ctx.save();
    ctx.rotate(-0.34);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.62, r * 0.42, 0, 0, Math.PI);
    ctx.strokeStyle = isClean ? "rgba(255, 255, 255, 0.98)" : "rgba(253, 224, 71, 0.98)";
    ctx.lineWidth = Math.max(1.8, r * 0.22);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawCornerAndEdge(ctx, width, height, u, kodeAsli, tplName, sceneLuma, logos) {
    var isArmor = isArmorTemplate(tplName);
    var isClean = tplName === "armor_clean";
    var sU = u * DEFAULT_CONFIG.stampScale;
    var vU = u * DEFAULT_CONFIG.vertScale;
    var saturnImg = logos && logos.saturn && logos.saturn.naturalWidth > 0 ? logos.saturn : null;

    // 1) Kanan sebelah atas: Logo Saturnus (logo-saturnus.webp jika tersedia, fallback ke drawSaturnBadge) + teks "Saturn verified"
    var saturnR = 13 * sU;
    var saturnSize = saturnR * 2.55;
    var saturnCx = width - 22 * u - (saturnImg ? saturnSize / 2 : saturnR * 1.55);
    var saturnCy = 28 * sU;
    var trRight = saturnImg
      ? (saturnCx - saturnSize / 2 - 8 * sU)
      : (saturnCx - saturnR * 1.95);
    var trTextY = saturnCy;
    var saturnFont = "700 " + 17.5 * sU + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';

    if (saturnImg) {
      var imgRatio = saturnImg.naturalWidth / Math.max(1, saturnImg.naturalHeight);
      var drawW = imgRatio >= 1 ? saturnSize : saturnSize * imgRatio;
      var drawH = imgRatio >= 1 ? saturnSize / imgRatio : saturnSize;
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
      ctx.shadowBlur = 4.5 * sU;
      ctx.shadowOffsetX = 0.6 * sU;
      ctx.shadowOffsetY = 1.0 * sU;
      ctx.drawImage(saturnImg, saturnCx - drawW / 2, saturnCy - drawH / 2, drawW, drawH);
      ctx.restore();
    } else {
      drawSaturnBadge(ctx, saturnCx, saturnCy, saturnR, tplName);
    }

    ctx.save();
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.font = saturnFont;
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.strokeStyle = "rgba(2, 6, 23, 0.88)";
    ctx.lineWidth = Math.max(1.6, 2.8 * sU);
    ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
    ctx.shadowBlur = 4.5 * sU;
    ctx.shadowOffsetX = 0.8 * sU;
    ctx.shadowOffsetY = 1.2 * sU;
    ctx.strokeText("Saturn verified", trRight, trTextY);
    ctx.fillStyle = "#ffffff";
    ctx.fillText("Saturn verified", trRight, trTextY);
    ctx.restore();

    var trBottomY = saturnCy + saturnR + 20 * sU;

    // 2) Kanan samping teks vertikal: "🛡️100% asli terverifikasi sistem" (tanpa garis biru, dengan outline & shadow tipis tegas)
    var vertText = "\uD83D\uDEE1\uFE0F 100% asli terverifikasi sistem";
    var vertFont = "700 " + 15.5 * vU + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';
    ctx.save();
    ctx.font = vertFont;
    var textLen = ctx.measureText(vertText).width;
    var vertHalf = textLen / 2;
    var centerY = height * 0.42;
    var minY = trBottomY + 26 * u + vertHalf;
    var maxY = height - 48 * u - vertHalf;
    if (minY <= maxY) centerY = Math.max(minY, Math.min(maxY, centerY));

    var edgeX = width - 22 * u;

    ctx.translate(edgeX, centerY);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = vertFont;
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.strokeStyle = "rgba(2, 6, 23, 0.88)";
    ctx.lineWidth = Math.max(1.6, 2.6 * vU);
    ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
    ctx.shadowBlur = 4.5 * vU;
    ctx.shadowOffsetX = 0.8 * vU;
    ctx.shadowOffsetY = 1.2 * vU;
    ctx.strokeText(vertText, 0, 0);
    ctx.fillStyle = "#ffffff";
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
    var padTop = 28 * cU;
    var padBottom = 28 * cU;
    var lineH = 60 * cU;
    var subRowH = 54 * cU;
    var rowGap = 16 * cU;
    var subRowGap = 14 * cU;
    var afterClockGap = 24 * cU;
    var beforeCodeGap = 24 * cU;
    var codePillH = 72 * cU;

    // V57: Font ramping Noto Sans ExtraCondensed (offline .woff2)
    var labelFont = "500 " + 44 * cU + "px " + EXTRA_COND_FAMILY;
    var bodyFont = "600 " + 50 * cU + "px " + EXTRA_COND_FAMILY;
    var subMetaFont = "500 " + 45 * cU + "px " + EXTRA_COND_FAMILY;
    var codeFont = "700 " + 34 * cU + "px " + CODE_FONT_FAMILY;

    // V57: Lebar kolom label dinamis agar "Koordinat :" tidak pernah berdempetan
    ctx.font = labelFont;
    var allLabels = ["Waktu", "Personil", "Area", "Alamat", "Koordinat", "Kode Asli"];
    var widestLabelW = 0;
    for (var lbi = 0; lbi < allLabels.length; lbi++) {
      var lbw = ctx.measureText(allLabels[lbi]).width;
      if (lbw > widestLabelW) widestLabelW = lbw;
    }
    var labelW = Math.max(150 * cU, widestLabelW + 22 * cU);
    var colonX = padX + labelW;
    var valX = colonX + 20 * cU;
    var valMaxW = Math.max(240 * cU, cardW - valX - padX - 16 * cU);

    var rawWaktu = String(meta.waktuText || "").trim();
    var timeMatch = rawWaktu.match(/(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s*(?:WIB|WITA|WIT))?)/i);
    var clockText = timeMatch ? timeMatch[1].replace(/\./g, ":") : rawWaktu;
    var datePartText = timeMatch ? rawWaktu.replace(timeMatch[0], "").replace(/^[\s,•\-|]+|[\s,•\-|]+$/g, "") : "";
    if (!datePartText && timeMatch) datePartText = rawWaktu;

    // V57: Sembunyikan label zona waktu (WIB/WITA/WIT) dari tampilan papan; metadata log tetap menyimpan WIB
    var splitClk = clockText.match(/^(\d{1,2}:\d{2}(?::\d{2})?)\s*(WIB|WITA|WIT)?$/i);
    var clockMainText = splitClk ? splitClk[1] : clockText;
    var clockTzText = "";

    var waktuValMaxW = Math.max(240 * cU, cardW - valX - padX - 10 * cU);
    var timeDividerGap = 20 * cU;
    var timeDividerW = 2.6 * cU;
    var dateGap = timeDividerGap * 2 + timeDividerW;
    var clockTzGap = 0;
    var clockSize = 112 * cU;
    var clockTzSize = 0;
    var clockMainFont = "700 " + clockSize + "px " + CLOCK_FONT_FAMILY;
    var clockTzFont = clockMainFont;
    var clockWidth = 0;
    var clockMainWidth = 0;
    var waktuLines = [];

    // Utamakan format 2 baris tanggal yang seimbang (mis. "Jumat, 25" / "Desember 2026")
    var balDateMatch = datePartText.match(/^(.+?,\s*\d{1,2})\s+(.+)$/);

    while (clockSize >= 68 * cU) {
      clockMainFont = "700 " + clockSize + "px " + CLOCK_FONT_FAMILY;
      clockTzFont = clockMainFont;
      ctx.font = clockMainFont;
      clockMainWidth = ctx.measureText(clockMainText).width;
      clockWidth = clockMainWidth;

      var dateAvailW = Math.max(120 * cU, waktuValMaxW - clockWidth - dateGap);
      ctx.font = subMetaFont;
      if (!datePartText) {
        waktuLines = wrapTextLines(ctx, rawWaktu, waktuValMaxW);
      } else if (
        balDateMatch &&
        ctx.measureText(balDateMatch[1]).width <= dateAvailW + 1 &&
        ctx.measureText(balDateMatch[2]).width <= dateAvailW + 1
      ) {
        waktuLines = [balDateMatch[1], balDateMatch[2]];
      } else {
        waktuLines = wrapTextLines(ctx, datePartText, dateAvailW);
      }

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
    var clockRowH = Math.max(102 * cU, clockSize * 0.90, waktuLines.length * dateLineH + 10 * cU);

    // V57: Hitung tinggi baris identik dengan posisi render (zero-drift -> tidak mungkin tumpang tindih)
    var bodyRows = [];
    if (personilLines.length) bodyRows.push({ label: "Personil", lines: personilLines, isSub: false });
    if (areaLines.length) bodyRows.push({ label: "Area", lines: areaLines, isSub: false });
    if (alamatLines.length) bodyRows.push({ label: "Alamat", lines: alamatLines, isSub: true });
    if (coordsLines.length) bodyRows.push({ label: "Koordinat", lines: coordsLines, isSub: true });

    var rowsTotalH = 0;
    for (var ri = 0; ri < bodyRows.length; ri++) {
      var rItem = bodyRows[ri];
      var rH = rItem.isSub ? subRowH : lineH;
      var rG = (ri === bodyRows.length - 1) ? 0 : (rItem.isSub ? subRowGap : rowGap);
      rowsTotalH += rItem.lines.length * rH + rG;
    }

    var codePillTopRel = padTop + clockRowH + afterClockGap + rowsTotalH + beforeCodeGap;
    var bodyH = codePillTopRel + codePillH + padBottom;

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
      subRowGap: subRowGap,
      afterClockGap: afterClockGap,
      beforeCodeGap: beforeCodeGap,
      codePillTopRel: codePillTopRel,
      codePillH: codePillH,
      labelW: labelW,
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
      timeDividerGap: timeDividerGap,
      timeDividerW: timeDividerW,
      dateGap: dateGap,
      subMetaFont: subMetaFont,
      labelFont: labelFont,
      codeFont: codeFont,
      clockText: clockText,
      clockMainText: clockMainText,
      clockTzText: clockTzText,
      clockRowH: clockRowH,
      subRowH: subRowH,
      bodyRows: bodyRows,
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
    var clsWaktuTopY = m.bodyY + m.padTop;
    var clsMidY = clsWaktuTopY + m.clockRowH * 0.5;
    ctx.save();
    ctx.font = m.labelFont || m.bodyFont;
    ctx.fillStyle = t.bodyText;
    ctx.fillText("Waktu", m.cardX + m.padX, clsMidY);
    ctx.fillText(":", m.cardX + m.colonX, clsMidY);
    var clsMainTxt = m.clockMainText || m.clockText || "";
    ctx.save();
    ctx.font = m.clockMainFont || m.clockFont || m.bodyFont;
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.shadowColor = "rgba(0, 0, 0, 0.62)";
    ctx.shadowBlur = 6.5 * cU;
    ctx.strokeStyle = "rgba(2, 6, 23, 0.42)";
    ctx.lineWidth = 2.0 * cU;
    ctx.strokeText(clsMainTxt, m.cardX + m.valX, clsMidY);
    ctx.shadowBlur = 2.8 * cU;
    ctx.shadowOffsetX = 0.7 * cU;
    ctx.shadowOffsetY = 1.3 * cU;
    ctx.fillStyle = STABILO_BLUE;
    ctx.fillText(clsMainTxt, m.cardX + m.valX, clsMidY);
    var clkW = ctx.measureText(clsMainTxt).width;
    ctx.restore();

    var clsDateLines = (m.waktuLines && m.waktuLines.length) ? m.waktuLines : [];
    if (clsDateLines.length) {
      var clsDivGap = m.timeDividerGap || (20 * cU);
      var clsDivW = m.timeDividerW || (2.6 * cU);
      var clsDivX = m.cardX + m.valX + clkW + clsDivGap + clsDivW * 0.5;
      var clsDLineH = m.dateLineH || (48 * cU);
      var clsDateBlockH = clsDateLines.length * clsDLineH;
      var clsDivHalf = Math.min(m.clockRowH * 0.45, Math.max((m.clockSize || 80 * cU) * 0.39, clsDateBlockH * 0.46));
      ctx.save();
      var clsDivGrad = ctx.createLinearGradient(0, clsMidY - clsDivHalf, 0, clsMidY + clsDivHalf);
      clsDivGrad.addColorStop(0.0, "rgba(125, 211, 252, 0.16)");
      clsDivGrad.addColorStop(0.22, "rgba(56, 189, 248, 0.78)");
      clsDivGrad.addColorStop(0.50, "rgba(125, 211, 252, 0.88)");
      clsDivGrad.addColorStop(0.78, "rgba(56, 189, 248, 0.78)");
      clsDivGrad.addColorStop(1.0, "rgba(125, 211, 252, 0.16)");
      ctx.strokeStyle = clsDivGrad;
      ctx.lineWidth = clsDivW;
      ctx.lineCap = "round";
      ctx.shadowColor = "rgba(56, 189, 248, 0.72)";
      ctx.shadowBlur = 6 * cU;
      ctx.beginPath();
      ctx.moveTo(clsDivX, clsMidY - clsDivHalf);
      ctx.lineTo(clsDivX, clsMidY + clsDivHalf);
      ctx.stroke();
      ctx.restore();

      ctx.font = m.subMetaFont || m.bodyFont;
      ctx.fillStyle = "#0f172a";
      var dateX = m.cardX + m.valX + clkW + (m.dateGap || (clsDivGap * 2 + clsDivW));
      var clsDateStartY = clsDateLines.length === 1
        ? clsMidY
        : clsWaktuTopY + (m.clockRowH - clsDateBlockH) / 2 + clsDLineH * 0.5;
      for (var cdi = 0; cdi < clsDateLines.length; cdi++) {
        ctx.fillText(clsDateLines[cdi], dateX, clsDateStartY + cdi * clsDLineH);
      }
    }
    ctx.restore();

    var rowTop = clsWaktuTopY + m.clockRowH + (m.afterClockGap || (24 * cU));
    var clsRows = m.bodyRows || [];
    for (var cri = 0; cri < clsRows.length; cri++) {
      var cr = clsRows[cri];
      var crH = cr.isSub ? m.subRowH : m.lineH;
      var crGap = (cri === clsRows.length - 1) ? 0 : (cr.isSub ? (m.subRowGap || 14 * cU) : m.rowGap);
      var crFont = cr.isSub ? (m.subMetaFont || m.bodyFont) : m.bodyFont;
      var crFirstMidY = rowTop + crH * 0.5;

      ctx.font = m.labelFont || m.bodyFont;
      ctx.fillStyle = t.bodyText;
      ctx.fillText(cr.label, m.cardX + m.padX, crFirstMidY);
      ctx.fillText(":", m.cardX + m.colonX, crFirstMidY);

      ctx.font = crFont;
      var usePill = (cr.label === "Personil" || cr.label === "Area") && cr.lines.length > 0;
      if (usePill) {
        var maxLineW = 0;
        for (var j = 0; j < cr.lines.length; j++) {
          var lw = ctx.measureText(cr.lines[j]).width;
          if (lw > maxLineW) maxLineW = lw;
        }
        var pPadX = 10 * cU;
        var pPadY = 2 * cU;
        var pX = m.cardX + m.valX - pPadX;
        var pY = rowTop + pPadY;
        var pW = Math.min(maxLineW + pPadX * 2, m.cardW - m.valX - m.padX + pPadX * 2);
        var pH = cr.lines.length * crH - pPadY * 2;
        var pR = 8 * cU;
        ctx.save();
        drawRoundedRect(ctx, pX, pY, pW, pH, pR);
        ctx.fillStyle = DARK_GLASS_PILL_BG;
        ctx.fill();
        ctx.strokeStyle = DARK_GLASS_BORDER;
        ctx.lineWidth = 1.2 * cU;
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.58)";
        ctx.shadowBlur = 2.8 * cU;
        ctx.shadowOffsetX = 0.8 * cU;
        ctx.shadowOffsetY = 1.4 * cU;
        ctx.fillStyle = STABILO_BLUE;
        for (var i = 0; i < cr.lines.length; i++) {
          ctx.fillText(cr.lines[i], m.cardX + m.valX, rowTop + crH * (i + 0.5));
        }
        ctx.restore();
      } else {
        ctx.fillStyle = t.bodyText;
        for (var i = 0; i < cr.lines.length; i++) {
          ctx.fillText(cr.lines[i], m.cardX + m.valX, rowTop + crH * (i + 0.5));
        }
      }
      rowTop += cr.lines.length * crH + crGap;
      if (cri < clsRows.length - 1) {
        ctx.fillStyle = t.rowDivider;
        ctx.fillRect(m.cardX + m.padX, rowTop - crGap / 2 - 0.5 * cU, m.cardW - m.padX * 2, 1 * cU);
      }
    }

    var pillCenterY = m.bodyY + (m.codePillTopRel || (rowTop - m.bodyY + (m.beforeCodeGap || 24 * cU))) + m.codePillH / 2;
    ctx.font = m.labelFont || m.bodyFont;
    ctx.fillStyle = t.bodyText;
    ctx.fillText("Kode Asli", m.cardX + m.padX, pillCenterY);
    ctx.fillText(":", m.cardX + m.colonX, pillCenterY);

    var clsCodePadX = 22 * cU;
    var clsCodeSize = 34 * cU;
    ctx.font = "700 " + clsCodeSize + "px " + CODE_FONT_FAMILY;
    var clsCodeW = ctx.measureText(meta.kodeAsli).width;
    var clsMaxInnerW = Math.max(120 * cU, m.valMaxW + 8 * cU - clsCodePadX * 2);
    if (clsCodeW > clsMaxInnerW) {
      clsCodeSize = Math.max(20 * cU, clsCodeSize * (clsMaxInnerW / clsCodeW));
      ctx.font = "700 " + clsCodeSize + "px " + CODE_FONT_FAMILY;
      clsCodeW = ctx.measureText(meta.kodeAsli).width;
    }
    var pillW = Math.min(m.valMaxW + 8 * cU, clsCodeW + clsCodePadX * 2);
    var pillX = m.cardX + m.valX - 4 * cU;
    var pillY = pillCenterY - m.codePillH / 2;

    drawRoundedRect(ctx, pillX, pillY, pillW, m.codePillH, 10 * cU);
    ctx.fillStyle = t.pillWhite;
    ctx.fill();
    ctx.strokeStyle = t.yellowLineSoft;
    ctx.lineWidth = 1.8 * cU;
    ctx.stroke();

    ctx.fillStyle = "#000000";
    ctx.fillText(meta.kodeAsli, pillX + clsCodePadX, pillCenterY);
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
      "v68",
      resolvedHeader,
      tplName,
      Math.round(m.cardW),
      Math.round(m.cardH),
      wmFontsReady ? "f1" : "f0",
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



    // 4) V59: 3 garis kecil tepi biru neon dihapus sesuai permintaan (garis emas horizontal header tetap aktif)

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
      var cleanPadX = 16 * cU;
      var cleanMaxW = w - m.padX * 2 - cleanPadX * 2 + 12 * cU;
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
      var silX = x + m.padX - 12 * cU;
      var silH = hdrH * 0.68;
      var silY = y + (hdrH - silH) / 2;
      var silW = Math.min(w - (m.padX - 12 * cU) * 2, cTotalW + cleanPadX * 2);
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

      // Kata kedua: Krem tegas + outer shadow gelap tipis (V58 anti silau putih) + outline emas menyala
      var cBX = cStartX + cAW + cGap;
      octx.save();
      octx.save();
      octx.lineWidth = 10.6 * cU;
      octx.strokeStyle = "rgba(15, 23, 42, 0.56)";
      octx.shadowColor = "rgba(0, 0, 0, 0.74)";
      octx.shadowBlur = 8 * cU;
      octx.strokeText(cB, cBX, cCenterY);
      octx.restore();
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

  function drawRoundedPolygon(ctx, pts, r) {
    var n = pts.length;
    if (n < 3) return;
    ctx.beginPath();
    var startX = (pts[n - 1][0] + pts[0][0]) * 0.5;
    var startY = (pts[n - 1][1] + pts[0][1]) * 0.5;
    ctx.moveTo(startX, startY);
    for (var i = 0; i < n; i++) {
      var prev = pts[(i - 1 + n) % n];
      var curr = pts[i];
      var next = pts[(i + 1) % n];
      var dx1 = curr[0] - prev[0];
      var dy1 = curr[1] - prev[1];
      var dx2 = next[0] - curr[0];
      var dy2 = next[1] - curr[1];
      var d1 = Math.sqrt(dx1 * dx1 + dy1 * dy1);
      var d2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);
      var cr = Math.max(0, Math.min(r, d1 * 0.45, d2 * 0.45));
      ctx.arcTo(curr[0], curr[1], next[0], next[1], cr);
    }
    ctx.closePath();
  }

  function drawArmorCard(ctx, m, meta, logos, tplName, sceneLuma) {
    var t = tplName === "armor_clean" ? TEMPLATES.armor_clean : TEMPLATES.armor;
    var cU = m.cU;
    var panelAlpha = getPanelAlpha();
    var hAlpha = getHelmetAlpha();
    getCustomBg();
    var activeBgImg = (customBgImg && customBgImg.complete && customBgImg.naturalWidth > 0) ? customBgImg : logos.helmet;
    var luma = sceneLuma || { hdr: 0.50, grid: [0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50] };
    var gridL = (luma.grid && luma.grid.length === 8) ? luma.grid : [0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50];

    // V59: Tanpa kotak gelap Auto-Scrim penuh (header & body bersih; panel maroon hanya muncul jika slider > 0%)
    var layer = getOrBuildArmorStaticLayer(m, logos, tplName, meta.headerTitle);
    ctx.drawImage(layer.canvas, m.cardX - layer.pad, m.cardY - layer.pad);

    // Hitung luminance efektif per sel 4x2 (dipakai hanya untuk menyesuaikan kepekatan tiap strip teks)
    var ovStats = (hAlpha > 0.02 && activeBgImg)
      ? getOverlayGridStats(activeBgImg, m.cardW, m.bodyH, cU)
      : { luma: [0, 0, 0, 0, 0, 0, 0, 0], cov: [0, 0, 0, 0, 0, 0, 0, 0] };
    var pCoverBody = 0.88 * panelAlpha;
    var effGrid = [];
    for (var gi = 0; gi < 8; gi++) {
      var l1 = gridL[gi] * (1 - pCoverBody) + 0.06 * pCoverBody;
      var ovCov = ovStats.cov[gi] || 0;
      var ovL = ovStats.luma[gi] || 0;
      var effOvA = Math.min(1, hAlpha * ovCov);
      effGrid.push((ovCov > 0.01) ? (l1 * (1 - effOvA) + ovL * effOvA) : l1);
    }

    function sampleRegionLuma(rx, ry, rw, rh) {
      var cw = Math.max(1, m.cardW / 4);
      var ch = Math.max(1, m.bodyH / 2);
      var c0 = Math.max(0, Math.min(3, Math.floor((rx - m.cardX) / cw)));
      var c1 = Math.max(0, Math.min(3, Math.floor((rx + rw - m.cardX) / cw)));
      var r0 = Math.max(0, Math.min(1, Math.floor((ry - m.bodyY) / ch)));
      var r1 = Math.max(0, Math.min(1, Math.floor((ry + rh - m.bodyY) / ch)));
      var sum = 0;
      var cnt = 0;
      var mx = 0;
      for (var rr = r0; rr <= r1; rr++) {
        for (var cc = c0; cc <= c1; cc++) {
          var v = effGrid[rr * 4 + cc];
          sum += v;
          if (v > mx) mx = v;
          cnt++;
        }
      }
      if (!cnt) return 0.50;
      return 0.45 * (sum / cnt) + 0.55 * mx;
    }

    function stripFillColor(rx, ry, rw, rh) {
      var effL = sampleRegionLuma(rx, ry, rw, rh);
      // 0.48 di area gelap/panel maroon -> 0.72 hanya di baris yang menimpa jendela/logo putih silau
      var a = Math.max(0.48, Math.min(0.72, 0.48 + 0.24 * Math.max(0, Math.min(1, effL))));
      return rgbaStr(10, 16, 28, a);
    }

    var stripPadX = 12 * cU;
    var stripPadY = 2 * cU;
    var stripLeftX = m.cardX + m.padX - stripPadX;
    var stripMaxRight = m.cardX + m.cardW - stripPadX;
    var stripRadius = 9 * cU;

    function drawStripRect(sx, sy, sw, sh, sr) {
      if (sw <= 2 || sh <= 2) return;
      ctx.save();
      drawRoundedRect(ctx, sx, sy, sw, sh, sr);
      ctx.shadowColor = "rgba(0, 0, 0, 0.26)";
      ctx.shadowBlur = 4.5 * cU;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 1.4 * cU;
      ctx.fillStyle = stripFillColor(sx, sy, sw, sh);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = STRIP_BORDER_COLOR;
      ctx.lineWidth = 1.0 * cU;
      ctx.stroke();
      ctx.restore();
    }

    function drawSteppedStrip(pts, minX, minY, spanW, spanH, sr) {
      ctx.save();
      drawRoundedPolygon(ctx, pts, sr);
      ctx.shadowColor = "rgba(0, 0, 0, 0.26)";
      ctx.shadowBlur = 4.5 * cU;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 1.4 * cU;
      ctx.fillStyle = stripFillColor(minX, minY, spanW, spanH);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = STRIP_BORDER_COLOR;
      ctx.lineWidth = 1.0 * cU;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = m.bodyFont;
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;

    // V59: Teks di atas strip kaca gelap — cukup halo halus + micro-stroke tipis + tight shadow agar tetap ramping & tajam
    function drawReadableText(txt, tx, ty, fillColor, isSub) {
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.48)";
      ctx.shadowBlur = (isSub ? 5.5 : 7.0) * cU;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = fillColor;
      ctx.fillText(txt, tx, ty);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = "rgba(2, 6, 23, 0.36)";
      ctx.lineWidth = (isSub ? 1.3 : 1.75) * cU;
      ctx.strokeText(txt, tx, ty);
      ctx.restore();

      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
      ctx.shadowBlur = 2.4 * cU;
      ctx.shadowOffsetX = 0.6 * cU;
      ctx.shadowOffsetY = 1.1 * cU;
      ctx.fillStyle = fillColor;
      ctx.fillText(txt, tx, ty);
      ctx.restore();
    }

    // 1) Baris Waktu (label + jam + garis pembatas neon + tanggal menyatu dalam 1 strip kaca gelap)
    var waktuTopY = m.bodyY + m.padTop;
    var clockMidY = waktuTopY + m.clockRowH * 0.5;
    var mainTxt = m.clockMainText || m.clockText || "";
    var mainSz = m.clockSize || 96 * cU;
    var dateLines = (m.waktuLines && m.waktuLines.length) ? m.waktuLines : [];

    ctx.font = m.clockMainFont || m.clockFont || m.bodyFont;
    var totalClkW = ctx.measureText(mainTxt).width;
    var divGap = m.timeDividerGap || (20 * cU);
    var divW = m.timeDividerW || (2.6 * cU);
    var dateGapEff = m.dateGap || (divGap * 2 + divW);
    var dateX = m.cardX + m.valX + totalClkW + dateGapEff;
    var maxDateW = 0;
    if (dateLines.length) {
      ctx.font = m.subMetaFont || m.bodyFont;
      for (var dmi = 0; dmi < dateLines.length; dmi++) {
        var dw = ctx.measureText(dateLines[dmi]).width;
        if (dw > maxDateW) maxDateW = dw;
      }
    }
    var wStripRight = dateLines.length
      ? (dateX + maxDateW + stripPadX)
      : (m.cardX + m.valX + totalClkW + stripPadX);
    var wStripW = Math.min(wStripRight - stripLeftX, stripMaxRight - stripLeftX);
    var wStripY = waktuTopY + stripPadY;
    var wStripH = m.clockRowH - stripPadY * 2;
    drawStripRect(stripLeftX, wStripY, wStripW, wStripH, 12 * cU);

    ctx.save();
    ctx.font = m.labelFont || m.bodyFont;
    drawReadableText("Waktu", m.cardX + m.padX, clockMidY, t.labelGold, true);
    drawReadableText(":", m.cardX + m.colonX, clockMidY, t.labelGold, true);

    ctx.font = m.clockMainFont || m.clockFont || m.bodyFont;
    drawReadableText(mainTxt, m.cardX + m.valX, clockMidY, STABILO_BLUE, false);

    if (dateLines.length) {
      var divX = m.cardX + m.valX + totalClkW + divGap + divW * 0.5;
      var dLineH = m.dateLineH || (48 * cU);
      var dateBlockH = dateLines.length * dLineH;
      var divHalf = Math.min(m.clockRowH * 0.43, Math.max(mainSz * 0.38, dateBlockH * 0.45));

      ctx.save();
      var divGrad = ctx.createLinearGradient(0, clockMidY - divHalf, 0, clockMidY + divHalf);
      divGrad.addColorStop(0.0, "rgba(125, 211, 252, 0.16)");
      divGrad.addColorStop(0.22, "rgba(56, 189, 248, 0.80)");
      divGrad.addColorStop(0.50, "rgba(125, 211, 252, 0.92)");
      divGrad.addColorStop(0.78, "rgba(56, 189, 248, 0.80)");
      divGrad.addColorStop(1.0, "rgba(125, 211, 252, 0.16)");
      ctx.strokeStyle = divGrad;
      ctx.lineWidth = divW;
      ctx.lineCap = "round";
      ctx.shadowColor = "rgba(56, 189, 248, 0.82)";
      ctx.shadowBlur = 7 * cU;
      ctx.beginPath();
      ctx.moveTo(divX, clockMidY - divHalf);
      ctx.lineTo(divX, clockMidY + divHalf);
      ctx.stroke();
      ctx.restore();

      ctx.font = m.subMetaFont || m.bodyFont;
      var dateStartY = dateLines.length === 1
        ? clockMidY
        : waktuTopY + Math.max(dLineH * 0.5, (m.clockRowH - dateBlockH) / 2 + dLineH * 0.5);
      for (var dli = 0; dli < dateLines.length; dli++) {
        drawReadableText(dateLines[dli], dateX, dateStartY + dli * dLineH, "#f8fafc", true);
      }
    }
    ctx.restore();

    // 2) Baris Isi (Personil, Area, Alamat, Koordinat) — label + isi menyatu dalam strip mengikuti panjang teks
    var rowTop = waktuTopY + m.clockRowH + (m.afterClockGap || (24 * cU));
    var armRows = m.bodyRows || [];
    for (var ari = 0; ari < armRows.length; ari++) {
      var ar = armRows[ari];
      var arH = ar.isSub ? m.subRowH : m.lineH;
      var arGap = (ari === armRows.length - 1) ? 0 : (ar.isSub ? (m.subRowGap || 14 * cU) : m.rowGap);
      var arFont = ar.isSub ? (m.subMetaFont || m.bodyFont) : m.bodyFont;
      var firstMidY = rowTop + arH * 0.5;
      var isHighlightRow = (ar.label === "Personil" || ar.label === "Area") && ar.lines.length > 0;
      var valColor = isHighlightRow ? STABILO_BLUE : "#ffffff";

      ctx.font = arFont;
      var lineRights = [];
      var maxRight = stripLeftX + stripRadius * 3;
      for (var li = 0; li < ar.lines.length; li++) {
        var lw = ctx.measureText(ar.lines[li]).width;
        var lr = Math.min(m.cardX + m.valX + lw + stripPadX, stripMaxRight);
        lineRights.push(lr);
        if (lr > maxRight) maxRight = lr;
      }

      if (ar.lines.length === 1) {
        drawStripRect(stripLeftX, rowTop + stripPadY, maxRight - stripLeftX, arH - stripPadY * 2, stripRadius);
      } else if (ar.lines.length === 2) {
        var x0 = stripLeftX;
        var xValS = m.cardX + m.valX - stripPadX;
        var x1 = lineRights[0];
        var x2 = Math.max(xValS + stripRadius * 2.5, lineRights[1]);
        if (Math.abs(x1 - x2) <= stripRadius * 2.2) {
          var snapX = Math.max(x1, x2);
          x1 = snapX;
          x2 = snapX;
        }
        if (xValS - x0 <= stripRadius * 2.2) {
          xValS = x0;
        }
        var sy0 = rowTop + stripPadY;
        var syMid = rowTop + arH;
        var sy1 = rowTop + arH * 2 - stripPadY;
        var poly = [
          [x0, sy0],
          [x1, sy0],
        ];
        if (x2 !== x1) {
          poly.push([x1, syMid], [x2, syMid]);
        }
        poly.push([x2, sy1], [xValS, sy1]);
        if (xValS !== x0) {
          poly.push([xValS, syMid], [x0, syMid]);
        }
        drawSteppedStrip(poly, x0, sy0, maxRight - x0, sy1 - sy0, stripRadius);
      } else if (ar.lines.length > 2) {
        drawStripRect(stripLeftX, rowTop + stripPadY, maxRight - stripLeftX, ar.lines.length * arH - stripPadY * 2, stripRadius);
      }

      ctx.font = m.labelFont || m.bodyFont;
      drawReadableText(ar.label, m.cardX + m.padX, firstMidY, t.labelGold, true);
      drawReadableText(":", m.cardX + m.colonX, firstMidY, t.labelGold, true);

      ctx.font = arFont;
      for (var i = 0; i < ar.lines.length; i++) {
        drawReadableText(ar.lines[i], m.cardX + m.valX, rowTop + arH * (i + 0.5), valColor, ar.isSub);
      }
      rowTop += ar.lines.length * arH + arGap;
    }

    // 3) Baris Kode Asli — strip kaca gelap menyatu rata dengan kotak putih solid [ WDH-... ]
    var pillCenterY = m.bodyY + (m.codePillTopRel || (rowTop - m.bodyY + (m.beforeCodeGap || 24 * cU))) + m.codePillH / 2;
    var armCodePadX = 22 * cU;
    var armCodeSize = 34 * cU;
    var armCodeFont = "700 " + armCodeSize + "px " + CODE_FONT_FAMILY;
    ctx.font = armCodeFont;
    var armCodeW = ctx.measureText(meta.kodeAsli).width;
    var armMaxInnerW = Math.max(120 * cU, m.valMaxW + 8 * cU - armCodePadX * 2);
    if (armCodeW > armMaxInnerW) {
      armCodeSize = Math.max(20 * cU, armCodeSize * (armMaxInnerW / armCodeW));
      armCodeFont = "700 " + armCodeSize + "px " + CODE_FONT_FAMILY;
      ctx.font = armCodeFont;
      armCodeW = ctx.measureText(meta.kodeAsli).width;
    }
    var pillW = Math.min(m.valMaxW + 8 * cU, armCodeW + armCodePadX * 2);
    var pillX = m.cardX + m.valX - 4 * cU;
    var pillY = pillCenterY - m.codePillH / 2;

    var codeStripRight = pillX + 8 * cU;
    drawStripRect(stripLeftX, pillY, codeStripRight - stripLeftX, m.codePillH, stripRadius);

    ctx.font = m.labelFont || m.bodyFont;
    drawReadableText("Kode Asli", m.cardX + m.padX, pillCenterY, t.labelGold, true);
    drawReadableText(":", m.cardX + m.colonX, pillCenterY, t.labelGold, true);

    ctx.font = armCodeFont;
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
    ctx.fillStyle = "#000000";
    ctx.fillText(meta.kodeAsli, pillX + armCodePadX, pillCenterY);
    ctx.restore();

    ctx.restore();
  }

  function drawCustomTopLogo(ctx, m, u, tplName, logos) {
    getCustomTopLogo();
    var img = (customTopLogoImg && customTopLogoImg.complete && customTopLogoImg.naturalWidth > 0)
      ? customTopLogoImg
      : (logos && logos.topLogo && logos.topLogo.complete && logos.topLogo.naturalWidth > 0 ? logos.topLogo : null);
    if (!img) return;
    var alpha = getTopLogoAlpha();
    if (alpha <= 0.005) return;

    var cU = m.cU;
    var isClean = tplName === "armor_clean";
    // Sejajar rata kiri dengan pembungkus teks judul laporan (silX pada armor_clean)
    var anchorX = isClean ? (m.cardX + m.padX - 12 * cU) : m.cardX;
    // Mepet tepat di atas tepi atas pembungkus judul laporan (silY pada armor_clean)
    var anchorBottomY = isClean
      ? (m.cardY + (m.headerH - m.headerH * 0.68) / 2)
      : m.cardY;
    var gap = 10 * cU;
    var maxW = 360 * cU;
    var maxH = Math.min(300 * cU, Math.max(40 * u, anchorBottomY - gap - 16 * u));

    var nw = img.naturalWidth;
    var nh = img.naturalHeight;
    if (!nw || !nh || maxW <= 0 || maxH <= 0) return;

    var scale = Math.min(maxW / nw, maxH / nh);
    var drawW = nw * scale;
    var drawH = nh * scale;
    var drawX = anchorX;
    var drawY = anchorBottomY - gap - drawH;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = 5 * cU;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2 * cU;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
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

    var metrics = computeCardMetrics(ctx, width, height, u, resolvedMeta, tplName);
    var sceneLuma = getSceneLuma(ctx, width, height, metrics);

    drawCornerAndEdge(ctx, width, height, u, resolvedMeta.kodeAsli, tplName, sceneLuma, logos);

    if (isArmorTemplate(tplName)) {
      drawArmorCard(ctx, metrics, resolvedMeta, logos, tplName, sceneLuma);
    } else {
      drawClassicCard(ctx, metrics, resolvedMeta, logos, sceneLuma);
    }

    drawCustomTopLogo(ctx, metrics, u, tplName, logos);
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
    getCustomTopLogo: getCustomTopLogo,
    setCustomTopLogo: setCustomTopLogo,
    getTopLogoAlpha: getTopLogoAlpha,
    setTopLogoAlpha: setTopLogoAlpha,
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
    loadFonts: ensureWatermarkFonts,
    getJakartaParts: getJakartaParts,
    formatWaktuWib: formatWaktuWib,
    generateVerifyCode: generateVerifyCode,
    drawMediaCover: drawMediaCover,
    drawMediaFit: drawMediaFit,
    draw: draw,
  };

  root.WdhWatermark = api;
  if (typeof document !== "undefined") {
    ensureWatermarkFonts();
    getCustomTopLogo();
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
