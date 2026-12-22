import fs from "node:fs";
import path from "node:path";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".atlas": "text/plain; charset=utf-8",
  ".skel": "application/octet-stream",
};

export interface AssetRoots {
  beautifyRoot: string;
  coreRoot: string;
}

export function resolveSafeAssetPath(rootDir: string, wildcardPath: string): string | null {
  if (!wildcardPath || wildcardPath.includes("\0")) {
    return null;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(wildcardPath);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) {
    return null;
  }

  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, decoded.replace(/^\/+/, ""));
  if (
    resolvedTarget !== resolvedRoot &&
    !resolvedTarget.startsWith(resolvedRoot + path.sep)
  ) {
    return null;
  }
  return resolvedTarget;
}

function sendFile(req:FastifyRequest,reply:FastifyReply,file:string,stat:fs.Stats,cache:string) {
  const etag = `W/"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`;
  reply.header("X-Content-Type-Options","nosniff").header("Cache-Control",cache).header("ETag",etag).header("Last-Modified",stat.mtime.toUTCString());
  const tags = req.headers["if-none-match"];
  const since = req.headers["if-modified-since"];
  const match = typeof tags === "string"
    ? tags.split(",").some(t=>t.trim() === "*" || t.trim().replace(/^W\//,"") === etag.slice(2))
    : since && Math.floor(stat.mtimeMs/1000) <= Math.floor(Date.parse(since)/1000);
  if (match) return reply.code(304).send();
  return reply.header("Content-Type",MIME_TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream")
    .header("Content-Length",String(stat.size)).send(fs.createReadStream(file));
}

const mediaExtensions=new Set([".png",".jpg",".jpeg",".gif",".webp",".svg",".ico",".mp3",".ogg",".wav",".woff",".woff2",".ttf",".otf",".atlas",".skel",".json"]);
function serveFromRoot(rootDir: string) {
  let canonicalRoot: Promise<string>|undefined;
  return async (req: FastifyRequest<{ Params: { "*": string } }>, reply: FastifyReply) => {
    const rawPath = req.params["*"];
    const resolved = resolveSafeAssetPath(rootDir, rawPath);
    if (!resolved) {
      return reply.code(403).send({ error: "FORBIDDEN_PATH" });
    }

    // Only vend game media, not the reference checkout as a file server.
    const relative=path.relative(path.resolve(rootDir),resolved).split(path.sep).join("/");
    const parts=relative.split("/");
    const top=parts[0],ext=path.extname(relative).toLowerCase();
    const allowed=relative==="extension/十周年UI/spine.js" ||
      (mediaExtensions.has(ext) && (["image","audio","font"].includes(top??"") ||
        (top==="extension" && ["十周年UI","手杀ui"].includes(parts[1]??""))));
    if (!allowed || parts.some(part=>part.startsWith("."))) return reply.code(404).send({error:"ASSET_NOT_FOUND"});
    try {
      canonicalRoot ??= fs.promises.realpath(rootDir);
      const [base,file]=await Promise.all([canonicalRoot,fs.promises.realpath(resolved)]);
      if (!file.startsWith(base+path.sep)) return reply.code(404).send({error:"ASSET_NOT_FOUND"});
    } catch { return reply.code(404).send({error:"ASSET_NOT_FOUND"}); }

    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(resolved);
    } catch {
      return reply.code(404).send({ error: "ASSET_NOT_FOUND" });
    }

    if (!stat.isFile()) {
      return reply.code(404).send({ error: "ASSET_NOT_FOUND" });
    }

    return sendFile(req,reply,resolved,stat,"public, max-age=86400");
  };
}

export function registerAssetRoutes(app: FastifyInstance, roots: AssetRoots): void {
  app.get("/assets/beautify/*", serveFromRoot(roots.beautifyRoot));
  app.get("/assets/core/*", serveFromRoot(roots.coreRoot));
}

export function registerWebDistRoutes(app: FastifyInstance, webDistRoot: string): void {
  const resolvedDist = path.resolve(webDistRoot);
  if (!fs.existsSync(path.join(resolvedDist, "index.html"))) {
    return;
  }

  app.get("/", async (_req, reply) => {
    const indexPath = path.join(resolvedDist, "index.html");
    return reply
      .header("Content-Type", "text/html; charset=utf-8")
      .header("Cache-Control", "no-cache")
      .send(fs.createReadStream(indexPath));
  });

  app.setNotFoundHandler(async (req, reply) => {
    const urlPath = (req.url.split("?")[0] ?? "/").replace(/^\/+/, "");
    if (
      urlPath.startsWith("api/") ||
      urlPath === "api" ||
      urlPath.startsWith("ws") ||
      urlPath.startsWith("assets/beautify/") || urlPath.startsWith("assets/core/")
    ) {
      return reply.code(404).send({ error: "NOT_FOUND" });
    }

    const candidate = resolveSafeAssetPath(resolvedDist, urlPath);
    if (candidate) {
      try {
        const stat = await fs.promises.stat(candidate);
        if (stat.isFile()) {
          const cacheHeader = urlPath.startsWith("assets/")
            ? "public, max-age=31536000, immutable"
            : "public, max-age=3600";
          return sendFile(req,reply,candidate,stat,cacheHeader);
        }
      } catch {
        // Fall through to SPA index.html
      }
    }

    if (urlPath.startsWith("assets/") || path.extname(urlPath)) return reply.code(404).send({error:"NOT_FOUND"});
    const indexPath = path.join(resolvedDist, "index.html");
    return reply
      .header("Content-Type", "text/html; charset=utf-8")
      .header("Cache-Control", "no-cache")
      .send(fs.createReadStream(indexPath));
  });
}
