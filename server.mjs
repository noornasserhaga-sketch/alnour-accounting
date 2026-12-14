/**
 * خادم النور لحسابات الضرائب (Backend API + Database + Static Web Host)
 * يربط تطبيق الويب والموبايل وسطح المكتب بقاعدة بيانات واحدة مشتركة.
 *
 * يدعم قواعد البيانات التالية عبر ملف .env:
 *  - SQLite (افتراضي مدمج في Node.js بدون أي تثبيت إضافي: DB_TYPE=sqlite)
 *  - MySQL / MariaDB (DB_TYPE=mysql مع تثبيت mysql2)
 *  - PostgreSQL (DB_TYPE=postgres مع تثبيت pg)
 */
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DB_TYPE = (process.env.DB_TYPE || 'sqlite').toLowerCase();
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'alnour.db');
const API_SYNC_KEY = (process.env.API_SYNC_KEY || '').trim();
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const DIST_DIR = path.join(__dirname, 'dist');

const ALLOWED_KEYS = new Set([
  'app_companies',
  'app_clients',
  'app_invoices',
  'app_payments',
  'app_expenses',
  'app_settings',
  'app_users',
  'app_audit_logs',
]);

/* ============================================================================
 * طبقة التجريد لقاعدة البيانات (SQLite / MySQL / PostgreSQL)
 * ========================================================================== */
