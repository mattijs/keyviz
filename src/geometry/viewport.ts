import { diagnostic, KeyvizError } from "../model/diagnostics.js";
import type { Path } from "../model/diagnostics.js";
import type { Point } from "../model/types.js";
import { applyPoint, invert } from "./affine.js";
import type { Matrix } from "./affine.js";
import { unionBounds } from "./bounds.js";
import type { Bounds } from "./bounds.js";
import { outlineMeetsBounds } from "./overlap.js";
import { containsWorldPoint, pickElementWhere } from "./pick.js";
import type { GeometryElement } from "./resolve.js";

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Viewport {
  readonly frame?: Bounds;
  readonly crop?: Bounds;
  readonly visibleKeys?: readonly string[];
  readonly zoom: number;
  readonly pan: Readonly<Point>;
}

export interface ViewportControls {
  getViewport(): Viewport;
  setZoom(factor: number, anchor?: Readonly<Point>): void;
  panBy(dx: number, dy: number): void;
  fitKeys(
    ids: readonly string[],
    options?: { readonly padding?: number },
  ): void;
  cropTo(bounds: Bounds | null): void;
  setVisibleKeys(ids: readonly string[] | null): void;
  resetViewport(): void;
}

export interface ResolvedViewport {
  readonly matrix: Matrix;
  readonly inverse: Matrix;
  readonly clip: Bounds | null;
}

type Target = Pick<GeometryElement, "id" | "interactive" | "worldBounds">;

export interface ViewportContext<T = Target> {
  readonly bounds: Bounds;
  readonly size: Size;
  readonly elements: readonly T[];
}

export type ViewportAction =
  | { type: "setZoom"; zoom: number; anchor?: Readonly<Point> }
  | { type: "panBy"; dx: number; dy: number }
  | { type: "fitKeys"; ids: readonly string[]; padding?: number }
  | { type: "cropTo"; bounds: Bounds | null }
  | { type: "setVisibleKeys"; ids: readonly string[] | null }
  | { type: "resetViewport" };

const defaults: Viewport = Object.freeze({
  zoom: 1,
  pan: Object.freeze({ x: 0, y: 0 }),
});

export function createViewport(): Viewport {
  return defaults;
}

function reject(path: Path, message: string): never {
  throw new KeyvizError([diagnostic("INVALID_VIEWPORT", path, message)]);
}

function checkBounds(bounds: Bounds, path: Path): void {
  if (bounds === null || typeof bounds !== "object")
    reject(path, "Supply a bounds object.");
  const { minX, minY, maxX, maxY } = bounds;
  if (
    ![minX, minY, maxX, maxY, maxX - minX, maxY - minY].every(
      Number.isFinite,
    ) ||
    maxX <= minX ||
    maxY <= minY
  )
    reject(path, "Supply finite, ordered bounds with positive area.");
}

function checkSize({ width, height }: Size): void {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 0 ||
    height < 0
  )
    reject(["size"], "Supply finite, nonnegative host dimensions.");
}

export function fitViewport(bounds: Bounds, size: Size): Matrix | null {
  checkBounds(bounds, []);
  checkSize(size);
  const { minX, minY, maxX, maxY } = bounds;
  const { width, height } = size;
  const worldWidth = maxX - minX;
  const worldHeight = maxY - minY;
  if (width === 0 || height === 0) return null;

  const scale = Math.min(width / worldWidth, height / worldHeight);
  // Align the frame midpoint with the host midpoint directly. Reconstructing
  // it from the measured span and minimum introduces an extra cancellation.
  const tx = width / 2 - (minX / 2 + maxX / 2) * scale;
  const ty = height / 2 - (minY / 2 + maxY / 2) * scale;
  const fit: Matrix = [scale, 0, 0, scale, tx, ty];
  if (!invert(fit))
    reject([], "Fit must produce a finite invertible transform.");
  return fit;
}

function finitePoint(point: Readonly<Point>): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

