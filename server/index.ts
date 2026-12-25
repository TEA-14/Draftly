import "dotenv/config";
import { initialize, database } from "./db";
import { appFor } from "./app";
async function main() {
  const db = await database(process.env.DATABASE_URL);
  await initialize(db);
  const port = Number(process.env.PORT || 4321);
  const server = appFor(db).listen(
    port,
    process.env.RENDER ? "0.0.0.0" : "127.0.0.1",
    () => console.log("Draftly listening on " + port),
  );
  process.on("SIGTERM", () => server.close(() => void db.close()));
}
main().catch((e) => {
  console.error(
    "Startup failed. Check database configuration.",
    e.code || e.name,
  );
  process.exit(1);
});
