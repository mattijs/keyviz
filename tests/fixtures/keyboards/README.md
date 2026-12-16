# Real keyboard fixture collection

Eight test scenarios, seven physical board families. This directory is a
**test-data corpus**, not a library of supported devices, firmware, or a copied
configurator. The requested Corne and Absolem are not part of the fixture set;
Lily58 and Dygma Sonsei together cover split/stagger/rotated geometry.
Zoom65 is a separate board because a knob on a staggered 65% keyboard tests a
different integration scenario from a knob-only macropad.

[![Reference sheet of eight keyboard test cases](reference-sheet.png)](reference-sheet.svg)

The diagrams are original offline visual references generated from the files
here (including declared approximations), **not screenshots of Keyviz**, exact
manufacturer images, or validated renderer golden outputs. The product/reference
links below provide independent visual evidence. Do not treat an approximate
reference drawing as authoritative physical dimensions.

## Fixture catalog

| Case | Files (raw or derived) | Main coverage |
| --- | --- | --- |
| [WT60-D ANSI](wt60-d/) | QMK, VIA v3, derived KLE | 61 switches, conventional stagger, variable width, packed options |
| [WT60-D ISO](wt60-d/) | same QMK/VIA, separate derived KLE | 62 switches, ISO Enter contour, split left shift |
| [Prophet WKL](prophet/) | VIA v3, derived native reference | 58 active matrix keys + 2 blockers for chosen combination; 7u space; alternate HHKB/standard bottom rows |
| [Planck rev6](planck-rev6/) | QMK, VIA v3 | 12×4, 47-switch MIT with 2u center, 48-switch grid, 46/44-switch optional rows |
| [Lily58 rev1](lily58/) | QMK, VIA v3, Vial, derived native with decals | 58 switches, split stagger, vertical thumb keys, display placeholders |
| [Dygma Sonsei](sonsei/) | Lens geometry source, derived native layout, synthetic backup + keymap | 56 physical keys, curved/staggered rows, two group rotations, sparse positional indices, LEDs, 10 logical layers |
| [Zoom65 Standard](zoom65/) | QMK, older VIA v3, derived native with knob | 66 ordinary keys + rotary push encoder, arrow cluster, blocker/gaps, variants |
| [Adafruit MacroPad RP2040](adafruit-macropad/) | QMK, VIA v3, derived native with knob/OLED | 12 ordinary keys + rotary push encoder, explicit e0, screen decal |

See [cases.json](cases.json) for fixture IDs, selected layouts/options,
expected counts, file list and known discrepancies. [sources.json](sources.json)
records pinned upstream commits, exact paths, Git blob SHAs, SHA-256 checksums
and license paths for every verbatim source (including the license documents).
No upstream clone or internet connection is needed for the committed fixtures.

### WT60-D — conventional ANSI and ISO

- QMK select `LAYOUT_60_ansi` or `LAYOUT_60_iso`; source includes additional
  ANSI/ISO split backspace/shift and 7u/HHKB named layouts.
- VIA select all group choices 0 for ANSI; ISO sets groups 1 and 2 to choice 1.
  Packed alternates and a 5×14 electrical matrix; 15u×5u active physical extent.
- QMK describes ISO Enter as a single 1.25u×2u rectangle; VIA adds an overlapping
  1.5u×1u rectangle shifted −0.25u. Derived KLE incorporates this shape and
  source labels. Do not infer the extra contour from QMK rectangle alone.
