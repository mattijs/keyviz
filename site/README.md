# Personal keyboard catalog

The catalog is a static build journal for eight personal keyboards. Each
profile shows owner-provided details, draft component choices, an approximate
palette study, source links and a checklist for owner review. Zoom65, Prophet,
and Sonsei have live native references. Fjell and Salvation use compatible
WT60-D ANSI QMK geometry; Klippe T uses the independent native ISO example.
HMKB 75 and Jules use pinned Eon75 and fixed WT65-F PCB geometry, not a
verification of the owner’s parts.

- [C2 review walkthrough](../docs/m4.md#c2--catalog-pcb-and-format-references)
- [C1 review walkthrough](../docs/c1.md)
- [Catalog implementation plan](../docs/14-catalog-example.md)
- [Editable catalog build data](boards.json)
- [Board research and layout acquisition notes](../docs/examples/catalog/README.md)

## Local preview

From the repository root with the [development prerequisites](../docs/19-development.md):

```sh
npm run stage:site
python3 -m http.server 8000 --bind 127.0.0.1 --directory site/public
```

Open the [collection](http://127.0.0.1:8000/), [Sonsei](http://127.0.0.1:8000/boards/sonsei.html),
[layout library](http://127.0.0.1:8000/layouts/index.html),
[60% comparison](http://127.0.0.1:8000/compare.html), or [embed recipe](http://127.0.0.1:8000/embed.html).
After staging, serve `site/public/` as the document root. No Node, Python,
or external requests are needed by visitors to an already hosted site.
Navigation and editorial content work with JavaScript disabled; the diagrams
need JavaScript. On small screens, horizontally scroll the diagram itself.

## Edit and verify

Edit `boards.json` and rerun `python3 site/build.py` if the local Keyviz
package is already built. The builder validates the profile data, source
references, and all Sonsei example assignments before replacing `public/`.
It uses public package exports and stages only reviewed catalog inputs,
shared module chunks and applicable licenses, not the fixture tree. The original
numeric Sonsei map is used only on its layout reference page; the build
preview uses a separate generated example map with readable labels.

After `npm run build`, run `npm run test:fixtures` for the fixture corpus and
catalog staging checks. Run `npm run test:browser -- tests/browser/catalog.spec.ts`
for the offline browser checks. C2 imports reviewed QMK board definitions,
not VIA layouts or firmware saves. Jules’s [sample map](keymaps/jules-example.json)
is synthetic and local. The
[catalog delivery plan](../docs/14-catalog-example.md#delivery-sequence)
tracks the remaining diagrams, imports and examples.
