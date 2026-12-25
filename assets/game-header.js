/* Shared game header. Put this as the first thing in a game's <body>:
 *
 *   <link rel="stylesheet" href="../../assets/game-header.css">   (in <head>)
 *   <script src="../../assets/game-header.js" data-gs-title="作品名"></script>
 *
 * It runs synchronously and inserts the bar where the script tag is, so the
 * page does not jump after load. The shelf URL is derived from this script's
 * own location (assets/ sits next to the shelf's index.html).
 */
(function () {
  "use strict";
  var script = document.currentScript;
  if (!script || document.querySelector(".gs-bar")) return;
  var shelf;
  try { shelf = new URL("../", script.src).href; } catch (_) { shelf = "../../"; }
  var title = script.getAttribute("data-gs-title") || document.title || "";

  var bar = document.createElement("nav");
  // data-gs-float: for games made of full-screen fixed layers. The bar is then
  // fixed to the top edge instead of taking 36px of flow; the game decides when
  // to show it (see gold-wing).
  bar.className = script.getAttribute("data-gs-float") !== null ? "gs-bar gs-bar--float" : "gs-bar";
  bar.setAttribute("aria-label", "ゲーム棚");
  var back = document.createElement("a");
  back.className = "gs-bar__back";
  back.href = shelf;
  var arrow = document.createElement("span");
  arrow.className = "gs-bar__arrow";
  arrow.setAttribute("aria-hidden", "true");
  arrow.textContent = "←";
  var label = document.createElement("span");
  label.textContent = "ゲーム棚へ戻る";
  back.appendChild(arrow); back.appendChild(label);
  var name = document.createElement("span");
  name.className = "gs-bar__title";
  name.textContent = title;
  bar.appendChild(back); bar.appendChild(name);
  script.parentNode.insertBefore(bar, script);
})();
