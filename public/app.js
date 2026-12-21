// FAHEEM VIDEO STUDIO front end (plain JS, no build step).
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const URDU = /[\u0600-\u06FF]/;
  let ST = null; // status
  let lang = localStorage.getItem("fvs.lang") || "en";
  let photo = null; // { name, data }
  const t = (k) => (I18N[lang] && I18N[lang][k]) || I18N.en[k] || k;

  const api = async (url, opts = {}) => {
    const r = await fetch(url, { method: opts.body ? "POST" : "GET", headers: opts.body ? { "Content-Type": "application/json" } : {}, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
    return j;
  };
  const toast = (m, bad) => { const el = $("#toast"); el.textContent = m; el.className = "toast" + (bad ? " bad" : ""); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.add("hidden"), 3500); };
  const paintIcons = (root = document) => root.querySelectorAll("[data-icon]").forEach((e) => { if (!e.firstChild || e.dataset.painted !== e.dataset.icon) { e.innerHTML = icon(e.dataset.icon); e.dataset.painted = e.dataset.icon; } });
  function applyLang() {
    document.querySelectorAll("[data-t]").forEach((e) => (e.textContent = t(e.dataset.t)));
    document.querySelectorAll("[data-tp]").forEach((e) => (e.placeholder = t(e.dataset.tp)));
    $("#langLabel").textContent = lang === "en" ? "Roman Urdu" : "English";
  }
  const seg = (id) => { const el = $(id); el.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; el.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); }); return () => el.querySelector(".on")?.dataset.v; };
  const getMode = seg("#segMode"), getLang = seg("#segLang"), getAspect = seg("#segAspect"), getLen = seg("#segLen");

  // ---------- tabs ----------
  $("#tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-view]"); if (!b) return;
    document.querySelectorAll("#tabs .tab").forEach((x) => x.classList.toggle("on", x === b));
    for (const v of ["video", "voice", "dub"]) $("#view" + v[0].toUpperCase() + v.slice(1)).classList.toggle("hidden", v !== b.dataset.view);
    if (b.dataset.view === "voice") voiceView();
    if (b.dataset.view === "dub") dubView();
  });
  const opt = (value, label, cur) => `<option value="${esc(value)}" ${String(cur) === String(value) ? "selected" : ""}>${esc(label)}</option>`;
  const cap1 = (x) => String(x).charAt(0).toUpperCase() + String(x).slice(1);
  const LBL = {
    quality: (v) => t("q" + cap1(v)), imageStyle: (v) => t("st" + cap1(v)), camera: (v) => t("cam" + cap1(v)), shot: (v) => t("shot" + cap1(v)), transition: (v) => t("tr" + cap1(v)),
    colorFilter: (v) => t("cf" + cap1(v)), captionSize: (v) => t("sz" + cap1(v)), captionColor: (v) => t("col" + cap1(v)), captionPos: (v) => t("pos" + cap1(v)),
    voicePreset: (v) => t("vp" + cap1(v)), logoCorner: (v) => ({ "top-left": t("cnTl"), "top-right": t("cnTr"), "bottom-left": t("cnBl"), "bottom-right": t("cnBr") }[v]),
    res: (v) => ({ 480: "480p", 720: "720p", 1080: "1080p (Full HD)", 1440: "1440p (2K)", 2160: "2160p (4K)" }[v]), aspect: (v) => (v === "both" ? t("both") + " (9:16 + 16:9)" : v),
    fps: (v) => v + " fps", targetLength: (v) => (Number(v) >= 180 ? t("len3m") : v + "s"),
  };
  async function uploadFile(file) {
    const r = await fetch(`/api/upload?name=${encodeURIComponent(file.name)}`, { method: "POST", body: file });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
    return j;
  }

  function addMsg(html, cls = "bot") { const d = document.createElement("div"); d.className = "msg " + cls; d.innerHTML = html; $("#thread").appendChild(d); paintIcons(d); d.scrollIntoView({ behavior: "smooth", block: "end" }); return d; }

  async function loadStatus() {
    ST = await api("/api/status");
    $("#ver").textContent = "v" + ST.version;
    if (!localStorage.getItem("fvs.lang")) lang = ST.settings.uiLang || "en";
    applyLang();
    const h = [];
    h.push(ST.tools.ffmpeg && ST.tools.fonts ? `<span class="ok">${icon("check")}${t("toolsOk")}</span>` : `<span class="bad">${icon("alert")}${t("noFf")}: ${esc(ST.tools.ffmpegHint)}</span>`);
    if (!ST.tools.edge) h.push(`<span class="warn">${icon("alert")}${t("noEdge")}: ${esc(ST.tools.edgeHint)}</span>`);
    if (!ST.settings.groqKey) h.push(`<span class="warn">${icon("alert")}${t("noGroq")}</span>`);
    $("#health").innerHTML = h.join("");
  }

  // ---------- composer ----------
  $("#btnPhoto").onclick = () => $("#file").click();
  $("#file").onchange = () => {
    const f = $("#file").files[0]; if (!f) return;
    if (f.size > 15 * 1024 * 1024) return toast("Max 15 MB", true);
    const rd = new FileReader();
    rd.onload = () => { photo = { name: f.name, data: rd.result }; $("#photoThumb").src = rd.result; $("#photoName").textContent = f.name; $("#photoChip").classList.remove("hidden"); };
    rd.readAsDataURL(f);
  };
  $("#photoX").onclick = () => { photo = null; $("#file").value = ""; $("#photoChip").classList.add("hidden"); };
  $("#input").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send(); });
  $("#btnSend").onclick = send;

  async function send() {
    const input = $("#input").value.trim();
    if (!input && !photo) return $("#input").focus();
    const a = getAspect();
    const body = { mode: getMode(), input, lang: getLang(), aspect: a, aspects: a === "both" ? ["9:16", "16:9"] : [a], photo, options: { targetLength: Number(getLen()) || 30 } };
    addMsg(`${photo ? `<img class="uthumb" src="${photo.data}" alt="">` : ""}<div class="${URDU.test(input) ? "ur" : ""}">${esc(input || t("attachHint"))}</div><div class="meta">${esc(body.lang === "ur" ? t("urdu") : t("english"))} · ${esc(body.aspects.join(" + "))}</div>`, "me");
    const wait = addMsg(`<span class="spin">${icon("loader")}</span> ${t("writing")}`);
    $("#btnSend").disabled = true;
    try {
      const { doc } = await api("/api/script", { body });
      wait.remove();
      $("#input").value = ""; $("#photoX").click();
      editor(doc);
    } catch (e) { wait.innerHTML = `<span class="bad">${icon("alert")} ${esc(e.message)}</span>`; }
    finally { $("#btnSend").disabled = false; }
  }

  // ---------- script editor ----------
  function sceneRow(s, i, doc) {
    const ur = URDU.test(s.text) || doc.lang === "ur";
    return `<div class="scene" data-id="${esc(s.id)}">
      <div class="shead"><b>${t("scene")} ${i + 1}</b>${s.image ? `<img class="sthumb" src="/media/${doc.id}/img/${esc(s.image)}" alt="">` : ""}
        <span class="sp"></span><button class="icon" data-act="up" title="Up">${icon("up")}</button><button class="icon" data-act="down" title="Down">${icon("down")}</button><button class="icon" data-act="del" title="Delete">${icon("trash")}</button></div>
      <label>${t("voiceText")}<textarea class="f-text ${ur ? "ur" : ""}" dir="${ur ? "rtl" : "ltr"}" rows="2">${esc(s.text)}</textarea></label>
      <div class="three"><label>${t("visual")}<input class="f-visual" value="${esc(s.visual)}"></label><label class="sm">${t("seconds")}<input class="f-sec" type="number" min="2" max="30" value="${s.seconds}"></label>
        <label class="sm">${t("oCamera")}<select class="f-motion">${((ST && ST.choices && ST.choices.camera) || ["auto"]).map((m) => opt(m, LBL.camera(m), s.motion)).join("")}</select></label>
        <label class="sm">${t("oShot")}<select class="f-shot">${((ST && ST.choices && ST.choices.shots) || ["auto"]).map((m) => opt(m, LBL.shot(m), s.shot || "auto")).join("")}</select></label></div>
    </div>`;
  }
  function editor(doc) {
    const box = addMsg("");
    box.classList.add("card");
    const draw = () => {
      box.innerHTML = `<div class="chead"><span data-icon="film"></span><b>${esc(doc.title)}</b><span class="pill">${esc(doc.via === "groq" ? "Groq" : "Local")}</span><span class="pill">${esc(doc.aspects.join(" + "))}</span></div>
        ${doc.note ? `<p class="note">${esc(doc.note)}</p>` : ""}
        <p class="muted">${doc.approved ? t("approved") : t("scriptReady")}</p>
        <label>${t("title")}<input class="f-title" value="${esc(doc.title)}"></label>
        <label>${t("description")}<textarea class="f-desc" rows="2">${esc(doc.description)}</textarea></label>
        <label>${t("tags")}<input class="f-tags" value="${esc(doc.tags.join(", "))}"></label>
        <div class="scenes">${doc.scenes.map((s, i) => sceneRow(s, i, doc)).join("")}</div>
        ${optsPanel(doc)}
        <div class="btns"><button class="ghost" data-act="add">${icon("plus")}${t("addScene")}</button><span class="sp"></span>
          <button class="${doc.approved ? "ghost" : "primary"}" data-act="approve">${icon("check")}${doc.approved ? t("approved") : t("approve")}</button>
          <button class="primary" data-act="render" ${doc.approved ? "" : "disabled"}>${icon("play")}${t("render")}</button></div>`;
      paintIcons(box);
    };
    const collect = () => ({
      title: $(".f-title", box).value, description: $(".f-desc", box).value, tags: $(".f-tags", box).value.split(","),
      scenes: [...box.querySelectorAll(".scene")].map((el) => ({ id: el.dataset.id, text: $(".f-text", el).value, visual: $(".f-visual", el).value, seconds: Number($(".f-sec", el).value) || 5, motion: $(".f-motion", el).value, shot: $(".f-shot", el).value })),
    });
    // Render options + camera: saved right away, approval kept (they are not the script).
    let optTimer = null, pending = null, inflight = Promise.resolve();
    const flushOpts = () => {
      clearTimeout(optTimer);
      if (!pending) return inflight;
      const patch = pending; pending = null;
      inflight = inflight.then(async () => { try { const keep = doc.approved; doc = (await api(`/api/project/${doc.id}/options`, { body: patch })).doc; doc.approved = keep && doc.approved; refreshOpts(); } catch (er) { toast(er.message, true); } });
      return inflight;
    };
    const saveOpts = (patch) => {
      const motions = { ...((pending && pending.motions) || {}), ...(patch.motions || {}) };
      const shots = { ...((pending && pending.shots) || {}), ...(patch.shots || {}) };
      pending = { ...(pending || {}), ...patch };
      if (Object.keys(motions).length) pending.motions = motions;
      if (Object.keys(shots).length) pending.shots = shots;
      clearTimeout(optTimer); optTimer = setTimeout(flushOpts, 250);
    };
    const refreshOpts = () => { const el = $(".ropts", box); if (!el) return; const open = el.open; el.outerHTML = optsPanel(doc); $(".ropts", box).open = open; paintIcons(box); };
    box.addEventListener("change", (e) => {
      const el = e.target;
      if (el.classList.contains("f-motion")) { saveOpts({ motions: { [el.closest(".scene").dataset.id]: el.value } }); return; }
      if (el.classList.contains("f-shot")) { saveOpts({ shots: { [el.closest(".scene").dataset.id]: el.value } }); return; }
      const k = el.dataset.o; if (!k) return;
      if (k === "logoFile") { const f = el.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = async () => { try { doc = (await api(`/api/project/${doc.id}/logo`, { body: { data: rd.result } })).doc; refreshOpts(); toast(t("optSaved")); } catch (er) { toast(er.message, true); } }; rd.readAsDataURL(f); return; }
      const v = el.type === "checkbox" ? el.checked : el.type === "range" || el.type === "number" ? Number(el.value) : el.value;
      saveOpts(k === "aspect" ? { aspect: v } : { [k]: v });
    });
    box.addEventListener("input", (e) => { if (e.target.closest(".ropts") || e.target.classList.contains("f-motion") || e.target.classList.contains("f-shot")) { const o = e.target; if (o.type === "range" && o.nextElementSibling) o.nextElementSibling.textContent = Math.round(Number(o.value) * 100) + "%"; return; } if (doc.approved) { doc.approved = false; box.querySelector('[data-act="render"]').disabled = true; const ab = box.querySelector('[data-act="approve"]'); ab.className = "primary"; ab.innerHTML = icon("check") + t("approve"); box.querySelector(".muted").textContent = t("edited"); } });
    box.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      const act = b.dataset.act;
      await flushOpts();
      const cur = collect();
      if (["up", "down", "del"].includes(act)) {
        const id = b.closest(".scene").dataset.id; const i = cur.scenes.findIndex((s) => s.id === id);
        if (act === "del") cur.scenes.splice(i, 1);
        else { const j = i + (act === "up" ? -1 : 1); if (j >= 0 && j < cur.scenes.length) [cur.scenes[i], cur.scenes[j]] = [cur.scenes[j], cur.scenes[i]]; }
        doc = (await api(`/api/project/${doc.id}`, { body: cur })).doc; return draw();
      }
      if (act === "add") { cur.scenes.push({ text: "", visual: "", seconds: 5, image: doc.photo || null }); doc = (await api(`/api/project/${doc.id}`, { body: cur })).doc; return draw(); }
      if (act === "approve") { try { doc = (await api(`/api/project/${doc.id}`, { body: { ...cur, approve: true } })).doc; draw(); } catch (er) { toast(er.message, true); } return; }
      if (act === "render") return render(doc);
      if (act === "logoRemove") { doc = (await api(`/api/project/${doc.id}/logo`, { body: { remove: true } })).doc; return refreshOpts(); }
    });
    draw();
  }

  // ---------- render options panel ----------
  function optsPanel(doc) {
    const o = doc.options || {}, C = (ST && ST.choices) || {};
    const aspect = doc.aspects.length > 1 ? "both" : doc.aspects[0];
    const sel = (k, list, cur, label) => `<label>${label}<select data-o="${k}">${(list || []).map((v) => opt(v, (LBL[k] || String)(v), cur)).join("")}</select></label>`;
    const chk = (k, label, dis) => `<label class="chk"><input type="checkbox" data-o="${k}" ${o[k] ? "checked" : ""} ${dis ? "disabled" : ""}> ${label}</label>`;
    const rng = (k, label, max) => `<label>${label}<span class="rng"><input type="range" data-o="${k}" min="0" max="${max}" step="0.05" value="${o[k]}"><b>${Math.round(o[k] * 100)}%</b></span></label>`;
    const slow = (C.slowRes || []).includes(String(o.res));
    return `<details class="ropts" open><summary>${icon("sliders")}<b>${t("rOpts")}</b><span class="muted small">${t("rOptsNote")}</span></summary>
      <div class="ogrid">
        ${sel("res", C.resolutions, o.res, t("oRes"))}${sel("aspect", C.aspects, aspect, t("oAspect"))}${sel("fps", C.fps, o.fps, t("oFps"))}${sel("quality", C.quality, o.quality, t("oQuality"))}
      </div>
      ${slow ? `<p class="warn small">${icon("alert")} ${t("slowWarn")}</p>` : ""}
      <div class="ogrid">
        ${sel("imageStyle", C.imageStyles, o.imageStyle, t("oStyle"))}${sel("transition", C.transitions, o.transition, t("oTransition"))}${sel("colorFilter", C.colorFilters, o.colorFilter, t("oColor"))}${sel("voicePreset", C.voicePresets, o.voicePreset, t("oVoiceFx"))}
      </div>
      <div class="ogrid">${chk("upscale", t("oUpscale"))}${chk("aiUpscale", t("oAiUp"))}</div>
      ${o.aiUpscale ? `<p class="small ${ST && ST.tools.realesrgan ? "ok" : "warn"}">${ST && ST.tools.realesrgan ? t("aiUpFound") : t("aiUpMissing")}</p>` : ""}
      <h5>${t("oCaptions")}</h5>
      <div class="ogrid">${chk("captions", t("oCaptions"))}${sel("captionSize", C.captionSizes, o.captionSize, t("oCapSize"))}${sel("captionColor", C.captionColors, o.captionColor, t("oCapColor"))}${sel("captionPos", C.captionPos, o.captionPos, t("oCapPos"))}</div>
      ${chk("wordPop", t("oWordPop"))}
      <h5>${t("sVoice")}</h5>
      <div class="ogrid">${chk("music", t("oMusic"))}${rng("musicVolume", t("oMusicVol"), 1)}${rng("voiceVolume", t("oVoiceVol"), 2)}</div>
      <h5>${t("oLogo")}</h5>
      <div class="ogrid">
        <label>${t("oLogo")}<span class="logorow">${o.logo ? `<img class="sthumb" src="/media/${doc.id}/img/${esc(o.logo)}" alt=""><button class="ghost" data-act="logoRemove">${icon("trash")}${t("logoRemove")}</button>` : `<label class="btn ghost filebtn">${icon("upload")}${t("logoUpload")}<input type="file" data-o="logoFile" accept="image/png" hidden></label>`}</span></label>
        ${sel("logoCorner", C.corners, o.logoCorner, t("oLogoCorner"))}${rng("logoOpacity", t("oLogoOp"), 1)}
      </div>
      <div class="ogrid">${chk("thumbnail", t("oThumb"))}${chk("titleCard", t("oTitleCard"))}<label class="chk dis" title="${esc(t("lipsyncNote"))}"><input type="checkbox" disabled> ${t("lipsync")}</label></div>
    </details>`;
  }

  // ---------- render ----------
  async function poll(id, onTick) {
    for (;;) {
      const { job } = await api(`/api/job/${id}`);
      onTick && onTick(job);
      if (job.status !== "running") return job;
      await new Promise((r) => setTimeout(r, 1200));
    }
  }
  async function render(doc) {
    const box = addMsg(`<div class="prog"><span class="spin">${icon("loader")}</span> <span class="ptxt">${t("rendering")}</span><div class="bar"><i style="width:0%"></i></div></div>`);
    try {
      const { job } = await api(`/api/render/${doc.id}`, { body: {} });
      const j = await poll(job, (jb) => {
        const p = jb.progress || {};
        const overall = p.parts ? Math.round((((p.part || 1) - 1) * 100 + (p.pct || 0)) / p.parts) : p.pct || 0;
        $(".bar i", box).style.width = overall + "%";
        $(".ptxt", box).textContent = `${t("rendering")} ${p.aspect || ""} ${p.scene ? `${t("scene")} ${p.scene}/${p.n} (${p.step})` : p.step || ""} ${overall}%`;
      });
      if (j.status === "error") throw new Error(j.error);
      box.remove();
      const full = (await api(`/api/project/${doc.id}`)).doc;
      result(full, j.result.renders);
    } catch (e) { box.innerHTML = `<span class="bad">${icon("alert")} ${t("failed")}: ${esc(e.message)}</span>`; }
  }

  function result(doc, renders) {
    const vids = renders.map((r) => `<div class="vid ${r.aspect === "9:16" ? "tall" : "wide"}">
      <video controls preload="metadata" src="/media/${doc.id}/out/${esc(r.file)}?v=${encodeURIComponent(r.at)}"></video>
      <div class="vmeta"><span class="pill">${esc(r.aspect)}</span>${r.w ? `<span class="pill">${r.w}x${r.h} · ${r.fps} fps</span>` : ""}<span>${r.seconds}s · ${(r.bytes / 1048576).toFixed(1)} MB</span></div>
      <div class="btns"><a class="btn primary" href="/media/${doc.id}/out/${esc(r.file)}?download=1">${icon("download")}${t("download")}</a>${r.srt ? `<a class="btn ghost" href="/media/${doc.id}/out/${esc(r.srt)}?download=1">${icon("download")}${t("subtitles")}</a>` : ""}${r.thumb ? `<a class="btn ghost" href="/media/${doc.id}/out/${esc(r.thumb)}?download=1">${icon("image")}${t("thumbnail")}</a>` : ""}</div>
      ${r.thumb ? `<img class="thumbimg" src="/media/${doc.id}/out/${esc(r.thumb)}?v=${encodeURIComponent(r.at)}" alt="">` : ""}
      ${r.notes && r.notes.length ? `<details class="note"><summary>${r.notes.length} note(s)</summary>${r.notes.map((n) => `<div>${esc(n)}</div>`).join("")}</details>` : ""}
    </div>`).join("");
    const box = addMsg(`<div class="chead"><span data-icon="check"></span><b>${t("done")}</b></div><div class="vids">${vids}</div>`);
    box.classList.add("card");
    publishPanel(doc, renders);
  }

  // ---------- publish ----------
  function publishPanel(doc, renders) {
    const opt = renders.map((r) => `<option value="${esc(r.aspect)}">${esc(r.aspect)} (${r.seconds}s)</option>`).join("");
    const box = addMsg(`<div class="chead"><span data-icon="upload"></span><b>${t("publish")}</b></div>
      <p class="muted">${t("publishNote")}</p>
      <div class="pub">
        <section><h4>${icon("youtube")} YouTube</h4>
          <div class="conn" data-svc="youtube"></div>
          <label>${t("which")}<select class="yt-a">${opt}</select></label>
          <label>${t("ytPrivacy")}<select class="yt-p"><option value="private" selected>${t("private")}</option><option value="unlisted">${t("unlisted")}</option><option value="public">${t("public")}</option></select></label>
          <label class="chk"><input type="checkbox" class="yt-k"> ${t("madeForKids")}</label>
          <button class="primary" data-act="yt">${icon("upload")}${t("ytPublish")}</button><div class="out yt-out"></div></section>
        <section><h4>${icon("music")} TikTok</h4>
          <div class="conn" data-svc="tiktok"></div>
          <label>${t("which")}<select class="tt-a">${opt}</select></label>
          <p class="muted small">Draft (inbox) upload. Unaudited TikTok apps cannot post public.</p>
          <button class="primary" data-act="tt">${icon("upload")}${t("ttPublish")}</button><div class="out tt-out"></div></section>
        <section><h4>${icon("code")} ${t("website")}</h4><div class="embed"><p class="muted small">${t("websiteNote")}</p></div></section>
      </div>`);
    box.classList.add("card");
    const conn = () => box.querySelectorAll(".conn").forEach((c) => {
      const svc = c.dataset.svc, on = ST.connected[svc];
      c.innerHTML = on ? `<span class="ok">${icon("check")}${t("connected")}</span> <button class="link" data-act="dc-${svc}">${t("disconnect")}</button>` : `<button class="ghost" data-act="cn-${svc}">${icon("link")}${svc === "youtube" ? t("connectYt") : t("connectTt")}</button>`;
    });
    conn();
    box.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      const act = b.dataset.act;
      if (act.startsWith("cn-")) {
        const svc = act.slice(3);
        window.open(`/oauth/${svc}/start`, "_blank", "width=520,height=720");
        const iv = setInterval(async () => { await loadStatus(); if (ST.connected[svc]) { clearInterval(iv); conn(); } }, 2500);
        setTimeout(() => clearInterval(iv), 5 * 60000);
        return;
      }
      if (act.startsWith("dc-")) { await api("/api/disconnect", { body: { service: act.slice(3) } }); await loadStatus(); return conn(); }
      if (act === "yt" || act === "tt") {
        b.disabled = true;
        const out = $(act === "yt" ? ".yt-out" : ".tt-out", box);
        out.innerHTML = `<span class="spin">${icon("loader")}</span>`;
        try {
          const body = act === "yt" ? { project: doc.id, aspect: $(".yt-a", box).value, privacyStatus: $(".yt-p", box).value, madeForKids: $(".yt-k", box).checked, title: doc.title, description: doc.description } : { project: doc.id, aspect: $(".tt-a", box).value };
          const { job } = await api(`/api/publish/${act === "yt" ? "youtube" : "tiktok"}`, { body });
          const j = await poll(job, (jb) => (out.innerHTML = `<span class="spin">${icon("loader")}</span> ${jb.progress?.pct || 0}%`));
          if (j.status === "error") throw new Error(j.error);
          if (act === "yt") {
            out.innerHTML = `<span class="ok">${icon("check")}</span> <a href="${esc(j.result.url)}" target="_blank">${esc(j.result.url)}</a> <span class="pill">${esc(j.result.privacy)}</span>`;
            $(".embed", box).innerHTML = `<textarea readonly rows="4">${esc(j.result.embed)}</textarea><button class="ghost" data-act="copy">${icon("copy")}${t("copy")}</button>`;
          } else out.innerHTML = `<span class="ok">${icon("check")}</span> ${esc(j.result.note)}`;
        } catch (er) { out.innerHTML = `<span class="bad">${icon("alert")} ${esc(er.message)}</span>`; }
        finally { b.disabled = false; }
      }
      if (act === "copy") { const ta = $(".embed textarea", box); await navigator.clipboard.writeText(ta.value).catch(() => { ta.select(); document.execCommand("copy"); }); toast(t("copied")); api("/api/log/website", { body: { what: doc.title, link: (ta.value.match(/src="([^"]+)"/) || [])[1] || "" } }).catch(() => {}); }
    });
  }

  // ---------- voice changer tab ----------
  function presetOptions(cur) {
    const list = [...((ST && ST.choices.voicePresets) || ["normal"])];
    if (ST && ST.tools.rvc) list.push("rvc");
    return list.map((v) => opt(v, t("vp" + cap1(v)), cur)).join("");
  }
  let voiceDrawn = false;
  function voiceView() {
    if (voiceDrawn) return; voiceDrawn = true;
    const box = $("#voiceBox");
    box.innerHTML = `<div class="msg card"><div class="chead"><span data-icon="mic"></span><b>${t("vcTitle")}</b></div><p class="muted">${t("vcSub")}</p>
      <div class="ogrid"><label>${t("chooseFile")}<input type="file" id="vcFile" accept="audio/*,video/*,.mkv"></label><label>${t("oVoiceFx")}<select id="vcPreset">${presetOptions("deep")}</select></label></div>
      <div class="btns"><span class="sp"></span><button class="primary" id="vcRun">${icon("wave")}${t("run")}</button></div><div id="vcOut" class="out"></div></div>`;
    paintIcons(box);
    let up = null, upName = "";
    $("#vcFile").onchange = () => { up = null; };
    $("#vcRun").onclick = async () => {
      const f = $("#vcFile").files[0]; if (!f) return toast(t("chooseFile"), true);
      const out = $("#vcOut"); $("#vcRun").disabled = true;
      try {
        if (!up || upName !== f.name) { out.innerHTML = `<span class="spin">${icon("loader")}</span> ${t("uploading")}`; up = await uploadFile(f); upName = f.name; }
        out.innerHTML = `<span class="spin">${icon("loader")}</span> ${t("working")}`;
        const { job } = await api("/api/voicefx", { body: { id: up.id, preset: $("#vcPreset").value } });
        const j = await poll(job, (jb) => (out.innerHTML = `<span class="spin">${icon("loader")}</span> ${t("working")} ${jb.progress?.pct || 0}%`));
        if (j.status === "error") throw new Error(j.error);
        const r = j.result, src = r.url + "?v=" + Date.now();
        out.innerHTML = `<p class="ok">${icon("check")} ${t("vcDone")}</p>${r.video ? `<video controls src="${src}" class="toolvid"></video>` : `<audio controls src="${src}"></audio>`}
          <div class="btns"><a class="btn primary" href="${r.url}?download=1">${icon("download")}${t("download")}</a></div>`;
        paintIcons(out);
      } catch (e) { out.innerHTML = `<span class="bad">${icon("alert")} ${esc(e.message)}</span>`; }
      finally { $("#vcRun").disabled = false; }
    };
  }

  // ---------- dubbing tab ----------
  const fmtT = (s) => { const m = Math.floor(s / 60), x = (s % 60).toFixed(1); return `${m}:${x.padStart(4, "0")}`; };
  let dubDrawn = false;
  function dubView() {
    if (dubDrawn) return; dubDrawn = true;
    const box = $("#dubBox");
    const miss = ST && !ST.tools.whisper;
    box.innerHTML = `<div class="msg card"><div class="chead"><span data-icon="subtitles"></span><b>${t("dubTitle")}</b></div><p class="muted">${t("dubSub")}</p>
      ${miss ? `<p class="warn small">${icon("alert")} ${t("noWhisper")}: ${esc(ST.tools.whisperHint)}</p>` : ""}
      <div class="ogrid"><label>${t("chooseFile")}<input type="file" id="dbFile" accept="video/*,.mkv"></label>
        <label>${t("dubTarget")}<select id="dbTarget">${opt("ur", t("urdu"), "ur")}${opt("en", t("english"), "ur")}</select></label>
        <label>${t("dubModel")}<select id="dbModel">${opt("base", t("mBase"), ST ? ST.settings.whisperModel : "base")}${opt("small", t("mSmall"), ST ? ST.settings.whisperModel : "base")}</select></label></div>
      <div class="btns"><span class="sp"></span><button class="primary" id="dbGo">${icon("wave")}${t("transcribe")}</button></div><div id="dbOut" class="out"></div></div><div id="dbEditor"></div>`;
    paintIcons(box);
    $("#dbGo").onclick = async () => {
      const f = $("#dbFile").files[0]; if (!f) return toast(t("chooseFile"), true);
      const out = $("#dbOut"); $("#dbGo").disabled = true;
      try {
        out.innerHTML = `<span class="spin">${icon("loader")}</span> ${t("uploading")}`;
        const up = await uploadFile(f);
        out.innerHTML = `<span class="spin">${icon("loader")}</span> ${t("transcribing")}`;
        const { job } = await api("/api/dub/start", { body: { id: up.id, target: $("#dbTarget").value, model: $("#dbModel").value } });
        const j = await poll(job, (jb) => (out.innerHTML = `<span class="spin">${icon("loader")}</span> ${t("transcribing")} ${jb.progress?.pct || 0}%`));
        if (j.status === "error") throw new Error(j.error);
        out.innerHTML = "";
        dubEditor(j.result.doc);
      } catch (e) { out.innerHTML = `<span class="bad">${icon("alert")} ${esc(e.message)}</span>`; }
      finally { $("#dbGo").disabled = false; }
    };
  }
  function dubEditor(d) {
    const box = $("#dbEditor");
    const ur = d.target === "ur";
    const draw = () => {
      box.innerHTML = `<div class="msg card"><div class="chead"><span data-icon="file"></span><b>${t("dubScript")}</b><span class="pill">${esc(d.sourceLang || "?")} &rarr; ${esc(d.target)}</span><span class="pill">${d.segments.length}</span></div>
        ${d.note ? `<p class="note">${esc(d.note)}</p>` : ""}<p class="muted">${d.approved ? t("approved") : t("dubEdit")}</p>
        <table class="dub"><tr><th>${t("time")}</th><th>${t("original")}</th><th>${t("translatedL")}</th></tr>
        ${d.segments.map((s) => `<tr><td class="tm">${fmtT(s.start)}<br>${fmtT(s.end)}</td><td class="orig">${esc(s.text)}</td><td><textarea class="d-tr ${ur ? "ur" : ""}" dir="${ur ? "rtl" : "ltr"}" rows="2">${esc(s.translated)}</textarea></td></tr>`).join("")}</table>
        <div class="ogrid"><label>${t("dubMode")}<select class="d-mode">${opt("duck", t("duck"), d.mode)}${opt("replace", t("replace"), d.mode)}</select></label>
          <label>${t("oVoiceFx")}<select class="d-vp">${presetOptions(d.voicePreset).replace(/<option value="rvc"[^>]*>[^<]*<\/option>/, "")}</select></label>
          <label class="chk"><input type="checkbox" class="d-cap" ${d.captions ? "checked" : ""}> ${t("burnCaps")}</label></div>
        <div class="btns"><span class="sp"></span>
          <button class="${d.approved ? "ghost" : "primary"}" data-act="approve">${icon("check")}${d.approved ? t("approved") : t("approve")}</button>
          <button class="primary" data-act="render" ${d.approved ? "" : "disabled"}>${icon("play")}${t("renderDub")}</button></div><div class="out d-out"></div></div>`;
      paintIcons(box);
    };
    const collect = () => ({ segments: [...box.querySelectorAll(".d-tr")].map((x) => ({ translated: x.value })), mode: $(".d-mode", box).value, voicePreset: $(".d-vp", box).value, captions: $(".d-cap", box).checked });
    box.oninput = box.onchange = () => { if (d.approved) { d.approved = false; box.querySelector('[data-act="render"]').disabled = true; const ab = box.querySelector('[data-act="approve"]'); ab.className = "primary"; ab.innerHTML = icon("check") + t("approve"); $(".muted", box).textContent = t("edited"); } };
    box.onclick = async (e) => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      if (b.dataset.act === "approve") { try { d = (await api(`/api/dub/${d.id}`, { body: { ...collect(), approve: true } })).doc; draw(); } catch (er) { toast(er.message, true); } return; }
      if (b.dataset.act === "render") {
        const out = $(".d-out", box); b.disabled = true;
        try {
          const { job } = await api(`/api/dub/${d.id}/render`, { body: {} });
          const j = await poll(job, (jb) => (out.innerHTML = `<span class="spin">${icon("loader")}</span> ${t("dubbing")} ${jb.progress?.pct || 0}%`));
          if (j.status === "error") throw new Error(j.error);
          const r = j.result, base = `/tools-media/${d.id}/`;
          out.innerHTML = `<p class="ok">${icon("check")} ${t("dubDone")}</p>${r.trimmed ? `<p class="warn small">${r.trimmed} ${t("trimmedNote")}</p>` : ""}<video controls class="toolvid" src="${base}${esc(r.file)}?v=${Date.now()}"></video>
            <div class="btns"><a class="btn primary" href="${base}${esc(r.file)}?download=1">${icon("download")}${t("download")}</a><a class="btn ghost" href="${base}${esc(r.srt)}?download=1">${icon("download")}${t("subtitles")}</a></div>`;
          paintIcons(out);
        } catch (er) { out.innerHTML = `<span class="bad">${icon("alert")} ${esc(er.message)}</span>`; }
        finally { b.disabled = false; }
      }
    };
    draw();
  }

  // ---------- drawer: settings / log ----------
  const drawer = (title, html) => { $("#drawerTitle").textContent = title; $("#drawerBody").innerHTML = html; $("#drawer").classList.remove("hidden"); paintIcons($("#drawer")); };
  $("#drawerX").onclick = () => $("#drawer").classList.add("hidden");
  $("#drawer").addEventListener("click", (e) => { if (e.target.id === "drawer") $("#drawer").classList.add("hidden"); });

  $("#btnSettings").onclick = async () => {
    await loadStatus();
    const s = ST.settings;
    const inp = (k, label, type = "text", ph = "") => `<label>${label}<input data-k="${k}" type="${type}" value="${esc(type === "password" ? "" : s[k])}" placeholder="${esc(type === "password" && s[k] ? s[k] : ph)}" autocomplete="off"></label>`;
    const sel = (k, label, opts) => `<label>${label}<select data-k="${k}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(s[k]) === String(v) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
    const chk = (k, label, dis) => `<label class="chk"><input type="checkbox" data-k="${k}" ${s[k] ? "checked" : ""} ${dis ? "disabled" : ""}> ${label}</label>`;
    drawer(t("settings"), `
      <p class="muted small">${t("keysWhere")} <code>${esc(ST.home)}</code></p>
      <h4>${t("sKeys")}</h4>${inp("groqKey", t("sGroq"), "password", "gsk_...")}${inp("groqModel", t("sModel"))}
      <h4>${t("sImages")}</h4>${sel("imageSource", t("sSource"), [["pollinations", "Pollinations (free)"], ["cloudflare", "Cloudflare FLUX (free daily)"], ["placeholder", "Local card (offline)"]])}
      ${inp("pollinationsKey", t("sPoll"), "password")}${inp("cloudflareToken", t("sCfTok"), "password")}${inp("cloudflareAccount", t("sCfAcc"))}
      <h4>${t("sVoice")}</h4>${sel("voiceUr", t("sVoiceUr"), ST.voices.filter((v) => v.startsWith("ur-")).map((v) => [v, v.replace("Neural", "")]))}${sel("voiceEn", t("sVoiceEn"), ST.voices.filter((v) => v.startsWith("en-")).map((v) => [v, v.replace("Neural", "")]))}
      ${chk("music", t("sMusic"))}${inp("musicVolume", t("sVol"), "number")}${chk("titleCard", t("sTitle"))}${sel("res", t("sResDef"), ST.choices.resolutions.map((r) => [r, LBL.res(r)]))}
      <h4>${t("sAi")}</h4>${chk("cogvideoEnabled", t("sAiNote"), true)}${inp("zhipuKey", t("sZhipu"), "password")}
      ${chk("lipsyncEnabled", t("lipsync") + " - " + t("lipsyncNote"), true)}
      <h4>${t("sExtra")}</h4>${inp("realesrganPath", t("sEsrgan"), "text", "C:\\Tools\\realesrgan-ncnn-vulkan")}${sel("whisperModel", t("sWhisper"), [["base", t("mBase")], ["small", t("mSmall")]])}
      <h4>${t("sRvc")}</h4>${chk("rvcEnabled", t("sRvcOn"))}${inp("rvcCommand", t("sRvcCmd"))}<p class="small muted">${t("sRvcNote")}</p>
      <h4>${t("sYt")}</h4>${inp("youtubeClientId", t("sYtId"))}${inp("youtubeClientSecret", t("sYtSecret"), "password")}<p class="small">${t("redirect")}: <code>${esc(ST.redirects.youtube)}</code></p>
      <h4>${t("sTt")}</h4>${inp("tiktokClientKey", t("sTtKey"))}${inp("tiktokClientSecret", t("sTtSecret"), "password")}<p class="small">${t("redirect")}: <code>${esc(ST.redirects.tiktok)}</code></p>
      <div class="btns"><span class="sp"></span><button class="primary" id="saveSet">${icon("check")}${t("save")}</button></div>`);
    $("#saveSet").onclick = async () => {
      const patch = { uiLang: lang };
      $("#drawerBody").querySelectorAll("[data-k]").forEach((el) => { if (el.disabled) return; patch[el.dataset.k] = el.type === "checkbox" ? el.checked : el.value; });
      try { await api("/api/settings", { body: { patch } }); await loadStatus(); toast(t("sSaved")); $("#drawer").classList.add("hidden"); } catch (e) { toast(e.message, true); }
    };
  };

  $("#btnLog").onclick = async () => {
    const { log } = await api("/api/log");
    drawer(t("log"), log.length ? `<table class="log"><tr><th>${t("when")}</th><th>${t("what")}</th><th>${t("where")}</th><th>${t("link")}</th></tr>${log.map((e) => `<tr class="${e.status === "failed" ? "badrow" : ""}"><td>${esc(new Date(e.when).toLocaleString())}</td><td>${esc(e.what)}</td><td>${esc(e.where)}${e.privacy ? ` <span class="pill">${esc(e.privacy)}</span>` : ""}${e.status === "failed" ? ` <span class="pill bad">${t("failed")}</span>` : ""}</td><td>${e.link ? `<a href="${esc(e.link)}" target="_blank">${esc(e.link)}</a>` : esc(e.note)}</td></tr>`).join("")}</table>` : `<p class="muted">${t("none")}</p>`);
  };

  $("#btnLang").onclick = () => { lang = lang === "en" ? "ru" : "en"; localStorage.setItem("fvs.lang", lang); applyLang(); loadStatus(); voiceDrawn = dubDrawn = false; if (!$("#viewVoice").classList.contains("hidden")) voiceView(); if (!$("#viewDub").classList.contains("hidden")) dubView(); };

  paintIcons();
  applyLang();
  loadStatus().catch((e) => toast(e.message, true));
})();
