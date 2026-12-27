import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createCategoryRateLimit } from '../middleware/security.js';

function createTestApp() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json());
  app.use('/api/candidate/login', createCategoryRateLimit('login', { max: 3 }));
  app.post('/api/candidate/login', (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    if (email === 'user@example.com' && password === 'Secret123!') {
      return res.json({ token: 'ok', candidate: { email } });
    }
    return res.status(401).json({ error: 'Invalid email or password.' });
  });
  return app;
}

test('Rate limiter allows normal logins and returns friendly 429 with Retry-After on excess', async () => {
  const prevMax = process.env.RL_LOGIN_MAX;
  process.env.RL_LOGIN_MAX = '3';
  const app = createTestApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 3 requests for user1@example.com should not be rate-limited
    for (let i = 0; i < 3; i += 1) {
      const res = await fetch(`${baseUrl}/api/candidate/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.10' },
        body: JSON.stringify({ email: 'user1@example.com', password: 'wrong' }),
      });
      assert.equal(res.status, 401);
    }

    // 4th request for user1@example.com from same IP should return 429 with Retry-After & friendly message
    const blocked = await fetch(`${baseUrl}/api/candidate/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.10' },
      body: JSON.stringify({ email: 'user1@example.com', password: 'wrong' }),
    });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
    const body = await blocked.json();
    assert.equal(body.error, 'RATE_LIMIT_EXCEEDED');
    assert.match(body.message, /Too many login attempts/i);

    // Different user behind same NAT IP should NOT be blocked
    const otherUser = await fetch(`${baseUrl}/api/candidate/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.10' },
      body: JSON.stringify({ email: 'user@example.com', password: 'Secret123!' }),
    });
    assert.equal(otherUser.status, 200);
  } finally {
    server.close();
    if (prevMax === undefined) delete process.env.RL_LOGIN_MAX;
    else process.env.RL_LOGIN_MAX = prevMax;
  }
});
