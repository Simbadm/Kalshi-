import crypto from 'node:crypto';
import { getDb } from '../db.ts';

export const PROVIDER_SETTINGS = [
  { id: 'gemini', name: 'Google Gemini', envVar: 'GEMINI_API_KEY', keyUrl: 'https://aistudio.google.com/app/apikey', description: 'Qualitative research synthesis. Gemini does not set the app’s numeric probabilities.' },
  { id: 'the-odds-api', name: 'The Odds API', envVar: 'THE_ODDS_API_KEY', keyUrl: 'https://the-odds-api.com/', description: 'US sportsbook moneylines, spreads and totals. Check plan quota and redistribution terms.' },
  { id: 'fred', name: 'FRED / ALFRED', envVar: 'FRED_API_KEY', keyUrl: 'https://fred.stlouisfed.org/docs/api/api_key.html', description: 'Federal Reserve economic series and point-in-time macro vintages.' },
  { id: 'coingecko', name: 'CoinGecko', envVar: 'COINGECKO_API_KEY', keyUrl: 'https://www.coingecko.com/en/api', description: 'Optional demo/pro key for increased crypto market data limits.' },
  { id: 'sportsdataio', name: 'SportsDataIO', envVar: 'SPORTSDATAIO_API_KEY', keyUrl: 'https://sportsdata.io/', description: 'Licensed player, team, injury, lineup and historical sports data. Trial coverage may be limited.' },
  { id: 'sportradar', name: 'Sportradar', envVar: 'SPORTRADAR_API_KEY', keyUrl: 'https://developer.sportradar.com/', description: 'Licensed real-time sports and play-by-play feeds. Commercial agreement may be required.' },
] as const;

export type ProviderSettingId = typeof PROVIDER_SETTINGS[number]['id'];

function encryptionKey(): Buffer {
  const master = process.env.SETTINGS_ENCRYPTION_KEY?.trim();
  if (!master || master.length < 32) {
    throw new Error('SETTINGS_ENCRYPTION_KEY must be configured as a random secret of at least 32 characters before saving API keys.');
  }
  return crypto.createHash('sha256').update(master, 'utf8').digest();
}

function encrypt(value: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString('base64'), tag.toString('base64'), encrypted.toString('base64')].join('.');
}

function decrypt(value: string): string {
  const [ivB64, tagB64, dataB64] = value.split('.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8');
}

function ensureTable() {
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS provider_secrets (
      provider_id TEXT PRIMARY KEY,
      encrypted_value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
}

export function getProviderSecret(id: ProviderSettingId): string | undefined {
  ensureTable();
  const row = getDb().prepare('SELECT encrypted_value FROM provider_secrets WHERE provider_id = ?').get(id) as
    | { encrypted_value: string } | undefined;
  if (row?.encrypted_value) {
    try { return decrypt(row.encrypted_value); }
    catch { return undefined; }
  }
  const setting = PROVIDER_SETTINGS.find((item) => item.id === id);
  return setting ? process.env[setting.envVar]?.trim() || undefined : undefined;
}

export function saveProviderSecret(id: ProviderSettingId, value: string): void {
  ensureTable();
  const encrypted = encrypt(value);
  getDb().prepare(`
    INSERT INTO provider_secrets (provider_id, encrypted_value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(provider_id) DO UPDATE SET
      encrypted_value = excluded.encrypted_value,
      updated_at = excluded.updated_at
  `).run(id, encrypted, new Date().toISOString());
}

export function deleteProviderSecret(id: ProviderSettingId): void {
  ensureTable();
  getDb().prepare('DELETE FROM provider_secrets WHERE provider_id = ?').run(id);
}

export function getProviderSecretStatuses() {
  ensureTable();
  const rows = getDb().prepare('SELECT provider_id, updated_at FROM provider_secrets').all() as
    Array<{ provider_id: string; updated_at: string }>;
  const stored = new Map(rows.map((row) => [row.provider_id, row.updated_at]));
  return PROVIDER_SETTINGS.map((item) => {
    const fromDatabase = stored.has(item.id);
    const configured = Boolean(fromDatabase ? getProviderSecret(item.id) : process.env[item.envVar]?.trim());
    return {
      id: item.id,
      name: item.name,
      envVar: item.envVar,
      keyUrl: item.keyUrl,
      description: item.description,
      configured,
      source: fromDatabase ? 'encrypted-settings' : configured ? 'environment' : 'not-configured',
      updatedAt: stored.get(item.id) ?? null,
    };
  });
}

export function isSettingsAdminAuthorized(candidate: string | undefined): boolean {
  const expected = process.env.SETTINGS_ADMIN_TOKEN?.trim();
  if (!expected || !candidate) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(candidate);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function isSettingsEncryptionReady(): boolean {
  return Boolean(process.env.SETTINGS_ENCRYPTION_KEY && process.env.SETTINGS_ENCRYPTION_KEY.trim().length >= 32);
}
