import { createRegistry, parseKeymap, parseLayout, parseNative } from "keyviz/adapters";
import { themes } from "keyviz/core";
import { HtmlRenderer } from "keyviz/renderers/html";
import { SvgRenderer } from "keyviz/renderers/svg";
import { createViewer } from "keyviz/viewer";

// Site-only roles by named fixture layout and stable element ID, not bindings.
const roles = {
  "zoom65-standard": {
    layout: "default",
    modifier: ["k13", "k15", "k28", "k30", "k44", "k55", "k58", "k59", "k60", "k61", "k62", "k63"],
    accent: ["k0", "k42", "k56", "k64", "k65", "k66"],
  },
  "prophet-wkl": {
    layout: "default",
    modifier: ["p15", "p16", "p30", "p31", "p45", "p60", "p75", "p77", "p78", "p79", "p81"],
    accent: ["p2", "p44"],
  },
  "wt60-ansi": {
    layout: "LAYOUT_60_ansi",
    modifier: ["m0-13", "m1-0", "m2-0", "m3-0", "m3-12", "m4-0", "m4-1", "m4-2", "m4-10", "m4-11", "m4-12", "m4-13"],
    accent: ["m0-0", "m2-12"],
  },
  "wt60-iso": {
    layout: "main",
    modifier: ["backspace", "tab", "caps-lock", "left-shift", "right-shift", "left-ctrl", "left-gui", "left-alt", "right-alt", "right-gui", "menu", "right-ctrl"],
    accent: ["grave", "enter"],
  },
  "wt65-f": {
    layout: "LAYOUT_65_ansi_blocker",
    modifier: ["m0-13", "m1-0", "m2-0", "m3-0", "m3-12", "m4-0", "m4-1", "m4-2", "m4-10", "m4-11"],
    accent: ["m0-0", "m2-12", "m3-13", "m4-12", "m4-13", "m4-14"],
  },
  "dygma-sonsei": {
    layout: "sonsei",
    modifier: ["k0", "k11", "k12", "k23", "k24", "k36", "k47"],
    accent: ["k48", "k49", "k50", "k51", "k56", "k57", "k58", "k59"],
  },
};

function appearance(caseId, tokens) {
  if (!tokens) return {};
  const { layout, modifier = [], accent = [] } = roles[caseId] ?? {};
  // Accessible live alternatives from the catalog plan; keep the editorial
  // palette study unchanged so the proposed finishes remain visible as drafts.
  if (caseId === "prophet-wkl") tokens = {
    ...tokens, alphaLegend: "#38255B", modifierLegend: "#73E1D4", accent: "#775E9F",
  };
  function palette(mode) {
    const base = themes.default[mode];
    return {
      ...base,
      background: mode === "dark" ? "#252a31" : "#e7eaec",
      stroke: mode === "dark" ? "#a0a8b3" : "#515b68",
      roles: {
        ...base.roles,
        ...Object.fromEntries(["alpha", "modifier", "accent"].map((role) => [
          role, { fill: tokens[role], text: tokens[`${role}Legend`] },
        ])),
        ...(tokens.encoder ? { encoder: { fill: tokens.encoder, text: "#f7f9fc" } } : {}),
        ...(tokens.blocker ? { blocker: { ...base.roles.blocker, fill: tokens.blocker } } : {}),
      },
    };
  }
  return {
    theme: {
      id: caseId, name: "Catalog reference", light: palette("light"), dark: palette("dark"),
      metrics: { radius: 0.11, strokeWidth: 0.017, fontSize: 0.24 },
    },
    overrides: [
      ...modifier.map((id) => ({ layout, id, role: "modifier" })),
      ...accent.map((id) => ({ layout, id, role: "accent" })),
    ],
  };
}

function unpack(result) {
  if (!result.ok) {
    const { code, path, message } = result.diagnostics[0];
    throw new Error(`${code} at ${path || "/"}: ${message}`);
  }
  return result.value;
}

