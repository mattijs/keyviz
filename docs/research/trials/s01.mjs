import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { fork } from "./common.mjs";

const require = createRequire(import.meta.url);
const read = (file) => readFileSync(`tests/fixtures/synthetic/${file}`, "utf8");
const json = (file) => JSON.parse(read(file));
const { f01, f03, f04, f06, f12, f14, packed } = json("expectations.json");
const rect = ({ x, y, width, height }) => [x, y, width, height];
const boundsRect = ({ x, y, w, h }) => [x, y, x + w, y + h];
const anchors = [
  "top-left", "top-center", "top-right", "center-left", "center", "center-right",
  "bottom-left", "bottom-center", "bottom-right", "front-left", "front-center", "front-right",
];
const size = (key, slot) => key.textSize[slot] || key.default.textSize;
const color = (key, slot) => key.textColor[slot] || key.default.textColor;
const compare = (name, actual, expected) => {
  const match = isDeepStrictEqual(actual, expected);
  console.log(`  ${match ? "PASS" : "DIFF"} ${name}`);
  if (!match) console.log("   actual:", actual, "\n   expected:", expected);
};

const iso = json("f03/iso.native.json").layouts[0].elements[0];
const [stem, lip] = iso.shape.rects;
const { modern, legacy } = f12;

for (const [candidate, pkg] of [["original", "@ijprest/kle-serial"], ["fork", fork]]) {
  const { Serial } = require(pkg);
  console.log(candidate, pkg);
  function run(file, check) {
    const source = json(file);
    const input = source.layouts?.keymap ?? source;
    const before = structuredClone(input);
    console.log(" ", file);
    let result;
    try {
      result = Serial.deserialize(input);
    } catch (error) {
      if (!file.startsWith("f14/")) throw error;
      console.log("   threw:", String(error));
      return;
    } finally {
      compare("caller data unchanged", input, before);
    }
    check(result);
  }

  run("f01/macropad.kle.json", ({ keys }) => {
    compare("unit rectangles in native source order", keys.map(rect),
      f01.worldOrigins.map(([x, y]) => [x, y, f01.localContour[1][0], f01.localContour[2][1]]));
    compare("default legends", keys.map((key) => key.labels[0]), f01.defaultLegends.kle);
    console.log("   observed: one-label array length", keys[0].labels.length);
  });
  run("f03/iso.kle.json", ({ keys: [key] }) => {
    compare("native stem and local lip", [rect(key), [key.x2, key.y2, key.width2, key.height2]],
      [[iso.pose.x, iso.pose.y, stem.w, stem.h], [lip.x, lip.y, lip.w, lip.h]]);
    compare("coverage at golden world points", f03.picks.map(({ world: [x, y] }) => {
      const covered = (left, top, w, h) => x >= left && x <= left + w && y >= top && y <= top + h;
      return covered(...rect(key)) || covered(key.x + key.x2, key.y + key.y2, key.width2, key.height2)
        ? iso.id : null;
    }), f03.picks.map(({ id }) => id));
    compare("literal legend", key.labels[0], iso.legends[0].text);
  });
  run("f04/stepped.kle.json", ({ keys }) => {
    compare("face, physical footprint and flags", keys.map((key) => [
      key.x, key.width, key.width2, key.stepped, key.ghost, key.nub, key.decal,
    ]), f04.entries.map(({ originX, faceWidth, physicalWidth, flags, interactive }) => [
      originX, faceWidth ?? physicalWidth, physicalWidth,
      !!flags.stepped, !!flags.ghost, !!flags.nub, interactive === false,
    ]));
  });
  run("f06/split.kle.json", ({ keys }) => {
    compare("unrotated board origins", keys.map(({ x, y }) => [x, y]), f06.entries.map(({ origin }) => origin));
    compare("rotation and board pivots", keys.map((key) => [key.rotation_angle, key.rotation_x, key.rotation_y]),
      f06.entries.map(({ angle, pivot }) => [angle, ...pivot]));
  });
  run("f12/legacy.kle.json", ({ keys }) => {
    compare("geometry and default slot placement", keys.map((key) => [rect(key), key.labels[0] || "", key.labels[6] || ""]),
      legacy.entries.map(({ origin, size, legends }) => [[...origin, ...size], legends[0] ?? "", legends[1] ?? ""]));
    compare("inherited colors and f/f2 sizes", keys.map((key) => [key.color, color(key, 0), size(key, 0), key.labels[6] ? size(key, 6) : null]),
      legacy.entries.map(({ legends }) => [legacy.color, legacy.textColor, legacy.fontSizes[0], legends.length ? legacy.fontSizes[1] : null]));
  });
  run("f12/modern.kle.json", ({ meta, keys: [all, centered, long] }) => {
    compare("metadata", Object.fromEntries(Object.keys(modern.metadata).map((field) => [field, meta[field]])), modern.metadata);
    compare("12 anchors, literal labels, fa sizes and inherited color", modern.slots.map(([anchor]) => {
      const slot = anchors.indexOf(anchor);
      return [anchor, all.labels[slot], size(all, slot), color(all, slot)];
    }), modern.slots.map((slot) => [...slot, modern.textColor]));
    compare("body/legend color and default size", [all, centered, long].map((key) => [key.color, color(key, 4), key.default.textSize]),
      Array.from({ length: 3 }, () => [modern.color, modern.textColor, modern.defaultFontSize]));
    compare("a=7 center literals", [centered.labels[4], long.labels[4]], [modern.centerAfterAlignmentChange, modern.longCenter]);
    console.log("   observed: centered sizes after alignment change", [size(centered, 4), size(long, 4)]);
  });
  run("packed/unequal-coverage.via.json", ({ keys }) => {
    const [dx, dy] = packed.alternateTranslation;
    compare("matrix and option metadata slots", keys.map((key) => [key.labels[0], key.labels[8]]),
      [["0,0", "0,0"], ["0,1", "0,0"], ["0,0", "0,1"], ["0,1", "0,1"]]);
    compare("default coverage", keys.slice(0, 2).map((key) => boundsRect({ x: key.x, y: key.y, w: key.width, h: key.height })), packed.defaultCoverage);
    compare("alternate coverage after golden translation", keys.slice(2).map((key) =>
      boundsRect({ x: key.x + dx, y: key.y + dy, w: key.width, h: key.height })), packed.alternateAlignedCoverage);
  });

  // Decoder limits, shape/dialect checks, reserved keys, and coverage rejection belong to Keyviz.
  for (const { file, failure } of f14.invalidKle) {
    console.log("  F14 expectation:", failure);
    if (file.endsWith(".json")) {
      run(`f14/${file}`, ({ keys }) => console.log("   accepted:", keys.map((key) => ({ width: String(key.width), label: key.labels[0] }))));
    } else {
      console.log(" ", file);
      if (!Serial.parse) console.log("   no text parser");
      else {
        try {
          Serial.parse(read(`f14/${file}`));
          console.log("   accepted malformed text");
        } catch (error) {
          console.log("   threw:", String(error));
        }
      }
    }
  }
}
