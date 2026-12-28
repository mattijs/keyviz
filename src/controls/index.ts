import type { ColorMode, Theme } from "../appearance/theme.js";
import type { Keyboard, Snapshot } from "../controller/index.js";
import { diagnostic, KeyvizError } from "../model/diagnostics.js";
import {
  controlOptions,
  invalidOption,
  optionFields,
  themeChoices,
} from "./options.js";
import type { ControlOptions } from "./options.js";

export type { ControlOptions } from "./options.js";
export type LayerOptions = ControlOptions & {
  presentation?: "select" | "buttons";
};
export type ThemeOptions = ControlOptions & { themes: readonly Theme[] };

export interface Control {
  mount(host: HTMLElement): void;
  dispose(): void;
}

type Choice = Readonly<{ id: string; name: string }>;
type ChoiceState = { items: readonly Choice[]; current: string | undefined };
type ChoiceOptions = ReturnType<typeof controlOptions> & {
  presentation?: LayerOptions["presentation"];
  read(snapshot: Snapshot): ChoiceState;
  choose(id: string): void;
};

let nextRadioGroup = 0;

function lifecycle(message: string): never {
  throw new KeyvizError([diagnostic("INVALID_LIFECYCLE", [], message)]);
}

class ChoiceControl implements Control {
  #disposed = false;
  #cleanup: (() => void) | undefined;

  constructor(
    private readonly keyboard: Keyboard,
    private readonly options: ChoiceOptions,
  ) {}

