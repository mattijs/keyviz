import { onKeyboardDispose } from "../controller/disposal.js";
import type { KeyboardDisposal } from "../controller/disposal.js";
import type { Keyboard } from "../controller/index.js";
import { diagnostic, KeyvizError } from "../model/diagnostics.js";

interface Connection {
  users: number;
  close(): void;
}

const connections = new WeakMap<Keyboard, Connection>();

export function connectSystemColorMode(keyboard: Keyboard): () => void {
  if (
    !keyboard ||
    typeof keyboard !== "object" ||
    !(onKeyboardDispose in keyboard)
  )
    throw new KeyvizError([
      diagnostic(
        "INVALID_LIFECYCLE",
        [],
        "Connect a keyboard created by createKeyboard.",
      ),
    ]);
  let connection = connections.get(keyboard);
  if (connection) connection.users++;
  else connection = open(keyboard as Keyboard & KeyboardDisposal);
  let connected = true;
  return () => {
    if (!connected) return;
    connected = false;
    if (--connection.users === 0) connection.close();
  };
}

function open(keyboard: Keyboard & KeyboardDisposal): Connection {
  let media: MediaQueryList | undefined;
  let active = true;
  const sync = () => {
    if (active) keyboard.setSystemMode(media?.matches ? "dark" : "light");
  };
  const unregister = keyboard[onKeyboardDispose](close);
  const connection = { users: 1, close };
  function close() {
    if (!active) return;
    active = false;
    connections.delete(keyboard);
    unregister();
    media?.removeEventListener("change", sync);
  }
  try {
    if (typeof globalThis.matchMedia === "function")
      media = globalThis.matchMedia("(prefers-color-scheme: dark)");
    connections.set(keyboard, connection);
    media?.addEventListener("change", sync);
    sync();
  } catch (error) {
    close();
    throw error;
  }
  return connection;
}
