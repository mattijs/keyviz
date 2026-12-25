import type { Diagnostic } from "../model/diagnostics.js";
import { deepFreeze } from "../model/immutable.js";
import type { DeepReadonly } from "../model/immutable.js";
import type { Element } from "../model/types.js";
import { invert, poseMatrix } from "./affine.js";
import type { Matrix } from "./affine.js";
import { elementBounds, unionBounds } from "./bounds.js";
import type { Bounds } from "./bounds.js";
import { outline } from "./outlines.js";
import type { Outline } from "./outlines.js";
import { overlapDiagnostics } from "./overlap.js";

export interface GeometryElement {
  readonly id: string;
  readonly outline: Outline;
  readonly transform: Matrix;
  readonly inverse: Matrix;
  readonly worldBounds: Bounds;
  readonly interactive: boolean;
}

export interface ResolvedGeometry {
  readonly elements: readonly GeometryElement[];
  readonly contentBounds: Bounds | null;
  readonly diagnostics: readonly Readonly<Diagnostic>[];
}

/** Resolve the validated, active bodies supplied by the caller in draw order. */
export function resolveGeometry(
  active: readonly DeepReadonly<Element>[],
): ResolvedGeometry {
  const elements = active.map(({ id, kind, pose, shape }): GeometryElement => {
    const local = outline(shape);
    const transform = poseMatrix(pose);
    const inverse = invert(transform);
    const worldBounds = elementBounds(local, transform);
    if (
      inverse === null ||
      !Object.values(worldBounds).every(Number.isFinite)
    ) {
      throw new RangeError(
        `Element ${JSON.stringify(id)} must have finite world geometry and an invertible pose.`,
      );
    }
    return {
      id,
      outline: local,
      transform,
      inverse,
      worldBounds,
      interactive: kind === "key" || kind === "encoder",
    };
  });
  return deepFreeze({
    elements,
    contentBounds: unionBounds(elements.map(({ worldBounds }) => worldBounds)),
    diagnostics: overlapDiagnostics(elements),
  });
}
