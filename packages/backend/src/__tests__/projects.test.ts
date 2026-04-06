import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { setupTestDB, teardownTestDB, clearDB, getTestToken, app } from './setup.js';

describe('Projects', () => {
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

  it('GET /api/v1/projects — empty list', async () => {
    const res = await request(app)
      .get('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body.data).toEqual([]);
    expect(res.body.total).toBe(0);
  });

  it('POST /api/v1/projects — create project', async () => {
    const res = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Test Project', description: 'A test project' });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('_id');
    expect(res.body.name).toBe('Test Project');
    expect(res.body.status).toBe('active');
  });

  it('GET /api/v1/projects/:id — get project', async () => {
    const create = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Fetch Me' });
    const id = create.body._id;

    const res = await request(app)
      .get(`/api/v1/projects/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body._id).toBe(id);
    expect(res.body.name).toBe('Fetch Me');
  });

  it('PUT /api/v1/projects/:id — update project', async () => {
    const create = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Old Name' });
    const id = create.body._id;

    const res = await request(app)
      .put(`/api/v1/projects/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'New Name', status: 'completed' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('New Name');
    expect(res.body.status).toBe('completed');
  });

  it('DELETE /api/v1/projects/:id — delete project', async () => {
    const create = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'To Delete' });
    const id = create.body._id;

    const del = await request(app)
      .delete(`/api/v1/projects/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(204);

    const get = await request(app)
      .get(`/api/v1/projects/${id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(get.status).toBe(404);
  });

  it('POST /api/v1/projects/:id/notes — add note', async () => {
    const create = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Note Project' });
    const id = create.body._id;

    const res = await request(app)
      .post(`/api/v1/projects/${id}/notes`)
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'This is a note' });
    expect(res.status).toBe(201);
    expect(res.body.notes).toHaveLength(1);
    expect(res.body.notes[0].content).toBe('This is a note');
  });

  it('DELETE /api/v1/projects/:id/notes/:noteId — delete note', async () => {
    const create = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Note Delete Project' });
    const id = create.body._id;

    const addNote = await request(app)
      .post(`/api/v1/projects/${id}/notes`)
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'Delete me' });
    const noteId = addNote.body.notes[0]._id;

    const res = await request(app)
      .delete(`/api/v1/projects/${id}/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.notes).toHaveLength(0);
  });
});
