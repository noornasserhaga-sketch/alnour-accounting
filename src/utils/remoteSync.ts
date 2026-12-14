/**
 * عميل المزامنة السحابية / قاعدة البيانات المشتركة
 * يدعم طريقتين للربط بين الويب والموبايل والديسكتوب:
 *  1) Supabase مباشرة عبر REST API (مناسب لـ GitHub Pages / Vercel بدون سيرفر Node)
 *  2) خادم Node.js المخصص (server.mjs مع SQLite / MySQL / PostgreSQL)
 */
import { isDesktop } from './desktop';

export type SyncMode = 'auto' | 'supabase' | 'server';

export interface RemoteSyncConfig {
  mode: SyncMode;
  /** رابط السيرفر المخصص (عند استخدام server.mjs) */
  serverUrl: string;
  /** مفتاح الحماية للسيرفر المخصص */
  syncKey: string;
  /** رابط مشروع Supabase (مثال: https://xxxx.supabase.co) */
  supabaseUrl: string;
  /** مفتاح Supabase Anon Key */
  supabaseAnonKey: string;
}

const CONFIG_KEY = 'app_remote_sync_config';

function getBuildEnv(name: string): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return (env?.[name] || '').trim();
  } catch {
    return '';
  }
}

function normalizeSupabaseUrl(raw: string): string {
  return raw
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/rest\/v1$/i, '');
}

export function getSyncConfig(): RemoteSyncConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RemoteSyncConfig>;
      return {
        mode: parsed.mode === 'supabase' || parsed.mode === 'server' ? parsed.mode : 'auto',
        serverUrl: (parsed.serverUrl || '').trim().replace(/\/+$/, ''),
        syncKey: (parsed.syncKey || '').trim(),
        supabaseUrl: normalizeSupabaseUrl(parsed.supabaseUrl || ''),
        supabaseAnonKey: (parsed.supabaseAnonKey || '').trim(),
      };
    }
  } catch {
    // ignore
  }
  return {
    mode: 'auto',
    serverUrl: '',
    syncKey: '',
    supabaseUrl: '',
    supabaseAnonKey: '',
  };
}

