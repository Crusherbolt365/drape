"use strict";
/* Drape — try-on commerce with a measurement-based fit verdict.
   Fit engine and Clothsy adapter are pure/exportable for tests;
   DOM wiring runs only in a browser. */

/* ---------------- catalogue ----------------
   Size charts give body-measurement ranges in cm per size.
   intendedEase: garment dimension minus body dimension the pattern
   is cut for, per measurement point. weights: which point decides
   the garment when sizes disagree. */
const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

const GARMENTS = [
  {
    id: "dress",
    name: "Bias-cut midi dress",
    meta: "Woven viscose · below-knee",
    title: "Bias-cut midi dress",
    kind: "dress",
    points: ["chest", "waist", "hip"],
    weights: { chest: 0.35, waist: 0.3, hip: 0.35 },
    intendedEase: { chest: 6, waist: 5, hip: 8 },
    lengthCm: 118,
    chart: {
      XS: { chest: [76, 81], waist: [58, 63], hip: [84, 89] },
      S:  { chest: [82, 87], waist: [64, 69], hip: [90, 95] },
      M:  { chest: [88, 94], waist: [70, 76], hip: [96, 102] },
      L:  { chest: [95, 101], waist: [77, 83], hip: [103, 109] },
      XL: { chest: [102, 109], waist: [84, 91], hip: [110, 117] },
      XXL:{ chest: [110, 118], waist: [92, 100], hip: [118, 126] }
    },
    fabrics: [
      { name: "Oxblood", hex: "#722f37" },
      { name: "Moss", hex: "#5b6236" },
      { name: "Ink navy", hex: "#26324a" },
      { name: "Marigold", hex: "#c07f13" }
    ]
  },
  {
    id: "jacket",
    name: "Tailored single-breast jacket",
    meta: "Wool blend · half-lined",
    title: "Tailored single-breast jacket",
    kind: "jacket",
    points: ["chest", "waist"],
    weights: { chest: 0.65, waist: 0.35 },
    intendedEase: { chest: 10, waist: 12 },
    lengthCm: 72,
    chart: {
      XS: { chest: [82, 87], waist: [66, 71] },
      S:  { chest: [88, 93], waist: [72, 77] },
      M:  { chest: [94, 100], waist: [78, 84] },
      L:  { chest: [101, 107], waist: [85, 91] },
      XL: { chest: [108, 115], waist: [92, 99] },
      XXL:{ chest: [116, 124], waist: [100, 108] }
    },
    fabrics: [
      { name: "Charcoal", hex: "#3a3835" },
      { name: "Camel", hex: "#b08a57" },
      { name: "Forest", hex: "#2f4a3c" },
      { name: "Burgundy", hex: "#5d242c" }
    ]
  },
  {
    id: "trousers",
    name: "High-rise pleated trousers",
    meta: "Cotton twill · tapered",
    title: "High-rise pleated trousers",
    kind: "trousers",
    points: ["waist", "hip"],
    weights: { waist: 0.45, hip: 0.55 },
    intendedEase: { waist: 2, hip: 6 },
    lengthCm: 104,
    chart: {
      XS: { waist: [58, 63], hip: [84, 89] },
      S:  { waist: [64, 69], hip: [90, 95] },
      M:  { waist: [70, 76], hip: [96, 102] },
      L:  { waist: [77, 83], hip: [103, 109] },
      XL: { waist: [84, 91], hip: [110, 117] },
      XXL:{ waist: [92, 100], hip: [118, 126] }
    },
    fabrics: [
      { name: "Stone", hex: "#a79b84" },
      { name: "Black", hex: "#26221e" },
      { name: "Olive", hex: "#6b6a45" },
      { name: "Rust", hex: "#a0522d" }
    ]
  }
];

const PROFILES = [
  { name: "Asha · 165 cm", height: 165, chest: 91, waist: 73, hip: 99 },
  { name: "Rohan · 178 cm", height: 178, chest: 103, waist: 87, hip: 101 },
  { name: "Meera · 158 cm", height: 158, chest: 84, waist: 66, hip: 93 }
];

const POINT_LABEL = { chest: "Chest / bust", waist: "Waist", hip: "Hip" };

/* ---------------- fit engine ----------------
   For a size, garment dimension at a point is modelled as the
   chart range midpoint plus intended ease. Ease for this shopper
   is that dimension minus their body measurement. A size scores
   by weighted distance between actual ease and intended ease. */
