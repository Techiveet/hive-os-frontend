// Run from the frontend root with node scripts/check-table-layout.mjs.
// --build and --test can run separately when Chrome is on the Windows host
// and the frontend dependencies are installed under WSL.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, expect } from "@playwright/test";

const output = ".codex-validation/table-layout";
const fixture = `
  import React from "react";
  import { createRoot } from "react-dom/client";
  import { DataTable } from "@/components/datatable/data-table";
  import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from "@/components/ui/table";

  const columns = [
    { accessorKey: "id", header: "ID", size: 60, meta: { sticky: "left" } },
    { accessorKey: "name", header: "Product", size: 240, meta: { sticky: "left" } },
    { accessorKey: "warehouse", header: "Warehouse" },
    { accessorKey: "stock", header: "Stock on hand", meta: { align: "right" } },
    { id: "action", header: "Actions", meta: { sticky: "right" }, cell: () => <button>View details</button> },
  ];
  const rows = Array.from({ length: 50 }, (_, id) => ({
    id, name: "Sidama coffee", warehouse: "Addis Ababa Central", stock: id * 10,
  }));

  function Fixture() {
    const [query, setQuery] = React.useState({ page: 1, pageSize: 25 });
    const [selection, setSelection] = React.useState({});
    const empty = query.search === "empty";
    const loading = query.search === "loading";
    return <main style={{ padding: 12 }}>
      <DataTable title="Inventory" columns={columns} data={empty || loading ? [] : rows.slice(0, query.pageSize)}
        totalEntries={empty ? 0 : 1242} loading={loading} syncWithUrl={false}
        pageIndex={query.page} pageSize={query.pageSize} onQueryChange={setQuery}
        enableRowSelection selectedRowIds={selection} onSelectionChange={p => setSelection(p.selectedRowIds)}
        exportEndpoint="/fixture" onRefresh={() => {}} tableClassName="min-w-[1800px]" />
      <Table>
        <TableHeader>
          <TableRow><TableHead colSpan={2}>Inventory</TableHead></TableRow>
          <TableRow><TableHead>Warehouse</TableHead><TableHead>Stock</TableHead></TableRow>
        </TableHeader>
        <TableBody>{rows.map(row => <TableRow key={row.id}>
          <TableCell>{row.warehouse}</TableCell><TableCell>{row.stock}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
      <div className="overflow-x-auto">
        <table style={{ minWidth: 760 }}>
          <thead><tr><th>Warehouse</th><th>Stock</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.id}><td>{row.warehouse}</td><td>{row.stock}</td></tr>)}</tbody>
        </table>
      </div>
    </main>;
  }
  createRoot(document.getElementById("root")).render(<Fixture />);
`;

async function buildFixture() {
  const { build } = await import("esbuild");
  const { default: postcss } = await import("postcss");
  const { default: tailwind } = await import("@tailwindcss/postcss");
  const from = path.resolve("app/globals.css");
  const { css } = await postcss([tailwind()]).process(await readFile(from, "utf8"), { from });
  await mkdir(output, { recursive: true });
  await writeFile(output + "/tables.css", css);
  await build({
    stdin: { contents: fixture, loader: "jsx", resolveDir: process.cwd() },
    bundle: true,
    jsx: "automatic",
    outfile: output + "/tables.js",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [{
      name: "offline-fixture",
      setup(builder) {
        builder.onResolve({ filter: /^(next\/navigation|@\/lib\/(api|runtime-context))$/ },
          ({ path }) => ({ path, namespace: "offline" }));
        builder.onLoad({ filter: /.*/, namespace: "offline" }, () => ({
          contents: "export const useRouter=()=>({}),useSearchParams=()=>new URLSearchParams(),usePathname=()=>'/'; export const getBackendStorageUrl=x=>x; export default {};",
        }));
      },
    }],
  });
}

