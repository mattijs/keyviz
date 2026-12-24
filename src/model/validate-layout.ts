import { Diagnostics } from "./diagnostics.js";
import type { Path, Result } from "./diagnostics.js";
import {
  addId,
  array,
  checkColor,
  checkIndex,
  checkLegendColors,
  checkLegendLimits,
  CountBudget,
  readNative,
  record,
  validateDetachedNative,
} from "./native-validation.js";
import type { SemanticLimits, ValidationLimits } from "./native-validation.js";
import { hasSimpleRectUnion, isSimplePolygon } from "./outlines.js";
import { validateLayoutStructure } from "./structure.js";
import type {
  Element,
  LayoutDocument,
  LayoutOption,
  Point,
  PositionAddress,
  Shape,
} from "./types.js";

function checkLayoutLimits(
  input: unknown,
  limits: SemanticLimits,
  diagnostics: Diagnostics,
): void {
  const layouts = array(record(input)?.layouts);
  if (layouts.length > limits.maxLayouts) {
    diagnostics.error(
      "INPUT_LIMIT",
      ["layouts"],
      "Document exceeds the layout limit.",
    );
    return;
  }
  const elementBudget = new CountBudget(
    limits.maxElements,
    "Document exceeds the total element limit.",
    diagnostics,
  );
  const legendBudget = new CountBudget(
    limits.maxLegendEntries,
    "Document exceeds the total legend limit.",
    diagnostics,
  );
  for (const [index, rawLayout] of layouts.entries()) {
    const layout = record(rawLayout);
    const path = ["layouts", index];
    const options = array(layout?.options);
    if (options.length > limits.maxOptionsPerLayout) {
      diagnostics.error(
        "INPUT_LIMIT",
        [...path, "options"],
        "Layout exceeds the option limit.",
      );
    } else {
      for (const [optionIndex, option] of options.entries()) {
        if (
          array(record(option)?.choices).length > limits.maxChoicesPerOption
        ) {
          diagnostics.error(
            "INPUT_LIMIT",
            [...path, "options", optionIndex, "choices"],
            "Option exceeds the choice limit.",
          );
        }
      }
    }
    const elements = array(layout?.elements);
    const elementsPath = [...path, "elements"];
    if (!elementBudget.check(elements.length, elementsPath)) continue;
    if (elements.length > limits.maxElementsPerLayout) {
      diagnostics.error(
        "INPUT_LIMIT",
        elementsPath,
        "Layout exceeds the element limit.",
      );
      continue;
    }
    for (const [elementIndex, rawElement] of elements.entries()) {
      const element = record(rawElement);
      const elementPath = [...elementsPath, elementIndex];
      const shape = record(element?.shape);
      if (
        shape?.type === "rect-union" &&
        array(shape.rects).length > limits.maxUnionRects
      ) {
        diagnostics.error(
          "INPUT_LIMIT",
          [...elementPath, "shape", "rects"],
          "Rectangle union exceeds the rectangle limit.",
        );
      }
      if (
        shape?.type === "polygon" &&
        array(shape.points).length > limits.maxPolygonPoints
      ) {
        diagnostics.error(
          "INPUT_LIMIT",
          [...elementPath, "shape", "points"],
          "Polygon exceeds the vertex limit.",
        );
      }
      checkLegendLimits(
        array(element?.legends),
        [...elementPath, "legends"],
        limits.maxLegendLength,
        legendBudget,
        diagnostics,
      );
    }
  }
}

function checkOptions(
  options: LayoutOption[],
  path: Path,
  diagnostics: Diagnostics,
): Map<string, Set<string>> {
  const declared = new Map<string, Set<string>>();
  for (const [index, option] of options.entries()) {
    const optionPath = [...path, index];
    const choices = new Set<string>();
    for (const [choiceIndex, choice] of option.choices.entries()) {
      addId(
        choices,
        choice.id,
        [...optionPath, "choices", choiceIndex, "id"],
        diagnostics,
      );
    }
    if (!choices.has(option.default)) {
      diagnostics.error(
        "UNKNOWN_OPTION",
        [...optionPath, "default"],
        "Default must name a declared choice.",
      );
    }
    if (declared.has(option.id)) {
      diagnostics.error(
        "DUPLICATE_ID",
        [...optionPath, "id"],
        "Use a unique ID in this scope.",
      );
    } else declared.set(option.id, choices);
  }
  return declared;
}

function withinCoordinates(
  fields: Record<string, number>,
  path: Path,
  max: number,
  diagnostics: Diagnostics,
): boolean {
  let valid = true;
  for (const [field, value] of Object.entries(fields)) {
    if (Math.abs(value) <= max) continue;
    diagnostics.error(
      "INPUT_LIMIT",
      [...path, field],
      "Value exceeds the coordinate limit.",
    );
    valid = false;
  }
  return valid;
}

function checkPoint(
  { x, y }: Point,
  path: Path,
  max: number,
  diagnostics: Diagnostics,
): boolean {
  return withinCoordinates({ x, y }, path, max, diagnostics);
}

