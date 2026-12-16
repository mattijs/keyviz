# Personal collection — planning seed and research

This directory is source material for the planned
[HTML catalog example](../../14-catalog-example.md), not a website already
running. [site/boards.json](../../../site/boards.json) is the editable content seed. It is deliberately
separate from the native layout schema and from technical test fixtures.

## Draft configurations

The user supplied the board names, four named keycap pairings, the purple
Fjell and silver Klippe T, and previously confirmed ownership of the Sonsei.
The Zoom65 with a top-right rotary is a requested test configuration.
The other component selections, versions, finishes, layouts and personal text
are proposals; do not infer that they describe the user's finished builds.
Actual subjective typing notes, mod details and pictures should come from
the owner. The seed contains a short introduction and distinguishing feature
for every board, plus a checklist of facts to confirm.

| Board | Proposed case / PCB / plate | Proposed switches | Keycaps |
| --- | --- | --- | --- |
| Zoom65 | Black aluminum, Standard reference revision, PC plate | Gateron Oil King (linear) | GMK Modern Dolch 2 |
| HMKB 75 | Inox FRC, Eon75 solder PCB, stainless steel plate | Cherry MX Black (linear) | GMK Ashes (confirm additional 1u keys) |
| Jules | Navy aluminum, WT65-F fixed hot-swap, brass plate | Gateron Ink Black V2 (linear) | **GMK Nautilus** |
| Prophet | Dark blue WKL, original westfoxtrot PCB, full PP plate | Gazzew Boba U4T (tactile) | **GMK HyperFuse Origins** |
| Fjell | **Purple** aluminum, brass-weight sample, WT60-D, brass ANSI plate | Gazzew Boba U4T (tactile) | **GMK Laser** |
| Klippe T | **Silver** aluminum, WT60-D, aluminum ISO plate (layout unconfirmed) | Cherry MX Silent Red (silent linear) | **GMK Camping** |
| Salvation | Business Grey aluminum, WT60-D, FR4 plate/leaf springs | Gateron Milky Yellow Pro (linear) | GMK White-on-Black |
| Dygma Sonsei | Aluminum low-profile unibody, stock hot-swap PCB; finish unconfirmed | Gateron KS-33 V2 low-profile, exact variant unconfirmed | Stock PBT low-profile and thumb caps (sample) |

The colors in the JSON are original approximate theme tokens, not measured
manufacturer finishes, GMK plastic color codes or copied keycap artwork.
Use literal standard key labels rather than reproducing branded novelty
illustrations. The palette can be adjusted once actual boards are photographed.

## Sources and reasoning

Manufacturer/product references and switch/keycap references are recorded by
stable ID under `sources` in the seed JSON; each profile lists relevant IDs.
They establish the product's features and possible combinations, not the
contents of the user's specific keyboard. No current stock or prices are
relevant to this catalog.