export function saveSyncConfig(cfg: Partial<RemoteSyncConfig>): void {
  try {
    const current = getSyncConfig();
    const next: RemoteSyncConfig = {
      mode: cfg.mode || current.mode || 'auto',
      serverUrl: (cfg.serverUrl ?? current.serverUrl).trim().replace(/\/+$/, ''),
      syncKey: (cfg.syncKey ?? current.syncKey).trim(),
      supabaseUrl: normalizeSupabaseUrl(cfg.supabaseUrl ?? current.supabaseUrl),
      supabaseAnonKey: (cfg.supabaseAnonKey ?? current.supabaseAnonKey).trim(),
    };
    localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function getEffectiveSupabaseConfig(): { url: string; anonKey: string } {
  const cfg = getSyncConfig();
  const url = normalizeSupabaseUrl(cfg.supabaseUrl || getBuildEnv('VITE_SUPABASE_URL'));
  const anonKey = (cfg.supabaseAnonKey || getBuildEnv('VITE_SUPABASE_ANON_KEY')).trim();
  return { url, anonKey };
}

export function getEffectiveServerUrl(): string {
  const cfg = getSyncConfig();
  if (cfg.mode === 'supabase') {
    return getEffectiveSupabaseConfig().url;
  }
  if (cfg.mode === 'auto') {
    const sb = getEffectiveSupabaseConfig();
    if (sb.url && sb.anonKey) return sb.url;
  }
  if (cfg.serverUrl) return cfg.serverUrl;
  if (!isDesktop() && typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    return window.location.origin;
  }
  return '';
}

function isUsingSupabase(customUrl?: string, customKey?: string): boolean {
  const cfg = getSyncConfig();
  if (cfg.mode === 'server') return false;
  if (customUrl !== undefined && customKey !== undefined) {
    return customUrl.includes('supabase.co') || (cfg.mode === 'supabase' && !!customKey);
  }
  const sb = getEffectiveSupabaseConfig();
  if (cfg.mode === 'supabase') return !!(sb.url && sb.anonKey);
  return !!(sb.url && sb.anonKey);
}

function buildServerHeaders(syncKey?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const key = syncKey !== undefined ? syncKey : getSyncConfig().syncKey;
  if (key) {
    headers['X-API-Key'] = key;
  }
  return headers;
}

function buildSupabaseHeaders(anonKey: string, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: anonKey,
    ...extra,
  };
  // المفاتيح القديمة (JWT) تقبل Authorization: Bearer، أما مفاتيح sb_publishable_ فتستخدم apikey فقط
  if (anonKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${anonKey}`;
  }
  return headers;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  options: RequestInit = {},
  timeoutMs = 6000
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        status: res.status,
        error: 'الخادم لم يُرجع استجابة JSON صالحة',
      };
    }
    const data = (await res.json()) as T & { ok?: boolean; error?: string; message?: string };
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: data.error || data.message || `HTTP ${res.status}`,
        data,
      };
    }
    return { ok: true, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'انتهت مهلة الاتصال بقاعدة البيانات'
          : 'تعذر الوصول إلى قاعدة البيانات',
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  dbType: string;
  requiresAuth: boolean;
  serverTime: string;
}

export async function checkServerHealth(customUrl?: string, customKey?: string) {
  if (isUsingSupabase(customUrl, customKey)) {
    const sb = getEffectiveSupabaseConfig();
    const url = normalizeSupabaseUrl(customUrl ?? sb.url);
    const anonKey = (customKey ?? sb.anonKey).trim();
    if (!url || !anonKey) {
      return { ok: false as const, status: 0, error: 'يرجى إدخال رابط Supabase ومفتاح Anon Key' };
    }
    const res = await fetchJsonWithTimeout<unknown[]>(
      `${url}/rest/v1/alnour_kv?select=key_name&limit=1`,
      { headers: buildSupabaseHeaders(anonKey) },
      5000
    );
    if (!res.ok) {
      const hint =
        res.status === 404
          ? 'الجدول alnour_kv غير موجود — شغّل ملف supabase_schema.sql في SQL Editor أولاً'
          : res.status === 401 || res.status === 403
          ? 'مفتاح Supabase غير صحيح أو سياسة RLS تمنع الوصول'
          : res.error || 'تعذر الاتصال بـ Supabase';
      return { ok: false as const, status: res.status, error: hint };
    }
    return {
      ok: true as const,
      status: 200,
      data: {
        ok: true,
        service: 'alnour-accounting',
        dbType: 'supabase',
        requiresAuth: false,
        serverTime: new Date().toISOString(),
      },
    };
  }

  const baseUrl = (customUrl !== undefined ? customUrl : getEffectiveServerUrl()).trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return { ok: false as const, status: 0, error: 'لم يتم تحديد رابط السيرفر أو Supabase' };
  }
  const res = await fetchJsonWithTimeout<HealthResponse>(
    `${baseUrl}/api/health`,
    { headers: buildServerHeaders(customKey) },
    4000
  );
  if (!res.ok || res.data?.service !== 'alnour-accounting') {
    return { ok: false as const, status: res.status, error: res.error || 'خادم غير مطابق' };
  }
  return { ok: true as const, status: res.status, data: res.data };
}

export type RevisionMap = Record<string, { revision: number; updatedAt: string }>;

interface SupabaseKvRow {
  key_name: string;
  data_json: unknown;
  revision: number;
  updated_at: string;
}

export async function fetchRemoteStore(): Promise<{
  ok: boolean;
  status: number;
  data?: Record<string, unknown>;
  revisions?: RevisionMap;
  error?: string;
}> {
  if (isUsingSupabase()) {
    const sb = getEffectiveSupabaseConfig();
    if (!sb.url || !sb.anonKey) return { ok: false, status: 0, error: 'إعدادات Supabase ناقصة' };
    const res = await fetchJsonWithTimeout<SupabaseKvRow[]>(
      `${sb.url}/rest/v1/alnour_kv?select=key_name,data_json,revision,updated_at`,
      { headers: buildSupabaseHeaders(sb.anonKey) },
      8000
    );
    if (!res.ok || !Array.isArray(res.data)) {
      return { ok: false, status: res.status, error: res.error };
    }
    const data: Record<string, unknown> = {};
    const revisions: RevisionMap = {};
    res.data.forEach((row) => {
      data[row.key_name] = row.data_json;
      revisions[row.key_name] = {
        revision: Number(row.revision || 1),
        updatedAt: row.updated_at,
      };
    });
    return { ok: true, status: 200, data, revisions };
  }

  const baseUrl = getEffectiveServerUrl();
  if (!baseUrl) return { ok: false, status: 0, error: 'لا يوجد سيرفر' };

  const res = await fetchJsonWithTimeout<{
    ok: boolean;
    data: Record<string, unknown>;
    revisions: RevisionMap;
  }>(`${baseUrl}/api/store`, { headers: buildServerHeaders() }, 8000);

  if (!res.ok || !res.data?.ok) {
    return { ok: false, status: res.status, error: res.error };
  }
  return {
    ok: true,
    status: res.status,
    data: res.data.data,
    revisions: res.data.revisions,
  };
}

export async function fetchRemoteStatus(): Promise<{
  ok: boolean;
  revisions?: RevisionMap;
  error?: string;
}> {
  if (isUsingSupabase()) {
    const sb = getEffectiveSupabaseConfig();
    if (!sb.url || !sb.anonKey) return { ok: false, error: 'إعدادات Supabase ناقصة' };
    const res = await fetchJsonWithTimeout<Array<Pick<SupabaseKvRow, 'key_name' | 'revision' | 'updated_at'>>>(
      `${sb.url}/rest/v1/alnour_kv?select=key_name,revision,updated_at`,
      { headers: buildSupabaseHeaders(sb.anonKey) },
      4500
    );
    if (!res.ok || !Array.isArray(res.data)) return { ok: false, error: res.error };
    const revisions: RevisionMap = {};
    res.data.forEach((row) => {
      revisions[row.key_name] = {
        revision: Number(row.revision || 1),
        updatedAt: row.updated_at,
      };
    });
    return { ok: true, revisions };
  }

  const baseUrl = getEffectiveServerUrl();
  if (!baseUrl) return { ok: false, error: 'لا يوجد سيرفر' };

  const res = await fetchJsonWithTimeout<{ ok: boolean; revisions: RevisionMap }>(
    `${baseUrl}/api/sync/status`,
    { headers: buildServerHeaders() },
    4000
  );
  if (!res.ok || !res.data?.ok) return { ok: false, error: res.error };
  return { ok: true, revisions: res.data.revisions };
}

export async function pushRemoteKey(
  key: string,
  value: unknown
): Promise<{ ok: boolean; status: number; revision?: number; updatedAt?: string; error?: string }> {
  if (isUsingSupabase()) {
    const sb = getEffectiveSupabaseConfig();
    if (!sb.url || !sb.anonKey) return { ok: false, status: 0, error: 'إعدادات Supabase ناقصة' };
    const res = await fetchJsonWithTimeout<SupabaseKvRow[]>(
      `${sb.url}/rest/v1/alnour_kv?on_conflict=key_name`,
      {
        method: 'POST',
        headers: buildSupabaseHeaders(sb.anonKey, {
          Prefer: 'resolution=merge-duplicates,return=representation',
        }),
        body: JSON.stringify([{ key_name: key, data_json: value }]),
      },
      10000
    );
    if (!res.ok || !Array.isArray(res.data)) return { ok: false, status: res.status, error: res.error };
    const row = res.data[0];
    return {
      ok: true,
      status: 200,
      revision: Number(row?.revision || 1),
      updatedAt: row?.updated_at,
    };
  }

  const baseUrl = getEffectiveServerUrl();
  if (!baseUrl) return { ok: false, status: 0, error: 'لا يوجد سيرفر' };

  const res = await fetchJsonWithTimeout<{ ok: boolean; revision: number; updatedAt: string }>(
    `${baseUrl}/api/store/${encodeURIComponent(key)}`,
    {
      method: 'PUT',
      headers: buildServerHeaders(),
      body: JSON.stringify({ value }),
    },
    10000
  );
  if (!res.ok || !res.data?.ok) return { ok: false, status: res.status, error: res.error };
  return { ok: true, status: res.status, revision: res.data.revision, updatedAt: res.data.updatedAt };
}

export async function pushRemoteBulk(
  data: Record<string, unknown>
): Promise<{ ok: boolean; revisions?: RevisionMap; error?: string }> {
  if (isUsingSupabase()) {
    const sb = getEffectiveSupabaseConfig();
    if (!sb.url || !sb.anonKey) return { ok: false, error: 'إعدادات Supabase ناقصة' };
    const rows = Object.entries(data).map(([key_name, data_json]) => ({ key_name, data_json }));
    const res = await fetchJsonWithTimeout<SupabaseKvRow[]>(
      `${sb.url}/rest/v1/alnour_kv?on_conflict=key_name`,
      {
        method: 'POST',
        headers: buildSupabaseHeaders(sb.anonKey, {
          Prefer: 'resolution=merge-duplicates,return=representation',
        }),
        body: JSON.stringify(rows),
      },
      15000
    );
    if (!res.ok || !Array.isArray(res.data)) return { ok: false, error: res.error };
    const revisions: RevisionMap = {};
    res.data.forEach((row) => {
      revisions[row.key_name] = {
        revision: Number(row.revision || 1),
        updatedAt: row.updated_at,
      };
    });
    return { ok: true, revisions };
  }

  const baseUrl = getEffectiveServerUrl();
  if (!baseUrl) return { ok: false, error: 'لا يوجد سيرفر' };

  const res = await fetchJsonWithTimeout<{ ok: boolean; revisions: RevisionMap }>(
    `${baseUrl}/api/store/bulk`,
    {
      method: 'POST',
      headers: buildServerHeaders(),
      body: JSON.stringify({ data }),
    },
    15000
  );
  if (!res.ok || !res.data?.ok) return { ok: false, error: res.error };
  return { ok: true, revisions: res.data.revisions };
}