function clipBounds(host: Bounds, crop: Bounds | undefined): Bounds | null {
  if (!crop) return host;
  const minX = Math.max(host.minX, crop.minX);
  const minY = Math.max(host.minY, crop.minY);
  const maxX = Math.min(host.maxX, crop.maxX);
  const maxY = Math.min(host.maxY, crop.maxY);
  return maxX > minX && maxY > minY ? { minX, minY, maxX, maxY } : null;
}

function unproject(
  matrix: Matrix,
  inverse: Matrix,
  point: Readonly<Point>,
): Point {
  // Subtract the translation before scaling to retain shared edges when the
  // inverse would round multiplication and addition separately.
  const x = (point.x - matrix[4]) / matrix[0];
  const y = (point.y - matrix[5]) / matrix[3];
  return Number.isFinite(x) && Number.isFinite(y)
    ? { x, y }
    : applyPoint(inverse, point);
}

function cameraMatrix(
  fit: Matrix,
  zoom: number,
  size: Size,
  pan: Readonly<Point>,
): Matrix {
  const centerX = size.width / 2;
  const centerY = size.height / 2;
  const scale = fit[0] * zoom;
  const tx =
    (zoom === 1 ? fit[4] : centerX + zoom * (fit[4] - centerX)) + pan.x;
  const ty =
    (zoom === 1 ? fit[5] : centerY + zoom * (fit[5] - centerY)) + pan.y;
  return [scale, 0, 0, scale, tx, ty];
}

export function resolveViewport(
  viewport: Viewport,
  sceneBounds: Bounds,
  size: Size,
): ResolvedViewport | null {
  const { frame, crop, zoom, pan } = viewport;
  if (!Number.isFinite(zoom) || zoom <= 0)
    reject(["zoom"], "Choose a positive, finite zoom.");
  if (!finitePoint(pan)) reject(["pan"], "Choose a finite pan offset.");
  if (frame) checkBounds(frame, ["frame"]);
  if (crop) checkBounds(crop, ["crop"]);
  checkBounds(sceneBounds, ["bounds"]);
  const fit = fitViewport(frame ?? sceneBounds, size);
  if (!fit) return null;

  const matrix = cameraMatrix(fit, zoom, size, pan);
  const inverse = invert(matrix);
  if (!inverse)
    reject([], "Viewport must produce a finite invertible transform.");
  const start = unproject(matrix, inverse, { x: 0, y: 0 });
  const end = unproject(matrix, inverse, { x: size.width, y: size.height });
  const host = { minX: start.x, minY: start.y, maxX: end.x, maxY: end.y };
  checkBounds(host, ["size"]);
  const clip = clipBounds(host, crop);
  return Object.freeze({
    matrix: Object.freeze(matrix),
    inverse: Object.freeze(inverse),
    clip: clip && Object.freeze(clip),
  });
}

function own(viewport: Viewport): Viewport {
  const { zoom, pan, frame, crop, visibleKeys } = viewport;
  return Object.freeze({
    zoom,
    pan: Object.freeze({ ...pan }),
    ...(frame === undefined ? {} : { frame: Object.freeze({ ...frame }) }),
    ...(crop === undefined ? {} : { crop: Object.freeze({ ...crop }) }),
    ...(visibleKeys === undefined
      ? {}
      : { visibleKeys: Object.freeze([...visibleKeys]) }),
  });
}

function targetsById<T extends Pick<Target, "id" | "interactive">>(
  elements: readonly T[],
): Map<string, T> {
  return new Map(
    elements
      .filter(({ interactive }) => interactive)
      .map((element) => [element.id, element]),
  );
}

function checkIds(
  ids: readonly string[],
  active: ReadonlyMap<string, Target>,
): string[] {
  if (!Array.isArray(ids))
    reject(["ids"], "Supply an array of active key IDs.");
  for (const [index, id] of ids.entries()) {
    if (!active.has(id))
      reject(["ids", index], "Choose an active key or encoder.");
  }
  return [...new Set(ids)];
}

