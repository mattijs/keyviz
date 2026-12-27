import type { Keyboard, Snapshot } from "../controller/index.js";
import { viewInteraction } from "../controller/view-interaction.js";
import type { ViewInteractionOwner } from "../controller/view-interaction.js";
import { diagnostic, KeyvizError } from "../model/diagnostics.js";
import type { Id } from "../model/types.js";
import type { KeyEvent, MountOptions, Renderer } from "../renderers/types.js";

export type { Renderer } from "../renderers/types.js";

export interface AttachOptions extends MountOptions {
  readonly selectOnActivate?: boolean;
}

const attached = new WeakSet<Renderer>();

type Target = Pick<KeyEvent, "layout" | "elementId">;
type Token = number | NonNullable<KeyEvent["key"]>;

function lifecycle(message: string): never {
  throw new KeyvizError([diagnostic("INVALID_LIFECYCLE", [], message)]);
}

export function attach(
  keyboard: Keyboard,
  renderer: Renderer,
  host: HTMLElement,
  options: AttachOptions = {},
): () => void {
  if (attached.has(renderer))
    lifecycle("Detach the renderer before attaching it again.");
  if (!(viewInteraction in keyboard))
    lifecycle("Attach a keyboard created by createKeyboard.");
  const interaction = (keyboard as Keyboard & ViewInteractionOwner)[
    viewInteraction
  ];
  const view = {};
  const window = host?.ownerDocument?.defaultView;
  if (!window || !(host instanceof window.HTMLElement))
    lifecycle("Attach the renderer to an HTML element in a browser document.");

  // A dedicated mount point scopes Escape even when the supplied host also
  // contains unrelated controls, and when keyboard focus falls back to the view root.
  const mountPoint = host.ownerDocument.createElement("div");
  mountPoint.style.width = mountPoint.style.height = "100%";
  const { interactive, onEvent, selectOnActivate } = options;
  const presses = new Map<Token, Target>();
  let scene = keyboard.getSnapshot().scene;
  let liveIds = interactiveIds(scene);
  let active = true;
  let deferred: KeyEvent[] = [];
  let mounted = false;

  function live(target: Target) {
    return target.layout === scene.layout && liveIds.has(target.elementId);
  }

  function sendPresses() {
    interaction.apply(view, {
      type: "pressed",
      ids: [...presses.values()].map(({ elementId }) => elementId),
    });
  }

  function bridge(event: KeyEvent) {
    const { elementId: id, layout, type } = event;
    if (!live(event)) return;
    switch (type) {
      case "activate":
        if (selectOnActivate) keyboard.select([id]);
        break;
      case "enter":
      case "leave":
        interaction.apply(view, {
          type: "hovered",
          id,
          active: type === "enter",
        });
        break;
      case "focus":
      case "blur":
        interaction.apply(view, {
          type: "focused",
          id,
          active: type === "focus",
        });
        break;
      case "press":
      case "release": {
        const token = event.input === "pointer" ? event.pointerId : event.key;
        if (token === undefined) return;
        const previous = presses.get(token);
        if (type === "press" && !previous)
          presses.set(token, { elementId: id, layout });
        else if (
          type === "release" &&
          previous?.elementId === id &&
          previous.layout === layout
        )
          presses.delete(token);
        else return;
        sendPresses();
        break;
      }
    }
  }

  function deliver(event: KeyEvent) {
    if (!active) return;
    try {
      bridge(event);
    } finally {
      if (active) onEvent?.(event);
    }
  }

  function receive(event: KeyEvent) {
    if (!active || interactive !== true) return;
    if (mounted && !interaction.isNotifying() && !deferred.length) {
      deliver(event);
      return;
    }
    // Removing a key can cause real release/blur/fallback-focus events during
    // update. Deliver them outside the controller's current notification.
    if (!deferred.length)
      queueMicrotask(() => {
        const events = deferred;
        deferred = [];
        const errors: unknown[] = [];
        for (const next of events) {
          try {
            deliver(next);
          } catch (error) {
            errors.push(error);
          }
        }
        if (errors.length)
          throw new AggregateError(errors, "Attached view events failed.");
      });
    deferred.push(event);
  }

  function update(next: Snapshot) {
    if (!active || !mounted || scene === next.scene) return;
    scene = next.scene;
    liveIds = interactiveIds(scene);
    for (const [token, target] of presses)
      if (!live(target)) presses.delete(token);
    renderer.update(scene);
  }

  function escape(event: KeyboardEvent) {
    if (
      event.key !== "Escape" ||
      event.defaultPrevented ||
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      !mountPoint.matches(":focus-within") ||
      !keyboard.getSnapshot().state.selected.length
    )
      return;
    event.preventDefault();
    keyboard.select([]);
  }

  const unsubscribe = keyboard.subscribe(update);
  attached.add(renderer);
  function detach() {
    if (!active) return;
    active = false;
    deferred = [];
    presses.clear();
    unsubscribe();
    mountPoint.removeEventListener("keydown", escape);
    try {
      if (mounted) renderer.dispose();
    } finally {
      attached.delete(renderer);
      mountPoint.remove();
      interaction.apply(view, { type: "detach" });
    }
  }

  try {
    host.append(mountPoint);
    renderer.mount(mountPoint, scene, {
      ...(interactive === undefined ? {} : { interactive }),
      onEvent: receive,
    });
    mounted = true;
    if (interactive) mountPoint.addEventListener("keydown", escape);
    update(keyboard.getSnapshot());
  } catch (error) {
    detach();
    throw error;
  }
  return detach;
}

function interactiveIds(scene: Snapshot["scene"]): ReadonlySet<Id> {
  return new Set(
    scene.elements.filter(({ interactive }) => interactive).map(({ id }) => id),
  );
}