- Reference: [ANSI diagram](wt60-d/ansi-reference.svg), [ISO diagram](wt60-d/iso-reference.svg),
  [QMK board README](https://github.com/qmk/qmk_firmware/blob/master/keyboards/wilba_tech/wt60_d/readme.md),
  [VIA layout options documentation](https://www.caniusevia.com/docs/layouts/).

### Prophet — layout alternatives and blockers

- Real CableCarDesigns Prophet VIA definition: select enter choice 1,
  right-shift choice 1, bottom row choice 2 (WKL), backspace choice 0, left-shift
  choice 1. Read actual shapes, not option label assumptions; the pinned
  labels and geometry are not necessarily intuitive.
- Test default (62 active switch records), packed alternatives (82 raw
  records), selected WKL (58 switches + 2 decals/blockers), HHKB choice 1,
  ANSI/ISO, split/full shift and alternate backspace. Inactive packed keys
  must not inflate bounds or be selectable. Two blocker rectangles are
  decorative and have no matrix address.
- [Reference reconstruction](prophet/reference.svg) from the explicit choice
  geometry, using a fixture-only axis-aligned translation. This is not a
  validated golden VIA collapse implementation.
- [Product photos / WKL, WK, HHKB variants](https://cannonkeys.com/products/prophet-extras-prophet-keyboard-by-cablecardesigns).
  No matched standalone QMK Prophet definition verified; do not substitute
  a different PCB as if equivalent.

### Planck rev6.1 — ortholinear and multiple bottom rows

- QMK select `LAYOUT_planck_1x2uC` (47 switches), `LAYOUT_ortho_4x12`
  (48), `LAYOUT_planck_2x2u` (46). VIA provides choices 0–3 with counts
  47/48/46/44. QMK and VIA revision names differ slightly; check named
  variants before mapping. Electrical 8×6 matrix is not the visual 4×12 grid.
- [Reference](planck-rev6/reference.svg), [QMK Planck documentation](https://github.com/qmk/qmk_firmware/blob/master/keyboards/planck/readme.md).

### Lily58 rev1 — split and non-key features

- QMK, VIA and Vial physical data all describe 58 switches. Compare counts,
  matrix sets, position/sizes and normalized coordinate differences, not
  raw file row order. No one format should invent thumb rotation if its
  file has vertical (1×1.5u) keys.
- Native overlay adds two **illustrative** OLED display decals to test
  exclusion from picking, key counts and binding index. Source files
  do not contain authoritative screen outlines.
- [Reference](lily58/reference.svg), [Lily58 hardware build guide/photos](https://github.com/kata0510/Lily58/blob/master/Pro/Doc/buildguide_en.md).
- Future logical mapping lead: [Vial default layout saves](https://github.com/whitehatnetizen/vial-default-layouts)
  (not vendored; verify license and matching UID first).

### Dygma Sonsei — real owner hardware and Bazecor input

- [Official product images/specs](https://dygma.com/pages/sonsei),
  [initial factory-layer illustrations](https://dygma.com/pages/sonsei-first-time),
  [Bazecor configuration](https://dygma.com/pages/sonsei-bazecor).
- The [public upstream factory backup](https://github.com/Dygmalab/Bazecor/blob/d1760feba50b827e5d3eb7c988b3a5ad037f7f66/src/defaultBackups/Sonsei.json)
  contains a device identifier and configuration records, so it is **linked,
  not redistributed**. Its observed structure has 10 layers and 600 numeric
  tokens in `backup[].command == "keymap.custom"`: 10×60 slots.
  Key indices 52–55 are holes, so 56 physical positions per layer. The right
  thumbs have physical indices 56–59 and LED indices 52–55. Don't zip sorted
  LED positions to raw keymap slots. [backup-shape-synthetic.json](sonsei/backup-shape-synthetic.json)
  mimics only this structural contract with invented tokens and layer names,
  no identifiers, settings, real mappings or macros. No macros are executed.
- Geometry is separate from the backup: [source-geometry.ts](sonsei/source-geometry.ts)
  contains Lens rectangle positions and group membership. The Bazecor
  [Sonsei Keymap.jsx](https://github.com/Dygmalab/Bazecor/blob/d1760feba50b827e5d3eb7c988b3a5ad037f7f66/src/api/hardware-dygma-sonsei-wireless/components/Keymap.jsx)
  uses group transforms +10° about (320,680), −10° about (960,680), plus
  shaped thumb components. The [upstream keyboard SVG](https://github.com/Dygmalab/Bazecor/blob/d1760feba50b827e5d3eb7c988b3a5ad037f7f66/src/static/icons/Sonsei-Keyboard.svg)
  is a useful visual reference, linked rather than duplicated.
- [native-approximate.json](sonsei/native-approximate.json) uses coordinates
  divided by inferred nominal 65 px/u, 57×57 px rectangles, the group
  transforms and IDs by physical position. It approximates custom thumb
  contours, does not imply physical calibration and is not the actual
  keyboard's exact appearance. [native-keymap-synthetic.json](sonsei/native-keymap-synthetic.json)
  retains synthetic raw tokens for 10×56 active position targets, no real firmware-code interpretation.
  [Reference](sonsei/reference.svg).
- Owner verification: an optional straight-on photo of both halves with known
  1u pitch, screenshot of Bazecor's layer editor, and a redacted local backup
  would allow comparing thumb contours, layers and actual revision. Do not
  commit personal macros, device IDs or private mappings to a public repo
  without review. No keyboard access or flashing required.

### Zoom65 — top-right rotary encoder, chosen Standard reference revision

- [QMK board README/photo](https://github.com/qmk/qmk_firmware/blob/aae819773be7a98e53e99aaa4a5fcb878fab2c43/keyboards/meletrix/zoom65/readme.md)
  identifies the Standard revision. [Default keymap](https://github.com/qmk/qmk_firmware/blob/aae819773be7a98e53e99aaa4a5fcb878fab2c43/keyboards/meletrix/zoom65/keymaps/default/keymap.c)
  places KC_MUTE at the last top-row position in LAYOUT_all; corresponding
  matrix [0,14], with one rotary module in QMK metadata.
- `LAYOUT_65_ansi_blocker` has 67 records (66 conventional and knob push);
  [native-knob.json](zoom65/native-knob.json) changes its top-right shape to
  circle and adds turn address e0; radius symbolic, not an official measured
  diameter. Test independent knob click and turns, arrow cluster and split
  options. [Reference](zoom65/reference.svg).
- The vendored older VIA `zoom65` definition is a **different dialect**:
  matrix 5×16, raw 78 records, default 69, no explicit encoder legend.
  It includes extra positions beyond the normal board. Do not automatically
  merge with QMK 5×15-like mapping, guess which extra entries are turns, or
  promise exact cross-format equivalence. Treat it as a legacy import/diagnostic
  case. Explicit e0 handling is covered independently by MacroPad and native
  Zoom65. Newer Zoom65 V2/V2.5/V3 files are separate PCB revisions;
  [Meletrix official downloads](https://meletrix.com/pages/firmwares) and
  [CannonKeys V2/V2.5 reference/knob photos](https://cannonkeys.com/pages/wuque-and-meletrix-product-guide)
  provide additional definitions/visuals on demand. This fixture does not
  assume the user owns a particular Zoom65 revision.

### Adafruit MacroPad RP2040 — encoder and OLED

- QMK LAYOUT has 13 records: 3×4 (12) switches plus the encoder push.
  VIA explicitly encodes e0 at [0,2]; parse turn index separately from push.
- Native fixture adds a symbolic circle and approximate OLED decal. Verify
  13 interactive elements and a noninteractive display; do not consider
  the OLED a switch or a case dimension.
- [Reference](adafruit-macropad/reference.svg),
  [Adafruit guide with key numbering and photo](https://learn.adafruit.com/adafruit-macropad-rp2040/macropad-rotation).

## Reproduce/check assets

From repo root:

```sh
python3 tests/fixtures/keyboards/tools/build_references.py
python3 tests/fixtures/keyboards/tools/verify_fixtures.py
# Optional raster preview (Inkscape):
inkscape tests/fixtures/keyboards/reference-sheet.svg \
  --export-type=png --export-filename=tests/fixtures/keyboards/reference-sheet.png
```

The script is a fixture-generation helper, not a production keyboard
renderer or general VIA adapter. Use actual SVG/HTML/Canvas snapshots from
Keyviz only after rendering backends exist. Validate against the external
reference, then bless browser-specific goldens rather than comparing these
reference illustrations pixel for pixel.

## Provenance and redistribution

The raw QMK and Vial definitions are standalone data under their upstream
GPL v2 repository terms (individual notices may allow later versions);
VIA data under VIA's GPL v3; Bazecor geometry source
under Bazecor's GPL v3. Original upstream bytes, license texts and provenance
are included. Vial LICENSE has the same blob SHA as QMK LICENSE at the pinned
versions. See [LICENSES](LICENSES/) and [sources.json](sources.json).
The top-level Keyviz MIT license does not relicense these files. Derived
reference data is attributed to its source(s) and retains applicable upstream
terms. This is a separate fixture collection intended for testing, not a
runtime dependency; exclude it from distributable library bundles and maintain
notices if redistributing. No upstream executable code is used by Keyviz;
the TS file is kept for reference, not imported or executed. No firmware blobs,
raw device backups, vendor photographs, screenshots or personal exports have been copied into
the public repo. Link third-party photos/screens until reuse permission is
established; optional images supplied by the user should be reviewed before
public commit.