function zoomPan(
  current: Viewport,
  zoom: number,
  anchor: Readonly<Point> | undefined,
  { bounds, size }: ViewportContext,
): Point {
  if (!Number.isFinite(zoom) || zoom <= 0)
    reject(["zoom"], "Choose a positive, finite zoom.");
  if (
    anchor !== undefined &&
    (!anchor || !finitePoint(anchor) || size.width <= 0 || size.height <= 0)
  )
    reject(
      ["anchor"],
      "Anchored zoom requires a finite anchor and positive host size.",
    );
  if (zoom === current.zoom) return current.pan;
  if (!anchor) {
    const ratio = zoom / current.zoom;
    const { x, y } = current.pan;
    return { x: x === 0 ? 0 : ratio * x, y: y === 0 ? 0 : ratio * y };
  }

  const fit = fitViewport(current.frame ?? bounds, size)!;
  const previous = cameraMatrix(fit, current.zoom, size, current.pan);
  const inverse = invert(previous);
  if (!inverse)
    reject([], "Viewport must produce a finite invertible transform.");
  const world = unproject(previous, inverse, anchor);
  const next = cameraMatrix(fit, zoom, size, defaults.pan);
  // Solve the desired translation from the realized anchor, then subtract
  // the same unpanned translation used when resolving the next viewport.
  return {
    x: anchor.x - next[0] * world.x - next[4],
    y: anchor.y - next[3] * world.y - next[5],
  };
}

/** Validate an update and return an owned immutable snapshot on success. */
export function updateViewport(
  viewport: Viewport,
  action: ViewportAction,
  context: ViewportContext,
): Viewport {
  if (!action || typeof action !== "object")
    reject([], "Supply a viewport action.");
  const { bounds, size, elements } = context;
  const { visibleKeys } = viewport;
  let next: Viewport;
  switch (action.type) {
    case "setZoom":
      next = {
        ...viewport,
        zoom: action.zoom,
        pan: zoomPan(viewport, action.zoom, action.anchor, context),
      };
      break;
    case "panBy":
      if (!Number.isFinite(action.dx) || !Number.isFinite(action.dy))
        reject(["pan"], "Choose finite pan increments.");
      next = {
        ...viewport,
        pan: { x: viewport.pan.x + action.dx, y: viewport.pan.y + action.dy },
      };
      break;
    case "fitKeys": {
      const active = targetsById(elements);
      const ids = checkIds(action.ids, active);
      const padding = action.padding === undefined ? 0.15 : action.padding;
      if (!Number.isFinite(padding) || padding < 0)
        reject(["padding"], "Choose finite, nonnegative padding.");
      const allowed = visibleKeys && new Set(visibleKeys);
      if (allowed && ids.some((id) => !allowed.has(id)))
        reject(["ids"], "Fit only keys allowed by the viewport filter.");
      const box = unionBounds(ids.map((id) => active.get(id)!.worldBounds));
      if (!box) reject(["ids"], "Choose at least one key to fit.");
      const frame = {
        minX: box.minX - padding,
        minY: box.minY - padding,
        maxX: box.maxX + padding,
        maxY: box.maxY + padding,
      };
      next = {
        ...defaults,
        frame,
        ...(visibleKeys === undefined ? {} : { visibleKeys }),
      };
      break;
    }
    case "cropTo":
      if (action.bounds !== null) checkBounds(action.bounds, ["bounds"]);
      next = {
        ...defaults,
        ...(action.bounds === null
          ? {}
          : { frame: action.bounds, crop: action.bounds }),
        ...(visibleKeys === undefined ? {} : { visibleKeys }),
      };
      break;
    case "setVisibleKeys": {
      const { visibleKeys: _, ...rest } = viewport;
      next =
        action.ids === null
          ? rest
          : {
              ...rest,
              visibleKeys: checkIds(action.ids, targetsById(elements)),
            };
      break;
    }
    case "resetViewport":
      next = defaults;
      break;
    default:
      return reject(["type"], "Choose a supported viewport action.");
  }
  resolveViewport(next, bounds, size);
  return next === defaults ? defaults : own(next);
}

