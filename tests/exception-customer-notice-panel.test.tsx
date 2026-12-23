import assert from "node:assert/strict";
import { test } from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ExceptionCustomerNoticePanel } from "@/modules/logistics/LogisticsExceptionPanels";
import type { LogisticsException } from "@/modules/logistics/types";

const render = (status: string, canEdit: boolean) => {
  const item = { id: 1, exception_number: "EXC-0001", category: "delay", status, customer_notified_at: null } as unknown as LogisticsException;
  const client = new QueryClient();
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <ExceptionCustomerNoticePanel item={item} canEdit={canEdit} />
    </QueryClientProvider>,
  );
};

const hasForm = (html: string) => html.includes("<form") && html.includes('id="notice-emails"');

test("customer notice form is shown for a closed exception when the user can edit", () => {
  assert.equal(hasForm(render("closed", true)), true);
});

test("customer notice form is hidden for a cancelled exception even when the user can edit", () => {
  assert.equal(hasForm(render("cancelled", true)), false);
});

test("customer notice form is hidden without edit permission, including for closed exceptions", () => {
  assert.equal(hasForm(render("closed", false)), false);
  assert.equal(hasForm(render("open", false)), false);
});

test("customer notice form is still shown for an open exception when the user can edit", () => {
  assert.equal(hasForm(render("open", true)), true);
});
