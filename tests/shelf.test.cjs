const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { games, allTag } = require('../assets/catalog.js');
const root = path.resolve(__dirname, '..');

// A deliberately small DOM contract harness. Real rendering/navigation is
// separately covered by browser.cjs; these tests require only Node.js.
class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.attributes = {};
    this.dataset = {}; this.events = {}; this.hidden = false; this.value = '';
    this.textContent = ''; this.classes = new Set();
    this.classList = { add: n => this.classes.add(n), remove: n => this.classes.delete(n), contains: n => this.classes.has(n) };
  }
  append(...nodes) { this.children.push(...nodes); }
  setAttribute(k, v) { this.attributes[k] = v; }
  getAttribute(k) { return this.attributes[k] ?? null; }
  removeAttribute(k) { delete this.attributes[k]; delete this[k]; }
  appendChild(node) { this.children.push(node); return node; }
  addEventListener(name, handler) { this.events[name] = handler; }
  querySelector(tag) { return this.children.find(c => c.tagName === tag.toUpperCase()) || this.children.map(c => c.querySelector(tag)).find(Boolean); }
  focus() { this.focused = true; }
  scrollIntoView(options) { this.scrolled = options; }
}
function setup(query = '', { denyHistory = false, catalogGames = games } = {}) {
  const ids = ['shelf', 'filters', 'search', 'result-count', 'surprise', 'empty-state', 'reset', 'total-count', 'featured-play', 'discovery'];
  const nodes = Object.fromEntries(ids.map(id => [id, new Element(id === 'search' ? 'input' : 'div')]));
  const docEvents = {}, windowEvents = {};
  const location = { href: 'https://tm550120.github.io/game-shelf/' + query };
  const document = { getElementById: id => nodes[id], createElement: tag => new Element(tag), addEventListener: (name, fn) => docEvents[name] = fn };
  const window = { GameShelfCatalog: { games: catalogGames, allTag }, location, history: { replaceState: (_, __, url) => { if (denyHistory) throw new Error('restricted'); location.href = String(url); } }, addEventListener: (name, fn) => windowEvents[name] = fn, matchMedia: () => ({ matches: true }) };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/shelf.js'), 'utf8'), { document, window, URL });
  const filter = tag => nodes.filters.children.find(n => n.textContent === tag).events.click();
  const search = value => { nodes.search.value = value; nodes.search.events.input(); };
  const visible = () => nodes.shelf.children.filter(n => !n.hidden);
  return { nodes, window, windowEvents, docEvents, filter, search, visible };
}

