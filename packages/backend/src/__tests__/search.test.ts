import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { setupTestDB, teardownTestDB, clearDB, getTestToken, app } from './setup.js';

describe('Search', () => {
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

  it('GET /api/v1/search?q=test — returns results', async () => {
    // Create a project and task with searchable content
    const project = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Test Project Alpha', description: 'Searchable description' });
    const pid = project.body._id;

    await request(app)
      .post(`/api/v1/projects/${pid}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Test Task Beta' });

    const res = await request(app)
      .get('/api/v1/search?q=Test')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('projects');
    expect(res.body).toHaveProperty('tasks');
    expect(res.body).toHaveProperty('notes');
    expect(res.body.projects.length).toBeGreaterThan(0);
    expect(res.body.tasks.length).toBeGreaterThan(0);
  });

  it('GET /api/v1/search with no query — returns empty', async () => {
    const res = await request(app)
      .get('/api/v1/search')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.projects).toEqual([]);
    expect(res.body.tasks).toEqual([]);
    expect(res.body.notes).toEqual([]);
  });

  it('GET /api/v1/search?q=nonexistent — returns empty arrays', async () => {
    const res = await request(app)
      .get('/api/v1/search?q=zzznomatch999xyz')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.projects).toEqual([]);
    expect(res.body.tasks).toEqual([]);
  });
});
