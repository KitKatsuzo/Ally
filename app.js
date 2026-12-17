(() => {
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const view = $("#view");
const PROCS = window.PROCS || [];
const PARTS = [...new Set(PROCS.map((p) => p.p))];
const HOME_CHIPS = [["肌", "肌・注入"], ["目もと", "目"], ["鼻", "鼻"], ["輪郭", "輪郭・たるみ"]];
const FLAGS = [
  "圧迫しても止まらない出血",
  "短時間で急に広がる腫れ、片側だけの急な腫れ",
  "強くなる痛み（痛み止めが効かない、一度良くなってから悪化した）",
  "38度以上の発熱",
  "赤みや熱感の広がり、膿、悪臭のある分泌物",
  "皮膚の色の変化（白っぽい、紫、黒ずみ）と強い痛み",
  "傷が開いた、入れたものが透けて見える・出てきた",
  "目の周りの腫れ、見え方の変化",
  "息苦しさ、胸の痛み、意識がもうろうとする",
];
const SRC = {
  mhlw: ["厚生労働省「確認してください！美容医療を受ける前にもう一度」", "https://www.mhlw.go.jp/stf/newpage_04978.html"],
  kokusen23: ["国民生活センター「増加する美容医療サービスのトラブル」（2023年8月30日）", "https://www.kokusen.go.jp/news/data/n-20230830_1.html"],
  kokusen21: ["国民生活センター「美容医療サービスのトラブル」（2021年5月13日、2025年10月更新）", "https://www.kokusen.go.jp/news/data/n-20210513_1.html"],
};
const CHECK4 = [
  "使う薬などがどのようなものか、自分でも説明できますか？",
  "効果だけでなく、リスクや副作用についても知り、納得しましたか？",
  "ほかの方法や選択肢の説明も受け、自分で選びましたか？",
  "その美容医療は「今すぐ」必要ですか？最後にもう一度、確認しましょう。",
];

// ---- 保存 ----
const KEY = "ally.v1";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { proc: null, date: "", records: [] }; } catch { return { proc: null, date: "", records: [] }; } };
let S = load();
let pending = null; // 「この施術で記録をはじめる」で選んだ施術
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch { return false; } };
const toast = (m) => { const t = document.createElement("div"); t.className = "toast"; t.textContent = m; document.body.append(t); setTimeout(() => t.remove(), 2200); };

