import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import nodemailer from 'nodemailer';
import { createServer as createViteServer } from 'vite';
import {
  createDefaultCustomPattern,
  createInitialCards,
  evaluateCard,
  generateRandomCardGrid,
  validateCardGrid,
  type BingoCardRecord,
  type BingoClaim,
  type BingoGameState,
  type BingoGrid,
  type ClaimStatus,
  type PatternType,
} from './src/lib/bingo.ts';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'bingo-state.json');
const AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_SESSION_SECRET.trim().length > 0
    ? process.env.ADMIN_SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

interface AdminAuthStore {
  username: string;
  recoveryEmail: string | null;
  passwordHash: string;
  updatedAt: string;
}

interface PendingOtpRecord {
  codeHash: string;
  targetEmail: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

const revokedTokenIds = new Set<string>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
let tokenValidAfterMs = 0;
let pendingOtp: PendingOtpRecord | null = null;

function getEnvAdminPassword(): string | null {
  const raw = process.env.ADMIN_PASSWORD;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  return null;
}

function getEnvAdminUsername(): string {
  const raw = process.env.ADMIN_USERNAME;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  return 'admin';
}

function getEnvRecoveryEmail(): string | null {
  const raw = process.env.ADMIN_RECOVERY_EMAIL;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim().toLowerCase();
  }
  return null;
}

function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

function isValidUsernameFormat(username: string): boolean {
  const trimmed = username.trim();
  return trimmed.length >= 3 && trimmed.length <= 32 && /^[a-zA-Z0-9._-]+$/.test(trimmed);
}

