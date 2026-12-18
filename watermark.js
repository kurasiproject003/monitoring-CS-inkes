/**
 * watermark.js — Renderer Watermark Tunggal (100% mengikuti layout Web Induk)
 * Identik untuk foto index.html, foto lapor.html, serta foto & video kamera.html.
 */
(function (root) {
  "use strict";

  var DEFAULT_ADDRESS =
    "Jl. Pajajaran No.1, Pamulang Bar., Kec. Pamulang, Kota Tangerang Selatan, Banten 15417";

  var DEFAULT_LOGO_PATHS = {
    inkes: [
      "./logo-INKES.webp",
      "./logo-INKES.png",
      "./logo-INKES.jpg",
      "./notif-icon.png",
      "./notif-icon.webp",
      "./notif-icon.jpg",
      "./logo-inkes.webp",
      "./logo-inkes.png",
    ],
    k3: [
      "./logo-K3.png",
      "./logo-K3.webp",
      "./logo-K3.jpg",
      "./logo-K3.jpeg",
      "./logo-K3.svg",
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

  function getImgDims(img) {
    if (!img) return { w: 0, h: 0 };
    var w = img.naturalWidth || img.width || 0;
    var h = img.naturalHeight || img.height || 0;
    return { w: w, h: h };
  }

  function drawRoundRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawFallbackK3Logo(ctx, cx, cy, radius) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = "#16a34a";

    var teeth = 11;
    var outerR = radius * 0.92;
    var innerR = radius * 0.72;
    ctx.beginPath();
    for (var i = 0; i < teeth * 2; i++) {
      var r = i % 2 === 0 ? outerR : innerR;
      var angle = (i * Math.PI) / teeth - Math.PI / 2;
      var x = Math.cos(angle) * r;
      var y = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#16a34a";
    var armW = radius * 0.24;
    var armL = radius * 0.78;
    ctx.fillRect(-armW / 2, -armL / 2, armW, armL);
    ctx.fillRect(-armL / 2, -armW / 2, armL, armW);
    ctx.restore();
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    var clean = String(text == null ? "" : text).trim();
    if (!clean) return ["-"];
    var words = clean.split(/\s+/);
    var lines = [];
    var current = "";
    for (var i = 0; i < words.length; i++) {
      var word = words[i];
      var test = current ? current + " " + word : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines.length ? lines : ["-"];
  }

  function loadImageOnce(src) {
    return new Promise(function (resolve) {
      if (!src) {
        resolve(null);
        return;
      }
      var img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = function () {
        var d = getImgDims(img);
        resolve(d.w > 0 && d.h > 0 ? img : null);
      };
      img.onerror = function () {
        resolve(null);
      };
      img.src = src;
    });
  }

  function loadFirstLogo(candidates) {
    var list = Array.isArray(candidates) ? candidates : [candidates];
    var idx = 0;
    function tryNext() {
      if (idx >= list.length) return Promise.resolve(null);
      var src = list[idx++];
      return loadImageOnce(src).then(function (img) {
        if (img) return img;
        return tryNext();
      });
    }
    return tryNext();
  }

  var cachedLogosPromise = null;

  function loadLogos(paths) {
    if (!paths && cachedLogosPromise) return cachedLogosPromise;
    var p = Object.assign({}, DEFAULT_LOGO_PATHS, paths || {});
    var promise = Promise.all([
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
    if (!paths) cachedLogosPromise = promise;
    return promise;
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

    var numFmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    var ymd = numFmt.format(d).split("-");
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
      waktuPhoto:
        map.weekday + ", " + ymd[2] + " " + map.month + " " + ymd[0] + " " + hour + ":" + map.minute + " WIB",
      waktuVideo:
        map.weekday + ", " + ymd[2] + " " + map.month + " " + ymd[0] + " " + hour + ":" + map.minute + ":" + map.second + " WIB",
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

  function draw(ctx, canvasW, canvasH, meta, logos) {
    meta = meta || {};
    logos = logos || {};

    var logoLeft = logos.inkes || logos.logoLeft || null;
    var logoK3 = logos.k3 || logos.logoK3 || null;
    var logoCs = logos.csInkes || logos.logoCs || null;

    var waktuText = meta.waktuText || meta.waktu || formatWaktuWib(new Date(), false);
    var personilWithArea =
      meta.personilText ||
      (meta.area ? String(meta.personil || "Personil") + " • " + String(meta.area) : String(meta.personil || "Personil"));
    var alamatText = meta.alamatText || meta.alamat || DEFAULT_ADDRESS;
    var authCode = meta.kodeAsli || meta.verifyCode || "WDH-2026-ASLI";
    var topRightBackdrop = meta.topRightLogoBackdrop !== false;

    var baseDim = Math.min(canvasW, canvasH);

    // =========================================================================
    // 1) POJOK KANAN ATAS: [Logo CS-InKes]  CS-INKES WDH / 100% Asli • Terverifikasi Sistem
    // =========================================================================
    ctx.save();
    var topMargin = Math.round(baseDim * 0.044);
    var rightMargin = Math.round(baseDim * 0.026);
    var brandSize = Math.round(baseDim * 0.032);
    var subSize = Math.round(baseDim * 0.019);
    var subGap = Math.round(baseDim * 0.029);
    var subText = "100% Asli • Terverifikasi Sistem";

    ctx.shadowColor = "rgba(0, 0, 0, 0.82)";
    ctx.shadowBlur = Math.round(baseDim * 0.008);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.round(baseDim * 0.002);

    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "right";
    ctx.font = "800 " + brandSize + "px sans-serif";
    var wdhW = ctx.measureText(" WDH").width;
    var brandLineW = ctx.measureText("CS-INKES WDH").width;

    ctx.fillStyle = "#ffffff";
    ctx.fillText(" WDH", canvasW - rightMargin, topMargin);

    ctx.fillStyle = "#facc15";
    ctx.fillText("CS-INKES", canvasW - rightMargin - wdhW, topMargin);

    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.font = "600 " + subSize + "px sans-serif";
    var subLineW = ctx.measureText(subText).width;
    ctx.fillText(subText, canvasW - rightMargin, topMargin + subGap);

    var textBlockW = Math.max(brandLineW, subLineW);
    var csLogoR = Math.max(14, Math.round(baseDim * 0.027));
    var csLogoGap = Math.max(8, Math.round(baseDim * 0.013));
    var csLogoCx = canvasW - rightMargin - textBlockW - csLogoGap - csLogoR;
    var csLogoCy = Math.max(
      csLogoR + Math.round(baseDim * 0.01),
      Math.round(topMargin + (subGap - brandSize * 0.72 + subSize * 0.18) / 2)
    );

    ctx.save();
    if (topRightBackdrop) {
      ctx.beginPath();
      ctx.arc(csLogoCx, csLogoCy, csLogoR, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "rgba(253, 224, 71, 0.88)";
      ctx.lineWidth = Math.max(1.5, Math.round(baseDim * 0.002));
      ctx.stroke();
    }

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    ctx.beginPath();
    ctx.arc(csLogoCx, csLogoCy, csLogoR, 0, Math.PI * 2);
    ctx.clip();

    var csDims = getImgDims(logoCs);
    if (csDims.w > 0 && csDims.h > 0) {
      var csPad = topRightBackdrop ? csLogoR * 0.10 : 0;
      var csBox = (csLogoR - csPad) * 2;
      var csRatio = Math.min(csBox / csDims.w, csBox / csDims.h);
      var csW = csDims.w * csRatio;
      var csH = csDims.h * csRatio;
      ctx.drawImage(logoCs, csLogoCx - csW / 2, csLogoCy - csH / 2, csW, csH);
    } else {
      ctx.fillStyle = "#0b6b5d";
      ctx.font = "800 " + Math.max(8, Math.round(csLogoR * 0.48)) + "px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("CS", csLogoCx, csLogoCy);
    }
    ctx.restore();

    var trBottomY = Math.max(topMargin + subGap + Math.round(subSize * 0.5), csLogoCy + csLogoR);
    ctx.restore();

    // =========================================================================
    // 2) TEKS VERTIKAL TEPI KANAN
    // =========================================================================
    ctx.save();
    var sideFontSize = Math.max(13, Math.round(baseDim * 0.0185));
    var verifyLabel = authCode + "  •  CS-INKES WDH 100% Asli";
    var sideX = canvasW - Math.round(baseDim * 0.016);

    ctx.font = "700 " + sideFontSize + "px monospace";
    var halfVertLen = ctx.measureText(verifyLabel).width / 2;
    var sideCenterY = Math.round(canvasH * 0.5);
    var minCenterY = trBottomY + Math.round(baseDim * 0.024) + halfVertLen;
    var maxCenterY = canvasH - Math.round(baseDim * 0.024) - halfVertLen;
    if (minCenterY <= maxCenterY) {
      sideCenterY = Math.max(minCenterY, Math.min(maxCenterY, sideCenterY));
    }

    ctx.translate(sideX, sideCenterY);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.shadowColor = "rgba(0, 0, 0, 0.80)";
    ctx.shadowBlur = Math.max(4, Math.round(baseDim * 0.006));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;

    ctx.fillStyle = "#ffffff";
    ctx.fillText(verifyLabel, 0, 0);
    ctx.restore();

    // =========================================================================
    // 3) KARTU IDENTITAS POJOK KIRI BAWAH (100% desain Web Induk)
    // =========================================================================
    var cardW = Math.min(Math.round(baseDim * 0.53), canvasW - Math.round(baseDim * 0.058));
    var padX = Math.round(baseDim * 0.022);
    var padY = Math.round(baseDim * 0.016);
    var headerH = Math.round(baseDim * 0.105);
    var fontSize = Math.round(baseDim * 0.0205);
    var lineH = Math.round(baseDim * 0.0285);
    var rowGap = Math.round(baseDim * 0.0085);
    var cornerRadius = Math.round(baseDim * 0.022);

    ctx.font = "700 " + fontSize + "px sans-serif";
    var labelColW = Math.round(baseDim * 0.124);
    var colonGap = Math.round(baseDim * 0.016);
    var valMaxW = cardW - padX * 2 - labelColW - colonGap;

    var waktuLines = wrapCanvasText(ctx, waktuText, valMaxW);
    var personilLines = wrapCanvasText(ctx, personilWithArea, valMaxW);
    var alamatLines = wrapCanvasText(ctx, alamatText, valMaxW);
    var kodeLines = [authCode];

    var totalLines = waktuLines.length + personilLines.length + alamatLines.length + kodeLines.length;
    var bodyH = padY * 2 + totalLines * lineH + rowGap * 3;
    var cardH = headerH + bodyH;
    var cardX = Math.round(baseDim * 0.024);
    var cardY = Math.max(Math.round(baseDim * 0.016), canvasH - cardH - Math.round(baseDim * 0.024));

    ctx.save();
    drawRoundRectPath(ctx, cardX, cardY, cardW, cardH, cornerRadius);
    ctx.clip();

    // Header hijau teal semi-transparan
    var hdrGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
    hdrGrad.addColorStop(0, "rgba(13, 110, 102, 0.78)");
    hdrGrad.addColorStop(1, "rgba(17, 94, 89, 0.82)");
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(cardX, cardY, cardW, headerH);

    // Garis aksen kuning emas
    var accentH = Math.max(2, Math.round(baseDim * 0.0035));
    ctx.fillStyle = "#facc15";
    ctx.fillRect(cardX, cardY + headerH - accentH, cardW, accentH);

    // Body putih semi-transparan
    var bodyY = cardY + headerH;
    ctx.fillStyle = "rgba(255, 255, 255, 0.56)";
    ctx.fillRect(cardX, bodyY, cardW, bodyH);

    var logoBoxSize = Math.round(headerH * 0.70);
    var leftLogoX = cardX + padX;
    var headerCenterX = cardX + Math.round(cardW / 2);

    // Teks header tengah
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = Math.round(baseDim * 0.004);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 " + Math.round(baseDim * 0.0255) + "px sans-serif";
    ctx.fillText("InKes WDH", headerCenterX, cardY + Math.round(headerH * 0.37));

    ctx.fillStyle = "#fde047";
    ctx.font = "700 " + Math.round(baseDim * 0.0155) + "px sans-serif";
    ctx.fillText("LAPORAN CS-INKES", headerCenterX, cardY + Math.round(headerH * 0.70));
    ctx.restore();

    // Baris informasi body
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    var curRowTopY = bodyY + padY;

    var rows = [
      { label: "Waktu", lines: waktuLines, isCode: false },
      { label: "Personil", lines: personilLines, isCode: false },
      { label: "Alamat", lines: alamatLines, isCode: false },
      { label: "Kode Asli", lines: kodeLines, isCode: true },
    ];

    for (var rIdx = 0; rIdx < rows.length; rIdx++) {
      var row = rows[rIdx];
      var firstLineCenterY = curRowTopY + lineH / 2;

      ctx.fillStyle = "#000000";
      ctx.font = "700 " + fontSize + "px sans-serif";
      ctx.fillText(row.label, cardX + padX, firstLineCenterY);
      ctx.fillText(":", cardX + padX + labelColW, firstLineCenterY);

      var valStartX = cardX + padX + labelColW + colonGap;
      if (row.isCode) {
        ctx.font = "800 " + fontSize + "px monospace";
        for (var cIdx = 0; cIdx < row.lines.length; cIdx++) {
          var codeLine = row.lines[cIdx];
          var codeCenterY = curRowTopY + cIdx * lineH + lineH / 2;
          var textW = ctx.measureText(codeLine).width;
          var boxPadX = Math.round(fontSize * 0.48);
          var boxH = Math.round(fontSize * 1.48);
          var boxW = Math.min(valMaxW, Math.round(textW + boxPadX * 2));
          var boxX = valStartX;
          var boxY = Math.round(codeCenterY - boxH / 2);

          ctx.fillStyle = "#ffffff";
          ctx.fillRect(boxX, boxY, boxW, boxH);

          ctx.fillStyle = "#000000";
          ctx.fillText(codeLine, boxX + boxPadX, codeCenterY);
        }
      } else {
        ctx.fillStyle = "#000000";
        ctx.font = "700 " + fontSize + "px sans-serif";
        for (var lIdx = 0; lIdx < row.lines.length; lIdx++) {
          var lineCenterY = curRowTopY + lIdx * lineH + lineH / 2;
          ctx.fillText(row.lines[lIdx], valStartX, lineCenterY);
        }
      }

      curRowTopY += row.lines.length * lineH + rowGap;

      if (rIdx < rows.length - 1) {
        var divY = Math.round(curRowTopY - rowGap / 2);
        ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
        ctx.fillRect(cardX + padX, divY, cardW - padX * 2, 1);
      }
    }
    ctx.restore();

    // Garis tepi luar kartu
    ctx.save();
    drawRoundRectPath(ctx, cardX, cardY, cardW, cardH, cornerRadius);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
    ctx.lineWidth = Math.max(1.2, baseDim * 0.002);
    ctx.stroke();
    ctx.restore();

    // Kotak putih membulat Logo InKes (kiri) & Logo K3 (kanan)
    var logoBoxY = cardY + Math.round((headerH - logoBoxSize) / 2);
    var rightLogoX = cardX + cardW - padX - logoBoxSize;
    var logoBoxRad = Math.round(logoBoxSize * 0.24);

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffffff";
    drawRoundRectPath(ctx, leftLogoX, logoBoxY, logoBoxSize, logoBoxSize, logoBoxRad);
    ctx.fill();
    drawRoundRectPath(ctx, rightLogoX, logoBoxY, logoBoxSize, logoBoxSize, logoBoxRad);
    ctx.fill();

    var leftDims = getImgDims(logoLeft);
    if (leftDims.w > 0 && leftDims.h > 0) {
      var lPad = Math.round(logoBoxSize * 0.12);
      var lMax = logoBoxSize - lPad * 2;
      var lScale = Math.min(lMax / leftDims.w, lMax / leftDims.h);
      var lW = leftDims.w * lScale;
      var lH = leftDims.h * lScale;
      ctx.drawImage(
        logoLeft,
        leftLogoX + (logoBoxSize - lW) / 2,
        logoBoxY + (logoBoxSize - lH) / 2,
        lW,
        lH
      );
    }

    var k3Dims = getImgDims(logoK3);
    if (k3Dims.w > 0 && k3Dims.h > 0) {
      var kPad = Math.round(logoBoxSize * 0.12);
      var kMax = logoBoxSize - kPad * 2;
      var kScale = Math.min(kMax / k3Dims.w, kMax / k3Dims.h);
      var kW = k3Dims.w * kScale;
      var kH = k3Dims.h * kScale;
      ctx.drawImage(
        logoK3,
        rightLogoX + (logoBoxSize - kW) / 2,
        logoBoxY + (logoBoxSize - kH) / 2,
        kW,
        kH
      );
    } else {
      drawFallbackK3Logo(
        ctx,
        rightLogoX + logoBoxSize / 2,
        logoBoxY + logoBoxSize / 2,
        logoBoxSize * 0.42
      );
    }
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
    drawFallbackK3Logo: drawFallbackK3Logo,
    draw: draw,
  };

  root.WdhWatermark = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
