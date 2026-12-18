/**
 * watermark.js — Renderer Watermark Tunggal (Identik untuk FOTO & VIDEO)
 * CS In-House Institut Kesehatan Widya Dharma Husada (InKes WDH)
 *
 * Kompatibel dengan <script src="./watermark.js"></script> (window.WdhWatermark)
 * tanpa build step maupun ES module CORS issues.
 *
 * Tata letak:
 *  - Kanan Atas  : CS-INKES WDH / 100% Asli • Terverifikasi Sistem (tanpa logo)
 *  - Tepi Kanan  : Teks vertikal -90°: "WDH-YYYYMMDD-XXXXXX  •  CS-INKES WDH 100% Asli"
 *  - Kiri Bawah  : Kartu identitas soft translucent:
 *                  Header maroon lembut transparan (rgba(128, 0, 32, 0.72) -> rgba(96, 12, 36, 0.66))
 *                  Garis bingkai & pemisah kuning lembut (rgba(253, 224, 71, 0.78))
 *                  Body biru muda lembut transparan (rgba(186, 230, 253, 0.56) -> rgba(224, 242, 254, 0.48))
 *                  Logo asli InKes WDH (kiri) & K3 (kanan), Kode Asli dalam kotak putih lembut
 */
(function (root) {
  "use strict";

  var DEFAULT_ADDRESS =
    "Jl. Pajajaran No.1, Pamulang Bar., Kec. Pamulang, Kota Tangerang Selatan, Banten 15417";

  // Pusat pengaturan warna papan keterangan watermark (soft & transparan)
  var WM_THEME = {
    headerMaroon: "rgba(128, 0, 32, 0.72)",      // maroon lembut transparan
    headerMaroonEnd: "rgba(96, 12, 36, 0.66)",   // gradasi halus ke sisi kanan
    yellowLine: "rgba(253, 224, 71, 0.78)",      // kuning lembut (tidak menyilaukan)
    yellowLineSoft: "rgba(253, 224, 71, 0.55)",  // aksen tipis ring logo & pill kode
    bodyLightBlue: "rgba(186, 230, 253, 0.56)",  // biru muda halus transparan
    bodyTintBottom: "rgba(224, 242, 254, 0.48)", // gradasi lembut ke bawah
    solidWhite: "#ffffff",
    pillWhite: "rgba(255, 255, 255, 0.88)",
    bodyText: "#0f172a",                         // hitam kebiruan lembut (tajam untuk OCR)
    rowDivider: "rgba(15, 23, 42, 0.10)",        // garis pemisah tipis antar baris
    greenDark: "#0b6b5d",
  };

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
    var fallbackColor = opts.fallbackColor || "#800020";

    ctx.save();
    if (showBackdrop) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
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
      ctx.font = "800 " + Math.max(8, r * 0.48) + "px system-ui, Arial, sans-serif";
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
   * Muat logo InKes & K3 SEKALI saat halaman dibuka (jangan di dalam loop video).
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
    ]).then(function (results) {
      return {
        inkes: results[0],
        k3: results[1],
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
    for (var i = 0; i < parts.length; i++) {
      map[parts[i].type] = parts[i].value;
    }

    var numMonthFmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    var ymd = numMonthFmt.format(d);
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

  function draw(ctx, width, height, meta, logos) {
    meta = meta || {};
    logos = logos || {};

    var u = Math.min(width, height) / 1080;
    var waktuText = meta.waktuText || formatWaktuWib(new Date(), false);
    var personilText = meta.personilText || "Personil • AREA";
    var alamatText = meta.alamatText || DEFAULT_ADDRESS;
    var kodeAsli = meta.kodeAsli || "WDH-00000000-XXXXXX";

    ctx.save();
    ctx.textBaseline = "middle";

    // =========================================================================
    // 1) POJOK KANAN ATAS: CS-INKES WDH / 100% Asli • Terverifikasi Sistem (tanpa logo)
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
    var subText = "100% Asli • Terverifikasi Sistem";

    ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
    ctx.shadowBlur = 8 * u;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2 * u;
    ctx.textAlign = "right";

    ctx.font = line1Font;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(wdhText, trRight, trLine1Y);
    ctx.fillStyle = "#fde047";
    ctx.fillText(csText, trRight - wdhW, trLine1Y);

    ctx.font = line2Font;
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.fillText(subText, trRight, trLine2Y);

    var trBottomY = trLine2Y + 14 * u;

    // =========================================================================
    // 2) TEKS VERTIKAL TEPI KANAN (shadow & outline halus agar jelas di latar terang)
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
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(0, 0, 0, 0.88)";
    ctx.shadowBlur = 9 * u;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1.5 * u;
    ctx.lineWidth = 2.6 * u;
    ctx.strokeStyle = "rgba(15, 23, 42, 0.56)";
    ctx.strokeText(vertText, 0, 0);
    ctx.fillStyle = "rgba(255, 255, 255, 0.98)";
    ctx.fillText(vertText, 0, 0);
    ctx.restore();

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    // =========================================================================
    // 3) KARTU IDENTITAS POJOK KIRI BAWAH (Soft Translucent Aesthetic)
    //    Lebar dioptimalkan agar Waktu berdetik (HH:mm:ss WIB) muat 1 baris rapi
    // =========================================================================
    var borderW = 2.4 * u;
    var cardW = Math.min(650 * u, width - 64 * u);
    var headerH = 102 * u;
    var radius = 20 * u;
    var cardX = 18 * u;
    var padX = 20 * u;
    var padTop = 18 * u;
    var padBottom = 18 * u;
    var lineH = 28 * u;
    var rowGap = 10 * u;

    var labelW = 116 * u;
    var colonX = cardX + padX + labelW;
    var valX = colonX + 18 * u;
    var valMaxW = cardX + cardW - valX - 18 * u;

    var bodyFont = "700 " + 20 * u + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';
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
    var cardY = Math.max(18 * u, height - cardH - 22 * u);
    var bodyY = cardY + headerH;

    // Bayangan lembut agar kartu tampak mengambang halus
    ctx.save();
    ctx.shadowColor = "rgba(15, 23, 42, 0.28)";
    ctx.shadowBlur = 18 * u;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 6 * u;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
    ctx.fill();
    ctx.restore();

    // Klip isi kartu agar sudut membulat rapi
    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.clip();

    // 3a) Header maroon transparan dengan gradasi halus
    var hdrGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
    hdrGrad.addColorStop(0, WM_THEME.headerMaroon);
    hdrGrad.addColorStop(1, WM_THEME.headerMaroonEnd);
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(cardX, cardY, cardW, headerH);

    // 3b) Body biru muda halus transparan dengan gradasi lembut
    var bodyGrad = ctx.createLinearGradient(cardX, bodyY, cardX, bodyY + bodyH);
    bodyGrad.addColorStop(0, WM_THEME.bodyLightBlue);
    bodyGrad.addColorStop(1, WM_THEME.bodyTintBottom);
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(cardX, bodyY, cardW, bodyH);

    // 3c) Garis pemisah kuning lembut antara header & body
    ctx.fillStyle = WM_THEME.yellowLine;
    ctx.fillRect(cardX, bodyY - 1.5 * u, cardW, 2.8 * u);

    ctx.restore();

    // 3d) Garis bingkai luar kuning lembut tipis & halus
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, radius);
    ctx.strokeStyle = WM_THEME.yellowLine;
    ctx.lineWidth = borderW;
    ctx.stroke();

    // Logo kiri (InKes WDH) & logo kanan (K3) dengan ring kuning lembut tipis
    var logoR = 33 * u;
    drawCircleLogo(ctx, logos.inkes, cardX + 54 * u, cardY + headerH / 2, logoR, {
      backdrop: true,
      padRatio: 0.12,
      ringColor: WM_THEME.yellowLineSoft,
      ringWidth: 1.8 * u,
      fallbackText: "WDH",
      fallbackColor: "#800020",
    });
    drawCircleLogo(ctx, logos.k3, cardX + cardW - 54 * u, cardY + headerH / 2, logoR, {
      backdrop: true,
      padRatio: 0.12,
      ringColor: WM_THEME.yellowLineSoft,
      ringWidth: 1.8 * u,
      fallbackText: "K3",
      fallbackColor: "#15803d",
    });

    // Judul header tengah dengan bayangan teks tipis agar tetap nyaman dibaca
    ctx.save();
    ctx.textAlign = "center";
    ctx.shadowColor = "rgba(0, 0, 0, 0.25)";
    ctx.shadowBlur = 4 * u;
    ctx.fillStyle = WM_THEME.solidWhite;
    ctx.font = "800 " + 28.5 * u + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';
    ctx.fillText("InKes WDH", cardX + cardW / 2, cardY + headerH * 0.41);

    ctx.fillStyle = "#fde047";
    ctx.font = "700 " + 15.5 * u + 'px "Inter", system-ui, -apple-system, Arial, sans-serif';
    ctx.fillText("LAPORAN CS-INKES", cardX + cardW / 2, cardY + headerH * 0.71);
    ctx.restore();

    // Render baris info (2 kolom)
    ctx.textAlign = "left";
    ctx.font = bodyFont;
    var curY = bodyY + padTop + lineH / 2;

    function drawRow(label, lines) {
      ctx.fillStyle = WM_THEME.bodyText;
      ctx.fillText(label, cardX + padX, curY);
      ctx.fillText(":", colonX, curY);
      for (var i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], valX, curY + i * lineH);
      }
      curY += lines.length * lineH + rowGap;

      // Garis pemisah tipis antar baris agar rapi & mudah dipindai
      ctx.fillStyle = WM_THEME.rowDivider;
      ctx.fillRect(cardX + padX, curY - rowGap / 2 - 0.5 * u, cardW - padX * 2, 1 * u);
    }

    drawRow("Waktu", waktuLines);
    drawRow("Personil", personilLines);
    drawRow("Alamat", alamatLines);

    // Baris terakhir: Kode Asli dalam kotak putih lembut monospace
    var pillCenterY = bodyY + bodyH - padBottom - codePillH / 2;
    ctx.fillStyle = WM_THEME.bodyText;
    ctx.font = bodyFont;
    ctx.fillText("Kode Asli", cardX + padX, pillCenterY);
    ctx.fillText(":", colonX, pillCenterY);

    var codeFont = "800 " + 20 * u + "px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.font = codeFont;
    var codeTextW = ctx.measureText(kodeAsli).width;
    var pillX = valX - 4 * u;
    var pillW = Math.min(valMaxW + 8 * u, codeTextW + 22 * u);
    var pillY = pillCenterY - codePillH / 2;

    drawRoundedRect(ctx, pillX, pillY, pillW, codePillH, 8 * u);
    ctx.fillStyle = WM_THEME.pillWhite;
    ctx.fill();
    ctx.strokeStyle = WM_THEME.yellowLineSoft;
    ctx.lineWidth = 1.5 * u;
    ctx.stroke();

    ctx.fillStyle = WM_THEME.bodyText;
    ctx.fillText(kodeAsli, pillX + 11 * u, pillCenterY);

    ctx.restore();
  }

  var api = {
    DEFAULT_ADDRESS: DEFAULT_ADDRESS,
    DEFAULT_LOGO_PATHS: DEFAULT_LOGO_PATHS,
    THEME: WM_THEME,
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
