# Personal keyboard catalog

The catalog is a static build journal for eight personal keyboards. Each
profile shows owner-provided details, draft component choices, an approximate
palette study, source links and a checklist for owner review. Zoom65, Prophet,
and Sonsei have live native references; the other five builds retain their
labeled placeholders.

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
[layout library](http://127.0.0.1:8000/layouts/index.html), or [embed recipe](http://127.0.0.1:8000/embed.html).
After staging, serve `site/public/` as the document root. No Node, Python,
or external requests are needed by visitors to an already hosted site.
Navigation and editorial content work with JavaScript disabled; the diagrams
need JavaScript. On small screens, horizontally scroll the diagram itself.

## Edit and verify

Edit `boards.json` and rerun `python3 site/build.py` if the local Keyviz
package is already built. The builder validates the profile data, source
references, and all Sonsei example assignments before replacing `public/`.
It uses the public package exports and stages only the C1 inputs, shared
module chunks and applicable licenses, not the fixture tree. The original
numeric Sonsei map is used only on its layout reference page; the build
preview uses a separate generated example map with readable labels.

After `npm run build`, run `npm run test:fixtures` for the fixture corpus and
catalog staging checks. Run `npm run test:browser -- tests/browser/catalog.spec.ts`
for the offline browser checks. C1 does not import QMK or VIA definitions,
change the fixture data, or publish anything. The
[catalog delivery plan](../docs/14-catalog-example.md#delivery-sequence)
tracks the remaining diagrams, imports and examples.
