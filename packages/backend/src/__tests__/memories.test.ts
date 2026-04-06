import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { setupTestDB, teardownTestDB, clearDB, getTestToken, app } from './setup.js';

describe('Memories', () => {
  let token: string;

  beforeAll(async () => {
    await setupTestDB();
    token = getTestToken();
  });

  afterEach(async () => {
    await clearDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  const sampleMemory = {
    content: 'User prefers dark mode',
    category: 'preference',
    source: 'user',
  };

  it('POST /api/v1/memories — create memory', async () => {
    const res = await request(app)
      .post('/api/v1/memories')
      .set('Authorization', `Bearer ${token}`)
      .send(sampleMemory);
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('_id');
    expect(res.body.content).toBe('User prefers dark mode');
    expect(res.body.verified).toBe(true); // user source auto-verifies
  });

  it('GET /api/v1/memories — list with pagination', async () => {
    await request(app)
      .post('/api/v1/memories')
      .set('Authorization', `Bearer ${token}`)
      .send(sampleMemory);
    await request(app)
      .post('/api/v1/memories')
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'Another fact', category: 'fact', source: 'user' });

    const res = await request(app)
      .get('/api/v1/memories')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.total).toBe(2);
    expect(res.body).toHaveProperty('page');
    expect(res.body).toHaveProperty('limit');
  });

  it('GET /api/v1/memories/:id — get single', async () => {
    const create = await request(app)
      .post('/api/v1/memories')
      .set('Authorization', `Bearer ${token}`)
      .send(sampleMemory);
    const id = create.body._id;

    const res = await request(app)
      .get(`/api/v1/memories/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body._id).toBe(id);
  });

  it('PUT /api/v1/memories/:id — update', async () => {
    const create = await request(app)
      .post('/api/v1/memories')
      .set('Authorization', `Bearer ${token}`)
      .send(sampleMemory);
    const id = create.body._id;

    const res = await request(app)
      .put(`/api/v1/memories/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'Updated content', category: 'fact' });
    expect(res.status).toBe(200);
    expect(res.body.content).toBe('Updated content');
    expect(res.body.category).toBe('fact');
  });

  it('PATCH /api/v1/memories/:id/verify — verify', async () => {
    const create = await request(app)
      .post('/api/v1/memories')
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'AI generated fact', category: 'fact', source: 'ai' });
    const id = create.body._id;
    expect(create.body.verified).toBe(false);

    const res = await request(app)
      .patch(`/api/v1/memories/${id}/verify`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.verified).toBe(true);
    expect(res.body.lastVerifiedAt).toBeTruthy();
  });

  it('DELETE /api/v1/memories/:id — delete', async () => {
    const create = await request(app)
      .post('/api/v1/memories')
      .set('Authorization', `Bearer ${token}`)
      .send(sampleMemory);
    const id = create.body._id;

    const del = await request(app)
      .delete(`/api/v1/memories/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(200);
    expect(del.body.success).toBe(true);

    const get = await request(app)
      .get(`/api/v1/memories/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(get.status).toBe(404);
  });

  it('GET /api/v1/memories/summaries — list summaries', async () => {
    const res = await request(app)
      .get('/api/v1/memories/summaries')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });
});
