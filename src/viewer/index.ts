import type { Highlight } from "../appearance/highlights.js";
import type { Theme } from "../appearance/theme.js";
import { createKeyboard } from "../controller/index.js";
import type { Keyboard, KeyboardOptions } from "../controller/index.js";
import { attachedViews } from "../controller/attached-views.js";
import type {
  AttachedViews,
  PrepareView,
} from "../controller/attached-views.js";
import {
  ColorModeToggle,
  LayerSelector,
  ThemeSelector,
} from "../controls/index.js";
import type { Control } from "../controls/index.js";
import { invalidOption, optionFields } from "../model/option-fields.js";
import { diagnostic, KeyvizError } from "../model/diagnostics.js";
import type { Id } from "../model/types.js";
import type { KeyEvent, MountOptions, Renderer } from "../renderers/types.js";
import { compileScene } from "../scene/compile.js";
import type { Scene } from "../scene/compile.js";
import { reduceState } from "../state/keyboard.js";
import type { KeyboardState } from "../state/keyboard.js";
import { connectSystemColorMode } from "./system-color-mode.js";

export { connectSystemColorMode };
export type { Renderer } from "../renderers/types.js";

export interface AttachOptions extends MountOptions {
  readonly selectOnActivate?: boolean;
}

interface ViewCommands {
  setHighlights(highlights: readonly Highlight[]): void;
  setPressed(ids: readonly Id[]): void;
}

export interface Attachment extends ViewCommands {
  (): void;
}

