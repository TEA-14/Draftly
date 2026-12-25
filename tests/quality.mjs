import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const home = process.env.TEST_URL || "http://127.0.0.1:4321/";
const browser = await chromium.launch({ channel: "chrome" });
mkdirSync(".local/qa", { recursive: true });
const ctx = await browser.newContext();
const page = await ctx.newPage();
const errors = [];
ctx.on("page", (p) => p.on("pageerror", (err) => errors.push(err.message)));
page.on("pageerror", (err) => errors.push(err.message));
page.setDefaultTimeout(18000);
const button = (name, p = page) => p.getByRole("button", { name, exact: true });
const click = (name, p = page) => button(name, p).click();
const title = page.getByLabel("Document title");
const body = page.locator(".tiptap");
const saved = () => page.getByText("Saved", { exact: true }).waitFor();
const upload = (name, content) =>
  page
    .locator("input[type=file]")
    .setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(content),
    });
async function pdf(name) {
  // Native print preview owns the tab until the user closes it. Check the
  // beforeprint event in another tab and render the same CSS through Chromium.
  const preview = await ctx.newPage();
  await preview.goto(page.url());
  await preview.locator(".tiptap").waitFor();
  await preview.evaluate(() =>
    window.addEventListener(
      "beforeprint",
      () => {
        window.__pdfTitle = document.title;
      },
      { once: true },
    ),
  );
  await click("Export PDF", preview);
  await preview.waitForFunction(() => !!window.__pdfTitle);
  assert.equal(
    await preview.evaluate(() => window.__pdfTitle),
    await title.inputValue(),
  );
  await preview.close();
  await page.pdf({
    path: ".local/qa/" + name + ".pdf",
    preferCSSPageSize: true,
    displayHeaderFooter: false,
  });
}
try {
  await page.goto(home, { timeout: 100000 });
  await page.getByText("Product launch brief").waitFor();
  for (const [file, data, message] of [
    ["empty.txt", "  ", "non-empty"],
    ["large.txt", "a".repeat(102401), "100 KB"],
    ["invalid.txt", [0xff, 0xff], "UTF-8"],
    ["binary.txt", "hello\0", "non-empty"],
    ["many.txt", "a\n".repeat(5000), "5,000"],
    ["unsupported.pdf", "invalid", "100 KB"],
  ]) {
    await upload(file, data);
    await page.getByRole("alert").filter({ hasText: message }).waitFor();
    await click("Refresh");
  }
  console.log("PASS invalid import matrix");
  const content = [
    "First line — café © 2026",
    "<script>sample</script>",
    "مرحبا دنیا",
    "",
    ...Array.from(
      { length: 110 },
      (_, i) =>
        "Review point " + (i + 1) + " — test notes and follow-up actions.",
    ),
    "End of document",
  ].join("\r\n");
  await upload("Case study.TXT", content);
  await body.waitFor();
  assert.equal(await title.inputValue(), "Case study");
  assert.equal(await body.locator("script").count(), 0);
  await page.reload();
  await body.getByText("مرحبا دنیا").waitFor();
  await body.getByText("End of document").scrollIntoViewIfNeeded();
  await pdf("multi");
  console.log("PASS Unicode, literal markup and multi-page export");
  await click("Back to documents");
  await click("New document");
  await title.fill("Team plan");
  await body.click();
  await page.getByLabel("Text style").selectOption("1");
  await page.keyboard.type("Team plan");
  await page.keyboard.press("Enter");
  await click("Numbered list");
  await page.keyboard.type("Write the brief");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Review with Sara");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Undo this");
  await click("Undo");
  assert.ok(!(await body.innerText()).includes("Undo this"));
  await click("Redo");
  assert.ok((await body.innerText()).includes("Undo this"));
  await page.keyboard.press("Control+s");
  await saved();
  await page.reload();
  await body.locator("ol").waitFor();
  await pdf("formatted");
  console.log("PASS ordered list, undo, redo, shortcut and export");
  for (const width of [320, 390, 768, 1360]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + width,
    );
    assert.ok((await button("Export PDF").boundingBox()).width >= 24);
  }
  console.log("PASS four editor viewport widths");
  await page.getByLabel("Document title").click();
  let attempts = 0;
  await page.route("**/api/docs/*", async (route) => {
    if (route.request().method() === "PATCH") {
      attempts++;
      if (attempts === 1) return route.abort();
      if (attempts === 2)
        await new Promise((resolve) => setTimeout(resolve, 750));
    }
    await route.continue();
  });
  await title.fill("Pending save");
  await page.getByRole("alert").waitFor();
  await click("Retry");
  await title.fill("Newer title");
  await saved();
  assert.equal(attempts, 3);
  await page.unroute("**/api/docs/*");
  await page.reload();
  await title.waitFor();
  assert.equal(await title.inputValue(), "Newer title");
  console.log("PASS retry with concurrent typing");
  await page.route("**/api/docs/*", (r) =>
    r.request().method() === "PATCH" ? r.abort() : r.continue(),
  );
  await title.click();
  await title.fill("Recovered after reload");
  await body.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Recovered body");
  await page.getByRole("alert").waitFor();
  page.once("dialog", (d) => d.accept());
  await page.reload();
  await page.getByText(/Recovered unsaved edits/).waitFor();
  assert.equal(await title.inputValue(), "Recovered after reload");
  assert.ok((await body.innerText()).includes("Recovered body"));
  await page.unroute("**/api/docs/*");
  await click("Retry");
  await saved();
  await page.reload();
  await body.waitFor();
  assert.ok((await body.innerText()).includes("Recovered body"));
  console.log("PASS recovery of title and content on interrupted reload");
  await click("Share");
  const sara = page.getByLabel("Sara Ahmed access");
  await sara.selectOption("editor");
  await page.getByText(/can now edit/).waitFor();
  const guest = await ctx.newPage();
  await guest.goto(home);
  await click("Switch demo user", guest);
  await guest.locator(".accounts button").filter({ hasText: "Sara" }).click();
  await guest.getByText("Recovered after reload", { exact: true }).click();
  await guest.locator(".tiptap").waitFor();
  await sara.selectOption("");
  await page.getByText("Access removed.").waitFor();
  await guest.locator(".tiptap").click();
  await guest.keyboard.type("Denied content");
  await guest.getByRole("alert").filter({ hasText: "permission" }).waitFor();
  await guest.close();
  await click("Done");
  await page.reload();
  await body.waitFor();
  assert.ok(!(await body.innerText()).includes("Denied content"));
  console.log("PASS access removed while editing");
  assert.deepEqual(errors, []);
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(0, 280), errors);
  await page.screenshot({ path: ".local/qa/failure.png" });
  throw e;
} finally {
  await browser.close();
}