- **Zoom65:** [Meletrix's kit details](https://zoom65.com/) describe an aluminum
  gasket-mounted 65% board, multi-layout hot-swap electronics, PC plate and
  configurable rotary. Generations have different PCBs/knob options, so the
  existing Standard fixture should not be identified as the owner's model
  just because the case name matches.
- **HMKB 75:** [HMKB FRC Inox](https://heavymetalkeyboards.com/products/hmkb-v1-75-frc-inox)
  uses bent steel, a grommet-isolated top-mounted plate, separated clusters
  and adjustable foot. The [layout reference](https://heavymetalkeyboards.com/pages/layouts)
  distinguishes full and half right column (FRC/HRC). The manufacturer
  identifies Eon75 as a supported solder PCB. FRC is an interesting sample
  but check the user's case variant, keycap sizes and navigation legends.
- **Jules:** [RAMA's product page](https://ramaworks.store/products/jules)
  identifies Zambumon as case designer and wilba.tech as PCB designer.
  The [launch thread](https://geekhack.org/index.php?topic=100059.0) describes
  a brass plate, top mount and two aluminum halves. The
  [PCB page](https://ramaworks.store/products/jules-pcb) distinguishes WT65-F
  fixed hot-swap from WT65-FX variable solder; do not conflate them.
  [Nautilus](https://zambumon.com/portfolio/nautilus-2/) is also a Zambumon
  design, making the combination particularly suited to the editorial story
  (the keycap round is unknown).
- **Prophet:** [CannonKeys' original kit](https://cannonkeys.com/products/gb-prophet-keyboard-by-cablecardesigns)
  documents the pin-mount plate arrangement, 7u-oriented westfoxtrot QMK PCB,
  multiple tops and plastic plate options. WKL and PP full plate match
  existing illustrative fixture direction; neither is confirmed as owned.
- **Fjell and Klippe T:** [original Fjell details](https://geekhack.org/index.php?topic=86822.0)
  establish anodized aluminum, a brass or steel weight, purple option and
  Poker-style tray mounting. [Later Fjell revisions](https://geekhack.org/index.php?topic=105186.0)
  changed mounting posts, so don't assume that every unit has the same internals.
  [Mekanisk Klippe T old stock](https://www.antipode.studio/products/klippe-t)
  is a case-only tray-mount 60%; a third-party listing
  [describes aluminum construction](https://thocstock.com/keyboards/klippe-t).
  [Salvun's WT60-D specification](https://salvun.com/products/wilba-60-pcb-wt60-d)
  explicitly lists Fjell, Klippe and Salvation as compatible. This justifies
  the **sample** shared-geometry approach, not a claim of actual parts or
  fit across every revision and plate.
- **Salvation:** [Salvun's design overview](https://salvun.com/pages/wilba-tech-salvation)
  describes leaf springs, silicone supports, brass weight, FR4 plate and
  solderable WT60-D or hot-swap WT60-H1 options.
  [Keyboard Treehouse's listing](https://keyboardtreehouse.com/products/salvation-bundle)
  lists Business Grey among the finishes. Mounting—not the 60% switch
  positions—is the differentiator.
- **Sonsei:** [Dygma's product documentation](https://dygma.com/pages/sonsei)
  describes a low-profile unibody split columnar arrangement and eight
  thumb keys; [customization guide](https://dygma.com/pages/sonsei-customize)
  specifies Gateron KS-33 V2 compatibility. The
  [manufacturer's disassembly article](https://dygma.com/blogs/product-development/we-designed-this-keyboard-to-be-taken-apart)
  describes anodized aluminum and doubleshot PBT. Do not substitute
  ordinary full-height MX switches or caps in the sample.

## Geometry acquisition plan

The existing [fixture manifest](../../../tests/fixtures/keyboards/cases.json)
is authoritative for fixture case IDs, variants, input paths and approximate
references. The catalog adds an editorial record for the same board rather
than modifying the fixture to include personal data.

| Profile | Geometry proposal | Status and validation |
| --- | --- | --- |
| Zoom65 | Current `zoom65-standard` native knob file | Already staged, Standard revision. Verify actual generation with owner; preserve independent turn and push and old VIA diagnostic. |
| HMKB 75 | Eon75 QMK `LAYOUT_ansi` (83 records) with VIA alternative layouts | Upstream files located and inspected, not acquired into this repository yet. Confirm FRC/HRC physical case, active switches and right-column legends against HMKB plate figure. |
| Jules | WT65-F QMK `LAYOUT_65_ansi_blocker` (67 records) and VIA fixed layout | Upstream files located and inspected; confirm fixed hot-swap versus variable solder with owner. WT65-FX offers alternate split backspace/Tsangan options. |
| Prophet | Current `prophet-wkl` native reference and VIA | Already staged; exact WKL variant selection in fixture manifest. Confirm owner's actual top and plate. |
| Fjell | WT60-D QMK ANSI (61), compatible VIA or derived KLE alternative | Already staged. Verify actual PCB, case revision and plate; use labeled sample geometry meanwhile. |
| Klippe T | WT60-D VIA ISO (62), derived KLE ISO as secondary | Already staged. Sample ISO to exercise L-shaped Enter; confirm owner's actual layout. Do not claim QMK tall rectangle fully describes ISO contour. |
| Salvation | WT60-D QMK ANSI (61) | Already staged; official compatible kit PCB. Confirm WT60-D versus hot-swap WT60-H1, actual plate and layout. |
| Sonsei | Existing `dygma-sonsei` approximate native and synthetic keymap | Already staged. Verify exact contour with a straight-on owner photo/known pitch, if provided; no real private mappings. |

The following additional sources were located and their layout structure read
on 2026-12-15. These are **pinned acquisition leads**, not claims of finished
adapter support. They can be staged as separate example data once license/
provenance review and compatibility checks are complete:

| Source | Pinned path / recorded layout facts |
| --- | --- |
| [Eon75 — QMK](https://github.com/qmk/qmk_firmware/blob/aae819773be7a98e53e99aaa4a5fcb878fab2c43/keyboards/evyd13/eon75/keyboard.json) | `LAYOUT_all` (86), `LAYOUT_ansi` (83), `LAYOUT_iso` (84); blob `d91e1267fbe638cc2e85cd41efccdf379b4ad6b6` |
| [WT65-F — QMK](https://github.com/qmk/qmk_firmware/blob/aae819773be7a98e53e99aaa4a5fcb878fab2c43/keyboards/wilba_tech/wt65_f/keyboard.json) | `LAYOUT_65_ansi_blocker` (67); blob `b97e180fde199cbbd7dd53b7b6ac502787f6c63a` |
| [WT65-FX — QMK](https://github.com/qmk/qmk_firmware/blob/aae819773be7a98e53e99aaa4a5fcb878fab2c43/keyboards/wilba_tech/wt65_fx/keyboard.json) | `LAYOUT_65_ansi_blocker` (67), `LAYOUT_65_ansi_blocker_split_bs` (68), `LAYOUT_65_ansi_blocker_tsangan` (66), `LAYOUT_65_ansi_blocker_tsangan_split_bs` (67); blob `a914a804e190421e47c49e0138952280fd18ddd9` |
| [Evyd13 Eon75 — VIA](https://github.com/the-via/keyboards/blob/9a9b0e35ebf2987eea28e195108d9c30ca495a32/v3/evyd13/eon75/eon75.json) | 4 option groups; 13 raw rows; blob `b3df3bd4a255d24af2d4e635407080d4e7c3f1a4` |
| [wilba.tech WT65-F — VIA](https://github.com/the-via/keyboards/blob/9a9b0e35ebf2987eea28e195108d9c30ca495a32/v3/wilba_tech/wt65_f/wt65_f.json) | fixed layout; 5 raw rows; blob `09219324b81948b74946c75931e449cfafba9004` |

Record commit, file path, blob SHA, content checksum, license notice and
selected configuration when actually collecting each source. The existing
corpus uses pinned source attribution for QMK/VIA. The reference layouts and
any derived variants must keep applicable licensing separate from MIT library
code and be excluded from npm package output. Use the
[ADR guidance](../../adr/README.md) only if acquiring a source changes
significant project direction (this particular catalog plan is not an ADR).

### Owner data and photos to add later

- Confirm model generation, exact case finish, PCB label, plate, switch
  (including spring or lubrication if relevant), keycaps/kit/round, stabilizers,
  mounts and other mods. Check actual ANSI/ISO, blocker and bottom-row sizes.
- Confirm or replace the draft introduction and what makes each board unique;
  add actual typing impressions or why the switch was chosen.
- Supply straight-on whole-board photos for geometry comparison and optional
  angled/detail images. Add an audio recording only if desired. Remove any
  private metadata from published assets and review the public GitHub commit.
- Store approved layout/keymap files locally, strip device IDs and private
  macros/configuration before public use, and preserve source licenses.

The site can be developed without waiting for every owner photo or detail:
use labeled sample data, generated layout illustrations and a pending state
where no reliable geometry exists.
