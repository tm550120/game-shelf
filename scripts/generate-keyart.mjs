#!/usr/bin/env node
/* Key-art trial generator for the shelf redesign.
 *
 * Generates composition variants for each game (6 each for the first two
 * trial games, 4 each for the other six), 1536x1024, medium quality, into
 * tmp/keyart-trial/ (git-ignored). Images that already exist are skipped, and
 * one run refuses to create more than MAX_IMAGES new images.
 * No dependencies: Node.js 22+ built-in fetch only.
 *
 *   node scripts/generate-keyart.mjs --dry-run       # print prompts + cost, no API call, no key needed
 *   OPENAI_API_KEY=... node scripts/generate-keyart.mjs
 *
 * Options:
 *   --dry-run            print the plan and prompts only
 *   --only=<id>[,<id>]   limit to these game ids (see GAMES below)
 *   --variants=<1-6>     variants per game (default: all a game defines)
 *   --force              regenerate images that already exist (costs again)
 *
 * The API key is read from the OPENAI_API_KEY environment variable only. It
 * is never written to disk or printed; only its presence is checked.
 *
 * API facts below were checked against the official docs on 2026-12-25:
 *   https://developers.openai.com/api/docs/guides/image-generation
 *   https://developers.openai.com/api/docs/pricing
 * - POST https://api.openai.com/v1/images/generations, image in data[0].b64_json
 * - model "gpt-image-2.6-flare"; size "1536x1024" is a recommended size
 * - quality: low | medium | high | xhigh | max | auto
 * - output_format: png (default) | jpeg | webp
 * - GPT-Image-2.6, medium, 1536x1024: 1,132 output tokens = $0.03396 per image
 *   (image output $30 / 1M tokens; prompt text is billed on top at $5 / 1M)
 * - The org may need "API Organization Verification" before GPT Image works.
 * Re-check these if this script is run much later than that date.
 */
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ENDPOINT = "https://api.openai.com/v1/images/generations";
const MODEL = "gpt-image-2.6-flare";
const SIZE = "1536x1024";
const QUALITY = "medium";
const USD_PER_IMAGE = 0.03396; // medium, 1536x1024, GPT-Image-2.6 (see header)
const MAX_IMAGES = 24; // hard stop per run, counted on images actually sent (existing files are skipped first)
const REQUEST_TIMEOUT_MS = 180_000; // docs: complex prompts may take up to 2 minutes

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "tmp", "keyart-trial");

/* Shared style block: identical for every game so the set reads as one series.
 * Shelf palette: warm paper #F6F3EA, ink green #203C35, leaf green #4F806B. */
const STYLE = [
  "Original key art illustration for a small handmade browser game collection.",
  "Medium: cut-paper collage combined with flat gouache painting. Rounded, simple geometric shapes; visible but subtle paper grain; shading in only two or three flat tonal steps; no gradients, no glossy 3D rendering, no photorealism, no outlines drawn in thin pen.",
  "Palette: strictly limited. The ground and any empty area are a warm off-white paper tone (#F6F3EA). The darkest tone is a deep ink green (#203C35) used in place of black, with a muted leaf green (#4F806B) as the shared mid tone. Add only the two accent colours named in the subject. The picture must sit comfortably on a light paper-coloured web page next to ink-green text.",
  "Composition: landscape 3:2. One clear main subject in the central 60% of the frame. The outer edges are calm and low in detail so the image can be cropped to a narrower frame, and the lower-left corner stays quiet because a title label will be laid over it later.",
  "Absolutely no text of any kind in the image: no letters, numbers, words, captions, logos, signatures, watermarks, UI elements, or symbols that resemble writing.",
  "The design must be wholly original. Do not imitate or reference any existing game, film, animation, comic, brand, mascot, or named character, and do not imitate the style of any named artist or studio."
].join("\n");

