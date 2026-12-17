import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ki-settings-'));
process.env.SQLITE_DB_PATH = path.join(tempDir, 'settings-test.db');
process.env.SETTINGS_ENCRYPTION_KEY = 'test-only-encryption-secret-0123456789';
process.env.SETTINGS_ADMIN_TOKEN = 'test-only-admin-token-0123456789';

const secrets = await import('./secrets.ts');

test('provider credentials are encrypted at rest and never exposed by status', () => {
  secrets.saveProviderSecret('fred', 'fred-test-api-key-123456');
  assert.equal(secrets.getProviderSecret('fred'), 'fred-test-api-key-123456');
  const status = secrets.getProviderSecretStatuses().find((item) => item.id === 'fred');
  assert.equal(status?.configured, true);
  assert.equal('apiKey' in (status ?? {}), false);
  const raw = fs.readFileSync(process.env.SQLITE_DB_PATH!, 'utf8');
  assert.equal(raw.includes('fred-test-api-key-123456'), false);
});

test('admin token comparison accepts only the configured token', () => {
  assert.equal(secrets.isSettingsAdminAuthorized(process.env.SETTINGS_ADMIN_TOKEN), true);
  assert.equal(secrets.isSettingsAdminAuthorized('wrong-token'), false);
});

test('removing a provider credential deletes the encrypted override', () => {
  secrets.saveProviderSecret('coingecko', 'coingecko-test-api-key-123');
  secrets.deleteProviderSecret('coingecko');
  assert.equal(secrets.getProviderSecret('coingecko'), undefined);
});