function sizeEase(garment, size, body) {
  const ease = {};
  for (const point of garment.points) {
    const range = garment.chart[size][point];
    const mid = (range[0] + range[1]) / 2;
    ease[point] = mid + garment.intendedEase[point] - body[point];
  }
  return ease;
}

function sizePenalty(garment, size, body) {
  const ease = sizeEase(garment, size, body);
  let penalty = 0;
  for (const point of garment.points) {
    const dev = ease[point] - garment.intendedEase[point];
    // Too tight hurts more than too loose: returns skew tight.
    const weighted = dev < 0 ? Math.abs(dev) * 1.6 : Math.abs(dev);
    penalty += garment.weights[point] * weighted;
  }
  return penalty;
}

function isNum(v) { return typeof v === "number" && isFinite(v) && v > 0; }

function recommendSize(garment, body) {
  const missing = garment.points.filter((p) => !isNum(body[p]));
  if (missing.length === garment.points.length) {
    return { ok: false, missing, reason: "No measurements for this garment yet" };
  }
  // Score on the points we have; missing points widen risk, not the pick.
  const present = garment.points.filter((p) => isNum(body[p]));
  const weightSum = present.reduce((s, p) => s + garment.weights[p], 0);
  const scored = SIZES.map((size) => {
    const ease = {};
    let penalty = 0;
    for (const point of present) {
      const range = garment.chart[size][point];
      const mid = (range[0] + range[1]) / 2;
      ease[point] = mid + garment.intendedEase[point] - body[point];
      const dev = ease[point] - garment.intendedEase[point];
      const weighted = dev < 0 ? Math.abs(dev) * 1.6 : Math.abs(dev);
      penalty += (garment.weights[point] / weightSum) * weighted;
    }
    return { size, penalty, ease };
  }).sort((a, b) => a.penalty - b.penalty);

  const best = scored[0];
  const second = scored[1];
  const margin = second.penalty - best.penalty;

  // Confidence: clear margin + low absolute penalty reads certain.
  let confidence = 58 + margin * 4 - best.penalty * 5;
  confidence -= missing.length * 12;
  confidence = Math.max(30, Math.min(97, Math.round(confidence)));

  const between = margin < 2.5;
  const notes = [];
  const risks = [];

  if (between) {
    notes.push({
      kind: "warn",
      text: "Between " + best.size + " and " + second.size + ". " + best.size +
        " keeps the intended fit; " + second.size + " trades shape for room."
    });
    risks.push({ points: 22, reason: "Between sizes, so either pick is a compromise" });
  }

  for (const point of present) {
    const e = best.ease[point];
    const label = POINT_LABEL[point].toLowerCase();
    if (e < 0) {
      notes.push({ kind: "warn", text: "No wearing ease at the " + label + " in " + best.size + " — it will pull. Size up if you keep this cut." });
      risks.push({ points: 30, reason: "Negative ease at the " + label });
    } else if (e < garment.intendedEase[point] * 0.45) {
      notes.push({ kind: "warn", text: "Snug at the " + label + " (" + fmt(e) + " cm ease against " + garment.intendedEase[point] + " cm intended)." });
      risks.push({ points: 16, reason: "Snug " + label + " ease" });
    } else if (e > garment.intendedEase[point] + 7) {
      notes.push({ kind: "warn", text: "Generous at the " + label + " (" + fmt(e) + " cm ease). A tailor can take this in; the reverse is not true." });
      risks.push({ points: 10, reason: "Excess " + label + " ease may read as the wrong size" });
    }
  }

  // Length against height: pattern drafted around 168 cm (dress/trousers)
  // or 175 cm (jacket). Flag hems that land far from intent.
  if (isNum(body.height)) {
    const draftHeight = garment.kind === "jacket" ? 175 : 168;
    const delta = body.height - draftHeight;
    if (garment.kind === "dress" && delta <= -10) {
      notes.push({ kind: "warn", text: "At " + body.height + " cm the " + garment.lengthCm + " cm hem lands near the ankle, not below the knee. Budget for a hem, or choose the petite cut." });
      risks.push({ points: 14, reason: "Hem length against height" });
    } else if (garment.kind === "dress" && delta >= 12) {
      notes.push({ kind: "warn", text: "At " + body.height + " cm the hem sits above the knee rather than below it." });
      risks.push({ points: 10, reason: "Hem length against height" });
    } else if (garment.kind === "trousers" && delta <= -10) {
      notes.push({ kind: "warn", text: "Inseam will pool at " + body.height + " cm. A 3–4 cm hem keeps the taper." });
      risks.push({ points: 12, reason: "Trouser length against height" });
    } else if (garment.kind === "jacket" && Math.abs(delta) >= 14) {
      notes.push({ kind: "warn", text: "Sleeve and body length are drafted near " + draftHeight + " cm; at " + body.height + " cm expect to adjust one of them." });
      risks.push({ points: 10, reason: "Jacket length against height" });
    }
  } else {
    risks.push({ points: 6, reason: "No height given, so length is unchecked" });
  }

  for (const point of missing) {
    notes.push({ kind: "warn", text: "No " + POINT_LABEL[point].toLowerCase() + " measurement — the verdict leans on the other points." });
    risks.push({ points: 12, reason: "Missing " + POINT_LABEL[point].toLowerCase() + " measurement" });
  }

  // Alteration guidance a tailor would actually give.
  if (present.includes("waist") && best.ease.waist > garment.intendedEase.waist + 5 && garment.kind !== "trousers") {
    notes.push({ kind: "good", text: "Alteration note: waist suppression of about " + fmt(best.ease.waist - garment.intendedEase.waist) + " cm restores the line without touching the shoulders." });
  }
  if (garment.kind === "trousers" && present.includes("waist") && best.ease.waist > 5) {
    notes.push({ kind: "good", text: "Alteration note: the waistband can come in roughly " + fmt(best.ease.waist - 2) + " cm before the pleats distort." });
  }

  let risk = 8 + risks.reduce((s, r) => s + r.points, 0);
  if (confidence >= 85) risk -= 4;
  risk = Math.max(3, Math.min(96, Math.round(risk)));
  const riskLabel = risk < 25 ? "Low" : risk < 50 ? "Moderate" : "High";

  if (!notes.length) {
    notes.push({ kind: "good", text: "Clean fit in " + best.size + " at every measured point. Order this size." });
  }

  return {
    ok: true,
    size: best.size,
    secondSize: second.size,
    confidence,
    between,
    ease: best.ease,
    penalty: best.penalty,
    margin,
    risk,
    riskLabel,
    risks,
    notes,
    missing
  };
}