async function createDbAdapter() {
  if (DB_TYPE === 'mysql') {
    let mysql;
    try {
      mysql = await import('mysql2/promise');
    } catch {
      throw new Error('لم يتم تثبيت حزمة mysql2. نفّذ: npm install mysql2');
    }
    const pool = mysql.createPool(
      process.env.DATABASE_URL || {
        host: process.env.DB_HOST || '127.0.0.1',
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'alnour_accounting',
        waitForConnections: true,
        connectionLimit: 10,
      }
    );
    await pool.query(`
      CREATE TABLE IF NOT EXISTS alnour_kv (
        key_name VARCHAR(64) PRIMARY KEY,
        data_json LONGTEXT NOT NULL,
        revision BIGINT NOT NULL DEFAULT 1,
        updated_at VARCHAR(40) NOT NULL
      ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    return {
      type: 'mysql',
      async getAll() {
        const [rows] = await pool.query('SELECT key_name, data_json, revision, updated_at FROM alnour_kv');
        return rows.map((r) => ({
          key: r.key_name,
          value: JSON.parse(r.data_json),
          revision: Number(r.revision || 1),
          updatedAt: r.updated_at,
        }));
      },
      async getStatus() {
        const [rows] = await pool.query('SELECT key_name, revision, updated_at FROM alnour_kv');
        return rows.map((r) => ({
          key: r.key_name,
          revision: Number(r.revision || 1),
          updatedAt: r.updated_at,
        }));
      },
      async setKey(key, value) {
        const now = new Date().toISOString();
        const json = JSON.stringify(value);
        await pool.query(
          `INSERT INTO alnour_kv (key_name, data_json, revision, updated_at)
           VALUES (?, ?, 1, ?)
           ON DUPLICATE KEY UPDATE
             data_json = VALUES(data_json),
             revision = revision + 1,
             updated_at = VALUES(updated_at)`,
          [key, json, now]
        );
        const [rows] = await pool.query(
          'SELECT revision, updated_at FROM alnour_kv WHERE key_name = ?',
          [key]
        );
        return { revision: Number(rows[0]?.revision || 1), updatedAt: rows[0]?.updated_at || now };
      },
      async close() {
        await pool.end();
      },
    };
  }

  if (DB_TYPE === 'postgres' || DB_TYPE === 'postgresql') {
    let pg;
    try {
      pg = await import('pg');
    } catch {
      throw new Error('لم يتم تثبيت حزمة pg. نفّذ: npm install pg');
    }
    const Pool = pg.default?.Pool || pg.Pool;
    const pool = new Pool(
      process.env.DATABASE_URL
        ? { connectionString: process.env.DATABASE_URL }
        : {
            host: process.env.DB_HOST || '127.0.0.1',
            port: Number(process.env.DB_PORT || 5432),
            user: process.env.DB_USER || 'postgres',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_NAME || 'alnour_accounting',
          }
    );
    await pool.query(`
      CREATE TABLE IF NOT EXISTS alnour_kv (
        key_name VARCHAR(64) PRIMARY KEY,
        data_json TEXT NOT NULL,
        revision BIGINT NOT NULL DEFAULT 1,
        updated_at VARCHAR(40) NOT NULL
      )
    `);
    return {
      type: 'postgres',
      async getAll() {
        const { rows } = await pool.query('SELECT key_name, data_json, revision, updated_at FROM alnour_kv');
        return rows.map((r) => ({
          key: r.key_name,
          value: JSON.parse(r.data_json),
          revision: Number(r.revision || 1),
          updatedAt: r.updated_at,
        }));
      },
      async getStatus() {
        const { rows } = await pool.query('SELECT key_name, revision, updated_at FROM alnour_kv');
        return rows.map((r) => ({
          key: r.key_name,
          revision: Number(r.revision || 1),
          updatedAt: r.updated_at,
        }));
      },
      async setKey(key, value) {
        const now = new Date().toISOString();
        const json = JSON.stringify(value);
        const { rows } = await pool.query(
          `INSERT INTO alnour_kv (key_name, data_json, revision, updated_at)
           VALUES ($1, $2, 1, $3)
           ON CONFLICT (key_name) DO UPDATE SET
             data_json = EXCLUDED.data_json,
             revision = alnour_kv.revision + 1,
             updated_at = EXCLUDED.updated_at
           RETURNING revision, updated_at`,
          [key, json, now]
        );
        return { revision: Number(rows[0]?.revision || 1), updatedAt: rows[0]?.updated_at || now };
      },
      async close() {
        await pool.end();
      },
    };
  }

  // الافتراضي: SQLite المدمج في Node.js (node:sqlite)
  const { DatabaseSync } = await import('node:sqlite');
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS alnour_kv (
      key_name TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );
  `);

  const stmtGetAll = db.prepare('SELECT key_name, data_json, revision, updated_at FROM alnour_kv');
  const stmtGetStatus = db.prepare('SELECT key_name, revision, updated_at FROM alnour_kv');
  const stmtUpsert = db.prepare(`
    INSERT INTO alnour_kv (key_name, data_json, revision, updated_at)
    VALUES (?, ?, 1, ?)
    ON CONFLICT(key_name) DO UPDATE SET
      data_json = excluded.data_json,
      revision = alnour_kv.revision + 1,
      updated_at = excluded.updated_at
  `);
  const stmtGetOneRev = db.prepare('SELECT revision, updated_at FROM alnour_kv WHERE key_name = ?');

  return {
    type: 'sqlite',
    async getAll() {
      return stmtGetAll.all().map((r) => ({
        key: r.key_name,
        value: JSON.parse(r.data_json),
        revision: Number(r.revision || 1),
        updatedAt: r.updated_at,
      }));
    },
    async getStatus() {
      return stmtGetStatus.all().map((r) => ({
        key: r.key_name,
        revision: Number(r.revision || 1),
        updatedAt: r.updated_at,
      }));
    },
    async setKey(key, value) {
      const now = new Date().toISOString();
      stmtUpsert.run(key, JSON.stringify(value), now);
      const row = stmtGetOneRev.get(key);
      return { revision: Number(row?.revision || 1), updatedAt: row?.updated_at || now };
    },
    async close() {
      db.close();
    },
  };
}

export async function startServer() {
  const db = await createDbAdapter();
  const app = express();

  app.use(express.json({ limit: '25mb' }));

  // CORS للربط من تطبيق سطح المكتب (Electron) أو أي جهاز على الشبكة
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', CORS_ORIGIN);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // التحقق من مفتاح المزامنة (اختياري عند ضبط API_SYNC_KEY في .env)
  const requireSyncKey = (req, res, next) => {
    if (!API_SYNC_KEY) return next();
    const headerKey =
      req.headers['x-api-key'] ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7).trim()
        : '');
    if (headerKey !== API_SYNC_KEY) {
      res.status(401).json({ ok: false, error: 'مفتاح المزامنة غير صحيح أو مفقود' });
      return;
    }
    next();
  };

  // فحص حالة السيرفر وقاعدة البيانات
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'alnour-accounting',
      dbType: db.type,
      requiresAuth: !!API_SYNC_KEY,
      serverTime: new Date().toISOString(),
    });
  });

  // جلب أرقام المراجعات فقط لمعرفة هل يوجد تحديث من جهاز آخر
  app.get('/api/sync/status', requireSyncKey, async (_req, res) => {
    try {
      const rows = await db.getStatus();
      const revisions = {};
      rows.forEach((r) => {
        revisions[r.key] = { revision: r.revision, updatedAt: r.updatedAt };
      });
      res.json({ ok: true, revisions });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  // جلب جميع البيانات من قاعدة البيانات
  app.get('/api/store', requireSyncKey, async (_req, res) => {
    try {
      const rows = await db.getAll();
      const data = {};
      const revisions = {};
      rows.forEach((r) => {
        data[r.key] = r.value;
        revisions[r.key] = { revision: r.revision, updatedAt: r.updatedAt };
      });
      res.json({ ok: true, data, revisions });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  // حفظ مفتاح محدد في قاعدة البيانات
  app.put('/api/store/:key', requireSyncKey, async (req, res) => {
    const { key } = req.params;
    if (!ALLOWED_KEYS.has(key)) {
      res.status(400).json({ ok: false, error: 'مفتاح غير مسموح به' });
      return;
    }
    if (req.body === undefined || !('value' in req.body)) {
      res.status(400).json({ ok: false, error: 'الحقل value مطلوب' });
      return;
    }
    try {
      const meta = await db.setKey(key, req.body.value);
      res.json({ ok: true, key, ...meta });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  // حفظ دفعة كاملة من البيانات دفعة واحدة (مثلاً عند أول تشغيل أو استعادة نسخة)
  app.post('/api/store/bulk', requireSyncKey, async (req, res) => {
    const entries = req.body?.data;
    if (!entries || typeof entries !== 'object') {
      res.status(400).json({ ok: false, error: 'الحقل data مطلوب' });
      return;
    }
    try {
      const revisions = {};
      for (const [key, value] of Object.entries(entries)) {
        if (!ALLOWED_KEYS.has(key)) continue;
        revisions[key] = await db.setKey(key, value);
      }
      res.json({ ok: true, revisions });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  // أي مسار /api غير معروف
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found' });
  });

  // خدمة ملفات الواجهة المبنية (dist) للويب والموبايل
  if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  return new Promise((resolve) => {
    const server = app.listen(PORT, HOST, () => {
      console.log(`✅ خادم النور للحسابات يعمل على http://${HOST}:${PORT} (قاعدة البيانات: ${db.type})`);
      resolve({ app, server, db });
    });
  });
}

// تشغيل الخادم عند استدعاء الملف مباشرة
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  startServer().catch((err) => {
    console.error('❌ فشل تشغيل الخادم:', err);
    process.exit(1);
  });
}

