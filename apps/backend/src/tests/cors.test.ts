import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllowedOrigins, isOriginAllowed } from '../config/cors';

test('CORS allows configured CLIENT_URL and blocks unknown origins in production', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevClientUrl = process.env.CLIENT_URL;

  try {
    process.env.NODE_ENV = 'production';
    process.env.CLIENT_URL = 'https://chess.example.com/, https://www.chess.example.com';

    const origins = getAllowedOrigins();
    assert.deepEqual(origins, ['https://chess.example.com', 'https://www.chess.example.com']);
    assert.equal(isOriginAllowed('https://chess.example.com'), true);
    assert.equal(isOriginAllowed('https://evil.example.com'), false);
    assert.equal(isOriginAllowed(undefined), true);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    process.env.CLIENT_URL = prevClientUrl;
  }
});

test('CORS allows localhost:3000 by default in development', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevClientUrl = process.env.CLIENT_URL;

  try {
    process.env.NODE_ENV = 'development';
    delete process.env.CLIENT_URL;

    assert.equal(isOriginAllowed('http://localhost:3000'), true);
    assert.equal(isOriginAllowed('https://random-untrusted-site.test'), false);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    process.env.CLIENT_URL = prevClientUrl;
  }
});
