import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { setupTestDB, teardownTestDB, clearDB, getTestToken, app } from './setup.js';

describe('Templates', () => {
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

  const sampleStages = [
    { name: 'Stage 1', order: 0 },
    { name: 'Stage 2', order: 1 },
  ];

  it('GET /api/v1/templates — list (empty)', async () => {
    const res = await request(app)
      .get('/api/v1/templates')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('POST /api/v1/templates — create', async () => {
    const res = await request(app)
      .post('/api/v1/templates')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'My Template', stages: sampleStages });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('_id');
    expect(res.body.name).toBe('My Template');
    expect(res.body.stages).toHaveLength(2);
  });

  it('PUT /api/v1/templates/:id — update', async () => {
    const create = await request(app)
      .post('/api/v1/templates')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Old Template', stages: sampleStages });
    const id = create.body._id;

    const res = await request(app)
      .put(`/api/v1/templates/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'New Template Name' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('New Template Name');
  });

  it('DELETE /api/v1/templates/:id — delete non-default', async () => {
    const create = await request(app)
      .post('/api/v1/templates')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Deletable Template', stages: sampleStages, isDefault: false });
    const id = create.body._id;

    const del = await request(app)
      .delete(`/api/v1/templates/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(204);
  });

  it('DELETE /api/v1/templates/:id — cannot delete default', async () => {
    const create = await request(app)
      .post('/api/v1/templates')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Default Template', stages: sampleStages, isDefault: true });
    const id = create.body._id;

    const del = await request(app)
      .delete(`/api/v1/templates/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(400);
    expect(del.body).toHaveProperty('error');
  });
});
