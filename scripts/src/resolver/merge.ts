import { isPlainObject, joinPath, setAt, splitPath } from "./paths";
import type { Json, JsonObject, Source } from "./types";

/**
 * Configuración que se construye aplicando capas en orden de precedencia (§05).
 * Los objetos se combinan clave a clave; escalares y listas se sustituyen.
 * Para cada valor hoja (o lista) se guarda la capa que lo aportó.
 */
export class LayeredConfig {
  readonly value: JsonObject = {};
  private readonly origins = new Map<string, Source>();

  apply(layer: JsonObject, source: Source): void {
    this.applyAt([], layer, source);
  }

  /** Fija un único valor (inputs explícitos y políticas). */
  set(path: string, value: Json, source: Source): void {
    const segments = splitPath(path);
    this.forget(path);
    setAt(this.value, segments, value);
    this.origins.set(path, source);
  }

  /**
   * Origen del valor en `path`: el propio, el del ancestro más cercano que lo
   * sustituyó entero o, para un objeto, el de su primera clave con origen conocido.
   */
  sourceOf(path: string): Source | undefined {
    const own = this.origins.get(path);
    if (own) return own;
    const segments = splitPath(path);
    for (let i = segments.length - 1; i > 0; i--) {
      const anc = this.origins.get(joinPath(segments.slice(0, i)));
      if (anc) return anc;
    }
    const prefix = path === "" ? "" : `${path}.`;
    for (const [p, s] of this.origins) if (p.startsWith(prefix)) return s;
    return undefined;
  }

  sources(): Record<string, Source> {
    return Object.fromEntries([...this.origins].sort(([a], [b]) => a.localeCompare(b)));
  }

  private applyAt(prefix: string[], layer: JsonObject, source: Source): void {
    for (const [key, incoming] of Object.entries(layer)) {
      const segments = [...prefix, key];
      const path = joinPath(segments);
      const current = segments.reduce<Json | undefined>((n, k) => (isPlainObject(n) ? n[k] : undefined), this.value);
      if (isPlainObject(incoming) && (isPlainObject(current) || current === undefined)) {
        if (current === undefined) setAt(this.value, segments, {});
        this.origins.delete(path);
        this.applyAt(segments, incoming, source);
      } else {
        this.set(path, structuredClone(incoming), source);
      }
    }
  }

  private forget(path: string): void {
    const prefix = `${path}.`;
    for (const p of [...this.origins.keys()]) if (p === path || p.startsWith(prefix)) this.origins.delete(p);
  }
}