test('catalog has eight unique games and valid local entry points and covers', () => {
  assert.equal(games.length, 8); assert.equal(new Set(games.map(g => g.id)).size, games.length);
  for (const g of games) {
    assert.ok(g.title && g.description && g.tags.length && g.players);
    assert.ok(fs.existsSync(path.join(root, g.cover)));
    assert.ok(g.keyart && g.keyart.src && g.keyart.large, `${g.id} has key art`);
    for (const file of [g.keyart.src, g.keyart.large].filter(Boolean)) { assert.match(file, /^assets\/art\/[a-z0-9-]+\.webp$/); assert.ok(fs.existsSync(path.join(root, file))); }
    if (!g.external) { assert.match(g.href, /^games\/[a-z-]+\/$/); assert.ok(fs.existsSync(path.join(root, g.href, 'index.html'))); }
    else assert.equal(new URL(g.href).protocol, 'https:');
  }
  assert.ok(Object.isFrozen(games)); assert.ok(games.every(Object.isFrozen));
});
test('Mofuru uses the user-confirmed canonical URL, never the copied game', () => {
  const g = games.find(g => g.id === 'mofuru-gym');
  assert.equal(g.href, 'https://tm550120.github.io/mofuru-gym/index.html');
  assert.equal(g.repository, 'https://github.com/tm550120/mofuru-gym');
  assert.ok(g.external);
});
test('initial shelf renders eight semantic links and live result count', () => {
  const t = setup(); assert.equal(t.visible().length, 8);
  assert.ok(t.visible().every(n => n.tagName === 'A' && n.href && n.attributes['aria-labelledby']));
  assert.match(t.nodes['result-count'].textContent, /8作品のうち 8作品/);
  assert.equal(t.nodes.discovery.hidden, false);
  assert.equal(t.nodes['featured-play'].href, games.find(g => g.external).href);
});
test('genre filters show matching games and exactly one pressed button', () => {
  const t = setup(); t.filter('パズル');
  assert.deepEqual(t.visible().map(n => n.dataset.game), ['kadotori', 'himitsu-no-hana']);
  assert.equal(t.nodes.filters.children.filter(n => n.attributes['aria-pressed'] === 'true').length, 1);
  assert.equal(new URL(t.window.location.href).searchParams.get('tag'), 'パズル');
});
test('search normalizes fullwidth characters, whitespace, and case', () => {
  const t = setup(); t.search('  ＤＩＣＥ  ');
  assert.deepEqual(t.visible().map(n => n.dataset.game), ['dice-dungeon']);
});
test('genre and search are combined', () => {
  const t = setup(); t.filter('パズル'); t.search('CPU');
  assert.deepEqual(t.visible().map(n => n.dataset.game), ['kadotori']);
});
test('empty results show recovery, disable random, and reset restores focus', () => {
  const t = setup(); t.search('no such game');
  assert.equal(t.visible().length, 0); assert.equal(t.nodes['empty-state'].hidden, false); assert.equal(t.nodes.surprise.disabled, true);
  t.nodes.surprise.events.click(); // Defensive even if invoked programmatically.
  t.nodes.reset.events.click();
  assert.equal(t.visible().length, 8); assert.equal(t.nodes.search.focused, true); assert.equal(t.nodes['empty-state'].hidden, true);
  assert.equal(new URL(t.window.location.href).search, '');
});
test('URL state restores filters and caps untrusted input', () => {
  const t = setup('?tag=' + encodeURIComponent('パズル') + '&q=カド');
  assert.deepEqual(t.visible().map(n => n.dataset.game), ['kadotori']);
  const bad = setup('?tag=unknown&q=' + 'a'.repeat(400));
  assert.equal(bad.nodes.search.value.length, 100);
  assert.equal(bad.nodes.filters.children[0].attributes['aria-pressed'], 'true');
});
test('Back/Forward and bfcache restore URL state', () => {
  const t = setup(); t.window.location.href += '?tag=' + encodeURIComponent('リズム');
  t.windowEvents.popstate(); assert.deepEqual(t.visible().map(n => n.dataset.game), ['ponpon-rhythm']);
  t.window.location.href = 'https://tm550120.github.io/game-shelf/'; t.windowEvents.pageshow(); assert.equal(t.visible().length, 8);
});
test('random choice only selects a visible card and keeps one highlight', () => {
  const t = setup(); t.filter('パズル');
  for (let i = 0; i < 10; i++) t.nodes.surprise.events.click();
  const picked = t.nodes.shelf.children.filter(n => n.classList.contains('picked'));
  assert.equal(picked.length, 1); assert.equal(picked[0].hidden, false); assert.ok(picked[0].focused);
  assert.equal(picked[0].scrolled.behavior, 'instant');
});
test('search has a visible-focus wrapper and accessible label, with no character shortcut', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /<label[^>]*for="search">ゲームを検索<\/label>/);
  const css = fs.readFileSync(path.join(root, 'assets/shelf.css'), 'utf8');
  assert.match(css, /\.search-field:focus-within/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'assets/shelf.js'), 'utf8'), /addEventListener\("keydown"/);
});
test('blocked history writes do not break filtering', () => {
  const t = setup('', { denyHistory: true }); t.filter('謎解き'); assert.equal(t.visible().length, 1);
});
test('query text cannot inject HTML', () => {
  const t = setup(); t.search('<img src=x onerror=alert(1)>'); assert.equal(t.visible().length, 0);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'assets/shelf.js'), 'utf8'), /innerHTML/);
});
test('legacy redirect preserves room query and hash, uses replace, ignores redirect targets', () => {
  let replaced; const anchor = {};
  const window = { GameShelfCatalog: { games }, location: { search: '?room=test-room&redirect=https://evil.invalid', hash: '#title', replace: url => replaced = url } };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/redirect.js'), 'utf8'), { window, URL, document: { getElementById: () => anchor } });
  assert.equal(new URL(replaced).origin, 'https://tm550120.github.io');
  assert.equal(new URL(replaced).pathname, '/mofuru-gym/index.html');
  assert.equal(new URL(replaced).searchParams.get('room'), 'test-room'); assert.equal(new URL(replaced).hash, '#title');
  assert.equal(anchor.href, replaced);
});
test('no-JS fallback includes all games and exact canonical link', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const fallback = html.match(/<noscript>([\s\S]*?)<\/noscript>/)[1];
  for (const game of games) assert.ok(fallback.includes(`href="${game.href}"`));
  const legacy = fs.readFileSync(path.join(root, 'games/mofuru-gym/index.html'), 'utf8');
  assert.ok(legacy.includes(`href="${games.find(g => g.external).href}"`));
  assert.match(legacy, /href="\.\.\/\.\.\/"/);
});

