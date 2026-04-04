import React, { useEffect, useState, useCallback } from 'react';
import {
  Typography,
  Card,
  Tag,
  Select,
  Button,
  Modal,
  Form,
  Input,
  Pagination,
  Space,
  message,
  Popconfirm,
  Spin,
  Empty,
  Alert,
} from 'antd';
import {
  PlusOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import type { Memory, MemorySummary, Project } from '../types';
import {
  getMemories,
  createMemory,
  updateMemory,
  deleteMemory,
  verifyMemory,
  getMemorySummaries,
  regenerateMemorySummary,
  getProjects,
} from '../services/api';

const { Title, Paragraph, Text } = Typography;
const { TextArea } = Input;

const categoryOptions = [
  { value: 'preference', label: '偏好', color: 'blue' },
  { value: 'rule', label: '规则', color: 'orange' },
  { value: 'fact', label: '事实', color: 'green' },
  { value: 'decision', label: '决策', color: 'purple' },
];

const categoryColorMap: Record<string, string> = {
  preference: 'blue',
  rule: 'orange',
  fact: 'green',
  decision: 'purple',
};

const categoryLabelMap: Record<string, string> = {
  preference: '偏好',
  rule: '规则',
  fact: '事实',
  decision: '决策',
};

const Memories: React.FC = () => {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [summaries, setSummaries] = useState<MemorySummary[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [regenerating, setRegenerating] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);

  // Filters
  const [filterCategory, setFilterCategory] = useState<string | undefined>();
  const [filterVerified, setFilterVerified] = useState<string | undefined>();
  const [filterProjectId, setFilterProjectId] = useState<string | undefined>();
  const [viewMode, setViewMode] = useState<'global' | 'project'>('global');

  // Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMemory, setEditingMemory] = useState<Memory | null>(null);
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  const fetchMemories = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, limit: 20 };
      if (filterCategory) params.category = filterCategory;
      if (filterVerified !== undefined) params.verified = filterVerified;
      if (viewMode === 'global') {
        params.global = 'true';
      } else if (filterProjectId) {
        params.projectId = filterProjectId;
      }
      const res = await getMemories(params);
      setMemories(res.data);
      setTotal(res.total);
    } catch {
      message.error('获取记忆列表失败');
    } finally {
      setLoading(false);
    }
  }, [page, filterCategory, filterVerified, viewMode, filterProjectId]);

  const fetchSummaries = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const params: Record<string, any> = {};
      if (filterCategory) params.category = filterCategory;
      if (viewMode === 'project' && filterProjectId) params.projectId = filterProjectId;
      const res = await getMemorySummaries(params);
      setSummaries(res);
    } catch {
      // ignore
    } finally {
      setSummaryLoading(false);
    }
  }, [filterCategory, viewMode, filterProjectId]);

  useEffect(() => {
    getProjects().then((res) => setProjects(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    fetchMemories();
    fetchSummaries();
  }, [fetchMemories, fetchSummaries]);

  const openCreate = () => {
    setEditingMemory(null);
    form.resetFields();
    form.setFieldsValue({ category: 'fact' });
    setModalOpen(true);
  };

  const openEdit = (memory: Memory) => {
    setEditingMemory(memory);
    form.setFieldsValue({
      content: memory.content,
      category: memory.category,
      projectId: memory.projectId || undefined,
    });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      if (editingMemory) {
        await updateMemory(editingMemory._id, {
          content: values.content,
          category: values.category,
          projectId: values.projectId || null,
        });
        message.success('记忆已更新');
      } else {
        await createMemory({
          content: values.content,
          category: values.category,
          projectId: values.projectId || undefined,
          source: 'user',
          confidence: 1,
        });
        message.success('记忆已创建');
      }
      setModalOpen(false);
      form.resetFields();
      fetchMemories();
      fetchSummaries();
    } catch {
      // validation error
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteMemory(id);
      message.success('记忆已删除');
      fetchMemories();
      fetchSummaries();
    } catch {
      message.error('删除失败');
    }
  };

  const handleVerify = async (id: string) => {
    try {
      await verifyMemory(id);
      message.success('已标记为已审查');
      fetchMemories();
    } catch {
      message.error('操作失败');
    }
  };

  const handleRegenerate = async (category: string, projectId?: string) => {
    setRegenerating(category + (projectId || ''));
    try {
      await regenerateMemorySummary({ category, projectId });
      message.success('摘要已重新生成');
      fetchSummaries();
    } catch {
      message.error('生成摘要失败');
    } finally {
      setRegenerating(null);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>记忆管理</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          新增记忆
        </Button>
      </div>

      {/* Filters */}
      <Space wrap style={{ marginBottom: 16 }}>
        <Select
          value={viewMode}
          onChange={(v) => { setViewMode(v); setPage(1); }}
          style={{ width: 120 }}
          options={[
            { value: 'global', label: '全局记忆' },
            { value: 'project', label: '按项目' },
          ]}
        />
        {viewMode === 'project' && (
          <Select
            value={filterProjectId}
            onChange={(v) => { setFilterProjectId(v); setPage(1); }}
            placeholder="选择项目"
            allowClear
            style={{ width: 200 }}
            options={projects.map((p) => ({ value: p._id, label: p.name }))}
          />
        )}
        <Select
          value={filterCategory}
          onChange={(v) => { setFilterCategory(v); setPage(1); }}
          placeholder="分类"
          allowClear
          style={{ width: 120 }}
          options={categoryOptions}
        />
        <Select
          value={filterVerified}
          onChange={(v) => { setFilterVerified(v); setPage(1); }}
          placeholder="审查状态"
          allowClear
          style={{ width: 120 }}
          options={[
            { value: 'true', label: '已审查' },
            { value: 'false', label: '待审查' },
          ]}
        />
      </Space>

      {/* Memory List */}
      <Spin spinning={loading}>
        {memories.length === 0 ? (
          <Empty description="暂无记忆" style={{ marginTop: 48 }} />
        ) : (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            {memories.map((m) => (
              <Card key={m._id} size="small">
                <Paragraph style={{ marginBottom: 8 }}>{m.content}</Paragraph>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <Space size={4} wrap>
                    <Tag color={categoryColorMap[m.category]}>{categoryLabelMap[m.category]}</Tag>
                    <Tag color={m.source === 'ai' ? 'cyan' : 'default'}>{m.source === 'ai' ? 'AI' : '用户'}</Tag>
                    {m.source === 'ai' && (
                      <Text type="secondary" style={{ fontSize: 12 }}>置信度: {m.confidence}</Text>
                    )}
                    {m.verified ? (
                      <Tag icon={<CheckCircleOutlined />} color="success">已审查</Tag>
                    ) : (
                      <Tag icon={<ExclamationCircleOutlined />} color="warning">待审查</Tag>
                    )}
                  </Space>
                  <Space size={4}>
                    {!m.verified && (
                      <Button type="link" size="small" onClick={() => handleVerify(m._id)}>
                        审查通过
                      </Button>
                    )}
                    <Button type="link" size="small" onClick={() => openEdit(m)}>编辑</Button>
                    <Popconfirm title="确定删除？" onConfirm={() => handleDelete(m._id)} okText="确定" cancelText="取消">
                      <Button type="link" danger size="small">删除</Button>
                    </Popconfirm>
                  </Space>
                </div>
              </Card>
            ))}
          </Space>
        )}
      </Spin>

      {total > 20 && (
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <Pagination current={page} total={total} pageSize={20} onChange={setPage} showSizeChanger={false} />
        </div>
      )}

      {/* Summaries */}
      <Card title="记忆摘要" style={{ marginTop: 24 }} loading={summaryLoading}>
        {summaries.length === 0 ? (
          <Text type="secondary">暂无摘要</Text>
        ) : (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            {summaries.map((s) => (
              <div key={s._id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <Space>
                    <Tag color={categoryColorMap[s.category]}>{categoryLabelMap[s.category]}</Tag>
                    <Text type="secondary" style={{ fontSize: 12 }}>{s.memoryCount} 条记忆</Text>
                    {s.stale && <Tag color="warning">需更新</Tag>}
                  </Space>
                  <Button
                    size="small"
                    icon={<ReloadOutlined />}
                    loading={regenerating === s.category + (s.projectId || '')}
                    onClick={() => handleRegenerate(s.category, s.projectId || undefined)}
                  >
                    重新生成
                  </Button>
                </div>
                {s.stale && (
                  <Alert message="此摘要可能已过时，建议重新生成" type="warning" showIcon style={{ marginBottom: 8 }} />
                )}
                <Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>{s.summary}</Paragraph>
              </div>
            ))}
          </Space>
        )}
      </Card>

      {/* Create/Edit Modal */}
      <Modal
        title={editingMemory ? '编辑记忆' : '新增记忆'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        confirmLoading={submitting}
        okText="确定"
        cancelText="取消"
      >
        <Form form={form} layout="vertical" initialValues={{ category: 'fact' }}>
          <Form.Item name="content" label="内容" rules={[{ required: true, message: '请输入记忆内容' }]}>
            <TextArea rows={4} maxLength={2000} showCount placeholder="输入记忆内容..." />
          </Form.Item>
          <Form.Item name="category" label="分类" rules={[{ required: true }]}>
            <Select options={categoryOptions} />
          </Form.Item>
          <Form.Item name="projectId" label="关联项目（可选）">
            <Select
              placeholder="不关联（全局记忆）"
              allowClear
              options={projects.map((p) => ({ value: p._id, label: p.name }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Memories;
