import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";

const expo = resolve(
  process.argv[2] ?? fileURLToPath(new URL("../expo", import.meta.url)),
);
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const assetPath =
  /^[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/;
const entities = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escape = (text) =>
  text.replace(/[&<>"']/g, (character) => entities[character]);

function check(condition, message) {
  if (!condition) throw new Error(`Expo staging: ${message}`);
}

function text(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function unique(seen, value, name) {
  check(!seen.has(value), `Duplicate ${name} "${value}"`);
  seen.add(value);
}

function read(relativePath) {
  const path = join(expo, relativePath);
  check(
    lstatSync(path, { throwIfNoEntry: false })?.isFile(),
    `Expected a regular file at ${relativePath}`,
  );
  return readFileSync(path);
}

const inventoryBytes = read("inventory.json");
const inventory = JSON.parse(inventoryBytes.toString("utf8"));
check(
  Array.isArray(inventory?.topics) && Array.isArray(inventory?.pages),
  "Expected topics and pages arrays",
);
const { topics, pages } = inventory;
const topicIds = new Set();
const pageIds = new Set();
const routes = new Set();
const testIds = new Set();
const sources = new Set();
const directories = new Set();

for (const topic of topics) {
  check(
    text(topic?.id) &&
      slug.test(topic.id) &&
      text(topic.title) &&
      text(topic.description),
    "Invalid topic",
  );
  unique(topicIds, topic.id, "topic ID");
}

for (const page of pages) {
  check(
    text(page?.id) &&
      slug.test(page.id) &&
      text(page.title) &&
      text(page.testId),
    "Invalid page",
  );
  check(topicIds.has(page.topic), `Unknown topic on page "${page.id}"`);
  const routeParts = text(page.route) ? page.route.split("/") : [];
  check(
    routeParts.length === 3 &&
      routeParts[0] === page.topic &&
      slug.test(routeParts[1]) &&
      routeParts[2] === "",
    `Invalid route on page "${page.id}"`,
  );
  unique(pageIds, page.id, "page ID");
  unique(routes, page.route, "route");
  unique(testIds, page.testId, "test ID");
  check(
    Array.isArray(page.requirements) &&
      page.requirements.length > 0 &&
      page.requirements.every(
        (id) => typeof id === "string" && /^R\d{2}$/.test(id),
      ) &&
      new Set(page.requirements).size === page.requirements.length,
    `Invalid requirements on page "${page.id}"`,
  );
  check(
    Array.isArray(page.sources) && page.sources.includes("index.html"),
    `Page "${page.id}" must list index.html`,
  );
  for (const asset of page.sources) {
    check(
      typeof asset === "string" && assetPath.test(asset),
      `Invalid asset path on page "${page.id}"`,
    );
    const path = page.route + asset;
    unique(sources, path, "source");
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++)
      directories.add(parts.slice(0, i).join("/"));
  }
}

const files = new Map();
function readPages(prefix) {
  const directory = join(expo, "pages", prefix);
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = prefix + entry.name;
    check(
      entry.isFile() || entry.isDirectory(),
      `Invalid page asset at ${path}`,
    );
    if (entry.isDirectory()) {
      check(directories.has(path), `Unlisted page directory ${path}`);
      readPages(path + "/");
    } else {
      check(sources.has(path), `Unlisted page source ${path}`);
      files.set(path, read("pages/" + path));
    }
  }
}

const pagesDirectory = lstatSync(join(expo, "pages"), {
  throwIfNoEntry: false,
});
if (pagesDirectory) {
  check(pagesDirectory.isDirectory(), "Expected a regular pages directory");
  readPages("");
}

// Stage reviewed originals and their notices, not a second copy of fixture truth.
if (!process.argv[2]) {
  const reviewedInputs = {
    "renderers/review/": {
      "zoom65.json": "zoom65/native-knob.json",
      "prophet.json": "prophet/native-wkl-reference.json",
      "sonsei.json": "sonsei/native-approximate.json",
      "sonsei-keymap.json": "sonsei/native-keymap-synthetic.json",
      "QMK-GPL-2.0.txt": "LICENSES/QMK-GPL-2.0.txt",
      "VIA-GPL-3.0.txt": "LICENSES/VIA-GPL-3.0.txt",
      "Bazecor-GPL-3.0.txt": "LICENSES/Bazecor-GPL-3.0.txt",
    },
    "imports/qmk/": {
      "planck.json": "planck-rev6/qmk-keyboard.json",
      "QMK-GPL-2.0.txt": "LICENSES/QMK-GPL-2.0.txt",
    },
    "layouts/anatomy/": {
      "wt60-d.json": "wt60-d/qmk-keyboard.json",
      "QMK-GPL-2.0.txt": "LICENSES/QMK-GPL-2.0.txt",
    },
    "layouts/comparison/": {
      "wt60-d.json": "wt60-d/qmk-keyboard.json",
      "planck.json": "planck-rev6/qmk-keyboard.json",
      "QMK-GPL-2.0.txt": "LICENSES/QMK-GPL-2.0.txt",
    },
  };
  for (const [route, inputs] of Object.entries(reviewedInputs)) {
    if (!routes.has(route)) continue;
    for (const [name, fixture] of Object.entries(inputs)) {
      const destination = route + name;
      check(sources.has(destination), `Unlisted fixture source ${destination}`);
      check(!files.has(destination), `Duplicate fixture source ${destination}`);
      const url = new URL(
        `../tests/fixtures/keyboards/${fixture}`,
        import.meta.url,
      );
      check(
        lstatSync(url).isFile(),
        `Expected a regular fixture at ${fixture}`,
      );
      files.set(destination, readFileSync(url));
    }
  }
  if (routes.has("layouts/anatomy/")) {
    // Serialize the independent P4.1 reference without shipping its test code.
    const destination = "layouts/anatomy/wt60-d-native-iso.json";
    check(sources.has(destination), `Unlisted fixture source ${destination}`);
    check(!files.has(destination), `Duplicate fixture source ${destination}`);
    const reference = new URL(
      "../tests/fixtures/keyboards/wt60-d/native-reference.ts",
      import.meta.url,
    );
    const { runnerImport } = await import("vite");
    const { module } = await runnerImport(fileURLToPath(reference), {
      configFile: false,
    });
    const nativeIso = module.wt60NativeReference("iso");
    files.set(destination, JSON.stringify(nativeIso, null, 2) + "\n");
  }
}
for (const source of sources)
  check(files.has(source), `Missing page source ${source}`);

const cards = topics.map(({ id, title, description }) => {
  const links = pages
    .filter(({ topic }) => topic === id)
    .map(
      (page) => `<li><a href="${page.route}">${escape(page.title)}</a></li>`,
    );
  const index = links.length ? `<ul>${links.join("")}</ul>` : "";
  return `<li id="${id}"><h3>${escape(title)}</h3><p>${escape(description)}</p>${index}</li>`;
});
const index = read("index.html").toString("utf8").split("<!-- topics -->");
check(index.length === 2, "Expected exactly one topics placeholder");
files.set("index.html", index.join(cards.join("\n")));
files.set("inventory.json", inventoryBytes);
files.set("style.css", read("style.css"));

if (pages.length && !process.argv[2]) {
  const { stageExamples } = await import("./stage-examples.mjs");
  await stageExamples(files, pages, read);
}

// Inspect ordinary static HTML links. Browser checks cover dynamic requests.
const origin = "https://expo.invalid";
for (const [file, contents] of files) {
  if (!file.endsWith(".html")) continue;
  const html = contents
    .toString()
    .replace(
      /<!--[\s\S]*?-->|<(script|style)\b([^>]*)>[\s\S]*?<\/\1\s*>/gi,
      (_, tag, attributes) => (tag ? `<${tag}${attributes}>` : ""),
    );
  for (const [, tag, attributes] of html.matchAll(
    /<([a-z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi,
  )) {
    for (const [, name, double, single, unquoted] of attributes.matchAll(
      /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+)))?/g,
    )) {
      const attribute = name.toLowerCase();
      const reference = (double ?? single ?? unquoted)?.trim();
      if (
        !["href", "src"].includes(attribute) ||
        !reference ||
        reference.startsWith("#")
      )
        continue;
      const url = new URL(reference, `${origin}/${file}`);
      if (
        url.protocol === "data:" ||
        (tag.toLowerCase() === "a" &&
          attribute === "href" &&
          ["https:", "http:"].includes(url.protocol) &&
          url.origin !== origin)
      )
        continue;
      const path = url.pathname.slice(1);
      check(
        url.origin === origin &&
          (files.has(path) ||
            files.has(
              `${path.replace(/\/$/, "")}/index.html`.replace(/^\//, ""),
            )),
        `Broken ${attribute} "${reference}" in ${file}`,
      );
    }
  }
}

const output = join(expo, "public");
const stage = mkdtempSync(join(expo, ".stage-"));
try {
  for (const [file, contents] of files) {
    const destination = join(stage, file);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, contents);
  }
  rmSync(output, { recursive: true, force: true });
  renameSync(stage, output);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
console.log(
  `Staged Expo with ${topics.length} topics and ${pages.length} ready pages.`,
);
