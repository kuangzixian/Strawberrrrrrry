import React, { useState } from 'react';
import { Button, Spin, List, Tag, Typography, Space, message } from 'antd';
import { RobotOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { Note } from '../types';
import { generateSummary, generateReview } from '../services/api';

interface AIInsightsProps {
  projectId: string;
  notes: Note[];
  onRefresh: () => void;
}

const AIInsights: React.FC<AIInsightsProps> = ({ projectId, notes, onRefresh }) => {
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);

  const aiNotes = notes
    .filter((n) => n.source === 'ai_summary' || n.source === 'ai_review')
    .sort((a, b) => dayjs(b.createdAt).unix() - dayjs(a.createdAt).unix());

  const handleSummary = async () => {
    setSummaryLoading(true);
    try {
      await generateSummary(projectId);
      message.success('AI总结已生成');
      onRefresh();
    } catch {
      message.error('生成AI总结失败');
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleReview = async () => {
    setReviewLoading(true);
    try {
      await generateReview(projectId);
      message.success('AI复盘已生成');
      onRefresh();
    } catch {
      message.error('生成AI复盘失败');
    } finally {
      setReviewLoading(false);
    }
  };

  return (
    <div>
      <Space style={{ marginBottom: 24 }}>
        <Button
          type="primary"
          icon={<RobotOutlined />}
          onClick={handleSummary}
          loading={summaryLoading}
        >
          生成总结
        </Button>
        <Button
          icon={<RobotOutlined />}
          onClick={handleReview}
          loading={reviewLoading}
        >
          生成复盘
        </Button>
      </Space>

      {(summaryLoading || reviewLoading) && (
        <div style={{ textAlign: 'center', padding: 24 }}>
          <Spin tip="AI正在分析..." />
        </div>
      )}

      <List
        dataSource={aiNotes}
        locale={{ emptyText: '暂无AI洞察记录' }}
        renderItem={(note) => (
          <List.Item>
            <List.Item.Meta
              title={
                <Space>
                  <Tag color={note.source === 'ai_summary' ? 'blue' : 'green'}>
                    {note.source === 'ai_summary' ? 'AI总结' : 'AI复盘'}
                  </Tag>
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
        )}
      />
    </div>
  );
};

export default AIInsights;
