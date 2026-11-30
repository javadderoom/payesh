import { beforeEach, describe, expect, it } from "vitest";
import {
  clearRegistryForTests,
  getRegisteredModules,
  registerModule,
  type ModuleManifest,
} from "@/registry/module-registry";

const sampleModule: ModuleManifest = {
  key: "org-units",
  title: "واحدهای سازمانی",
  basePath: "/org-units",
  navOrder: 10,
  permissions: ["org_units:view", "org_units:edit"],
  datasets: ["org_units"],
};

describe("module registry", () => {
  beforeEach(() => {
    clearRegistryForTests();
  });

  it("registers and lists module manifests sorted by navOrder", () => {
    registerModule({
      ...sampleModule,
      key: "personnel",
      title: "پرسنل",
      basePath: "/personnel",
      navOrder: 20,
      permissions: ["personnel:view"],
      datasets: ["personnel"],
    });
    registerModule(sampleModule);

    const modules = getRegisteredModules();
    expect(modules.map((m) => m.key)).toEqual(["org-units", "personnel"]);
  });

  it("rejects duplicate module keys", () => {
    registerModule(sampleModule);
    expect(() => registerModule(sampleModule)).toThrow(/already registered/i);
  });
});