export interface Viewer extends Control, ViewCommands {
  readonly keyboard: Keyboard;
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
): Attachment {
  if (viewerOwned.has(renderer)) lifecycle("The viewer owns this renderer.");
  return attachView(keyboard, renderer, host, readMountOptions(options));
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
): Attachment {
  if (attached.has(renderer))
    lifecycle("Detach the renderer before attaching it again.");
  if (!(attachedViews in keyboard))
    lifecycle("Attach a keyboard created by createKeyboard.");
  const views = (keyboard as Keyboard & AttachedViews)[attachedViews];
  htmlHost(host);

  // A dedicated mount point scopes Escape even when the supplied host also
  // contains unrelated controls, and when keyboard focus falls back to the view root.
  const mountPoint = host.ownerDocument.createElement("div");
  mountPoint.style.width = mountPoint.style.height = "100%";
  const { interactive, onEvent, selectOnActivate } = options;
  const presses = new Map<Token, Target>();
  let hostPressed: readonly Id[] = [];
  let local = views.getState();
  let scene = keyboard.getSnapshot().scene;
  let liveIds = interactiveIds(scene);
  let active = true;
  let deferred: KeyEvent[] = [];
  let mounted = false;

  function live(target: Target) {
    return target.layout === scene.layout && liveIds.has(target.elementId);
  }

  function pressIds(host: readonly Id[], owners: ReadonlyMap<Token, Target>) {
    return [
      ...host,
      ...Array.from(owners.values(), ({ elementId }) => elementId),
    ];
  }

  function paint(next: KeyboardState, drawing: Scene) {
    local = next;
    if (drawing === scene) return;
    scene = drawing;
    if (mounted) renderer.update(drawing);
  }

  function paintLocal(next: KeyboardState) {
    if (next !== local) paint(next, compileScene(next));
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
        if (type === "enter" || local.state.hovered === id)
          paintLocal(
            reduceState(local, {
              type: "setHover",
              ...(type === "enter" ? { id } : {}),
            }),
          );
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
        paintLocal(
          reduceState(local, {
            type: "setPressed",
            ids: pressIds(hostPressed, presses),
          }),
        );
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
    if (mounted && !views.isNotifying() && !deferred.length) {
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

  const prepare: PrepareView = (shared, sharedScene) => {
    const ids = interactiveIds(sharedScene);
    const sameLayout = scene.layout === sharedScene.layout;
    const keep = (id: Id) => sameLayout && ids.has(id);
    const keptHost = hostPressed.filter(keep);
    const keptPresses = new Map(
      [...presses].filter(([, target]) => keep(target.elementId)),
    );
    const { hovered, highlights } = local.state;
    const groups = sameLayout
      ? highlights
      : highlights.filter(({ query }) => query !== undefined);
    let next = shared;
    if (groups.length)
      next = reduceState(next, { type: "setHighlights", highlights: groups });
    if (hovered !== undefined && keep(hovered))
      next = reduceState(next, { type: "setHover", id: hovered });
    if (keptHost.length || keptPresses.size)
      next = reduceState(next, {
        type: "setPressed",
        ids: pressIds(keptHost, keptPresses),
      });
    const drawing = next === shared ? sharedScene : compileScene(next);
    return () => {
      if (!active) return;
      liveIds = ids;
      hostPressed = keptHost;
      for (const token of presses.keys())
        if (!keptPresses.has(token)) presses.delete(token);
      paint(next, drawing);
    };
  };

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

  const unsubscribe = views.subscribe(prepare);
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
    }
  }

  try {
    host.append(mountPoint);
    const initial = scene;
    renderer.mount(mountPoint, initial, {
      ...(interactive === undefined ? {} : { interactive }),
      onEvent: receive,
    });
    mounted = true;
    if (interactive) mountPoint.addEventListener("keydown", escape);
    if (scene !== initial) renderer.update(scene);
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
  function checkLocal() {
    if (!active) lifecycle("The view has been detached.");
    views.checkMutation();
  }
  return Object.assign(detach, {
    setHighlights(highlights: readonly Highlight[]) {
      checkLocal();
      paintLocal(reduceState(local, { type: "setHighlights", highlights }));
    },
    setPressed(ids: readonly Id[]) {
      checkLocal();
      const host = reduceState(local, { type: "setPressed", ids }).state
        .pressed;
      const next = reduceState(local, {
        type: "setPressed",
        ids: pressIds(host, presses),
      });
      hostPressed = host;
      paintLocal(next);
    },
  });
}

function interactiveIds(scene: Scene): ReadonlySet<Id> {
  return new Set(
    scene.elements.filter(({ interactive }) => interactive).map(({ id }) => id),
  );
}

export function createViewer(options: ViewerOptions): Viewer {
  optionFields(
    options,
    [],
    [
      "layout",
      "keymap",
      "layer",
      "appearance",
      "systemMode",
      "renderer",
      "mountOptions",
      "controls",
    ],
  );
  const {
    renderer,
    mountOptions: rawMountOptions,
    controls: controlOptions,
    ...keyboardOptions
  } = options;
  if (
    !renderer ||
    typeof renderer.mount !== "function" ||
    typeof renderer.update !== "function" ||
    typeof renderer.dispose !== "function"
  )
    invalidOption(["renderer"], "Supply a renderer instance.");
  if (attached.has(renderer) || viewerOwned.has(renderer))
    lifecycle("The renderer already belongs to a view.");
  const mountOptions = readMountOptions(rawMountOptions);
  const fields = optionFields(
    controlOptions === undefined ? {} : controlOptions,
    ["controls"],
    ["layers", "colorMode", "themes"],
  );
  for (const name of ["layers", "colorMode"]) {
    if (fields[name] !== undefined && typeof fields[name] !== "boolean")
      invalidOption(["controls", name], "Use a boolean control option.");
  }
  const keyboard = createKeyboard(keyboardOptions);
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
  const views = (keyboard as Keyboard & AttachedViews)[attachedViews];
  let attachment: Attachment | undefined;
  let state: "new" | "mounting" | "mounted" | "disposed" = "new";
  function mountedView() {
    if (state !== "mounted" || !attachment)
      lifecycle("Mount the viewer before changing view-local state.");
    return attachment;
  }
  function dispose() {
    if (state === "disposed") return;
    if (state === "mounting")
      lifecycle("Cannot dispose the viewer while it is mounting.");
    if (views.isNotifying())
      lifecycle("Cannot dispose the viewer during subscriber notification.");
    teardown();
  }

  function teardown() {
    state = "disposed";
    attachment = undefined;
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
    setHighlights(highlights: readonly Highlight[]) {
      mountedView().setHighlights(highlights);
    },
    setPressed(ids: readonly Id[]) {
      mountedView().setPressed(ids);
    },
    mount(host: HTMLElement) {
      if (state !== "new") lifecycle("A viewer can only be mounted once.");
      if (views.isNotifying())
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
        attachment = attachView(
          keyboard,
          renderer,
          board,
          mountOptions,
          releaseRenderer,
        );
        cleanup.push(attachment);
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
