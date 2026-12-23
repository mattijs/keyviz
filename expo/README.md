# Keyviz Expo

The static E0 index lists 13 topics. Filter the topics by title or description.
Working examples arrive with the capabilities they teach, beginning at E1.
The keycaps in the header are decorative artwork.

- [Expo specification and example inventory](../docs/17-expo.md)
- [E0–E7 delivery checklist](../docs/12-roadmap.md#expo-delivery-track)
- [Browser checks](../docs/11-testing.md#expo-browser-checks)
- [Definition of done](../docs/12-roadmap.md#workflow-and-definition-of-done)

## Local preview

Follow the [development setup](../docs/19-development.md) and run these
commands from the repository root.

```sh
npm run stage:expo
python3 -m http.server 8001 --bind 127.0.0.1 --directory expo/public
```

Open [Keyviz Expo](http://127.0.0.1:8001/). Activate **Browse topics**, enter
`Keymaps` and expect one matching topic. **Clear** restores all 13 and returns
focus to the search field. Try a word that has no matches, then clear again.

The staging script builds the package and replaces the generated
`expo/public/` directory. Edit the sources here and stage again to preview
changes. Serve only the generated directory. E0 has no public package exports
or runtime examples, so it stages the index, inventory and stylesheet only.
Run `npm run test:browser` to rebuild and test both Expo and the playground.

## Adding an example

1. Pick one question a consumer wants to answer. Extend an existing page
   if it already teaches that task. Give a new page a stable, descriptive
   path such as `keymaps/layer-switching/`.
2. Use ordinary HTML and a small ES module with the locally built Keyviz
   exports. Keep navigation and source-viewer code separate. Include the
   minimum input JSON and styles needed to reproduce the example.
3. Explain the starting state, one action and its visible result. Show the
   runnable source, reset behavior, API reference and limitations. Use
   keyboard-operable controls with visible focus.
4. Register the page in the Expo index, link it to the relevant requirement
   and add a browser check. Record the route, action, expected result and
   test outcome with the implementation task.

## Inventory and routes

The [inventory](inventory.json) supplies topic titles, descriptions and
ready pages. Keep proposals in the [specification](../docs/17-expo.md)
until a page and its tests are ready. Each entry in `pages` needs a unique
`id`, a `title`, an existing `topic` ID, a relative `route` of the form
`topic/slug/`, requirement IDs in `requirements`, a unique browser `testId`
and all local files in `sources`. Store those files at `expo/pages/<route>`.
Include `index.html`, the executed `example.js` and any page CSS or data.
Source paths are relative to the page directory.

Register a behavior check under the same `testId` in
[the browser suite](../tests/browser/expo.spec.ts). Staging checks the
file inventory and ordinary local HTML links. Browser tests check requests,
reloads and behavior. Keep the two in sync when renaming a route.

Use the served files for the copyable source panel. When E1 adds the first
built exports, stage only supported entries and their dependencies under
`lib/`. Include necessary notices. Never import from `src/`, stage a private
keymap or copy the fixture tree. Keep Expo out of the private package.
