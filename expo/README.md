# Keyviz Expo

**Planned interactive documentation.** This directory currently holds the
authoring guide. The first static shell is E0. Working examples arrive with
the capabilities they teach, beginning at E1.

- [Expo specification and example inventory](../docs/17-expo.md)
- [E0–E7 delivery checklist](../docs/12-roadmap.md#expo-delivery-track)
- [Browser checks](../docs/11-testing.md#expo-browser-checks)
- [Definition of done](../docs/12-roadmap.md#workflow-and-definition-of-done)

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

## Local preview after E0

E0 will document the staging command here. Once staged, serve only the
generated web root from the repository root.

```sh
python3 -m http.server 8001 --bind 127.0.0.1 --directory expo/public
```

Open [the local Expo](http://127.0.0.1:8001/). Use local ESM, styles and
reviewed data. Keep Expo out of the private package and release artifacts.
No registry publication or automatic deployment.
