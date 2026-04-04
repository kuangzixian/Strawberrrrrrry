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
  List,
  Badge,
  message,
  Space,
  Segmented,
  Empty,
} from 'antd';
import { PlusOutlined, ClockCircleOutlined, ProjectOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { Project, StageTemplate, Reminder } from '../types';
import { getProjects, createProject, getTemplates } from '../services/api';
import { useIsMobile } from '../hooks/useIsMobile';
import { useTheme } from '../hooks/useTheme';

const { Title, Text } = Typography;

const statusColorMap: Record<string, string> = {
  active: '#5e6ad2',
  completed: '#52c41a',
  archived: '#8c8c8c',
};

const statusLabelMap: Record<string, string> = {
  active: '进行中',
  completed: '已完成',
  archived: '已归档',
};

const allStatuses = ['active', 'completed', 'archived'] as const;

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { resolved: themeMode } = useTheme();
  const isDark = themeMode === 'dark';
  const [projects, setProjects] = useState<Project[]>([]);
  const [templates, setTemplates] = useState<StageTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [filter, setFilter] = useState<string>('all');
  const [form] = Form.useForm();

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const res = await getProjects({ limit: 200 });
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

  // Group projects by status
  const grouped: Record<string, Project[]> = { active: [], completed: [], archived: [] };
  for (const p of projects) {
    if (grouped[p.status]) grouped[p.status].push(p);
  }

  // Which lanes to show
  const visibleStatuses = filter === 'all' ? allStatuses : [filter];

  // Upcoming reminders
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
        upcomingReminders.push({ ...reminder, projectName: project.name, projectId: project._id });
      }
    }
  }
  upcomingReminders.sort((a, b) => dayjs(a.datetime).unix() - dayjs(b.datetime).unix());

  const renderProjectCard = (project: Project) => (
    <Card
      key={project._id}
      size="small"
      hoverable
      onClick={() => navigate(`/projects/${project._id}`)}
      style={{ marginBottom: 8 }}
    >
      <div style={{ fontWeight: 500, marginBottom: 4 }}>{project.name}</div>
      {project.description && (
        <Text type="secondary" ellipsis style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
          {project.description}
        </Text>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text type="secondary" style={{ fontSize: 12 }}>
          {project.stages.length > 0
            ? project.stages[project.currentStage]?.name || '-'
            : '无阶段'}
        </Text>
        <Text type="secondary" style={{ fontSize: 11 }}>
          {dayjs(project.createdAt).format('MM-DD')}
        </Text>
      </div>
      {project.stages.length > 0 && (
        <div style={{ marginTop: 6 }}>
          <div
            style={{
              height: 3,
              background: isDark ? 'rgba(255,255,255,0.08)' : '#f0f0f0',
              borderRadius: 2,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${((project.currentStage + 1) / project.stages.length) * 100}%`,
                background: statusColorMap[project.status],
                borderRadius: 2,
                transition: 'width 0.3s',
              }}
            />
          </div>
        </div>
      )}
    </Card>
  );

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
        <Title level={3} style={{ margin: 0, fontSize: isMobile ? 18 : undefined }}>
          <ProjectOutlined style={{ marginRight: 8 }} />
          项目列表
        </Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)} size={isMobile ? 'middle' : 'large'}>
          新建项目
        </Button>
      </div>

      <div style={{ marginBottom: 16, overflowX: 'auto' }}>
        <Segmented
          size={isMobile ? 'small' : 'middle'}
          value={filter}
          onChange={(val) => setFilter(val as string)}
          options={[
            { label: `全部 (${projects.length})`, value: 'all' },
            { label: `进行中 (${grouped.active.length})`, value: 'active' },
            { label: `已完成 (${grouped.completed.length})`, value: 'completed' },
            { label: `已归档 (${grouped.archived.length})`, value: 'archived' },
          ]}
        />
      </div>

      {/* Kanban swimlanes */}
      <div
        style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          gap: isMobile ? 12 : 16,
          overflowX: isMobile ? 'visible' : 'auto',
          minHeight: isMobile ? undefined : 400,
          paddingBottom: 8,
        }}
      >
        {visibleStatuses.map((status) => (
          <div
            key={status}
            style={{
              flex: isMobile ? 'none' : (filter === 'all' ? '1 1 0' : '1 1 auto'),
              minWidth: isMobile ? undefined : 280,
              maxWidth: filter !== 'all' ? '100%' : undefined,
              background: isDark ? '#191a1b' : '#fafafa',
              borderRadius: 8,
              padding: 12,
              border: isDark ? '1px solid rgba(255,255,255,0.08)' : '1px solid #f0f0f0',
            }}
          >
            {/* Lane header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 12,
                paddingBottom: 8,
                borderBottom: `2px solid ${statusColorMap[status]}`,
              }}
            >
              <Space>
                <Tag color={statusColorMap[status]} style={{ margin: 0 }}>
                  {statusLabelMap[status]}
                </Tag>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {grouped[status].length} 个项目
                </Text>
              </Space>
            </div>

            {/* Lane content */}
            <div
              style={{
                display: filter !== 'all' ? 'grid' : 'block',
                gridTemplateColumns: filter !== 'all' ? 'repeat(auto-fill, minmax(280px, 1fr))' : undefined,
                gap: filter !== 'all' ? 8 : undefined,
              }}
            >
              {grouped[status].length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无项目" />
              ) : (
                grouped[status].map(renderProjectCard)
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Upcoming reminders */}
      {upcomingReminders.length > 0 && (
        <div style={{ marginTop: 32 }}>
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