const GAMES = [
  {
    id: "hakobune",
    subject: "Subject: a small, rounded colony ship (an ark) drifting through quiet deep space; somewhere aboard, something is hiding. The mood is calm with a slight unease, never horror: no gore, no monsters shown outright, no frightened faces. Accent colours: oxygen teal (#42C7B5) for lit windows and life, and parasite pink (#E05A82) used very sparingly as the single hint that something is wrong. Space is painted in the deep ink green rather than black, and it must still leave generous paper-toned areas.",
    variants: [
      "The ark seen from outside in three-quarter view, centred, with a ring of tiny paper stars; one window among the teal ones glows pink.",
      "A cutaway cross-section of the ark like a paper dollhouse, showing a few small round rooms with simple faceless paper figures; one figure casts a pink shadow.",
      "View from inside through one large round porthole in the centre: stars and a distant planet outside, and a thin pink tendril shape curling at the edge of the porthole frame.",
      "A circle of five identical simple paper figures seen from above around a round table, centred; one figure's shadow is a different, pink shape.",
      "The ark very small in the centre of a wide, calm field, with one large pale planet behind it as a paper disc; a faint pink dot trails the ship.",
      "A row of rounded sleeping pods arranged in a gentle arc in the centre, all glowing teal except one that glows pink."
    ]
  },
  {
    id: "ponpon-rhythm",
    subject: "Subject: a cheerful, round, original frog keeping a beat at a pond on a soft evening. The mood is bouncy, friendly and musical. Sound is shown only as abstract shapes: rings, dots, arcs and ripples (no musical notation, no notes, no letters). The frog is a simple geometric paper shape with dot eyes and its own design, not a known mascot. Accent colours: fresh yellow-green (#B7D84B) for the frog and bounce shapes, and a soft dusk navy (#2B3A67) used in small areas only, so the image stays bright overall.",
    variants: [
      "The frog mid-jump in the centre above a lily pad, with concentric ripple rings spreading on the water below it.",
      "The frog sitting on a lily pad in the centre, tapping it like a drum, with a rising arc of round dots of different sizes bouncing away from the pad.",
      "Three lily pads in a row like stepping stones across the centre; the frog lands on the middle one and each pad sends up a ring.",
      "Close view of the frog's round face and puffed throat in the centre, with soft arcs radiating outward like sound.",
      "Seen from directly above: the frog small in the centre of the pond, surrounded by evenly spaced concentric ripple rings like a target, a few pads scattered around the outside.",
      "The frog and two smaller frogs in a loose triangle in the centre, each on its own pad, with dotted arcs linking them like a passed rhythm, under a pale paper moon."
    ]
  },
  /* The six games below have 4 variants each. Lessons from the first trial:
   * keep the paper ground large and bright, show what you do in the game at a
   * glance, and add nothing beyond the two named accents. Subjects describe
   * the play mechanic in generic terms only. */
  {
    id: "dice-dungeon",
    subject: "Subject: a tabletop adventure where dice unfold into paths. A plain paper die opens out flat into a cross-shaped net of six squares, and the unfolded squares become a walkway of tiles on the table; small, round, friendly paper creatures of an invented design stand on the walkway. The mood is a playful board game, bright and light, never a dark dungeon. Die faces carry only a few plain round dots or are blank. Accent colours: soft violet (#8E6BB0) for dice and tiles, and warm gold (#D9A93F) in small touches. Most of the picture stays the open paper ground.",
    variants: [
      "One large die in the centre, half unfolded, its faces opening out onto a short walkway of square tiles; one small round creature steps onto the first tile.",
      "Seen from above at a gentle angle: two short walkways of square tiles growing toward each other from the left and the right and almost meeting in the centre, one small creature on each, one walkway violet and the other gold.",
      "Three dice tumbling in a loose arc across the centre as if just rolled; the last one has landed and is unfolding into a cross of tiles.",
      "A cross-shaped net of six square tiles lying flat in the centre like a tiny island, a small round creature standing on the middle tile, and two closed dice resting beside it."
    ]
  },
  {
    id: "himitsu-no-hana",
    subject: "Subject: a small, gentle riddle story about a secret flower: three little mysteries lead to one last door, and behind it a single flower is waiting. The mood is quiet, curious and warm, like a picture book, with nothing scary. Clues are shown only as plain shapes such as dots, threads and buds, never as writing. Accent colours: rose pink (#D9798F) for the flower, and honey gold (#E0B04E) for light and small clues. Most of the picture stays the open paper ground.",
    variants: [
      "A small arched paper door standing in the centre, slightly ajar, with soft gold light spilling from the gap and a single rose-pink flower just visible through it.",
      "One large open flower in the centre with three small closed buds around it, each bud joined to the flower by a thin gold thread.",
      "A small, round, invented woodland animal seen from behind in the centre, holding a little gold lantern and looking up at one tall rose-pink flower.",
      "One large flower seen from the front in the centre, its petals made of overlapping cut paper, with a tiny arched door set into its heart and three gold dots floating around it."
    ]
  },
  {
    id: "kadotori",
    subject: "Subject: an abstract territory puzzle played on a square-grid board. Flat paper pieces, each made of a few joined squares in a different simple shape, are laid on the grid so that pieces of the same colour touch each other only corner to corner and never along an edge, spreading across the board in diagonal chains. The mood is calm, tidy and thoughtful. Accent colours: warm orange (#DD8A52) for one player's pieces and slate blue (#6E8FA6) for the other's. The board itself is the paper tone with faint leaf-green grid lines, and most of the picture stays light.",
    variants: [
      "The board seen straight from above and turned slightly, centred: a chain of orange pieces spreading from one corner and a chain of blue pieces from the opposite corner, about to meet in the middle.",
      "A close, angled view of thick paper pieces on the grid: two orange pieces meet at a single corner point in the centre of the picture, with one blue piece lying alongside.",
      "One orange piece hovering just above the centre of the board and casting a soft shadow, about to be set down corner to corner with the orange pieces already placed.",
      "No board at all: a handful of orange and blue pieces lying on the paper ground, forming one loose diagonal chain from the upper left through the centre to the lower right, each touching the next only at a corner."
    ]
  },
  {
    id: "trigger-tactics",
    subject: "Subject: a turn-based squad tactics board game shown as a tabletop miniature. A square-grid board with a few low paper blocks as obstacles, two teams of simple rounded pawn tokens, and three small flag posts marking points to capture; the tiles around each team take on that team's colour as claimed ground. The pawns are plain game pieces: no faces, no bodies, no uniforms, no weapons, no vehicles. The mood is clear, thoughtful and orderly, like a strategy puzzle, with no violence. Accent colours: clear blue (#4E7FB8) for one team and warm amber (#E39A45) for the other. Unclaimed tiles are the paper tone, and most of the picture stays light.",
    variants: [
      "The whole board in a three-quarter view from above, centred: blue tiles spreading from one side and amber tiles from the other, with the middle flag post still standing on unclaimed paper-coloured tiles.",
      "A close view of one flag post on a tile in the centre, with one blue pawn and one amber pawn approaching it from opposite sides and the tiles behind each tinted in its colour.",
      "Seen from directly above: the board as a neat grid with three flag posts in a row across the middle, a few blue pawns in a loose formation on one side, and thin dotted arcs showing the moves they plan.",
      "Six pawns of clearly different silhouettes (tall, short, wide, slim, round, pointed) standing in a row across the centre on a strip of tiles like a team line-up, three blue and three amber, with one small flag post behind them."
    ]
  },
  {
    id: "gold-wing",
    subject: "Subject: a tiny toy propeller aeroplane, round and stubby like a wind-up toy, playing a game of aerial tag. The plane is an invented shape of its own, not modelled on any real or fictional aircraft, with no insignia, markings, pilot, weapons, bullets or explosions. Flight is shown with dotted trails, loops and small paper clouds. The mood is bright, breezy and playful. Accent colours: sky blue (#6DB7E3) for patches of sky and one plane, and coral red (#E2664A) for the main plane. The sky is mostly the open paper ground.",
    variants: [
      "One toy plane banking in the centre with a single looping dotted trail behind it and two small paper clouds.",
      "Two toy planes, one coral and one blue, chasing each other round in the centre so that their dotted trails form a ring.",
      "The toy plane flying low across a bedroom floor as if it were a landscape, passing between a small stack of toy building blocks and a ball, both simple paper shapes.",
      "The toy plane flying through a simple paper canyon with low, pale, rounded rock walls on either side, heading toward a small floating ring."
    ]
  },
  {
    id: "mofuru-gym",
    subject: "Subject: a small, friendly island being settled in a board game. Pale road pieces link a few little huts with flags; there are clumps of round trees and small piles of logs and stones; and a round, fluffy creature with two small ears lives there. The creature is a simple geometric paper shape with dot eyes and a design of its own, not a known mascot or monster. The island is divided into soft square plots, never hexagonal tiles. The sea is only suggested by a few leaf-green wave strokes on the paper ground. The mood is sunny and cosy. Accent colours: terracotta (#DF8358) for hut roofs, and sunny yellow (#EDB94E) for flags and small highlights.",
    variants: [
      "The whole island as a small rounded slab seen in a three-quarter view from above, centred, with one road winding across it to a hut with a flag and the fluffy creature standing beside the hut.",
      "A close view of the fluffy creature in the centre beside one small hut with a terracotta roof and a yellow flag, with a short road leading away behind them.",
      "Seen from directly above like a game board: square plots, road pieces joining three huts in a triangle, small piles of logs and stones on some plots, and the creature in the middle.",
      "Two fluffy creatures of the same kind, one small and one larger, standing together on a low hill in the centre of the island, with a flagged hut and a few trees behind them."
    ]
  }
];

