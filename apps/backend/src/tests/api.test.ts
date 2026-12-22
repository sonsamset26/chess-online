import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import app from '../app';

async function withServer(fn: (baseUrl: string) => Promise<void>) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('GET /api/v1/health returns 200 with service status', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { service: string } };
    assert.equal(body.success, true);
    assert.match(body.data.service, /Chess Online/i);
  });
});

test('Protected endpoints reject unauthenticated requests with 401', async () => {
  await withServer(async (baseUrl) => {
    const endpoints = ['/api/v1/auth/me', '/api/v1/matches/me', '/api/v1/ml/profile/me'];
    for (const path of endpoints) {
      const res = await fetch(`${baseUrl}${path}`);
      assert.equal(res.status, 401, `Expected 401 for ${path}, got ${res.status}`);
    }

    const saveAnalysisRes = await fetch(`${baseUrl}/api/v1/matches/fake-match-id/analysis`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ whiteAccuracy: 90, blackAccuracy: 90 }),
    });
    assert.equal(saveAnalysisRes.status, 401);
  });
});

test('Unknown API route returns standardized 404 response', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/v1/non-existent-route`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as { success: boolean; message: string };
    assert.equal(body.success, false);
    assert.match(body.message, /\/api\/docs/);
  });
});

test('Swagger UI is served at /api/docs/', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/docs/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /id="swagger-ui"/i);
  });
});