  mount(host: HTMLElement) {
    if (this.#disposed || this.#cleanup)
      lifecycle("A control can only be mounted once.");
    const document = host?.ownerDocument;
    const window = document?.defaultView;
    if (!window || !(host instanceof window.HTMLElement))
      lifecycle("Mount the control in an HTML element in a browser document.");
    const { label, onError, presentation, read, choose } = this.options;
    const keyboard = this.keyboard;
    const root = document.createElement("div");
    root.className = "keyviz-control";
    const alert = document.createElement("div");
    alert.setAttribute("role", "alert");
    alert.className = "keyviz-control-error";
    const group = document.createElement(
      presentation === "buttons" ? "fieldset" : "label",
    );
    const radios = group.tagName === "FIELDSET";
    const caption = document.createElement(radios ? "legend" : "span");
    caption.className = "keyviz-control-label";
    caption.textContent = label;
    group.append(caption);
    root.append(group, alert);

    const select = radios ? undefined : document.createElement("select");
    const options = select ?? document.createElement("div");
    const radioName = radios ? `keyviz-layer-choice-${++nextRadioGroup}` : "";
    if (radios) options.className = "keyviz-control-buttons";
    group.append(options);
    let previous: readonly Choice[] = [];
    let inputs: HTMLInputElement[] = [];

    function clearFallback() {
      root.removeAttribute("tabindex");
      root.removeAttribute("role");
      root.removeAttribute("aria-label");
    }

    function focusFallback() {
      root.tabIndex = -1;
      root.setAttribute("role", "group");
      root.setAttribute("aria-label", label);
      root.focus();
    }

    function sync(snapshot: Snapshot) {
      const { items, current } = read(snapshot);
      const tree = root.getRootNode();
      const active = "activeElement" in tree ? tree.activeElement : null;
      const oldIndex = inputs.findIndex((input) => input === active);
      const focusedId = inputs[oldIndex]?.value;
      const visible = items.length >= 2;
      const mode = snapshot.appearance.resolvedColorMode;
      if (root.dataset.keyvizMode !== mode) root.dataset.keyvizMode = mode;
      if (
        items.length !== previous.length ||
        items.some(
          ({ id, name }, i) =>
            id !== previous[i]?.id || name !== previous[i]?.name,
        )
      ) {
        previous = items;
        inputs = [];
        options.replaceChildren(
          ...items.map(({ id, name }) => {
            if (select) {
              const option = document.createElement("option");
              option.value = id;
              option.textContent = name;
              return option;
            }
            const input = document.createElement("input");
            input.type = "radio";
            input.name = radioName;
            input.value = id;
            const button = document.createElement("label");
            button.append(input, document.createTextNode(name));
            inputs.push(input);
            return button;
          }),
        );
      }
      // Native form reset must restore controller state, not a stale DOM default.
      if (select) {
        select.disabled = !visible;
        for (const option of Array.from(select.options)) {
          const selected = option.value === current;
          if (option.defaultSelected !== selected)
            option.defaultSelected = selected;
        }
        if (select.value !== current) select.value = current ?? "";
      }
      for (const input of inputs) {
        input.disabled = !visible;
        const checked = input.value === current;
        if (input.defaultChecked !== checked) input.defaultChecked = checked;
        input.checked = checked;
      }
      if (group.hidden === visible) {
        group.hidden = !visible;
        // A host's label or fieldset display rule can override the UA's hidden style.
        group.style.display = visible ? "" : "none";
      }
      if (!visible) {
        if (active === select || oldIndex >= 0) focusFallback();
      } else if (active === root) {
        (select ?? inputs.find(({ checked }) => checked))?.focus();
      } else if (oldIndex >= 0) {
        const next =
          inputs.find(({ value }) => value === focusedId) ??
          inputs[Math.min(oldIndex, inputs.length - 1)];
        if (next && next !== active) next.focus();
      }
    }

    function change(event: Event) {
      const input =
        select && event.target === select
          ? select
          : inputs.find((input) => input === event.target);
      if (!input || input.disabled) return;
      try {
        choose(input.value);
      } catch (error) {
        sync(keyboard.getSnapshot());
        if (!(error instanceof KeyvizError)) throw error;
        alert.textContent = error.message;
        onError?.(error);
        return;
      }
      sync(keyboard.getSnapshot());
      alert.textContent = "";
    }

    function radioKey(event: KeyboardEvent) {
      // Enter can implicitly submit the containing form from a native radio.
      if (
        event.key === "Enter" &&
        inputs.some((input) => input === event.target)
      )
        event.preventDefault();
    }

    sync(keyboard.getSnapshot());
    const unsubscribe = keyboard.subscribe(sync);
    this.#cleanup = () => {
      unsubscribe();
      root.removeEventListener("change", change);
      root.removeEventListener("blur", clearFallback);
      if (radios) root.removeEventListener("keydown", radioKey);
      root.remove();
    };
    try {
      root.addEventListener("change", change);
      root.addEventListener("blur", clearFallback);
      if (radios) root.addEventListener("keydown", radioKey);
      host.append(root);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#cleanup?.();
    this.#cleanup = undefined;
  }
}

export class LayerSelector extends ChoiceControl {
  constructor(keyboard: Keyboard, options: LayerOptions = {}) {
    const fields = optionFields(
      options,
      [],
      ["label", "onError", "presentation"],
    );
    const { presentation = "select" } = fields;
    if (presentation !== "select" && presentation !== "buttons")
      invalidOption(["presentation"], "Choose select or buttons.");
    super(keyboard, {
      ...controlOptions(fields, "Layer"),
      presentation,
      read: ({ layers, state }) => ({ items: layers, current: state.layer }),
      choose: (id) => keyboard.setLayer(id),
    });
  }
}

export class ColorModeToggle extends ChoiceControl {
  constructor(keyboard: Keyboard, options: ControlOptions = {}) {
    const fields = optionFields(options, [], ["label", "onError"]);
    super(keyboard, {
      ...controlOptions(fields, "Color mode"),
      read: ({ appearance: { colorMode, resolvedColorMode } }) => ({
        items: [
          { id: "light", name: "Light" },
          { id: "dark", name: "Dark" },
          {
            id: "system",
            name:
              colorMode === "system"
                ? `System (${resolvedColorMode})`
                : "System",
          },
        ],
        current: colorMode,
      }),
      choose: (id) => keyboard.setColorMode(id as ColorMode),
    });
  }
}

export class ThemeSelector extends ChoiceControl {
  constructor(keyboard: Keyboard, options: ThemeOptions) {
    const fields = optionFields(options, [], ["label", "onError", "themes"]);
    const presets = themeChoices(fields.themes, ["themes"]);
    super(keyboard, {
      ...controlOptions(fields, "Theme"),
      read({ appearance: { theme } }) {
        const items = presets.map((preset) =>
          preset.id === theme.id ? theme : preset,
        );
        if (!items.some(({ id }) => id === theme.id)) items.push(theme);
        return { items, current: theme.id };
      },
      choose(id) {
        if (id === keyboard.getSnapshot().appearance.theme.id) return;
        const theme = presets.find((preset) => preset.id === id);
        if (!theme) invalidOption(["theme"], "Choose an available theme.");
        keyboard.setTheme(theme);
      },
    });
  }
}
