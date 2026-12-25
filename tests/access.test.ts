import { it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { appFor } from "../server/app";
import { database, initialize, type Database } from "../server/db";
import { empty } from "../shared";
let db: Database, app: ReturnType<typeof appFor>;
const space = randomUUID();
function user(name = "alex", key = space) {
  return request.agent(app).set("X-Space", key).set("X-User", name);
}
beforeAll(async () => {
  db = await database(undefined, true);
  await initialize(db);
  app = appFor(db);
  await user().post("/api/workspace").expect(204);
}, 30000);
afterAll(async () => {
  await db?.close();
});
async function make() {
  const r = await user().post("/api/docs").send({ title: "Test" }).expect(201);
  return "/api/docs/" + r.body.id;
}
it("isolates workspaces and seeds examples only once", async () => {
  await user().post("/api/workspace").expect(204);
  expect((await user().get("/api/docs")).body).toHaveLength(3);
  await request(app).get("/api/docs").expect(401);
  const path = await make();
  await user("alex", randomUUID()).get(path).expect(404);
  await user("james").get(path).expect(404);
});
it("enforces ownership and changes permissions on an open document", async () => {
  const path = await make(),
    alex = user(),
    sara = user("sara");
  const set = (role: string | null) =>
    alex
      .put(path + "/access")
      .send({ member: "sara", role })
      .expect(204);
  await set("viewer");
  await sara.get(path).expect(200);
  await sara.patch(path).send({ version: 1, content: empty }).expect(403);
  await set("editor");
  await sara.patch(path).send({ title: "mine", version: 1 }).expect(403);
  await sara.delete(path).expect(403);
  await sara
    .put(path + "/access")
    .send({ member: "james", role: "editor" })
    .expect(403);
  const content = {
    type: "doc",
    content: [
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Plan", marks: [{ type: "bold" }] }],
      },
    ],
  };
  await sara.patch(path).send({ version: 1, content }).expect(200);
  expect(
    (await alex.get(path)).body.content.content[0].content[0].marks[0].type,
  ).toBe("bold");
  await set(null);
  await sara.get(path).expect(404);
  await sara.patch(path).send({ version: 2, content: empty }).expect(403);
  await alex.delete(path).expect(204);
  await alex.get(path).expect(404);
});
it("accepts exactly one concurrent write for a version", async () => {
  const path = await make();
  const results = await Promise.all(
    ["A", "B"].map((title) => user().patch(path).send({ version: 1, title })),
  );
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  expect((await user().get(path)).body.version).toBe(2);
});
it("rejects invalid document shapes, blank titles and unknown identities", async () => {
  await user("nobody").get("/api/docs").expect(401);
  await user().post("/api/docs").send({ title: " " }).expect(400);
  await user()
    .post("/api/docs")
    .send({
      title: "Bad",
      content: { type: "doc", content: [{ type: "script" }] },
    })
    .expect(400);
});

it("rejects writes without a session, across spaces and with a forged owner field", async () => {
  const path = await make();
  await request(app)
    .patch(path)
    .send({ version: 1, content: empty })
    .expect(401);
  const external = user("alex", randomUUID());
  await external.patch(path).send({ version: 1, title: "Other" }).expect(403);
  await external.delete(path).expect(403);
  await external
    .put(path + "/access")
    .send({ member: "james", role: "viewer" })
    .expect(403);
  await user()
    .patch(path)
    .send({ version: 1, owner: "james", title: "Mine" })
    .expect(400);
  expect((await user().get(path)).body.version).toBe(1);
});
it("rejects oversized requests, malformed IDs, invalid titles and invalid headings", async () => {
  const path = await make();
  await user().get("/api/docs/bad-id").expect(400);
  await user()
    .patch(path)
    .send({ version: 1, title: "x".repeat(121) })
    .expect(400);
  await user()
    .patch(path)
    .send({ version: 1, title: "bad\u0000title" })
    .expect(400);
  await user()
    .patch(path)
    .send({
      version: 1,
      content: {
        type: "doc",
        content: [{ type: "heading", attrs: { level: 7 } }],
      },
    })
    .expect(400);
  await user()
    .post("/api/docs")
    .send({ title: "x".repeat(1024 * 1024) })
    .expect(413);
});
it("validates sharing roles and removes grants on deletion", async () => {
  const path = await make();
  const grant = (member: string, role: string) =>
    user()
      .put(path + "/access")
      .send({ member, role });
  await grant("alex", "viewer").expect(400);
  await grant("james", "owner").expect(400);
  await grant("nobody", "editor").expect(400);
  await grant("james", "editor").expect(204);
  await grant("james", "viewer").expect(204);
  const viewer = user("james");
  expect((await viewer.get(path)).body.grants).toEqual({});
  await viewer.patch(path).send({ version: 1, content: empty }).expect(403);
  await user().delete(path).expect(204);
  await viewer.get(path).expect(404);
  expect(
    (
      await db.query("SELECT doc FROM draftly_access WHERE doc=$1", [
        path.split("/").pop(),
      ])
    ).rows,
  ).toHaveLength(0);
});
it("preserves multilingual text and excludes content from library metadata", async () => {
  const text = "Résumé · مرحبا · 日本語 · 📝";
  const content = {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
  const {
    body: { id },
  } = await user().post("/api/docs").send({ title: text, content }).expect(201);
  expect((await user().get("/api/docs/" + id)).body.content).toEqual(content);
  const list = (await user().get("/api/docs")).body;
  expect(list.find((row: { id: string }) => row.id === id)).not.toHaveProperty(
    "content",
  );
});
