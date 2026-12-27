import type { Id } from "../model/types.js";

// Private, DOM-free seam: a view's press or focus can coincide with a host
// command without changing the snapshot, but the two owners stay distinct.
export const viewInteraction = Symbol("viewInteraction");

export type ViewInteraction =
  | { type: "pressed"; ids: readonly Id[] }
  | { type: "focused" | "hovered"; id: Id; active: boolean }
  | { type: "detach" };

export interface ViewInteractionOwner {
  readonly [viewInteraction]: {
    apply(view: object, change: ViewInteraction): void;
    isNotifying(): boolean;
  };
}
