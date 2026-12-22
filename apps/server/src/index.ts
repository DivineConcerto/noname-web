import path from "node:path";
import { createServer } from "./app.js";

const PORT = Number(process.env.PORT ?? 3100);
const HOST = process.env.HOST ?? "0.0.0.0";
const DB_PATH =
  process.env.NONAME_DB_PATH ??
  path.resolve(import.meta.dirname, "../../../data/noname.db");

const { app } = await createServer({
  dbPath: DB_PATH,
  logger: true,
});

await app.listen({ port: PORT, host: HOST });
app.log.info(`Noname Web Server listening at http://${HOST}:${PORT}`);
