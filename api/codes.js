// Shared entry-codes database for Snap to Map (a Vercel function).
// Env: CODES_PASSWORD (required), DATABASE_URL or POSTGRES_URL (Postgres, required),
//      SESSION_SECRET (optional; changing it signs every device out).
//   GET  /api/codes?action=status          -> {ready}
//   POST /api/codes?action=login {password} -> {token}
//   GET  /api/codes                         -> {rows}            (Authorization: Bearer <token>)
//   POST /api/codes?action=import {rows}    -> {count}           adds or replaces places by id
//   PUT  /api/codes?id=<id> {row}           -> {ok}
//   DELETE /api/codes?id=<id>               -> {ok}
"use strict";
const crypto = require("crypto");

const PASSWORD = process.env.CODES_PASSWORD || "";
const DB_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
const SECRET = process.env.SESSION_SECRET || crypto.createHash("sha256").update("snapmap-codes:" + PASSWORD).digest("hex");
const DAYS = 180;

let pool, ready;
function db() {
  if (!pool) {
    const { Pool } = require("pg");
    const host = (() => { try { return new URL(DB_URL).hostname; } catch { return ""; } })();
    const local = !host.includes(".") || /^(localhost|127\.0\.0\.1)$/.test(host);
    pool = new Pool({ connectionString: DB_URL, max: 3, ssl: local || /sslmode=/.test(DB_URL) ? undefined : { rejectUnauthorized: false } });
    ready = pool.query(`CREATE TABLE IF NOT EXISTS snap_codes (
      id TEXT PRIMARY KEY, row JSONB NOT NULL, deleted BOOLEAN NOT NULL DEFAULT false,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  }
  return ready.then(() => pool);
}

const sign = v => crypto.createHmac("sha256", SECRET).update(v).digest("base64url");
const makeToken = () => { const v = "c1." + (Date.now() + DAYS * 864e5); return v + "." + sign(v); };
function validToken(t) {
  const i = (t || "").lastIndexOf("."); if (i < 0) return false;
  const v = t.slice(0, i), s = t.slice(i + 1), good = sign(v);
  return s.length === good.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(good)) && +v.split(".")[1] > Date.now();
}
function samePassword(a) {
  const x = crypto.createHash("sha256").update(String(a)).digest(), y = crypto.createHash("sha256").update(PASSWORD).digest();
  return PASSWORD.length > 0 && crypto.timingSafeEqual(x, y);
}
const fails = new Map();
const tooMany = ip => (fails.get(ip) || []).filter(t => Date.now() - t < 15 * 60e3).length >= 10;

const str = (v, n) => String(v ?? "").slice(0, n);
function cleanRow(r, id) {
  if (!r || typeof r !== "object") return null;
  id = str(id ?? r.id, 120).trim();
  const address = str(r.address, 300).trim();
  if (!id || !address) return null;
  const codes = (Array.isArray(r.codes) ? r.codes : []).map(c => str(c, 60).trim()).filter(Boolean).slice(0, 30);
  return { id, area: str(r.area, 120), address, codes, note: str(r.note, 1000), status: str(r.status, 60),
    changed: str(r.changed, 30), linked: str(r.linked, 1000) };
}

function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  res.end(JSON.stringify(obj));
}
async function body(req) {
  if (req.body !== undefined) return typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  let d = ""; for await (const c of req) { d += c; if (d.length > 3e6) throw new Error("too large"); }
  return d ? JSON.parse(d) : {};
}

module.exports = async (req, res) => {
  const url = new URL(req.url, "http://x"), action = url.searchParams.get("action") || "", id = url.searchParams.get("id");
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
  try {
    if (action === "status") return send(res, 200, { ready: Boolean(PASSWORD && DB_URL) });
    if (!PASSWORD || !DB_URL) return send(res, 503, { error: "not_set_up" });

    if (action === "login") {
      if (req.method !== "POST") return send(res, 405, { error: "post_only" });
      if (tooMany(ip)) return send(res, 429, { error: "too_many_tries" });
      const { password } = await body(req);
      if (!samePassword(password || "")) {
        fails.set(ip, [...(fails.get(ip) || []), Date.now()]);
        await new Promise(r => setTimeout(r, 800));
        return send(res, 401, { error: "wrong_password" });
      }
      return send(res, 200, { token: makeToken(), days: DAYS });
    }

    const m = String(req.headers.authorization || "").match(/^Bearer\s+(\S+)$/i);
    if (!m || !validToken(m[1])) return send(res, 401, { error: "signed_out" });
    const p = await db();

    if (req.method === "GET") {
      const r = await p.query("SELECT row FROM snap_codes WHERE NOT deleted ORDER BY updated_at");
      return send(res, 200, { rows: r.rows.map(x => x.row) });
    }
    if (req.method === "POST" && action === "import") {
      const rows = ((await body(req)).rows || []).map(r => cleanRow(r)).filter(Boolean).slice(0, 20000);
      if (!rows.length) return send(res, 400, { error: "no_rows" });
      await p.query(`INSERT INTO snap_codes (id, row, deleted, updated_at)
        SELECT x->>'id', x, false, now() FROM jsonb_array_elements($1::jsonb) x
        ON CONFLICT (id) DO UPDATE SET row = EXCLUDED.row, deleted = false, updated_at = now()`, [JSON.stringify(rows)]);
      return send(res, 200, { count: rows.length });
    }
    if (req.method === "PUT" && id) {
      const row = cleanRow((await body(req)).row, id);
      if (!row) return send(res, 400, { error: "bad_row" });
      await p.query(`INSERT INTO snap_codes (id, row, deleted, updated_at) VALUES ($1, $2, false, now())
        ON CONFLICT (id) DO UPDATE SET row = EXCLUDED.row, deleted = false, updated_at = now()`, [row.id, row]);
      return send(res, 200, { ok: true });
    }
    if (req.method === "DELETE" && id) {
      await p.query("UPDATE snap_codes SET deleted = true, updated_at = now() WHERE id = $1", [id]);
      return send(res, 200, { ok: true });
    }
    send(res, 404, { error: "not_found" });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: "server_error" });
  }
};
