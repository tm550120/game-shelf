/* Game metadata lives here. External games point at their own deployed site.
 *
 * Poster art:
 *   cover  (required) SVG poster, drawn whole on the card's tone colour.
 *   keyart (optional) raster key art that replaces the SVG when present:
 *            keyart: { src: "assets/art/<id>-768.webp", large: "assets/art/<id>-1536.webp" }
 *          Both are 3:2 (1536x1024 scaled down). `large` may be omitted.
 *          Games with and without keyart can be mixed; if the file fails to
 *          load, the card falls back to `cover`.
 */
(function (root) {
  "use strict";
  const games = [
    { id: "trigger-tactics", title: "陣取りトリガー戦", subtitle: "TRIGGER TACTICS", description: "6つの兵種を編成して、中継点を奪い合う。先の一手が勝負を決めるターン制タクティクス。", players: "1人", tags: ["戦略"], href: "games/trigger-tactics/", cover: "assets/covers/trigger-tactics.svg", keyart: { src: "assets/art/trigger-tactics-768.webp", large: "assets/art/trigger-tactics-1536.webp" }, tone: "blue" },
    { id: "dice-dungeon", title: "ダイス・ダンジョン", subtitle: "DICE DUNGEON", description: "ダイスを展開して道をつくり、モンスターを召喚。相手のマスターを3回攻撃すれば勝ち。", players: "1〜2人", tags: ["戦略", "対戦"], href: "games/dice-dungeon/", cover: "assets/covers/dice-dungeon.svg", keyart: { src: "assets/art/dice-dungeon-768.webp", large: "assets/art/dice-dungeon-1536.webp" }, tone: "purple" },
    { id: "kadotori", title: "カドトリ", subtitle: "KADOTORI", description: "ピースを角だけでつなげて陣地を広げよう。CPUとじっくり遊べる陣取りパズル。", players: "1人", tags: ["戦略", "パズル"], href: "games/kadotori/", cover: "assets/covers/kadotori.svg", keyart: { src: "assets/art/kadotori-768.webp", large: "assets/art/kadotori-1536.webp" }, tone: "orange" },
    { id: "mofuru-gym", title: "開拓の島 モフルジム", subtitle: "MOFURU GYM", description: "資源を集めて道とジムを建て、モフルを進化。CPU戦やオンライン対戦で島を開拓しよう。", players: "1人／オンライン2〜3人", tags: ["戦略", "ボードゲーム", "対戦"], href: "https://tm550120.github.io/mofuru-gym/index.html", repository: "https://github.com/tm550120/mofuru-gym", cover: "assets/covers/mofuru-gym.svg", keyart: { src: "assets/art/mofuru-gym-768.webp", large: "assets/art/mofuru-gym-1536.webp" }, tone: "green", external: true },
    { id: "hakobune", title: "方舟の寄生体", subtitle: "THE ARK", description: "移民船に紛れた寄生体を見つけ出せ。スマホ1台を回して遊ぶ、正体隠匿ゲーム。", players: "みんなで", tags: ["パーティー"], href: "games/hakobune/", cover: "assets/covers/hakobune.svg", keyart: { src: "assets/art/hakobune-768.webp", large: "assets/art/hakobune-1536.webp" }, tone: "space" },
    { id: "ponpon-rhythm", title: "ぽんぽんリズム", subtitle: "PONPON RHYTHM", description: "カエルのリズムをまねして、タイミングよくタップ。音を出して楽しむリズムゲーム。", players: "1人", tags: ["リズム"], href: "games/ponpon-rhythm/", cover: "assets/covers/ponpon-rhythm.svg", keyart: { src: "assets/art/ponpon-rhythm-768.webp", large: "assets/art/ponpon-rhythm-1536.webp" }, tone: "lime", note: "音あり推奨" },
    { id: "himitsu-no-hana", title: "ひみつの花の謎", subtitle: "THE SECRET FLOWER", description: "3つの謎を解くと、最後の扉がひらく。ひらめきを頼りに進む、小さな謎解きの物語。", players: "1人", tags: ["謎解き", "パズル"], href: "games/himitsu-no-hana/", cover: "assets/covers/himitsu-no-hana.svg", keyart: { src: "assets/art/himitsu-no-hana-768.webp", large: "assets/art/himitsu-no-hana-1536.webp" }, tone: "rose" },
    { id: "gold-wing", title: "ゴールドウィング", subtitle: "GOLD WING", description: "ちびっこ戦闘機で空中戦！マウスで操縦、アイテムを拾ってCOM機を撃ち落とせ。キャニオンや子供部屋を飛ぶ3Dフライトシューティング。", players: "1人", tags: ["シューティング", "アクション"], href: "games/gold-wing/", cover: "assets/covers/gold-wing.svg", keyart: { src: "assets/art/gold-wing-768.webp", large: "assets/art/gold-wing-1536.webp" }, tone: "sky", note: "マウス推奨" }
  ];
  games.forEach(game => { Object.freeze(game.tags); Object.freeze(game); });
  const catalog = Object.freeze({ games: Object.freeze(games), allTag: "すべて" });
  if (typeof module !== "undefined" && module.exports) module.exports = catalog;
  else root.GameShelfCatalog = catalog;
})(globalThis);