async function read(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Could not load ${url}`);
  return response.text();
}

async function readLayout({ layout: url, qmkLayout, records }, signal) {
  const text = await read(url, signal);
  if (!qmkLayout) return unpack(parseNative(text));
  const { qmkAdapter } = await import("keyviz/adapters/qmk");
  const layout = unpack(parseLayout(text, {
    registry: createRegistry([qmkAdapter]), format: "qmk", defaultLayout: qmkLayout, sourceName: url,
  }));
  const selected = layout.layouts.find(({ id }) => id === layout.defaultLayout);
  if (selected?.id !== qmkLayout || selected.elements.length !== Number(records)) {
    throw new Error(`Expected ${records} switches in ${qmkLayout}.`);
  }
  return layout;
}

async function readMap(section, layout, signal) {
  const map = unpack(parseKeymap(await read(section.dataset.keymap, signal), layout));
  if (section.classList.contains("sonsei-preview")) {
    const complete = map.layers.length === 10 && map.layers.every(({ name, id, bindings }) => (
      /^[0-9]$/.test(id) && name.startsWith(`${id} · `) && bindings.length === 56 &&
      bindings.every(({ legends }) => legends?.length === 1 && legends[0].anchor === "center" && legends[0].text.trim())
    ));
    if (!complete) throw new Error("Incomplete catalog layer preview.");
  }
  return map;
}

function knobExample(layout) {
  return unpack(parseKeymap({
    schemaVersion: 1, layoutId: layout.id,
    layers: [{ id: "example", name: "Illustrative knob", bindings: [
      { target: { kind: "matrix", row: 0, col: 14 }, tap: "Mute", legends: [{ text: "Vol", anchor: "center" }] },
      { target: { kind: "encoder", index: 0 }, turn: { cw: "Volume up", ccw: "Volume down" } },
    ] }],
  }, layout));
}

function stripFixtureLegends(layout) {
  return { ...layout, layouts: layout.layouts.map((physical) => ({
    ...physical, elements: physical.elements.map(({ legends: _fixtureLegends, ...element }) => element),
  })) };
}

async function start(section, mode) {
  const abort = new AbortController();
  const { signal } = abort;
  const frame = section.querySelector("[data-frame]");
  const notice = section.querySelector("[data-notice]");
  const selection = section.querySelector("[data-selection]");
  const customLayers = section.querySelector("[data-custom-layers]");
  const layerButtons = new Map();
  const drawing = section.querySelector("[data-drawing]");
  const caseId = section.dataset.preview;
  let current;

  function dispose(session) {
    session?.unsubscribe();
    session?.viewer.dispose();
    session?.mount.remove();
  }

  window.addEventListener("pagehide", (event) => {
    if (event.persisted) return;
    abort.abort();
    dispose(current);
  }, { signal });

  notice.textContent = "Loading the local layout…";
  try {
    let layout = await readLayout(section.dataset, signal);
    const palette = section.dataset.palette && JSON.parse(section.dataset.palette);
    let keymap;
    let missingLayers = false;
    if (section.dataset.keymap) {
      try {
        const map = await readMap(section, layout, signal);
        if (customLayers && (map.layers.length !== 2 || map.layers[0].id !== "base" || map.layers[1].id !== "navigation")) {
          throw new Error("Expected the Base and Navigation example layers.");
        }
        keymap = map;
      } catch {
        missingLayers = true;
        if (caseId === "dygma-sonsei") {
          layout = stripFixtureLegends(layout);
        }
      }
    } else if (caseId === "zoom65-standard" && palette) {
      keymap = knobExample(layout);
    }
    if (signal.aborted) return;
    const boardAppearance = appearance(caseId, palette);
    if (palette) frame.style.setProperty("--preview-case", palette.case);
    const builtInLayers = !customLayers && keymap?.layers.length > 1;
    const renderers = { svg: SvgRenderer, html: HtmlRenderer };

    function refresh({ state, scene, appearance }) {
      document.documentElement.dataset.mode = appearance.resolvedColorMode;
      for (const [id, button] of layerButtons) {
        button.setAttribute("aria-pressed", String(id === state.layer));
      }
      const selected = scene.elements.find(({ id }) => id === state.selected[0]);
      const name = selected && (selected.legends[0]?.text ?? selected.accessibleName);
      selection.textContent = selected ? `Selected: ${name} (${selected.id})` : "Selected: none";
    }

    function show(backend) {
      const previous = current?.viewer.keyboard.getSnapshot();
      const viewer = createViewer({
        layout, keymap,
        layer: previous?.state.layer ?? keymap?.layers[0].id,
        appearance: { ...boardAppearance, colorMode: mode.value },
        renderer: new renderers[backend](),
        mountOptions: { interactive: true, selectOnActivate: true },
        controls: { layers: builtInLayers },
      });
      const mount = document.createElement("div");
      mount.className = "preview-mount";
      const { minX, maxX, minY, maxY } = viewer.keyboard.getSnapshot().scene.bounds;
      mount.style.setProperty("--drawing-width", `${Math.ceil((maxX - minX) * 46)}px`);
      mount.style.aspectRatio = `${maxX - minX} / ${maxY - minY + (builtInLayers ? 1.3 : 0)}`;
      const scroll = frame.scrollLeft;
      frame.append(mount);
      try {
        viewer.mount(mount);
        if (previous?.state.selected.length) viewer.keyboard.select(previous.state.selected);
        const unsubscribe = viewer.keyboard.subscribe(refresh);
        dispose(current);
        current = { viewer, mount, unsubscribe, backend };
        frame.scrollLeft = scroll;
        refresh(viewer.keyboard.getSnapshot());
      } catch (error) {
        dispose({ viewer, mount, unsubscribe() {} });
        throw error;
      }
    }

    frame.hidden = false;
    show(section.dataset.backend);
    notice.hidden = !missingLayers;
    notice.textContent = missingLayers ? "Example layers unavailable" : "";
    selection.hidden = false;
    mode.closest("[data-mode-settings]").hidden = false;
    section.querySelector("[data-help]").hidden = false;
    if (customLayers && keymap) {
      const reset = customLayers.querySelector("[data-base-reset]");
      for (const { id, name } of current.viewer.keyboard.getLayers()) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = name;
        button.addEventListener("click", () => current.viewer.keyboard.setLayer(id), { signal });
        layerButtons.set(id, button);
        reset.before(button);
      }
      reset.addEventListener("click", () => current.viewer.keyboard.setLayer("base"), { signal });
      refresh(current.viewer.keyboard.getSnapshot());
      customLayers.hidden = false;
    }
    if (drawing) drawing.value = current.backend;
    drawing?.addEventListener("change", () => {
      if (drawing.value === current.backend) return;
      try {
        show(drawing.value);
      } catch {
        drawing.value = current.backend;
        notice.hidden = false;
        notice.textContent = "Could not switch the drawing. The previous drawing is still available.";
      }
    }, { signal });
    mode.addEventListener("change", () => current.viewer.keyboard.setColorMode(mode.value), { signal });
    frame.addEventListener("keydown", (event) => {
      if (event.target !== frame || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const direction = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
      if (!direction) return;
      event.preventDefault();
      frame.scrollLeft += (frame.clientWidth / 3) * direction;
    }, { signal });
  } catch (error) {
    if (signal.aborted) return;
    dispose(current);
    frame.hidden = true;
    notice.textContent = `Layout preview unavailable (${section.dataset.layout}). ${error.message} Check the local layout file and reload.`;
  }
}

const mode = document.querySelector("[data-mode-choice]");
for (const section of document.querySelectorAll("[data-preview]")) {
  start(section, mode);
}
