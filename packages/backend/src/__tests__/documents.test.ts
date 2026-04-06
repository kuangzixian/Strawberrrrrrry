import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { setupTestDB, teardownTestDB, clearDB, getTestToken, app } from './setup.js';

describe('Documents', () => {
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

  it('POST /api/v1/documents/upload-text — upload text document', async () => {
    const res = await request(app)
      .post('/api/v1/documents/upload-text')
      .set('Authorization', `Bearer ${token}`)
      .send({
        content: 'Hello world, this is test content.',
        filename: 'test.txt',
        title: 'Test Document',
      });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('_id');
    expect(res.body.title).toBe('Test Document');
    expect(res.body.status).toBe('processing');
  });

  it('GET /api/v1/documents — list', async () => {
    await request(app)
      .post('/api/v1/documents/upload-text')
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'Content A', filename: 'a.txt', title: 'Doc A' });
    await request(app)
      .post('/api/v1/documents/upload-text')
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'Content B', filename: 'b.txt', title: 'Doc B' });

    const res = await request(app)
      .get('/api/v1/documents')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.total).toBe(2);
  });

  it('GET /api/v1/documents/:id — get detail', async () => {
    const create = await request(app)
      .post('/api/v1/documents/upload-text')
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'Hello', filename: 'hello.txt', title: 'Hello Doc' });
    const id = create.body._id;

    const res = await request(app)
      .get(`/api/v1/documents/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body._id).toBe(id);
    expect(res.body).toHaveProperty('chunks');
  });

  it('PUT /api/v1/documents/:id — update metadata', async () => {
    const create = await request(app)
      .post('/api/v1/documents/upload-text')
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'Content', filename: 'doc.txt', title: 'Original Title' });
    const id = create.body._id;

    const res = await request(app)
      .put(`/api/v1/documents/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Updated Title' });
    expect(res.status).toBe(200);
    expect(res.body.title).toBe('Updated Title');
  });

  it('DELETE /api/v1/documents/:id — delete', async () => {
    const create = await request(app)
      .post('/api/v1/documents/upload-text')
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'To delete', filename: 'del.txt', title: 'Delete Me' });
    const id = create.body._id;

    const del = await request(app)
      .delete(`/api/v1/documents/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(204);

    const get = await request(app)
      .get(`/api/v1/documents/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(get.status).toBe(404);
  });
});
