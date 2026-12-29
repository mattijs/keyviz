import { applyPoint } from "../geometry/affine.js";
import {
  createViewport,
  pickViewportElement,
  resolveViewport,
} from "../geometry/viewport.js";
import type { ResolvedViewport, Size } from "../geometry/viewport.js";
import { KeyvizError } from "../model/diagnostics.js";
import type { Point } from "../model/types.js";
import type { Scene, SceneElement } from "../scene/compile.js";
import type { KeyEvent, MountOptions, RendererCapabilities } from "./types.js";

const capabilities: RendererCapabilities = Object.freeze({
  interactive: true,
  svgExport: false,
  rasterExport: false,
  htmlExport: false,
});
const defaultViewport = createViewport();

type Input = Pick<KeyEvent, "input" | "key" | "pointerId" | "boardPoint">;
type Target = Pick<
  KeyEvent,
  "layout" | "elementId" | "address" | "position" | "encoder"
>;

type FocusableElement = Element & Pick<HTMLOrSVGElement, "focus" | "blur">;

export interface DomKey {
  readonly slot: Element;
  readonly control: FocusableElement;
  element: SceneElement;
}

export interface DomView<K extends DomKey> {
  readonly root: FocusableElement & ElementCSSInlineStyle;
  readonly board: Element;
  createKey(element: SceneElement, active: boolean): K;
  drawKey(node: K): void;
  setFocus(node: K, focused: boolean): void;
  drawScene?(scene: Scene): void;
  fit?(projection: ResolvedViewport | null): void;
}

type Press<K> = { node: K; target: Target; input: Input };

function lifecycle(message: string): never {
  throw new KeyvizError([
    { code: "INVALID_LIFECYCLE", severity: "error", message },
  ]);
}

function target(layout: string, node: DomKey): Target {
  const { id, address, position, encoder } = node.element;
  return {
    layout,
    elementId: id,
    ...(address && { address }),
    ...(position && { position }),
    ...(encoder && { encoder }),
  };
}

function hasArea(root: Element) {
  const { width, height } = root.getBoundingClientRect();
  return width > 0 && height > 0;
}

class DomMount<K extends DomKey> {
  readonly #view: DomView<K>;
  readonly #root: DomView<K>["root"];
  readonly #interactive: boolean;
  readonly #onEvent: MountOptions["onEvent"];
  readonly #abort: AbortController;
  readonly #observer?: ResizeObserver;
  #scene: Scene;
  #nodes = new Map<string, K>();
  readonly #controls = new WeakMap<EventTarget, K>();
  readonly #presses = new Map<
    number | NonNullable<KeyEvent["key"]>,
    Press<K>
  >();
  #focused: K | undefined;
  #hovered: K | undefined;
  #focusInput: KeyEvent["input"] = "programmatic";
  #ready = false;
  #disposed = false;

