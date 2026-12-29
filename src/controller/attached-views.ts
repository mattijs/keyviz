import type { Scene } from "../scene/compile.js";
import type { KeyboardState } from "../state/keyboard.js";

export const attachedViews = Symbol("attachedViews");

// Prepare all derived scenes before any shared or view state is committed.
export type PrepareView = (state: KeyboardState, scene: Scene) => () => void;

export interface AttachedViews {
  readonly [attachedViews]: {
    getState(): KeyboardState;
    subscribe(prepare: PrepareView): () => void;
    isNotifying(): boolean;
    checkMutation(): void;
  };
}
