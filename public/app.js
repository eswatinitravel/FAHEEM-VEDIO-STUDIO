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
  const getMode = seg("#segMode"), getLang = seg("#segLang"), getAspect = seg("#segAspect");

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
    const body = { mode: getMode(), input, lang: getLang(), aspects: a === "both" ? ["9:16", "16:9"] : [a], photo };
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
      <div class="two"><label>${t("visual")}<input class="f-visual" value="${esc(s.visual)}"></label><label class="sm">${t("seconds")}<input class="f-sec" type="number" min="2" max="30" value="${s.seconds}"></label></div>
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
        <div class="btns"><button class="ghost" data-act="add">${icon("plus")}${t("addScene")}</button><span class="sp"></span>
          <button class="${doc.approved ? "ghost" : "primary"}" data-act="approve">${icon("check")}${doc.approved ? t("approved") : t("approve")}</button>
          <button class="primary" data-act="render" ${doc.approved ? "" : "disabled"}>${icon("play")}${t("render")}</button></div>`;
      paintIcons(box);
    };
    const collect = () => ({
      title: $(".f-title", box).value, description: $(".f-desc", box).value, tags: $(".f-tags", box).value.split(","),
      scenes: [...box.querySelectorAll(".scene")].map((el) => ({ id: el.dataset.id, text: $(".f-text", el).value, visual: $(".f-visual", el).value, seconds: Number($(".f-sec", el).value) || 5 })),
    });
    box.addEventListener("input", () => { if (doc.approved) { doc.approved = false; box.querySelector('[data-act="render"]').disabled = true; const ab = box.querySelector('[data-act="approve"]'); ab.className = "primary"; ab.innerHTML = icon("check") + t("approve"); box.querySelector(".muted").textContent = t("edited"); } });
    box.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      const act = b.dataset.act;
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
    });
    draw();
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
      <video controls preload="metadata" src="/media/${doc.id}/out/${esc(r.file)}?v=${Date.parse(r.at)}"></video>
      <div class="vmeta"><span class="pill">${esc(r.aspect)}</span><span>${r.seconds}s · ${(r.bytes / 1048576).toFixed(1)} MB</span></div>
      <div class="btns"><a class="btn primary" href="/media/${doc.id}/out/${esc(r.file)}?download=1">${icon("download")}${t("download")}</a>${r.srt ? `<a class="btn ghost" href="/media/${doc.id}/out/${esc(r.srt)}?download=1">${icon("download")}${t("subtitles")}</a>` : ""}</div>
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
      ${chk("music", t("sMusic"))}${inp("musicVolume", t("sVol"), "number")}${chk("titleCard", t("sTitle"))}${sel("res", t("sRes"), [["720", "720p (fast)"], ["1080", "1080p (slower)"]])}
      <h4>${t("sAi")}</h4>${chk("cogvideoEnabled", t("sAiNote"), true)}${inp("zhipuKey", t("sZhipu"), "password")}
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

  $("#btnLang").onclick = () => { lang = lang === "en" ? "ru" : "en"; localStorage.setItem("fvs.lang", lang); applyLang(); loadStatus(); };

  paintIcons();
  applyLang();
  loadStatus().catch((e) => toast(e.message, true));
})();
