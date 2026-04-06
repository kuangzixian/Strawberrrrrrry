import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { setupTestDB, teardownTestDB, clearDB, app } from './setup.js';

describe('Auth', () => {
  beforeAll(async () => {
    await setupTestDB();
  });

  afterEach(async () => {
    await clearDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  it('POST /api/v1/auth/register — success', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ nickname: 'alice', password: 'pass1234' });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('token');
    expect(res.body).toHaveProperty('nickname', 'alice');
  });

  it('POST /api/v1/auth/register — duplicate nickname', async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({ nickname: 'bob', password: 'pass1234' });
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ nickname: 'bob', password: 'different' });
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });

  it('POST /api/v1/auth/login — success', async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({ nickname: 'charlie', password: 'mypassword' });
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ nickname: 'charlie', password: 'mypassword' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
    expect(res.body).toHaveProperty('nickname', 'charlie');
  });

  it('POST /api/v1/auth/login — wrong password', async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({ nickname: 'dave', password: 'correct' });
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ nickname: 'dave', password: 'wrong' });
    expect(res.status).toBe(401);
  });

  it('protected route without token returns 401', async () => {
    const res = await request(app).get('/api/v1/projects');
    expect(res.status).toBe(401);
  });
});
