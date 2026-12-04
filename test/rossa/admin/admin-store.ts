import { timingSafeEqual } from "node:crypto";
import { createSqliteDatabase, DbRepository, DbSchema, sqliteDialect, t } from "rossa";

export const fixtureAdminEmail = "markjotep@gmail.com";
export const fixtureAdminPin = "098765";
export const adminSessionCookie = "rossa_fixture_admin";
export const pinLifetimeMs = 5 * 60_000;
export const sessionLifetimeMs = 15 * 60_000;
const maxAttempts = 3;

type Admin = { email: string; verified_at: number | null };
type Challenge = { email: string; expires_at: number; attempts: number; consumed: number };
type Session = { token_hash: string; email: string; expires_at: number };

const adminSchema = new DbSchema<Admin>("admin", {
  email: t.text().primary.notNull,
  verified_at: t.int(),
}, sqliteDialect);

const challengeSchema = new DbSchema<Challenge>("challenge", {
  email: t.text().primary.notNull,
  expires_at: t.int().notNull,
  attempts: t.int().notNull.default(0),
  consumed: t.int().notNull.default(0),
}, sqliteDialect);

const sessionSchema = new DbSchema<Session>("admin_session", {
  token_hash: t.text().primary.notNull,
  email: t.text().notNull,
  expires_at: t.int().notNull,
}, sqliteDialect, { indices: [{ name: "admin_session_expiry", columns: ["expires_at"] }] });

function digest(token: string) {
  return new Bun.CryptoHasher("sha256").update(token).digest("hex");
}

export async function openAdminStore(path: string, now: () => number = Date.now) {
  const connection = await createSqliteDatabase(path);
  const { db } = connection;
  const admins = new DbRepository(db, adminSchema);
  const challenges = new DbRepository(db, challengeSchema);
  const sessions = new DbRepository(db, sessionSchema);
  try {
    await admins.create();
    await challenges.create();
    await sessions.create();
    await db`
      INSERT INTO admin (email, verified_at) VALUES (${fixtureAdminEmail}, NULL)
      ON CONFLICT (email) DO NOTHING
    `;
  } catch (error) {
    await connection.close();
    throw error;
  }

  async function requestPin(email: string) {
    if (email !== fixtureAdminEmail) return;
    const time = now();
    // This fixture only starts a database challenge. It has no delivery transport.
    await db`
      INSERT INTO challenge (email, expires_at) VALUES (${email}, ${time + pinLifetimeMs})
      ON CONFLICT (email) DO UPDATE SET expires_at = excluded.expires_at, attempts = 0, consumed = 0
      WHERE challenge.expires_at <= ${time} OR challenge.consumed = 1
    `;
  }

  async function verifyPin(email: string, pin: string) {
    const matches = pin.length === fixtureAdminPin.length
      && /^\d{6}$/.test(pin)
      && timingSafeEqual(Buffer.from(pin), Buffer.from(fixtureAdminPin));
    const time = now();
    return challenges.transaction(async (_repository, transaction) => {
      // Claim a live challenge with one conditional write so concurrent requests
      // cannot both consume it. A wrong PIN updates the same attempt counter.
      const changed = await transaction<{ email: string }[]>`
        UPDATE challenge
        SET attempts = attempts + ${matches ? 0 : 1}, consumed = ${matches ? 1 : 0}
        WHERE email = ${email} AND expires_at > ${time} AND consumed = 0 AND attempts < ${maxAttempts}
        RETURNING email
      `;
      if (!matches || changed.length === 0) return undefined;

      const token = crypto.randomUUID();
      await transaction`
        UPDATE admin SET verified_at = COALESCE(verified_at, ${time}) WHERE email = ${email}
      `;
      const scopedSessions = sessions.withContext(transaction);
      await scopedSessions.delete({ expires_at: { operator: "<=", value: time } });
      await scopedSessions.insert({ token_hash: digest(token), email, expires_at: time + sessionLifetimeMs });
      return token;
    });
  }

  async function sessionEmail(token: string | undefined) {
    if (!token) return undefined;
    const [session] = await db<{ email: string }[]>`
      SELECT admin.email FROM admin_session
      JOIN admin USING (email)
      WHERE token_hash = ${digest(token)} AND expires_at > ${now()} AND admin.verified_at IS NOT NULL
    `;
    return session?.email;
  }

  return {
    requestPin,
    verifyPin,
    sessionEmail,
    async revoke(token: string) { await sessions.delete({ token_hash: digest(token) }); },
    close: connection.close,
  };
}

export type AdminStore = Awaited<ReturnType<typeof openAdminStore>>;
