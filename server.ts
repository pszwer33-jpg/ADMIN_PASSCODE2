import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { z } from 'zod';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

// Ephemeral signing key fallback (never persisted or added to .env.example)
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

// In-memory claimed passcode hash when ADMIN_PASSCODE env var is unset
let claimedAdminHash: { salt: string; hashHex: string } | null = null;

// Simple in-memory rate limiter for admin login attempts
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_LOGIN_ATTEMPTS = 10;
const RATE_WINDOW_MS = 5 * 60 * 1000;

// In-memory guest order mirror for admin viewing within current server lifecycle
// Note: authenticated orders are persisted durably in Firebase Firestore.
interface ServerGuestOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  phone: string;
  address: string;
  postalCode: string;
  note: string;
  paymentMethod: 'promptpay' | 'bank_transfer' | 'card_demo' | 'cod';
  paymentRef: string;
  items: Array<{
    productId: string;
    name: string;
    price: number;
    quantity: number;
    size: string;
    color: string;
    imageUrl: string;
  }>;
  subtotal: number;
  shippingFee: number;
  total: number;
  status: 'pending_payment' | 'paid' | 'preparing' | 'shipped' | 'delivered' | 'cancelled';
  source: 'guest_server';
  createdAt: string;
  updatedAt: string;
}

const guestOrders: ServerGuestOrder[] = [];
const MAX_GUEST_ORDERS = 200;

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

function hashPassword(password: string): { salt: string; hashHex: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hashHex = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hashHex };
}

function verifyAgainstHash(password: string, stored: { salt: string; hashHex: string }): boolean {
  const candidate = crypto.scryptSync(password, stored.salt, 64);
  const expected = Buffer.from(stored.hashHex, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function verifyPlainTimingSafe(candidate: string, expected: string): boolean {
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) {
    // Burn comparable work to avoid length oracle timing leaks
    crypto.timingSafeEqual(b, b);
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function createAdminToken(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp: expiresAt, nonce })).toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return { token: `${payload}.${signature}`, expiresAt };
}

function verifyAdminToken(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, providedSig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { role?: string; exp?: number };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const current = loginAttempts.get(key);
  if (!current || current.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (current.count >= MAX_LOGIN_ATTEMPTS) return false;
  current.count += 1;
  return true;
}

const passwordSchema = z.object({
  password: z.string().min(4, 'รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร').max(128),
});

const loginSchema = z.object({
  password: z.string().min(1).max(128),
});

const guestOrderSchema = z.object({
  orderNumber: z.string().regex(/^SAMA-[0-9A-Z-]+$/).max(40),
  customerName: z.string().min(1).max(120),
  phone: z.string().min(6).max(30),
  address: z.string().min(5).max(500),
  postalCode: z.string().regex(/^[0-9]{5}$/),
  note: z.string().max(300).default(''),
  paymentMethod: z.enum(['promptpay', 'bank_transfer', 'card_demo', 'cod']),
  paymentRef: z.string().max(80).default(''),
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(128),
        name: z.string().min(1).max(120),
        price: z.number().finite().min(0).max(1000000),
        quantity: z.number().int().min(1).max(99),
        size: z.string().min(1).max(20),
        color: z.string().min(1).max(40),
        imageUrl: z.string().max(300),
      }),
    )
    .min(1)
    .max(30),
  shippingFee: z.number().finite().min(0).max(10000),
});

const updateStatusSchema = z.object({
  status: z.enum(['pending_payment', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled']),
});

function requireAdminAuth(req: express.Request, res: express.Response, next: express.NextFunction): void {
  if (!verifyAdminToken(req.headers.authorization)) {
    res.status(401).json({ error: 'กรุณาเข้าสู่ระบบผู้ดูแลก่อนดำเนินการ' });
    return;
  }
  next();
}

// ---- Admin Auth Routes ----
app.get('/api/admin/status', (_req, res) => {
  const envConfigured = getEnvPasscode().length > 0;
  res.json({
    configured: envConfigured || claimedAdminHash !== null,
    mode: envConfigured ? 'env' : claimedAdminHash ? 'claimed' : 'unclaimed',
  });
});

app.post('/api/admin/setup', (req, res) => {
  if (getEnvPasscode().length > 0) {
    res.status(409).json({ error: 'มีการตั้งค่ารหัสผ่านผู้ดูแลผ่านระบบหลักไว้แล้ว' });
    return;
  }
  if (claimedAdminHash !== null) {
    res.status(409).json({ error: 'รหัสผ่านผู้ดูแลถูกตั้งค่าเรียบร้อยแล้ว กรุณาเข้าสู่ระบบ' });
    return;
  }
  const parsed = passwordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'รหัสผ่านต้องมีความยาว 4–128 ตัวอักษร' });
    return;
  }
  claimedAdminHash = hashPassword(parsed.data.password);
  const { token, expiresAt } = createAdminToken();
  res.status(201).json({ token, expiresAt, mode: 'claimed' });
});

