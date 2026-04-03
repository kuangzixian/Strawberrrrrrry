import React, { useState, useEffect } from 'react';
import { List, Button, Modal, Form, Input, Select, Space, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import type { Contact, NotificationChannel } from '../types';
import { getChannels } from '../services/api';

interface ContactsListProps {
  contacts: Contact[];
  onAdd: (data: { name: string; channelId: string; address: string }) => Promise<void>;
  onUpdate: (contactId: string, data: { name?: string; channelId?: string; address?: string }) => Promise<void>;
  onDelete: (contactId: string) => Promise<void>;
}

const ContactsList: React.FC<ContactsListProps> = ({ contacts, onAdd, onUpdate, onDelete }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [channels, setChannels] = useState<NotificationChannel[]>([]);
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getChannels().then(setChannels).catch(() => {});
  }, []);

  const openAdd = () => {
    setEditingContact(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openEdit = (contact: Contact) => {
    setEditingContact(contact);
    form.setFieldsValue({
      name: contact.name,
      channelId: contact.channelId,
      address: contact.address,
    });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      if (editingContact) {
        await onUpdate(editingContact._id!, values);
      } else {
        await onAdd(values);
      }
      setModalOpen(false);
      form.resetFields();
    } catch {
      // validation error
    } finally {
      setSubmitting(false);
    }
  };

  const channelMap = new Map(channels.map((c) => [c._id, c.name]));

  return (
    <div>
      <Button icon={<PlusOutlined />} onClick={openAdd} style={{ marginBottom: 16 }}>
        添加联系人
      </Button>

      <List
        dataSource={contacts}
        locale={{ emptyText: '暂无联系人' }}
        renderItem={(contact) => (
          <List.Item
            actions={[
              <Button key="edit" type="text" icon={<EditOutlined />} size="small" onClick={() => openEdit(contact)} />,
              <Popconfirm
                key="delete"
                title="确定删除此联系人？"
                onConfirm={() => onDelete(contact._id!)}
                okText="确定"
                cancelText="取消"
              >
                <Button type="text" danger icon={<DeleteOutlined />} size="small" />
              </Popconfirm>,
            ]}
          >
            <List.Item.Meta
              title={contact.name}
              description={
                <Space>
                  <span>渠道: {channelMap.get(contact.channelId) || contact.channelId}</span>
                  <span>地址: {contact.address}</span>
                </Space>
              }
            />
          </List.Item>
        )}
      />

      <Modal
        title={editingContact ? '编辑联系人' : '添加联系人'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        confirmLoading={submitting}
        okText="确定"
        cancelText="取消"
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}>
            <Input placeholder="请输入联系人姓名" />
          </Form.Item>
          <Form.Item name="channelId" label="通知渠道" rules={[{ required: true, message: '请选择渠道' }]}>
            <Select
              placeholder="选择通知渠道"
              options={channels.map((c) => ({ label: c.name, value: c._id }))}
            />
          </Form.Item>
          <Form.Item name="address" label="地址" rules={[{ required: true, message: '请输入地址' }]}>
            <Input placeholder="邮箱或Webhook地址" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default ContactsList;
