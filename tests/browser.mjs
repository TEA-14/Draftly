import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const base = process.env.TEST_URL || "http://127.0.0.1:4321/";
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: { width: 1360, height: 860 },
});
const page = await context.newPage();
const errors = [];
context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
page.on("pageerror", (e) => errors.push(e.message));
mkdirSync(".local", { recursive: true });
mkdirSync("docs/screenshots", { recursive: true });
const shot = async (name) =>
  page.screenshot({ path: "docs/screenshots/" + name + ".png" });
const button = (name, p = page) => p.getByRole("button", { name, exact: true });
const click = async (name, p = page) => button(name, p).click();
const wait = async (t) => page.getByText(t, { exact: true }).first().waitFor();
const goBack = async () => click("Back to documents");
const body = page.locator(".tiptap");
const title = page.getByLabel("Document title");
const switchTo = async (name) => {
  await click("Switch demo user");
  await page.locator(".accounts button").filter({ hasText: name }).click();
  await wait("Welcome back, " + name + ".");
};
const access = async (name, role) => {
  const r = page.waitForResponse(
    (r) => r.url().endsWith("/access") && r.request().method() === "PUT",
  );
  await page.getByLabel(name + " access").selectOption(role);
  assert.equal((await r).status(), 204);
  await button("Done").waitFor();
};
const open = async (name) =>
  page.locator(".titleBtn").filter({ hasText: name }).click();
try {
  page.setDefaultTimeout(16000);
  await page.goto(base, { timeout: 110000 });
  await wait("Product launch brief");
  await shot("01-library");
  console.log("PASS library");
  await click("New document");
  await title.fill("Research sprint");
  await body.click();
  await page.getByLabel("Text style").selectOption("1");
  await page.keyboard.type("Research sprint");
  await page.keyboard.press("Enter");
  await click("Bold");
  await page.keyboard.type("Goal");
  await click("Bold");
  await page.keyboard.type(
    " — Understand where people lose time while sharing a draft.",
  );
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.getByLabel("Text style").selectOption("2");
  await page.keyboard.type("Before the interviews");
  await page.keyboard.press("Enter");
  await click("Bulleted list");
  await page.keyboard.type("Prepare a short interview guide");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Invite six participants");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Agree on a note-taking format");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await click("Italic");
  await click("Underline");
  await page.keyboard.type("Next review");
  await click("Underline");
  await click("Italic");
  await page.keyboard.type(" — Friday at 10 AM");
  await click("Save document");
  await wait("Saved");
  const docUrl = page.url();
  await page.reload();
  await body.locator("h1").waitFor();
  assert.equal(await title.inputValue(), "Research sprint");
  assert.equal(await body.locator("li").count(), 3);
  for (const tag of ["strong", "em", "u"])
    assert.ok(await body.locator(tag).count());
  assert.ok(
    parseInt(await page.locator(".status span").last().innerText()) > 20,
  );
  await shot("02-editor");
  console.log("PASS title, formatting and reload");
  await click("Share");
  await access("Sara Ahmed", "editor");
  await access("James Wilson", "viewer");
  await wait("James Wilson can now view this document.");
  await shot("03-sharing");
  await click("Done");
  await click("Share");
  assert.equal(
    await page.getByLabel("Sara Ahmed access").inputValue(),
    "editor",
  );
  await click("Done");
  await goBack();
  await switchTo("Sara");
  await page
    .locator("nav button")
    .filter({ hasText: "Shared with me" })
    .click();
  await open("Research sprint");
  await body.waitFor();
  assert.ok((await title.getAttribute("readonly")) !== null);
  assert.equal(await button("Share").count(), 0);
  await body.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Reviewed by Sara");
  await goBack();
  await switchTo("James");
  await open("Research sprint");
  await wait("Reviewed by Sara");
  assert.equal(await body.getAttribute("contenteditable"), "false");
  assert.equal(await page.getByRole("toolbar").count(), 0);
  await goBack();
  console.log("PASS shared editor, save on exit and read-only viewer");
  await switchTo("Alex");
  await open("Research sprint");
  await click("Share");
  await access("James Wilson", "");
  await click("Done");
  await goBack();
  await switchTo("James");
  await page.goto(docUrl, { waitUntil: "commit" });
  await wait("This document was deleted or access was removed.");
  await click("Return to documents");
  await switchTo("Alex");
  console.log("PASS revoked deep link");
  const upload = async (name, data) =>
    page.locator("input[type=file]").setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(data),
    });
  await upload("bad.docx", "X");
  await page.getByRole("alert").waitFor();
  await upload("Notes.txt", "Hello\n\n<strong>Plain text</strong> café");
  await body.waitFor();
  assert.equal(await title.inputValue(), "Notes");
  assert.ok(
    (await body.innerText()).includes("<strong>Plain text</strong> café"),
  );
  await goBack();
  await click("Actions for Notes");
  await click("Rename");
  await title.fill("Interview notes");
  await click("Save name");
  await wait("Interview notes");
  await page.getByRole("searchbox").fill("interview");
  assert.equal(await page.locator(".titleBtn").count(), 1);
  await click("Actions for Interview notes");
  await click("Delete");
  await page.getByRole("dialog").getByText("Delete", { exact: true }).click();
  await wait("No matching documents");
  await page.getByRole("searchbox").fill("");
  console.log("PASS invalid upload, plain text import, search, rename, delete");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("04-mobile");
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await open("Research sprint");
  await body.waitFor();
  assert.ok(
    parseInt(await page.locator(".status span").last().innerText()) > 20,
  );
  await shot("05-phone-editor");
  const other = await context.newPage();
  await other.goto(docUrl);
  await other.locator(".tiptap").waitFor();
  await title.fill("Research sprint v2");
  await click("Save document");
  await wait("Saved");
  await other.locator(".tiptap").click();
  await other.keyboard.type("Older version");
  await other
    .getByText(/Someone saved a newer version/)
    .waitFor({ timeout: 8000 });
  other.on("dialog", (d) => d.accept());
  await click("Reload latest", other);
  await other.waitForFunction(
    () => document.querySelector("input.title")?.value === "Research sprint v2",
  );
  console.log("PASS mobile viewport and multi-tab conflict recovery");
  assert.deepEqual(errors, []);
} catch (e) {
  await page.screenshot({ path: ".local/failure.png" });
  console.log(
    "Failure:",
    (await page.locator("body").innerText()).slice(-350),
    errors,
  );
  throw e;
} finally {
  await browser.close();
}
