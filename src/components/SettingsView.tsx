import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, KeyRound, LockKeyhole, RefreshCw, Save, ShieldCheck, Trash2 } from 'lucide-react';

type ProviderSetting = {
  id: string;
  name: string;
  envVar: string;
  keyUrl: string;
  description: string;
  configured: boolean;
  source: 'encrypted-settings' | 'environment' | 'not-configured';
  updatedAt: string | null;
};

const requestHeaders = (token: string) => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${token}`,
});

export function SettingsView({ onRefresh }: { onRefresh?: () => void }) {
  const [providers, setProviders] = useState<ProviderSetting[]>([]);
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [adminToken, setAdminToken] = useState('');
  const [encryptionReady, setEncryptionReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/settings/providers');
      if (!response.ok) throw new Error('Could not load provider settings.');
      const data = await response.json() as { providers: ProviderSetting[]; encryptionReady: boolean };
      setProviders(data.providers ?? []);
      setEncryptionReady(Boolean(data.encryptionReady));
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Settings request failed.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const save = async (provider: ProviderSetting) => {
    const apiKey = keys[provider.id]?.trim();
    if (!apiKey) {
      setMessage({ type: 'error', text: `Enter the ${provider.name} API key first.` });
      return;
    }
    if (!adminToken.trim()) {
      setMessage({ type: 'error', text: 'Enter the Settings administrator token configured by the app owner.' });
      return;
    }
    setSaving(provider.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/settings/providers/${provider.id}`, {
        method: 'PUT',
        headers: requestHeaders(adminToken),
        body: JSON.stringify({ apiKey }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save API key.');
      setKeys((current) => ({ ...current, [provider.id]: '' }));
      setMessage({ type: 'success', text: `${provider.name} key encrypted and saved. The raw key was not returned.` });
      await load();
      onRefresh?.();
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Could not save API key.' });
    } finally {
      setSaving(null);
    }
  };

  const remove = async (provider: ProviderSetting) => {
    if (!adminToken.trim()) {
      setMessage({ type: 'error', text: 'Enter the Settings administrator token first.' });
      return;
    }
    if (!window.confirm(`Remove the saved ${provider.name} API key?`)) return;
    setSaving(provider.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/settings/providers/${provider.id}`, {
        method: 'DELETE',
        headers: requestHeaders(adminToken),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not remove saved key.');
      setMessage({ type: 'success', text: `${provider.name} saved key removed.` });
      await load();
      onRefresh?.();
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Could not remove key.' });
    } finally {
      setSaving(null);
    }
  };

  return (
    <section className="space-y-5 pb-8">
      <div>
        <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[1.5px] text-[#8faeff]">
          <KeyRound className="h-4 w-4" /> Configuration Center
        </div>
        <h2 className="mt-2 font-display text-2xl font-semibold text-white">API &amp; Data Providers</h2>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#8b99b1]">
          Add provider credentials here instead of placing them in browser code. Keys are encrypted before being stored in the server database.
          Public feeds such as Kalshi, Polymarket, Manifold, Treasury, DefiLlama, Open-Meteo and NOAA do not need keys.
        </p>
      </div>

      <div className="rounded-xl border border-[#34476a] bg-[#121e32] p-4">
        <div className="flex items-start gap-3">
          <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-[#9bb8ff]" />
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-white">Secure settings access</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-[#a1aec2]">
              Before saving keys, the app owner must configure <code>SETTINGS_ENCRYPTION_KEY</code> and <code>SETTINGS_ADMIN_TOKEN</code> in Google AI Studio Secrets / server environment.
              The admin token authorizes changes; it is not a provider API key.
            </p>
            <label className="mt-3 block text-[11px] font-medium text-[#b8c7dd]" htmlFor="settings-admin-token">Settings administrator token</label>
            <input
              id="settings-admin-token"
              type="password"
              autoComplete="off"
              value={adminToken}
              onChange={(event) => setAdminToken(event.target.value)}
              placeholder="Enter the SETTINGS_ADMIN_TOKEN value"
              className="mt-1 min-h-11 w-full rounded-lg border border-[#34445e] bg-[#0b1423] px-3 text-sm text-white outline-none focus:border-[#79a4ff] sm:max-w-xl"
            />
            <p className="mt-1 text-[10px] text-[#7788a2]">Held only in this page's memory; it is not saved to local storage.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px]">
              <span className={`rounded-full border px-2 py-1 ${encryptionReady ? 'border-[#285343] bg-[#10291f] text-[#58d8a6]' : 'border-[#644b32] bg-[#302416] text-[#e6bc75]'}`}>
                {encryptionReady ? 'Server encryption configured' : 'Server encryption not configured'}
              </span>
              <button type="button" onClick={() => void load()} className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-[#34445e] px-2.5 text-[#b8c7dd]">
                <RefreshCw className="h-3 w-3" /> Refresh status
              </button>
            </div>
          </div>
        </div>
      </div>

      {message && (
        <div role="status" className={`rounded-lg border px-3 py-2.5 text-xs ${message.type === 'success' ? 'border-[#285343] bg-[#10291f] text-[#8de0bd]' : 'border-[#70404b] bg-[#2b1821] text-[#f0a6b1]'}`}>
          {message.text}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#243149] bg-[#111a2a] p-8 text-center text-xs text-[#8b99b1]">Loading provider settings…</div>
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {providers.map((provider) => (
            <article key={provider.id} className="rounded-xl border border-[#25334a] bg-[#111a2a] p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[#e8edf8]">{provider.name}</h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#8997ad]">{provider.description}</p>
                </div>
                <span className={`shrink-0 rounded-full border px-2 py-1 text-[9px] font-mono ${provider.configured ? 'border-[#285343] bg-[#10291f] text-[#58d8a6]' : 'border-[#39465a] bg-[#1b2535] text-[#a9b4c6]'}`}>
                  {provider.configured ? 'KEY CONFIGURED' : 'NO KEY'}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] text-[#71829c]">
                <span>Variable: <code className="text-[#a9bad6]">{provider.envVar}</code></span>
                <span>·</span>
                <span>{provider.source === 'environment' ? 'Provided by server environment' : provider.source === 'encrypted-settings' ? 'Saved encrypted in app database' : 'Not configured'}</span>
              </div>

              <label htmlFor={`key-${provider.id}`} className="mt-4 block text-[11px] font-medium text-[#b8c7dd]">
                {provider.configured ? 'Replace API key' : 'Enter API key'}
              </label>
              <input
                id={`key-${provider.id}`}
                type="password"
                autoComplete="new-password"
                spellCheck={false}
                value={keys[provider.id] ?? ''}
                onChange={(event) => setKeys((current) => ({ ...current, [provider.id]: event.target.value }))}
                placeholder={provider.configured ? 'Saved securely — enter a new key to replace' : 'Paste provider API key'}
                className="mt-1 min-h-11 w-full rounded-lg border border-[#34445e] bg-[#0b1423] px-3 text-sm text-white outline-none focus:border-[#79a4ff]"
              />

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <a href={provider.keyUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1.5 text-[11px] font-medium text-[#91b1ff] hover:text-white">
                  Get API key <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <div className="flex items-center gap-2">
                  {provider.source === 'encrypted-settings' && (
                    <button type="button" disabled={saving === provider.id} onClick={() => void remove(provider)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#5b3945] px-3 text-[11px] text-[#e5a0ab] disabled:opacity-50">
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  )}
                  <button type="button" disabled={saving === provider.id || !(keys[provider.id] ?? '').trim() || !encryptionReady} onClick={() => void save(provider)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#6689d2] bg-[#294779] px-3 text-[11px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
                    <Save className="h-3.5 w-3.5" /> {saving === provider.id ? 'Saving…' : 'Save key'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-[#285343] bg-[#0e211d] p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#bdebd9]"><ShieldCheck className="h-4 w-4" /> Security and provider notes</div>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[10px] leading-relaxed text-[#8db9a9]">
          <li>Raw API keys are never returned by the settings API or shown again after saving.</li>
          <li>Credentials are encrypted with AES-256-GCM in SQLite. Back up the database and keep the encryption key separately.</li>
          <li>Changing or losing SETTINGS_ENCRYPTION_KEY makes previously saved credentials unreadable.</li>
          <li>Only add keys for providers whose terms and data licenses permit your intended use. A configured key does not prove a feed is live or licensed.</li>
          <li>For public deployments, keep this admin token private and place the app behind user authentication before allowing multiple users.</li>
        </ul>
      </div>
    </section>
  );
}
