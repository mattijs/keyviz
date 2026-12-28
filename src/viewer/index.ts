import type { Theme } from "../appearance/theme.js";
import { createKeyboard } from "../controller/index.js";
import type { Keyboard, Snapshot } from "../controller/index.js";
import { viewInteraction } from "../controller/view-interaction.js";
import type { ViewInteractionOwner } from "../controller/view-interaction.js";
import {
  ColorModeToggle,
  LayerSelector,
  ThemeSelector,
} from "../controls/index.js";
import type { Control } from "../controls/index.js";
import { invalidOption, optionFields } from "../controls/options.js";
import { diagnostic, KeyvizError } from "../model/diagnostics.js";
import type { Id } from "../model/types.js";
import type { KeyEvent, MountOptions, Renderer } from "../renderers/types.js";
import type { KeyboardOptions } from "../state/keyboard.js";
import { connectSystemColorMode } from "./system-color-mode.js";

export { connectSystemColorMode };
export type { Renderer } from "../renderers/types.js";

export interface AttachOptions extends MountOptions {
  readonly selectOnActivate?: boolean;
}

export interface ViewerOptions extends KeyboardOptions {
  renderer: Renderer;
  mountOptions?: AttachOptions;
  controls?: {
    layers?: boolean;
    colorMode?: boolean;
    themes?: readonly Theme[] | false;
  };
}

const attached = new WeakSet<Renderer>();
const viewerOwned = new WeakSet<Renderer>();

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
  if (viewerOwned.has(renderer)) lifecycle("The viewer owns this renderer.");
  return attachView(keyboard, renderer, host, options);
}

function htmlHost(host: HTMLElement) {
  const window = host?.ownerDocument?.defaultView;
  if (!window || !(host instanceof window.HTMLElement))
    lifecycle("Mount the renderer in an HTML element in a browser document.");
}

function attachView(
  keyboard: Keyboard,
  renderer: Renderer,
  host: HTMLElement,
  options: AttachOptions,
  disposeOwnedRenderer?: () => void,
): () => void {
  if (attached.has(renderer))
    lifecycle("Detach the renderer before attaching it again.");
  if (!(viewInteraction in keyboard))
    lifecycle("Attach a keyboard created by createKeyboard.");
  const interaction = (keyboard as Keyboard & ViewInteractionOwner)[
    viewInteraction
  ];
  const view = {};
  htmlHost(host);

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
      if (disposeOwnedRenderer) disposeOwnedRenderer();
      else if (mounted) renderer.dispose();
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
    try {
      detach();
    } catch (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        "Mount and renderer cleanup failed.",
      );
    }
    throw error;
  }
  return detach;
}

function interactiveIds(scene: Snapshot["scene"]): ReadonlySet<Id> {
  return new Set(
    scene.elements.filter(({ interactive }) => interactive).map(({ id }) => id),
  );
}

export function createViewer(
  options: ViewerOptions,
): Control & { readonly keyboard: Keyboard } {
  optionFields(
    options,
    [],
    [
      "layout",
      "keymap",
      "layer",
      "appearance",
      "systemMode",
      "highlights",
      "renderer",
      "mountOptions",
      "controls",
    ],
  );
  const { renderer } = options;
  if (
    !renderer ||
    typeof renderer.mount !== "function" ||
    typeof renderer.update !== "function" ||
    typeof renderer.dispose !== "function"
  )
    invalidOption(["renderer"], "Supply a renderer instance.");
  if (attached.has(renderer) || viewerOwned.has(renderer))
    lifecycle("The renderer already belongs to a view.");
  const mountOptions = readMountOptions(options.mountOptions);
  const fields = optionFields(
    options.controls === undefined ? {} : options.controls,
    ["controls"],
    ["layers", "colorMode", "themes"],
  );
  for (const name of ["layers", "colorMode"]) {
    if (fields[name] !== undefined && typeof fields[name] !== "boolean")
      invalidOption(["controls", name], "Use a boolean control option.");
  }
  const keyboard = createKeyboard(options);
  const controls: Control[] = [];
  try {
    if (fields.layers) controls.push(new LayerSelector(keyboard));
    if (fields.colorMode) controls.push(new ColorModeToggle(keyboard));
    if (fields.themes !== false && fields.themes !== undefined)
      controls.push(
        new ThemeSelector(keyboard, {
          themes: fields.themes as readonly Theme[],
        }),
      );
  } catch (error) {
    keyboard.dispose();
    throw error;
  }

  viewerOwned.add(renderer);
  let released = false;
  function releaseRenderer() {
    if (released) return;
    released = true;
    try {
      renderer.dispose();
    } finally {
      viewerOwned.delete(renderer);
    }
  }

  const cleanup = [() => keyboard.dispose(), releaseRenderer];
  const interaction = (keyboard as Keyboard & ViewInteractionOwner)[
    viewInteraction
  ];
  let state: "new" | "mounting" | "mounted" | "disposed" = "new";
  function dispose() {
    if (state === "disposed") return;
    if (state === "mounting")
      lifecycle("Cannot dispose the viewer while it is mounting.");
    if (interaction.isNotifying())
      lifecycle("Cannot dispose the viewer during subscriber notification.");
    teardown();
  }

  function teardown() {
    state = "disposed";
    const errors: unknown[] = [];
    while (cleanup.length) {
      try {
        cleanup.pop()!();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw new AggregateError(errors, "Viewer cleanup failed.");
  }

  return Object.freeze({
    keyboard,
    dispose,
    mount(host: HTMLElement) {
      if (state !== "new") lifecycle("A viewer can only be mounted once.");
      if (interaction.isNotifying())
        lifecycle("Cannot mount the viewer during subscriber notification.");
      state = "mounting";
      try {
        htmlHost(host);
        cleanup.push(connectSystemColorMode(keyboard));
        let board = host;
        let toolbar: HTMLElement | undefined;
        if (controls.length) {
          const document = host.ownerDocument;
          const root = document.createElement("div");
          root.style.display = "flex";
          root.style.flexDirection = "column";
          root.style.width = root.style.height = "100%";
          board = document.createElement("div");
          board.style.flex = "1";
          board.style.minHeight = "0";
          toolbar = document.createElement("div");
          toolbar.className = "keyviz-viewer-controls";
          toolbar.setAttribute("role", "group");
          toolbar.setAttribute("aria-label", "Keyboard controls");
          root.append(toolbar, board);
          cleanup.push(() => root.remove());
          host.append(root);
        }
        cleanup.push(
          attachView(keyboard, renderer, board, mountOptions, releaseRenderer),
        );
        if (toolbar) {
          for (const control of controls) {
            control.mount(toolbar);
            cleanup.push(() => control.dispose());
          }
        }
        state = "mounted";
      } catch (error) {
        try {
          teardown();
        } catch (cleanupError) {
          throw new AggregateError(
            [error, cleanupError],
            "Mount and viewer cleanup failed.",
          );
        }
        throw error;
      }
    },
  });
}

function readMountOptions(input: AttachOptions | undefined): AttachOptions {
  const fields = optionFields(
    input === undefined ? {} : input,
    ["mountOptions"],
    ["interactive", "selectOnActivate", "onEvent"],
  );
  for (const name of ["interactive", "selectOnActivate"]) {
    if (fields[name] !== undefined && typeof fields[name] !== "boolean")
      invalidOption(["mountOptions", name], "Use a boolean mount option.");
  }
  if (fields.onEvent !== undefined && typeof fields.onEvent !== "function")
    invalidOption(["mountOptions", "onEvent"], "Supply an event callback.");
  return fields as AttachOptions;
}
