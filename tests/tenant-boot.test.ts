import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";

import { NextRequest } from "next/server";

import { businessKind, workspaceName } from "../modules/tenancy/business-kind";

test("each business type gets its own scene", () => {
  const expected = {
    restaurant: "dining", nightclub: "night", lounge: "night", hospitality: "stay", hotel: "stay",
    "water-bottling": "water", "software-development": "software", technology: "software", b2b: "trade",
    lms: "learning", "car-parking": "parking", logistics: "logistics", retail: "retail", manufacturing: "factory",
    hospital: "health", agriculture: "farm", general: "office", "": "office",
  };
  for (const [type, kind] of Object.entries(expected)) assert.equal(businessKind(type), kind, type);
});

test("names keep their own capitals and slugs are made readable", () => {
  assert.equal(workspaceName("TECHIVE"), "TECHIVE");
  assert.equal(workspaceName(null, "aqua-uno"), "Aqua Uno");
  assert.equal(workspaceName("አኳ ኡኖ"), "አኳ ኡኖ");
});

test("only a workspace that said no landing page is sent to sign-in", async () => {
  const workspaces: Record<string, object> = {
    plain: { name: "Plain", business_type: "logistics", has_landing: false },
    school: { name: "School", business_type: "lms", has_landing: false },
    aquauno: { name: "Aqua Uno", business_type: "water-bottling", has_landing: true },
  };
  const backend = createServer((request, response) => {
    const data = workspaces[String(request.headers["x-tenant"])];
    response.writeHead(data ? 200 : 404, { "Content-Type": "application/json" });
    response.end(JSON.stringify(data ? { data } : {}));
  }).listen(0);
  process.env.INTERNAL_API_URL = `http://127.0.0.1:${(backend.address() as AddressInfo).port}`;
  process.env.NEXT_PUBLIC_ROOT_DOMAIN = "techiveet.com";
  const { proxy } = await import("../proxy");

  const visit = async (host: string, path = "/") =>
    (await proxy(new NextRequest(`https://${host}${path}`, { headers: { host } }))).headers.get("location");

  try {
    assert.equal(await visit("plain.techiveet.com", "/?ref=sms"), "https://plain.techiveet.com/sign-in?ref=sms");
    assert.equal(await visit("school.techiveet.com"), "https://school.techiveet.com/lms-login");
    assert.equal(await visit("aquauno.techiveet.com"), null);
    assert.equal(await visit("unknown.techiveet.com"), null);
    assert.equal(await visit("hive.techiveet.com"), null);
    assert.equal(await visit("plain.techiveet.com", "/sign-in"), null);
  } finally {
    backend.close();
  }
});
