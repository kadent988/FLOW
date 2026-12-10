# Menu covers: workflow

Status: **Proposed** (2026-12-07). The owner asked for a workflow for six hand-drawn stage covers on the main
menu. Nothing here is Confirmed except: covers should look hand-drawn, one per stage, at the bar of the
owner's reference set (Duelyst menu, inked skull-and-flowers, Guinness gull poster, Zoo Praha matchbox,
Player's cigarette card).

**Confirmed (owner 2026-12-07): flat vintage print.**
Open: who makes the finals (artist, owner, AI-assisted); covers in place of the menu columns or inside them.

## Where we are

- Phases 1–3 drafted by Claude: style sheet and briefs below, thumbnails in `covers/`.
- Look at them: `node Documents/design/covers/serve.mjs`, then http://localhost:5180 (the board shows the
  set, a greyscale row and a 120 px row). Regenerate after edits: `node Documents/design/covers/make-thumbs.mjs`.
- The thumbnails are composition and colour guides drawn in code, **not final art**. Next gate: the owner
  picks or changes each concept, then Phase 4 (ORIGIN pilot) by the chosen route.

---

## The pipeline at a glance

| # | Phase | Output | Who | Gate |
|---|---|---|---|---|
| 0 | Reference board | 15–30 images, annotated | Owner | Owner can say in one line what each image is for |
| 1 | Style lock | Style sheet (1 page) | Owner + Claude | Owner signs off palette, line, type, frame |
| 2 | Cover briefs | 6 one-page briefs | Claude drafts, owner edits | Each brief has one idea, one sentence |
| 3 | Thumbnails | 3–5 tiny sketches per cover | Artist / owner / AI | Pick one per cover by squinting at all six side by side |
| 4 | ORIGIN pilot | One finished, layered cover | Artist / owner / AI | In the game, on the menu, owner loves it |
| 5 | Remaining five | Five covers | Same hand as the pilot | Each passes the checklist below |
| 6 | Set review | All six together | Owner | Reads as one set at thumbnail size |
| 7 | Integration | Layers in `assets/covers/` + motion | Claude | Tests pass, 60 fps, playtest |
| 8 | Reuse | Steam capsule, store page, loading cards | Claude + owner | Steam size rules met |

Do not start phase 5 until phase 4 is approved. One great cover teaches more than six drafts.

---

## Phase 0 — Reference board

- Collect images in a folder `art-refs/` (not shipped; add to `.gitignore` if you want it out of git).
- Name each file by what it teaches: `line-weight_gulls.jpg`, `palette_otter.jpg`, `frame_players-card.jpg`.
- Split into **bar** (quality you want to reach, any style) and **style** (what yours should actually look like).
  Your current set is all *bar*. Phase 1 needs 5–10 *style* images.
- For each style image write one line: "the two-colour shadow", "the hand-cut border", "paper yellowed at edges".

## Phase 1 — Style lock: flat vintage print

Family **Confirmed**; everything below is a **proposal** until the owner signs it off. References for the
family: the Zoo Praha matchbox (two flat inks, one shape) and the Player's card (one calm idea, a paper border).

- **Inks:** four shared inks on every cover, plus two per stage (a *ground* and a *pop*). Six inks at most.

  | Shared | Hex | Use |
  |---|---|---|
  | Paper | `#EEE5CF` | border, highlights, "white" things |
  | Ink | `#1F2433` | every line and all lettering (never pure black) |
  | Warm grey | `#8C8577` | rare, secondary marks |
  | Paper shade | `#D6CAAE` | shadows on paper-coloured things |

  | Stage | Ground | Pop (the focal point, and almost nothing else) |
  |---|---|---|
  | 01 ORIGIN | teal `#3F8C84` | coral `#E2674A` |
  | 02 HUNT | ocean `#2E6A96` | red `#C8402F` (predators are white and red in the game) |
  | 03 BREATHE | sun gold `#E8C46C` | leaf green `#4E8A3A` |
  | 04 CIVILIZATION | night `#2A2948` | lamp amber `#F0A23A` |
  | 05 EXPANSION | void violet `#241C40` | starlight `#F3E3A0` |
  | 06 ALONE | paper `#EFE8D8` | ink, plus faded pastels of the five pops (the trail remembers every stage) |

  Darker and lighter steps of the ground are allowed (as on a two-plate print), new hues are not.
