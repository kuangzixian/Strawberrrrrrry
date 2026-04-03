import React, { useState } from 'react';
import { List, Button, Tag, Input, Space, Popconfirm, Typography } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { Note } from '../types';

const { TextArea } = Input;

interface NotesListProps {
  notes: Note[];
  onAdd: (content: string) => Promise<void>;
  onDelete: (noteId: string) => Promise<void>;
}

const sourceTagMap: Record<string, { color: string; label: string }> = {
  user: { color: 'default', label: '用户' },
  ai_summary: { color: 'blue', label: 'AI总结' },
  ai_review: { color: 'green', label: 'AI复盘' },
};

const NotesList: React.FC<NotesListProps> = ({ notes, onAdd, onDelete }) => {
  const [adding, setAdding] = useState(false);
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const sortedNotes = [...notes].sort(
    (a, b) => dayjs(b.createdAt).unix() - dayjs(a.createdAt).unix(),
  );

  const handleAdd = async () => {
    if (!content.trim()) return;
    setSubmitting(true);
    try {
      await onAdd(content.trim());
      setContent('');
      setAdding(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        {adding ? (
          <Space direction="vertical" style={{ width: '100%' }}>
            <TextArea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="请输入备注内容"
            />
            <Space>
              <Button type="primary" onClick={handleAdd} loading={submitting}>
                保存
              </Button>
              <Button onClick={() => { setAdding(false); setContent(''); }}>取消</Button>
            </Space>
          </Space>
        ) : (
          <Button icon={<PlusOutlined />} onClick={() => setAdding(true)}>
            添加备注
          </Button>
        )}
      </div>

      <List
        dataSource={sortedNotes}
        locale={{ emptyText: '暂无备注' }}
        renderItem={(note) => {
          const tagInfo = sourceTagMap[note.source] || sourceTagMap.user;
          return (
            <List.Item
              actions={[
                <Popconfirm
                  key="delete"
                  title="确定删除此备注？"
                  onConfirm={() => onDelete(note._id!)}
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
                    <Tag color={tagInfo.color}>{tagInfo.label}</Tag>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {dayjs(note.createdAt).format('YYYY-MM-DD HH:mm')}
                    </Typography.Text>
                  </Space>
                }
                description={
                  <div style={{ whiteSpace: 'pre-wrap', color: '#333' }}>{note.content}</div>
                }
              />
            </List.Item>
          );
        }}
      />
    </div>
  );
};

export default NotesList;
