import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Typography,
  Tabs,
  Button,
  Descriptions,
  Tag,
  Space,
  Popconfirm,
  Form,
  Input,
  Select,
  Modal,
  List,
  message,
  Spin,
} from 'antd';
import { ArrowLeftOutlined, PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { Project, Task as TaskType } from '../types';
import {
  getProject,
  updateProject,
  deleteProject,
  setProjectStage,
  getTasks,
  createTask,
  deleteTask,
  addProjectNote,
  deleteProjectNote,
  addProjectReminder,
  updateProjectReminder,
  deleteProjectReminder,
  addProjectContact,
  updateProjectContact,
  deleteProjectContact,
} from '../services/api';
import StagesPipeline from '../components/StagesPipeline';
import NotesList from '../components/NotesList';
import RemindersList from '../components/RemindersList';
import ContactsList from '../components/ContactsList';
import AIInsights from '../components/AIInsights';

const { Title, Text } = Typography;

const statusOptions = [
  { label: '进行中', value: 'active' },
  { label: '已完成', value: 'completed' },
  { label: '已归档', value: 'archived' },
];

const statusColorMap: Record<string, string> = {
  active: 'blue',
  completed: 'green',
  archived: 'default',
};

const taskStatusColorMap: Record<string, string> = {
  pending: 'default',
  in_progress: 'processing',
  completed: 'success',
};

const taskStatusLabelMap: Record<string, string> = {
  pending: '待处理',
  in_progress: '进行中',
  completed: '已完成',
};

const ProjectDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<TaskType[]>([]);
  const [loading, setLoading] = useState(true);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editForm] = Form.useForm();
  const [taskForm] = Form.useForm();

  const fetchProject = useCallback(async () => {
    if (!id) return;
    try {
      const data = await getProject(id);
      setProject(data);
    } catch {
      message.error('获取项目失败');
    }
  }, [id]);

  const fetchTasks = useCallback(async () => {
    if (!id) return;
    try {
      const res = await getTasks(id, { limit: 100 });
      setTasks(res.data);
    } catch {
      // ignore
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchProject(), fetchTasks()]).finally(() => setLoading(false));
  }, [fetchProject, fetchTasks]);

  const handleStageChange = async (index: number) => {
    if (!id) return;
    try {
      const updated = await setProjectStage(id, index);
      setProject(updated);
      message.success('阶段已更新');
    } catch {
      message.error('更新阶段失败');
    }
  };

  const handleEditProject = async () => {
    try {
      const values = await editForm.validateFields();
      if (!id) return;
      const updated = await updateProject(id, values);
      setProject(updated);
      setEditModalOpen(false);
      message.success('项目已更新');
    } catch {
      // validation or API error
    }
  };

  const handleDeleteProject = async () => {
    if (!id) return;
    try {
      await deleteProject(id);
      message.success('项目已删除');
      navigate('/');
    } catch {
      message.error('删除项目失败');
    }
  };

  const handleCreateTask = async () => {
    try {
      const values = await taskForm.validateFields();
      if (!id) return;
      await createTask(id, values);
      message.success('任务创建成功');
      setTaskModalOpen(false);
      taskForm.resetFields();
      fetchTasks();
    } catch {
      // validation or API error
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await deleteTask(taskId);
      message.success('任务已删除');
      fetchTasks();
    } catch {
      message.error('删除任务失败');
    }
  };

  if (loading) {
    return <div style={{ textAlign: 'center', padding: 48 }}><Spin size="large" /></div>;
  }

  if (!project) {
    return <div>项目不存在</div>;
  }

  const openEditModal = () => {
    editForm.setFieldsValue({
      name: project.name,
      description: project.description,
      status: project.status,
    });
    setEditModalOpen(true);
  };

  const tabItems = [
    {
      key: 'overview',
      label: '概览',
      children: (
        <div>
          <StagesPipeline
            stages={project.stages}
            currentStage={project.currentStage}
            onStageChange={handleStageChange}
          />
          <Descriptions bordered column={1} style={{ marginTop: 24 }}>
            <Descriptions.Item label="项目名称">{project.name}</Descriptions.Item>
            <Descriptions.Item label="描述">{project.description || '-'}</Descriptions.Item>
            <Descriptions.Item label="状态">
              <Tag color={statusColorMap[project.status]}>
                {statusOptions.find((o) => o.value === project.status)?.label}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="创建时间">
              {dayjs(project.createdAt).format('YYYY-MM-DD HH:mm')}
            </Descriptions.Item>
            <Descriptions.Item label="更新时间">
              {dayjs(project.updatedAt).format('YYYY-MM-DD HH:mm')}
            </Descriptions.Item>
          </Descriptions>
          <Space style={{ marginTop: 16 }}>
            <Button onClick={openEditModal}>编辑项目</Button>
            <Popconfirm
              title="确定删除此项目？所有关联任务也将被删除。"
              onConfirm={handleDeleteProject}
              okText="确定"
              cancelText="取消"
            >
              <Button danger>删除项目</Button>
            </Popconfirm>
          </Space>
        </div>
      ),
    },
    {
      key: 'tasks',
      label: '任务',
      children: (
        <div>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => { taskForm.resetFields(); setTaskModalOpen(true); }}
            style={{ marginBottom: 16 }}
          >
            新建任务
          </Button>
          <List
            dataSource={tasks}
            locale={{ emptyText: '暂无任务' }}
            renderItem={(task) => (
              <List.Item
                style={{ cursor: 'pointer' }}
                onClick={() => navigate(`/tasks/${task._id}`)}
                actions={[
                  <Popconfirm
                    key="delete"
                    title="确定删除此任务？"
                    onConfirm={(e) => { e?.stopPropagation(); handleDeleteTask(task._id); }}
                    onCancel={(e) => e?.stopPropagation()}
                    okText="确定"
                    cancelText="取消"
                  >
                    <Button
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      size="small"
                      onClick={(e) => e.stopPropagation()}
                    />
                  </Popconfirm>,
                ]}
              >
                <List.Item.Meta
                  title={
                    <Space>
                      <span>{task.name}</span>
                      <Tag color={taskStatusColorMap[task.status]}>
                        {taskStatusLabelMap[task.status]}
                      </Tag>
                    </Space>
                  }
                  description={task.description || '-'}
                />
              </List.Item>
            )}
          />
        </div>
      ),
    },
    {
      key: 'notes',
      label: '备注',
      children: (
        <NotesList
          notes={project.notes}
          onAdd={async (content) => {
            const updated = await addProjectNote(id!, { content });
            setProject(updated);
          }}
          onDelete={async (noteId) => {
            const updated = await deleteProjectNote(id!, noteId);
            setProject(updated);
          }}
        />
      ),
    },
    {
      key: 'reminders',
      label: '提醒',
      children: (
        <RemindersList
          reminders={project.reminders}
          onAdd={async (data) => {
            const updated = await addProjectReminder(id!, data);
            setProject(updated);
          }}
          onUpdate={async (reminderId, data) => {
            const updated = await updateProjectReminder(id!, reminderId, data);
            setProject(updated);
          }}
          onDelete={async (reminderId) => {
            const updated = await deleteProjectReminder(id!, reminderId);
            setProject(updated);
          }}
        />
      ),
    },
    {
      key: 'contacts',
      label: '联系人',
      children: (
        <ContactsList
          contacts={project.contacts}
          onAdd={async (data) => {
            const updated = await addProjectContact(id!, data);
            setProject(updated);
          }}
          onUpdate={async (contactId, data) => {
            const updated = await updateProjectContact(id!, contactId, data);
            setProject(updated);
          }}
          onDelete={async (contactId) => {
            const updated = await deleteProjectContact(id!, contactId);
            setProject(updated);
          }}
        />
      ),
    },
    {
      key: 'ai',
      label: 'AI洞察',
      children: (
        <AIInsights
          projectId={id!}
          notes={project.notes}
          onRefresh={fetchProject}
        />
      ),
    },
  ];

  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/')}>
          返回
        </Button>
        <Title level={3} style={{ margin: 0 }}>{project.name}</Title>
      </Space>

      <Tabs items={tabItems} />

      <Modal
        title="编辑项目"
        open={editModalOpen}
        onOk={handleEditProject}
        onCancel={() => setEditModalOpen(false)}
        okText="保存"
        cancelText="取消"
      >
        <Form form={editForm} layout="vertical">
          <Form.Item name="name" label="项目名称" rules={[{ required: true, message: '请输入项目名称' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select options={statusOptions} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="新建任务"
        open={taskModalOpen}
        onOk={handleCreateTask}
        onCancel={() => { setTaskModalOpen(false); taskForm.resetFields(); }}
        okText="创建"
        cancelText="取消"
      >
        <Form form={taskForm} layout="vertical">
          <Form.Item name="name" label="任务名称" rules={[{ required: true, message: '请输入任务名称' }]}>
            <Input placeholder="请输入任务名称" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} placeholder="请输入任务描述" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default ProjectDetail;