function parseArgs(argv) {
  const options = { dryRun: false, force: false, only: null, variants: 6 };
  for (const arg of argv) {
    if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--force") options.force = true;
    else if (arg.startsWith("--only=")) options.only = arg.slice(7).split(",").filter(Boolean);
    else if (arg.startsWith("--variants=")) options.variants = Number(arg.slice(11));
    else throw new Error(`Unknown option: ${arg}`);
  }
  if (!Number.isInteger(options.variants) || options.variants < 1 || options.variants > 6) throw new Error("--variants must be an integer from 1 to 6");
  if (options.only) for (const id of options.only) if (!GAMES.some(game => game.id === id)) throw new Error(`Unknown game id: ${id}`);
  return options;
}

function buildJobs(options) {
  const jobs = [];
  for (const game of GAMES) {
    if (options.only && !options.only.includes(game.id)) continue;
    game.variants.slice(0, options.variants).forEach((variant, index) => {
      const name = `${game.id}-v${index + 1}`;
      jobs.push({
        game: game.id, name,
        file: path.join(outDir, game.id, `${name}.png`),
        prompt: `${STYLE}\n\n${game.subject}\n\nThis variant: ${variant}`
      });
    });
  }
  return jobs;
}

async function exists(file) { try { await access(file); return true; } catch { return false; } }