/** Reconcile the filter after scene changes without moving a retained frame. */
export function reconcileViewport(
  viewport: Viewport,
  previousLayout: string,
  next: {
    readonly layout: string;
    readonly elements: readonly Pick<Target, "id" | "interactive">[];
  },
): Viewport {
  if (previousLayout !== next.layout) return defaults;
  const { visibleKeys } = viewport;
  if (!visibleKeys?.length) return viewport;
  const active = targetsById(next.elements);
  const retained = visibleKeys.filter((id) => active.has(id));
  return retained.length === visibleKeys.length
    ? viewport
    : own({ ...viewport, visibleKeys: retained });
}

function includesOutline(clip: Bounds, allowed?: ReadonlySet<string>) {
  return (element: GeometryElement) =>
    (!allowed || (element.interactive && allowed.has(element.id))) &&
    outlineMeetsBounds(element, clip);
}

/** Retain ordered bodies with positive clipped area. The clip still applies to their paint. */
export function visibleViewportElements<T extends GeometryElement>(
  viewport: Viewport,
  projection: ResolvedViewport | null,
  elements: readonly T[],
): readonly T[] {
  const clip = projection?.clip;
  if (!clip) return Object.freeze([]);
  const allowed = viewport.visibleKeys && new Set(viewport.visibleKeys);
  return Object.freeze(elements.filter(includesOutline(clip, allowed)));
}

function recoverProjectedEdge(
  value: number,
  min: number,
  max: number,
  css: number,
  scale: number,
  offset: number,
  pan: number,
): number {
  if (value >= min && value <= max) return value;
  if (scale === 1 && offset === 0) return value;
  const edge = value < min ? min : max;
  const scaled = edge * scale;
  const screenEdge = scaled + offset;
  if (!Number.isFinite(screenEdge)) return value;
  const tolerance =
    2 *
      Number.EPSILON *
      Math.max(Math.abs(scaled), Math.abs(offset), Math.abs(css)) +
    Number.EPSILON * Math.abs(pan);
  // Include pan rounding even when its sum with the unpanned translation
  // nearly cancels. Only recover extents, preserving exact interior tests.
  return Math.abs(screenEdge - css) <= tolerance ? edge : value;
}

export function pickViewportElement<T extends GeometryElement>(
  viewport: Viewport,
  projection: ResolvedViewport | null,
  context: Pick<ViewportContext<T>, "elements" | "size">,
  css: Readonly<Point>,
): T | null {
  const { width, height } = context.size;
  if (
    !projection?.clip ||
    width <= 0 ||
    height <= 0 ||
    !finitePoint(css) ||
    css.x < 0 ||
    css.y < 0 ||
    css.x > width ||
    css.y > height
  )
    return null;
  const { matrix, inverse, clip } = projection;
  if (viewport.crop) {
    const crop = viewport.crop;
    const start = applyPoint(matrix, { x: crop.minX, y: crop.minY });
    const end = applyPoint(matrix, { x: crop.maxX, y: crop.maxY });
    if (css.x < start.x || css.x > end.x || css.y < start.y || css.y > end.y)
      return null;
  }
  const world = unproject(matrix, inverse, css);
  const clamped = {
    x: Math.max(clip.minX, Math.min(clip.maxX, world.x)),
    y: Math.max(clip.minY, Math.min(clip.maxY, world.y)),
  };
  const allowed = viewport.visibleKeys && new Set(viewport.visibleKeys);
  return pickElementWhere(context.elements, clamped, (element, point) => {
    if (allowed && !allowed.has(element.id)) return false;
    const { minX, minY, maxX, maxY } = element.worldBounds;
    const candidate = {
      x: recoverProjectedEdge(
        point.x,
        minX,
        maxX,
        css.x,
        matrix[0],
        matrix[4],
        viewport.pan.x,
      ),
      y: recoverProjectedEdge(
        point.y,
        minY,
        maxY,
        css.y,
        matrix[3],
        matrix[5],
        viewport.pan.y,
      ),
    };
    return (
      containsWorldPoint(element, candidate) &&
      outlineMeetsBounds(element, clip)
    );
  });
}
