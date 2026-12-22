import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { AuthResponse, LoginRequest, RegisterRequest, UserProfile } from "@noname/protocol";

interface UserRow {
  id: string;
  username: string;
  nickname: string;
  password_hash: string;
  created_at: number;
}

interface TokenPayload {
  sub: string;
  username: string;
  iat: number;
  exp: number;
}

const SCRYPT_KEYLEN = 64;
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function base64UrlDecode(input: string): Buffer {
  const padLen = (4 - (input.length % 4)) % 4;
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
  return Buffer.from(normalized, "base64");
}

function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(`${salt}:${derivedKey.toString("hex")}`);
    });
  });
}

function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const parts = storedHash.split(":");
    if (parts.length !== 2) {
      resolve(false);
      return;
    }
    const [salt, keyHex] = parts;
    if (!salt || !keyHex) {
      resolve(false);
      return;
    }
    const expected = Buffer.from(keyHex, "hex");
    crypto.scrypt(password, salt, expected.length, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      if (derivedKey.length !== expected.length) {
        resolve(false);
        return;
      }
      resolve(crypto.timingSafeEqual(derivedKey, expected));
    });
  });
}

export class AuthError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function getAuthSecret(secret: string | undefined, production = process.env.NODE_ENV === "production"): string {
  const devDefault = "noname-web-dev-secret-change-me";
  if (production && (!secret || Buffer.byteLength(secret, "utf8") < 32 || secret === devDefault)) {
    throw new Error("Production requires JWT_SECRET: supply at least 32 bytes of random secret material.");
  }
  return secret || devDefault;
}

export class AuthService {
  private readonly db: DatabaseSync;
  private readonly secret: string;

  constructor(db: DatabaseSync, secret?: string) {
    this.db = db;
    this.secret = getAuthSecret(secret ?? process.env.JWT_SECRET ?? process.env.NONAME_AUTH_SECRET);
  }

  private signToken(user: UserProfile): string {
    const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const now = Date.now();
    const payloadObj: TokenPayload = {
      sub: user.id,
      username: user.username,
      iat: now,
      exp: now + TOKEN_TTL_MS,
    };
    const payload = base64UrlEncode(JSON.stringify(payloadObj));
    const signingInput = `${header}.${payload}`;
    const signature = crypto
      .createHmac("sha256", this.secret)
      .update(signingInput)
      .digest();
    return `${signingInput}.${base64UrlEncode(signature)}`;
  }

  verifyToken(token: string): UserProfile | null {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, payload, sigB64] = parts;
    if (!header || !payload || !sigB64) return null;

    const signingInput = `${header}.${payload}`;
    const expectedSig = crypto
      .createHmac("sha256", this.secret)
      .update(signingInput)
      .digest();
    const actualSig = base64UrlDecode(sigB64);

    if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
      return null;
    }

    try {
      const parsed = JSON.parse(base64UrlDecode(payload).toString("utf8")) as TokenPayload;
      if (!parsed.sub || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
        return null;
      }
      return this.getUserById(parsed.sub);
    } catch {
      return null;
    }
  }

  getUserById(id: string): UserProfile | null {
    const row = this.db
      .prepare("SELECT id, username, nickname, created_at FROM users WHERE id = ?")
      .get(id) as Omit<UserRow, "password_hash"> | undefined;
    if (!row) return null;
    return {
      id: row.id,
      username: row.username,
      nickname: row.nickname,
      createdAt: row.created_at,
    };
  }

  async register(input: RegisterRequest): Promise<AuthResponse> {
    const existing = this.db
      .prepare("SELECT id FROM users WHERE username = ?")
      .get(input.username) as { id: string } | undefined;
    if (existing) {
      throw new AuthError("USERNAME_TAKEN", "该用户名已被注册", 409);
    }

    const id = `u_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const passwordHash = await hashPassword(input.password);
    const createdAt = Date.now();

    const insert = this.db
      .prepare(
        "INSERT INTO users (id, username, nickname, password_hash, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(username) DO NOTHING"
      )
      .run(id, input.username, input.nickname, passwordHash, createdAt);
    if (!insert.changes) throw new AuthError("USERNAME_TAKEN", "该用户名已被注册", 409);

    const user: UserProfile = {
      id,
      username: input.username,
      nickname: input.nickname,
      createdAt,
    };
    const token = this.signToken(user);
    return { token, user };
  }

  async login(input: LoginRequest): Promise<AuthResponse> {
    const row = this.db
      .prepare("SELECT id, username, nickname, password_hash, created_at FROM users WHERE username = ?")
      .get(input.username) as UserRow | undefined;

    if (!row) {
      throw new AuthError("INVALID_CREDENTIALS", "用户名或密码错误", 401);
    }

    const ok = await verifyPassword(input.password, row.password_hash);
    if (!ok) {
      throw new AuthError("INVALID_CREDENTIALS", "用户名或密码错误", 401);
    }

    const user: UserProfile = {
      id: row.id,
      username: row.username,
      nickname: row.nickname,
      createdAt: row.created_at,
    };
    const token = this.signToken(user);
    return { token, user };
  }
}
