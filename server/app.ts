import express from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { ids, empty } from "../shared";
import { sample, validated } from "./content";
import type { Database } from "./db";

const title = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value));
const create = z.object({ title, content: z.unknown().optional() }).strict();
const patch = create
  .partial()
  .extend({ version: z.number().int().positive() })
  .strict();
const share = z
  .object({
    member: z.enum(ids),
    role: z.enum(["viewer", "editor"]).nullable(),
  })
  .strict();
const fields = `d.id,d.owner,d.title,d.version,d.updated,
 CASE WHEN d.owner=$2 THEN 'owner' ELSE a.role END AS role,
 EXISTS(SELECT 1 FROM draftly_access WHERE doc=d.id) AS shared`;
const visible = `FROM draftly_docs d LEFT JOIN draftly_access a ON a.doc=d.id AND a.member=$2
 WHERE d.space=$1 AND (d.owner=$2 OR a.member IS NOT NULL)`;
function clean(input: unknown) {
  try {
    return JSON.stringify(validated(input));
  } catch {
    throw new Error("Invalid document");
  }
}
export function appFor(db: Database) {
  const app = express();
  app.disable("x-powered-by");
  if (process.env.RENDER) app.set("trust proxy", 1);
  app.get("/health", async (_, res) => {
    await db.query("SELECT 1");
    res.json({ ok: true });
  });
  const api = express.Router();
  app.use("/api", api);
  api.use(
    rateLimit({
      windowMs: 60000,
      limit: 200,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: "Too many requests. Retry in a minute." },
    }),
  );
  api.use(express.json({ limit: "1mb" }));
  api.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    const space = req.get("X-Space"),
      user = req.get("X-User");
    if (
      !z.uuid().safeParse(space).success ||
      !z.enum(ids).safeParse(user).success
    ) {
      res.status(401).json({ error: "Select a demo user." });
      return;
    }
    res.locals.keys = [space, user];
    next();
  });
  api.param("id", (_req, res, next, id) => {
    if (!z.uuid().safeParse(id).success)
      return res.status(400).json({ error: "Invalid document ID." });
    next();
  });
  // First visit creates examples atomically. Empty workspaces stay empty after deletion.
  api.post("/workspace", async (_, res) => {
    const [space] = res.locals.keys;
    await db.query(
      `WITH fresh AS (INSERT INTO draftly_spaces(id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING id),
 docs AS (INSERT INTO draftly_docs(id,space,owner,title,content,updated)
 SELECT v.id,f.id,v.owner,v.title,v.content,now()-v.age FROM fresh f CROSS JOIN (VALUES
 ($2::uuid,'alex','Product launch brief',$3::jsonb,interval '15 minutes'),
 ($4::uuid,'sara','Design review notes',$5::jsonb,interval '2 hours'),
 ($6::uuid,'alex','Weekly team sync',$7::jsonb,interval '1 day')) v(id,owner,title,content,age) RETURNING id,owner)
 INSERT INTO draftly_access(doc,member,role) SELECT id,CASE WHEN owner='alex' THEN 'james' ELSE 'alex' END,
 CASE WHEN owner='alex' THEN 'viewer' ELSE 'editor' END FROM docs WHERE id<>$6`,
      [
        space,
        randomUUID(),
        JSON.stringify(
          sample(
            "Product launch brief",
            "Our first release helps small teams collect feedback in one place.\n\nLaunch checklist\nInvite five teams to the pilot.\nReview onboarding feedback with design.\nPublish the getting started guide.",
          ),
        ),
        randomUUID(),
        JSON.stringify(
          sample(
            "Design review notes",
            "We tested the new onboarding flow with the product team.\n\nNext steps\nSimplify the first screen and move setup tips into the editor.",
          ),
        ),
        randomUUID(),
        JSON.stringify(
          sample(
            "Weekly team sync",
            "What did we ship this week?\n\nWhat needs a decision?\n\nWho owns the next steps?",
          ),
        ),
      ],
    );
    res.sendStatus(204);
  });
  api.get("/docs", async (_, res) => {
    res.json(
      (
        await db.query(
          "SELECT " + fields + " " + visible + " ORDER BY d.updated DESC",
          res.locals.keys,
        )
      ).rows,
    );
  });
  api.get("/docs/:id", async (req, res) => {
    const row = (
      await db.query(
        "SELECT " +
          fields +
          `,d.content,CASE WHEN d.owner=$2 THEN COALESCE((SELECT jsonb_object_agg(member,role) FROM draftly_access WHERE doc=d.id),'{}'::jsonb) ELSE '{}'::jsonb END AS grants ` +
          visible +
          " AND d.id=$3",
        [...res.locals.keys, req.params.id],
      )
    ).rows[0];
    if (!row)
      return res
        .status(404)
        .json({ error: "This document was deleted or access was removed." });
    res.json(row);
  });
  api.post("/docs", async (req, res) => {
    const body = create.parse(req.body);
    const id = randomUUID();
    const result = await db.query(
      `INSERT INTO draftly_docs(space,owner,id,title,content)
 SELECT $1,$2,$3,$4,$5 WHERE (SELECT count(*) FROM draftly_docs WHERE space=$1)<100 RETURNING id`,
      [
        ...res.locals.keys,
        id,
        body.title,
        clean(body.content === undefined ? empty : body.content),
      ],
    );
    if (!result.rows.length)
      return res
        .status(409)
        .json({ error: "Workspace limit reached. Delete a document first." });
    res.status(201).json({ id });
  });
  api.patch("/docs/:id", async (req, res) => {
    const body = patch.parse(req.body);
    if (!body.title && body.content === undefined)
      return res.status(400).json({ error: "Nothing to save." });
    const content = body.content === undefined ? null : clean(body.content);
    const params = [...res.locals.keys, req.params.id];
    const result = await db.query(
      `UPDATE draftly_docs d SET version=version+1,updated=now(),
 title=COALESCE($5,title),content=COALESCE($6::jsonb,content)
 WHERE space=$1 AND id=$3 AND version=$4 AND (owner=$2 OR ($5::text IS NULL AND EXISTS
 (SELECT 1 FROM draftly_access WHERE doc=d.id AND member=$2 AND role='editor')))
 RETURNING version,title,updated`,
      [...params, body.version, body.title ?? null, content],
    );
    if (result.rows.length) return res.json(result.rows[0]);
    const current = (
      await db.query(
        "SELECT " + fields + " " + visible + " AND d.id=$3",
        params,
      )
    ).rows[0];
    if (
      !current ||
      current.role === "viewer" ||
      (body.title && current.role !== "owner")
    )
      return res
        .status(403)
        .json({ error: "You no longer have permission to save this change." });
    res.status(409).json({
      error: "Someone saved a newer version. Copy your edits before reloading.",
    });
  });
  api.put("/docs/:id/access", async (req, res) => {
    const { member, role } = share.parse(req.body);
    const params = [...res.locals.keys, req.params.id, member];
    if (member === params[1])
      return res
        .status(400)
        .json({ error: "You cannot change your own role." });
    const owned =
      "SELECT id FROM draftly_docs WHERE space=$1 AND owner=$2 AND id=$3";
    const r = role
      ? await db.query(
          `INSERT INTO draftly_access(doc,member,role) SELECT id,$4,$5 FROM (${owned}) d ON CONFLICT(doc,member) DO UPDATE SET role=excluded.role RETURNING doc`,
          [...params, role],
        )
      : await db.query(
          `DELETE FROM draftly_access WHERE doc IN (${owned}) AND member=$4 RETURNING doc`,
          params,
        );
    if (!r.rows.length)
      return res
        .status(403)
        .json({ error: "Only the owner can manage existing access." });
    res.sendStatus(204);
  });
  api.delete("/docs/:id", async (req, res) => {
    const r = await db.query(
      "DELETE FROM draftly_docs WHERE space=$1 AND owner=$2 AND id=$3 RETURNING id",
      [...res.locals.keys, req.params.id],
    );
    if (!r.rows.length)
      return res
        .status(403)
        .json({ error: "Only the owner can delete this document." });
    res.sendStatus(204);
  });
  api.use((_, res) => res.status(404).json({ error: "Unknown endpoint." }));
  app.use(express.static("dist"));
  const handle: express.ErrorRequestHandler = (err, _req, res, _next) => {
    if (
      err instanceof z.ZodError ||
      err.message === "Invalid document" ||
      err.status === 400 ||
      err.code === "22P05"
    )
      return res
        .status(400)
        .json({ error: "Check the title and document format." });
    if (err.status === 413)
      return res
        .status(413)
        .json({ error: "Document is too large. Reduce it to under 1 MB." });
    console.error("Request failed", err.code || err.name);
    res.status(500).json({ error: "Could not reach storage. Please retry." });
  };
  app.use(handle);
  return app;
}
