import React, { useState, useRef, useEffect } from 'react';
import { Input, Button, Typography, Spin, message } from 'antd';
import { SendOutlined, RobotOutlined, UserOutlined, CloseOutlined } from '@ant-design/icons';
import { askAI } from '../services/api';
import { useIsMobile } from '../hooks/useIsMobile';

const { Text } = Typography;

interface Message {
  role: 'user' | 'ai';
  content: string;
  timestamp: Date;
}

const AIChat: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const isMobile = useIsMobile();
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    const q = input.trim();
    if (!q || loading) return;

    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: q, timestamp: new Date() }]);
    setLoading(true);

    try {
      const { answer } = await askAI(q);
      setMessages((prev) => [...prev, { role: 'ai', content: answer, timestamp: new Date() }]);
    } catch {
      message.error('AI 回答失败，请检查 AI 配置');
      setMessages((prev) => [...prev, { role: 'ai', content: '抱歉，无法获取回答。请检查 AI 配置是否正确。', timestamp: new Date() }]);
    } finally {
      setLoading(false);
    }
  };

  if (!open) {
    return (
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
    );
  }

  return (
    <div
      style={{
        position: 'fixed',
        bottom: isMobile ? 0 : 24,
        right: isMobile ? 0 : 24,
        left: isMobile ? 0 : undefined,
        width: isMobile ? '100%' : 400,
        height: isMobile ? '100%' : 520,
        borderRadius: isMobile ? 0 : 12,
        background: '#fff',
        boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 1000,
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '12px 16px',
          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <RobotOutlined style={{ fontSize: 18 }} />
          <span style={{ fontWeight: 500 }}>AI 助手</span>
        </div>
        <CloseOutlined
          style={{ cursor: 'pointer', fontSize: 14 }}
          onClick={() => setOpen(false)}
        />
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
                background: msg.role === 'user' ? '#1677ff' : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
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
                background: msg.role === 'user' ? '#1677ff' : '#f5f5f5',
                color: msg.role === 'user' ? '#fff' : '#333',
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
            <div style={{ padding: '8px 12px', background: '#f5f5f5', borderRadius: '2px 12px 12px 12px' }}>
              <Spin size="small" />
              <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>思考中...</Text>
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div style={{ padding: 12, borderTop: '1px solid #f0f0f0', display: 'flex', gap: 8 }}>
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
};

export default AIChat;
