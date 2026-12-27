import type {
  EncoderAddress,
  MatrixAddress,
  Point,
  PositionAddress,
} from "../model/types.js";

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
