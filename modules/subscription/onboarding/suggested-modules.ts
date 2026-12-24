import type { SignupCatalogModule } from "./types";

/** Wanted by nearly every business, whatever its kind. */
const EVERYDAY = ["human_resources", "financial_management"];

export const suitsBusiness = (module: SignupCatalogModule, businessType: string) =>
  !module.business_types?.length || module.business_types.includes(businessType);

/** The features to start a request with: those made for this kind of business, and the everyday ones. */
export function suggestedModules(modules: SignupCatalogModule[], businessType: string): string[] {
  const suitable = modules.filter((module) => suitsBusiness(module, businessType));
  const picked = suitable.filter((module) =>
    module.business_types?.includes(businessType) || EVERYDAY.includes(module.slug));

  return (picked.length ? picked : suitable.slice(0, 1)).map((module) => module.slug);
}

export const submoduleKeys = (modules: SignupCatalogModule[], selected: string[]) =>
  modules
    .filter((module) => selected.includes(module.slug))
    .flatMap((module) => (module.submodules ?? []).map((submodule) => `${module.slug}:${submodule.slug}`));

/** "Mikiyas Aemero Tadesse" → first "Mikiyas", last "Aemero Tadesse". */
export function splitName(fullName: string): { first: string; last: string } {
  const [first = "", ...rest] = fullName.trim().split(/\s+/);
  return { first, last: rest.join(" ") };
}

export const EMAIL = /^\S+@\S+\.\S+$/;
