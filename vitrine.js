(() => {
  const DEFAULT_WHATSAPP = "5587988313831";
  const BATCH_SIZE = 10;
  const VIEW_KEY = "bazar2026_public_view";
  const VISITOR_ID_KEY = "bazar2026_analytics_visitor";

  const CATEGORY_ICONS = {
    "Roupas": "👗",
    "Acessórios e Calçados": "👜",
    "Produtos de Beleza": "💄",
    "Eletrônicos e Informática": "💻",
    "Automotivo": "🚗"
  };

  const ROTULO_ICONS = {
    "Tamanho": "ph-ruler",
    "Tamanho / Veste": "ph-ruler",
    "Tipo": "ph-push-pin",
    "Quantidade": "ph-package",
    "Modelo": "ph-gear",
    "Calça": "ph-sneaker"
  };

  // Faixas de preço do filtro (usa o preço efetivo: promoção/doação já considerados)
  const PRICE_RANGES = [
    { id: "ALL",    label: "Qualquer preço",   min: -Infinity, max: Infinity },
    { id: "0-10",   label: "Até R$ 10",        min: -Infinity, max: 10 },
    { id: "10-20",  label: "R$ 10 a R$ 20",    min: 10,        max: 20 },
    { id: "20-50",  label: "R$ 20 a R$ 50",    min: 20,        max: 50 },
    { id: "50-100", label: "R$ 50 a R$ 100",   min: 50,        max: 100 },
    { id: "100+",   label: "Acima de R$ 100",  min: 100,       max: Infinity }
  ];

  const AVAIL_OPTIONS = [
    { id: "ALL",          label: "Todos",         iconHtml: "" },
    { id: "DISPONIVEL",   label: "Disponíveis",   iconHtml: '<i class="ph-fill ph-check-circle text-emerald-500 text-sm" aria-hidden="true"></i>' },
    { id: "INDISPONIVEL", label: "Indisponíveis", iconHtml: '<i class="ph-fill ph-x-circle text-rose-500 text-sm" aria-hidden="true"></i>' },
    { id: "PROMO",        label: "Promoções",     iconHtml: '<i class="ph-fill ph-fire text-orange-500 text-sm" aria-hidden="true"></i>' }
  ];

  const state = {
    whatsapp: DEFAULT_WHATSAPP,
    allPublicItems: [],
    filteredItems: [],
    renderedCardsCount: 0,
    renderedFeedCount: 0,
    activeFeedIndex: 0,
    viewMode: localStorage.getItem(VIEW_KEY) === "feed" ? "feed" : "cards", // "cards" | "feed"
    availFilter: "ALL",       // "ALL" | "DISPONIVEL" | "INDISPONIVEL" | "PROMO"
    categoryFilter: "ALL",
    priceFilter: "ALL",       // id de PRICE_RANGES
    search: "",
    carouselIdx: {},          // item.id -> current photo index
    expandedDesc: new Set(),
    lightboxItem: null
  };

  // DOM Elements (Cards Mode)
  const elHeaderStats = document.getElementById("headerStats");
  const elBazarTitle = document.getElementById("bazarTitle");
  const elBtnCards = document.getElementById("btnViewCards");
  const elBtnFeed = document.getElementById("btnViewFeed");
  const elSearch = document.getElementById("searchInput");
  const elClearSearch = document.getElementById("btnClearSearch");
  const elAvailPills = document.getElementById("availabilityPills");
  const elCatPills = document.getElementById("categoryPills");
  const elLoading = document.getElementById("loadingState");
  const elError = document.getElementById("errorState");
  const elEmpty = document.getElementById("emptyState");
  const elGrid = document.getElementById("itemsGrid");
  const elSentinel = document.getElementById("scrollSentinel");
  const elSpinner = document.getElementById("scrollSpinner");
  const elEndMsg = document.getElementById("endOfListMsg");
  const elBackTop = document.getElementById("btnBackToTop");

  // DOM Elements (Fullscreen Feed Mode)
  const elFeedOverlay = document.getElementById("fullscreenFeedOverlay");
  const elFeedVerticalTrack = document.getElementById("feedVerticalTrack");
  const elFeedSlides = document.getElementById("feedSlidesContainer");
  const elFeedSentinel = document.getElementById("feedSentinel");
  const elFeedEndMsg = document.getElementById("feedEndMsg");
  const elFeedPosBadge = document.getElementById("feedPositionBadge");
  const elBtnExitFeed = document.getElementById("btnExitFeed");
  const elBtnFeedFilter = document.getElementById("btnFeedFilter");
  const elFeedFilterCount = document.getElementById("feedFilterCount");
  const elBtnOpenFilters = document.getElementById("btnOpenFilters");
  const elCardsFilterCount = document.getElementById("cardsFilterCount");

  // Bottom sheets
  const elSheetBackdrop = document.getElementById("sheetBackdrop");
  const elFilterSheet = document.getElementById("filterSheet");
  const elDetailSheet = document.getElementById("detailSheet");

  // Lightbox Elements
  const elLbModal = document.getElementById("lightboxModal");
  const elLbTitle = document.getElementById("lbTitle");
  const elLbCounter = document.getElementById("lbCounter");
  const elLbImg = document.getElementById("lbImage");
  const elLbPrice = document.getElementById("lbPrice");
  const elLbWaBtn = document.getElementById("lbWhatsappBtn");

  function encodeImgPath(relPath) {
    const clean = String(relPath || "")
      .replace(/\\/g, "/")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    const withPrefix = clean.startsWith("img/") ? clean : `img/${clean}`;
    const jpgPath = withPrefix.replace(/\.[^./]+$/, ".jpg");
    return jpgPath.split("/").map(encodeURIComponent).join("/");
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatBRL(val) {
    return Number(val || 0).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  async function registerVisit() {
    if (window.location.protocol === "file:") return;

    try {
      let visitorId = localStorage.getItem(VISITOR_ID_KEY);
      if (!visitorId) {
        visitorId = window.crypto && typeof window.crypto.randomUUID === "function"
          ? window.crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        localStorage.setItem(VISITOR_ID_KEY, visitorId);
      }

      const response = await fetch("/api/visitas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId })
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      console.error("Não foi possível registrar a visita do Bazar:", error);
    }
  }

  function isAvailable(item) {
    return item.status === "Disponível";
  }

  function hasValidPromo(item) {
    return (
      item.modalidade !== "doacao" &&
      Boolean(item.em_promocao) &&
      item.preco_promocional !== "" &&
      item.preco_promocional !== null &&
      Number(item.preco_promocional) > 0
    );
  }

  function getEffectivePrice(item) {
    if (item.modalidade === "doacao") return 0;
    if (hasValidPromo(item)) return Number(item.preco_promocional);
    return Number(item.preco) || 0;
  }

  function buildWhatsAppLink(item) {
    const phone = String(state.whatsapp || DEFAULT_WHATSAPP).replace(/\D/g, "");
    const specLabel = item.rotulo_tamanho || "Tamanho";
    const specPart = item.tamanho && item.tamanho.trim() ? ` (${specLabel}: ${item.tamanho.trim()})` : "";

    let msg = "";
    if (item.modalidade === "doacao" || getEffectivePrice(item) === 0) {
      msg = `Olá! Vi no catálogo do Bazar e tenho interesse no item de doação: *${item.titulo}*${specPart}. Ainda está disponível?`;
    } else {
      msg = `Olá! Vi no catálogo do Bazar e tenho interesse no item: *${item.titulo}*${specPart} — *R$ ${formatBRL(getEffectivePrice(item))}*. Ainda está disponível?`;
    }
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  }

  async function fetchJsonData() {
    try {
      const res = await fetch(`./itens_bazar.json?v=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (window.location.protocol === "file:") {
        return await new Promise((resolve, reject) => {
          const s = document.createElement("script");
          s.src = "./dados_local.js";
          s.onload = () => window.__BAZAR_LOCAL_DATA__ ? resolve(window.__BAZAR_LOCAL_DATA__) : reject(err);
          s.onerror = () => reject(err);
          document.head.appendChild(s);
        });
      }
      throw err;
    }
  }

  function getOrderedImagesWithCover(item) {
    const raw = Array.isArray(item.imagens) ? [...item.imagens] : [];
    if (!raw.length) return [];
    if (item.imagem_capa) {
      const capaBase = String(item.imagem_capa).split("/").pop();
      let pos = raw.indexOf(item.imagem_capa);
      if (pos === -1) {
        pos = raw.findIndex(p => p.split("/").pop() === capaBase);
      }
      if (pos > 0) {
        const cover = raw[pos];
        return [cover, ...raw.filter((_, idx) => idx !== pos)];
      }
    }
    return raw;
  }

  async function loadCatalog() {
    try {
      const data = await fetchJsonData();

      if (data.whatsapp_contato) {
        state.whatsapp = String(data.whatsapp_contato).replace(/\D/g, "") || DEFAULT_WHATSAPP;
      }
      if (data.titulo_bazar) {
        elBazarTitle.innerHTML = `<i class="ph-bold ph-storefront text-violet-600 text-xl" aria-hidden="true"></i> <span>${escapeHtml(data.titulo_bazar)}</span>`;
      }

      const publicItems = (data.itens || [])
        .filter(it => it.status !== "Rascunho" && it.status !== "Desativado")
        .map(it => ({
          ...it,
          imagens: getOrderedImagesWithCover(it)
        }));

      publicItems.sort((a, b) => {
        const aDisp = isAvailable(a) ? 0 : 1;
        const bDisp = isAvailable(b) ? 0 : 1;
        return aDisp - bDisp;
      });

      state.allPublicItems = publicItems;
      elLoading.classList.add("hidden");
      renderHeaderStats();
      renderCategoryPills();
      syncViewModeState();
      applyFiltersAndResetScroll();
    } catch (err) {
      console.error("Erro ao carregar itens_bazar.json:", err);
      elLoading.classList.add("hidden");
      elError.classList.remove("hidden");
    }
  }

  function renderHeaderStats() {
    const total = state.allPublicItems.length;
    const disp = state.allPublicItems.filter(isAvailable).length;
    const indisp = total - disp;
    elHeaderStats.innerHTML = `
      <span class="text-emerald-700 font-bold">${disp} disponíveis</span>
      <span class="mx-1 text-stone-300">•</span>
      <span class="text-stone-500">${indisp} indisponíveis</span>
    `;
  }

  function renderCategoryPills() {
    const cats = ["ALL", ...new Set(state.allPublicItems.map(i => i.categoria).filter(Boolean))];
    elCatPills.innerHTML = cats.map(cat => {
      const count = cat === "ALL"
        ? state.allPublicItems.length
        : state.allPublicItems.filter(i => i.categoria === cat).length;
      const label = cat === "ALL"
        ? `<span>Todas as categorias (${count})</span>`
        : `<span>${CATEGORY_ICONS[cat] || "📦"}</span> <span>${escapeHtml(cat)} (${count})</span>`;
      const active = state.categoryFilter === cat;
      const cls = active
        ? "bg-violet-600 text-white border-violet-600 shadow-sm"
        : "bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100";
      return `<button type="button" data-cat="${escapeHtml(cat)}" class="cat-pill shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-all ${cls}">${label}</button>`;
    }).join("");

    elCatPills.querySelectorAll(".cat-pill").forEach(btn => {
      btn.addEventListener("click", () => {
        state.categoryFilter = btn.dataset.cat;
        renderCategoryPills();
        applyFiltersAndResetScroll();
      });
    });
  }

  function syncAvailPillsUI() {
    elAvailPills.querySelectorAll(".avail-pill").forEach(btn => {
      const active = btn.dataset.avail === state.availFilter;
      btn.className = active
        ? "avail-pill shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all bg-stone-900 text-white border-stone-900 shadow-sm"
        : "avail-pill shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all bg-white text-stone-700 border-stone-200 hover:border-stone-300";
    });
  }

  function syncViewModeState() {
    const isFeed = state.viewMode === "feed";

    elBtnCards.className = !isFeed
      ? "view-mode-btn px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 bg-stone-900 text-white shadow-sm"
      : "view-mode-btn px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 text-stone-600 hover:text-stone-900";

    elBtnFeed.className = isFeed
      ? "view-mode-btn px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 bg-stone-900 text-white shadow-sm"
      : "view-mode-btn px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 text-stone-600 hover:text-stone-900";

    if (isFeed) {
      elFeedOverlay.classList.remove("hidden");
      document.body.style.overflow = "hidden";
    } else {
      elFeedOverlay.classList.add("hidden");
      if (!state.lightboxItem) {
        document.body.style.overflow = "";
      }
    }
  }

  function matchesFilters(item, f) {
    if (f.cat !== "ALL" && item.categoria !== f.cat) return false;
    if (f.avail === "DISPONIVEL" && !isAvailable(item)) return false;
    if (f.avail === "INDISPONIVEL" && isAvailable(item)) return false;
    if (f.avail === "PROMO" && !(isAvailable(item) && hasValidPromo(item))) return false;

    if (f.price !== "ALL") {
      const range = PRICE_RANGES.find(r => r.id === f.price);
      if (range) {
        const p = getEffectivePrice(item);
        if (!(p > range.min && p <= range.max)) return false;
      }
    }

    if (f.search && f.search.trim()) {
      const q = f.search.toLowerCase();
      const hay = `${item.titulo || ""} ${item.categoria || ""} ${item.tipo || ""} ${item.marca || ""} ${item.tamanho || ""} ${item.estado || ""} ${item.descricao || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  function currentFilters() {
    return { avail: state.availFilter, cat: state.categoryFilter, price: state.priceFilter, search: state.search };
  }

  function matchesCurrentFilters(item) {
    return matchesFilters(item, currentFilters());
  }

  function countActiveFilters() {
    return (state.availFilter !== "ALL" ? 1 : 0)
         + (state.categoryFilter !== "ALL" ? 1 : 0)
         + (state.priceFilter !== "ALL" ? 1 : 0);
  }

  function updateFilterBadges() {
    const n = countActiveFilters();
    [elFeedFilterCount, elCardsFilterCount].forEach(el => {
      if (!el) return;
      el.textContent = String(n);
      el.classList.toggle("hidden", n === 0);
      el.classList.toggle("flex", n > 0);
    });
  }

  function applyFiltersAndResetScroll() {
    state.filteredItems = state.allPublicItems.filter(matchesCurrentFilters);
    state.renderedCardsCount = 0;
    state.renderedFeedCount = 0;
    state.activeFeedIndex = 0;
    updateFilterBadges();
    elGrid.innerHTML = "";
    elFeedSlides.innerHTML = "";
    elFeedVerticalTrack.scrollTop = 0;

    if (state.filteredItems.length === 0) {
      elGrid.classList.add("hidden");
      elEmpty.classList.remove("hidden");
      elSpinner.classList.add("hidden");
      elEndMsg.classList.add("hidden");
      elFeedPosBadge.textContent = "0 / 0";
      elFeedSlides.innerHTML = `
        <div class="feed-slide-snap w-full flex flex-col items-center justify-center text-center px-6">
          <div class="text-4xl text-stone-400 mb-2"><i class="ph-bold ph-magnifying-glass" aria-hidden="true"></i></div>
          <p class="text-base font-bold text-white">Nenhum item neste filtro</p>
          <p class="text-xs text-stone-400 mt-1 mb-4">Ajuste os filtros para continuar navegando.</p>
          <button type="button" class="feed-empty-filter px-5 py-2.5 rounded-full bg-white text-stone-900 text-sm font-extrabold">Ajustar filtros</button>
        </div>
      `;
      const emptyBtn = elFeedSlides.querySelector(".feed-empty-filter");
      if (emptyBtn) emptyBtn.addEventListener("click", openFilterSheet);
      return;
    }

    elEmpty.classList.add("hidden");
    elGrid.classList.remove("hidden");
    elFeedPosBadge.textContent = `1 / ${state.filteredItems.length}`;

    renderNextCardsBatch();
    renderNextFeedBatch();
  }

  function buildPriceBlockHTML(item, darkTheme = false) {
    if (item.modalidade === "doacao" || (Number(item.preco) === 0 && !hasValidPromo(item))) {
      return darkTheme
        ? `<div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 font-extrabold text-sm"><i class="ph-fill ph-heart text-emerald-400" aria-hidden="true"></i> <span>DOAÇÃO</span></div>`
        : `<div class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 font-extrabold text-xs sm:text-sm"><i class="ph-fill ph-heart text-emerald-600" aria-hidden="true"></i> <span>DOAÇÃO</span></div>`;
    }
    if (hasValidPromo(item)) {
      const oldP = Number(item.preco || 0);
      const newP = Number(item.preco_promocional);
      const pct = oldP > newP ? Math.round(((oldP - newP) / oldP) * 100) : 0;
      return darkTheme ? `
        <div class="flex flex-wrap items-baseline gap-2">
          <span class="text-sm text-stone-400 line-through font-semibold">R$ ${formatBRL(oldP)}</span>
          <span class="text-2xl font-extrabold text-emerald-400">R$ ${formatBRL(newP)}</span>
          ${pct > 0 ? `<span class="text-xs font-extrabold px-2 py-0.5 rounded-md bg-orange-500 text-white">-${pct}%</span>` : ""}
        </div>
      ` : `
        <div class="flex flex-wrap items-baseline gap-1.5">
          <span class="text-xs text-stone-400 line-through font-semibold">R$ ${formatBRL(oldP)}</span>
          <span class="text-base sm:text-lg font-extrabold text-emerald-700">R$ ${formatBRL(newP)}</span>
          ${pct > 0 ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-orange-100 text-orange-700">-${pct}%</span>` : ""}
        </div>
      `;
    }
    return darkTheme
      ? `<div class="text-2xl font-extrabold text-white">R$ ${formatBRL(item.preco)}</div>`
      : `<div class="text-base sm:text-lg font-extrabold text-stone-900">R$ ${formatBRL(item.preco)}</div>`;
  }

  function buildTopStatusBadge(item) {
    const available = isAvailable(item);
    if (!available) {
      return item.status === "Reservado"
        ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-extrabold uppercase tracking-wide shadow"><i class="ph-bold ph-hourglass-medium" aria-hidden="true"></i> <span>Reservado</span></span>`
        : `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold uppercase tracking-wide shadow"><i class="ph-fill ph-x-circle" aria-hidden="true"></i> <span>Vendido</span></span>`;
    }
    if (item.modalidade === "doacao") {
      return `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold uppercase tracking-wide shadow"><i class="ph-fill ph-heart" aria-hidden="true"></i> <span>Doação</span></span>`;
    }
    if (hasValidPromo(item)) {
      return `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-500 text-white text-[11px] font-extrabold uppercase tracking-wide shadow"><i class="ph-fill ph-fire" aria-hidden="true"></i> <span>Promoção</span></span>`;
    }
    if (item.modalidade === "kit") {
      return `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600 text-white text-[11px] font-extrabold uppercase tracking-wide shadow"><i class="ph-fill ph-package" aria-hidden="true"></i> <span>Kit</span></span>`;
    }
    return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-600/90 text-white text-[10px] font-bold shadow">Disponível</span>`;
  }

  /* =========================================================
     1. MODO GRADE DE CARDS (2 colunas mobile / 3-4 desktop)
     ========================================================= */
  function updateCardCarouselDOM(cardEl, item) {
    const imgs = item.imagens || [];
    if (!imgs.length) return;
    const idx = state.carouselIdx[item.id] || 0;
    const imgEl = cardEl.querySelector(".card-photo");
    const counterEl = cardEl.querySelector(".card-counter");
    if (imgEl) imgEl.src = encodeImgPath(imgs[idx]);
    if (counterEl) counterEl.textContent = `${idx + 1}/${imgs.length}`;
    cardEl.querySelectorAll(".card-dot").forEach((dot, i) => {
      dot.className = i === idx
        ? "card-dot h-1.5 w-3.5 rounded-full bg-white transition-all"
        : "card-dot h-1.5 w-1.5 rounded-full bg-white/55 transition-all";
    });
  }

  function createGridCard(item, itemGlobalIdx) {
    const available = isAvailable(item);
    const imgs = Array.isArray(item.imagens) ? item.imagens : [];
    if (state.carouselIdx[item.id] === undefined) state.carouselIdx[item.id] = 0;
    const idx = state.carouselIdx[item.id];
    const hasMany = imgs.length > 1;

    const card = document.createElement("article");
    card.dataset.id = item.id;
    card.dataset.cardIdx = String(itemGlobalIdx);
    card.className = `animate-fade-up bg-white rounded-2xl overflow-hidden border transition-shadow flex flex-col ${
      available
        ? "border-stone-200/90 shadow-sm hover:shadow-md"
        : "border-stone-200 bg-stone-50/80 opacity-80"
    }`;

    const rotulo = item.rotulo_tamanho || "Tamanho";
    const rotIcon = ROTULO_ICONS[rotulo] || "ph-ruler";
    const isExpanded = state.expandedDesc.has(item.id);
    const descText = (item.descricao || "").trim();

    card.innerHTML = `
      <div class="card-carousel relative aspect-[4/5] bg-stone-200 overflow-hidden select-none">
        <div class="absolute top-2.5 left-2.5 right-2.5 z-10 flex items-start justify-between gap-1 pointer-events-none">
          <div>${buildTopStatusBadge(item)}</div>
          ${imgs.length > 0 ? `<span class="card-counter px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-bold">${idx + 1}/${imgs.length}</span>` : ""}
        </div>

        ${imgs.length > 0 ? `
          <img
            src="${encodeImgPath(imgs[idx])}"
            alt="${escapeHtml(item.titulo)}"
            loading="lazy"
            decoding="async"
            class="card-photo w-full h-full object-cover cursor-pointer transition-transform duration-300 ${!available ? "grayscale-[45%]" : ""}"
          />
          ${!available ? `
            <div class="absolute inset-0 bg-black/25 pointer-events-none flex items-center justify-center">
              <span class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-black/75 text-white text-xs sm:text-sm font-extrabold tracking-wider uppercase border border-white/20">
                ${item.status === "Reservado" ? '<i class="ph-bold ph-hourglass-medium" aria-hidden="true"></i> <span>Reservado</span>' : '<span>Indisponível · Vendido</span>'}
              </span>
            </div>
          ` : ""}
          ${hasMany ? `
            <button type="button" class="btn-prev absolute left-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center text-lg leading-none" aria-label="Foto anterior"><i class="ph-bold ph-caret-left text-sm" aria-hidden="true"></i></button>
            <button type="button" class="btn-next absolute right-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center text-lg leading-none" aria-label="Próxima foto"><i class="ph-bold ph-caret-right text-sm" aria-hidden="true"></i></button>
            <div class="absolute bottom-2.5 inset-x-3 z-10 flex items-center justify-center gap-1 pointer-events-none">
              ${imgs.slice(0, 10).map((_, di) => `<span class="card-dot ${di === idx ? "h-1.5 w-3.5 bg-white" : "h-1.5 w-1.5 bg-white/55"} rounded-full transition-all"></span>`).join("")}
            </div>
          ` : ""}
        ` : `
          <div class="w-full h-full flex flex-col items-center justify-center text-stone-500 p-4 text-center bg-stone-100">
            <i class="ph-bold ph-camera text-3xl mb-1 text-stone-400" aria-hidden="true"></i>
            <span class="text-xs font-bold text-stone-600">Foto em breve</span>
          </div>
        `}
      </div>

      <div class="p-3 sm:p-3.5 space-y-2 flex-1 flex flex-col justify-between">
        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-1 text-[10px] sm:text-xs font-semibold text-stone-400">
            <span class="truncate inline-flex items-center gap-1"><span>${CATEGORY_ICONS[item.categoria] || "🛍️"}</span> <span>${escapeHtml(item.categoria)}</span></span>
            ${item.marca && item.marca !== "Genérico" ? `<span class="truncate font-bold text-stone-500">${escapeHtml(item.marca)}</span>` : ""}
          </div>

          <h2 class="text-xs sm:text-sm font-bold text-stone-900 leading-snug">
            ${escapeHtml(item.titulo)}
          </h2>

          ${buildPriceBlockHTML(item, false)}

          <div class="flex flex-wrap gap-1 pt-0.5">
            ${item.tamanho && item.tamanho.trim() ? `
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 text-[11px] font-semibold">
                <i class="ph-bold ${rotIcon}" aria-hidden="true"></i> <strong class="font-bold">${escapeHtml(rotulo)}:</strong> ${escapeHtml(item.tamanho)}
              </span>
            ` : ""}
            ${item.estado && item.estado.trim() ? `
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 text-violet-800 text-[11px] font-semibold">
                <i class="ph-fill ph-sparkle text-violet-600" aria-hidden="true"></i> ${escapeHtml(item.estado)}
              </span>
            ` : ""}
          </div>

          ${descText ? `
            <div class="pt-1">
              <p class="card-desc text-xs text-stone-600 leading-relaxed ${isExpanded ? "" : "line-clamp-2"}">
                ${escapeHtml(descText)}
              </p>
              ${descText.length > 75 ? `
                <button type="button" class="btn-more text-[11px] font-bold text-violet-700 hover:underline mt-0.5">
                  ${isExpanded ? "Ver menos" : "Ver descrição completa"}
                </button>
              ` : ""}
            </div>
          ` : ""}
        </div>

        <div class="pt-2">
          ${available ? `
            <a
              href="${buildWhatsAppLink(item)}"
              target="_blank"
              rel="noopener noreferrer"
              class="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-xs sm:text-sm shadow-sm flex items-center justify-center gap-1.5 transition-all"
            >
              <i class="ph-fill ph-whatsapp-logo text-base" aria-hidden="true"></i> <span>Tenho interesse</span>
            </a>
          ` : `
            <div class="w-full py-2 px-3 rounded-xl bg-stone-200 text-stone-500 font-bold text-xs flex items-center justify-center gap-1.5 cursor-not-allowed">
              ${item.status === "Reservado" ? '<i class="ph-bold ph-hourglass-medium" aria-hidden="true"></i> <span>Reservado</span>' : '<i class="ph-fill ph-x-circle" aria-hidden="true"></i> <span>Indisponível</span>'}
            </div>
          `}
        </div>
      </div>
    `;

    if (hasMany) {
      const prevBtn = card.querySelector(".btn-prev");
      const nextBtn = card.querySelector(".btn-next");
      const stepPhoto = (dir) => {
        state.carouselIdx[item.id] = (state.carouselIdx[item.id] + dir + imgs.length) % imgs.length;
        updateCardCarouselDOM(card, item);
      };
      prevBtn.addEventListener("click", (e) => { e.stopPropagation(); stepPhoto(-1); });
      nextBtn.addEventListener("click", (e) => { e.stopPropagation(); stepPhoto(1); });

      const carouselEl = card.querySelector(".card-carousel");
      let startX = 0;
      let startY = 0;
      carouselEl.addEventListener("touchstart", (e) => {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      }, { passive: true });

      carouselEl.addEventListener("touchend", (e) => {
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
          stepPhoto(dx < 0 ? 1 : -1);
        }
      }, { passive: true });
    }

    const photoEl = card.querySelector(".card-photo");
    if (photoEl) {
      // Tocar na foto de um card abre direto nesse produto em Tela Cheia (ou Lightbox)
      photoEl.addEventListener("click", () => openFullscreenFeedAt(itemGlobalIdx));
    }

    const moreBtn = card.querySelector(".btn-more");
    if (moreBtn) {
      moreBtn.addEventListener("click", () => {
        const descP = card.querySelector(".card-desc");
        const clamped = descP.classList.toggle("line-clamp-2");
        if (!clamped) {
          state.expandedDesc.add(item.id);
          moreBtn.textContent = "Ver menos";
        } else {
          state.expandedDesc.delete(item.id);
          moreBtn.textContent = "Ver descrição completa";
        }
      });
    }

    return card;
  }

  function renderNextCardsBatch() {
    if (state.renderedCardsCount >= state.filteredItems.length) {
      elSpinner.classList.add("hidden");
      elEndMsg.classList.remove("hidden");
      return;
    }

    elSpinner.classList.remove("hidden");
    elSpinner.classList.add("flex");
    elEndMsg.classList.add("hidden");

    const start = state.renderedCardsCount;
    const nextSlice = state.filteredItems.slice(start, start + BATCH_SIZE);
    const frag = document.createDocumentFragment();
    nextSlice.forEach((item, offset) => frag.appendChild(createGridCard(item, start + offset)));
    elGrid.appendChild(frag);
    state.renderedCardsCount += nextSlice.length;

    if (state.renderedCardsCount >= state.filteredItems.length) {
      elSpinner.classList.add("hidden");
      elSpinner.classList.remove("flex");
      elEndMsg.classList.remove("hidden");
    }
  }

  /* =========================================================
     2. MODO SCROLL INFINITO EM TELA CHEIA
        - Scroll Vertical (snap-y) -> muda de produto
        - Scroll Horizontal (snap-x) -> passa as fotos do produto
     ========================================================= */
  const slideObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const idx = Number(entry.target.dataset.feedIdx || 0);
        state.activeFeedIndex = idx;
        elFeedPosBadge.textContent = `${idx + 1} / ${state.filteredItems.length}`;
      }
    });
  }, { root: elFeedVerticalTrack, threshold: 0.55 });

  // Selo minimalista do modo tela cheia: só aparece quando há algo relevante (não mostra "Disponível")
  function buildFeedBadge(item) {
    const base = "px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wide";
    if (!isAvailable(item)) {
      return item.status === "Reservado"
        ? `<span class="${base} bg-amber-500 text-white">Reservado</span>`
        : `<span class="${base} bg-rose-600 text-white">Vendido</span>`;
    }
    if (item.modalidade === "doacao") return `<span class="${base} bg-emerald-600 text-white">Doação</span>`;
    if (hasValidPromo(item)) return `<span class="${base} bg-orange-500 text-white">Promoção</span>`;
    if (item.modalidade === "kit") return `<span class="${base} bg-violet-600 text-white">Kit</span>`;
    return "";
  }

  function createFullscreenSlide(item, feedIdx) {
    const available = isAvailable(item);
    const imgs = Array.isArray(item.imagens) ? item.imagens : [];
    const hasMany = imgs.length > 1;
    const rotulo = item.rotulo_tamanho || "Tamanho";

    const slide = document.createElement("article");
    slide.className = "feed-slide-snap relative w-full bg-black overflow-hidden";
    slide.dataset.feedIdx = String(feedIdx);
    slide.dataset.id = item.id;

    const metaParts = [];
    if (item.tamanho && item.tamanho.trim()) {
      metaParts.push(`${escapeHtml(rotulo.split(" / ")[0])} ${escapeHtml(item.tamanho.trim())}`);
    }
    if (item.estado && item.estado.trim()) metaParts.push(escapeHtml(item.estado.trim()));
    const metaLine = metaParts.join(" · ");
    const badgeHTML = buildFeedBadge(item);

    slide.innerHTML = `
      <!-- Fotos (scroll lateral = passa as fotos). A imagem nasce no topo e desce;
           a base dela some em degradê sobre um fundo desfocado da própria foto. -->
      ${imgs.length > 0 ? `
        <div class="feed-horizontal-snap w-full h-full flex overflow-x-auto no-scrollbar">
          ${imgs.map((imgRel, photoIdx) => `
            <div class="feed-photo-snap relative w-full h-full shrink-0 overflow-hidden bg-black">
              <img
                src="${encodeImgPath(imgRel)}"
                alt=""
                aria-hidden="true"
                loading="lazy"
                class="absolute inset-0 w-full h-full object-cover scale-125 blur-3xl opacity-80 pointer-events-none"
              />
              <img
                src="${encodeImgPath(imgRel)}"
                alt="${escapeHtml(item.titulo)} - foto ${photoIdx + 1}"
                loading="${feedIdx < 2 && photoIdx === 0 ? "eager" : "lazy"}"
                decoding="async"
                class="feed-photo-fade absolute top-0 inset-x-0 ${!available ? "grayscale-[50%] opacity-80" : ""}"
              />
            </div>
          `).join("")}
        </div>

        ${hasMany ? `
          <button type="button" class="feed-photo-prev hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/40 hover:bg-black/70 text-white items-center justify-center text-2xl border border-white/15" aria-label="Foto anterior"><i class="ph-bold ph-caret-left text-lg" aria-hidden="true"></i></button>
          <button type="button" class="feed-photo-next hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/40 hover:bg-black/70 text-white items-center justify-center text-2xl border border-white/15" aria-label="Próxima foto"><i class="ph-bold ph-caret-right text-lg" aria-hidden="true"></i></button>
        ` : ""}
      ` : `
        <div class="w-full h-full flex flex-col items-center justify-center text-stone-500 p-6 text-center">
          <i class="ph-bold ph-camera text-5xl mb-2 text-stone-500" aria-hidden="true"></i>
          <span class="text-sm font-bold">Foto em breve</span>
        </div>
      `}

      <!-- Degradê inferior fixo: esconde qualquer diferença de altura entre as fotos -->
      <div class="absolute inset-x-0 bottom-0 z-10 h-[58%] bg-gradient-to-t from-black via-black/85 to-transparent pointer-events-none"></div>

      <!-- Informações essenciais -->
      <div class="absolute bottom-0 inset-x-0 z-20 px-4 sm:px-8 pt-10 pb-[max(1.25rem,env(safe-area-inset-bottom))] pointer-events-none">
        <div class="max-w-md mx-auto space-y-2.5">

          ${(badgeHTML || hasMany) ? `
            <div class="flex items-center justify-between gap-3 min-h-[1.5rem]">
              <div>${badgeHTML}</div>
              ${hasMany ? `
                <div class="flex items-center gap-1">
                  ${imgs.slice(0, 12).map((_, di) => `<span class="feed-dot ${di === 0 ? "w-4 bg-white" : "w-1.5 bg-white/40"} h-1.5 rounded-full transition-all"></span>`).join("")}
                </div>
              ` : ""}
            </div>
          ` : ""}

          <div>
            <h2 class="text-xl sm:text-2xl font-extrabold text-white leading-tight line-clamp-2">
              ${escapeHtml(item.titulo)}
            </h2>
            ${metaLine ? `<p class="mt-1 text-[13px] font-medium text-stone-300">${metaLine}</p>` : ""}
            <button type="button" class="feed-more-btn pointer-events-auto mt-1.5 -ml-1 px-1 py-1 text-[13px] font-bold text-white/90 hover:text-white flex items-center gap-1">
              <span class="underline underline-offset-4 decoration-white/40">Ver descrição completa</span>
              <i class="ph-bold ph-caret-right text-xs" aria-hidden="true"></i>
            </button>
          </div>

          <div class="flex items-center justify-between gap-3 pt-0.5">
            <div class="min-w-0">${buildPriceBlockHTML(item, true)}</div>

            <div class="pointer-events-auto shrink-0">
              ${available ? `
                <a
                  href="${buildWhatsAppLink(item)}"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="px-5 py-3 rounded-full bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-white font-extrabold text-sm shadow-lg shadow-emerald-900/40 flex items-center gap-2 transition-all"
                >
                  <i class="ph-fill ph-whatsapp-logo text-lg" aria-hidden="true"></i>
                  <span>Tenho interesse</span>
                </a>
              ` : `
                <div class="px-5 py-3 rounded-full bg-white/15 text-stone-300 font-bold text-sm">
                  ${item.status === "Reservado" ? "Reservado" : "Vendido"}
                </div>
              `}
            </div>
          </div>
        </div>
      </div>
    `;

    // Sincroniza contador e bolinhas ao scrolar horizontalmente as fotos
    if (hasMany) {
      const horizTrack = slide.querySelector(".feed-horizontal-snap");
      const counterBadge = slide.querySelector(".feed-photo-counter");
      const dots = slide.querySelectorAll(".feed-dot");

      horizTrack.addEventListener("scroll", () => {
        const w = horizTrack.clientWidth || 1;
        const curIdx = Math.min(imgs.length - 1, Math.max(0, Math.round(horizTrack.scrollLeft / w)));
        state.carouselIdx[item.id] = curIdx;
        if (counterBadge) counterBadge.textContent = `${curIdx + 1}/${imgs.length}`;
        dots.forEach((d, di) => {
          d.className = di === curIdx
            ? "feed-dot w-4 h-1.5 rounded-full bg-white transition-all"
            : "feed-dot w-1.5 h-1.5 rounded-full bg-white/40 transition-all";
        });
      }, { passive: true });

      const prevBtn = slide.querySelector(".feed-photo-prev");
      const nextBtn = slide.querySelector(".feed-photo-next");
      if (prevBtn) {
        prevBtn.addEventListener("click", () => {
          horizTrack.scrollBy({ left: -horizTrack.clientWidth, behavior: "smooth" });
        });
      }
      if (nextBtn) {
        nextBtn.addEventListener("click", () => {
          horizTrack.scrollBy({ left: horizTrack.clientWidth, behavior: "smooth" });
        });
      }
    }

    const moreBtn = slide.querySelector(".feed-more-btn");
    if (moreBtn) moreBtn.addEventListener("click", () => openDetailSheet(item));

    slideObserver.observe(slide);
    return slide;
  }

  function renderNextFeedBatch() {
    if (state.renderedFeedCount >= state.filteredItems.length) {
      elFeedEndMsg.classList.remove("hidden");
      return;
    }
    elFeedEndMsg.classList.add("hidden");

    const start = state.renderedFeedCount;
    const nextSlice = state.filteredItems.slice(start, start + BATCH_SIZE);
    const frag = document.createDocumentFragment();
    nextSlice.forEach((item, offset) => {
      frag.appendChild(createFullscreenSlide(item, start + offset));
    });
    elFeedSlides.appendChild(frag);
    state.renderedFeedCount += nextSlice.length;

    if (state.renderedFeedCount >= state.filteredItems.length) {
      elFeedEndMsg.classList.remove("hidden");
    }
  }

  function openFullscreenFeedAt(targetIndex) {
    while (state.renderedFeedCount <= targetIndex && state.renderedFeedCount < state.filteredItems.length) {
      renderNextFeedBatch();
    }
    state.viewMode = "feed";
    localStorage.setItem(VIEW_KEY, "feed");
    syncViewModeState();

    requestAnimationFrame(() => {
      const targetSlide = elFeedSlides.querySelector(`.feed-slide-snap[data-feed-idx="${targetIndex}"]`);
      if (targetSlide) {
        targetSlide.scrollIntoView({ behavior: "instant" });
      }
      state.activeFeedIndex = targetIndex;
      elFeedPosBadge.textContent = `${targetIndex + 1} / ${state.filteredItems.length}`;
    });
  }

  /* IntersectionObservers de Scroll Infinito (Cards e Tela Cheia) */
  const cardsObserver = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting && state.renderedCardsCount < state.filteredItems.length) {
      renderNextCardsBatch();
    }
  }, { rootMargin: "420px" });
  cardsObserver.observe(elSentinel);

  const feedInfiniteObserver = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting && state.renderedFeedCount < state.filteredItems.length) {
      renderNextFeedBatch();
    }
  }, { root: elFeedVerticalTrack, rootMargin: "120% 0px" });
  feedInfiniteObserver.observe(elFeedSentinel);

  /* Atalhos de teclado no Modo Tela Cheia (Setas Cima/Baixo = Produto, Esq/Dir = Foto, Esc = Cards) */
  document.addEventListener("keydown", (e) => {
    if (activeSheet) {
      if (e.key === "Escape") closeSheet();
      return;
    }
    if (state.lightboxItem) {
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") stepLightbox(-1);
      if (e.key === "ArrowRight") stepLightbox(1);
      return;
    }

    if (state.viewMode !== "feed") return;
    if (e.key === "Escape") {
      setViewMode("cards");
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      elFeedVerticalTrack.scrollBy({ top: elFeedVerticalTrack.clientHeight, behavior: "smooth" });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      elFeedVerticalTrack.scrollBy({ top: -elFeedVerticalTrack.clientHeight, behavior: "smooth" });
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      const activeSlide = elFeedSlides.querySelector(`.feed-slide-snap[data-feed-idx="${state.activeFeedIndex}"]`);
      const horiz = activeSlide && activeSlide.querySelector(".feed-horizontal-snap");
      if (horiz) {
        e.preventDefault();
        const dir = e.key === "ArrowRight" ? 1 : -1;
        horiz.scrollBy({ left: dir * horiz.clientWidth, behavior: "smooth" });
      }
    }
  });

  /* Lightbox avulso */
  function closeLightbox() {
    elLbModal.classList.add("hidden");
    elLbModal.classList.remove("flex");
    if (state.viewMode !== "feed") document.body.style.overflow = "";
    state.lightboxItem = null;
  }

  function stepLightbox(dir) {
    const item = state.lightboxItem;
    if (!item || !item.imagens.length) return;
    state.carouselIdx[item.id] = (state.carouselIdx[item.id] + dir + item.imagens.length) % item.imagens.length;
    const imgs = item.imagens;
    const idx = state.carouselIdx[item.id] || 0;
    elLbTitle.textContent = item.titulo;
    elLbCounter.textContent = `Foto ${idx + 1} de ${imgs.length} · ${item.estado || ""}`;
    elLbImg.src = encodeImgPath(imgs[idx]);
  }

  document.getElementById("lbClose").addEventListener("click", closeLightbox);
  document.getElementById("lbPrev").addEventListener("click", () => stepLightbox(-1));
  document.getElementById("lbNext").addEventListener("click", () => stepLightbox(1));
  elLbModal.addEventListener("click", (e) => {
    if (e.target === elLbModal) closeLightbox();
  });

  /* Alternância de Modo de Visualização e Filtros */
  function getCurrentFeedIndex() {
    if (!elFeedOverlay.classList.contains("hidden") && elFeedVerticalTrack.clientHeight > 0) {
      const calcIdx = Math.round(elFeedVerticalTrack.scrollTop / elFeedVerticalTrack.clientHeight);
      if (calcIdx >= 0 && calcIdx < state.filteredItems.length) {
        return calcIdx;
      }
    }
    return Math.min(Math.max(0, state.activeFeedIndex || 0), Math.max(0, state.filteredItems.length - 1));
  }

  function scrollCardsToIndex(targetIdx) {
    if (state.filteredItems.length === 0) return;

    while (state.renderedCardsCount <= targetIdx && state.renderedCardsCount < state.filteredItems.length) {
      renderNextCardsBatch();
    }

    const targetItem = state.filteredItems[targetIdx];
    const targetCard = elGrid.querySelector(`article[data-card-idx="${targetIdx}"]`) || elGrid.children[targetIdx];
    if (!targetCard) return;

    if (targetItem) {
      updateCardCarouselDOM(targetCard, targetItem);
    }

    requestAnimationFrame(() => {
      const headerEl = document.querySelector("header");
      const headerH = headerEl ? headerEl.offsetHeight : 0;
      const rect = targetCard.getBoundingClientRect();
      const targetTop = Math.max(0, window.scrollY + rect.top - headerH - 12);

      const htmlEl = document.documentElement;
      const prevBehavior = htmlEl.style.scrollBehavior;
      htmlEl.style.scrollBehavior = "auto";
      window.scrollTo({ top: targetTop, behavior: "instant" });
      requestAnimationFrame(() => {
        htmlEl.style.scrollBehavior = prevBehavior;
      });
    });
  }

  function setViewMode(mode) {
    if (state.viewMode === mode) return;
    const returningFromFeed = state.viewMode === "feed" && mode === "cards";
    const lastViewedIdx = returningFromFeed ? getCurrentFeedIndex() : 0;
    if (returningFromFeed) {
      state.activeFeedIndex = lastViewedIdx;
    }

    state.viewMode = mode;
    localStorage.setItem(VIEW_KEY, mode);
    syncViewModeState();

    if (returningFromFeed) {
      scrollCardsToIndex(lastViewedIdx);
    }
  }

  elBtnCards.addEventListener("click", () => setViewMode("cards"));
  elBtnFeed.addEventListener("click", () => setViewMode("feed"));
  elBtnExitFeed.addEventListener("click", () => setViewMode("cards"));

  function handleAvailChange(newAvail) {
    state.availFilter = newAvail;
    syncAvailPillsUI();
    applyFiltersAndResetScroll();
  }

  elAvailPills.querySelectorAll(".avail-pill").forEach(btn => {
    btn.addEventListener("click", () => handleAvailChange(btn.dataset.avail));
  });

  elSearch.addEventListener("input", (e) => {
    state.search = e.target.value;
    elClearSearch.classList.toggle("hidden", !state.search);
    elClearSearch.classList.toggle("flex", Boolean(state.search));
    applyFiltersAndResetScroll();
  });

  elClearSearch.addEventListener("click", () => {
    elSearch.value = "";
    state.search = "";
    elClearSearch.classList.add("hidden");
    elClearSearch.classList.remove("flex");
    applyFiltersAndResetScroll();
  });

  document.getElementById("btnResetFilters").addEventListener("click", () => {
    state.availFilter = "ALL";
    state.categoryFilter = "ALL";
    state.priceFilter = "ALL";
    state.search = "";
    elSearch.value = "";
    elClearSearch.classList.add("hidden");
    syncAvailPillsUI();
    renderCategoryPills();
    applyFiltersAndResetScroll();
  });

  window.addEventListener("scroll", () => {
    const show = window.scrollY > 500;
    elBackTop.classList.toggle("hidden", !show);
    elBackTop.classList.toggle("flex", show);
  }, { passive: true });

  elBackTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  /* =========================================================
     3. BOTTOM SHEETS (Filtros e Descrição completa)
     ========================================================= */
  let activeSheet = null;
  let draftFilters = null;

  function lockBodyScroll(lock) {
    document.body.style.overflow = (lock || state.viewMode === "feed" || state.lightboxItem) ? "hidden" : "";
  }

  function showSheet(el) {
    if (activeSheet && activeSheet !== el) activeSheet.classList.remove("open");
    activeSheet = el;
    el.style.transform = "";
    el.classList.add("open");
    elSheetBackdrop.classList.add("open");
    lockBodyScroll(true);
    const body = el.querySelector(".sheet-body");
    if (body) body.scrollTop = 0;
  }

  function closeSheet() {
    if (!activeSheet) return;
    activeSheet.classList.remove("open");
    activeSheet.style.transform = "";
    elSheetBackdrop.classList.remove("open");
    activeSheet = null;
    lockBodyScroll(false);
  }

  elSheetBackdrop.addEventListener("click", closeSheet);

  // Arrastar para baixo fecha (na alça e no cabeçalho do sheet)
  [elFilterSheet, elDetailSheet].forEach(sheet => {
    sheet.querySelectorAll("[data-sheet-drag]").forEach(zone => {
      let startY = 0, dy = 0, dragging = false;
      zone.addEventListener("touchstart", (e) => {
        dragging = true; startY = e.touches[0].clientY; dy = 0;
        sheet.style.transition = "none";
      }, { passive: true });
      zone.addEventListener("touchmove", (e) => {
        if (!dragging) return;
        dy = Math.max(0, e.touches[0].clientY - startY);
        sheet.style.transform = `translateY(${dy}px)`;
      }, { passive: true });
      const end = () => {
        if (!dragging) return;
        dragging = false;
        sheet.style.transition = "";
        if (dy > 90) closeSheet(); else sheet.style.transform = "";
      };
      zone.addEventListener("touchend", end);
      zone.addEventListener("touchcancel", end);
    });
  });

  /* ---------- Sheet de Filtros ---------- */
  const elFsAvail = document.getElementById("fsAvail");
  const elFsCat = document.getElementById("fsCat");
  const elFsPrice = document.getElementById("fsPrice");
  const elBtnFilterApply = document.getElementById("btnFilterApply");

  function chipClass(active) {
    return active
      ? "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-bold border bg-stone-900 text-white border-stone-900 transition-all"
      : "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-semibold border bg-white text-stone-700 border-stone-200 hover:border-stone-400 transition-all";
  }

  function renderFilterSheet() {
    const d = draftFilters;

    elFsAvail.innerHTML = AVAIL_OPTIONS.map(o =>
      `<button type="button" data-v="${o.id}" class="${chipClass(d.avail === o.id)}">${o.iconHtml ? `${o.iconHtml} ` : ""}<span>${o.label}</span></button>`
    ).join("");

    const cats = ["ALL", ...new Set(state.allPublicItems.map(i => i.categoria).filter(Boolean))];
    elFsCat.innerHTML = cats.map(c => {
      const count = c === "ALL" ? state.allPublicItems.length : state.allPublicItems.filter(i => i.categoria === c).length;
      const label = c === "ALL" ? `<span>Todas</span>` : `<span>${CATEGORY_ICONS[c] || "📦"}</span> <span>${escapeHtml(c)}</span>`;
      return `<button type="button" data-v="${escapeHtml(c)}" class="${chipClass(d.cat === c)}">${label} <span class="opacity-60 font-semibold">${count}</span></button>`;
    }).join("");

    elFsPrice.innerHTML = PRICE_RANGES.map(r =>
      `<button type="button" data-v="${r.id}" class="${chipClass(d.price === r.id)}">${r.label}</button>`
    ).join("");

    const n = state.allPublicItems.filter(it => matchesFilters(it, d)).length;
    elBtnFilterApply.textContent = n === 0 ? "Nenhum item neste filtro" : `Ver ${n} ${n === 1 ? "item" : "itens"}`;
    elBtnFilterApply.disabled = n === 0;
    elBtnFilterApply.classList.toggle("opacity-40", n === 0);
  }

  function openFilterSheet() {
    draftFilters = { avail: state.availFilter, cat: state.categoryFilter, price: state.priceFilter, search: state.search };
    renderFilterSheet();
    showSheet(elFilterSheet);
  }

  elFsAvail.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]"); if (!b) return;
    draftFilters.avail = b.dataset.v; renderFilterSheet();
  });
  elFsCat.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]"); if (!b) return;
    draftFilters.cat = b.dataset.v; renderFilterSheet();
  });
  elFsPrice.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]"); if (!b) return;
    draftFilters.price = b.dataset.v; renderFilterSheet();
  });

  document.getElementById("btnFilterClear").addEventListener("click", () => {
    draftFilters.avail = "ALL"; draftFilters.cat = "ALL"; draftFilters.price = "ALL";
    renderFilterSheet();
  });

  elBtnFilterApply.addEventListener("click", () => {
    state.availFilter = draftFilters.avail;
    state.categoryFilter = draftFilters.cat;
    state.priceFilter = draftFilters.price;
    syncAvailPillsUI();
    renderCategoryPills();
    closeSheet();
    applyFiltersAndResetScroll();
  });

  document.getElementById("btnFilterClose").addEventListener("click", closeSheet);
  if (elBtnFeedFilter) elBtnFeedFilter.addEventListener("click", openFilterSheet);
  if (elBtnOpenFilters) elBtnOpenFilters.addEventListener("click", openFilterSheet);

  /* ---------- Sheet de Descrição completa ---------- */
  const elDetailBody = document.getElementById("detailSheetBody");
  const elDetailFooter = document.getElementById("detailSheetFooter");

  function openDetailSheet(item) {
    const available = isAvailable(item);
    const imgs = Array.isArray(item.imagens) ? item.imagens : [];
    const rotulo = item.rotulo_tamanho || "Tamanho";
    const desc = (item.descricao || "").trim();

    const rows = [
      ["Categoria", item.categoria, CATEGORY_ICONS[item.categoria] || "🛍️"],
      [rotulo, item.tamanho, ROTULO_ICONS[rotulo] || "ph-ruler"],
      ["Marca", item.marca, "ph-tag"],
      ["Estado", item.estado, "ph-sparkle"]
    ].filter(([, v]) => v && String(v).trim());

    elDetailBody.innerHTML = `
      <div class="flex items-start gap-3" data-sheet-drag-inner>
        ${imgs.length ? `<img src="${encodeImgPath(imgs[0])}" alt="" class="w-16 h-16 rounded-xl object-cover object-top bg-stone-100 shrink-0" />` : ""}
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-extrabold text-stone-900 leading-snug">${escapeHtml(item.titulo)}</h2>
          <div class="mt-1">${buildPriceBlockHTML(item, false)}</div>
        </div>
        <button type="button" id="btnDetailClose" class="w-9 h-9 shrink-0 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 text-xl leading-none flex items-center justify-center" aria-label="Fechar"><i class="ph-bold ph-x text-base" aria-hidden="true"></i></button>
      </div>

      ${rows.length ? `
        <dl class="mt-5 divide-y divide-stone-100 rounded-2xl border border-stone-200 overflow-hidden">
          ${rows.map(([k, v, ic]) => `
            <div class="flex items-center justify-between gap-4 px-4 py-2.5 text-sm bg-white">
              <dt class="text-stone-500 font-medium">${escapeHtml(k)}</dt>
              <dd class="text-stone-900 font-bold text-right inline-flex items-center justify-end gap-1.5">${ic ? (ic.startsWith("ph-") ? `<i class="ph-bold ${ic} text-stone-400" aria-hidden="true"></i>` : `<span>${ic}</span>`) : ""}<span>${escapeHtml(v)}</span></dd>
            </div>
          `).join("")}
        </dl>
      ` : ""}

      <div class="mt-5">
        <h3 class="text-xs font-extrabold uppercase tracking-wider text-stone-400 mb-1.5">Descrição</h3>
        <p class="text-[15px] text-stone-700 leading-relaxed whitespace-pre-line">${desc ? escapeHtml(desc) : "Este item ainda não tem descrição."}</p>
      </div>
    `;

    elDetailFooter.innerHTML = available ? `
      <a href="${buildWhatsAppLink(item)}" target="_blank" rel="noopener noreferrer"
         class="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-extrabold text-sm flex items-center justify-center gap-2 transition-all">
        <i class="ph-fill ph-whatsapp-logo text-lg" aria-hidden="true"></i> <span>Tenho interesse neste item</span>
      </a>
    ` : `
      <div class="w-full py-3.5 rounded-2xl bg-stone-100 text-stone-500 font-bold text-sm flex items-center justify-center gap-1.5">
        ${item.status === "Reservado" ? '<i class="ph-bold ph-hourglass-medium" aria-hidden="true"></i> <span>Reservado no momento</span>' : '<i class="ph-fill ph-x-circle" aria-hidden="true"></i> <span>Item já vendido</span>'}
      </div>
    `;

    document.getElementById("btnDetailClose").addEventListener("click", closeSheet);
    showSheet(elDetailSheet);
  }

  updateFilterBadges();
  const visitRegistration = registerVisit();
  window.bazarStats = async function bazarStats() {
    try {
      await visitRegistration;
      const response = await fetch("/api/visitas", { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const stats = await response.json();
      console.log("Estatísticas de acesso do Bazar:", {
        pessoasUnicas: stats.pessoas_unicas,
        ipsDiferentes: stats.ips_diferentes,
        totalAcessos: stats.contagem_total_acessos
      });
      return stats;
    } catch (error) {
      console.error("Não foi possível consultar as estatísticas do Bazar:", error);
    }
  };
  loadCatalog();
})();
