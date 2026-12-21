"use strict";
/* Staff accounts: scrypt password hashes, hashed session tokens, roles and restaurant scope. */
const crypto = require("node:crypto");
const { fail, sha256, token, safeEqual, now, rateLimit, production } = require("./util");
const PERMS = { staff: ["orders", "payments"] };
PERMS.manager = [...PERMS.staff, "menu", "beverages", "restaurants", "tax_draft", "reports"];
PERMS.owner = [...PERMS.manager, "payment_config", "tax_approve", "users", "audit"];
const SESSION = 12 * 3600e3;

module.exports = function auth(db) {
  const hash = (pw) => { const salt = crypto.randomBytes(16).toString("hex"); return salt + ":" + crypto.scryptSync(pw, salt, 64).toString("hex"); };
  const check = (pw, h) => { const [salt, k] = h.split(":"); return safeEqual(crypto.scryptSync(pw, salt, 64).toString("hex"), k); };
  const DUMMY = hash(token());

  /* First start: create the owner account. */
  function bootstrap() {
    if (db.get("SELECT 1 AS x FROM staff LIMIT 1")) return null;
    let pw = process.env.ADMIN_PASSWORD, made = false;
    if (!pw || pw.length < 10) {
      if (production() || pw) { console.error("\nSet ADMIN_PASSWORD (10 or more characters) before the first start.\n"); process.exit(1); }
      pw = crypto.randomBytes(9).toString("base64url"); made = true;
    }
    db.insert("staff", { username: "owner", password_hash: hash(pw), role: "owner", created_at: now() });
    return made ? pw : null;
  }
  function login(username, password, ip) {
    username = String(username || "").trim().toLowerCase();
    rateLimit("login-ip:" + ip, 20, 900); rateLimit("login:" + ip + ":" + username, 8, 900, "Too many sign-in attempts. Please try again in 15 minutes.");
    const u = db.get("SELECT * FROM staff WHERE username = ? AND active = 1", username), ok = check(String(password || ""), u ? u.password_hash : DUMMY);
    if (!u || !ok) { db.audit(username.slice(0, 40), "login_failed", "staff"); fail(422, "The username or password is not correct."); }
    const tk = token();
    db.run("DELETE FROM staff_sessions WHERE expires_at < ?", Date.now());
    db.insert("staff_sessions", { token_hash: sha256(tk), username: u.username, expires_at: Date.now() + SESSION });
    db.audit(u.username, "login", "staff", u.username);
    return { token: tk };
  }
  const logout = (tk) => { if (tk) db.run("DELETE FROM staff_sessions WHERE token_hash = ?", sha256(tk)); };
  function user(tk) {
    const u = tk && db.get("SELECT u.* FROM staff_sessions s JOIN staff u USING (username) WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1", sha256(tk), Date.now());
    if (!u) fail(401, "Please sign in.");
    return { username: u.username, role: u.role, permissions: PERMS[u.role], restaurant_scope: u.restaurant_scope ? JSON.parse(u.restaurant_scope) : null };
  }
  const need = (u, p) => { if (!u.permissions.includes(p)) fail(403, "Your role does not allow this."); };
  const scope = (u, rid) => { if (u.restaurant_scope && !u.restaurant_scope.includes(rid)) fail(403, "You do not have access to this restaurant."); };

  const owners = () => db.get("SELECT count(*) AS n FROM staff WHERE role = 'owner' AND active = 1").n;
  function save(me, b, restaurantIds) {
    const name = String(b.username || "").trim().toLowerCase(), pw = String(b.password || "");
    if (!/^[a-z0-9._-]{3,40}$/.test(name)) fail(422, "Usernames use 3–40 letters, numbers, dots, dashes or underscores.");
    if (pw.length < 10 || pw.length > 200) fail(422, "The password needs at least 10 characters.");
    if (!PERMS[b.role]) fail(422, "Please choose a role.");
    const sc = Array.isArray(b.restaurant_scope) && b.restaurant_scope.length ? b.restaurant_scope : null;
    if (sc && sc.some((x) => !restaurantIds.includes(x))) fail(422, "Unknown restaurant.");
    if (b.role === "owner" && sc) fail(422, "An owner always has access to every restaurant. Untick the restaurants or choose another role.");
    const old = db.get("SELECT * FROM staff WHERE username = ?", name);
    if (old && old.role === "owner" && old.active && b.role !== "owner" && owners() < 2) fail(409, "This is the only owner account, so its role cannot change.");
    db.tx(() => {
      db.run("INSERT INTO staff (username, password_hash, role, restaurant_scope, active, created_at) VALUES (?,?,?,?,1,?) ON CONFLICT DO UPDATE SET password_hash = excluded.password_hash, role = excluded.role, restaurant_scope = excluded.restaurant_scope, active = 1", name, hash(pw), b.role, sc ? JSON.stringify(sc) : null, now());
      db.run("DELETE FROM staff_sessions WHERE username = ?", name);
      db.audit(me.username, old ? "staff_updated" : "staff_created", "staff", name, { role: b.role, restaurant_scope: sc });
    });
  }
  function deactivate(me, name) {
    const u = db.get("SELECT * FROM staff WHERE username = ?", name); if (!u) fail(404, "Account not found.");
    if (name === me.username) fail(409, "You cannot deactivate your own account.");
    db.tx(() => { db.run("UPDATE staff SET active = 0 WHERE username = ?", name); db.run("DELETE FROM staff_sessions WHERE username = ?", name); db.audit(me.username, "staff_deactivated", "staff", name); });
  }
  const list = () => db.all("SELECT username, role, restaurant_scope, active, created_at FROM staff ORDER BY username").map((u) => ({ ...u, active: !!u.active }));
  return { bootstrap, login, logout, user, need, scope, save, deactivate, list };
};
