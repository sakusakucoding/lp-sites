(() => {
  "use strict";

  // まず同梱データ（data.js）で表示し、Supabase のデータは届いてから差し替える（末尾の「データの差し替え」）
  let SPECIES, FACILITIES, BY_ID, FAC_BY_ID, FAC_OF;
  function readData() {
    SPECIES = window.SPECIES;
    FACILITIES = window.FACILITIES;
    BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
    FAC_BY_ID = Object.fromEntries(FACILITIES.map((f) => [f.id, f]));
    FAC_OF = Object.fromEntries(SPECIES.map((s) => [s.id, FACILITIES.filter((f) => f.species.includes(s.id))]));
  }
  readData();
  const KIND = window.FACILITY_KIND;
  const TYPE_LABEL = { reptile: "爬虫類", amphibian: "両生類" };
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const gmap = (f) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${f.name.replace(/（.*?）/g, "")} ${f.pref}`)}`;

  const state = {
    tab: "all",          // all | reptile | amphibian
    mode: "wild",        // wild | facility
    focus: null,         // 自然モードで選択中の種
    facFocus: null,      // 施設モードで選択中の施設
    facSpecies: null,    // 施設モードで「この種に会える施設」に絞り込み中
  };

  /* =======================================================
     写真：Wikipedia REST API から取得（en → ja の順で探す）
     ======================================================= */
  const photoCache = new Map();
  const STD_WIDTHS = [330, 500, 960, 1280, 1920];

  async function fetchSummary(lang, title) {
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(res.status);
    const j = await res.json();
    if (!j.thumbnail || !j.originalimage) throw new Error("no image");
    return {
      thumb: j.thumbnail.source,
      original: j.originalimage.source,
      ow: j.originalimage.width,
      page: (j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page) || "",
    };
  }

  function getPhoto(sp) {
    if (!photoCache.has(sp.id)) {
      const p = fetchSummary("en", sp.wiki)
        .catch(() => fetchSummary("ja", sp.jaWiki))
        .catch(() => null);
      photoCache.set(sp.id, p);
    }
    return photoCache.get(sp.id);
  }

  function sizedUrl(info, want) {
    const w = STD_WIDTHS.find((x) => x >= want) || STD_WIDTHS[STD_WIDTHS.length - 1];
    if (w >= info.ow || !/\/thumb\//.test(info.thumb)) return info.original;
    return info.thumb.replace(/\/\d+px-/, `/${w}px-`);
  }

  /** .photo 要素を作り、画像を読み込む */
  function photoEl(sp, want = 960, extraClass = "") {
    const box = document.createElement("div");
    box.className = `photo ${extraClass}`.trim();
    const img = document.createElement("img");
    img.alt = sp.name;
    img.decoding = "async";
    img.loading = "lazy";
    box.appendChild(img);
    getPhoto(sp).then((info) => {
      if (!info) { box.classList.add("failed", "loaded"); return; }
      img.onload = () => box.classList.add("loaded");
      img.onerror = () => {
        if (img.src !== info.original) { img.src = info.original; return; }
        box.classList.add("failed", "loaded");
      };
      img.src = sizedUrl(info, want * Math.min(window.devicePixelRatio || 1, 2));
    });
    return box;
  }
  function fillPhoto(host, sp, want) {
    host.innerHTML = "";
    const ph = photoEl(sp, want);
    ph.style.position = "absolute";
    ph.style.inset = "0";
    host.appendChild(ph);
  }

  /* =======================================================
     Header / Hero
     ======================================================= */
  const header = $(".site-header");
  const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 40);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  function countUp(el, to) {
    if (!el) return;
    const start = performance.now();
    const step = (t) => {
      const p = Math.min((t - start) / 1400, 1);
      el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function renderCounts() {
    const nRep = SPECIES.filter((s) => s.type === "reptile").length;
    const nAmp = SPECIES.length - nRep;
    countUp($("#statAll"), SPECIES.length);
    countUp($("#statRep"), nRep);
    countUp($("#statAmp"), nAmp);
    countUp($("#statFac"), FACILITIES.length);
    $("#wildCount").textContent = SPECIES.reduce((a, s) => a + s.spots.length, 0);
    $("#facCount").textContent = FACILITIES.length;
    $$("[data-count]").forEach((el) => {
      const k = el.dataset.count;
      el.textContent = k === "all" ? SPECIES.length : k === "reptile" ? nRep : nAmp;
    });
  }
  renderCounts();

  const HERO_IDS = ["osansho", "ishikawa", "kinobori", "moriao", "akahara", "aoumigame"];
  const heroSlides = $("#heroSlides");
  const heroCaption = $("#heroCaption");
  const slides = HERO_IDS.map((id) => {
    const sp = BY_ID[id];
    const el = document.createElement("div");
    el.className = "hero-slide";
    const ph = photoEl(sp, 1920);
    ph.style.position = "absolute";
    ph.style.inset = "0";
    ph.querySelector("img").loading = "eager";
    el.appendChild(ph);
    heroSlides.appendChild(el);
    return { el, sp };
  });
  let heroIdx = 0;
  function showHero(i) {
    slides.forEach((s, k) => s.el.classList.toggle("active", k === i));
    const sp = slides[i].sp;
    heroCaption.style.opacity = 0;
    setTimeout(() => {
      heroCaption.innerHTML = `<b>${esc(sp.name)}</b><i>${esc(sp.sci)}</i>`;
      heroCaption.style.opacity = 1;
    }, 400);
  }
  showHero(0);
  setInterval(() => { heroIdx = (heroIdx + 1) % slides.length; showHero(heroIdx); }, 7000);

  /* 静的に置いた写真枠 */
  $$("[data-species]").forEach((host) => fillPhoto(host, BY_ID[host.dataset.species], host.classList.contains("guide-visual") ? 1920 : 960));

  /* 「爬虫類／両生類」カード → 図鑑タブへ */
  $$("[data-jump]").forEach((b) => b.addEventListener("click", () => {
    setTab(b.dataset.jump);
    $("#zukan").scrollIntoView({ behavior: "smooth" });
  }));

  /* =======================================================
     Tabs（図鑑とマップで同期）
     ======================================================= */
  function moveIndicator(bar) {
    const sel = $('button[aria-selected="true"]', bar);
    const ind = $(".tab-indicator", bar);
    if (!sel || !ind) return;
    ind.style.width = `${sel.offsetWidth}px`;
    ind.style.transform = `translateX(${sel.offsetLeft}px)`;
  }
  function setTab(tab) {
    state.tab = tab;
    $$("[data-tabbar]").forEach((bar) => {
      bar.dataset.active = tab;
      $$("button[data-tab]", bar).forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
      moveIndicator(bar);
    });
    renderGallery();
    renderMapList();
    applyMapFilter();
  }
  $$("[data-tabbar]").forEach((bar) => {
    $$("button[data-tab]", bar).forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
  });
  const relayout = () => $$("[data-tabbar]").forEach(moveIndicator);
  window.addEventListener("resize", relayout);
  if (document.fonts) document.fonts.ready.then(relayout);

  const typeOk = (spId) => state.tab === "all" || BY_ID[spId].type === state.tab;
  const visible = () => SPECIES.filter((s) => typeOk(s.id));
  const facVisible = (f) => f.species.some(typeOk) && (!state.facSpecies || f.species.includes(state.facSpecies));
  const visibleFacilities = () => FACILITIES.filter(facVisible);

  /* =======================================================
     Gallery
     ======================================================= */
  const gallery = $("#gallery");
  const PATTERN = ["big", "", "", "tall", "", "wide", "", "", "", "wide", "big", "", "tall", "", ""];

  function tagsHtml(sp, withFac = false) {
    let h = `<span class="tag ${sp.type}">${TYPE_LABEL[sp.type]}</span>`;
    if (sp.danger) h += `<span class="tag danger">毒あり</span>`;
    if (sp.status) h += `<span class="tag status">${esc(sp.status)}</span>`;
    if (withFac && FAC_OF[sp.id].length) h += `<span class="tag fac">施設で会える</span>`;
    return h;
  }

  function renderGallery() {
    gallery.innerHTML = "";
    visible().forEach((sp, i) => {
      const size = PATTERN[i % PATTERN.length];
      const card = document.createElement("button");
      card.className = `card ${size}`;
      card.style.animationDelay = `${Math.min(i, 12) * 45}ms`;
      card.setAttribute("aria-label", `${sp.name}の詳細を見る`);
      card.appendChild(photoEl(sp, size === "big" ? 1280 : size ? 960 : 500));
      card.insertAdjacentHTML("beforeend", `
        <span class="card-more" aria-hidden="true">＋</span>
        <div class="card-body">
          <div class="card-tags">${tagsHtml(sp, true)}</div>
          <h3>${esc(sp.name)}</h3>
          <span class="sci">${esc(sp.sci)}</span>
          <p class="range">📍 ${esc(sp.range)}</p>
        </div>`);
      card.addEventListener("click", () => openModal(sp.id));
      gallery.appendChild(card);
    });
  }

  /* =======================================================
     Map
     ======================================================= */
  // OpenStreetMap 標準タイル（CSS フィルタでダークトーンに調整）
  const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  const TILE_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  const JAPAN = window.REGIONS[0].bounds;
  const BUILDING_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10 12 4l9 6"/><path d="M5 10v9M9.7 10v9M14.3 10v9M19 10v9M3 20h18"/></svg>';

  // Leaflet は外部から非同期で読み込む。届くまで（届かなくても）一覧や分類は使えるようにし、
  // map が null の間は地図の操作だけを飛ばす
  let map = null;
  let layer = null;
  let wildMarkers = [];
  let facMarkers = [];

  const pinIcon = (type) => L.divIcon({ className: "", html: `<div class="pin ${type}"></div>`, iconSize: [18, 18], iconAnchor: [9, 9] });
  const facIcon = () => L.divIcon({ className: "", html: `<div class="fpin">${BUILDING_SVG}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] });

  function buildMarkers() {
    /* 自然で会える地点 */
    wildMarkers = SPECIES.flatMap((sp) => sp.spots.map(([lat, lng, place]) => {
      const m = L.marker([lat, lng], { icon: pinIcon(sp.type), title: `${sp.name}（${place}）`, riseOnHover: true });
      m.bindPopup(() => {
        const wrap = document.createElement("div");
        wrap.className = "popup";
        wrap.appendChild(photoEl(sp, 500));
        wrap.insertAdjacentHTML("beforeend", `<div class="popup-body"><small>${esc(place)}</small><strong>${esc(sp.name)}</strong><button type="button">詳しく見る →</button></div>`);
        $("button", wrap).addEventListener("click", () => openModal(sp.id));
        return wrap;
      }, { minWidth: 220, maxWidth: 220 });
      m.on("click", () => focusSpecies(sp.id, false));
      return { sp, marker: m };
    }));
    /* 施設 */
    facMarkers = FACILITIES.map((f) => {
      const m = L.marker([f.lat, f.lng], { icon: facIcon(), title: f.name, riseOnHover: true });
      m.on("click", (e) => { L.DomEvent.stopPropagation(e); focusFacility(f.id, false); });
      return { f, marker: m };
    });
  }

  const mapFallback = $("#mapFallback");
  function setMapStatus(status) { // loading | ready | failed
    $(".map-section").dataset.map = status;
    mapFallback.hidden = status === "ready";
    if (status === "failed") mapFallback.textContent = "地図を読み込めませんでした。一覧と分類、各種の詳細はそのまま使えます。";
  }

  function initMap() {
    if (map) return;
    map = L.map("leafletMap", { zoomSnap: 0.25, scrollWheelZoom: false, minZoom: 4, maxZoom: 13 });
    L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19 }).addTo(map);
    map.fitBounds(JAPAN, { padding: [10, 10] });
    map.on("click", () => clearFocus());
    // ホイールズームは地図をクリックしてから有効化（ページスクロールを妨げない）
    map.on("focus", () => map.scrollWheelZoom.enable());
    map.on("blur", () => map.scrollWheelZoom.disable());
    map.on("zoomend moveend layeradd", paintPins);
    window.addEventListener("resize", () => map.invalidateSize());
    layer = L.layerGroup().addTo(map);
    buildMarkers();
    setMapStatus("ready");
    applyMapFilter();
    // 地図が届く前に選ばれていた種・施設へ移動
    if (state.focus) flyToSpecies(state.focus);
    else if (state.facFocus) flyToFacility(state.facFocus);
    else if (state.facSpecies) flyToFacilitiesOf(state.facSpecies);
  }

  /* 地図の移動（地図がないときは何もしない） */
  function flyToArea(bounds, opt) { if (map) map.flyToBounds(bounds, opt); }
  function flyToSpecies(id) {
    if (!map) return;
    const { spots } = BY_ID[id];
    const b = L.latLngBounds(spots.map((s) => [s[0], s[1]]));
    map.flyToBounds(b.pad(0.4), { maxZoom: spots.length === 1 ? 9 : 7, duration: 1.2, padding: [40, 40] });
  }
  function flyToFacility(id) {
    const f = FAC_BY_ID[id];
    if (map) map.flyTo([f.lat, f.lng], 9, { duration: 1.2 });
  }
  function flyToFacilitiesOf(spId) {
    if (map) map.flyToBounds(L.latLngBounds(FAC_OF[spId].map((f) => [f.lat, f.lng])).pad(0.3), { maxZoom: 8, duration: 1.2, padding: [40, 40] });
  }

  function applyMapFilter() {
    if (state.mode === "wild") {
      if (state.focus && !typeOk(state.focus)) clearFocus();
    } else if (state.facFocus && !facVisible(FAC_BY_ID[state.facFocus])) clearFocus();
    if (!map) return;
    layer.clearLayers();
    if (state.mode === "wild") wildMarkers.forEach(({ sp, marker }) => { if (typeOk(sp.id)) layer.addLayer(marker); });
    else facMarkers.forEach(({ f, marker }) => { if (facVisible(f)) layer.addLayer(marker); });
    paintPins();
  }

  function paintPins() {
    wildMarkers.forEach(({ sp, marker }) => {
      const el = marker.getElement();
      if (!el) return;
      const pin = el.firstElementChild;
      pin.classList.toggle("hot", state.focus === sp.id);
      pin.classList.toggle("dim", !!state.focus && state.focus !== sp.id);
      marker.setZIndexOffset(state.focus === sp.id ? 1000 : 0);
    });
    facMarkers.forEach(({ f, marker }) => {
      const el = marker.getElement();
      if (!el) return;
      const pin = el.firstElementChild;
      pin.classList.toggle("hot", state.facFocus === f.id);
      pin.classList.toggle("dim", !!state.facFocus && state.facFocus !== f.id);
      marker.setZIndexOffset(state.facFocus === f.id ? 1000 : 0);
    });
  }

  /* 地方チップ */
  const chips = $("#regionChips");
  function resetChips() { $$(".chip", chips).forEach((c, i) => c.classList.toggle("active", i === 0)); }
  window.REGIONS.forEach((r, i) => {
    const b = document.createElement("button");
    b.className = `chip${i === 0 ? " active" : ""}`;
    b.textContent = r.label;
    b.addEventListener("click", () => {
      $$(".chip", chips).forEach((c) => c.classList.toggle("active", c === b));
      clearFocus();
      flyToArea(r.bounds, { padding: [20, 20], duration: 1.1 });
    });
    chips.appendChild(b);
  });

  /* リスト（自然：種／施設：施設） */
  const mapList = $("#mapList");
  function renderMapList() {
    mapList.innerHTML = "";
    if (state.mode === "wild") {
      visible().forEach((sp) => {
        const b = document.createElement("button");
        b.className = `map-item${state.focus === sp.id ? " active" : ""}`;
        b.dataset.type = sp.type;
        b.dataset.id = sp.id;
        b.appendChild(photoEl(sp, 330));
        b.insertAdjacentHTML("beforeend", `<div><strong>${esc(sp.name)}</strong><small><i class="dot ${sp.type}"></i>${esc(sp.range)}</small></div>`);
        b.addEventListener("click", () => focusSpecies(sp.id, true));
        mapList.appendChild(b);
      });
      return;
    }
    const list = visibleFacilities();
    if (!list.length) {
      mapList.innerHTML = `<p class="map-empty">この条件で会える施設の情報は、まだ掲載していません。</p>`;
      return;
    }
    list.forEach((f) => {
      const b = document.createElement("button");
      b.className = `fac-item${state.facFocus === f.id ? " active" : ""}`;
      b.dataset.id = f.id;
      b.innerHTML = `<span class="fac-kind">${KIND[f.kind]}</span><small style="display:inline">${esc(f.pref)}</small><strong>${esc(f.name)}</strong>`;
      const av = document.createElement("div");
      av.className = "fac-avatars";
      const sps = f.species.filter(typeOk);
      sps.slice(0, 5).forEach((id) => av.appendChild(photoEl(BY_ID[id], 330)));
      if (sps.length > 5) av.insertAdjacentHTML("beforeend", `<span class="more">+${sps.length - 5}</span>`);
      b.appendChild(av);
      b.addEventListener("click", () => focusFacility(f.id, true));
      mapList.appendChild(b);
    });
  }

  const focusBox = $("#mapFocus");
  function markActive(id) {
    $$("[data-id]", mapList).forEach((el) => {
      const on = el.dataset.id === id;
      el.classList.toggle("active", on);
      if (on) el.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    });
    $$(".chip", chips).forEach((c) => c.classList.remove("active"));
  }

  function focusSpecies(id, fly) {
    const sp = BY_ID[id];
    state.focus = id;
    markActive(id);
    paintPins();

    focusBox.hidden = false;
    focusBox.className = "map-focus";
    focusBox.innerHTML = "";
    focusBox.appendChild(photoEl(sp, 500));
    const nFac = FAC_OF[id].length;
    focusBox.insertAdjacentHTML("beforeend", `
      <button class="map-focus-close" aria-label="閉じる">×</button>
      <div class="map-focus-body">
        <div class="card-tags">${tagsHtml(sp)}</div>
        <h4>${esc(sp.name)}</h4>
        <div class="sci">${esc(sp.sci)}</div>
        <ul>${sp.spots.map((s) => `<li>${esc(s[2])}</li>`).join("")}</ul>
        <div class="map-focus-actions">
          <button class="btn-ghost solid" data-detail>詳細を見る</button>
          ${nFac ? `<button class="btn-ghost" data-fac-of>施設で会う（${nFac}）</button>` : ""}
        </div>
      </div>`);
    $(".map-focus-close", focusBox).addEventListener("click", () => clearFocus());
    $("[data-detail]", focusBox).addEventListener("click", () => openModal(id));
    const facBtn = $("[data-fac-of]", focusBox);
    if (facBtn) facBtn.addEventListener("click", () => showFacilitiesFor(id));

    if (fly) flyToSpecies(id);
  }

  function focusFacility(id, fly) {
    const f = FAC_BY_ID[id];
    state.facFocus = id;
    markActive(id);
    paintPins();

    focusBox.hidden = false;
    focusBox.className = "map-focus fac";
    focusBox.innerHTML = `
      <button class="map-focus-close" aria-label="閉じる">×</button>
      <div class="map-focus-body">
        <span class="fac-kind">${KIND[f.kind]}</span><small style="color:var(--ink-3);font-size:.74rem">${esc(f.pref)}</small>
        <h4 style="margin-top:6px">${esc(f.name)}</h4>
        <div class="fac-species"></div>
        <p class="fac-note">${esc(f.note)}</p>
        <div class="map-focus-actions">
          <a class="btn-ghost solid" href="${gmap(f)}" target="_blank" rel="noopener">Googleマップ ↗</a>
        </div>
      </div>`;
    const wrap = $(".fac-species", focusBox);
    f.species.forEach((sid) => {
      const sp = BY_ID[sid];
      const c = document.createElement("button");
      c.className = `sp-chip ${sp.type}`;
      c.appendChild(photoEl(sp, 330));
      c.insertAdjacentHTML("beforeend", `<span>${esc(sp.name)}</span>`);
      c.addEventListener("click", () => openModal(sid));
      wrap.appendChild(c);
    });
    $(".map-focus-close", focusBox).addEventListener("click", () => clearFocus());

    if (fly) flyToFacility(id);
  }

  function clearFocus() {
    state.focus = null;
    state.facFocus = null;
    focusBox.hidden = true;
    $$("[data-id]", mapList).forEach((el) => el.classList.remove("active"));
    if (map) map.closePopup();
    paintPins();
  }

  /* ---------- モード切り替え（自然／施設） ---------- */
  const TEXT = {
    wild: {
      lead: "野山や水辺など、代表的な観察エリアを地図に示しました。種名を選ぶと、その生きものに会える場所へ移動します。",
      note: "※ 地点は分布域の中の代表的な観察エリアの目安です。正確な生息地点ではありません。希少種の生息地は公開・採集をしないでください。",
      legend: '<span><i class="dot reptile"></i>爬虫類</span><span><i class="dot amphibian"></i>両生類</span>',
    },
    facility: {
      lead: "図鑑の生きものに会える動物園・水族館・専門施設です。施設を選ぶと、そこで会える種がわかります。",
      note: "※ 2026年11月時点の公開情報（各施設・自治体の発表、報道など）をもとにした目安です。展示は季節や個体の状態、企画展の会期で変わります。お出かけ前に各施設の公式情報をご確認ください。",
      legend: `<span><i class="fpin" style="width:16px;height:16px;border-radius:5px;display:inline-grid;vertical-align:middle;margin-right:6px">${BUILDING_SVG}</i>会える施設</span>`,
    },
  };

  function renderSpeciesFilter() {
    const box = $("#speciesFilter");
    if (state.mode !== "facility" || !state.facSpecies) { box.hidden = true; box.innerHTML = ""; return; }
    const sp = BY_ID[state.facSpecies];
    box.hidden = false;
    box.innerHTML = "";
    const pill = document.createElement("span");
    pill.className = "filter-pill";
    pill.appendChild(photoEl(sp, 330));
    pill.insertAdjacentHTML("beforeend", `<span><b>${esc(sp.name)}</b> に会える施設</span><button aria-label="絞り込みを解除">×</button>`);
    $("button", pill).addEventListener("click", () => {
      state.facSpecies = null;
      renderSpeciesFilter();
      renderMapList();
      applyMapFilter();
      flyToArea(JAPAN, { padding: [10, 10], duration: 1 });
    });
    box.appendChild(pill);
  }

  function setMode(mode, { keepView = false } = {}) {
    state.mode = mode;
    if (mode === "wild") state.facSpecies = null;
    $$(".mode-card").forEach((c) => c.setAttribute("aria-selected", String(c.dataset.mode === mode)));
    $("#meetLead").textContent = TEXT[mode].lead;
    $("#mapNote").textContent = TEXT[mode].note;
    $("#mapLegend").innerHTML = TEXT[mode].legend;
    clearFocus();
    renderSpeciesFilter();
    renderMapList();
    applyMapFilter();
    resetChips();
    if (!keepView) flyToArea(JAPAN, { padding: [10, 10], duration: 0.8 });
  }
  $$(".mode-card").forEach((c) => c.addEventListener("click", () => setMode(c.dataset.mode)));
  $$("[data-mode-link]").forEach((a) => a.addEventListener("click", () => setMode(a.dataset.modeLink)));

  /** 「この種に会える施設」を地図で表示 */
  function showFacilitiesFor(spId) {
    if (!modal.hidden) closeModal();
    if (!typeOk(spId)) setTab("all");
    setMode("facility", { keepView: true });
    state.facSpecies = spId;
    renderSpeciesFilter();
    renderMapList();
    applyMapFilter();
    $("#map").scrollIntoView({ behavior: "smooth" });
    const fs = FAC_OF[spId];
    setTimeout(() => {
      if (fs.length === 1) focusFacility(fs[0].id, true);
      else flyToFacilitiesOf(spId);
    }, 450);
  }

  function showFacility(facId) {
    if (!modal.hidden) closeModal();
    setMode("facility", { keepView: true });
    $("#map").scrollIntoView({ behavior: "smooth" });
    setTimeout(() => focusFacility(facId, true), 450);
  }

  /* =======================================================
     Modal
     ======================================================= */
  const modal = $("#modal");
  let miniMap = null;
  let lastFocus = null;
  let openId = null;         // 詳細を表示中の種
  let pendingData = false;   // 詳細を閉じてから反映するデータがあるか

  function facRowsHtml(sp) {
    const fs = FAC_OF[sp.id];
    if (!fs.length) {
      return `<div class="meet-none">この種を展示している施設の情報は、まだ掲載していません。各地の動物園・水族館の企画展で出会えることもあります。</div>`;
    }
    return `<div class="meet-fac">${fs.map((f) => `
      <div class="meet-fac-row">
        <strong>${esc(f.name)}</strong>
        <div class="row-actions">
          <button data-show-fac="${f.id}">地図で見る</button>
          <a href="${gmap(f)}" target="_blank" rel="noopener">Googleマップ ↗</a>
        </div>
        <small>${esc(f.pref)}・${KIND[f.kind]} ─ ${esc(f.note)}</small>
      </div>`).join("")}</div>`;
  }

  function openModal(id) {
    const sp = BY_ID[id];
    openId = id;
    const list = visible().some((s) => s.id === id) ? visible() : SPECIES;
    const idx = list.findIndex((s) => s.id === id);
    const prev = list[(idx - 1 + list.length) % list.length];
    const next = list[(idx + 1) % list.length];

    lastFocus = lastFocus || document.activeElement;
    const photoHost = $("#modalPhoto");
    photoHost.innerHTML = "";
    photoHost.appendChild(photoEl(sp, 1280));
    $("img", photoHost).loading = "eager";
    getPhoto(sp).then((info) => {
      if (info && info.page) photoHost.insertAdjacentHTML("beforeend", `<a class="photo-credit" href="${esc(info.page)}" target="_blank" rel="noopener">Photo: Wikipedia ↗</a>`);
    });

    const nFac = FAC_OF[id].length;
    $("#modalBody").innerHTML = `
      <div class="card-tags">${tagsHtml(sp)}</div>
      <h2 id="modalTitle">${esc(sp.name)}</h2>
      <div class="sci">${esc(sp.sci)}</div>
      <p class="desc">${esc(sp.desc)}</p>
      <dl class="spec">
        <div><dt>大きさ</dt><dd>${esc(sp.size)}</dd></div>
        <div><dt>見られる時期</dt><dd>${esc(sp.season)}</dd></div>
        <div class="full"><dt>分布</dt><dd>${esc(sp.range)}</dd></div>
        <div class="full"><dt>生息環境</dt><dd>${esc(sp.habitat)}</dd></div>
      </dl>
      <div class="tip ${sp.type}"><b>観察のヒント</b><span>${esc(sp.tip)}</span></div>

      <section class="meet-block">
        <h3>自然で会う <small>In the wild</small></h3>
        <p class="mini-map-title">代表的な観察エリア（目安）</p>
        <div class="mini-map" id="miniMap"></div>
        <div class="modal-actions">
          <button class="btn-ghost solid" data-goto-map>大きな地図で見る</button>
        </div>
      </section>

      <section class="meet-block">
        <h3>施設で会う <small>Zoos &amp; Aquariums</small></h3>
        ${facRowsHtml(sp)}
        ${nFac > 1 ? `<div class="modal-actions"><button class="btn-ghost" data-goto-fac>${nFac}施設を地図で見る</button></div>` : ""}
      </section>

      <div class="modal-nav">
        <button data-nav="${prev.id}">← ${esc(prev.name)}</button>
        <button data-nav="${next.id}">${esc(next.name)} →</button>
      </div>`;

    modal.hidden = false;
    document.body.classList.add("lock");
    $(".modal-body", modal).scrollTop = 0;
    $(".modal-panel", modal).scrollTop = 0;

    renderMiniMap(sp);

    $("[data-goto-map]", modal).addEventListener("click", () => {
      closeModal();
      if (!typeOk(sp.id)) setTab("all");
      setMode("wild", { keepView: true });
      $("#map").scrollIntoView({ behavior: "smooth" });
      setTimeout(() => focusSpecies(sp.id, true), 500);
    });
    const gf = $("[data-goto-fac]", modal);
    if (gf) gf.addEventListener("click", () => showFacilitiesFor(sp.id));
    $$("[data-show-fac]", modal).forEach((b) => b.addEventListener("click", () => showFacility(b.dataset.showFac)));
    $$("[data-nav]", modal).forEach((b) => b.addEventListener("click", () => openModal(b.dataset.nav)));
    $(".modal-close", modal).focus();
  }

  function renderMiniMap(sp) {
    if (miniMap) { miniMap.remove(); miniMap = null; }
    const host = $("#miniMap");
    if (!map) { // 地図が使えないときは地名だけを出す
      host.classList.add("no-map");
      host.innerHTML = `<ul>${sp.spots.map((s) => `<li>${esc(s[2])}</li>`).join("")}</ul>`;
      return;
    }
    host.classList.remove("no-map");
    host.innerHTML = "";
    const mm = miniMap = L.map(host, { zoomControl: false, attributionControl: false, scrollWheelZoom: false, dragging: !L.Browser.mobile });
    L.tileLayer(TILE_URL, { maxZoom: 19 }).addTo(mm);
    const pts = sp.spots.map((s) => {
      L.marker([s[0], s[1]], { icon: pinIcon(sp.type) }).bindTooltip(s[2], { direction: "top", offset: [0, -8] }).addTo(mm);
      return [s[0], s[1]];
    });
    requestAnimationFrame(() => {
      if (miniMap !== mm) return; // 描画前に閉じられた・次の種へ移った
      mm.invalidateSize();
      mm.fitBounds(L.latLngBounds(pts).pad(0.6), { maxZoom: pts.length === 1 ? 8 : 6 });
    });
  }

  function closeModal() {
    modal.hidden = true;
    openId = null;
    document.body.classList.remove("lock");
    if (miniMap) { miniMap.remove(); miniMap = null; }
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
    if (pendingData) { pendingData = false; applyNewData(); }
  }
  $$("[data-close]", modal).forEach((el) => el.addEventListener("click", closeModal));
  document.addEventListener("keydown", (e) => {
    if (modal.hidden) return;
    if (e.key === "Escape") closeModal();
    if (e.key === "ArrowRight") $$("[data-nav]", modal)[1]?.click();
    if (e.key === "ArrowLeft") $$("[data-nav]", modal)[0]?.click();
  });

  /* =======================================================
     Reveal on scroll
     ======================================================= */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { threshold: 0.15 });
  $$(".reveal").forEach((el) => io.observe(el));

  /* 初期描画 */
  setMode("wild", { keepView: true });
  setTab("all");

  /* ?sp=<id> で開いたときは、その種の詳細を表示（釣りゲームからのリンク用） */
  let deepId = new URLSearchParams(location.search).get("sp");
  function openDeepLink() {
    if (!deepId || !BY_ID[deepId]) return;
    $("#zukan").scrollIntoView();
    openModal(deepId);
    deepId = null;
  }
  openDeepLink();

  /* =======================================================
     地図ライブラリ（Leaflet）の到着を待って地図を出す
     ======================================================= */
  const leafletJs = $("#leafletJs");
  function onLeaflet() {
    try {
      initMap();
      if (openId) renderMiniMap(BY_ID[openId]);
    } catch (e) {
      console.warn("地図を表示できませんでした。", e);
      map = null;
      setMapStatus("failed");
    }
  }
  setMapStatus("loading");
  if (window.L) onLeaflet();
  else if (leafletJs.dataset.failed) setMapStatus("failed");
  else {
    leafletJs.addEventListener("load", onLeaflet);
    leafletJs.addEventListener("error", () => setMapStatus("failed"));
    // 応答がないまま待たせない（あとから届けば、その時点で地図を出す）
    setTimeout(() => { if (!map) setMapStatus("failed"); }, 10000);
  }

  /* =======================================================
     データの差し替え（Supabase から届き、同梱データと違うときだけ描き直す）
     ======================================================= */
  const fingerprint = () => JSON.stringify([window.SPECIES, window.FACILITIES], (k, v) =>
    v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().filter((x) => v[x] || v[x] === 0).map((x) => [x, v[x]])) : v);

  function applyNewData() {
    readData();
    photoCache.clear();
    if ((state.focus && !BY_ID[state.focus]) || (state.facFocus && !FAC_BY_ID[state.facFocus])) clearFocus();
    if (!BY_ID[state.facSpecies]) state.facSpecies = null;
    renderCounts();
    if (map) { layer.clearLayers(); buildMarkers(); }
    renderSpeciesFilter();
    setTab(state.tab);
  }

  const before = fingerprint();
  window.ZUKAN_READY.then(() => {
    const ds = $("#dataSource");
    if (ds) ds.textContent = window.ZUKAN_SOURCE === "supabase" ? " · Data: Supabase" : " · Data: local";
    if (fingerprint() === before) return;
    if (modal.hidden) { applyNewData(); openDeepLink(); }
    else pendingData = true; // 読んでいる途中の詳細は書き換えない
  });
})();