function fmt(n) {
  const v = Math.round(n * 10) / 10;
  return (v > 0 ? "+" : "") + v.toFixed(1).replace(/\.0$/, "");
}

/* ---------------- Clothsy adapter ----------------
   Public docs: https://clothsyai.fabricvton.com/docs/api/
   Base https://api.clothsyai.fabricvton.com/api/v1
   Auth: Authorization: Bearer <key>. POST /images (multipart file)
   returns {id}. POST /tryons {personImageId, garmentImageId, title,
   consent:true} + Idempotency-Key header returns 202 {id}.
   GET /tryons/{id} polls to {status, resultUrl}. */
const CLOTHSY_DEFAULT_BASE = "https://api.clothsyai.fabricvton.com/api/v1";

function makeIdempotencyKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "drape-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
}

async function clothsyUpload(base, key, blob, filename, fetchImpl) {
  const form = new FormData();
  form.append("file", blob, filename);
  const res = await fetchImpl(base + "/images", {
    method: "POST",
    headers: { Authorization: "Bearer " + key },
    body: form
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id) {
    throw new Error("Image upload failed (" + res.status + (data.code ? " " + data.code : "") + ")");
  }
  return data.id;
}

async function clothsyTryOn(opts) {
  const fetchImpl = opts.fetchImpl || fetch;
  const base = (opts.base || CLOTHSY_DEFAULT_BASE).replace(/\/$/, "");
  const sleep = opts.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const onStatus = opts.onStatus || (() => {});
  if (!opts.key) throw new Error("No Clothsy API key configured");
  if (!opts.consent) throw new Error("Consent is required before a try-on");

  onStatus("Uploading your photo to Clothsy AI");
  const personImageId = await clothsyUpload(base, opts.key, opts.personBlob, "person.jpg", fetchImpl);
  onStatus("Uploading the garment");
  const garmentImageId = await clothsyUpload(base, opts.key, opts.garmentBlob, "garment.png", fetchImpl);

  onStatus("Starting the try-on");
  const idempotencyKey = opts.idempotencyKey || makeIdempotencyKey();
  const createRes = await fetchImpl(base + "/tryons", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + opts.key,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey
    },
    body: JSON.stringify({
      personImageId,
      garmentImageId,
      title: opts.title || "Garment",
      consent: true
    })
  });
  const created = await createRes.json().catch(() => ({}));
  if (!createRes.ok || !created.id) {
    throw new Error("Try-on could not start (" + createRes.status + (created.code ? " " + created.code : "") + ")");
  }

  const deadline = Date.now() + (opts.timeoutMs || 120000);
  while (Date.now() < deadline) {
    await sleep(opts.pollMs || 2500);
    onStatus("Clothsy AI is rendering the try-on");
    const pollRes = await fetchImpl(base + "/tryons/" + created.id, {
      headers: { Authorization: "Bearer " + opts.key }
    });
    const state = await pollRes.json().catch(() => ({}));
    if (!pollRes.ok) throw new Error("Polling failed (" + pollRes.status + ")");
    if (state.status === "success" && state.resultUrl) {
      return { resultUrl: state.resultUrl, id: created.id };
    }
    if (state.status === "failed") {
      throw new Error(state.message || "The try-on failed and the credit was refunded");
    }
  }
  throw new Error("Try-on timed out after two minutes");
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    SIZES, GARMENTS, PROFILES, sizeEase, sizePenalty,
    recommendSize, clothsyTryOn, CLOTHSY_DEFAULT_BASE, makeIdempotencyKey
  };
}

