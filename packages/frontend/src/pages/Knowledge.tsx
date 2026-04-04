import React, { useEffect, useState, useCallback, useRef } from 'react';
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
  Upload,
  List,
  Collapse,
} from 'antd';
import {
  UploadOutlined,
  FileTextOutlined,
  ReloadOutlined,
  DeleteOutlined,
  EditOutlined,
  InboxOutlined,
} from '@ant-design/icons';
import type { KBDocument, KBDocumentDetail, Project } from '../types';
import {
  getDocuments,
  getDocumentDetail,
  uploadDocument,
  updateDocument,
  deleteDocument,
  reprocessDocument,
  getProjects,
} from '../services/api';

const { Title, Paragraph, Text } = Typography;
const { Dragger } = Upload;

const docTypeOptions = [
  { value: 'knowledge', label: '知识库', color: 'blue' },
  { value: 'skill', label: 'Skill', color: 'purple' },
];

const statusColorMap: Record<string, string> = {
  processing: 'processing',
  ready: 'success',
  error: 'error',
};

const statusLabelMap: Record<string, string> = {
  processing: '处理中',
  ready: '就绪',
  error: '失败',
};

const docTypeColorMap: Record<string, string> = {
  knowledge: 'blue',
  skill: 'purple',
};

const Knowledge: React.FC = () => {
  const [documents, setDocuments] = useState<KBDocument[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);

  // Filters
  const [filterDocType, setFilterDocType] = useState<string | undefined>();
  const [filterStatus, setFilterStatus] = useState<string | undefined>();
  const [filterProjectId, setFilterProjectId] = useState<string | undefined>();

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadForm] = Form.useForm();

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailDoc, setDetailDoc] = useState<KBDocumentDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editForm] = Form.useForm();
  const [saving, setSaving] = useState(false);

  // Polling for processing docs
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, limit: 20 };
      if (filterDocType) params.docType = filterDocType;
      if (filterStatus) params.status = filterStatus;
      if (filterProjectId) params.projectId = filterProjectId;
      const res = await getDocuments(params);
      setDocuments(res.data);
      setTotal(res.total);
    } catch {
      message.error('获取文档列表失败');
    } finally {
      setLoading(false);
    }
  }, [page, filterDocType, filterStatus, filterProjectId]);

  useEffect(() => {
    getProjects().then((res) => setProjects(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  // Poll for processing documents
  useEffect(() => {
    const hasProcessing = documents.some((d) => d.status === 'processing');
    if (hasProcessing) {
      pollingRef.current = setInterval(fetchDocuments, 5000);
    }
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [documents, fetchDocuments]);

  const handleUpload = async () => {
    try {
      const values = await uploadForm.validateFields();
      if (!values.file?.[0]) {
        message.error('请选择文件');
        return;
      }
      setUploading(true);
      const formData = new FormData();
      formData.append('file', values.file[0].originFileObj);
      if (values.title) formData.append('title', values.title);
      if (values.projectId) formData.append('projectId', values.projectId);
      await uploadDocument(formData);
      message.success('文档已上传，正在处理...');
      setUploadOpen(false);
      uploadForm.resetFields();
      fetchDocuments();
    } catch {
      message.error('上传失败');
    } finally {
      setUploading(false);
    }
  };

  const openDetail = async (id: string) => {
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const doc = await getDocumentDetail(id);
      setDetailDoc(doc);
      editForm.setFieldsValue({
        title: doc.title,
        docType: doc.docType,
        projectId: doc.projectId || undefined,
        skillRules: doc.skillRules?.join('\n') || '',
      });
    } catch {
      message.error('获取文档详情失败');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveDetail = async () => {
    if (!detailDoc) return;
    try {
      const values = await editForm.validateFields();
      setSaving(true);
      await updateDocument(detailDoc._id, {
        title: values.title,
        docType: values.docType,
        projectId: values.projectId || null,
        skillRules: values.skillRules ? values.skillRules.split('\n').filter((r: string) => r.trim()) : undefined,
      });
      message.success('文档已更新');
      setDetailOpen(false);
      fetchDocuments();
    } catch {
      // validation
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDocument(id);
      message.success('文档已删除');
      fetchDocuments();
    } catch {
      message.error('删除失败');
    }
  };

  const handleReprocess = async (id: string) => {
    try {
      await reprocessDocument(id);
      message.success('重新处理中...');
      fetchDocuments();
    } catch {
      message.error('操作失败');
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>知识库</Title>
        <Button type="primary" icon={<UploadOutlined />} onClick={() => setUploadOpen(true)}>
          上传文档
        </Button>
      </div>

      <Space wrap style={{ marginBottom: 16 }}>
        <Select
          value={filterDocType}
          onChange={(v) => { setFilterDocType(v); setPage(1); }}
          placeholder="类型"
          allowClear
          style={{ width: 120 }}
          options={docTypeOptions}
        />
        <Select
          value={filterStatus}
          onChange={(v) => { setFilterStatus(v); setPage(1); }}
          placeholder="状态"
          allowClear
          style={{ width: 120 }}
          options={[
            { value: 'processing', label: '处理中' },
            { value: 'ready', label: '就绪' },
            { value: 'error', label: '失败' },
          ]}
        />
        <Select
          value={filterProjectId}
          onChange={(v) => { setFilterProjectId(v); setPage(1); }}
          placeholder="项目"
          allowClear
          style={{ width: 200 }}
          options={projects.map((p) => ({ value: p._id, label: p.name }))}
        />
      </Space>

      <Spin spinning={loading}>
        {documents.length === 0 ? (
          <Empty description="暂无文档" style={{ marginTop: 48 }} />
        ) : (
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            {documents.map((doc) => (
              <Card key={doc._id} size="small">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <Space size={4} align="center" style={{ marginBottom: 4 }}>
                      <FileTextOutlined />
                      <Text strong>{doc.title}</Text>
                    </Space>
                    <div style={{ marginBottom: 4 }}>
                      <Space size={4} wrap>
                        <Tag color={docTypeColorMap[doc.docType]}>{doc.docType === 'knowledge' ? '知识库' : 'Skill'}</Tag>
                        <Tag color={statusColorMap[doc.status]}>{statusLabelMap[doc.status]}</Tag>
                        {doc.status === 'ready' && <Text type="secondary" style={{ fontSize: 12 }}>{doc.chunkCount} 切片</Text>}
                        <Text type="secondary" style={{ fontSize: 12 }}>{formatSize(doc.fileSize)}</Text>
                      </Space>
                    </div>
                    {doc.summary && (
                      <Paragraph type="secondary" ellipsis={{ rows: 2 }} style={{ marginBottom: 0, fontSize: 13 }}>
                        {doc.summary}
                      </Paragraph>
                    )}
                    {doc.status === 'error' && doc.errorMessage && (
                      <Text type="danger" style={{ fontSize: 12 }}>{doc.errorMessage}</Text>
                    )}
                  </div>
                  <Space size={4}>
                    <Button type="link" size="small" onClick={() => openDetail(doc._id)}>详情</Button>
                    <Button type="link" size="small" icon={<ReloadOutlined />} onClick={() => handleReprocess(doc._id)}>
                      重新处理
                    </Button>
                    <Popconfirm title="确定删除？" onConfirm={() => handleDelete(doc._id)} okText="确定" cancelText="取消">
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

      {/* Upload Modal */}
      <Modal
        title="上传文档"
        open={uploadOpen}
        onOk={handleUpload}
        onCancel={() => { setUploadOpen(false); uploadForm.resetFields(); }}
        confirmLoading={uploading}
        okText="上传"
        cancelText="取消"
      >
        <Form form={uploadForm} layout="vertical">
          <Form.Item name="file" label="选择文件" valuePropName="fileList" getValueFromEvent={(e) => e?.fileList ? [...e.fileList] : []}
            rules={[{ required: true, message: '请选择文件' }]}>
            <Dragger beforeUpload={() => false} maxCount={1} accept=".pdf,.docx,.md,.txt,.csv,.xlsx,.xls">
              <p className="ant-upload-drag-icon"><InboxOutlined /></p>
              <p className="ant-upload-text">点击或拖拽文件到此区域</p>
              <p className="ant-upload-hint">支持 PDF, Word, Markdown, TXT, CSV, Excel</p>
            </Dragger>
          </Form.Item>
          <Form.Item name="title" label="标题（可选）">
            <Input placeholder="留空则使用文件名" />
          </Form.Item>
          <Form.Item name="projectId" label="关联项目（可选）">
            <Select placeholder="不关联（全局）" allowClear options={projects.map((p) => ({ value: p._id, label: p.name }))} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        title="文档详情"
        open={detailOpen}
        onOk={handleSaveDetail}
        onCancel={() => { setDetailOpen(false); setDetailDoc(null); }}
        confirmLoading={saving}
        okText="保存"
        cancelText="关闭"
        width={700}
      >
        <Spin spinning={detailLoading}>
          {detailDoc && (
            <>
              <Form form={editForm} layout="vertical">
                <Form.Item name="title" label="标题" rules={[{ required: true }]}>
                  <Input />
                </Form.Item>
                <Form.Item name="docType" label="类型">
                  <Select options={docTypeOptions} />
                </Form.Item>
                <Form.Item name="projectId" label="关联项目">
                  <Select placeholder="不关联（全局）" allowClear options={projects.map((p) => ({ value: p._id, label: p.name }))} />
                </Form.Item>
                {detailDoc.docType === 'skill' && (
                  <Form.Item name="skillRules" label="Skill 规则（每行一条）">
                    <Input.TextArea rows={6} placeholder="每行输入一条规则..." />
                  </Form.Item>
                )}
              </Form>

              <Card size="small" title="AI 摘要" style={{ marginBottom: 16 }}>
                <Paragraph>{detailDoc.summary || '暂无摘要'}</Paragraph>
              </Card>

              <Collapse
                items={[{
                  key: 'chunks',
                  label: `切片列表 (${detailDoc.chunks?.length || 0})`,
                  children: (
                    <List
                      size="small"
                      dataSource={detailDoc.chunks || []}
                      renderItem={(chunk) => (
                        <List.Item>
                          <div>
                            <Text type="secondary" style={{ fontSize: 11 }}>#{chunk.chunkIndex}</Text>
                            <Paragraph ellipsis={{ rows: 3 }} style={{ marginBottom: 0, fontSize: 13 }}>
                              {chunk.content}
                            </Paragraph>
                          </div>
                        </List.Item>
                      )}
                    />
                  ),
                }]}
              />
            </>
          )}
        </Spin>
      </Modal>
    </div>
  );
};

export default Knowledge;