function isValidEmailFormat(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length >= 5 && trimmed.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function maskEmail(email: string | null): string | null {
  if (!email) return null;
  const parts = email.split('@');
  if (parts.length !== 2) return null;
  const [local, domain] = parts;
  const visible = local.length <= 2 ? local[0] ?? '*' : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

function isEmailDeliveryConfigured(): boolean {
  const hasResend = Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim());
  const hasSmtp = Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
  return hasResend || hasSmtp;
}

async function sendVerificationEmail(toEmail: string, code: string, username: string): Promise<void> {
  const subject = 'Grand Hall Bingo — Admin Verification Code';
  const text = `Hello ${username},\n\nYour Grand Hall Bingo admin password verification code is: ${code}\n\nThis code expires in 10 minutes. If you did not request this, you can safely ignore this email.`;
  const html = `<div style="font-family:sans-serif;max-width:480px;padding:20px;color:#141923;"><h2 style="margin:0 0 12px;">Grand Hall Bingo</h2><p style="margin:0 0 16px;">Use the verification code below to confirm your admin password change:</p><div style="font-family:monospace;font-size:28px;font-weight:700;letter-spacing:6px;padding:14px 18px;background:#F7F7F5;border:1px solid #E4E4E0;border-radius:8px;display:inline-block;">${code}</div><p style="margin:16px 0 0;font-size:13px;color:#5C6470;">This code expires in 10 minutes.</p></div>`;

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const from = process.env.EMAIL_FROM?.trim() || 'Grand Hall Bingo <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [toEmail],
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Email service error: ${errText.slice(0, 120)}`);
    }
    return;
  }

  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpHost && smtpUser && smtpPass) {
    const port = Number(process.env.SMTP_PORT || 587);
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port,
      secure: port === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    const from = process.env.EMAIL_FROM?.trim() || smtpUser;
    await transporter.sendMail({
      from,
      to: toEmail,
      subject,
      text,
      html,
    });
    return;
  }

  throw new Error('No email delivery provider configured.');
}

function hashOtpCode(code: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(code.trim()).digest('hex');
}

function createAndStoreOtp(targetEmail: string): string {
  const code = crypto.randomInt(100000, 1000000).toString();
  const now = Date.now();
  pendingOtp = {
    codeHash: hashOtpCode(code),
    targetEmail,
    expiresAt: now + 10 * 60 * 1000,
    lastSentAt: now,
    attempts: 0,
  };
  return code;
}

function verifyStoredOtp(candidateCode: string): { ok: boolean; error?: string } {
  if (!pendingOtp) {
    return { ok: false, error: 'No active verification code. Request a new code first.' };
  }
  if (Date.now() > pendingOtp.expiresAt) {
    pendingOtp = null;
    return { ok: false, error: 'Verification code expired. Request a new code.' };
  }
  if (pendingOtp.attempts >= 5) {
    pendingOtp = null;
    return { ok: false, error: 'Too many invalid code attempts. Request a new code.' };
  }

  const candidateHash = hashOtpCode(candidateCode);
  const expectedBuf = Buffer.from(pendingOtp.codeHash, 'hex');
  const candidateBuf = Buffer.from(candidateHash, 'hex');
  const matches =
    expectedBuf.length === candidateBuf.length &&
    crypto.timingSafeEqual(expectedBuf, candidateBuf);

  if (!matches) {
    pendingOtp.attempts += 1;
    if (pendingOtp.attempts >= 5) {
      pendingOtp = null;
      return { ok: false, error: 'Too many invalid code attempts. Request a new code.' };
    }
    return { ok: false, error: 'Invalid verification code.' };
  }

  pendingOtp = null;
  return { ok: true };
}

function loadAdminAuthStore(): AdminAuthStore | null {
  try {
    if (fs.existsSync(AUTH_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8')) as Partial<AdminAuthStore>;
      if (typeof parsed.passwordHash === 'string' && parsed.passwordHash.includes(':')) {
        return {
          username:
            typeof parsed.username === 'string' && parsed.username.trim().length > 0
              ? parsed.username.trim()
              : 'admin',
          recoveryEmail:
            typeof parsed.recoveryEmail === 'string' && parsed.recoveryEmail.trim().length > 0
              ? parsed.recoveryEmail.trim().toLowerCase()
              : null,
          passwordHash: parsed.passwordHash,
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    console.error('Failed to load admin auth store:', err);
  }
  return null;
}

function getEffectiveRecoveryEmail(): string | null {
  return getEnvRecoveryEmail() ?? loadAdminAuthStore()?.recoveryEmail ?? null;
}

function saveAdminAuthStore(store: AdminAuthStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(AUTH_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, derivedBuf);
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function isAdminPasswordConfigured(): boolean {
  if (getEnvAdminPassword() !== null) return true;
  return loadAdminAuthStore() !== null;
}

function verifyAdminCredentials(
  candidateUsername: string,
  candidatePassword: string
): { ok: boolean; username: string } {
  const normalizedInputUser = normalizeUsername(candidateUsername);
  const envPass = getEnvAdminPassword();
  if (envPass !== null) {
    const envUser = getEnvAdminUsername();
    const userOk = timingSafeCompareStrings(normalizedInputUser, normalizeUsername(envUser));
    const passOk = timingSafeCompareStrings(candidatePassword, envPass);
    return { ok: userOk && passOk, username: envUser };
  }
  const stored = loadAdminAuthStore();
  if (!stored) return { ok: false, username: '' };
  const userOk = timingSafeCompareStrings(normalizedInputUser, normalizeUsername(stored.username));
  const passOk = verifyPasswordScrypt(candidatePassword, stored.passwordHash);
  return { ok: userOk && passOk, username: stored.username };
}

function issueAdminToken(username: string): { token: string; expiresAt: number } {
  const jti = crypto.randomBytes(16).toString('hex');
  const iat = Date.now();
  const expiresAt = iat + SESSION_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({ jti, iat, exp: expiresAt, role: 'admin', username })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyAdminToken(token: string): {
  valid: boolean;
  jti?: string;
  expiresAt?: number;
  username?: string;
} {
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payload, sig] = parts;
  if (!payload || !sig) return { valid: false };

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false };
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      jti?: string;
      iat?: number;
      exp?: number;
      role?: string;
      username?: string;
    };
    if (
      decoded.role !== 'admin' ||
      typeof decoded.jti !== 'string' ||
      typeof decoded.exp !== 'number' ||
      decoded.exp < Date.now() ||
      (typeof decoded.iat === 'number' && decoded.iat < tokenValidAfterMs) ||
      revokedTokenIds.has(decoded.jti)
    ) {
      return { valid: false };
    }
    return {
      valid: true,
      jti: decoded.jti,
      expiresAt: decoded.exp,
      username: typeof decoded.username === 'string' ? decoded.username : 'admin',
    };
  } catch {
    return { valid: false };
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  if (!isAdminPasswordConfigured()) {
    res.status(401).json({ error: 'Admin password must be configured before accessing admin controls.' });
    return;
  }
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const verified = verifyAdminToken(token);
  if (!verified.valid) {
    res.status(401).json({ error: 'Invalid or expired admin session. Please sign in again.' });
    return;
  }
  next();
}

const VALID_PATTERNS: PatternType[] = [
  'LETTER_U',
  'LETTER_N',
  'ANY_LINE',
  'ROW_ONLY',
  'COLUMN_ONLY',
  'FOUR_CORNERS',
  'X_PATTERN',
  'PLUS_SIGN',
  'OUTER_FRAME',
  'BLACKOUT',
  'CUSTOM',
];

function createDefaultState(): BingoGameState {
  return {
    roundNumber: 1,
    roundTitle: 'Evening Main Session',
    calledNumbers: [],
    pattern: 'ANY_LINE',
    customPatternMask: createDefaultCustomPattern(),
    freeSpaceEnabled: true,
    cards: createInitialCards(12),
    claims: [],
    updatedAt: new Date().toISOString(),
  };
}

function loadState(): BingoGameState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<BingoGameState>;
      if (parsed && Array.isArray(parsed.calledNumbers) && Array.isArray(parsed.cards)) {
        return {
          roundNumber: typeof parsed.roundNumber === 'number' ? parsed.roundNumber : 1,
          roundTitle:
            typeof parsed.roundTitle === 'string' && parsed.roundTitle.trim()
              ? parsed.roundTitle
              : 'Evening Main Session',
          calledNumbers: parsed.calledNumbers.filter(
            (n): n is number => typeof n === 'number' && n >= 1 && n <= 75
          ),
          pattern: VALID_PATTERNS.includes(parsed.pattern as PatternType)
            ? (parsed.pattern as PatternType)
            : 'ANY_LINE',
          customPatternMask: Array.isArray(parsed.customPatternMask)
            ? parsed.customPatternMask
            : createDefaultCustomPattern(),
          freeSpaceEnabled:
            typeof parsed.freeSpaceEnabled === 'boolean' ? parsed.freeSpaceEnabled : true,
          cards: parsed.cards,
          claims: Array.isArray(parsed.claims) ? parsed.claims : [],
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    console.error('Failed to load bingo state, initializing fresh state:', err);
  }
  return createDefaultState();
}

let gameState: BingoGameState = loadState();
const sseClients = new Set<Response>();

function persistAndBroadcast(): void {
  gameState.updatedAt = new Date().toISOString();
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(gameState, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist state:', err);
  }

  const payload = `data: ${JSON.stringify(gameState)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function reEvaluatePendingClaims(): void {
  gameState.claims = gameState.claims.map((claim) => {
    const evalResult = evaluateCard(
      claim.grid,
      gameState.calledNumbers,
      gameState.pattern,
      gameState.customPatternMask,
      gameState.freeSpaceEnabled
    );
    return {
      ...claim,
      isValid: evalResult.isBingo,
      matchedPatternNames: evalResult.matchedPatternNames,
      missingCount: evalResult.closestRemaining,
    };
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/status', (req: Request, res: Response) => {
    const configured = isAdminPasswordConfigured();
    const token = extractBearerToken(req);
    const verified = token ? verifyAdminToken(token) : { valid: false };
    const mode = getEnvAdminPassword() !== null ? 'env' : configured ? 'claimed' : 'setup';
    const recoveryEmail = getEffectiveRecoveryEmail();
    res.json({
      configured,
      authenticated: configured && verified.valid,
      mode,
      username: configured && verified.valid ? verified.username ?? null : null,
      emailDeliveryConfigured: isEmailDeliveryConfigured(),
      hasRecoveryEmail: Boolean(recoveryEmail),
      maskedRecoveryEmail: maskEmail(recoveryEmail),
    });
  });

  app.post('/api/auth/setup', (req: Request, res: Response) => {
    if (getEnvAdminPassword() !== null) {
      res.status(403).json({ error: 'Admin credentials are managed by server environment configuration.' });
      return;
    }
    if (loadAdminAuthStore() !== null) {
      res.status(409).json({ error: 'Admin credentials have already been claimed. Please sign in.' });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username : '';
    const username = rawUsername.trim();
    const rawEmail = typeof req.body?.recoveryEmail === 'string' ? req.body.recoveryEmail.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!isValidUsernameFormat(username)) {
      res.status(400).json({
        error: 'Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.',
      });
      return;
    }
    if (rawEmail && !isValidEmailFormat(rawEmail)) {
      res.status(400).json({ error: 'Enter a valid recovery email address.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    if (confirmPassword && password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    saveAdminAuthStore({
      username,
      recoveryEmail: rawEmail || null,
      passwordHash: hashPasswordScrypt(password),
      updatedAt: new Date().toISOString(),
    });

    const session = issueAdminToken(username);
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      configured: true,
      authenticated: true,
      mode: 'claimed',
      username,
      emailDeliveryConfigured: isEmailDeliveryConfigured(),
      hasRecoveryEmail: Boolean(rawEmail || getEnvRecoveryEmail()),
      maskedRecoveryEmail: maskEmail(rawEmail || getEnvRecoveryEmail()),
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    if (!isAdminPasswordConfigured()) {
      res.status(400).json({ error: 'No admin account is set up yet. Create one first.' });
      return;
    }

    const clientIp = req.ip || 'unknown';
    const now = Date.now();
    const attempt = loginAttempts.get(clientIp);
    if (attempt && attempt.resetAt > now && attempt.count >= 10) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute and try again.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const check = username && password ? verifyAdminCredentials(username, password) : { ok: false, username: '' };

    if (!check.ok) {
      const nextCount = attempt && attempt.resetAt > now ? attempt.count + 1 : 1;
      loginAttempts.set(clientIp, { count: nextCount, resetAt: now + 60_000 });
      res.status(401).json({ error: 'Invalid admin username or password.' });
      return;
    }

    loginAttempts.delete(clientIp);
    const session = issueAdminToken(check.username);
    const mode = getEnvAdminPassword() !== null ? 'env' : 'claimed';
    const recoveryEmail = getEffectiveRecoveryEmail();
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      configured: true,
      authenticated: true,
      mode,
      username: check.username,
      emailDeliveryConfigured: isEmailDeliveryConfigured(),
      hasRecoveryEmail: Boolean(recoveryEmail),
      maskedRecoveryEmail: maskEmail(recoveryEmail),
    });
  });

  app.post('/api/auth/request-reset-code', async (req: Request, res: Response) => {
    if (getEnvAdminPassword() !== null) {
      res.status(403).json({
        error: 'Password is managed via ADMIN_PASSWORD in server environment secrets.',
      });
      return;
    }
    const stored = loadAdminAuthStore();
    if (!stored) {
      res.status(400).json({ error: 'No admin account has been created yet.' });
      return;
    }
    if (!isEmailDeliveryConfigured()) {
      res.status(503).json({
        error:
          'Email delivery is not configured. Add RESEND_API_KEY or SMTP settings in Secrets to send verification codes.',
      });
      return;
    }

    const now = Date.now();
    if (pendingOtp && now - pendingOtp.lastSentAt < 60_000) {
      const waitSec = Math.ceil((60_000 - (now - pendingOtp.lastSentAt)) / 1000);
      res.status(429).json({ error: `Please wait ${waitSec}s before requesting another code.` });
      return;
    }

    const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim().toLowerCase() : '';
    if (!identifier) {
      res.status(400).json({ error: 'Enter your admin username or recovery email.' });
      return;
    }

    const targetEmail = getEffectiveRecoveryEmail();
    const matchesUser = timingSafeCompareStrings(identifier, normalizeUsername(stored.username));
    const matchesEmail = targetEmail ? timingSafeCompareStrings(identifier, targetEmail) : false;

    if (targetEmail && (matchesUser || matchesEmail)) {
      const code = createAndStoreOtp(targetEmail);
      try {
        await sendVerificationEmail(targetEmail, code, stored.username);
      } catch (err) {
        pendingOtp = null;
        console.error('Failed to send reset verification email:', err);
        res.status(502).json({ error: 'Failed to deliver verification email. Check email provider settings.' });
        return;
      }
    }

    res.json({
      message: 'If that account has a recovery email configured, a 6-digit verification code has been sent.',
    });
  });

  app.post('/api/auth/verify-reset-code', (req: Request, res: Response) => {
    if (getEnvAdminPassword() !== null) {
      res.status(403).json({
        error: 'Password is managed via ADMIN_PASSWORD in server environment secrets.',
      });
      return;
    }
    const stored = loadAdminAuthStore();
    if (!stored) {
      res.status(400).json({ error: 'No admin account has been created yet.' });
      return;
    }

    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter the 6-digit verification code.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New passwords do not match.' });
      return;
    }

    const otpCheck = verifyStoredOtp(code);
    if (!otpCheck.ok) {
      res.status(401).json({ error: otpCheck.error || 'Invalid verification code.' });
      return;
    }

    saveAdminAuthStore({
      ...stored,
      passwordHash: hashPasswordScrypt(newPassword),
      updatedAt: new Date().toISOString(),
    });
    tokenValidAfterMs = Date.now();

    const session = issueAdminToken(stored.username);
    const recoveryEmail = getEffectiveRecoveryEmail();
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      configured: true,
      authenticated: true,
      mode: 'claimed',
      username: stored.username,
      emailDeliveryConfigured: isEmailDeliveryConfigured(),
      hasRecoveryEmail: Boolean(recoveryEmail),
      maskedRecoveryEmail: maskEmail(recoveryEmail),
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      const verified = verifyAdminToken(token);
      if (verified.valid && verified.jti) {
        revokedTokenIds.add(verified.jti);
      }
    }
    res.json({ authenticated: false });
  });

  app.use('/api/admin', requireAdminAuth);

  app.get('/api/admin/account', (_req: Request, res: Response) => {
    const envManaged = getEnvAdminPassword() !== null;
    const stored = loadAdminAuthStore();
    const recoveryEmail = getEffectiveRecoveryEmail();
    res.json({
      username: envManaged ? getEnvAdminUsername() : stored?.username ?? 'admin',
      recoveryEmail: recoveryEmail ?? '',
      mode: envManaged ? 'env' : 'claimed',
      emailDeliveryConfigured: isEmailDeliveryConfigured(),
      recoveryEmailFromEnv: Boolean(getEnvRecoveryEmail()),
    });
  });

  app.post('/api/admin/account', (req: Request, res: Response) => {
    const envManaged = getEnvAdminPassword() !== null;
    if (envManaged) {
      res.status(403).json({
        error: 'Admin username and password are managed via server environment secrets.',
      });
      return;
    }
    const stored = loadAdminAuthStore();
    if (!stored) {
      res.status(400).json({ error: 'Admin account not initialized.' });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : stored.username;
    const rawEmail =
      typeof req.body?.recoveryEmail === 'string' ? req.body.recoveryEmail.trim().toLowerCase() : '';

    if (!isValidUsernameFormat(rawUsername)) {
      res.status(400).json({
        error: 'Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.',
      });
      return;
    }
    if (rawEmail && !isValidEmailFormat(rawEmail)) {
      res.status(400).json({ error: 'Enter a valid recovery email address.' });
      return;
    }

    const updated: AdminAuthStore = {
      ...stored,
      username: rawUsername,
      recoveryEmail: rawEmail || null,
      updatedAt: new Date().toISOString(),
    };
    saveAdminAuthStore(updated);

    const session = issueAdminToken(updated.username);
    const effectiveEmail = getEffectiveRecoveryEmail();
    res.json({
      token: session.token,
      username: updated.username,
      recoveryEmail: effectiveEmail ?? '',
      mode: 'claimed',
      emailDeliveryConfigured: isEmailDeliveryConfigured(),
      hasRecoveryEmail: Boolean(effectiveEmail),
      maskedRecoveryEmail: maskEmail(effectiveEmail),
    });
  });

  app.post('/api/admin/account/request-code', async (_req: Request, res: Response) => {
    if (getEnvAdminPassword() !== null) {
      res.status(403).json({
        error: 'Password is managed via ADMIN_PASSWORD in server environment secrets.',
      });
      return;
    }
    const stored = loadAdminAuthStore();
    if (!stored) {
      res.status(400).json({ error: 'Admin account not initialized.' });
      return;
    }
    const targetEmail = getEffectiveRecoveryEmail();
    if (!targetEmail) {
      res.status(400).json({ error: 'Save a recovery email address first before requesting a code.' });
      return;
    }
    if (!isEmailDeliveryConfigured()) {
      res.status(503).json({
        error:
          'Email delivery is not configured. Add RESEND_API_KEY or SMTP settings in Secrets to send verification codes.',
      });
      return;
    }

    const now = Date.now();
    if (pendingOtp && now - pendingOtp.lastSentAt < 60_000) {
      const waitSec = Math.ceil((60_000 - (now - pendingOtp.lastSentAt)) / 1000);
      res.status(429).json({ error: `Please wait ${waitSec}s before requesting another code.` });
      return;
    }

    const code = createAndStoreOtp(targetEmail);
    try {
      await sendVerificationEmail(targetEmail, code, stored.username);
      res.json({
        sentTo: maskEmail(targetEmail),
        expiresInMinutes: 10,
      });
    } catch (err) {
      pendingOtp = null;
      console.error('Failed to send admin verification code:', err);
      res.status(502).json({ error: 'Failed to send verification email. Check your email configuration.' });
    }
  });

  app.post('/api/admin/account/change-password', (req: Request, res: Response) => {
    if (getEnvAdminPassword() !== null) {
      res.status(403).json({
        error: 'Password is managed via ADMIN_PASSWORD in server environment secrets.',
      });
      return;
    }
    const stored = loadAdminAuthStore();
    if (!stored) {
      res.status(400).json({ error: 'Admin account not initialized.' });
      return;
    }

    const method = req.body?.method === 'email_code' ? 'email_code' : 'current_password';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New passwords do not match.' });
      return;
    }

    if (method === 'email_code') {
      const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
      if (!/^\d{6}$/.test(code)) {
        res.status(400).json({ error: 'Enter the 6-digit verification code sent to your email.' });
        return;
      }
      const otpCheck = verifyStoredOtp(code);
      if (!otpCheck.ok) {
        res.status(401).json({ error: otpCheck.error || 'Invalid verification code.' });
        return;
      }
    } else {
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      if (!currentPassword || !verifyPasswordScrypt(currentPassword, stored.passwordHash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    saveAdminAuthStore({
      ...stored,
      passwordHash: hashPasswordScrypt(newPassword),
      updatedAt: new Date().toISOString(),
    });
    tokenValidAfterMs = Date.now();

    const session = issueAdminToken(stored.username);
    res.json({
      token: session.token,
      username: stored.username,
      message: 'Admin password updated successfully.',
    });
  });

  app.get('/api/state', (_req: Request, res: Response) => {
    res.json(gameState);
  });

  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    res.write(`data: ${JSON.stringify(gameState)}\n\n`);
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  app.post('/api/admin/draw', (_req: Request, res: Response) => {
    const calledSet = new Set(gameState.calledNumbers);
    const remaining: number[] = [];
    for (let n = 1; n <= 75; n++) {
      if (!calledSet.has(n)) remaining.push(n);
    }
    if (remaining.length === 0) {
      res.status(400).json({ error: 'All 75 numbers have already been called.' });
      return;
    }
    const drawn = remaining[Math.floor(Math.random() * remaining.length)];
    gameState.calledNumbers = [...gameState.calledNumbers, drawn];
    reEvaluatePendingClaims();
    persistAndBroadcast();
    res.json({ drawn, state: gameState });
  });

  app.post('/api/admin/toggle-number', (req: Request, res: Response) => {
    const num = Number(req.body?.number);
    if (!Number.isInteger(num) || num < 1 || num > 75) {
      res.status(400).json({ error: 'Number must be an integer between 1 and 75.' });
      return;
    }
    const exists = gameState.calledNumbers.includes(num);
    if (exists) {
      gameState.calledNumbers = gameState.calledNumbers.filter((n) => n !== num);
    } else {
      gameState.calledNumbers = [...gameState.calledNumbers, num];
    }
    reEvaluatePendingClaims();
    persistAndBroadcast();
    res.json({ toggled: num, active: !exists, state: gameState });
  });

  app.post('/api/admin/undo', (_req: Request, res: Response) => {
    if (gameState.calledNumbers.length === 0) {
      res.status(400).json({ error: 'No called numbers to undo.' });
      return;
    }
    const removed = gameState.calledNumbers[gameState.calledNumbers.length - 1];
    gameState.calledNumbers = gameState.calledNumbers.slice(0, -1);
    reEvaluatePendingClaims();
    persistAndBroadcast();
    res.json({ removed, state: gameState });
  });

  app.post('/api/admin/reset-round', (_req: Request, res: Response) => {
    gameState.roundNumber += 1;
    gameState.calledNumbers = [];
    gameState.claims = [];
    persistAndBroadcast();
    res.json({ state: gameState });
  });

  app.post('/api/admin/settings', (req: Request, res: Response) => {
    const { pattern, customPatternMask, freeSpaceEnabled, roundTitle } = req.body ?? {};
    if (pattern !== undefined) {
      if (!VALID_PATTERNS.includes(pattern)) {
        res.status(400).json({ error: 'Invalid pattern type.' });
        return;
      }
      gameState.pattern = pattern;
    }
    if (Array.isArray(customPatternMask) && customPatternMask.length === 5) {
      const validMask = customPatternMask.every(
        (row: unknown) => Array.isArray(row) && row.length === 5 && row.every((c) => typeof c === 'boolean')
      );
      if (!validMask) {
        res.status(400).json({ error: 'Invalid custom pattern mask.' });
        return;
      }
      gameState.customPatternMask = customPatternMask;
    }
    if (typeof freeSpaceEnabled === 'boolean') {
      gameState.freeSpaceEnabled = freeSpaceEnabled;
    }
    if (typeof roundTitle === 'string' && roundTitle.trim().length > 0) {
      gameState.roundTitle = roundTitle.trim().slice(0, 60);
    }
    reEvaluatePendingClaims();
    persistAndBroadcast();
    res.json({ state: gameState });
  });

  app.post('/api/admin/cards/generate', (req: Request, res: Response) => {
    const requested = Number(req.body?.count ?? 5);
    const count = Math.min(Math.max(Number.isInteger(requested) ? requested : 5, 1), 25);

    let maxNum = 100;
    for (const c of gameState.cards) {
      const match = /^CARD-(\d+)$/.exec(c.id);
      if (match) {
        const parsed = Number(match[1]);
        if (parsed > maxNum) maxNum = parsed;
      }
    }

    const now = new Date().toISOString();
    const added: BingoCardRecord[] = [];
    for (let i = 1; i <= count; i++) {
      const nextNum = maxNum + i;
      added.push({
        id: `CARD-${nextNum}`,
        label: `Hall Card #${nextNum}`,
        grid: generateRandomCardGrid(),
        createdAt: now,
      });
    }

    gameState.cards = [...gameState.cards, ...added];
    persistAndBroadcast();
    res.json({ added, state: gameState });
  });

  app.post('/api/admin/cards', (req: Request, res: Response) => {
    const rawId = typeof req.body?.id === 'string' ? req.body.id.trim().toUpperCase() : '';
    const label = typeof req.body?.label === 'string' && req.body.label.trim()
      ? req.body.label.trim().slice(0, 50)
      : 'Custom Card';
    const grid = req.body?.grid as BingoGrid | undefined;

    if (!grid || !Array.isArray(grid) || grid.length !== 5) {
      res.status(400).json({ error: 'Invalid 5x5 card grid.' });
      return;
    }

    const validation = validateCardGrid(grid);
    if (!validation.valid) {
      res.status(400).json({ error: validation.errors[0] ?? 'Card numbers are invalid.' });
      return;
    }

    let id = rawId;
    if (!id) {
      let maxNum = 100;
      for (const c of gameState.cards) {
        const match = /^CARD-(\d+)$/.exec(c.id);
        if (match) {
          const parsed = Number(match[1]);
          if (parsed > maxNum) maxNum = parsed;
        }
      }
      id = `CARD-${maxNum + 1}`;
    }

    const existingIdx = gameState.cards.findIndex((c) => c.id === id);
    const record: BingoCardRecord = {
      id,
      label,
      grid,
      createdAt: new Date().toISOString(),
    };

    if (existingIdx >= 0) {
      gameState.cards[existingIdx] = record;
    } else {
      gameState.cards = [record, ...gameState.cards];
    }

    persistAndBroadcast();
    res.json({ card: record, state: gameState });
  });

  app.delete('/api/admin/cards/:id', (req: Request, res: Response) => {
    const id = req.params.id;
    const before = gameState.cards.length;
    gameState.cards = gameState.cards.filter((c) => c.id !== id);
    if (gameState.cards.length === before) {
      res.status(404).json({ error: 'Card not found.' });
      return;
    }
    persistAndBroadcast();
    res.json({ deleted: id, state: gameState });
  });

  app.post('/api/claims', (req: Request, res: Response) => {
    const cardId =
      typeof req.body?.cardId === 'string' && req.body.cardId.trim()
        ? req.body.cardId.trim().toUpperCase().slice(0, 30)
        : 'MANUAL-CARD';
    const playerName =
      typeof req.body?.playerName === 'string' && req.body.playerName.trim()
        ? req.body.playerName.trim().slice(0, 50)
        : 'Floor Player';
    const grid = req.body?.grid as BingoGrid | undefined;

    if (!grid || !Array.isArray(grid) || grid.length !== 5) {
      res.status(400).json({ error: 'Invalid 5x5 card grid.' });
      return;
    }

    const evalResult = evaluateCard(
      grid,
      gameState.calledNumbers,
      gameState.pattern,
      gameState.customPatternMask,
      gameState.freeSpaceEnabled
    );

    if (!evalResult.isValidGrid) {
      res.status(400).json({ error: evalResult.gridErrors[0] ?? 'Card grid has errors.' });
      return;
    }

    const claim: BingoClaim = {
      id: `CLM-${Date.now().toString(36).toUpperCase()}`,
      cardId,
      playerName,
      grid,
      isValid: evalResult.isBingo,
      matchedPatternNames: evalResult.matchedPatternNames,
      missingCount: evalResult.closestRemaining,
      status: 'PENDING',
      submittedAt: new Date().toISOString(),
    };

    gameState.claims = [claim, ...gameState.claims];
    persistAndBroadcast();
    res.json({ claim, state: gameState });
  });

  app.post('/api/admin/claims/:id/resolve', (req: Request, res: Response) => {
    const id = req.params.id;
    const status = req.body?.status as ClaimStatus | undefined;
    if (status !== 'APPROVED' && status !== 'REJECTED') {
      res.status(400).json({ error: 'Status must be APPROVED or REJECTED.' });
      return;
    }
    const idx = gameState.claims.findIndex((c) => c.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Claim not found.' });
      return;
    }
    gameState.claims[idx] = { ...gameState.claims[idx], status };
    persistAndBroadcast();
    res.json({ claim: gameState.claims[idx], state: gameState });
  });

  app.delete('/api/admin/claims', (_req: Request, res: Response) => {
    gameState.claims = [];
    persistAndBroadcast();
    res.json({ state: gameState });
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const distPath = path.resolve(process.cwd(), 'dist');
  const shouldServeStatic =
    (process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start') &&
    fs.existsSync(path.join(distPath, 'index.html'));

  if (!shouldServeStatic) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Grand Hall Bingo server listening on http://localhost:${PORT}`);
  });
}

void startServer();
