export interface ModuleManifest {
  key: string;
  title: string;
  basePath: string;
  navOrder?: number;
  permissions: readonly string[];
  datasets: readonly string[];
}

const modules = new Map<string, ModuleManifest>();

/** Register a module manifest; rejects duplicate module keys. */
export function registerModule(manifest: ModuleManifest): void {
  if (modules.has(manifest.key)) {
    throw new Error(`Module "${manifest.key}" is already registered`);
  }
  modules.set(manifest.key, manifest);
}

/** Return all registered modules sorted by navOrder ascending. */
export function getRegisteredModules(): ModuleManifest[] {
  return Array.from(modules.values()).sort(
    (a, b) => (a.navOrder ?? 100) - (b.navOrder ?? 100)
  );
}

/** Clear registered modules; intended for unit tests only. */
export function clearRegistryForTests(): void {
  modules.clear();
}