app.post('/api/admin/login', (req, res) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({ error: 'พยายามเข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่' });
    return;
  }
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'กรุณากรอกรหัสผ่านผู้ดูแล' });
    return;
  }
  const envPass = getEnvPasscode();
  let ok = false;
  if (envPass.length > 0) {
    ok = verifyPlainTimingSafe(parsed.data.password, envPass);
  } else if (claimedAdminHash !== null) {
    ok = verifyAgainstHash(parsed.data.password, claimedAdminHash);
  } else {
    res.status(409).json({ error: 'ยังไม่ได้ตั้งรหัสผ่านผู้ดูแล กรุณาตั้งรหัสผ่านครั้งแรกก่อน' });
    return;
  }
  if (!ok) {
    res.status(401).json({ error: 'รหัสผ่านผู้ดูแลไม่ถูกต้อง' });
    return;
  }
  loginAttempts.delete(clientIp);
  const { token, expiresAt } = createAdminToken();
  res.json({ token, expiresAt });
});

app.get('/api/admin/verify', requireAdminAuth, (_req, res) => {
  res.json({ valid: true });
});

app.post('/api/admin/logout', (_req, res) => {
  res.json({ ok: true });
});

// ---- Guest Orders Bridge (Admin Bearer Protected for reads/updates) ----
app.post('/api/guest-orders', (req, res) => {
  const parsed = guestOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'ข้อมูลคำสั่งซื้อไม่ครบถ้วนหรือไม่ถูกต้อง' });
    return;
  }
  const data = parsed.data;
  const subtotal = data.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shippingFee = subtotal >= 3500 ? 0 : data.shippingFee;
  const total = subtotal + shippingFee;
  const now = new Date().toISOString();
  const order: ServerGuestOrder = {
    id: `guest-${crypto.randomBytes(8).toString('hex')}`,
    orderNumber: data.orderNumber,
    customerName: data.customerName,
    phone: data.phone,
    address: data.address,
    postalCode: data.postalCode,
    note: data.note,
    paymentMethod: data.paymentMethod,
    paymentRef: data.paymentRef,
    items: data.items,
    subtotal,
    shippingFee,
    total,
    status: data.paymentMethod === 'cod' ? 'preparing' : 'pending_payment',
    source: 'guest_server',
    createdAt: now,
    updatedAt: now,
  };
  guestOrders.unshift(order);
  if (guestOrders.length > MAX_GUEST_ORDERS) {
    guestOrders.length = MAX_GUEST_ORDERS;
  }
  res.status(201).json({ order });
});

app.get('/api/guest-orders/lookup', (req, res) => {
  const orderNumber = typeof req.query.orderNumber === 'string' ? req.query.orderNumber.trim() : '';
  const phone = typeof req.query.phone === 'string' ? req.query.phone.replace(/\D/g, '') : '';
  if (!orderNumber || phone.length < 6) {
    res.status(400).json({ error: 'กรุณาระบุเลขที่คำสั่งซื้อและเบอร์โทรศัพท์' });
    return;
  }
  const found = guestOrders.find(
    (o) => o.orderNumber.toUpperCase() === orderNumber.toUpperCase() && o.phone.replace(/\D/g, '') === phone,
  );
  if (!found) {
    res.status(404).json({ error: 'ไม่พบคำสั่งซื้อที่ตรงกับข้อมูลที่ระบุ' });
    return;
  }
  res.json({ order: found });
});

app.get('/api/admin/guest-orders', requireAdminAuth, (_req, res) => {
  res.json({ orders: guestOrders });
});

app.patch('/api/admin/guest-orders/:id/status', requireAdminAuth, (req, res) => {
  const parsed = updateStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'สถานะคำสั่งซื้อไม่ถูกต้อง' });
    return;
  }
  const target = guestOrders.find((o) => o.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'ไม่พบคำสั่งซื้อนี้' });
    return;
  }
  target.status = parsed.data.status;
  target.updatedAt = new Date().toISOString();
  res.json({ order: target });
});

// ---- Vite Dev Middleware or Static Production Build ----
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile) && indexFile.startsWith(distDir + path.sep)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SAMA Studio server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
