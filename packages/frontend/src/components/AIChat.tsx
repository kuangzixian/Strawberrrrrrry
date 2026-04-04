import React, { useState, useRef, useEffect } from 'react';
import { Input, Button, Typography, Spin, Drawer, List, Popconfirm, message } from 'antd';
import {
  SendOutlined,
  RobotOutlined,
  UserOutlined,
  CloseOutlined,
  PlusOutlined,
  HistoryOutlined,
  DeleteOutlined,
  ArrowLeftOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { askAI, getChatSessions, getChatSession, deleteChatSession, ChatSessionItem } from '../services/api';
import { useIsMobile } from '../hooks/useIsMobile';
import { useTheme } from '../hooks/useTheme';

const { Text } = Typography;

interface Message {
  role: 'user' | 'ai';
  content: string;
  timestamp: Date;
}

const AIChat: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'chat' | 'history'>('chat');
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [sessions, setSessions] = useState<ChatSessionItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const isMobile = useIsMobile();
  const { resolved: themeMode } = useTheme();
  const isDark = themeMode === 'dark';
  const borderColor = isDark ? 'rgba(255,255,255,0.06)' : '#f0f0f0';
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  const fetchSessions = async () => {
    setSessionsLoading(true);
    try {
      const data = await getChatSessions();
      setSessions(data);
    } catch {
      // ignore
    } finally {
      setSessionsLoading(false);
    }
  };

  const handleSend = async () => {
    const q = input.trim();
    if (!q || loading) return;

    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: q, timestamp: new Date() }]);
    setLoading(true);

    try {
      const res = await askAI(q, sessionId);
      setMessages((prev) => [...prev, { role: 'ai', content: res.answer, timestamp: new Date() }]);
      if (!sessionId) {
        setSessionId(res.sessionId);
      }
    } catch {
      message.error('AI 回答失败，请检查 AI 配置');
      setMessages((prev) => [...prev, { role: 'ai', content: '抱歉，无法获取回答。请检查 AI 配置是否正确。', timestamp: new Date() }]);
    } finally {
      setLoading(false);
    }
  };

  const startNewChat = () => {
    setMessages([]);
    setSessionId(undefined);
    setView('chat');
  };

  const loadSession = async (id: string) => {
    try {
      const session = await getChatSession(id);
      setMessages(session.messages.map((m) => ({ role: m.role, content: m.content, timestamp: new Date(m.createdAt) })));
      setSessionId(id);
      setView('chat');
    } catch {
      message.error('加载会话失败');
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await deleteChatSession(id);
      setSessions((prev) => prev.filter((s) => s._id !== id));
      if (sessionId === id) {
        startNewChat();
      }
      message.success('已删除');
    } catch {
      message.error('删除失败');
    }
  };

  const openHistory = () => {
    fetchSessions();
    setView('history');
  };

  const historyContent = (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '8px 12px', borderBottom: `1px solid ${borderColor}`, display: 'flex', alignItems: 'center', gap: 8 }}>
        <Button type="text" icon={<ArrowLeftOutlined />} onClick={() => setView('chat')} size="small" />
        <Text strong>历史记录</Text>
      </div>
      <div style={{ flex: 1, overflowY: 'auto' }}>
        <List
          loading={sessionsLoading}
          dataSource={sessions}
          locale={{ emptyText: '暂无历史记录' }}
          renderItem={(item) => (
            <List.Item
              style={{ padding: '10px 12px', cursor: 'pointer' }}
              onClick={() => loadSession(item._id)}
              actions={[
                <Popconfirm
                  key="del"
                  title="确定删除？"
                  onConfirm={(e) => { e?.stopPropagation(); handleDeleteSession(item._id); }}
                  onCancel={(e) => e?.stopPropagation()}
                  okText="确定"
                  cancelText="取消"
                >
                  <Button
                    type="text"
                    danger
                    size="small"
                    icon={<DeleteOutlined />}
                    onClick={(e) => e.stopPropagation()}
                  />
                </Popconfirm>,
              ]}
            >
              <List.Item.Meta
                title={<Text ellipsis style={{ fontSize: 13, maxWidth: 220 }}>{item.title}</Text>}
                description={<Text type="secondary" style={{ fontSize: 11 }}>{dayjs(item.updatedAt).format('MM-DD HH:mm')}</Text>}
              />
            </List.Item>
          )}
        />
      </div>
    </div>
  );

  const chatContent = (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Toolbar */}
      <div style={{ padding: '6px 12px', borderBottom: `1px solid ${borderColor}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Button type="text" icon={<PlusOutlined />} size="small" onClick={startNewChat}>新对话</Button>
        <Button type="text" icon={<HistoryOutlined />} size="small" onClick={openHistory}>历史记录</Button>
      </div>

      {/* Messages */}
      <div
        ref={listRef}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {messages.length === 0 && (
          <div style={{ textAlign: 'center', marginTop: 40, color: '#8c8c8c' }}>
            <RobotOutlined style={{ fontSize: 40, marginBottom: 12, display: 'block' }} />
            <Text type="secondary">你好！我可以回答关于项目的问题。</Text>
            <br />
            <Text type="secondary" style={{ fontSize: 12 }}>
              例如："test-a 项目是什么状态？"
            </Text>
          </div>
        )}

        {messages.map((msg, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              flexDirection: msg.role === 'user' ? 'row-reverse' : 'row',
              gap: 8,
              alignItems: 'flex-start',
            }}
          >
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: msg.role === 'user' ? '#5e6ad2' : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {msg.role === 'user' ? (
                <UserOutlined style={{ color: '#fff', fontSize: 13 }} />
              ) : (
                <RobotOutlined style={{ color: '#fff', fontSize: 13 }} />
              )}
            </div>
            <div
              style={{
                maxWidth: '80%',
                padding: '8px 12px',
                borderRadius: msg.role === 'user' ? '12px 2px 12px 12px' : '2px 12px 12px 12px',
                background: msg.role === 'user' ? '#5e6ad2' : (isDark ? 'rgba(255,255,255,0.05)' : '#f5f5f5'),
                color: msg.role === 'user' ? '#fff' : (isDark ? '#d0d6e0' : '#333'),
                fontSize: 13,
                lineHeight: 1.6,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {msg.content}
            </div>
          </div>
        ))}

        {loading && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <RobotOutlined style={{ color: '#fff', fontSize: 13 }} />
            </div>
            <div style={{ padding: '8px 12px', background: isDark ? 'rgba(255,255,255,0.05)' : '#f5f5f5', borderRadius: '2px 12px 12px 12px' }}>
              <Spin size="small" />
              <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>思考中...</Text>
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div style={{ padding: 12, borderTop: `1px solid ${borderColor}`, display: 'flex', gap: 8 }}>
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onPressEnter={handleSend}
          placeholder="输入你的问题..."
          disabled={loading}
          style={{ borderRadius: 8 }}
        />
        <Button
          type="primary"
          icon={<SendOutlined />}
          onClick={handleSend}
          loading={loading}
          style={{ borderRadius: 8 }}
        />
      </div>
    </div>
  );

  return (
    <>
      {!open && (
        <div
          onClick={() => setOpen(true)}
          style={{
            position: 'fixed',
            bottom: isMobile ? 68 : 24,
            right: isMobile ? 16 : 24,
            width: 48,
            height: 48,
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(102, 126, 234, 0.4)',
            zIndex: 1000,
            transition: 'transform 0.2s',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.1)')}
          onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
        >
          <RobotOutlined style={{ fontSize: 24, color: '#fff' }} />
        </div>
      )}

      <Drawer
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <RobotOutlined />
            <span>AI 助手</span>
          </div>
        }
        placement={isMobile ? 'bottom' : 'right'}
        height={isMobile ? '85%' : undefined}
        width={isMobile ? undefined : 400}
        open={open}
        onClose={() => setOpen(false)}
        closeIcon={<CloseOutlined />}
        maskClosable={false}
        styles={{
          body: { padding: 0, display: 'flex', flexDirection: 'column', height: '100%' },
        }}
      >
        {view === 'history' ? historyContent : chatContent}
      </Drawer>
    </>
  );
};

export default AIChat;
