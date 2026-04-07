import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Input, Spin, Tag, Typography, Empty } from 'antd';
import {
  SearchOutlined,
  ProjectOutlined,
  CheckSquareOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { search, SearchResult } from '../services/api';
import { useTheme } from '../hooks/useTheme';

const { Text } = Typography;

const statusLabelMap: Record<string, string> = {
  active: '进行中',
  completed: '已完成',
  archived: '已归档',
  pending: '待处理',
  in_progress: '进行中',
};

const statusColorMap: Record<string, string> = {
  active: 'blue',
  completed: 'green',
  archived: 'default',
  pending: 'default',
  in_progress: 'blue',
};

const GlobalSearch: React.FC = () => {
  const navigate = useNavigate();
  const { resolved: themeMode } = useTheme();
  const isDark = themeMode === 'dark';
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const doSearch = useCallback(async (q: string) => {
    if (!q.trim()) {
      setResults(null);
      setOpen(false);
      return;
    }
    setLoading(true);
    try {
      const res = await search(q.trim());
      setResults(res);
      setOpen(true);
    } catch {
      setResults(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleChange = (value: string) => {
    setQuery(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => doSearch(value), 300);
  };

  const handleNavigate = (path: string) => {
    setOpen(false);
    setQuery('');
    setResults(null);
    navigate(path);
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const hasResults = results && (results.projects.length > 0 || results.tasks.length > 0 || results.notes.length > 0);
  const noResults = results && !hasResults;

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', maxWidth: 480 }}>
      <Input
        prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
        placeholder="搜索项目、任务、备注..."
        value={query}
        onChange={(e) => handleChange(e.target.value)}
        onFocus={() => { if (results) setOpen(true); }}
        allowClear
        suffix={loading ? <Spin size="small" /> : undefined}
        style={{ borderRadius: 8 }}
      />

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 40,
            left: 0,
            right: 0,
            background: isDark ? '#191a1b' : '#fff',
            borderRadius: 8,
            boxShadow: isDark ? '0 6px 16px rgba(0,0,0,0.4)' : '0 6px 16px rgba(0,0,0,0.12)',
            border: isDark ? '1px solid rgba(255,255,255,0.08)' : '1px solid #f0f0f0',
            maxHeight: 480,
            overflowY: 'auto',
            zIndex: 1000,
          }}
        >
          {noResults && (
            <div style={{ padding: 24 }}>
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="未找到匹配结果" />
            </div>
          )}

          {results && results.projects.length > 0 && (
            <div>
              <div style={{ padding: '8px 12px', background: isDark ? '#1f2022' : '#fafafa', borderBottom: isDark ? '1px solid rgba(255,255,255,0.06)' : '1px solid #f0f0f0' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <ProjectOutlined style={{ marginRight: 4 }} />
                  项目 ({results.projects.length})
                </Text>
              </div>
              {results.projects.map((p) => (
                <div
                  key={p._id}
                  onClick={() => handleNavigate(`/projects/${p._id}`)}
                  style={{
                    padding: '8px 12px',
                    cursor: 'pointer',
                    borderBottom: isDark ? '1px solid rgba(255,255,255,0.04)' : '1px solid #fafafa',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.04)' : '#f5f5f5')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <div>
                    <Text strong style={{ fontSize: 13 }}>{p.name}</Text>
                    {p.description && (
                      <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
                        {p.description.length > 40 ? p.description.slice(0, 40) + '...' : p.description}
                      </Text>
                    )}
                  </div>
                  <Tag color={statusColorMap[p.status]}>{statusLabelMap[p.status]}</Tag>
                </div>
              ))}
            </div>
          )}

          {results && results.tasks.length > 0 && (
            <div>
              <div style={{ padding: '8px 12px', background: isDark ? '#1f2022' : '#fafafa', borderBottom: isDark ? '1px solid rgba(255,255,255,0.06)' : '1px solid #f0f0f0' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <CheckSquareOutlined style={{ marginRight: 4 }} />
                  任务 ({results.tasks.length})
                </Text>
              </div>
              {results.tasks.map((t) => (
                <div
                  key={t._id}
                  onClick={() => handleNavigate(`/tasks/${t._id}`)}
                  style={{
                    padding: '8px 12px',
                    cursor: 'pointer',
                    borderBottom: isDark ? '1px solid rgba(255,255,255,0.04)' : '1px solid #fafafa',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.04)' : '#f5f5f5')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <div>
                    <Text strong style={{ fontSize: 13 }}>{t.name}</Text>
                    {t.description && (
                      <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
                        {t.description.length > 40 ? t.description.slice(0, 40) + '...' : t.description}
                      </Text>
                    )}
                  </div>
                  <Tag color={statusColorMap[t.status]}>{statusLabelMap[t.status]}</Tag>
                </div>
              ))}
            </div>
          )}

          {results && results.notes.length > 0 && (
            <div>
              <div style={{ padding: '8px 12px', background: isDark ? '#1f2022' : '#fafafa', borderBottom: isDark ? '1px solid rgba(255,255,255,0.06)' : '1px solid #f0f0f0' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  <FileTextOutlined style={{ marginRight: 4 }} />
                  备注 ({results.notes.length})
                </Text>
              </div>
              {results.notes.map((n) => (
                <div
                  key={n._id}
                  onClick={() =>
                    handleNavigate(
                      n.taskId ? `/tasks/${n.taskId}` : `/projects/${n.projectId}`
                    )
                  }
                  style={{
                    padding: '8px 12px',
                    cursor: 'pointer',
                    borderBottom: isDark ? '1px solid rgba(255,255,255,0.04)' : '1px solid #fafafa',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.04)' : '#f5f5f5')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <div>
                    <Text style={{ fontSize: 13 }}>{n.content}</Text>
                  </div>
                  <div style={{ marginTop: 2 }}>
                    {n.projectName && (
                      <Tag style={{ fontSize: 11 }}>{n.projectName}</Tag>
                    )}
                    {n.taskId && (
                      <Tag color="cyan" style={{ fontSize: 11 }}>任务备注</Tag>
                    )}
                    {n.source !== 'user' && (
                      <Tag color="purple" style={{ fontSize: 11 }}>AI</Tag>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default GlobalSearch;
