import {
  validateKeymapStructure as checkKeymap,
  validateLayoutStructure as checkLayout,
} from "./generated/native-validators.js";
import type { KeymapDocument, LayoutDocument } from "./types.js";

export interface StructuralError {
  readonly instancePath: string;
  readonly schemaPath: string;
  readonly keyword: string;
  readonly params: Readonly<Record<string, unknown>>;
  readonly message?: string;
  readonly propertyName?: string;
}

export interface StructuralValidator<Document> {
  (input: unknown): input is Document;
  readonly errors: readonly StructuralError[] | null | undefined;
}

export const validateLayoutStructure: StructuralValidator<LayoutDocument> =
  checkLayout;
export const validateKeymapStructure: StructuralValidator<KeymapDocument> =
  checkKeymap;