/* ---------------- garment artwork (drawn, not photographed) ---------------- */
const GARMENT_PATHS = {
  dress: "M38 12 L46 8 Q50 13 54 8 L62 12 L58 34 Q57 44 60 52 L70 116 Q50 124 30 116 L40 52 Q43 44 42 34 Z",
  jacket: "M36 14 L46 9 L50 30 L54 9 L64 14 L76 26 L82 74 L72 78 L66 44 L66 96 L34 96 L34 44 L28 78 L18 74 L24 26 Z",
  trousers: "M34 16 L66 16 L70 118 L58 118 L51 52 L44 118 L32 118 Z"
};
const GARMENT_DETAIL = {
  dress: "M42 34 Q50 39 58 34 M40 52 Q50 57 60 52",
  jacket: "M46 9 L50 30 L54 9 M50 30 L50 92 M40 66 L46 66 M54 66 L60 66",
  trousers: "M34 24 L66 24 M42 24 L44 44 M58 24 L56 44"
};

function garmentSVG(kind, color, width) {
  const h = Math.round(width * 1.4);
  return '<svg width="' + width + '" height="' + h + '" viewBox="0 0 100 140" aria-hidden="true">' +
    '<path d="' + GARMENT_PATHS[kind] + '" fill="' + color + '"/>' +
    '<path d="' + GARMENT_DETAIL[kind] + '" fill="none" stroke="rgba(253,250,242,.55)" stroke-width="1.4"/></svg>';
}

