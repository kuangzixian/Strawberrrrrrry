import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Typography,
  Tabs,
  Button,
  Descriptions,
  Tag,
  Space,
  Form,
  Input,
  Select,
  Modal,
  Popconfirm,
  message,
  Spin,
} from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { Task } from '../types';
import {
  getTask,
  updateTask,
  deleteTask,
  setTaskStage,
  addTaskNote,
  deleteTaskNote,
  addTaskReminder,
  updateTaskReminder,
  deleteTaskReminder,
} from '../services/api';
import StagesPipeline from '../components/StagesPipeline';
import NotesList from '../components/NotesList';
import RemindersList from '../components/RemindersList';

const { Title } = Typography;

const statusOptions = [
  { label: '待处理', value: 'pending' },
  { label: '进行中', value: 'in_progress' },
  { label: '已完成', value: 'completed' },
];

const statusColorMap: Record<string, string> = {
  pending: 'default',
  in_progress: 'processing',
  completed: 'success',
};

const TaskDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editForm] = Form.useForm();

  const fetchTask = useCallback(async () => {
    if (!id) return;
    try {
      const data = await getTask(id);
      setTask(data);
    } catch {
      message.error('获取任务失败');
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    fetchTask().finally(() => setLoading(false));
  }, [fetchTask]);

  const handleStageChange = async (index: number) => {
    if (!id) return;
    try {
      const updated = await setTaskStage(id, index);
      setTask(updated);
      message.success('阶段已更新');
    } catch {
      message.error('更新阶段失败');
    }
  };

  const handleEditTask = async () => {
    try {
      const values = await editForm.validateFields();
      if (!id) return;
      const updated = await updateTask(id, values);
      setTask(updated);
      setEditModalOpen(false);
      message.success('任务已更新');
    } catch {
      // validation or API error
    }
  };

  const handleDeleteTask = async () => {
    if (!id) return;
    try {
      await deleteTask(id);
      message.success('任务已删除');
      if (task?.projectId) {
        navigate(`/projects/${task.projectId}`);
      } else {
        navigate('/');
      }
    } catch {
      message.error('删除任务失败');
    }
  };

  if (loading) {
    return <div style={{ textAlign: 'center', padding: 48 }}><Spin size="large" /></div>;
  }

  if (!task) {
    return <div>任务不存在</div>;
  }

  const openEditModal = () => {
    editForm.setFieldsValue({
      name: task.name,
      description: task.description,
      status: task.status,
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
            stages={task.stages}
            currentStage={task.currentStage}
            onStageChange={handleStageChange}
          />
          <Descriptions bordered column={1} style={{ marginTop: 24 }}>
            <Descriptions.Item label="任务名称">{task.name}</Descriptions.Item>
            <Descriptions.Item label="描述">{task.description || '-'}</Descriptions.Item>
            <Descriptions.Item label="状态">
              <Tag color={statusColorMap[task.status]}>
                {statusOptions.find((o) => o.value === task.status)?.label}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="创建时间">
              {dayjs(task.createdAt).format('YYYY-MM-DD HH:mm')}
            </Descriptions.Item>
            <Descriptions.Item label="更新时间">
              {dayjs(task.updatedAt).format('YYYY-MM-DD HH:mm')}
            </Descriptions.Item>
          </Descriptions>
          <Space style={{ marginTop: 16 }}>
            <Button onClick={openEditModal}>编辑任务</Button>
            <Popconfirm
              title="确定删除此任务？"
              onConfirm={handleDeleteTask}
              okText="确定"
              cancelText="取消"
            >
              <Button danger>删除任务</Button>
            </Popconfirm>
          </Space>
        </div>
      ),
    },
    {
      key: 'notes',
      label: '备注',
      children: (
        <NotesList
          notes={task.notes}
          onAdd={async (content) => {
            const updated = await addTaskNote(id!, { content });
            setTask(updated);
          }}
          onDelete={async (noteId) => {
            const updated = await deleteTaskNote(id!, noteId);
            setTask(updated);
          }}
        />
      ),
    },
    {
      key: 'reminders',
      label: '提醒',
      children: (
        <RemindersList
          reminders={task.reminders}
          onAdd={async (data) => {
            const updated = await addTaskReminder(id!, data);
            setTask(updated);
          }}
          onUpdate={async (reminderId, data) => {
            const updated = await updateTaskReminder(id!, reminderId, data);
            setTask(updated);
          }}
          onDelete={async (reminderId) => {
            const updated = await deleteTaskReminder(id!, reminderId);
            setTask(updated);
          }}
        />
      ),
    },
  ];

  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <Button
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate(task.projectId ? `/projects/${task.projectId}` : '/')}
        >
          返回项目
        </Button>
        <Title level={3} style={{ margin: 0 }}>{task.name}</Title>
      </Space>

      <Tabs items={tabItems} />

      <Modal
        title="编辑任务"
        open={editModalOpen}
        onOk={handleEditTask}
        onCancel={() => setEditModalOpen(false)}
        okText="保存"
        cancelText="取消"
      >
        <Form form={editForm} layout="vertical">
          <Form.Item name="name" label="任务名称" rules={[{ required: true, message: '请输入任务名称' }]}>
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
    </div>
  );
};

export default TaskDetail;
