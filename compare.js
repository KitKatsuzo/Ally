// 写真をそろえて比べる。顔の検出は端末の中だけで行い、写真は送信しません。
window.COMPARE = (() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // 一般的な頭蓋骨（正面）のイラスト。640x523 の座標。写真の人の骨格を測ったものではありません
  const L = (d, c = "bone-line") => `<path class="${c}" d="${d}"/>`;
  const SKULL_EYES = [[228, 192], [405, 192], [316, 522]]; // 左目・右目・あご
  const SKULL = L("M316 -10 C190 -10 130 70 128 190 C128 250 138 300 160 350 L205 440 C240 500 280 520 316 522 C352 522 392 500 427 440 L472 350 C494 300 504 250 504 190 C502 70 442 -10 316 -10 Z", "bone-fill") +
    L("M128 190 C128 250 138 300 160 350 L205 440 C240 500 280 520 316 522 C352 522 392 500 427 440 L472 350 C494 300 504 250 504 190") +
    `<ellipse class="bone-line" cx="228" cy="192" rx="40" ry="32"/><ellipse class="bone-line" cx="405" cy="192" rx="40" ry="32"/>` +
    L("M316 222 C292 250 284 290 292 312 C304 326 328 326 340 312 C348 290 340 250 316 222 Z") +
    L("M188 232 C168 262 160 290 172 318") + L("M444 232 C464 262 472 290 460 318") +
    L("M170 318 C196 350 250 362 292 346") + L("M462 318 C436 350 382 362 340 346") +
    L("M240 372 L392 372") + L("M252 372 L252 392 L380 392 L380 372") + L("M170 330 L205 440 C240 500 280 520 316 522") + L("M462 330 L427 440 C392 500 352 520 316 522");

  // ---- 顔の検出（MediaPipe Face Mesh、同梱ファイル） ----
  let enginePromise = null;
  const loadScript = (src) => new Promise((ok, ng) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => ng(new Error("script")); document.head.append(s); });
  function engine() {
    if (!enginePromise) enginePromise = (async () => {
      await loadScript("mediapipe/face_mesh.js");
      const m = new window.FaceMesh({ locateFile: (f) => "mediapipe/" + f });
      m.setOptions({ staticImageMode: true, maxNumFaces: 1, refineLandmarks: true, minDetectionConfidence: 0.5 });
      return m;
    })().catch((e) => { enginePromise = null; throw e; });
    return enginePromise;
  }
  async function detect(img) {
    const m = await engine(); let res; m.onResults((r) => (res = r)); await m.send({ image: img });
    const l = res && res.multiFaceLandmarks && res.multiFaceLandmarks[0];
    return l ? l.map((p) => ({ x: p.x * img.naturalWidth, y: p.y * img.naturalHeight, z: p.z * img.naturalWidth })) : null;
  }

  // ---- 幾何 ----
  const ANCHORS = [33, 133, 362, 263, 168, 6, 1, 4]; // 目じり・目がしら・鼻すじ・鼻先。表情や腫れで動きにくい点
  function similarity(from, to) { // from → to の相似変換（拡大・回転・移動）を最小二乗で求める
    const n = from.length; let fx = 0, fy = 0, tx = 0, ty = 0;
    for (let i = 0; i < n; i++) { fx += from[i].x; fy += from[i].y; tx += to[i].x; ty += to[i].y; }
    fx /= n; fy /= n; tx /= n; ty /= n;
    let re = 0, im = 0, den = 0;
    for (let i = 0; i < n; i++) { const px = from[i].x - fx, py = from[i].y - fy, qx = to[i].x - tx, qy = to[i].y - ty; re += px * qx + py * qy; im += px * qy - py * qx; den += px * px + py * py; }
    const a = re / den, b = im / den;
    return [a, b, -b, a, tx - (a * fx - b * fy), ty - (b * fx + a * fy)]; // canvas の setTransform(a,b,c,d,e,f)
  }
  function affine3(src, dst) { // 3点から、そのまま重なる変換を求める（SVG の matrix と同じ並び）
    const [[x1, y1], [x2, y2], [x3, y3]] = src, det = x1 * (y2 - y3) - y1 * (x2 - x3) + (x2 * y3 - x3 * y2);
    const solve = (u1, u2, u3) => [(u1 * (y2 - y3) - y1 * (u2 - u3) + (u2 * y3 - u3 * y2)) / det, (x1 * (u2 - u3) - u1 * (x2 - x3) + (x2 * u3 - x3 * u2)) / det, (x1 * (y2 * u3 - y3 * u2) - y1 * (x2 * u3 - x3 * u2) + u1 * (x2 * y3 - x3 * y2)) / det];
    const [a, c, e] = solve(dst[0][0], dst[1][0], dst[2][0]), [b, d, f] = solve(dst[0][1], dst[1][1], dst[2][1]);
    return [a, b, c, d, e, f];
  }
  const yaw = (l) => { const dl = Math.abs(l[1].x - l[234].x), dr = Math.abs(l[454].x - l[1].x); return (dl - dr) / (dl + dr); };
  const mid = (l, i, j) => ({ x: (l[i].x + l[j].x) / 2, y: (l[i].y + l[j].y) / 2 });

  function mount(root, records) {
    const withPhoto = records.filter((r) => r.photo);
    if (withPhoto.length < 2) { root.innerHTML = `<div class="wrap"><p>写真つきの記録が2件以上あると、そろえて比べられます。</p><a class="btn" href="#/log">経過を記録する</a></div>`; return; }
    const lab = (r) => { const d = new Date(r.ts); return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
    const opts = (sel) => withPhoto.map((r, i) => `<option value="${i}" ${i === sel ? "selected" : ""}>${esc(lab(r))}</option>`).join("");
    root.innerHTML = `<div class="wrap stack">
      <div><p class="eyebrow">写真をそろえて比べる</p><h2>前と今を、同じ向きで</h2></div>
      <p class="fine" style="margin:0">顔の向きや大きさを自動でそろえます。顔の検出は、この端末の中だけで行います。写真は送信しません。</p>
      <div class="two"><div><label class="field" for="cA" style="margin-top:0">前</label><select id="cA">${opts(withPhoto.length - 2)}</select></div><div><label class="field" for="cB" style="margin-top:0">今</label><select id="cB">${opts(withPhoto.length - 1)}</select></div></div>
      <button class="btn" id="go">そろえて比べる</button>
      <p class="fine" id="status" role="status"></p>
      <div id="out" hidden>
        <div class="seg" role="group" aria-label="表示"><button data-m="slide" aria-pressed="true">重ねて比べる</button><button data-m="mesh" aria-pressed="false">3D</button></div>
        <div class="stagebox" id="box"><canvas id="cv"></canvas><svg id="bn" class="bone-ov" hidden aria-hidden="true"></svg><canvas id="c3" hidden></canvas></div>
        <input type="range" id="sl" min="0" max="100" value="50" aria-label="前と今の境目" style="width:100%;margin-top:10px">
        <label class="check" id="boneRow"><input type="checkbox" id="bone"><span>一般的な骨のイラストを重ねる（正面のみ）</span></label>
        <p class="fine" id="warn"></p>
        <p class="fine">顔のメッシュと骨のイラストは、見た目をそろえるための目安です。実際の骨格や、腫れ・回復の程度を示すものではなく、診断でもありません。</p>
      </div></div>`;
    const $ = (s) => root.querySelector(s), cv = $("#cv"), ctx = cv.getContext("2d"), bn = $("#bn"), c3 = $("#c3");
    let st = null, mode = "slide", raf = 0, rot = { y: 0.5, x: -0.1, auto: true };
    const load = (src) => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ng; i.src = src; });

    function drawSlide() {
      const { A, B, xf } = st, W = A.naturalWidth, H = A.naturalHeight, sp = (+$("#sl").value / 100) * W;
      cv.width = W; cv.height = H; ctx.fillStyle = "#222A25"; ctx.fillRect(0, 0, W, H); ctx.drawImage(A, 0, 0);
      ctx.save(); ctx.beginPath(); ctx.rect(sp, 0, W - sp, H); ctx.clip(); ctx.setTransform(...xf); ctx.drawImage(B, 0, 0); ctx.restore();
      ctx.fillStyle = "#fff"; ctx.fillRect(sp - 1.5, 0, 3, H);
      const f = Math.max(14, W / 28); ctx.font = `700 ${f}px sans-serif`; ctx.fillStyle = "rgb(34 42 37 / 80%)";
      for (const [t, x] of [["前", 8], ["今", W - f * 2 - 8]]) { ctx.fillRect(x, 8, f * 2, f * 1.5); ctx.fillStyle = "#fff"; ctx.fillText(t, x + f * 0.5, 8 + f * 1.15); ctx.fillStyle = "rgb(34 42 37 / 80%)"; }
      bn.setAttribute("viewBox", `0 0 ${W} ${H}`);
      const l = st.la, eyes = [mid(l, 468, 468), mid(l, 473, 473)].sort((p, q) => p.x - q.x), chin = l[152];
      const m = affine3(SKULL_EYES, [[eyes[0].x, eyes[0].y], [eyes[1].x, eyes[1].y], [chin.x, chin.y]]);
      bn.innerHTML = `<g transform="matrix(${m.join(" ")})">${SKULL}</g>`;
      bn.toggleAttribute("hidden", !$("#bone").checked);
    }
    function draw3D() {
      cancelAnimationFrame(raf);
      if (!document.body.contains(c3) || mode !== "mesh") return;
      const { B, lb } = st, W = B.naturalWidth, H = B.naturalHeight, S = 520; c3.width = S; c3.height = Math.round(S * H / W);
      const g = c3.getContext("2d"); g.fillStyle = "#18241F"; g.fillRect(0, 0, c3.width, c3.height);
      if (rot.auto) rot.y += 0.008;
      const cy = Math.cos(rot.y), sy = Math.sin(rot.y), cx = Math.cos(rot.x), sx = Math.sin(rot.x), k = S / W;
      const P = lb.map((p) => { let X = p.x - W / 2, Y = p.y - H / 2, Z = p.z; let x1 = X * cy + Z * sy, z1 = -X * sy + Z * cy, y2 = Y * cx - z1 * sx, z2 = Y * sx + z1 * cx; return [c3.width / 2 + x1 * k, c3.height / 2 + y2 * k, z2 * k]; });
      g.lineWidth = 0.7;
      for (const [i, j] of window.FACEMESH_TESSELATION) { const a = P[i], b = P[j], t = Math.max(0, Math.min(1, 0.55 - (a[2] + b[2]) / 2 / 120)); g.strokeStyle = `rgb(${150 + 90 * t} ${165 + 80 * t} ${130 + 70 * t} / ${0.25 + 0.55 * t})`; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      raf = requestAnimationFrame(draw3D);
    }
    function setMode(m) {
      mode = m; cancelAnimationFrame(raf);
      root.querySelectorAll(".seg button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.m === m));
      cv.hidden = m !== "slide"; c3.hidden = m !== "mesh"; $("#sl").hidden = m !== "slide"; $("#boneRow").hidden = m !== "slide"; bn.toggleAttribute("hidden", m !== "slide" || !$("#bone").checked);
      if (m === "slide") drawSlide(); else { rot.auto = true; draw3D(); }
    }
    root.querySelectorAll(".seg button").forEach((b) => (b.onclick = () => st && setMode(b.dataset.m)));
    $("#sl").oninput = () => st && drawSlide();
    $("#bone").onchange = () => st && drawSlide();
    let drag = null;
    c3.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, ry: rot.y, rx: rot.x }; rot.auto = false; c3.setPointerCapture(e.pointerId); });
    c3.addEventListener("pointermove", (e) => { if (!drag) return; rot.y = drag.ry + (e.clientX - drag.x) / 120; rot.x = Math.max(-1.2, Math.min(1.2, drag.rx + (e.clientY - drag.y) / 120)); });
    c3.addEventListener("pointerup", () => (drag = null));

    $("#go").onclick = async () => {
      const status = $("#status"), btn = $("#go"); btn.disabled = true; $("#out").hidden = true; st = null;
      const ra = withPhoto[+$("#cA").value], rb = withPhoto[+$("#cB").value];
      if (ra === rb) { status.textContent = "前と今は、別の記録を選んでください。"; btn.disabled = false; return; }
      status.textContent = "顔を探しています。初回は読み込みに少し時間がかかります…";
      try {
        const [A, B] = await Promise.all([load(ra.photo), load(rb.photo)]);
        const la = await detect(A), lb = await detect(B);
        if (!la || !lb) { status.textContent = `${!la ? "前" : "今"}の写真から顔を見つけられませんでした。正面から、明るい場所で撮った写真で試してください。`; btn.disabled = false; return; }
        st = { A, B, la, lb, xf: similarity(ANCHORS.map((i) => lb[i]), ANCHORS.map((i) => la[i])) };
        const dy = Math.abs(yaw(la) - yaw(lb));
        $("#warn").textContent = dy > 0.12 ? "2枚の顔の向きが違います。そろえても、見た目が変わって見えることがあります。比べるときは、できるだけ同じ向きで撮った写真を使ってください。" : "";
        status.textContent = "そろえました。境目のバーを動かして比べられます。";
        $("#out").hidden = false; setMode("slide");
      } catch (e) { status.textContent = "うまく読み込めませんでした。ページを開き直して、もう一度試してください。"; }
      btn.disabled = false;
    };
  }
  return { mount };
})();
