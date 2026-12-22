import path from "node:path";
import { createServer } from "./app.js";

const PORT = Number(process.env.PORT ?? 3100);
const HOST = process.env.HOST ?? "0.0.0.0";
const DB_PATH =
  process.env.DB_PATH ?? process.env.NONAME_DB_PATH ??
  path.resolve(import.meta.dirname, "../../../data/noname.db");

const { app } = await createServer({
  dbPath: DB_PATH,
  logger: true,
});

await app.listen({ port: PORT, host: HOST });
app.log.info(`Noname Web Server listening at http://${HOST}:${PORT}`);

let closing = false;
async function shutdown(): Promise<void> {
  if (closing) return;
  closing = true;
  try { await app.close(); }
  catch (err) { app.log.error(err); process.exitCode = 1; }
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
