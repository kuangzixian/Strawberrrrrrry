import React, { useEffect, useState } from 'react';
import {
  Typography,
  Card,
  Form,
  Input,
  Button,
  Table,
  Modal,
  Radio,
  Switch,
  Space,
  Popconfirm,
  Tag,
  message,
} from 'antd';
import { PlusOutlined, ThunderboltOutlined } from '@ant-design/icons';
import type { NotificationChannel, AIConfig } from '../types';
import {
  getAIConfig,
  updateAIConfig,
  getChannels,
  createChannel,
  updateChannel,
  deleteChannel,
  testChannel,
} from '../services/api';

const { Title } = Typography;

const Settings: React.FC = () => {
  // AI Config
  const [aiForm] = Form.useForm();
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);

  // Channels
  const [channels, setChannels] = useState<NotificationChannel[]>([]);
  const [channelsLoading, setChannelsLoading] = useState(false);
  const [channelModalOpen, setChannelModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<NotificationChannel | null>(null);
  const [channelForm] = Form.useForm();
  const [channelSubmitting, setChannelSubmitting] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);

  const channelType = Form.useWatch('type', channelForm);

  // Load AI config
  useEffect(() => {
    setAiLoading(true);
    getAIConfig()
      .then((config) => {
        aiForm.setFieldsValue({
          baseURL: config.baseURL,
          apiKey: config.apiKey,
          model: config.model,
          embeddingModel: config.embeddingModel || 'text-embedding-3-small',
          embeddingDimensions: config.embeddingDimensions || 1536,
        });
      })
      .catch(() => {
        // No config yet
      })
      .finally(() => setAiLoading(false));
  }, [aiForm]);

  const handleSaveAI = async () => {
    try {
      const values = await aiForm.validateFields();
      if (values.embeddingDimensions) {
        values.embeddingDimensions = Number(values.embeddingDimensions);
      }
      setAiSaving(true);
      await updateAIConfig(values);
      message.success('AI配置已保存');
    } catch {
      // validation error
    } finally {
      setAiSaving(false);
    }
  };

  // Load channels
  const fetchChannels = async () => {
    setChannelsLoading(true);
    try {
      const data = await getChannels();
      setChannels(data);
    } catch {
      message.error('获取渠道列表失败');
    } finally {
      setChannelsLoading(false);
    }
  };

  useEffect(() => {
    fetchChannels();
  }, []);

  const openCreateChannel = () => {
    setEditingChannel(null);
    channelForm.resetFields();
    channelForm.setFieldsValue({ type: 'email', enabled: true });
    setChannelModalOpen(true);
  };

  const openEditChannel = (channel: NotificationChannel) => {
    setEditingChannel(channel);
    channelForm.setFieldsValue({
      name: channel.name,
      type: channel.type,
      enabled: channel.enabled,
      ...(channel.type === 'email'
        ? {
            email_host: channel.config.host,
            email_port: channel.config.port,
            email_user: channel.config.user,
            email_pass: channel.config.pass,
            email_from: channel.config.from,
          }
        : {
            webhook_url: channel.config.url,
          }),
    });
    setChannelModalOpen(true);
  };

  const handleChannelSubmit = async () => {
    try {
      const values = await channelForm.validateFields();
      setChannelSubmitting(true);

      const config =
        values.type === 'email'
          ? {
              host: values.email_host,
              port: Number(values.email_port),
              user: values.email_user,
              pass: values.email_pass,
              from: values.email_from,
            }
          : { url: values.webhook_url };

      const payload = {
        name: values.name,
        type: values.type,
        config,
        enabled: values.enabled ?? true,
      };

      if (editingChannel) {
        await updateChannel(editingChannel._id, payload);
      } else {
        await createChannel(payload);
      }

      message.success(editingChannel ? '渠道已更新' : '渠道创建成功');
      setChannelModalOpen(false);
      channelForm.resetFields();
      fetchChannels();
    } catch {
      // validation error
    } finally {
      setChannelSubmitting(false);
    }
  };

  const handleDeleteChannel = async (id: string) => {
    try {
      await deleteChannel(id);
      message.success('渠道已删除');
      fetchChannels();
    } catch {
      message.error('删除渠道失败');
    }
  };

  const handleTestChannel = async (id: string) => {
    setTestingId(id);
    try {
      const result = await testChannel(id);
      if (result.success) {
        message.success('测试通知发送成功');
      } else {
        message.error(`测试失败: ${result.error || '未知错误'}`);
      }
    } catch {
      message.error('测试请求失败');
    } finally {
      setTestingId(null);
    }
  };

  const handleToggleEnabled = async (id: string, enabled: boolean) => {
    try {
      await updateChannel(id, { enabled });
      fetchChannels();
    } catch {
      message.error('更新失败');
    }
  };

  const channelColumns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      render: (type: string) => (
        <Tag color={type === 'email' ? 'blue' : 'orange'}>
          {type === 'email' ? '邮件' : 'Webhook'}
        </Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'enabled',
      key: 'enabled',
      render: (enabled: boolean, record: NotificationChannel) => (
        <Switch
          checked={enabled}
          onChange={(checked) => handleToggleEnabled(record._id, checked)}
          size="small"
        />
      ),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: any, record: NotificationChannel) => (
        <Space>
          <Button type="link" size="small" onClick={() => openEditChannel(record)}>
            编辑
          </Button>
          <Button
            type="link"
            size="small"
            icon={<ThunderboltOutlined />}
            loading={testingId === record._id}
            onClick={() => handleTestChannel(record._id)}
          >
            测试
          </Button>
          <Popconfirm
            title="确定删除此渠道？"
            onConfirm={() => handleDeleteChannel(record._id)}
            okText="确定"
            cancelText="取消"
          >
            <Button type="link" danger size="small">
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Title level={3}>设置</Title>

      <Card title="AI配置" style={{ marginBottom: 24 }} loading={aiLoading}>
        <Form form={aiForm} layout="vertical" style={{ maxWidth: 600 }}>
          <Form.Item name="baseURL" label="Base URL" rules={[{ required: true, message: '请输入Base URL' }]}>
            <Input placeholder="https://api.openai.com/v1" />
          </Form.Item>
          <Form.Item name="apiKey" label="API Key" rules={[{ required: true, message: '请输入API Key' }]}>
            <Input.Password placeholder="sk-..." />
          </Form.Item>
          <Form.Item name="model" label="模型" rules={[{ required: true, message: '请输入模型名称' }]}>
            <Input placeholder="gpt-4" />
          </Form.Item>
          <Form.Item name="embeddingModel" label="Embedding 模型">
            <Input placeholder="text-embedding-3-small" />
          </Form.Item>
          <Form.Item name="embeddingDimensions" label="Embedding 维度">
            <Input type="number" placeholder="1536" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" onClick={handleSaveAI} loading={aiSaving}>
              保存配置
            </Button>
          </Form.Item>
        </Form>
      </Card>

      <Card
        title="通知渠道"
        extra={
          <Button type="primary" icon={<PlusOutlined />} size="small" onClick={openCreateChannel}>
            新建渠道
          </Button>
        }
      >
        <Table
          dataSource={channels}
          columns={channelColumns}
          rowKey="_id"
          loading={channelsLoading}
          pagination={false}
        />
      </Card>

      <Modal
        title={editingChannel ? '编辑渠道' : '新建渠道'}
        open={channelModalOpen}
        onOk={handleChannelSubmit}
        onCancel={() => { setChannelModalOpen(false); channelForm.resetFields(); }}
        confirmLoading={channelSubmitting}
        okText="确定"
        cancelText="取消"
        width={600}
      >
        <Form form={channelForm} layout="vertical" initialValues={{ type: 'email', enabled: true }}>
          <Form.Item name="name" label="渠道名称" rules={[{ required: true, message: '请输入渠道名称' }]}>
            <Input placeholder="请输入渠道名称" />
          </Form.Item>
          <Form.Item name="type" label="类型" rules={[{ required: true }]}>
            <Radio.Group>
              <Radio value="email">邮件</Radio>
              <Radio value="webhook">Webhook</Radio>
            </Radio.Group>
          </Form.Item>
          <Form.Item name="enabled" label="启用" valuePropName="checked">
            <Switch />
          </Form.Item>

          {channelType === 'email' && (
            <>
              <Form.Item name="email_host" label="SMTP Host" rules={[{ required: true, message: '请输入SMTP Host' }]}>
                <Input placeholder="smtp.example.com" />
              </Form.Item>
              <Form.Item name="email_port" label="SMTP Port" rules={[{ required: true, message: '请输入端口' }]}>
                <Input placeholder="587" type="number" />
              </Form.Item>
              <Form.Item name="email_user" label="用户名" rules={[{ required: true, message: '请输入用户名' }]}>
                <Input placeholder="user@example.com" />
              </Form.Item>
              <Form.Item name="email_pass" label="密码" rules={[{ required: true, message: '请输入密码' }]}>
                <Input.Password placeholder="password" />
              </Form.Item>
              <Form.Item name="email_from" label="发件人" rules={[{ required: true, message: '请输入发件人' }]}>
                <Input placeholder="noreply@example.com" />
              </Form.Item>
            </>
          )}

          {channelType === 'webhook' && (
            <Form.Item name="webhook_url" label="Webhook URL" rules={[{ required: true, message: '请输入Webhook URL' }]}>
              <Input placeholder="https://hooks.example.com/notify" />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  );
};

export default Settings;