- **Line:** one ink line, 6–8 px at 1440 wide, round joins, slightly uneven (cut by hand, not vector-perfect).
  The ink plate sits 3–4 px off register from the colour plate.
- **Shapes:** flat fills, no gradients, no airbrush. Depth comes from layering flat shapes and darker ground steps.
- **Texture:** fine paper grain over everything; a faint mottle in large flat areas (lithograph ink).
- **Frame:** the cigarette-card border. Paper margin, an ink rule round the art, a hairline round the card.
  Top line: `FLOW` left, `No. 0N` right. Bottom: the stage name, centred, wide-spaced capitals. No other text.
- **Lettering:** a condensed grotesque in spaced capitals (Bahnschrift in the drafts; the artist may hand-letter).
- **Values:** each cover reads in greyscale at 120 px; the pop is the lightest or darkest thing near the focal point.
- **Set story:** crowded to empty. ORIGIN is packed; each cover holds fewer things; ALONE is nearly blank paper.

## Phase 2 — Cover briefs

Concepts corrected against the stage designs (my first list had BREATHE as a head out of water, CIVILIZATION
as a fire and EXPANSION as a spacecraft; the designs say a greening globe, cities leading to a rocket, and
restoring stars). All six are **proposals**.

```
01 ORIGIN
ONE IDEA:     one cell and its first duplicates in a crowded drop of water
FEELING:      warm, teeming, small but alive
FOCAL POINT:  the coral cell, just below centre, three tiny duplicates trailing it down-left
COMPOSITION:  a packed flock of pale cells all drifting the same way; clear water only round the focal cell
MUST SHOW:    the game's cell: round body, dark nucleus, one highlight
MUST AVOID:   a second coral thing; microscope props; faces
LAYERS:       back (far cells) / mid (the crowd) / subject (cell + duplicates) / front (bubbles)

02 HUNT
ONE IDEA:     a small fish above an enormous open jaw
FEELING:      exposed, about to be eaten
FOCAL POINT:  the small paper-white fish, alone in open blue, upper middle
COMPOSITION:  light falls from the surface; the jaw fills the bottom third, opening straight up
MUST SHOW:    predator white and red with a tiny black eye (the game's predators); teeth; bubbles off the fish
MUST AVOID:   gore; a recognisable real shark brand look
LAYERS:       back (water, rays) / mid (bubbles) / subject (fish) / front (jaw)

03 BREATHE
ONE IDEA:     sunlight sweeping a globe, leaves sprouting where it passes
FEELING:      calm, warm, a first breath
FOCAL POINT:  the row of sprigs standing on the sunlit rim, tallest nearest the sun
COMPOSITION:  big paper sun top left with printed rays; globe cropped by the bottom; night side on the right
MUST SHOW:    vegetation growing only where the light is
MUST AVOID:   clouds and weather; a real Earth map
LAYERS:       back (sky, rays) / mid (globe, land) / subject (sprigs) / front (birds)

04 CIVILIZATION
ONE IDEA:     a trail of lit cities on the night side, leading to a rocket lifting off
FEELING:      warm glow in the dark, ambition
FOCAL POINT:  the rocket, upper middle, its amber flame
COMPOSITION:  stars above, globe's night side below; amber cities joined by a road rise to the launch smoke
MUST SHOW:    cities as warm lights, the rocket as the end of the trail
MUST AVOID:   flags, real rockets or agencies
LAYERS:       back (stars) / mid (globe, cities) / subject (rocket, flame) / front (smoke)

05 EXPANSION
ONE IDEA:     one bright star relighting a constellation in a dying galaxy
FEELING:      vast, lonely, tending
FOCAL POINT:  the bright eight-point star, upper right
COMPOSITION:  faint spiral behind; a lit constellation joined by lines; dim stars still waiting, dashed;
              a black hole low left
MUST SHOW:    lit vs dim stars, readable by shape and line, not by colour alone
MUST AVOID:   planets, ships
LAYERS:       back (galaxy) / mid (dim stars, black hole) / subject (bright star, trail) / front (lit lines)

06 ALONE
ONE IDEA:     almost blank paper, a wandering trail of small shapes, one mark
FEELING:      quiet, open, a little eerie
FOCAL POINT:  the small ink dot where the trail ends, upper right
COMPOSITION:  over two thirds empty paper; the trail starts lower left with circles, squares, triangles
              and bars that thin out and fade toward the dot
MUST SHOW:    the game's shapes; pastels of the other five pops
MUST AVOID:   filling the space
LAYERS:       back (paper) / subject (trail, shapes, dot)
```

