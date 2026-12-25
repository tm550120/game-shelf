(function () {
  "use strict";
  const { games, allTag } = window.GameShelfCatalog;
  const shelf = document.getElementById("shelf");
  const filters = document.getElementById("filters");
  const search = document.getElementById("search");
  const count = document.getElementById("result-count");
  const surprise = document.getElementById("surprise");
  const tags = [allTag, ...new Set(games.flatMap(game => game.tags))];
  let activeTag = allTag;
  const cards = new Map();

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // Poster art: optional raster key art (3:2 WebP) wins over the SVG cover and
  // falls back to it if the file is missing. See assets/catalog.js.
  function poster(game) {
    const art = element("img", "cover-art");
    art.alt = ""; art.decoding = "async"; art.loading = "lazy";
    art.width = 768; art.height = 512;
    if (!game.keyart) { art.src = game.cover; return art; }
    art.classList.add("cover-art-key");
    art.addEventListener("error", () => {
      art.removeAttribute("srcset"); art.removeAttribute("sizes");
      art.classList.remove("cover-art-key"); art.src = game.cover;
    }, { once: true });
    if (game.keyart.large) {
      art.srcset = `${game.keyart.src} 768w, ${game.keyart.large} 1536w`;
      // Card widths, not viewport widths: page padding and the card border are subtracted so
      // 2x phones (card about 350px) take the 768 file instead of jumping to 1536.
      art.sizes = "(max-width: 640px) calc(100vw - 40px), (max-width: 760px) calc(100vw - 76px), (max-width: 1184px) 50vw, 560px";
    }
    art.src = game.keyart.src;
    return art;
  }

  games.forEach((game, index) => {
    const link = element("a", `game tone-${game.tone}`);
    link.href = game.href;
    link.dataset.game = game.id;
    link.setAttribute("aria-labelledby", `title-${game.id} action-${game.id}`);
    const cover = element("div", "cover");
    cover.setAttribute("aria-hidden", "true");
    cover.append(poster(game), element("span", "game-number", String(index + 1).padStart(2, "0")));
    if (game.external || game.note) cover.append(element("span", "cover-note", game.external ? "公開版と連携 ↗" : game.note));
    const body = element("div", "game-body");
    const head = element("div", "game-head");
    const subtitle = element("span", "game-subtitle", game.subtitle); subtitle.lang = "en";
    const title = element("h3", "game-title", game.title); title.id = `title-${game.id}`;
    head.append(subtitle, title);
    const description = element("p", "game-description", game.description);
    const bottom = element("div", "game-bottom");
    const labels = element("div", "tags");
    labels.append(element("span", "players", game.players));
    game.tags.forEach(tag => labels.append(element("span", "tag", tag)));
    const action = element("span", "play", game.external ? "公開版であそぶ ↗" : "あそぶ →"); action.id = `action-${game.id}`;
    bottom.append(labels, action);
    body.append(head, description, bottom);
    link.append(cover, body); shelf.append(link); cards.set(game.id, link);
  });

  tags.forEach(tag => {
    const button = element("button", "filter", tag); button.type = "button";
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => { activeTag = tag; update(true); });
    filters.append(button);
  });

  function normalize(value) { return value.normalize("NFKC").toLocaleLowerCase("ja").trim(); }
  function update(save) {
    const query = normalize(search.value);
    let visible = 0;
    games.forEach(game => {
      const matches = (activeTag === allTag || game.tags.includes(activeTag)) &&
        normalize([game.title, game.subtitle, game.description, game.players, ...game.tags].join(" ")).includes(query);
      const card = cards.get(game.id); card.hidden = !matches; card.classList.remove("picked");
      if (matches) visible++;
    });
    [...filters.children].forEach(button => button.setAttribute("aria-pressed", String(button.textContent === activeTag)));
    count.textContent = `${games.length}作品のうち ${visible}作品を表示${activeTag === allTag ? "" : ` · ${activeTag}`}`;
    document.getElementById("empty-state").hidden = visible > 0;
    surprise.disabled = visible === 0;
    if (save) {
      const url = new URL(window.location.href);
      search.value.trim() ? url.searchParams.set("q", search.value.trim()) : url.searchParams.delete("q");
      activeTag !== allTag ? url.searchParams.set("tag", activeTag) : url.searchParams.delete("tag");
      // file:// previews can restrict history writes; the catalog still works.
      try { window.history.replaceState(null, "", url); } catch (_) { /* optional enhancement */ }
    }
  }

  function restore() {
    const params = new URL(window.location.href).searchParams;
    search.value = (params.get("q") || "").slice(0, 100);
    activeTag = tags.includes(params.get("tag")) ? params.get("tag") : allTag;
    update(false);
  }
  search.addEventListener("input", () => update(true));
  document.getElementById("reset").addEventListener("click", () => { search.value = ""; activeTag = allTag; update(true); search.focus(); });
  surprise.addEventListener("click", () => {
    const visible = [...cards.values()].filter(card => !card.hidden);
    if (!visible.length) return;
    cards.forEach(card => card.classList.remove("picked"));
    const card = visible[Math.floor(Math.random() * visible.length)];
    card.classList.add("picked"); card.focus({ preventScroll: true });
    card.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" });
    count.textContent = `今日のおすすめは「${card.querySelector("h3").textContent}」。選んで遊んでみましょう。`;
  });
  window.addEventListener("popstate", restore);
  window.addEventListener("pageshow", restore);
  document.getElementById("total-count").textContent = games.length;
  document.getElementById("featured-play").href = games.find(game => game.id === "mofuru-gym").href;
  document.getElementById("discovery").hidden = false;
  surprise.hidden = false;
  restore();
})();
