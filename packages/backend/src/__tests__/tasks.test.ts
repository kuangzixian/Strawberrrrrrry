import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { setupTestDB, teardownTestDB, clearDB, getTestToken, app } from './setup.js';

describe('Tasks', () => {
  let token: string;
  let projectId: string;

  beforeAll(async () => {
    await setupTestDB();
    token = getTestToken();
  });

  afterEach(async () => {
    await clearDB();
    // Re-create project after each clear
    projectId = '';
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  async function createProject() {
    const res = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Task Test Project' });
    return res.body._id as string;
  }

  it('POST /api/v1/projects/:pid/tasks — create task', async () => {
    const pid = await createProject();
    const res = await request(app)
      .post(`/api/v1/projects/${pid}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'My Task', description: 'Task description' });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('_id');
    expect(res.body.name).toBe('My Task');
    expect(res.body.projectId).toBe(pid);
    expect(res.body.status).toBe('pending');
  });

  it('GET /api/v1/projects/:pid/tasks — list tasks', async () => {
    const pid = await createProject();
    await request(app)
      .post(`/api/v1/projects/${pid}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Task 1' });
    await request(app)
      .post(`/api/v1/projects/${pid}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Task 2' });

    const res = await request(app)
      .get(`/api/v1/projects/${pid}/tasks`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.total).toBe(2);
  });

  it('GET /api/v1/tasks/:id — get task', async () => {
    const pid = await createProject();
    const create = await request(app)
      .post(`/api/v1/projects/${pid}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Fetch Task' });
    const taskId = create.body._id;

    const res = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body._id).toBe(taskId);
    expect(res.body.name).toBe('Fetch Task');
  });

  it('PUT /api/v1/tasks/:id — update task', async () => {
    const pid = await createProject();
    const create = await request(app)
      .post(`/api/v1/projects/${pid}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Old Task' });
    const taskId = create.body._id;

    const res = await request(app)
      .put(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Updated Task', status: 'in_progress' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Updated Task');
    expect(res.body.status).toBe('in_progress');
  });

  it('DELETE /api/v1/tasks/:id — delete task', async () => {
    const pid = await createProject();
    const create = await request(app)
      .post(`/api/v1/projects/${pid}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Delete Me' });
    const taskId = create.body._id;

    const del = await request(app)
      .delete(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(204);

    const get = await request(app)
      .get(`/api/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(get.status).toBe(404);
  });
});
