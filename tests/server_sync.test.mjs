import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('Server API persists data in SQLite and syncs across requests', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alnour-sync-test-'));
  const tmpDb = path.join(tmpDir, 'test.db');

  process.env.PORT = '0';
  process.env.HOST = '127.0.0.1';
  process.env.DB_TYPE = 'sqlite';
  process.env.DB_PATH = tmpDb;
  delete process.env.API_SYNC_KEY;

  const { startServer } = await import('../server.mjs');
  const { server, db } = await startServer();

  try {
    const addr = server.address();
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.service, 'alnour-accounting');
    assert.equal(health.dbType, 'sqlite');

    // 2. Reject invalid key
    const badRes = await fetch(`${baseUrl}/api/store/evil_key`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: [] }),
    });
    assert.equal(badRes.status, 400);

    // 3. Save invoice from Device A
    const sampleInvoice = [
      {
        id: 'inv-sync-1',
        invoiceNumber: 'INV-2026-9999',
        date: '2026-12-08',
        amountBeforeTax: 50000,
      },
    ];
    const putRes = await fetch(`${baseUrl}/api/store/app_invoices`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: sampleInvoice }),
    });
    assert.equal(putRes.status, 200);
    const putJson = await putRes.json();
    assert.equal(putJson.ok, true);
    assert.equal(putJson.revision, 1);

    // 4. Read from Device B (fresh GET /api/store)
    const getRes = await fetch(`${baseUrl}/api/store`);
    assert.equal(getRes.status, 200);
    const getJson = await getRes.json();
    assert.equal(getJson.ok, true);
    assert.equal(getJson.data.app_invoices.length, 1);
    assert.equal(getJson.data.app_invoices[0].invoiceNumber, 'INV-2026-9999');
    assert.equal(getJson.revisions.app_invoices.revision, 1);

    // 5. Status check
    const statusRes = await fetch(`${baseUrl}/api/sync/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = await statusRes.json();
    assert.equal(statusJson.revisions.app_invoices.revision, 1);

    // 6. Bulk save increments revision
    const bulkRes = await fetch(`${baseUrl}/api/store/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: {
          app_clients: [{ id: 'c-1', name: 'عميل مشترك' }],
          app_invoices: sampleInvoice,
        },
      }),
    });
    assert.equal(bulkRes.status, 200);
    const bulkJson = await bulkRes.json();
    assert.equal(bulkJson.revisions.app_invoices.revision, 2);
    assert.equal(bulkJson.revisions.app_clients.revision, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

