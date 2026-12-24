export type DeepReadonly<T> = T extends object
  ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
  : T;

/** Freeze owned JSON data, including its arrays and objects. */
export function deepFreeze<T>(value: T): DeepReadonly<T> {
  const pending: unknown[] = [value];
  while (pending.length) {
    const node = pending.pop();
    if (node === null || typeof node !== "object" || Object.isFrozen(node))
      continue;
    Object.freeze(node);
    for (const child of Object.values(node)) {
      if (child !== null && typeof child === "object") pending.push(child);
    }
  }
  return value as DeepReadonly<T>;
}
