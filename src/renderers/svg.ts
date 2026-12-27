import { applyPoint } from "../geometry/affine.js";
import {
  createViewport,
  pickViewportElement,
  resolveViewport,
} from "../geometry/viewport.js";
import { KeyvizError } from "../model/diagnostics.js";
import type { Point } from "../model/types.js";
import type { Scene } from "../scene/compile.js";
import { drawSvgElement, setSvgFocus, svgNode } from "./svg-drawing.js";
import type { SvgKey } from "./svg-drawing.js";
import type { KeyEvent, MountOptions, RendererCapabilities } from "./types.js";

export type { KeyEvent, MountOptions, RendererCapabilities } from "./types.js";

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
type Press = { node: SvgKey; target: Target; input: Input };

function lifecycle(message: string): never {
  throw new KeyvizError([
    { code: "INVALID_LIFECYCLE", severity: "error", message },
  ]);
}

function target(layout: string, node: SvgKey): Target {
  const { id, address, position, encoder } = node.element;
  return {
    layout,
    elementId: id,
    ...(address && { address }),
    ...(position && { position }),
    ...(encoder && { encoder }),
  };
}

function hasArea(svg: SVGSVGElement) {
  const { width, height } = svg.getBoundingClientRect();
  return width > 0 && height > 0;
}

class SvgMount {
  readonly #root: SVGSVGElement;
  readonly #interactive: boolean;
  readonly #onEvent: MountOptions["onEvent"];
  readonly #prefix: string;
  readonly #abort: AbortController;
  readonly #observer?: ResizeObserver;
  #scene: Scene;
  #nodes = new Map<string, SvgKey>();
  readonly #groups = new WeakMap<EventTarget, SvgKey>();
  readonly #presses = new Map<number | NonNullable<KeyEvent["key"]>, Press>();
  #focused: SvgKey | undefined;
  #hovered: SvgKey | undefined;
  #focusInput: KeyEvent["input"] = "programmatic";
  #serial = 0;
  #ready = false;
  #disposed = false;