const findAll = (node, test, found = []) => { if (test(node)) found.push(node); node.children.forEach(c => findAll(c, test, found)); return found; };
test('poster cards use the SVG cover, and key art when a game has it, with SVG fallback', () => {
  const withArt = { ...games[0], id: 'art-game', keyart: { src: 'assets/art/art-game-768.webp', large: 'assets/art/art-game-1536.webp' } };
  const small = { ...games[1], id: 'small-art', keyart: { src: 'assets/art/small-art-768.webp' } };
  const { keyart: _unused, ...plain } = games[2]; // every real game has key art now; keep the SVG-only path covered
  const t = setup('', { catalogGames: [withArt, small, plain, games.find(g => g.external)] });
  const [art, smallArt, svg] = t.nodes.shelf.children.map(card => findAll(card, n => n.tagName === 'IMG')[0]);
  assert.equal(art.src, withArt.keyart.src);
  assert.equal(art.srcset, 'assets/art/art-game-768.webp 768w, assets/art/art-game-1536.webp 1536w');
  assert.ok(art.sizes); assert.ok(art.classList.contains('cover-art-key'));
  assert.equal(smallArt.src, small.keyart.src); assert.equal(smallArt.srcset, undefined);
  assert.equal(svg.src, plain.cover); assert.equal(svg.classList.contains('cover-art-key'), false);
  for (const img of [art, smallArt, svg]) { assert.equal(img.alt, ''); assert.equal(img.loading, 'lazy'); }
  art.events.error();
  assert.equal(art.src, withArt.cover); assert.equal(art.srcset, undefined); assert.equal(art.classList.contains('cover-art-key'), false);
});
test('each card keeps one heading, description, players, tags and a play label', () => {
  const t = setup(); const card = t.nodes.shelf.children.find(n => n.dataset.game === 'dice-dungeon');
  const text = findAll(card, n => n.children.length === 0).map(n => n.textContent);
  const game = games.find(g => g.id === 'dice-dungeon');
  for (const expected of [game.title, game.subtitle, game.description, game.players, ...game.tags, 'あそぶ →']) assert.ok(text.includes(expected), expected);
  assert.equal(findAll(card, n => n.tagName === 'H3').length, 1);
  assert.equal(card.attributes['aria-labelledby'], 'title-dice-dungeon action-dice-dungeon');
});
test('shared game header inserts one namespaced back link before its script tag', () => {
  const inserted = []; const parent = { insertBefore: (node, ref) => inserted.push([node, ref]) };
  const script = { src: 'https://tm550120.github.io/game-shelf/assets/game-header.js', getAttribute: k => k === 'data-gs-title' ? 'ダイス・ダンジョン' : null, parentNode: parent };
  const document = { currentScript: script, title: 'fallback', querySelector: () => inserted.length ? inserted[0][0] : null, createElement: tag => new Element(tag) };
  const source = fs.readFileSync(path.join(root, 'assets/game-header.js'), 'utf8');
  vm.runInNewContext(source, { document, URL }); vm.runInNewContext(source, { document, URL });
  assert.equal(inserted.length, 1); const [bar, ref] = inserted[0];
  assert.equal(ref, script); assert.equal(bar.tagName, 'NAV'); assert.equal(bar.className, 'gs-bar'); assert.ok(bar.attributes['aria-label']);
  const back = bar.children[0];
  assert.equal(back.tagName, 'A'); assert.equal(back.href, 'https://tm550120.github.io/game-shelf/');
  assert.equal(back.children[1].textContent, 'ゲーム棚へ戻る'); assert.equal(bar.children[1].textContent, 'ダイス・ダンジョン');
  assert.doesNotMatch(source, /innerHTML/);
  const css = fs.readFileSync(path.join(root, 'assets/game-header.css'), 'utf8');
  for (const selector of css.replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{}]+(?=\{)/g)) if (!selector.trim().startsWith('@')) assert.match(selector.trim(), /^\.gs-bar/, selector);
});
test('every local game loads the shared header with its catalog title', () => {
  const link = '<link rel="stylesheet" href="../../assets/game-header.css">';
  const local = games.filter(g => !g.external).map(g => g.id);
  assert.deepEqual(local.sort(), fs.readdirSync(path.join(root, 'games')).filter(id => id !== 'mofuru-gym').sort());
  for (const game of games.filter(g => !g.external)) {
    const html = fs.readFileSync(path.join(root, 'games', game.id, 'index.html'), 'utf8');
    assert.equal(html.split(link).length - 1, 1, game.id); assert.ok(html.indexOf(link) < html.indexOf('</head>'), game.id);
    const tag = `<script src="../../assets/game-header.js" data-gs-title="${game.title}"${game.id === 'gold-wing' ? ' data-gs-float' : ''}></script>`;
    assert.equal(html.split('assets/game-header.js').length - 1, 1, game.id);
    // In-flow bar: first thing in <body>. gold-wing is all fixed full-screen layers,
    // so its bar floats and follows the game's own title/menu-only back link.
    if (game.id === 'gold-wing') {
      assert.ok(html.includes(`<a class="backlink" id="backlink" href="../../">← ゲーム棚</a>\n${tag}`), game.id);
      assert.ok(html.includes('.backlink[hidden] + .gs-bar{display:none}'), game.id);
    } else assert.match(html, new RegExp(`<body>\\s*${tag.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}`), game.id);
  }
  // The legacy Mofuru page only forwards to the canonical release, so it gets no bar.
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'games/mofuru-gym/index.html'), 'utf8'), /game-header/);
});
test('shared game header floats only when the script tag asks for it', () => {
  const source = fs.readFileSync(path.join(root, 'assets/game-header.js'), 'utf8');
  const run = attrs => { const inserted = []; const script = { src: 'https://example.test/shelf/assets/game-header.js', getAttribute: k => k in attrs ? attrs[k] : null, parentNode: { insertBefore: node => inserted.push(node) } };
    vm.runInNewContext(source, { document: { currentScript: script, title: 't', querySelector: () => null, createElement: tag => new Element(tag) }, URL }); return inserted[0].className; };
  assert.equal(run({}), 'gs-bar'); assert.equal(run({ 'data-gs-float': '' }), 'gs-bar gs-bar--float');
  assert.match(fs.readFileSync(path.join(root, 'assets/game-header.css'), 'utf8'), /\.gs-bar\.gs-bar--float \{ position: fixed; top: 0; left: 0;/);
});
test('key art script plans the 24 new images offline, caps one run at 24, and never prints the key', () => {
  const { spawnSync } = require('node:child_process');
  const script = path.join(root, 'scripts/generate-keyart.mjs');
  const env = { ...process.env, OPENAI_API_KEY: 'sk-test-must-not-appear' };
  const added = ['dice-dungeon', 'himitsu-no-hana', 'kadotori', 'trigger-tactics', 'gold-wing', 'mofuru-gym'];
  const run = spawnSync(process.execPath, [script, '--dry-run', '--force', `--only=${added.join(',')}`], { encoding: 'utf8', env });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /to generate: 24 image/); assert.match(run.stdout, /1536x1024 \/ quality medium/);
  assert.equal(run.stdout.match(/^--- /gm).length, 24);
  for (const id of added) { assert.match(run.stdout, new RegExp(`${id}-v4\\.png`)); assert.doesNotMatch(run.stdout, new RegExp(`${id}-v5\\.png`)); }
  const trial = spawnSync(process.execPath, [script, '--dry-run', '--force', '--only=hakobune,ponpon-rhythm'], { encoding: 'utf8', env });
  assert.equal(trial.status, 0, trial.stderr); assert.equal(trial.stdout.match(/^--- /gm).length, 12);
  assert.match(trial.stdout, /hakobune-v6\.png/); assert.match(trial.stdout, /ponpon-rhythm-v6\.png/);
  // Every game shares one style block, so the set reads as a series.
  const style = trial.stdout.match(/^Original key art[\s\S]*?named artist or studio\.$/m)[0];
  assert.equal((run.stdout + trial.stdout).split(style).length - 1, 36);
  // All 36 at once is over the per-run cap, even as a dry run.
  const all = spawnSync(process.execPath, [script, '--dry-run', '--force'], { encoding: 'utf8', env });
  assert.equal(all.status, 1); assert.match(all.stderr, /Refusing to generate 36 images in one run \(limit 24\)/);
  assert.doesNotMatch(run.stdout + run.stderr + trial.stdout + all.stdout + all.stderr, /sk-test-must-not-appear/);
  const missing = spawnSync(process.execPath, [script, '--only=hakobune', '--variants=1', '--force'], { encoding: 'utf8', env: { ...process.env, OPENAI_API_KEY: '' } });
  assert.equal(missing.status, 1); assert.match(missing.stderr, /OPENAI_API_KEY is not set/);
  assert.match(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), /^tmp\/$/m);
});
test('PICK UP shows the Mofuru key art from files that exist', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const img = html.match(/<img class="featured-art[^>]*>/)[0];
  const g = games.find(g => g.id === 'mofuru-gym');
  assert.match(img, new RegExp(`src="${g.keyart.src}"`));
  assert.match(img, new RegExp(`srcset="${g.keyart.src} 768w, ${g.keyart.large} 1536w"`));
  for (const file of img.match(/assets\/art\/[a-z0-9-]+\.webp/g)) assert.ok(fs.existsSync(path.join(root, file)), file);
});