/* ---------------- browser UI ---------------- */
if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id);
  const state = {
    garment: GARMENTS[0],
    fabric: GARMENTS[0].fabrics[0],
    photoFile: null,
    photoImg: null,
    verdict: null
  };

  const els = {
    garmentList: $("garmentList"), swatches: $("swatches"), fabricName: $("fabricName"),
    sizeChart: $("sizeChart"), profileRow: $("profileRow"), verdictCard: $("verdictCard"),
    canvas: $("mirrorCanvas"), resultImage: $("resultImage"), stamp: $("mirrorStamp"),
    status: $("mirrorStatus"), mirrorMode: $("mirrorMode"), modeBadge: $("modeBadge"),
    photoInput: $("photoInput"), consent: $("consentBox"), tryOnBtn: $("tryOnBtn"),
    apiKey: $("apiKey"), apiBase: $("apiBase"),
    m: { height: $("mHeight"), chest: $("mChest"), waist: $("mWaist"), hip: $("mHip") }
  };

  function bodyFromInputs() {
    const body = {};
    for (const k of ["height", "chest", "waist", "hip"]) {
      const v = parseFloat(els.m[k].value);
      body[k] = isFinite(v) ? v : null;
    }
    return body;
  }

  function renderGarments() {
    els.garmentList.innerHTML = "";
    for (const g of GARMENTS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "garment";
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", g.id === state.garment.id ? "true" : "false");
      btn.innerHTML = garmentSVG(g.kind, g.fabrics[0].hex, 44) +
        '<span><span class="garment-name">' + g.name + '</span>' +
        '<span class="garment-meta">' + g.meta + "</span></span>";
      btn.addEventListener("click", () => {
        state.garment = g;
        state.fabric = g.fabrics[0];
        renderGarments(); renderSwatches(); renderChart(); updateVerdict();
      });
      els.garmentList.appendChild(btn);
    }
  }

  function renderSwatches() {
    els.swatches.innerHTML = "";
    for (const f of state.garment.fabrics) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch";
      b.style.background = f.hex;
      b.title = f.name;
      b.setAttribute("aria-label", f.name);
      b.setAttribute("aria-pressed", f.name === state.fabric.name ? "true" : "false");
      b.addEventListener("click", () => {
        state.fabric = f;
        renderSwatches(); drawMirror();
      });
      els.swatches.appendChild(b);
    }
    els.fabricName.textContent = state.fabric.name + " · " + state.fabric.hex;
  }

  function renderChart() {
    const g = state.garment;
    let html = "<table><thead><tr><th>Size</th>" +
      g.points.map((p) => "<th>" + POINT_LABEL[p].split(" ")[0] + "</th>").join("") +
      "</tr></thead><tbody>";
    for (const size of SIZES) {
      const rec = state.verdict && state.verdict.ok && state.verdict.size === size;
      html += '<tr class="' + (rec ? "rec" : "") + '"><td>' + size + "</td>" +
        g.points.map((p) => {
          const r = g.chart[size][p];
          return "<td>" + r[0] + "–" + r[1] + "</td>";
        }).join("") + "</tr>";
    }
    els.sizeChart.innerHTML = html + "</tbody></table>";
  }

  function renderProfiles() {
    els.profileRow.innerHTML = "";
    for (const p of PROFILES) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "profile-btn";
      b.textContent = p.name;
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", () => {
        els.m.height.value = p.height;
        els.m.chest.value = p.chest;
        els.m.waist.value = p.waist;
        els.m.hip.value = p.hip;
        for (const el of els.profileRow.children) el.setAttribute("aria-pressed", "false");
        b.setAttribute("aria-pressed", "true");
        updateVerdict();
      });
      els.profileRow.appendChild(b);
    }
  }

  function updateVerdict() {
    const body = bodyFromInputs();
    const v = recommendSize(state.garment, body);
    state.verdict = v;
    if (!v.ok) {
      els.verdictCard.innerHTML = '<p class="verdict-empty">Add ' +
        v.missing.map((p) => POINT_LABEL[p].toLowerCase()).join(" and ") +
        " measurements, or pick a sample shopper, and the verdict appears here.</p>";
    } else {
      const easeRows = state.garment.points
        .filter((p) => v.ease[p] !== undefined)
        .map((p) => {
          const e = v.ease[p];
          const intended = state.garment.intendedEase[p];
          const note = e < 0 ? "will pull" : e < intended * 0.45 ? "snug" :
            e > intended + 7 ? "generous" : "as intended";
          return "<tr><td>" + POINT_LABEL[p] + '<span class="note">' + note +
            ", intended " + intended + ' cm</span></td><td>' + fmt(e) + " cm</td></tr>";
        }).join("");
      const riskClass = v.risk < 25 ? "" : v.risk < 50 ? "mid" : "high";
      els.verdictCard.innerHTML =
        '<div class="verdict-top"><div class="verdict-size">' + v.size +
        "<small>Recommended size" + (v.between ? ", between " + v.size + " and " + v.secondSize : "") + "</small></div>" +
        '<div class="verdict-conf"><span class="num">' + v.confidence + '%</span><small>confidence</small></div></div>' +
        '<table class="ease-table">' + easeRows + "</table>" +
        '<div class="risk"><div class="risk-head"><span>Returns risk</span>' +
        '<span class="mono">' + v.riskLabel + " · " + v.risk + "/100</span></div>" +
        '<div class="risk-bar"><div class="risk-fill ' + riskClass + '" style="transform:scaleX(' + (v.risk / 100) + ')"></div></div></div>' +
        '<ul class="verdict-notes">' +
        v.notes.map((n) => '<li class="' + n.kind + '">' + n.text + "</li>").join("") +
        "</ul>";
    }
    renderChart();
    drawMirror();
  }

  /* Demo simulation: dress-form or shopper photo with the garment
     silhouette composited at the recommended size's scale. Labeled
     as simulation in the frame; never presented as an API render. */
  function drawMirror() {
    const ctx = els.canvas.getContext("2d");
    const W = els.canvas.width, H = els.canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#efe7d6";
    ctx.fillRect(0, 0, W, H);
    // pattern-paper grid
    ctx.strokeStyle = "rgba(35,27,18,.07)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 26) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 26) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    if (state.photoImg) {
      const img = state.photoImg;
      const scale = Math.max(W / img.width, H / img.height);
      const w = img.width * scale, h = img.height * scale;
      ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
      ctx.fillStyle = "rgba(244,238,225,.25)";
      ctx.fillRect(0, 0, W, H);
    } else {
      drawDressForm(ctx, W, H);
    }

    const sizeIndex = state.verdict && state.verdict.ok ? SIZES.indexOf(state.verdict.size) : 2;
    const garmentScale = 3.1 + sizeIndex * 0.16;
    ctx.save();
    ctx.translate(W / 2 - 50 * garmentScale, 92);
    ctx.scale(garmentScale, garmentScale);
    const path = new Path2D(GARMENT_PATHS[state.garment.kind]);
    ctx.globalAlpha = state.photoImg ? 0.88 : 0.96;
    ctx.fillStyle = state.fabric.hex;
    ctx.fill(path);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(35,27,18,.35)";
    ctx.lineWidth = 0.7;
    ctx.stroke(path);
    ctx.strokeStyle = "rgba(253,250,242,.5)";
    ctx.lineWidth = 0.9;
    ctx.stroke(new Path2D(GARMENT_DETAIL[state.garment.kind]));
    ctx.restore();

    ctx.fillStyle = "rgba(35,27,18,.72)";
    ctx.font = "13px ui-monospace, Menlo, monospace";
    ctx.textAlign = "right";
    const label = state.verdict && state.verdict.ok
      ? "size " + state.verdict.size + " · " + state.fabric.name.toLowerCase()
      : state.fabric.name.toLowerCase();
    ctx.fillText(label, W - 18, H - 18);
  }

  function drawDressForm(ctx, W, H) {
    const cx = W / 2;
    ctx.fillStyle = "#d8cbb2";
    ctx.strokeStyle = "rgba(35,27,18,.4)";
    ctx.lineWidth = 1.5;
    // neck cap + torso
    ctx.beginPath();
    ctx.ellipse(cx, 78, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 14, 84);
    ctx.bezierCurveTo(cx - 72, 100, cx - 80, 146, cx - 66, 208);
    ctx.bezierCurveTo(cx - 54, 256, cx - 48, 300, cx - 56, 360);
    ctx.bezierCurveTo(cx - 60, 420, cx - 36, 470, cx, 470);
    ctx.bezierCurveTo(cx + 36, 470, cx + 60, 420, cx + 56, 360);
    ctx.bezierCurveTo(cx + 48, 300, cx + 54, 256, cx + 66, 208);
    ctx.bezierCurveTo(cx + 80, 146, cx + 72, 100, cx + 14, 84);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // stand
    ctx.strokeStyle = "rgba(35,27,18,.55)";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx, 470); ctx.lineTo(cx, 596); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, 596); ctx.lineTo(cx - 62, 640);
    ctx.moveTo(cx, 596); ctx.lineTo(cx + 62, 640);
    ctx.moveTo(cx, 596); ctx.lineTo(cx, 644);
    ctx.stroke();
  }

  function garmentPngBlob() {
    return new Promise((resolve) => {
      const c = document.createElement("canvas");
      c.width = 600; c.height = 840;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fdfaf2";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.translate(60, 60);
      ctx.scale(4.8, 4.8);
      ctx.fillStyle = state.fabric.hex;
      ctx.fill(new Path2D(GARMENT_PATHS[state.garment.kind]));
      ctx.strokeStyle = "rgba(253,250,242,.5)";
      ctx.lineWidth = 1;
      ctx.stroke(new Path2D(GARMENT_DETAIL[state.garment.kind]));
      c.toBlob(resolve, "image/png");
    });
  }

  function savedKey() { return localStorage.getItem("drape.clothsyKey") || ""; }
  function savedBase() { return localStorage.getItem("drape.clothsyBase") || CLOTHSY_DEFAULT_BASE; }

  function refreshMode() {
    const live = Boolean(savedKey());
    els.modeBadge.textContent = live ? "Live API key saved" : "Demo mode";
    els.modeBadge.classList.toggle("live", live);
    els.mirrorMode.textContent = live ? "Clothsy AI" : "Simulation";
    if (!live) {
      els.stamp.textContent = "Demo simulation — not a Clothsy render";
      els.stamp.classList.remove("live");
    }
  }

  function showSimulation(message) {
    els.resultImage.hidden = true;
    els.canvas.hidden = false;
    els.stamp.hidden = false;
    els.stamp.textContent = "Demo simulation — not a Clothsy render";
    els.stamp.classList.remove("live");
    if (message) els.status.textContent = message;
    drawMirror();
  }

  async function runTryOn() {
    const key = savedKey();
    if (!key) {
      showSimulation("Demo mode: this is a labeled simulation on " +
        (state.photoImg ? "your photo" : "a dress form") +
        ". Paste a Clothsy key below for a live render. The fit verdict is already real.");
      return;
    }
    if (!state.photoFile) {
      els.status.textContent = "Add your photo first — a live try-on needs one adult, full-length if possible.";
      return;
    }
    if (!els.consent.checked) {
      els.status.textContent = "Tick the consent box first. Clothsy requires consent:true on every try-on.";
      return;
    }
    els.tryOnBtn.disabled = true;
    try {
      const garmentBlob = await garmentPngBlob();
      const result = await clothsyTryOn({
        key,
        base: savedBase(),
        personBlob: state.photoFile,
        garmentBlob,
        title: state.garment.title + " in " + state.fabric.name,
        consent: true,
        onStatus: (s) => { els.status.textContent = s + "…"; }
      });
      els.canvas.hidden = true;
      els.resultImage.src = result.resultUrl;
      els.resultImage.hidden = false;
      els.stamp.hidden = false;
      els.stamp.textContent = "Clothsy AI render";
      els.stamp.classList.add("live");
      els.status.textContent = "Live Clothsy AI result. Pair it with the fit verdict before ordering — the image shows the look, the ticket picks the size.";
    } catch (err) {
      showSimulation("Live try-on unavailable: " + err.message +
        ". Showing the labeled simulation instead; no credit is charged for a failed try-on.");
    } finally {
      els.tryOnBtn.disabled = false;
    }
  }

  els.photoInput.addEventListener("change", () => {
    const file = els.photoInput.files[0];
    if (!file) return;
    state.photoFile = file;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      state.photoImg = img;
      showSimulation(savedKey()
        ? "Photo added. Tick consent and run the try-on for a live Clothsy render."
        : "Photo added. Demo simulation composites the garment over it locally; nothing is uploaded.");
    };
    img.src = url;
  });

  els.tryOnBtn.addEventListener("click", runTryOn);
  for (const k of ["height", "chest", "waist", "hip"]) {
    els.m[k].addEventListener("input", updateVerdict);
  }

  $("apiForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const key = els.apiKey.value.trim();
    const base = els.apiBase.value.trim() || CLOTHSY_DEFAULT_BASE;
    if (key) localStorage.setItem("drape.clothsyKey", key);
    localStorage.setItem("drape.clothsyBase", base);
    els.apiKey.value = "";
    els.apiKey.placeholder = key ? "Key saved in this browser" : "clothsy_live_…";
    refreshMode();
    els.status.textContent = key
      ? "Key saved locally. Add a photo, tick consent, and run the try-on."
      : "No key entered, so Drape stays in demo mode.";
  });
  $("clearKeyBtn").addEventListener("click", () => {
    localStorage.removeItem("drape.clothsyKey");
    els.apiKey.placeholder = "clothsy_live_…";
    refreshMode();
    showSimulation("Key removed. Back to the labeled simulation.");
  });

  // Default shopper so the first screen already shows a verdict.
  els.m.height.value = PROFILES[0].height;
  els.m.chest.value = PROFILES[0].chest;
  els.m.waist.value = PROFILES[0].waist;
  els.m.hip.value = PROFILES[0].hip;
  els.apiBase.value = savedBase();
  if (savedKey()) els.apiKey.placeholder = "Key saved in this browser";
  renderGarments();
  renderSwatches();
  renderProfiles();
  if (els.profileRow.children[0]) els.profileRow.children[0].setAttribute("aria-pressed", "true");
  refreshMode();
  updateVerdict();
}
