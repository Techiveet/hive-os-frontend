/** The scene a business sees while its workspace loads. */
export type BusinessKind =
  | "dining"
  | "night"
  | "stay"
  | "water"
  | "software"
  | "trade"
  | "learning"
  | "parking"
  | "logistics"
  | "retail"
  | "factory"
  | "health"
  | "farm"
  | "office";

/**
 * Business types are editable by the platform team, so this matches words in
 * the key rather than a fixed list. Order matters: "water-bottling" is water
 * before it is a factory, "car-parking" is parking before it is transport.
 */
const RULES: ReadonlyArray<readonly [RegExp, BusinessKind]> = [
  [/water|beverage|bottl|juice|brew/, "water"],
  [/night|lounge|\bbar\b|club/, "night"],
  [/restaurant|bistro|cafe|coffee|food|bakery|kitchen|cater/, "dining"],
  [/hotel|hospitality|resort|guest|lodg|real-?estate|property/, "stay"],
  [/lms|educat|school|academy|college|universit|train|learn/, "learning"],
  [/parking/, "parking"],
  [/logistic|transport|freight|cargo|courier|deliver|shipping|fleet/, "logistics"],
  [/b2b|wholesale|trad(e|ing)|import|export|marketplace|distribut/, "trade"],
  [/software|tech|\bict\b|\bit\b|digital|cloud/, "software"],
  [/health|clinic|hospital|pharma|medic|dental/, "health"],
  [/agri|farm|flower|garden/, "farm"],
  [/manufactur|factory|industr|construct|garment|textile/, "factory"],
  [/retail|shop|store|supermarket|boutique|pos\b/, "retail"],
];

export function businessKind(businessType: string | null | undefined): BusinessKind {
  const key = String(businessType ?? "").toLowerCase().replace(/_/g, "-");
  return RULES.find(([pattern]) => pattern.test(key))?.[1] ?? "office";
}

/** Course sites have their own sign-in page. */
export const isLmsBusiness = (businessType: string | null | undefined) =>
  businessType === "lms" || businessType === "education";

const ACRONYMS = new Set(["lms", "hr", "it", "erp", "ict", "b2b"]);

/** "aqua-uno" → "Aqua Uno". A real name, with its own capitals, is left alone. */
export function workspaceName(name: string | null | undefined, slug?: string | null): string {
  const value = name?.trim() || slug?.trim() || "";
  if (/[A-Z\s]/.test(value) || !/^[a-z0-9_-]+$/.test(value)) return value;

  return value
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => (ACRONYMS.has(word) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)))
    .join(" ");
}
