import React, { useState, useEffect } from 'react';
import { List, Button, Modal, Form, Input, DatePicker, Select, Badge, Space, Popconfirm, message } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { Reminder, NotificationChannel } from '../types';
import { getChannels } from '../services/api';

interface RemindersListProps {
  reminders: Reminder[];
  onAdd: (data: { title: string; datetime: string; notifyChannels: string[] }) => Promise<void>;
  onUpdate: (reminderId: string, data: { title?: string; datetime?: string; notifyChannels?: string[] }) => Promise<void>;
  onDelete: (reminderId: string) => Promise<void>;
}

const notifiedStatusMap: Record<string, { status: 'success' | 'warning' | 'error' | 'default'; text: string }> = {
  false: { status: 'warning', text: '未通知' },
  true: { status: 'success', text: '已通知' },
  failed: { status: 'error', text: '通知失败' },
};

const RemindersList: React.FC<RemindersListProps> = ({ reminders, onAdd, onUpdate, onDelete }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  const [channels, setChannels] = useState<NotificationChannel[]>([]);
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getChannels().then(setChannels).catch(() => {});
  }, []);

  const openAdd = () => {
    setEditingReminder(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openEdit = (reminder: Reminder) => {
    setEditingReminder(reminder);
    form.setFieldsValue({
      title: reminder.title,
      datetime: dayjs(reminder.datetime),
      notifyChannels: reminder.notifyChannels,
    });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      const data = {
        title: values.title,
        datetime: values.datetime.toISOString(),
        notifyChannels: values.notifyChannels || [],
      };

      if (editingReminder) {
        await onUpdate(editingReminder._id!, data);
      } else {
        await onAdd(data);
      }
      setModalOpen(false);
      form.resetFields();
    } catch {
      // validation error
    } finally {
      setSubmitting(false);
    }
  };

  const sorted = [...reminders].sort((a, b) => dayjs(a.datetime).unix() - dayjs(b.datetime).unix());

  return (
    <div>
      <Button icon={<PlusOutlined />} onClick={openAdd} style={{ marginBottom: 16 }}>
        添加提醒
      </Button>

      <List
        dataSource={sorted}
        locale={{ emptyText: '暂无提醒' }}
        renderItem={(reminder) => {
          const statusInfo = notifiedStatusMap[String(reminder.notified)] || notifiedStatusMap.false;
          return (
            <List.Item
              actions={[
                <Button key="edit" type="text" icon={<EditOutlined />} size="small" onClick={() => openEdit(reminder)} />,
                <Popconfirm
                  key="delete"
                  title="确定删除此提醒？"
                  onConfirm={() => onDelete(reminder._id!)}
                  okText="确定"
                  cancelText="取消"
                >
                  <Button type="text" danger icon={<DeleteOutlined />} size="small" />
                </Popconfirm>,
              ]}
            >
              <List.Item.Meta
                title={
                  <Space>
                    <Badge status={statusInfo.status} text={statusInfo.text} />
                    <span>{reminder.title}</span>
                  </Space>
                }
                description={dayjs(reminder.datetime).format('YYYY-MM-DD HH:mm')}
              />
            </List.Item>
          );
        }}
      />

      <Modal
        title={editingReminder ? '编辑提醒' : '添加提醒'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        confirmLoading={submitting}
        okText="确定"
        cancelText="取消"
      >
        <Form form={form} layout="vertical">
          <Form.Item name="title" label="标题" rules={[{ required: true, message: '请输入标题' }]}>
            <Input placeholder="请输入提醒标题" />
          </Form.Item>
          <Form.Item name="datetime" label="时间" rules={[{ required: true, message: '请选择时间' }]}>
            <DatePicker showTime style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="notifyChannels" label="通知渠道">
            <Select
              mode="multiple"
              allowClear
              placeholder="选择通知渠道"
              options={channels.filter((c) => c.enabled).map((c) => ({ label: c.name, value: c._id }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default RemindersList;
