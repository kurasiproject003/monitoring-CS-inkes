/**
 * watermark.js — Renderer Watermark Tunggal (Identik untuk FOTO & VIDEO)
 * CS In-House Institut Kesehatan Widya Dharma Husada (InKes WDH)
 *
 * Kompatibel dengan <script src="./watermark.js"></script> (window.WdhWatermark)
 * tanpa build step maupun ES module CORS issues.
 *
 * Tata letak (disesuaikan dengan foto acuan & posisi logo CS-InKes):
 *  - Kanan Atas  : [Logo CS-InKes]  CS-INKES WDH / 100% Asli • Terverifikasi Sistem
 *  - Tepi Kanan  : Teks vertikal -90°: "WDH-YYYYMMDD-XXXXXX  •  CS-INKES WDH 100% Asli"
 *  - Kiri Bawah  : Kartu identitas:
 *                  Header teal: [Logo InKes WDH] | InKes WDH / LAPORAN CS-INKES | [Logo K3]
 *                  Garis aksen kuning emas (#eab308)
 *                  Body biru muda semi-transparan dengan teks hitam: Waktu, Personil, Alamat, Kode Asli (kotak putih)
 */
(function (root) {
  "use strict";

  var DEFAULT_ADDRESS =
    "Jl. Pajajaran No.1, Pamulang Bar., Kec. Pamulang, Kota Tangerang Selatan, Banten 15417";

  // Aset lokal di root repositori monitoring-CS-inkes (same-origin, aman untuk canvas.toBlob & captureStream)
  var DEFAULT_LOGO_PATHS = {
    inkes: [
      "./logo-INKES.webp",
      "./logo-INKES.png",
      "./logo-INKES.jpg",
      "./notif-icon.png",
      "./notif-icon.webp",
      "./logo-inkes.webp",
      "./logo-inkes.png",
    ],
    k3: [
      "./logo-K3.png",
      "./logo-K3.webp",
      "./logo-K3.jpg",
      "./logo-k3.png",
      "./logo-k3.webp",
      "./logo-k3.jpg",
      "./logo-k3.jpeg",
      "./logo-k3.svg",
    ],
    csInkes: [
      "./logo-CS-INHOUSE.webp",
      "./logo-CS-INKES.webp",
      "./logo-CS-INHOUSE.png",
      "./logo-CS-INKES.png",
      "./logo-cs-inhouse.webp",
      "./logo-cs-inkes.webp",
      "./logo-cs-inhouse.png",
      "./logo-cs-inkes.png",
    ],
  };

  function drawRoundedRect(ctx, x, y, w, h, r) {
    var rad =
      typeof r === "number"
        ? { tl: r, tr: r, br: r, bl: r }
        : { tl: r.tl || 0, tr: r.tr || 0, br: r.br || 0, bl: r.bl || 0 };

    ctx.beginPath();
    ctx.moveTo(x + rad.tl, y);
    ctx.lineTo(x + w - rad.tr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad.tr);
    ctx.lineTo(x + w, y + h - rad.br);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad.br, y + h);
    ctx.lineTo(x + rad.bl, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad.bl);
    ctx.lineTo(x, y + rad.tl);
    ctx.quadraticCurveTo(x, y, x + rad.tl, y);
    ctx.closePath();
  }

  function wrapTextLines(ctx, text, maxWidth) {
    var clean = String(text == null ? "" : text).trim();
    if (!clean) return ["-"];
    var words = clean.split(/\s+/);
    var lines = [];
    var line = "";

    for (var i = 0; i < words.length; i++) {
      var word = words[i];
      var test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines.length ? lines : ["-"];
  }

  function drawCircleLogo(ctx, img, cx, cy, r, opts) {
    opts = opts || {};
    var showBackdrop = opts.backdrop !== false;
    var padRatio = typeof opts.padRatio === "number" ? opts.padRatio : 0.12;
    var fallbackText = opts.fallbackText || "";
    var fallbackColor = opts.fallbackColor || "#0b6b5d";

    ctx.save();
    if (showBackdrop) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      if (opts.ringColor) {
        ctx.strokeStyle = opts.ringColor;
        ctx.lineWidth = opts.ringWidth || 1.5;
        ctx.stroke();
      }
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
    } else if (fallbackText) {
      ctx.fillStyle = fallbackColor;
      ctx.font = "800 " + Math.max(8, r * 0.48) + 'px system-ui, Arial, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fallbackText, cx, cy);
    }

    ctx.restore();
  }

  function loadImageOnce(src) {
    return new Promise(function (resolve) {
      if (!src) {
        resolve(null);
        return;
      }
      var img = new Image();
      img.decoding = "async";
      img.onload = function () {
        resolve(img);
      };
      img.onerror = function () {
        resolve(null);
      };
      img.src = src;
    });
  }

  /**
   * Muat ketiga logo SEKALI saat halaman kamera dibuka (jangan di dalam loop video).
   */
  function loadFirstLogo(candidates) {
    var list = Array.isArray(candidates) ? candidates : [candidates];
    var idx = 0;
    function tryNext() {
      if (idx >= list.length) return Promise.resolve(null);
      var src = list[idx++];
      return loadImageOnce(src).then(function (img) {
        if (img && img.naturalWidth > 0) return img;
        return tryNext();
      });
    }
    return tryNext();
  }

  function loadLogos(paths) {
    var p = Object.assign({}, DEFAULT_LOGO_PATHS, paths || {});
    return Promise.all([
      loadFirstLogo(p.inkes),
      loadFirstLogo(p.k3),
      loadFirstLogo(p.csInkes),
    ]).then(function (results) {
      return {
        inkes: results[0],
        k3: results[1],
        csInkes: results[2],
      };
    });
  }

  /**
   * Format waktu WIB (Asia/Jakarta) dalam Bahasa Indonesia.
   * Contoh foto  : "Kamis, 17 Desember 2026 22:56 WIB"
   * Contoh video : "Kamis, 17 Desember 2026 22:56:14 WIB"
   */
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
    for (var i = 0; i < parts.length; i++) {
      map[parts[i].type] = parts[i].value;
    }

    var numMonthFmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    var ymd = numMonthFmt.format(d); // YYYY-MM-DD
    var ymdParts = ymd.split("-");
    var hour = map.hour === "24" ? "00" : map.hour;

    return {
      weekday: map.weekday,
      day: ymdParts[2],
      monthNum: ymdParts[1],
      monthName: map.month,
      year: ymdParts[0],
      hour: hour,
      minute: map.minute,
      second: map.second,
      dateKey: ymdParts[0] + "-" + ymdParts[1] + "-" + ymdParts[2],
      compactDate: ymdParts[0] + ymdParts[1] + ymdParts[2],
      monthFolder: map.month + " " + ymdParts[0],
      dateFolder: map.weekday + ", " + ymdParts[2] + "-" + ymdParts[1] + "-" + ymdParts[0],
      timeHm: hour + ":" + map.minute,
      timeHms: hour + ":" + map.minute + ":" + map.second,
      fileTime: hour + "-" + map.minute,
      waktuPhoto:
        map.weekday +
        ", " +
        ymdParts[2] +
        " " +
        map.month +
        " " +
        ymdParts[0] +
        " " +
        hour +
        ":" +
        map.minute +
        " WIB",
      waktuVideo:
        map.weekday +
        ", " +
        ymdParts[2] +
        " " +
        map.month +
        " " +
        ymdParts[0] +
        " " +
        hour +
        ":" +
        map.minute +
        ":" +
        map.second +
        " WIB",
    };
  }

  function formatWaktuWib(date, includeSeconds) {
    var parts = getJakartaParts(date);
    return includeSeconds ? parts.waktuVideo : parts.waktuPhoto;
  }

  /**
   * Generate Kode Keaslian: WDH-YYYYMMDD-XXXXXX
   * Menghindari karakter ambigu (0/O/1/I) agar OCR cek.html lebih akurat.
   */
  function generateVerifyCode(date) {
    var parts = getJakartaParts(date);
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var suffix = "";
    if (root.crypto && root.crypto.getRandomValues) {
      var buf = new Uint8Array(6);
      root.crypto.getRandomValues(buf);
      for (var i = 0; i < 6; i++) {
        suffix += alphabet.charAt(buf[i] % alphabet.length);
      }
    } else {
      for (var j = 0; j < 6; j++) {
        suffix += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
      }
    }
    return "WDH-" + parts.compactDate + "-" + suffix;
  }

  /**
   * Gambar sumber media (<video> atau <img>) dengan perilaku object-fit: cover
   * sehingga proporsi kamera tidak pernah gepeng atau tertarik.
   */
  function drawMediaCover(ctx, media, destW, destH, mirrorX) {
    var srcW = media.videoWidth || media.naturalWidth || media.width || 0;
    var srcH = media.videoHeight || media.naturalHeight || media.height || 0;
    if (!srcW || !srcH) return;

    var srcRatio = srcW / srcH;
    var destRatio = destW / destH;
    var sx = 0;
    var sy = 0;
    var sw = srcW;
    var sh = srcH;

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

  /**
   * Gambar seluruh template watermark InKes WDH ke canvas 2D.
   * Panggil setelah drawMediaCover() agar watermark selalu tajam & tidak ikut mirror.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} width
   * @param {number} height
   * @param {object} meta { waktuText, personilText, alamatText, kodeAsli, topRightLogoBackdrop }
   * @param {object} logos { inkes, k3, csInkes }
   */
  function draw(ctx, width, height, meta, logos) {
    meta = meta || {};
    logos = logos || {};

    var u = Math.min(width, height) / 1080;
    var waktuText = meta.waktuText || formatWaktuWib(new Date(), false);
    var personilText = meta.personilText || "Personil • AREA";
    var alamatText = meta.alamatText || DEFAULT_ADDRESS;
    var kodeAsli = meta.kodeAsli || "WDH-00000000-XXXXXX";
    var topRightBackdrop = meta.topRightLogoBackdrop !== false;

    ctx.save();
    ctx.textBaseline = "middle";

    // =========================================================================
    // 1) POJOK KANAN ATAS: [Logo CS-InKes]  CS-INKES WDH / 100% Asli • Terverifikasi Sistem
    // =========================================================================
    var trRight = width - 22 * u;
    var trLine1Y = 34 * u;
    var trLineGap = 27 * u;
    var trLine2Y = trLine1Y + trLineGap;

    var line1Font = "800 " + 32 * u + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';
    var line2Font = "700 " + 18.5 * u + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';

    ctx.font = line1Font;
    var wdhText = "WDH";
    var csText = "CS-INKES ";
    var wdhW = ctx.measureText(wdhText).width;
    var line1W = ctx.measureText(csText + wdhText).width;

    ctx.font = line2Font;
    var subText = "100% Asli • Terverifikasi Sistem";
    var line2W = ctx.measureText(subText).width;

    var textBlockW = Math.max(line1W, line2W);

    // Bayangan teks agar terbaca di latar gelap maupun terang
    ctx.shadowColor = "rgba(0, 0, 0, 0.80)";
    ctx.shadowBlur = 8 * u;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2 * u;
    ctx.textAlign = "right";

    // Baris 1: CS-INKES (kuning) + WDH (putih)
    ctx.font = line1Font;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(wdhText, trRight, trLine1Y);
    ctx.fillStyle = "#fde047";
    ctx.fillText(csText, trRight - wdhW, trLine1Y);

    // Baris 2: 100% Asli • Terverifikasi Sistem
    ctx.font = line2Font;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(subText, trRight, trLine2Y);

    // Logo CS-InKes tepat di sebelah kiri blok tulisan CS-INKES
    var csLogoR = 27 * u;
    var csLogoGap = 14 * u;
    var csLogoCx = trRight - textBlockW - csLogoGap - csLogoR;
    var csLogoCy = (trLine1Y + trLine2Y) / 2;

    drawCircleLogo(ctx, logos.csInkes, csLogoCx, csLogoCy, csLogoR, {
      backdrop: topRightBackdrop,
      padRatio: topRightBackdrop ? 0.10 : 0,
      ringColor: topRightBackdrop ? "rgba(253, 224, 71, 0.85)" : null,
      ringWidth: 2 * u,
      fallbackText: "CS",
      fallbackColor: "#0b6b5d",
    });

    var trBottomY = Math.max(trLine2Y + 14 * u, csLogoCy + csLogoR);

    // =========================================================================
    // 2) TEKS VERTIKAL TEPI KANAN
    // =========================================================================
    var vertText = kodeAsli + "  •  CS-INKES WDH 100% Asli";
    var vertFont = "700 " + 18.5 * u + "px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.font = vertFont;
    var vertHalfLen = ctx.measureText(vertText).width / 2;
    var vertCenterY = height * 0.43;
    var minVertY = trBottomY + 26 * u + vertHalfLen;
    var maxVertY = height - 28 * u - vertHalfLen;
    if (minVertY <= maxVertY) {
      vertCenterY = Math.max(minVertY, Math.min(maxVertY, vertCenterY));
    }

    ctx.save();
    ctx.translate(width - 18 * u, vertCenterY);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.font = vertFont;
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.fillText(vertText, 0, 0);
    ctx.restore();

    // Nonaktifkan bayangan agar kartu identitas tajam & optimal untuk OCR cek.html
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    // =========================================================================
    // 3) KARTU IDENTITAS POJOK KIRI BAWAH
    // =========================================================================
    var cardW = Math.min(580 * u, width - 58 * u); // selalu beri ruang untuk teks vertikal tepi kanan
    var headerH = 104 * u;
    var radius = 18 * u;
    var cardX = 16 * u;
    var padX = 20 * u;
    var padTop = 20 * u;
    var padBottom = 18 * u;
    var lineH = 29 * u;
    var rowGap = 10 * u;

    var labelW = 132 * u;
    var colonX = cardX + padX + labelW;
    var valX = colonX + 20 * u;
    var valMaxW = cardX + cardW - valX - 18 * u;

    var bodyFont = "700 " + 21 * u + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';
    ctx.font = bodyFont;

    var waktuLines = wrapTextLines(ctx, waktuText, valMaxW);
    var personilLines = wrapTextLines(ctx, personilText, valMaxW);
    var alamatLines = wrapTextLines(ctx, alamatText, valMaxW);

    var codePillH = 38 * u;
    var bodyH =
      padTop +
      waktuLines.length * lineH +
      rowGap +
      personilLines.length * lineH +
      rowGap +
      alamatLines.length * lineH +
      rowGap +
      codePillH +
      padBottom;

    var cardH = headerH + bodyH;
    var cardY = Math.max(16 * u, height - cardH - 22 * u);

    // Subtle outer elevation shadow for whole card
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = 14 * u;
    ctx.shadowOffsetY = 4 * u;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.fillStyle = "rgba(0, 0, 0, 0.01)";
    ctx.fill();
    ctx.restore();

    // Header hijau teal tua
    var grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
    grad.addColorStop(0, "#0b6b5d");
    grad.addColorStop(1, "#0f5c4e");
    drawRoundedRect(ctx, cardX, cardY, cardW, headerH, { tl: radius, tr: radius });
    ctx.fillStyle = grad;
    ctx.fill();

    // Logo kiri (InKes WDH) & logo kanan (K3)
    var logoR = 35 * u;
    drawCircleLogo(ctx, logos.inkes, cardX + 54 * u, cardY + headerH / 2, logoR, {
      backdrop: true,
      padRatio: 0.12,
      fallbackText: "WDH",
      fallbackColor: "#0b6b5d",
    });
    drawCircleLogo(ctx, logos.k3, cardX + cardW - 54 * u, cardY + headerH / 2, logoR, {
      backdrop: true,
      padRatio: 0.12,
      fallbackText: "K3",
      fallbackColor: "#15803d",
    });

    // Judul header tengah
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 " + 29 * u + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';
    ctx.fillText("InKes WDH", cardX + cardW / 2, cardY + headerH * 0.42);

    ctx.fillStyle = "#fde047";
    ctx.font = "800 " + 15.5 * u + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';
    ctx.fillText("LAPORAN CS-INKES", cardX + cardW / 2, cardY + headerH * 0.72);

    // Body kartu (biru muda transparan + teks hitam)
    var bodyY = cardY + headerH;
    drawRoundedRect(ctx, cardX, bodyY, cardW, bodyH, { br: radius, bl: radius });
    ctx.fillStyle = "rgba(186, 230, 253, 0.78)";
    ctx.fill();

    // Garis aksen kuning/emas tipis di perbatasan header & body
    ctx.fillStyle = "#eab308";
    ctx.fillRect(cardX, bodyY - 2 * u, cardW, 4 * u);

    // Render baris info (2 kolom)
    ctx.textAlign = "left";
    ctx.font = bodyFont;
    var curY = bodyY + padTop + lineH / 2;

    function drawRow(label, lines) {
      ctx.fillStyle = "#000000";
      ctx.fillText(label, cardX + padX, curY);
      ctx.fillText(":", colonX, curY);
      for (var i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], valX, curY + i * lineH);
      }
      curY += lines.length * lineH + rowGap;
    }

    drawRow("Waktu", waktuLines);
    drawRow("Personil", personilLines);
    drawRow("Alamat", alamatLines);

    // Baris terakhir: Kode Asli dalam kotak putih monospace
    var pillCenterY = bodyY + bodyH - padBottom - codePillH / 2;
    ctx.fillStyle = "#000000";
    ctx.font = bodyFont;
    ctx.fillText("Kode Asli", cardX + padX, pillCenterY);
    ctx.fillText(":", colonX, pillCenterY);

    var codeFont = "800 " + 20.5 * u + "px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.font = codeFont;
    var codeTextW = ctx.measureText(kodeAsli).width;
    var pillX = valX - 4 * u;
    var pillW = Math.min(valMaxW + 8 * u, codeTextW + 22 * u);
    var pillY = pillCenterY - codePillH / 2;

    drawRoundedRect(ctx, pillX, pillY, pillW, codePillH, 7 * u);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
    ctx.lineWidth = 1.5 * u;
    ctx.stroke();

    ctx.fillStyle = "#000000";
    ctx.fillText(kodeAsli, pillX + 11 * u, pillCenterY);

    ctx.restore();
  }

  var api = {
    DEFAULT_ADDRESS: DEFAULT_ADDRESS,
    DEFAULT_LOGO_PATHS: DEFAULT_LOGO_PATHS,
    loadLogos: loadLogos,
    getJakartaParts: getJakartaParts,
    formatWaktuWib: formatWaktuWib,
    generateVerifyCode: generateVerifyCode,
    drawMediaCover: drawMediaCover,
    draw: draw,
  };

  root.WdhWatermark = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