async function checkGeometry(viewport) {
  await viewport.evaluate(el => el.scrollTo(347, 220));
  const result = await viewport.evaluate(el => {
    const rect = node => node.getBoundingClientRect();
    const head = el.querySelector("thead");
    const row = el.querySelector("tbody tr");
    const pins = Array.from(head.querySelectorAll("th[data-pinned]"));
    return {
      scrolled: el.scrollTop > 0,
      sticky: Math.abs(rect(head).top - rect(el).top) < 2,
      aligned: Array.from(head.rows[head.rows.length - 1].cells)
        .every((cell, index) => Math.abs(rect(cell).left - rect(row.cells[index]).left) < 1),
      separate: pins.every((cell, index) => !index || rect(cell).left >= rect(pins[index - 1]).right - 1),
      room: el.clientWidth - pins.reduce((sum, cell) => sum + rect(cell).width, 0) >= 200,
    };
  });
  assert(Object.values(result).every(Boolean), JSON.stringify(result));
  await viewport.evaluate(el => el.scrollTo(0, 0));
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.HIVE_E2E_CHROMIUM_EXECUTABLE_PATH || undefined,
  });
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.setContent('<!doctype html><div id="root"></div>');
    // Simulate the Security tab mounting inside a zoom-in animation.
    await page.locator("#root").evaluate(root => { root.style.transform = "scale(0.95)"; });
    await page.addStyleTag({ path: output + "/tables.css" });
    await page.addScriptTag({ path: output + "/tables.js" });
    const grid = page.getByRole("region", { name: "Inventory" });
    const views = page.locator("main div:has(> table > thead)");
    await expect(views).toHaveCount(3);
    await expect(grid.locator('thead [data-pinned="left"]')).toHaveCount(3);
    await page.locator("#root").evaluate(root => { root.style.transform = ""; });
    await checkGeometry(views.first());
    for (const width of [1440, 1024, 768, 375, 320]) {
      await page.setViewportSize({ width, height: 850 });
      await page.evaluate(dark => document.documentElement.classList.toggle("dark", dark), width === 768 || width === 320);
      const pins = grid.locator("thead [data-pinned]");
      if (width < 400) await expect(pins).toHaveCount(1);
      if (width > 1000) await expect(grid.locator('thead [data-pinned="left"]')).toHaveCount(3);
      if (width === 1440) await expect(grid.locator('thead [data-pinned="right"]')).toHaveCount(1);
      const left = page.getByLabel("Scroll columns left");
      await page.getByLabel("Scroll columns right").click();
      await expect(left).toBeEnabled();
      await left.click();
      await expect(left).toBeDisabled();
      for (const view of await views.all()) await checkGeometry(view);
      const checkbox = grid.getByLabel("Select row").first();
      await checkbox.click();
      await expect(checkbox).toBeChecked();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.getByLabel("Clear selected rows").click();
      await expect(checkbox).not.toBeChecked();
      const column = grid.locator('th[data-column-id="name"]');
      const previous = await column.getAttribute("aria-sort");
      await column.getByRole("button").click();
      await expect(column).not.toHaveAttribute("aria-sort", previous);
      await grid.evaluate(el => el.scrollTop = 300);
      await page.getByLabel("Next page").click();
      await expect.poll(() => grid.evaluate(el => el.scrollTop)).toBe(0);
      console.log(width + "px passed");
    }
    await page.getByLabel("Rows per page").selectOption("10");
    await expect(grid.locator("tbody tr")).toHaveCount(10);
    await page.getByRole("textbox").fill("loading");
    await expect(grid.locator("table")).toHaveAttribute("aria-busy", "true");
    await page.getByRole("textbox").fill("empty");
    await expect(page.getByText(/No matching records/)).toBeInViewport();
    await page.getByLabel("Clear records search").click();
    await expect(grid.locator("tbody tr")).toHaveCount(10);
    await page.emulateMedia({ media: "print" });
    await expect(grid).toHaveCSS("max-height", "none");
    await expect(grid.locator("thead")).toHaveCSS("position", "static");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

if (!process.argv.includes("--test")) await buildFixture();
if (!process.argv.includes("--build")) await run();