function checkShape(
  shape: Shape,
  path: Path,
  max: number,
  diagnostics: Diagnostics,
): void {
  switch (shape.type) {
    case "rect":
      withinCoordinates({ w: shape.w, h: shape.h }, path, max, diagnostics);
      break;
    case "circle":
      withinCoordinates({ radius: shape.radius }, path, max, diagnostics);
      checkPoint(shape.center, [...path, "center"], max, diagnostics);
      break;
    case "rect-union": {
      const { rects } = shape;
      const rectsPath = [...path, "rects"];
      let valid = true;
      for (const [index, { x, y, w, h }] of rects.entries()) {
        if (
          !withinCoordinates(
            { x, y, w, h },
            [...rectsPath, index],
            max,
            diagnostics,
          )
        )
          valid = false;
      }
      if (valid && !hasSimpleRectUnion(rects)) {
        diagnostics.error(
          "INVALID_SHAPE",
          rectsPath,
          "Rectangle union must form one simple outline without holes.",
        );
      }
      break;
    }
    case "polygon": {
      const { points } = shape;
      const pointsPath = [...path, "points"];
      let valid = true;
      for (const [index, point] of points.entries()) {
        if (!checkPoint(point, [...pointsPath, index], max, diagnostics))
          valid = false;
      }
      if (valid && !isSimplePolygon(points)) {
        diagnostics.error(
          "INVALID_SHAPE",
          pointsPath,
          "Polygon must form one simple outline without repeated vertices.",
        );
      }
      break;
    }
  }
}

function checkPosition(
  address: PositionAddress,
  layout: string,
  path: Path,
  diagnostics: Diagnostics,
): void {
  checkIndex(address.index, [...path, "index"], diagnostics);
  if (address.layout !== layout) {
    diagnostics.error(
      "INVALID_INPUT",
      [...path, "layout"],
      "Position must name its enclosing layout.",
    );
  }
}

function checkAddresses(
  element: Element,
  layout: string,
  path: Path,
  diagnostics: Diagnostics,
): void {
  const { address, encoder, kind, position, source } = element;
  const interactive = kind === "key" || kind === "encoder";
  if (address) {
    const addressPath = [...path, "address"];
    if (!interactive)
      diagnostics.error(
        "INVALID_INPUT",
        addressPath,
        "Only keys and encoders can have a press address.",
      );
    else if (address.kind === "position")
      checkPosition(address, layout, addressPath, diagnostics);
    else {
      checkIndex(address.row, [...addressPath, "row"], diagnostics);
      checkIndex(address.col, [...addressPath, "col"], diagnostics);
    }
  }
  if (position) {
    const positionPath = [...path, "position"];
    if (!interactive || address?.kind !== "matrix") {
      diagnostics.error(
        "INVALID_INPUT",
        positionPath,
        "A positional alias requires a matrix press address.",
      );
    } else checkPosition(position, layout, positionPath, diagnostics);
  }
  if (encoder) {
    const encoderPath = [...path, "encoder"];
    if (kind !== "encoder")
      diagnostics.error(
        "INVALID_INPUT",
        encoderPath,
        "Only encoders can have a turn address.",
      );
    else checkIndex(encoder.index, [...encoderPath, "index"], diagnostics);
  }
  if (source?.index !== undefined)
    checkIndex(source.index, [...path, "source", "index"], diagnostics);
}

export function validateLayout(
  input: unknown,
  limits: Partial<ValidationLimits> = {},
): Result<LayoutDocument> {
  const native = readNative(
    input,
    limits,
    validateLayoutStructure,
    checkLayoutLimits,
  );
  if (!native.ok) return native;
  return checkLayoutSemantics(native.value.document, native.value.limits);
}

export function validateDetachedLayout(
  input: unknown,
  limits: SemanticLimits,
  diagnostics: Diagnostics,
): Result<LayoutDocument> {
  const native = validateDetachedNative(
    input,
    limits,
    validateLayoutStructure,
    checkLayoutLimits,
    diagnostics,
  );
  return native.ok
    ? checkLayoutSemantics(native.value, limits, diagnostics)
    : native;
}

function checkLayoutSemantics(
  document: LayoutDocument,
  { maxCoordinate }: SemanticLimits,
  diagnostics = new Diagnostics(),
): Result<LayoutDocument> {
  const layoutIds = new Set<string>();
  for (const [index, layout] of document.layouts.entries()) {
    const path = ["layouts", index];
    addId(layoutIds, layout.id, [...path, "id"], diagnostics);
    const options = checkOptions(
      layout.options ?? [],
      [...path, "options"],
      diagnostics,
    );
    const elementsPath = [...path, "elements"];
    const elements = new Set<string>();
    for (const [elementIndex, element] of layout.elements.entries()) {
      const elementPath = [...elementsPath, elementIndex];
      addId(elements, element.id, [...elementPath, "id"], diagnostics);
      if (element.when) {
        for (const [id, choice] of Object.entries(element.when)) {
          const choices = options.get(id);
          if (!choices?.has(choice)) {
            diagnostics.error(
              "UNKNOWN_OPTION",
              [...elementPath, "when", id],
              "Condition must name a declared option and choice.",
            );
          }
        }
      }
      checkAddresses(element, layout.id, elementPath, diagnostics);
      const posePath = [...elementPath, "pose"];
      checkPoint(element.pose, posePath, maxCoordinate, diagnostics);
      if (element.pose.pivot)
        checkPoint(
          element.pose.pivot,
          [...posePath, "pivot"],
          maxCoordinate,
          diagnostics,
        );
      checkShape(
        element.shape,
        [...elementPath, "shape"],
        maxCoordinate,
        diagnostics,
      );
      checkColor(
        element.appearance?.fill,
        [...elementPath, "appearance", "fill"],
        diagnostics,
      );
      checkLegendColors(
        element.legends,
        [...elementPath, "legends"],
        diagnostics,
      );
    }
  }
  if (!layoutIds.has(document.defaultLayout)) {
    diagnostics.error(
      "UNKNOWN_LAYOUT",
      ["defaultLayout"],
      "Default must name a declared layout.",
    );
  }
  return diagnostics.result(document);
}
