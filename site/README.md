# Personal keyboard catalog

This is the home of the planned Keyviz consumer website. It is separate from
the library in `src/`, the technical playground in `examples/playground/`,
and the technical fixtures in `tests/fixtures/`.

- [Catalog implementation plan](../docs/14-catalog-example.md)
- [Editable catalog build data](boards.json)
- [Board research and layout acquisition notes](../docs/examples/catalog/README.md)

## Planned structure

`boards.json` contains the draft personal build profiles. Keep it as the
single editable source of catalog content. Build the website here using
plain HTML, CSS and vanilla JavaScript, consuming the private Keyviz package’s local build.
An optional small Python standard-library generator may prepare the static
pages and stage assets into `public/`, the proposed document root.

Once the pages exist, from the repository root run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory site/public
```

Open http://127.0.0.1:8000/. Serve only the staged public files, not the
repository root. No application server, database, frontend framework or
external service is needed for the catalog itself.

**Status:** planning and draft build data only. The HTML pages and public
assets will be added through stages C0–C5 in the
[implementation roadmap](../docs/12-roadmap.md).