  constructor(
    container: HTMLElement,
    scene: Scene,
    options: MountOptions,
    window: Window & typeof globalThis,
    view: DomView<K>,
  ) {
    this.#scene = scene;
    this.#interactive = options.interactive === true;
    this.#onEvent = options.onEvent;
    this.#abort = new window.AbortController();
    this.#view = view;
    this.#root = view.root;
    this.#root.setAttribute("role", this.#interactive ? "group" : "img");
    if (this.#interactive) this.#root.setAttribute("tabindex", "-1");
    try {
      this.update(scene);
      if (this.#interactive) this.#listen();
      if (this.#interactive || view.fit)
        this.#observer = new window.ResizeObserver(this.#resize);
      container.append(this.#root);
      this.#observer?.observe(this.#root);
      this.#resize();
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  #emit(type: KeyEvent["type"], target: Target, input: Input) {
    this.#onEvent?.({ type, ...target, ...input });
  }

  #isCurrent(node: K) {
    return (
      !this.#disposed &&
      node.element.interactive &&
      this.#nodes.get(node.element.id) === node
    );
  }

  #eventNode(event: Event) {
    // Native events can target a control or one of its drawing children.
    for (const part of event.composedPath()) {
      if (part === this.#root) break;
      const node = this.#controls.get(part);
      if (node && this.#isCurrent(node)) return node;
    }
    return undefined;
  }

  #pointer(event: PointerEvent) {
    const size = this.#root.getBoundingClientRect();
    const projection = resolveViewport(
      defaultViewport,
      this.#scene.bounds,
      size,
    );
    const css = { x: event.clientX - size.left, y: event.clientY - size.top };
    const boardPoint = projection
      ? applyPoint(projection.inverse, css)
      : undefined;
    const element = pickViewportElement(
      defaultViewport,
      projection,
      { size, elements: this.#scene.elements },
      css,
    );
    return {
      node: element ? this.#nodes.get(element.id) : undefined,
      boardPoint,
    };
  }

  #hover(node: K | undefined, boardPoint?: Point) {
    const previous = this.#hovered;
    if (previous === node) return;
    this.#hovered = node;
    const input = {
      input: "pointer",
      ...(boardPoint && { boardPoint }),
    } as const;
    if (previous)
      this.#emit("leave", target(this.#scene.layout, previous), input);
    if (node && this.#isCurrent(node) && this.#hovered === node)
      this.#emit("enter", target(this.#scene.layout, node), input);
  }

  #takePress(token: number | NonNullable<KeyEvent["key"]>) {
    const press = this.#presses.get(token);
    this.#presses.delete(token);
    if (typeof token === "number" && this.#root.hasPointerCapture(token))
      this.#root.releasePointerCapture(token);
    return press;
  }

  #takePresses(keep: (press: Press<K>) => boolean) {
    const released: Press<K>[] = [];
    for (const [token, press] of this.#presses) {
      if (!keep(press)) {
        this.#takePress(token);
        released.push(press);
      }
    }
    return released;
  }

  #emitReleases(released: readonly Press<K>[]) {
    for (const press of released)
      this.#emit("release", press.target, press.input);
  }

  #fit(size: Size) {
    if (this.#view.fit)
      this.#view.fit(
        resolveViewport(defaultViewport, this.#scene.bounds, size),
      );
  }

  #resize = () => {
    if (this.#disposed) return;
    const size = this.#root.getBoundingClientRect();
    this.#fit(size);
    if (!this.#interactive) return;
    const ready = size.width > 0 && size.height > 0;
    if (ready === this.#ready) return;
    this.#ready = ready;
    for (const { control, element } of this.#nodes.values()) {
      if (element.interactive)
        control.setAttribute("tabindex", ready ? "0" : "-1");
    }
    if (!ready) {
      const released = this.#takePresses(() => false);
      this.#focused?.control.blur();
      this.#hover(undefined);
      this.#emitReleases(released);
    }
  };

  #listen() {
    const on = <K extends keyof GlobalEventHandlersEventMap>(
      type: K,
      listener: (event: GlobalEventHandlersEventMap[K]) => void,
    ) =>
      this.#root.addEventListener(type, listener as EventListener, {
        signal: this.#abort.signal,
      });
    on("focusin", (event) => {
      const node = this.#eventNode(event);
      const root = this.#root.getRootNode() as Document | ShadowRoot;
      if (!node || root.activeElement !== node.control || !hasArea(this.#root))
        return;
      this.#focused = node;
      this.#view.setFocus(node, true);
      this.#emit("focus", target(this.#scene.layout, node), {
        input: this.#focusInput,
      });
    });
    on("focusout", (event) => {
      const node = this.#focused;
      if (!event.isTrusted || node !== this.#eventNode(event) || !node) return;
      const previous = target(this.#scene.layout, node);
      this.#focused = undefined;
      this.#view.setFocus(node, false);
      // Keyboard presses follow focus; captured pointers own their presses independently.
      this.#emitReleases(
        this.#takePresses(
          ({ node: owner, input }) =>
            owner !== node || input.input !== "keyboard",
        ),
      );
      this.#emit("blur", previous, { input: this.#focusInput });
    });
    on("pointermove", (event) => {
      if (event.pointerType === "touch") return;
      const { node, boardPoint } = this.#pointer(event);
      this.#hover(node, boardPoint);
    });
    on("pointerleave", (event) =>
      this.#hover(undefined, this.#pointer(event).boardPoint),
    );
    on("pointerdown", (event) => {
      if (
        event.button !== 0 ||
        event.defaultPrevented ||
        this.#presses.has(event.pointerId)
      )
        return;
      const { node, boardPoint } = this.#pointer(event);
      if (!node || !boardPoint) return;
      this.#focusInput = "pointer";
      try {
        node.control.focus({ preventScroll: true });
      } finally {
        this.#focusInput = "programmatic";
      }
      if (!this.#isCurrent(node)) return;
      // Capture to the root, not a replaceable drawing node, so releases outside the board balance presses.
      if (event.isTrusted) this.#root.setPointerCapture(event.pointerId);
      const input = {
        input: "pointer",
        pointerId: event.pointerId,
        boardPoint,
      } as const;
      const press = { node, target: target(this.#scene.layout, node), input };
      this.#presses.set(event.pointerId, press);
      this.#emit("press", press.target, input);
    });
    on("pointerup", (event) => {
      const press = this.#takePress(event.pointerId);
      if (!press) return;
      const { node, boardPoint } = this.#pointer(event);
      this.#emit("release", press.target, {
        ...press.input,
        ...(boardPoint && { boardPoint }),
      });
      if (node === press.node && this.#isCurrent(node) && boardPoint)
        this.#emit("activate", target(this.#scene.layout, node), {
          input: "pointer",
          boardPoint,
        });
    });
    const cancel = (event: PointerEvent) => {
      const press = this.#takePress(event.pointerId);
      if (press) this.#emitReleases([press]);
    };
    on("pointercancel", cancel);
    on("lostpointercapture", cancel);
    on("keydown", (event) => {
      const key = event.key;
      if ((key !== "Enter" && key !== " ") || event.defaultPrevented) return;
      const node = this.#eventNode(event);
      if (!node || !hasArea(this.#root)) return;
      const modified =
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
      // A native button would synthesize a detail-zero click even for modified
      // activation keys. Leave the key event available to host listeners.
      if (!modified || node.control.localName === "button")
        event.preventDefault();
      if (modified) return;
      if (event.repeat || this.#presses.has(key)) return;
      const input = { input: "keyboard", key } as const;
      const press = { node, target: target(this.#scene.layout, node), input };
      this.#presses.set(key, press);
      this.#emit("press", press.target, input);
      if (
        key === "Enter" &&
        this.#presses.get(key) === press &&
        this.#isCurrent(node)
      )
        this.#emit("activate", target(this.#scene.layout, node), {
          input: "keyboard",
        });
    });
    on("keyup", (event) => {
      const key = event.key;
      if (key !== "Enter" && key !== " ") return;
      const press = this.#takePress(key);
      if (!press) return;
      const prevented = event.defaultPrevented;
      event.preventDefault();
      this.#emitReleases([press]);
      const node = this.#eventNode(event);
      if (
        !prevented &&
        key === " " &&
        node === press.node &&
        this.#focused === node &&
        hasArea(this.#root)
      )
        this.#emit("activate", target(this.#scene.layout, node), {
          input: "keyboard",
        });
    });
    on("click", (event) => {
      // Pointer activation already occurred on pointerup. Detail-zero clicks support AT and host-dispatched activation.
      if (event.detail !== 0 || event.defaultPrevented || !hasArea(this.#root))
        return;
      const node = this.#eventNode(event);
      if (node)
        this.#emit("activate", target(this.#scene.layout, node), {
          input: "programmatic",
        });
    });
  }

  update(scene: Scene) {
    if (scene === this.#scene && this.#nodes.size) return;
    const previous = this.#scene;
    const sameLayout = scene.layout === previous.layout;
    const next = new Map<string, K>();
    const nextElements = new Map(
      scene.elements.map((element) => [element.id, element]),
    );
    const stay = (node: K) =>
      sameLayout && nextElements.get(node.element.id)?.interactive === true;
    const released = this.#takePresses(({ node }) => stay(node));
    const lostFocus =
      this.#focused && !stay(this.#focused) ? this.#focused : undefined;
    const lostHover =
      this.#hovered && !stay(this.#hovered) ? this.#hovered : undefined;
    const blur = lostFocus && target(previous.layout, lostFocus);
    const leave = lostHover && target(previous.layout, lostHover);
    if (lostFocus) this.#focused = undefined;
    if (lostHover) this.#hovered = undefined;
    const { board } = this.#view;
    for (const [id, node] of this.#nodes) {
      const element = nextElements.get(id);
      if (
        !sameLayout ||
        !element ||
        element.interactive !== node.element.interactive
      )
        node.slot.remove();
    }
    this.#view.drawScene?.(scene);
    this.#root.setAttribute("aria-label", `Keyboard: ${scene.layout}`);
    this.#root.style.backgroundColor = scene.background ?? "";
    let sibling = board.firstChild;
    for (const element of scene.elements) {
      let node = sameLayout ? this.#nodes.get(element.id) : undefined;
      const active = this.#interactive && element.interactive;
      if (!node || node.element.interactive !== element.interactive) {
        node = this.#view.createKey(element, active);
        node.control.setAttribute("data-key-id", element.id);
        if (!active) node.control.setAttribute("aria-hidden", "true");
        this.#controls.set(node.control, node);
      }
      node.element = element;
      if (active) {
        node.control.setAttribute("tabindex", this.#ready ? "0" : "-1");
        node.control.setAttribute("aria-label", element.accessibleName);
        node.control.setAttribute("aria-pressed", String(element.selected));
        if (element.highlightLabels.length)
          node.control.setAttribute(
            "aria-description",
            element.highlightLabels.join(", "),
          );
        else node.control.removeAttribute("aria-description");
      }
      this.#view.drawKey(node);
      this.#view.setFocus(node, node === this.#focused);
      if (sibling !== node.slot) {
        if (node === this.#focused) {
          // Move unfocused siblings around the focused key; reparenting it can blur it.
          while (sibling && sibling !== node.slot) {
            const displaced = sibling;
            sibling = sibling.nextSibling;
            board.append(displaced);
          }
        } else {
          board.insertBefore(node.slot, sibling);
        }
      }
      sibling = node.slot.nextSibling;
      next.set(element.id, node);
    }
    this.#nodes = next;
    this.#scene = scene;
    if (this.#view.fit && this.#root.parentNode)
      this.#fit(this.#root.getBoundingClientRect());
    const focusRoot = this.#root.getRootNode() as Document | ShadowRoot;
    const activeBeforeEvents = focusRoot.activeElement;
    this.#emitReleases(released);
    if (leave) this.#emit("leave", leave, { input: "pointer" });
    if (blur) {
      this.#emit("blur", blur, { input: "programmatic" });
      if (
        this.#disposed ||
        this.#scene !== scene ||
        this.#focused ||
        focusRoot.activeElement !== activeBeforeEvents ||
        !hasArea(this.#root)
      )
        return;
      const oldOrder = previous.elements;
      const index = oldOrder.findIndex(({ id }) => id === blur.elementId);
      const survivor =
        sameLayout &&
        [...oldOrder.slice(index + 1), ...oldOrder.slice(0, index).reverse()]
          .map(({ id }) => next.get(id))
          .find((node) => node?.element.interactive);
      (survivor ? survivor.control : this.#root).focus({ preventScroll: true });
    }
  }

  dispose() {
    this.#disposed = true;
    this.#abort.abort();
    this.#observer?.disconnect();
    const released = this.#takePresses(() => false);
    const focused = this.#focused;
    this.#root.remove();
    this.#nodes.clear();
    this.#emitReleases(released);
    if (focused)
      this.#emit("blur", target(this.#scene.layout, focused), {
        input: "programmatic",
      });
  }
}

export class DomRenderer<K extends DomKey> {
  #mount: DomMount<K> | undefined;
  readonly #name: string;
  readonly #createView: (document: Document) => DomView<K>;

  constructor(name: string, createView: (document: Document) => DomView<K>) {
    this.#name = name;
    this.#createView = createView;
  }

  get capabilities(): RendererCapabilities {
    return capabilities;
  }

  mount(
    container: HTMLElement,
    scene: Scene,
    options: MountOptions = {},
  ): void {
    if (this.#mount)
      lifecycle(`Dispose the ${this.#name} renderer before mounting it again.`);
    const window = container?.ownerDocument?.defaultView;
    if (!window || !(container instanceof window.HTMLElement))
      lifecycle(
        `Mount the ${this.#name} renderer on an HTML element in a browser document.`,
      );
    const view = this.#createView(container.ownerDocument);
    this.#mount = new DomMount(container, scene, options, window, view);
  }

  update(scene: Scene): void {
    if (!this.#mount)
      lifecycle(`Mount the ${this.#name} renderer before updating it.`);
    this.#mount.update(scene);
  }

  dispose(): void {
    const mount = this.#mount;
    this.#mount = undefined;
    mount?.dispose();
  }
}