## Phase 3 — Thumbnails

- 3–5 sketches per cover, each ~200 px tall, greyscale, 10 minutes each at most.
- Lay all chosen thumbnails in one row and judge them **as a set** before any detail work.

## Phase 4 — ORIGIN pilot, then Phase 5

### Delivery spec (for any route)

- Canvas **1440 × 2160** (2:3), 300 dpi source, sRGB.
- Keep the subject inside the **centre 40% of the width**: menu columns show only the middle strip until
  hovered.
- Leave the **top 15%** clear for the `FLOW` wordmark on the menu (the frame can go behind it).
- Separate PNG layers, transparent where empty:
  `01-origin_back.png`, `_mid.png`, `_subject.png`, `_front.png`, `_frame.png`, plus a flat `01-origin_full.png`.
- Source file kept (`.kra` / `.psd` / `.procreate`); the artist grants commercial game + store + marketing rights.

### Route A — commission (recommended for Steam)

1. Post the style sheet + ORIGIN brief + bar references on: Artstation jobs, r/gameDevClassifieds,
   Twitter/Bluesky "#artistsontwitter commission", or contact illustrators whose work is close to the style.
2. Ask for: portfolio pieces in the chosen family, price for **one** cover, then for the set, revisions
   included (2 is normal), rights, timeline.
3. Pay for the pilot alone. Only commission the other five from the same artist if the pilot is right.
4. Review at three points: thumbnails, flat colours, final. Feedback goes through the checklist, not taste words.

### Route B — owner paints

1. Krita (free) or Procreate. Set up one template file with the frame and the palette as swatches.
2. Draw in the five named layers from the start.
3. Shortcuts that look hand-made: real ink scanned (draw on paper, scan at 600 dpi, colour digitally),
   a fixed paper texture over everything, misregister colour layers by 2 px.

### Route C — AI-assisted (fastest, weakest on consistency and rights)

- Use it for **thumbnails and exploration** first, not finals.
- For finals: same prompt skeleton every time, one style reference image (the approved ORIGIN), same seed
  family. Skeleton:
  `vintage printed card illustration, flat {N} colour inks, hand-inked line, paper grain, slight
  misregistration, {ONE IDEA}, accent colour {ACCENT}, centred subject, empty top margin, no text`
- Redraw or paint over the result by hand to fix anatomy, shapes and the game's cell silhouette, and to
  split it into layers.
- Steam requires an **AI content disclosure** on the store page; check the tool's licence for commercial use.

## Review checklist (every cover)

- [ ] One focal point; you find it in under a second.
- [ ] Reads in greyscale at 120 px wide.
- [ ] Only the shared inks + its own accent.
- [ ] Subject inside the centre 40%; top 15% clear.
- [ ] Same frame, numbering, lettering position as the others.
- [ ] Looks like it belongs next to the previous cover (view all done covers side by side).
- [ ] No text inside the art; nothing that could be mistaken for UI.
- [ ] Layers line up exactly with the flat image.

## Phase 7 — Integration (Claude)

- Files in `assets/covers/` (bundled by the Electron build).
- A small `CoverArt` loader (rules apart from drawing): loads the layers, falls back to the current code art
  if any file is missing, so the menu never breaks.
- Motion (proposals): layers drift a few pixels apart on hover (parallax), slow dust in the front layer,
  locked stages shown in greyscale with "NOT YET", the cover gently lifts/tilts when picked, then the
  existing launch fade.
- Performance: layers pre-scaled to screen size once, not every frame.
- Verify: tests pass, browser check, 60 fps on the exe, owner playtest.

## Phase 8 — Reuse

The same art makes the Steam **library capsule (600×900)**, **main capsule (1232×706)**, store screenshots
frame and per-stage loading cards. Ask for these uses in the commission rights from the start.

---

## Decisions still needed (one at a time)

1. ~~Style family~~: flat vintage print (owner 2026-12-07).
2. Route: commission, paint, or AI-assisted.
3. Whether covers replace the menu columns or sit inside them.
