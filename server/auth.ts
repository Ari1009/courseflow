import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';
import { limit, one, Oops, rows, type Row } from './db.js';

const hashKey = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
const DAYS = 30;

async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await hashKey(password, salt, 64)).toString('hex')}`;
}
async function samePassword(password: string, saved: string) {
  const [salt, hash] = saved.split(':').map((x) => Buffer.from(x, 'hex'));
  return timingSafeEqual(await hashKey(password, salt, 64), hash);
}
// Checked when the email is unknown, so both answers take the same time.
const nobody = `${'00'.repeat(16)}:${'00'.repeat(64)}`;

// Only a hash is saved, so a copy of the database can't be used to sign in.
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const cookie = (value: string, age: number, secure: boolean) => `session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`;
const readToken = (req: Request) => /(?:^|;\s*)session=([\w-]+)/.exec(req.headers.get('cookie') ?? '')?.[1];
const isSecure = (req: Request) => (req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol).startsWith('https');
const address = (req: Request) => req.headers.get('x-real-ip') ?? 'local';

async function start(req: Request, user: Row) {
  const token = randomBytes(32).toString('base64url');
  await rows(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '${DAYS} days')`, [hashToken(token), user.id]);
  return Response.json({ user: { id: user.id, email: user.email, full_name: user.full_name } }, { headers: { 'set-cookie': cookie(token, DAYS * 86400, isSecure(req)) } });
}

const email = z.string().trim().toLowerCase().max(200).email('Please enter a valid email address.');
const newAccount = z.object({
  email,
  full_name: z.string().trim().min(1, 'Please enter your name.').max(100),
  password: z.string().min(8, 'Your password needs at least 8 characters.').max(200),
});
const existing = z.object({ email, password: z.string().min(1, 'Please enter your password.').max(200) });

export async function signUp(req: Request, body: unknown) {
  const data = newAccount.parse(body);
  await limit(`signup:${address(req)}`, 10, '1 day', 'Too many new accounts from here today. Please try again tomorrow.');
  const user = await one('INSERT INTO users (email, full_name, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING *', [data.email, data.full_name, await hashPassword(data.password)]);
  if (!user) throw new Oops(409, 'There is already an account with this email. Try signing in.');
  return start(req, user);
}

export async function signIn(req: Request, body: unknown) {
  const data = existing.parse(body);
  await limit(`signin:${address(req)}:${data.email}`, 10, '15 minutes', 'Too many tries. Please wait 15 minutes.');
  const user = await one('SELECT * FROM users WHERE email = $1', [data.email]);
  const matches = await samePassword(data.password, user?.password_hash ?? nobody);
  if (!user || !matches) throw new Oops(401, 'That email and password don’t match.');
  await rows('DELETE FROM limits WHERE key = $1', [`signin:${address(req)}:${data.email}`]);
  return start(req, user);
}

export async function signOut(req: Request) {
  const token = readToken(req);
  if (token) await rows('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  return Response.json({ ok: true }, { headers: { 'set-cookie': cookie('', 0, isSecure(req)) } });
}

export async function whoIs(req: Request): Promise<Row | undefined> {
  const token = readToken(req);
  return token ? one('SELECT u.id, u.email, u.full_name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()', [hashToken(token)]) : undefined;
}
