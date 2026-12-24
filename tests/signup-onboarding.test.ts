import assert from "node:assert/strict";
import test from "node:test";

import { availablePlans, isLocalPhone, localPhone } from "../modules/subscription/onboarding/plans";
import { splitName, submoduleKeys, suggestedModules } from "../modules/subscription/onboarding/suggested-modules";

const modules = [
  { slug: "human_resources", name: "HR", submodules: [{ slug: "leave", name: "Leave" }] },
  { slug: "video_player", name: "Video" },
  { slug: "production", name: "Production", business_types: ["water-bottling"] },
  { slug: "hospitality", name: "Hospitality", business_types: ["restaurant"] },
];

test("a request starts with the features made for the business and the everyday ones", () => {
  assert.deepEqual(suggestedModules(modules, "water-bottling"), ["human_resources", "production"]);
  assert.deepEqual(suggestedModules(modules, "general"), ["human_resources"]);
  assert.deepEqual(suggestedModules([modules[1]], "general"), ["video_player"]);
  assert.deepEqual(submoduleKeys(modules, ["human_resources"]), ["human_resources:leave"]);
});

test("one name field gives the first and last name the server asks for", () => {
  assert.deepEqual(splitName("  Abebe  Kebede Alemu "), { first: "Abebe", last: "Kebede Alemu" });
  assert.equal(splitName("Abebe").last, "");
});

test("a phone number works however it is written", () => {
  for (const typed of ["0911 23 45 67", "+251911234567", "911234567"]) {
    assert.equal(localPhone(typed), "911234567");
  }
  assert.ok(!isLocalPhone("111234567"));
});

test("plans keep live prices and leave out the disabled and the missing", () => {
  const plans = availablePlans({ planPricing: {
    larva: { monthly_price_etb: 0 },
    startup: { is_disabled: true },
    business: { name: "Pro", monthly_price_etb: "2500.50", description: "Written by us." },
  } });
  assert.deepEqual(plans.map((plan) => [plan.key, plan.name, plan.monthlyPrice]), [["larva", "Larva", 0], ["business", "Pro", 2500.5]]);
  assert.equal(plans[1].tagline, "Written by us.");
  assert.equal(availablePlans({ planPricing: {} }).length, 5);
});