async function generate(job, apiKey) {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODEL, prompt: job.prompt, size: SIZE, quality: QUALITY, n: 1, output_format: "png" }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  const requestId = response.headers.get("x-request-id");
  const text = await response.text();
  let body; try { body = JSON.parse(text); } catch { body = null; }
  if (!response.ok) {
    // Only the API's own error message is shown; request headers are never logged.
    const message = body?.error?.message || text.slice(0, 300);
    const error = new Error(`HTTP ${response.status}${requestId ? ` (request ${requestId})` : ""}: ${message}`);
    error.status = response.status;
    throw error;
  }
  const b64 = body?.data?.[0]?.b64_json;
  if (!b64) throw new Error(`No image data in the response${requestId ? ` (request ${requestId})` : ""}`);
  return { bytes: Buffer.from(b64, "base64"), usage: body.usage ?? null, requestId };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const jobs = buildJobs(options);
  const relative = file => path.relative(root, file);

  const pending = [];
  for (const job of jobs) {
    if (!options.force && await exists(job.file)) console.log(`skip   ${relative(job.file)} (exists; use --force to redo)`);
    else pending.push(job);
  }
  // The limit applies to dry runs too, so a plan that prints is a plan that would run.
  if (pending.length > MAX_IMAGES) throw new Error(`Refusing to generate ${pending.length} images in one run (limit ${MAX_IMAGES}). Narrow it with --only or --variants.`);
  console.log(`model ${MODEL} / ${SIZE} / quality ${QUALITY}`);
  console.log(`to generate: ${pending.length} image(s), about $${(pending.length * USD_PER_IMAGE).toFixed(2)} plus a few cents of prompt text at most`);

  if (options.dryRun) {
    for (const job of pending) console.log(`\n--- ${relative(job.file)}\n${job.prompt}`);
    console.log("\nDry run: nothing was sent.");
    return;
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set. Pass it through the environment for this command only.");

  const results = [];
  let failed = 0;
  for (const job of pending) {
    process.stdout.write(`create ${relative(job.file)} ... `);
    try {
      const { bytes, usage, requestId } = await generate(job, apiKey);
      await mkdir(path.dirname(job.file), { recursive: true });
      await writeFile(job.file, bytes);
      results.push({ name: job.name, game: job.game, file: relative(job.file), prompt: job.prompt, usage, requestId });
      console.log(`ok (${Math.round(bytes.length / 1024)} KB)`);
    } catch (error) {
      failed++;
      console.log("failed");
      console.error(`  ${error.message}`);
      // Auth, permission and verification problems will not fix themselves: stop spending time.
      if (error.status === 401 || error.status === 403) { console.error("  Stopping: check the key, its project permissions, and organization verification."); break; }
      // Rate or quota limits: stop rather than hammer the API with the rest of the queue.
      if (error.status === 429) { console.error("  Stopping: rate or quota limit. Run again later; finished images are skipped."); break; }
    }
  }
  if (results.length) {
    await mkdir(outDir, { recursive: true });
    const manifest = path.join(outDir, `manifest-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    await writeFile(manifest, JSON.stringify({ model: MODEL, size: SIZE, quality: QUALITY, images: results }, null, 2));
    console.log(`manifest ${relative(manifest)}`);
  }
  console.log(`done: ${results.length} created, ${failed} failed, output in ${relative(outDir)}/`);
  if (failed) process.exitCode = 1;
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
