import type { Highlight } from "../appearance/highlights.js";
import {
  bindingMatcher,
  checkBindingQuery,
  readHighlightData,
} from "../model/binding-query.js";
import type { BindingActions, BindingQuery } from "../model/binding-query.js";
import type { Scene } from "./compile.js";

export function findKeysByBinding(
  scene: Scene,
  query: BindingQuery,
): readonly string[] {
  const path = ["query"];
  const matches = bindingMatcher(
    checkBindingQuery(readHighlightData(query, path), path),
  );
  const ids = new Set<string>();
  for (const { id, interactive, actions } of scene.elements) {
    if (interactive && matches(actions)) ids.add(id);
  }
  return Object.freeze([...ids]);
}

export function highlightMatcher(
  highlights: readonly Highlight[],
): (id: string, actions?: BindingActions) => Highlight[] {
  const groups = highlights.map((group) => {
    if (group.query) {
      const matches = bindingMatcher(group.query);
      return {
        group,
        matches: (_id: string, actions?: BindingActions) => matches(actions),
      };
    }
    const keys = new Set(group.keys);
    return { group, matches: (id: string) => keys.has(id) };
  });
  return (id, actions) =>
    groups
      .filter(({ matches }) => matches(id, actions))
      .map(({ group }) => group);
}
