import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, test } from "vitest";

const script = fileURLToPath(
  new URL("../../scripts/stage-expo.mjs", import.meta.url),
);
const topic = {
  id: "layouts",
  title: "Layouts",
  description: "Geometry & <shapes>",
};
const ready = {
  id: "native-layout",
  title: "Read a layout",
  topic: "layouts",
  route: "layouts/native/",
  requirements: ["R01"],
  sources: ["index.html", "example.js"],
  testId: "native-layout-example",
};

let workspace: string;
beforeEach(() => {
  workspace = mkdtempSync(join(tmpdir(), "keyviz-expo-"));
  write("index.html", "<main><ol><!-- topics --></ol></main>\n");
  write("style.css", "ol { color: teal; }\n");
});

afterEach(() => rmSync(workspace, { recursive: true, force: true }));

function write(relative: string, value: string) {
  const path = join(workspace, relative);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value);
}

function inventory(pages: (typeof ready)[] = [], topics = [topic]) {
  write("inventory.json", JSON.stringify({ topics, pages }));
}

function stage() {
  const result = spawnSync(process.execPath, [script, workspace], {
    encoding: "utf8",
  });
  expect(result.error).toBeUndefined();
  return result;
}

test("stages just the E0 shell and renders escaped topic text", () => {
  inventory();
  const result = stage();
  expect(result.status, result.stderr).toBe(0);
  expect(readdirSync(join(workspace, "public")).sort()).toEqual([
    "index.html",
    "inventory.json",
    "style.css",
  ]);
  expect(readFileSync(join(workspace, "public/index.html"), "utf8")).toContain(
    '<li id="layouts"><h3>Layouts</h3><p>Geometry &amp; &lt;shapes&gt;</p></li>',
  );
});

test("stages exactly the listed page sources at their route and drops stale files on restaging", () => {
  inventory([ready]);
  write("pages/layouts/native/index.html", "<h1>Read a layout</h1>\n");
  write("pages/layouts/native/example.js", "export const example = true;\n");
  const result = stage();
  expect(result.status, result.stderr).toBe(0);
  expect(readFileSync(join(workspace, "public/index.html"), "utf8")).toContain(
    '<a href="layouts/native/">Read a layout</a>',
  );
  for (const asset of ready.sources) {
    expect(
      readFileSync(join(workspace, "public/layouts/native", asset)),
    ).toEqual(readFileSync(join(workspace, "pages/layouts/native", asset)));
  }

  rmSync(join(workspace, "pages"), { recursive: true });
  inventory();
  const restage = stage();
  expect(restage.status, restage.stderr).toBe(0);
  expect(readdirSync(join(workspace, "public")).sort()).toEqual([
    "index.html",
    "inventory.json",
    "style.css",
  ]);
});

test.each([
  {
    name: "duplicate topics",
    pages: [],
    topics: [topic, topic],
    error: "Duplicate topic ID",
  },
  {
    name: "duplicate IDs",
    pages: [ready, { ...ready, route: "layouts/other/" }],
    error: "Duplicate page ID",
  },
  {
    name: "duplicate routes",
    pages: [ready, { ...ready, id: "other" }],
    error: "Duplicate route",
  },
  {
    name: "duplicate test IDs",
    pages: [ready, { ...ready, id: "other", route: "layouts/other/" }],
    error: "Duplicate test ID",
  },
  {
    name: "unknown topic",
    pages: [{ ...ready, topic: "imports" }],
    error: "Unknown topic",
  },
  {
    name: "traversal route",
    pages: [{ ...ready, route: "layouts/../" }],
    error: "Invalid route",
  },
  {
    name: "traversal source",
    pages: [{ ...ready, sources: ["index.html", "../example.js"] }],
    error: "Invalid asset path",
  },
  {
    name: "absolute source",
    pages: [{ ...ready, sources: ["index.html", "/example.js"] }],
    error: "Invalid asset path",
  },
  {
    name: "external source",
    pages: [{ ...ready, sources: ["index.html", "https://example.test/a.js"] }],
    error: "Invalid asset path",
  },
  {
    name: "duplicate source",
    pages: [{ ...ready, sources: ["index.html", "index.html"] }],
    error: "Duplicate source",
  },
  {
    name: "missing index entry",
    pages: [{ ...ready, sources: ["example.js"] }],
    error: "must list index.html",
  },
  {
    name: "missing page directory",
    pages: [ready],
    error: "Missing page source",
  },
])("rejects $name", ({ pages, topics, error }) => {
  inventory(pages, topics);
  const result = stage();
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(error);
});

test.each([
  { file: "pages/layouts/other/index.html", error: "Unlisted page directory" },
  { file: "pages/layouts/native/extra.js", error: "Unlisted page source" },
])("rejects $file without replacing an earlier stage", ({ file, error }) => {
  inventory();
  const original = stage();
  expect(original.status, original.stderr).toBe(0);
  const path = join(workspace, "public/index.html");
  const previous = readFileSync(path);
  inventory([ready]);
  write("pages/layouts/native/index.html", "<h1>Test</h1>");
  write("pages/layouts/native/example.js", "");
  write(file, "");
  const result = stage();
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(error);
  expect(readFileSync(path)).toEqual(previous);
});

test("rejects a missing listed asset or a listed symlink", () => {
  inventory([ready]);
  write("pages/layouts/native/index.html", "<h1>Test</h1>");
  const missing = stage();
  expect(missing.status).toBe(1);
  expect(missing.stderr).toContain(
    "Missing page source layouts/native/example.js",
  );

  symlinkSync(
    join(workspace, "inventory.json"),
    join(workspace, "pages/layouts/native/example.js"),
  );
  const symlink = stage();
  expect(symlink.status).toBe(1);
  expect(symlink.stderr).toContain("Invalid page asset");
});

test.each([
  {
    markup: '<a href="../missing/">Broken route</a>',
    error: 'Broken href "../missing/"',
  },
  {
    markup: '<script type=module src="absent.js"></script>',
    error: 'Broken src "absent.js"',
  },
  {
    markup: '<script src="https://example.test/a.js"></script>',
    error: 'Broken src "https://example.test/a.js"',
  },
])("rejects a broken HTML reference $markup", ({ markup, error }) => {
  inventory([ready]);
  write("pages/layouts/native/index.html", markup);
  write("pages/layouts/native/example.js", "");
  const result = stage();
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(error);
});

test("resolves links and scripts relative to the staged page's route", () => {
  inventory([ready]);
  write(
    "pages/layouts/native/index.html",
    '<a href="../../#topics">Topics</a><script type=module src="example.js"></script>' +
      '<!-- <a href="missing/">commented</a> -->',
  );
  write("pages/layouts/native/example.js", "");
  const result = stage();
  expect(result.status, result.stderr).toBe(0);
});