  constructor(
    container: HTMLElement,
    scene: Scene,
    options: MountOptions,
    window: Window & typeof globalThis,
  ) {
    this.#scene = scene;
    this.#interactive = options.interactive === true;
    this.#onEvent = options.onEvent;
    this.#abort = new window.AbortController();
    // SVG fragment references share document IDs, even when views were built while detached.
    this.#prefix =
      "keyviz-" +
      Array.from(window.crypto.getRandomValues(new Uint32Array(4)), (word) =>
        word.toString(16).padStart(8, "0"),
      ).join("");
    const root = svgNode(container.ownerDocument, "svg", {
      width: "100%",
      height: "100%",
      preserveAspectRatio: "xMidYMid meet",
      role: this.#interactive ? "group" : "img",
    });
    this.#root = root;
    root.style.display = "block";
    root.style.overflow = "hidden";
    if (this.#interactive) root.setAttribute("tabindex", "-1");
    this.update(scene);
    if (this.#interactive) {
      this.#listen();
      this.#observer = new window.ResizeObserver(this.#resize);
    }
    try {
      container.append(root);
      this.#observer?.observe(root);
      this.#resize();
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  #emit(type: KeyEvent["type"], target: Target, input: Input) {
    this.#onEvent?.({ type, ...target, ...input });
  }

  #isCurrent(node: SvgKey) {
    return (
      !this.#disposed &&
      node.element.interactive &&
      this.#nodes.get(node.element.id) === node
    );
  }

  #eventNode(event: Event) {
    // Native events can target the group or one of its children (e.g. the hit path).
    for (const part of event.composedPath()) {
      if (part === this.#root) break;
      const node = this.#groups.get(part);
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

  #hover(node: SvgKey | undefined, boardPoint?: Point) {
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

  #takePresses(keep: (press: Press) => boolean) {
    const released: Press[] = [];
    for (const [token, press] of this.#presses) {
      if (!keep(press)) {
        this.#takePress(token);
        released.push(press);
      }
    }
    return released;
  }

  #emitReleases(released: readonly Press[]) {
    for (const press of released)
      this.#emit("release", press.target, press.input);
  }

  #resize = () => {
    if (!this.#interactive || this.#disposed) return;
    const ready = hasArea(this.#root);
    if (ready === this.#ready) return;
    this.#ready = ready;
    for (const { group, element } of this.#nodes.values()) {
      if (element.interactive)
        group.setAttribute("tabindex", ready ? "0" : "-1");
    }
    if (!ready) {
      const released = this.#takePresses(() => false);
      this.#focused?.group.blur();
      this.#hover(undefined);
      this.#emitReleases(released);
    }
  };

  #listen() {
    const on = <K extends keyof SVGElementEventMap>(
      type: K,
      listener: (event: SVGElementEventMap[K]) => void,
    ) =>
      this.#root.addEventListener(type, listener, {
        signal: this.#abort.signal,
      });
    on("focusin", (event) => {
      const node = this.#eventNode(event);
      if (!node || !hasArea(this.#root)) return;
      this.#focused = node;
      setSvgFocus(node, true);
      this.#emit("focus", target(this.#scene.layout, node), {
        input: this.#focusInput,
      });
    });
    on("focusout", (event) => {
      const node = this.#focused;
      if (node !== this.#eventNode(event) || !node) return;
      const previous = target(this.#scene.layout, node);
      this.#focused = undefined;
      setSvgFocus(node, false);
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
        node.group.focus({ preventScroll: true });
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
      if (
        (key !== "Enter" && key !== " ") ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      const node = this.#eventNode(event);
      if (!node || !hasArea(this.#root)) return;
      event.preventDefault();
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
    const next = new Map<string, SvgKey>();
    const nextElements = new Map(
      scene.elements.map((element) => [element.id, element]),
    );
    const stay = (node: SvgKey) =>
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
    for (const [id, node] of this.#nodes) {
      if (!sameLayout || !nextElements.has(id)) node.group.remove();
    }
    const { minX, minY, maxX, maxY } = scene.bounds;
    this.#root.setAttribute(
      "viewBox",
      `${minX} ${minY} ${maxX - minX} ${maxY - minY}`,
    );
    this.#root.setAttribute("aria-label", `Keyboard: ${scene.layout}`);
    this.#root.style.backgroundColor = scene.background ?? "";
    let sibling = this.#root.firstChild;
    for (const element of scene.elements) {
      let node = sameLayout ? this.#nodes.get(element.id) : undefined;
      if (!node) {
        const group = svgNode(this.#root.ownerDocument, "g", {
          "data-key-id": element.id,
        });
        node = {
          group,
          clipPrefix: `${this.#prefix}-${++this.#serial}`,
          element,
        };
        this.#groups.set(group, node);
      }
      drawSvgElement(
        node,
        element,
        this.#interactive,
        this.#ready,
        node === this.#focused,
      );
      if (sibling !== node.group) {
        if (node === this.#focused) {
          // Move unfocused siblings around the focused group; reparenting it can blur it.
          while (sibling && sibling !== node.group) {
            const displaced = sibling;
            sibling = sibling.nextSibling;
            this.#root.append(displaced);
          }
        } else {
          this.#root.insertBefore(node.group, sibling);
        }
      }
      sibling = node.group.nextSibling;
      next.set(element.id, node);
    }
    this.#nodes = next;
    this.#scene = scene;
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
      (survivor ? survivor.group : this.#root).focus({ preventScroll: true });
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

/** A responsive, flat SVG view of a compiled scene. */
export class SvgRenderer {
  #mount: SvgMount | undefined;

  get capabilities(): RendererCapabilities {
    return capabilities;
  }

  mount(
    container: HTMLElement,
    scene: Scene,
    options: MountOptions = {},
  ): void {
    if (this.#mount)
      lifecycle("Dispose the SVG renderer before mounting it again.");
    const window = container?.ownerDocument?.defaultView;
    if (!window || !(container instanceof window.HTMLElement))
      lifecycle(
        "Mount the SVG renderer on an HTML element in a browser document.",
      );
    this.#mount = new SvgMount(container, scene, options, window);
  }

  update(scene: Scene): void {
    if (!this.#mount) lifecycle("Mount the SVG renderer before updating it.");
    this.#mount.update(scene);
  }

  dispose(): void {
    const mount = this.#mount;
    this.#mount = undefined;
    mount?.dispose();
  }
}