const dayOf = (iso) => { if (!iso) return null; const [y, m, d] = iso.split("-").map(Number); const a = new Date(y, m - 1, d), n = new Date(); return Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - a) / 864e5); };
const dayLabel = (n) => (n === 0 ? "施術当日" : n > 0 ? `術後${n}日目` : "施術日はまだ先です");
const fmtDT = (ts) => { const d = new Date(ts); return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const money = (x) => (x >= 100 ? Math.round(x) : x >= 10 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100);
const priceText = (p) => (p.jp ? `${money(p.jp[0])}〜${money(p.jp[1])}万円` : "");
const fmtD = (iso) => { const [y, m, d] = iso.split("-"); return `${y}年${+m}月${+d}日`; };
const lv = (n) => (n ? `${n}/5` : "なし");

// ---- 画面 ----
const noise = (id, freq, seed, rgb, k, off) => `<svg viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true"><defs><filter id="${id}"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="${seed}"/><feColorMatrix type="matrix" values="0 0 0 0 ${rgb[0]}  0 0 0 0 ${rgb[1]}  0 0 0 0 ${rgb[2]}  0 0 0 ${k} ${off}"/></filter></defs><rect width="400" height="300" filter="url(#${id})"/></svg>`;
const hero = noise("c", "0.012 0.03", 7, [0.9, 0.95, 0.8], 2.2, -0.9);
const thumb = (kind) => kind === "water"
  ? `<span class="thumb" style="background:linear-gradient(135deg,#3C4A30,#5E6B45)">${noise("tw", "0.012 0.035", 11, [0.95, 0.97, 0.8], 3.4, -1.7)}</span>`
  : `<span class="thumb" style="background:linear-gradient(135deg,#9C8F78,#C9BCA2)">${noise("ts", "0.03 0.02", 3, [0.35, 0.3, 0.25], 1.6, -0.2)}</span>`;

function home() {
  const n = S.proc ? dayOf(S.date) : null;
  return `
  <header class="hero">${hero}<div class="logo">Ally</div>
    <div><h1>美しさに、<br>確かな選択を。</h1><p>美容医療を、根拠とともに。</p>
    <a class="ghost" href="#/search">調べる<span aria-hidden="true">→</span></a></div></header>
  <form class="search" data-form="search" role="search"><span aria-hidden="true" class="mag">⌕</span><input type="search" name="q" placeholder="施術や悩みを探す" aria-label="施術や悩みを探す"></form>
  <nav class="chips" aria-label="部位">${HOME_CHIPS.map(([l, p]) => `<a href="#/search?part=${encodeURIComponent(p)}">${l}</a>`).join("")}</nav>
  <div class="rows">
    <a class="row" href="#/search">${thumb("water")}<span><b>施術を知る</b><small>料金の目安 / 確認すること / 出典</small></span><span class="arr">→</span></a>
    <a class="row" href="#/consult">${thumb("stone")}<span><b>相談の準備</b><small>確認したいことを整理する</small></span><span class="arr">→</span></a>
  </div>
  <p class="quiet">${S.proc ? `${esc(S.proc)}・${esc(dayLabel(n))}　<a href="#/log">今日の経過を記録する</a>` : `施術を受けた方は　<a href="#/log">経過を記録する</a>`}</p>
  <p class="quiet"><a class="wine" href="#/urgent">受診を急ぐサイン</a>　｜　<a href="#/policy">情報の調べ方・編集方針</a></p>`;
}

function search(q) {
  const params = new URLSearchParams(q);
  const text = (params.get("q") || "").trim(), part = params.get("part") || "";
  const lim = Number(params.get("n")) || 40;
  let list = PROCS;
  if (part) list = list.filter((p) => p.p === part);
  if (text) { const t = text.toLowerCase(); list = list.filter((p) => (p.n + (p.a || "") + p.p).toLowerCase().includes(t)); }
  const shown = list.slice(0, lim);
  const mk = (extra) => { const u = new URLSearchParams(); if (text) u.set("q", text); if (part) u.set("part", part); for (const k in extra) u.set(k, extra[k]); return "#/search?" + u; };
  return `<div class="wrap">
    <p class="eyebrow">施術を知る</p><h2>調べる</h2>
    <form class="search" style="margin:14px 0 0" data-form="search"><span aria-hidden="true" class="mag">⌕</span><input type="search" name="q" value="${esc(text)}" placeholder="施術や悩みを探す" aria-label="施術や悩みを探す"></form>
    <div class="pills"><a class="pill" href="#/search${text ? "?q=" + encodeURIComponent(text) : ""}" aria-current="${!part}">すべて</a>${PARTS.map((p) => `<a class="pill" href="#/search?part=${encodeURIComponent(p)}${text ? "&q=" + encodeURIComponent(text) : ""}" aria-current="${part === p}">${esc(p)}</a>`).join("")}</div>
    <p class="fine">${list.length}件${list.length > shown.length ? `（${shown.length}件を表示）` : ""}。金額は、各クリニックの公式料金ページに載っていた額の範囲です。</p>
    <div>${shown.map((p) => `<a class="list-row" href="#/proc/${encodeURIComponent(p.n)}"><span><span class="nm">${esc(p.n)}</span>${p.a ? `<span class="sub"><br>${esc(p.a)}</span>` : ""}</span><span class="pr">${esc(priceText(p))}</span></a>`).join("") || `<p>見つかりませんでした。別の言葉で探してみてください。</p>`}</div>
    ${list.length > shown.length ? `<p style="margin-top:14px"><a class="btn line" href="${mk({ n: lim + 40 })}">さらに表示</a></p>` : ""}
  </div>`;
}

function proc(name) {
  const p = PROCS.find((x) => x.n === name);
  if (!p) return `<div class="wrap"><p>施術が見つかりませんでした。</p><a class="btn line" href="#/search">調べるに戻る</a></div>`;
  return `<a class="back" href="#/search?part=${encodeURIComponent(p.p)}">← ${esc(p.p)}の施術</a>
  <div class="wrap stack">
    <div><p class="eyebrow">${esc(p.p)}</p><h2 class="big">${esc(p.n)}</h2>${p.a ? `<p class="fine" style="margin:4px 0 0">別名：${esc(p.a)}</p>` : ""}</div>
    <section class="card"><h3>料金の目安</h3>
      ${p.jp ? `<p class="big" style="margin:2px 0">${esc(priceText(p))}</p><p class="fine" style="margin:0">${esc(p.u || "")}。公式料金ページを確認できたクリニック${p.jn}院の掲載額の範囲です（2026年11月確認）。${p.s === "一部" ? "掲載が少ないため、参考程度にしてください。" : ""}</p>` : `<p style="margin:0">公式ページで金額を確認できた施術ではありません。カウンセリングで総額を書面で出してもらいましょう。</p>`}
      <p class="fine" style="margin-bottom:0">診察料、麻酔、薬、再診、修正の費用が含まれるかは、クリニックごとに違います。</p>
    </section>
    <section class="card"><h3>効果・リスク・ダウンタイム</h3>
      <p style="margin:0">この施術の効果・リスク・回復の目安は、出典を確認できたものだけを載せる方針です。まだ載せていません。担当の医師に、書面での説明を求めてください。</p>
    </section>
    <section class="card"><h3>相談で確認すること</h3>
      ${CHECK4.map((c) => `<p style="margin:0 0 6px">・${esc(c)}</p>`).join("")}
      <p class="fine" style="margin-bottom:0">出典：<a href="${SRC.mhlw[1]}" target="_blank" rel="noopener">${esc(SRC.mhlw[0])}</a></p>
    </section>
    <button class="btn" data-act="start" data-name="${esc(p.n)}" data-part="${esc(p.p)}">この施術で経過の記録をはじめる</button>
    <button class="btn line" data-act="copyq" data-name="${esc(p.n)}">先生に聞くことをコピーする</button>
  </div>`;
}

function setup() {
  const part = pending?.part || PARTS[0], name = pending?.name;
  pending = null;
  return `<div class="wrap">
    <p class="eyebrow">はじめに</p><h2>どの施術の経過を記録しますか</h2>
    <form data-form="setup" class="stack">
      <label class="field" for="sp">部位</label><select id="sp" name="part">${PARTS.map((p) => `<option ${p === part ? "selected" : ""}>${esc(p)}</option>`).join("")}</select>
      <label class="field" for="sn">施術</label><select id="sn" name="name">${PROCS.filter((p) => p.p === part).map((p) => `<option ${p.n === name ? "selected" : ""}>${esc(p.n)}</option>`).join("")}</select>
      <label class="field" for="sd">施術日</label><input id="sd" type="date" name="date" required max="${new Date().toISOString().slice(0, 10)}">
      <p class="fine">記録はこの端末のブラウザにだけ保存されます。サーバーには送りません。</p>
      <button class="btn">記録をはじめる</button>
    </form></div>`;
}

function scale(name, title, val) {
  return `<fieldset style="border:0;padding:0;margin:18px 0 0"><legend style="font-weight:700;margin-bottom:6px">${title}</legend>
    <div class="scale">${[0, 1, 2, 3, 4, 5].map((i) => `<span><input type="radio" id="${name}${i}" name="${name}" value="${i}" ${i === val ? "checked" : ""}><label for="${name}${i}">${i === 0 ? "なし" : i}</label></span>`).join("")}</div>
    <div class="scale-cap"><span>弱い</span><span>強い</span></div></fieldset>`;
}

function log() {
  if (!S.proc) return setup();
  const n = dayOf(S.date);
  const recs = [...S.records].reverse();
  return `<div class="wrap">
    <p class="eyebrow">${esc(S.proc)}</p><h2>${esc(dayLabel(n))}の記録</h2>
    <p class="fine" style="margin:4px 0 0">施術日 ${esc(fmtD(S.date))}　<a href="#" data-act="reset">施術や日付を変える</a></p>
    <form data-form="log">
      ${scale("pain", "いまの痛み", 0)}${scale("swell", "腫れの自覚", 0)}${scale("bruise", "内出血", 0)}
      <label class="field" for="note">気になること（任意）</label><textarea id="note" name="note" maxlength="300" placeholder="例：右の目の下の色が、昨日より濃く見える"></textarea>
      <details><summary>当てはまる症状があれば選ぶ</summary>
        ${FLAGS.map((f, i) => `<label class="check"><input type="checkbox" name="flag" value="${i}"><span>${esc(f)}</span></label>`).join("")}
      </details>
      <label class="field" for="photo">写真（任意）</label><input id="photo" type="file" accept="image/*">
      <p class="fine">写真はこの端末の中だけに保存します。送信はしません。同じ場所・明るさ・角度で撮ると比べやすくなります。</p>
      <div style="margin-top:16px"><button class="btn">記録を保存して、相談文をつくる</button></div>
    </form>
    ${S.records.filter((r) => r.photo).length >= 2 ? `<a class="row" style="margin-top:30px" href="#/compare"><span><b>写真をそろえて比べる</b><small>前と今を、同じ向きに自動でそろえます</small></span><span class="arr">→</span></a>` : ""}
    <h3 style="margin-top:34px">これまでの記録</h3>
    ${recs.length ? `<ul class="timeline">${recs.map((r) => `<li><b>${esc(fmtDT(r.ts))}</b>　<span class="fine">${esc(dayLabel(r.day))}</span><br>痛み ${lv(r.pain)}　腫れ ${lv(r.swell)}　内出血 ${lv(r.bruise)}${r.flags.length ? `<br><span style="color:var(--wine)">当てはまる症状：${esc(r.flags.map((i) => FLAGS[i]).join("、"))}</span>` : ""}${r.note ? `<br>${esc(r.note)}` : ""}${r.photo ? `<img src="${r.photo}" alt="${esc(fmtDT(r.ts))}の写真">` : ""}<br><a class="fine" href="#/consult?id=${r.id}">この記録で相談文をつくる</a>　<a class="fine" href="#" data-act="del" data-id="${r.id}">削除</a></li>`).join("")}</ul>` : `<p class="fine">まだ記録はありません。</p>`}
  </div>`;
}

function message(r, prev) {
  const lines = [`お世話になっております。${S.proc}を${fmtD(S.date)}に受けました。${dayLabel(r.day)}です。`];
  lines.push(`${fmtDT(r.ts)}の記録では、痛みは${lv(r.pain)}、腫れの自覚は${lv(r.swell)}、内出血は${lv(r.bruise)}です。`);
  if (prev) lines.push(`前回（${fmtDT(prev.ts)}）は、痛み${lv(prev.pain)}、腫れの自覚${lv(prev.swell)}、内出血${lv(prev.bruise)}でした。`);
  if (r.note) lines.push(`気になっていること：${r.note}`);
  if (r.flags.length) lines.push(`当てはまる症状：${r.flags.map((i) => FLAGS[i]).join("、")}。どう対応すればよいか、至急ご指示ください。`);
  else lines.push("経過として、このまま様子を見てよいか、ご確認いただけますでしょうか。");
  if (r.photo) lines.push("写真を添付します。");
  return lines.join("\n");
}

function consult(q) {
  const id = new URLSearchParams(q).get("id");
  const idx = id ? S.records.findIndex((r) => r.id === id) : S.records.length - 1;
  const r = S.records[idx];
  const check = `<section class="card" style="margin-top:22px"><h3>受ける前に、もう一度</h3>${CHECK4.map((c) => `<label class="check"><input type="checkbox"><span>${esc(c)}</span></label>`).join("")}<p class="fine" style="margin:6px 0 0">出典：<a href="${SRC.mhlw[1]}" target="_blank" rel="noopener">${esc(SRC.mhlw[0])}</a>。その場で契約や施術をしないことも大切です（<a href="${SRC.kokusen21[1]}" target="_blank" rel="noopener">国民生活センター</a>）。</p></section>`;
  if (!r) return `<div class="wrap"><p class="eyebrow">先生への相談文</p><h2>相談</h2><p>記録をつけると、入力した内容から相談文の下書きを作ります。</p><a class="btn" href="#/log">経過を記録する</a>${check}</div>`;
  const urgent = r.flags.length > 0;
  return `<div class="wrap">
    <p class="eyebrow">入力した記録から作成</p><h2>先生への相談文</h2>
    ${urgent ? `<div class="card warn" style="margin-top:14px"><b>強い症状があるときは、メッセージの返事を待たず、クリニックに電話してください。</b>${r.flags.includes(8) ? "息苦しさ、胸の痛み、意識がもうろうとする場合は、ためらわず119番へ。" : ""}</div>` : ""}
    <p class="fine">内容を確認して、書き換えられます。記録にないことは書いていません。</p>
    <textarea id="msg" style="min-height:300px">${esc(message(r, S.records[idx - 1]))}</textarea>
    <div class="stack" style="margin-top:14px"><button class="btn" data-act="copy">相談文をコピー</button>
    <p class="fine">コピーしたら、いつもの連絡先（公式LINEなど）に貼り付けてください。写真は必要に応じて、別に添付してください。</p>
    <a class="btn line" href="#/log">記録に戻る</a></div>
    ${check}</div>`;
}

const urgent = () => `<a class="back" href="#/home">← ホーム</a><div class="wrap">
  <p class="eyebrow">受診を急ぐサイン</p><h2>こんなときは、すぐにクリニックへ</h2>
  <div class="card warn" style="margin-top:14px">${FLAGS.map((f) => `<p style="margin:0 0 8px">・${esc(f)}</p>`).join("")}</div>
  <p>当てはまる場合は、メッセージを待たず、施術を受けたクリニックに電話してください。つながらないとき、息苦しさや強い胸の痛み、意識がもうろうとするときは、119番へ。</p>
  <p class="fine">この一覧は目安で、診断ではありません。ない場合でも、不安なときは遠慮なく連絡してください。</p>
  <p class="fine">一人で悩まず相談できる窓口：消費者ホットライン「188」（<a href="${SRC.kokusen21[1]}" target="_blank" rel="noopener">国民生活センター</a>）、各自治体の医療安全支援センター（<a href="${SRC.mhlw[1]}" target="_blank" rel="noopener">厚生労働省</a>）。</p></div>`;

const policy = () => `<a class="back" href="#/home">← ホーム</a><div class="wrap stack">
  <div><p class="eyebrow">編集方針</p><h2>情報の調べ方</h2></div>
  <section class="card"><h3>やらないこと</h3><p style="margin:0">診断、原因の推測、経過の良し悪しの判定、治療の助言、特定のクリニックや医師の評価・おすすめはしません。広告料や紹介料は受け取りません。</p></section>
  <section class="card"><h3>料金の出典</h3><p style="margin:0">各クリニックの公式料金ページに載っていた額の範囲です（2026年11月8日に確認）。口コミや広告の金額は使っていません。載っていない施術は「確認できなかった」と表示します。</p></section>
  <section class="card"><h3>効果・リスク・ダウンタイム</h3><p style="margin:0">出典を確認できたものだけを載せます。確認できていない施術には、載せていないと明記します。</p></section>
  <section class="card"><h3>記録のあつかい</h3><p style="margin:0">記録と写真は、この端末のブラウザにだけ保存します。サーバーに送りません。AIも使っていません。「写真をそろえて比べる」の顔の検出も、端末の中だけで行います。ブラウザのデータを消すと、記録も消えます。</p></section>
  <section class="card"><h3>参考にした公的情報</h3>${Object.values(SRC).map(([t, u]) => `<p style="margin:0 0 6px">・<a href="${u}" target="_blank" rel="noopener">${esc(t)}</a></p>`).join("")}</section></div>`;

// ---- ルーター ----
function render() {
  const raw = (location.hash || "#/home").slice(1);
  const [path, query = ""] = raw.split("?");
  const seg = path.split("/").filter(Boolean);
  let tab = seg[0] || "home", html;
  if (tab === "home") html = home();
  else if (tab === "search") html = search(query);
  else if (tab === "proc") { html = proc(decodeURIComponent(seg.slice(1).join("/"))); tab = "search"; }
  else if (tab === "log") html = log();
  else if (tab === "consult") { html = consult(query); tab = "log"; }
  else if (tab === "compare") { html = `<a class="back" href="#/log">← 記録</a><div id="cmp-root"></div>`; tab = "log"; }
  else if (tab === "urgent") { html = urgent(); tab = "home"; }
  else if (tab === "policy") { html = policy(); tab = "home"; }
  else { html = home(); tab = "home"; }
  view.innerHTML = html;
  if (seg[0] === "compare" && window.COMPARE) window.COMPARE.mount($("#cmp-root"), S.records);
  document.querySelectorAll("#tabs a").forEach((a) => (a.dataset.tab === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  window.scrollTo(0, 0);
}
addEventListener("hashchange", render);
const go = (h) => { if (location.hash === h) render(); else location.hash = h; };

// ---- 操作 ----
view.addEventListener("change", (e) => {
  if (e.target.id === "sp") $("#sn").innerHTML = PROCS.filter((p) => p.p === e.target.value).map((p) => `<option>${esc(p.n)}</option>`).join("");
});
view.addEventListener("submit", async (e) => {
  const f = e.target.dataset.form; if (!f) return;
  e.preventDefault();
  const fd = new FormData(e.target);
  if (f === "search") { const q = String(fd.get("q") || "").trim(); location.hash = "#/search" + (q ? "?q=" + encodeURIComponent(q) : ""); }
  if (f === "setup") { S = { proc: fd.get("name"), date: fd.get("date"), records: [] }; save(); go("#/log"); }
  if (f === "log") {
    const file = $("#photo").files[0];
    let photo = null;
    if (file) { try { photo = await shrink(file); } catch { toast("写真を読み込めませんでした。写真なしで保存します"); } }
    const rec = { id: String(Date.now()), ts: Date.now(), day: dayOf(S.date), pain: +fd.get("pain"), swell: +fd.get("swell"), bruise: +fd.get("bruise"), note: String(fd.get("note") || "").trim(), flags: fd.getAll("flag").map(Number), photo };
    S.records.push(rec);
    if (!save()) { rec.photo = null; if (!save()) { S.records.pop(); toast("保存できませんでした"); return; } toast("写真は容量の都合で保存できませんでした"); }
    location.hash = "#/consult?id=" + rec.id;
  }
});
view.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const a = b.dataset.act;
  if (a === "start") {
    if (S.proc && !confirm("いまの記録を消して、この施術で最初から始めますか？")) return;
    S = { proc: null, date: "", records: [] }; save(); pending = { name: b.dataset.name, part: b.dataset.part }; go("#/log");
  }
  if (a === "reset") { e.preventDefault(); if (confirm("施術と記録を消して、最初から設定し直しますか？")) { S = { proc: null, date: "", records: [] }; save(); render(); } }
  if (a === "del") { e.preventDefault(); if (confirm("この記録を削除しますか？")) { S.records = S.records.filter((r) => r.id !== b.dataset.id); save(); render(); } }
  if (a === "copy") copy($("#msg").value);
  if (a === "copyq") copy(`${b.dataset.name}について、次のことを教えてください。\n${CHECK4.map((c, i) => `${i + 1}. ${c.replace("最後にもう一度、確認しましょう。", "")}`).join("\n")}\n5. 費用の総額（診察料・麻酔・薬・再診・修正を含む）を、書面でいただけますか？`);
});
async function copy(t) {
  try { await navigator.clipboard.writeText(t); toast("コピーしました"); }
  catch { const x = document.createElement("textarea"); x.value = t; document.body.append(x); x.select(); try { document.execCommand("copy"); toast("コピーしました"); } catch { toast("コピーできませんでした。長押しで選択してください"); } x.remove(); }
}
function shrink(file) {
  return new Promise((ok, ng) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { const m = 640, s = Math.min(1, m / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", 0.7)); };
    img.onerror = () => { URL.revokeObjectURL(url); ng(); };
    img.src = url;
  });
}
render();
})();
