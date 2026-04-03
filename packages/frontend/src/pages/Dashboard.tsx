import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Card,
  Button,
  Modal,
  Form,
  Input,
  Select,
  Tag,
  Typography,
  Row,
  Col,
  List,
  Badge,
  message,
  Space,
} from 'antd';
import { PlusOutlined, ClockCircleOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { Project, StageTemplate, Reminder } from '../types';
import { getProjects, createProject, getTemplates } from '../services/api';

const { Title, Text } = Typography;

const statusColorMap: Record<string, string> = {
  active: 'blue',
  completed: 'green',
  archived: 'default',
};

const statusLabelMap: Record<string, string> = {
  active: '进行中',
  completed: '已完成',
  archived: '已归档',
};

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [templates, setTemplates] = useState<StageTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const res = await getProjects({ limit: 100 });
      setProjects(res.data);
    } catch {
      message.error('获取项目列表失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchTemplates = async () => {
    try {
      const data = await getTemplates();
      setTemplates(data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchProjects();
    fetchTemplates();
  }, []);

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      await createProject(values);
      message.success('项目创建成功');
      setModalOpen(false);
      form.resetFields();
      fetchProjects();
    } catch {
      // validation error or API error
    }
  };

  // Collect upcoming reminders from all projects (within next 7 days, not notified)
  const upcomingReminders: (Reminder & { projectName: string; projectId: string })[] = [];
  const now = dayjs();
  const sevenDaysLater = now.add(7, 'day');

  for (const project of projects) {
    for (const reminder of project.reminders || []) {
      if (
        reminder.notified === false &&
        dayjs(reminder.datetime).isAfter(now) &&
        dayjs(reminder.datetime).isBefore(sevenDaysLater)
      ) {
        upcomingReminders.push({
          ...reminder,
          projectName: project.name,
          projectId: project._id,
        });
      }
    }
  }
  upcomingReminders.sort((a, b) => dayjs(a.datetime).unix() - dayjs(b.datetime).unix());

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <Title level={3} style={{ margin: 0 }}>项目列表</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
          新建项目
        </Button>
      </div>

      <Row gutter={[16, 16]}>
        {projects.map((project) => (
          <Col xs={24} sm={12} lg={8} xl={6} key={project._id}>
            <Card
              hoverable
              onClick={() => navigate(`/projects/${project._id}`)}
              loading={loading}
            >
              <Card.Meta
                title={
                  <Space>
                    <span>{project.name}</span>
                    <Tag color={statusColorMap[project.status]}>
                      {statusLabelMap[project.status]}
                    </Tag>
                  </Space>
                }
                description={
                  <>
                    {project.stages.length > 0 && (
                      <div>
                        <Text type="secondary">
                          当前阶段: {project.stages[project.currentStage]?.name || '-'}
                        </Text>
                      </div>
                    )}
                    <div>
                      <Text type="secondary">
                        创建于: {dayjs(project.createdAt).format('YYYY-MM-DD')}
                      </Text>
                    </div>
                  </>
                }
              />
            </Card>
          </Col>
        ))}
      </Row>

      {upcomingReminders.length > 0 && (
        <div style={{ marginTop: 40 }}>
          <Title level={4}>
            <ClockCircleOutlined style={{ marginRight: 8 }} />
            即将到期
          </Title>
          <List
            dataSource={upcomingReminders}
            renderItem={(item) => (
              <List.Item
                style={{ cursor: 'pointer' }}
                onClick={() => navigate(`/projects/${item.projectId}`)}
              >
                <List.Item.Meta
                  title={
                    <Space>
                      <Badge status="warning" />
                      <span>{item.title}</span>
                      <Tag>{item.projectName}</Tag>
                    </Space>
                  }
                  description={dayjs(item.datetime).format('YYYY-MM-DD HH:mm')}
                />
              </List.Item>
            )}
          />
        </div>
      )}

      <Modal
        title="新建项目"
        open={modalOpen}
        onOk={handleCreate}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        okText="创建"
        cancelText="取消"
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="项目名称" rules={[{ required: true, message: '请输入项目名称' }]}>
            <Input placeholder="请输入项目名称" />
          </Form.Item>
          <Form.Item name="description" label="项目描述">
            <Input.TextArea rows={3} placeholder="请输入项目描述" />
          </Form.Item>
          <Form.Item name="stageTemplateId" label="阶段模板">
            <Select
              allowClear
              placeholder="选择阶段模板（可选）"
              options={templates.map((t) => ({ label: t.name, value: t._id }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Dashboard;
