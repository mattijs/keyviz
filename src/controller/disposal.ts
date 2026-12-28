// Browser integrations can register cleanup without adding DOM types or a public hook.
export const onKeyboardDispose = Symbol("onKeyboardDispose");

export interface KeyboardDisposal {
  [onKeyboardDispose](cleanup: () => void): () => void;
}
