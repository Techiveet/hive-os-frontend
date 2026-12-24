import type { PublicCatalog } from "./catalog";

export type Plan = {
  key: string;
  name: string;
  tagline: string;
  monthlyPrice: number;
  storage: string;
  recommended: boolean;
};

/** The backend's stock descriptions. Ours are plainer; text the platform team wrote is kept. */
const STOCK_DESCRIPTIONS = new Set([
  "Free trial workspace with minimal resources.",
  "A lean tenant workspace for smaller teams launching with core media and document tools.",
  "The most popular tenant plan for growing teams that need media, billing, and operations control.",
  "A broader operational stack for larger organizations with automation, APIs, and fleet oversight.",
  "The full Hive workspace with every catalog module unlocked for mission-critical deployments.",
]);

/** What a plan is called and costs when the platform team has not said otherwise. */
const DEFAULTS = [
  { key: "larva", name: "Larva", tagline: "Free forever, to start small.", monthlyPrice: 0, storageMb: 512 },
  { key: "startup", name: "Startup", tagline: "For a small team getting started.", monthlyPrice: 1199, storageMb: 2048 },
  { key: "business", name: "Business", tagline: "For a growing business.", monthlyPrice: 2999, storageMb: 10240 },
  { key: "enterprise", name: "Enterprise", tagline: "For a large business with many teams.", monthlyPrice: 6999, storageMb: 51200 },
  { key: "overlord", name: "Overlord", tagline: "Every feature Hive has.", monthlyPrice: 9999, storageMb: 204800 },
];

export const RECOMMENDED_PLAN = "business";

function formatStorage(mb: number) {
  if (mb < 1024) return `${mb} MB`;
  const gb = mb / 1024;
  if (gb < 1024) return `${Number(gb.toFixed(1))} GB`;
  return `${Number((gb / 1024).toFixed(1))} TB`;
}

export function availablePlans({ planPricing }: Pick<PublicCatalog, "planPricing">): Plan[] {
  const hasLivePlans = Object.keys(planPricing).length > 0;

  return DEFAULTS.flatMap((plan) => {
    const live = planPricing[plan.key];
    if ((hasLivePlans && !live) || live?.is_disabled) return [];

    const price = Number(live?.monthly_price_etb ?? plan.monthlyPrice);
    const storageMb = Number(live?.mail_storage_quota_mb ?? plan.storageMb);

    return [{
      key: plan.key,
      name: live?.name ?? plan.name,
      tagline: live?.description && !STOCK_DESCRIPTIONS.has(live.description) ? live.description : plan.tagline,
      monthlyPrice: Number.isFinite(price) ? price : plan.monthlyPrice,
      storage: formatStorage(Number.isFinite(storageMb) ? storageMb : plan.storageMb),
      recommended: plan.key === RECOMMENDED_PLAN,
    }];
  });
}

/** Digits after +251: "0911 23 45 67" and "+251911234567" both give "911234567". */
export const localPhone = (value: string) =>
  value.replace(/\D+/g, "").replace(/^251/, "").replace(/^0/, "").slice(0, 9);

export const isLocalPhone = (value: string) => /^9\d{8}$/.test(value);
