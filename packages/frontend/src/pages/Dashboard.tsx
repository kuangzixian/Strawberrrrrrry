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
  Tabs,
  Upload,
  Spin,
} from 'antd';
import {
  PlusOutlined,
  ClockCircleOutlined,
  ProjectOutlined,
  ImportOutlined,
  InboxOutlined,
  DeleteOutlined,
  PlusCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import type { Project, StageTemplate, Reminder } from '../types';
import {
  getProjects,
  createProject,
  getTemplates,
  importAnalyzeDoc,
  importConfirmProject,
  ImportAnalysis,
} from '../services/api';
import { useIsMobile } from '../hooks/useIsMobile';
import { useTheme } from '../hooks/useTheme';

const { Title, Text } = Typography;
const { Dragger } = Upload;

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

  // Import state
  const [activeTab, setActiveTab] = useState<string>('manual');
  const [importFile, setImportFile] = useState<any>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ImportAnalysis | null>(null);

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

  const resetImportState = () => {
    setImportFile(null);
    setAnalysis(null);
    setActiveTab('manual');
  };

  const handleAnalyze = async () => {
    if (!importFile) return;
    setAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append('file', importFile);
      const res = await importAnalyzeDoc(formData);
      setAnalysis(res.analysis);
    } catch {
      message.error('文档分析失败，请检查文件格式');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleImportConfirm = async () => {
    if (!analysis) return;
    try {
      await importConfirmProject(analysis);
      message.success('项目导入成功');
      setModalOpen(false);
      resetImportState();
      fetchProjects();
    } catch {
      message.error('创建项目失败');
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

  // Modal footer based on active tab and analysis state
  const modalFooter = () => {
    if (activeTab === 'manual') {
      return [
        <Button key="cancel" onClick={() => { setModalOpen(false); form.resetFields(); resetImportState(); }}>
          取消
        </Button>,
        <Button key="create" type="primary" onClick={handleCreate}>
          创建
        </Button>,
      ];
    }
    if (!analysis) {
      return [
        <Button key="cancel" onClick={() => { setModalOpen(false); resetImportState(); }}>
          取消
        </Button>,
        <Button key="analyze" type="primary" disabled={!importFile} loading={analyzing} onClick={handleAnalyze}>
          分析文档
        </Button>,
      ];
    }
    return [
      <Button key="cancel" onClick={() => { setModalOpen(false); resetImportState(); }}>
        取消
      </Button>,
      <Button key="back" onClick={() => setAnalysis(null)}>
        重新上传
      </Button>,
      <Button key="confirm" type="primary" onClick={handleImportConfirm}>
        确认创建
      </Button>,
    ];
  };

  const itemBorderStyle = {
    border: isDark ? '1px solid rgba(255,255,255,0.12)' : '1px solid #e8e8e8',
    borderRadius: 6,
    padding: '8px 12px',
    marginBottom: 8,
  };

  const renderImportTab = () => {
    if (!analysis) {
      return (
        <Spin spinning={analyzing} tip="正在分析文档...">
          <Dragger
            accept=".pdf,.docx,.md,.txt,.csv,.xlsx,.xls"
            beforeUpload={() => false}
            maxCount={1}
            onChange={(info) => {
              if (info.fileList.length > 0) {
                setImportFile(info.fileList[info.fileList.length - 1].originFileObj);
              } else {
                setImportFile(null);
              }
            }}
            onRemove={() => setImportFile(null)}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">点击或拖拽文件到此区域上传</p>
            <p className="ant-upload-hint">
              支持 PDF、Word、Markdown、TXT、CSV、Excel 格式
            </p>
          </Dragger>
        </Spin>
      );
    }

    return (
      <div style={{ maxHeight: 500, overflowY: 'auto', paddingRight: 4 }}>
        {/* Project name */}
        <div style={{ marginBottom: 16 }}>
          <Text strong style={{ display: 'block', marginBottom: 6 }}>项目名称</Text>
          <Input
            value={analysis.name}
            onChange={(e) => setAnalysis({ ...analysis, name: e.target.value })}
          />
        </div>

        {/* Description */}
        <div style={{ marginBottom: 16 }}>
          <Text strong style={{ display: 'block', marginBottom: 6 }}>项目描述</Text>
          <Input.TextArea
            rows={2}
            value={analysis.description}
            onChange={(e) => setAnalysis({ ...analysis, description: e.target.value })}
          />
        </div>

        {/* Stages */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text strong>阶段</Text>
            <Button
              size="small"
              icon={<PlusCircleOutlined />}
              onClick={() =>
                setAnalysis({
                  ...analysis,
                  stages: [...analysis.stages, { name: '', order: analysis.stages.length }],
                })
              }
            >
              添加阶段
            </Button>
          </div>
          {analysis.stages.map((stage, idx) => (
            <div key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center', ...itemBorderStyle }}>
              <Input
                style={{ flex: 1 }}
                value={stage.name}
                placeholder="阶段名称"
                onChange={(e) => {
                  const stages = analysis.stages.map((s, i) =>
                    i === idx ? { ...s, name: e.target.value } : s
                  );
                  setAnalysis({ ...analysis, stages });
                }}
              />
              <Button
                size="small"
                danger
                icon={<DeleteOutlined />}
                onClick={() => {
                  const stages = analysis.stages.filter((_, i) => i !== idx);
                  setAnalysis({ ...analysis, stages });
                }}
              />
            </div>
          ))}
        </div>

        {/* Tasks */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text strong>任务</Text>
            <Button
              size="small"
              icon={<PlusCircleOutlined />}
              onClick={() =>
                setAnalysis({
                  ...analysis,
                  tasks: [
                    ...analysis.tasks,
                    { name: '', description: '', stageName: analysis.stages[0]?.name || '' },
                  ],
                })
              }
            >
              添加任务
            </Button>
          </div>
          {analysis.tasks.map((task, idx) => (
            <div key={idx} style={{ ...itemBorderStyle }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                <Input
                  style={{ flex: 1 }}
                  value={task.name}
                  placeholder="任务名称"
                  onChange={(e) => {
                    const tasks = analysis.tasks.map((t, i) =>
                      i === idx ? { ...t, name: e.target.value } : t
                    );
                    setAnalysis({ ...analysis, tasks });
                  }}
                />
                <Select
                  style={{ width: 140 }}
                  value={task.stageName || undefined}
                  placeholder="选择阶段"
                  options={analysis.stages.map((s) => ({ label: s.name, value: s.name }))}
                  onChange={(val) => {
                    const tasks = analysis.tasks.map((t, i) =>
                      i === idx ? { ...t, stageName: val } : t
                    );
                    setAnalysis({ ...analysis, tasks });
                  }}
                />
                <Button
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => {
                    const tasks = analysis.tasks.filter((_, i) => i !== idx);
                    setAnalysis({ ...analysis, tasks });
                  }}
                />
              </div>
              <Input
                value={task.description}
                placeholder="任务描述（可选）"
                onChange={(e) => {
                  const tasks = analysis.tasks.map((t, i) =>
                    i === idx ? { ...t, description: e.target.value } : t
                  );
                  setAnalysis({ ...analysis, tasks });
                }}
              />
            </div>
          ))}
        </div>

        {/* Notes */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text strong>备注</Text>
            <Button
              size="small"
              icon={<PlusCircleOutlined />}
              onClick={() => setAnalysis({ ...analysis, notes: [...analysis.notes, ''] })}
            >
              添加备注
            </Button>
          </div>
          {analysis.notes.map((note, idx) => (
            <div key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center', ...itemBorderStyle }}>
              <Input
                style={{ flex: 1 }}
                value={note}
                placeholder="备注内容"
                onChange={(e) => {
                  const notes = analysis.notes.map((n, i) => (i === idx ? e.target.value : n));
                  setAnalysis({ ...analysis, notes });
                }}
              />
              <Button
                size="small"
                danger
                icon={<DeleteOutlined />}
                onClick={() => {
                  const notes = analysis.notes.filter((_, i) => i !== idx);
                  setAnalysis({ ...analysis, notes });
                }}
              />
            </div>
          ))}
        </div>

        {/* Reminders */}
        <div style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text strong>提醒</Text>
            <Button
              size="small"
              icon={<PlusCircleOutlined />}
              onClick={() =>
                setAnalysis({
                  ...analysis,
                  reminders: [...analysis.reminders, { title: '', datetime: '' }],
                })
              }
            >
              添加提醒
            </Button>
          </div>
          {analysis.reminders.map((reminder, idx) => (
            <div key={idx} style={{ ...itemBorderStyle }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                <Input
                  style={{ flex: 1 }}
                  value={reminder.title}
                  placeholder="提醒标题"
                  onChange={(e) => {
                    const reminders = analysis.reminders.map((r, i) =>
                      i === idx ? { ...r, title: e.target.value } : r
                    );
                    setAnalysis({ ...analysis, reminders });
                  }}
                />
                <Button
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => {
                    const reminders = analysis.reminders.filter((_, i) => i !== idx);
                    setAnalysis({ ...analysis, reminders });
                  }}
                />
              </div>
              <Input
                value={reminder.datetime}
                placeholder="时间 (YYYY-MM-DD HH:mm)"
                onChange={(e) => {
                  const reminders = analysis.reminders.map((r, i) =>
                    i === idx ? { ...r, datetime: e.target.value } : r
                  );
                  setAnalysis({ ...analysis, reminders });
                }}
              />
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
        <Title level={3} style={{ margin: 0, fontSize: isMobile ? 18 : undefined }}>
          <ProjectOutlined style={{ marginRight: 8 }} />
          项目列表
        </Title>
        <Space>
          <Button
            icon={<ImportOutlined />}
            onClick={() => { setModalOpen(true); setActiveTab('import'); }}
            size={isMobile ? 'middle' : 'large'}
          >
            从文档导入
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)} size={isMobile ? 'middle' : 'large'}>
            新建项目
          </Button>
        </Space>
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
        title={activeTab === 'manual' ? '新建项目' : '从文档导入'}
        open={modalOpen}
        onCancel={() => { setModalOpen(false); form.resetFields(); resetImportState(); }}
        footer={modalFooter()}
        width={activeTab === 'import' && analysis ? 700 : 520}
        destroyOnClose
      >
        <Tabs
          activeKey={activeTab}
          onChange={(key) => { setActiveTab(key); if (key === 'manual') { setAnalysis(null); setImportFile(null); } }}
          items={[
            {
              key: 'manual',
              label: '手动创建',
              children: (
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
              ),
            },
            {
              key: 'import',
              label: '从文档导入',
              children: renderImportTab(),
            },
          ]}
        />
      </Modal>
    </div>
  );
};

export default Dashboard;
