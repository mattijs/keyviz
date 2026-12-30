import type { ViewportControls } from "../geometry/viewport.js";
import type {
  EncoderAddress,
  MatrixAddress,
  Point,
  PositionAddress,
} from "../model/types.js";
import type { Scene } from "../scene/compile.js";

export interface RendererCapabilities {
  readonly interactive: boolean;
  readonly svgExport: boolean;
  readonly rasterExport: boolean;
  readonly htmlExport: boolean;
}

export interface KeyEvent {
  readonly type:
    | "activate"
    | "enter"
    | "leave"
    | "focus"
    | "blur"
    | "press"
    | "release";
  readonly layout: string;
  readonly elementId: string;
  readonly address?: Readonly<MatrixAddress | PositionAddress>;
  readonly position?: Readonly<PositionAddress>;
  readonly encoder?: Readonly<EncoderAddress>;
  readonly boardPoint?: Readonly<Point>;
  readonly input: "pointer" | "keyboard" | "programmatic";
  readonly pointerId?: number;
  readonly key?: "Enter" | " ";
}

export interface MountOptions {
  readonly interactive?: boolean;
  readonly onEvent?: (event: KeyEvent) => void;
}

export interface Renderer extends ViewportControls {
  readonly capabilities: RendererCapabilities;
  mount(container: HTMLElement, scene: Scene, options?: MountOptions): void;
  update(scene: Scene): void;
  dispose(): void;
}
