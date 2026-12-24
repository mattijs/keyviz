# Personal keyboard catalog

The catalog is a static build journal for eight personal keyboards. Each
profile shows owner-provided details, draft component choices, an approximate
palette study, source links and a checklist for owner review.

- [Catalog implementation plan](../docs/14-catalog-example.md)
- [Editable catalog build data](boards.json)
- [Board research and layout acquisition notes](../docs/examples/catalog/README.md)

## Local preview

From the repository root, build with Python 3 and serve the generated files.

```sh
python3 site/build.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory site/public
```

Open the [collection](http://127.0.0.1:8000/) or a page such as
[Jules](http://127.0.0.1:8000/boards/jules.html). Serve `site/public/` as
the document root. The pages run with JavaScript disabled and assets resolve
locally. Each board page links back to the collection and to adjacent builds.

## Edit and verify

Edit `boards.json` and rebuild. The builder checks the profile data, HTTPS
references, pinned source records, and local geometry file references before
replacing `public/`. `npm run test:fixtures` checks the offline corpus and C0
build. The [source manifest](../tests/fixtures/keyboards/catalog/sources.json)
pins the Eon75 and fixed WT65-F QMK and VIA definitions.

C0 shows a labeled diagram placeholder on every board. C1 adds the read-only
Sonsei layer preview. The [catalog delivery plan](../docs/14-catalog-example.md#delivery-sequence)
tracks the remaining diagrams, imports and examples.
