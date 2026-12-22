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

function serveFromRoot(rootDir: string) {
  return async (req: FastifyRequest<{ Params: { "*": string } }>, reply: FastifyReply) => {
    const rawPath = req.params["*"];
    const resolved = resolveSafeAssetPath(rootDir, rawPath);
    if (!resolved) {
      return reply.code(403).send({ error: "FORBIDDEN_PATH" });
    }

    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(resolved);
    } catch {
      return reply.code(404).send({ error: "ASSET_NOT_FOUND" });
    }

    if (!stat.isFile()) {
      return reply.code(404).send({ error: "ASSET_NOT_FOUND" });
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? "application/octet-stream";

    reply
      .header("Content-Type", contentType)
      .header("Cache-Control", "public, max-age=86400, immutable")
      .header("Content-Length", String(stat.size));

    return reply.send(fs.createReadStream(resolved));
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
          const ext = path.extname(candidate).toLowerCase();
          const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
          const cacheHeader = urlPath.startsWith("assets/")
            ? "public, max-age=31536000, immutable"
            : "public, max-age=3600";
          return reply
            .header("Content-Type", contentType)
            .header("Cache-Control", cacheHeader)
            .send(fs.createReadStream(candidate));
        }
      } catch {
        // Fall through to SPA index.html
      }
    }

    const indexPath = path.join(resolvedDist, "index.html");
    return reply
      .header("Content-Type", "text/html; charset=utf-8")
      .header("Cache-Control", "no-cache")
      .send(fs.createReadStream(indexPath));
  });
}
