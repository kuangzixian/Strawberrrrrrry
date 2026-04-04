import React from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { ConfigProvider, Layout, Menu, Button, Typography } from 'antd';
import {
  DashboardOutlined,
  AppstoreOutlined,
  SettingOutlined,
  LogoutOutlined,
  BulbOutlined,
  BookOutlined,
  SunOutlined,
  MoonOutlined,
} from '@ant-design/icons';
import { useIsMobile } from './hooks/useIsMobile';
import { ThemeProvider, useTheme } from './hooks/useTheme';
import { lightTheme, darkTheme } from './theme';
import GlobalSearch from './components/GlobalSearch';
import AIChat from './components/AIChat';
import Dashboard from './pages/Dashboard';
import ProjectDetail from './pages/ProjectDetail';
import TaskDetail from './pages/TaskDetail';
import Templates from './pages/Templates';
import Settings from './pages/Settings';
import Login from './pages/Login';
import Memories from './pages/Memories';
import Knowledge from './pages/Knowledge';

const { Sider, Content, Header } = Layout;
const { Text } = Typography;

const menuItems = [
  { key: '/', icon: <DashboardOutlined />, label: '仪表盘' },
  { key: '/templates', icon: <AppstoreOutlined />, label: '阶段模板' },
  { key: '/knowledge', icon: <BookOutlined />, label: '知识库' },
  { key: '/memories', icon: <BulbOutlined />, label: '记忆' },
  { key: '/settings', icon: <SettingOutlined />, label: '设置' },
];

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('token');
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

const AppLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useIsMobile();
  const { resolved, mode, setMode } = useTheme();

  const selectedKey = menuItems.find((item) => location.pathname === item.key)?.key || '/';
  const nickname = localStorage.getItem('nickname') || '';

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('nickname');
    navigate('/login');
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {!isMobile && (
        <Sider breakpoint="lg" collapsedWidth="80">
          <div style={{ height: 32, margin: 16, color: '#fff', fontSize: 18, fontWeight: 'bold', textAlign: 'center' }}>
            Strawberry PM
          </div>
          <Menu
            theme="dark"
            mode="inline"
            selectedKeys={[selectedKey]}
            items={menuItems}
            onClick={({ key }) => navigate(key)}
          />
          <div style={{ position: 'absolute', bottom: 16, left: 0, right: 0, textAlign: 'center' }}>
            <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 12 }}>{nickname}</Text>
            <br />
            <Button type="text" size="small" icon={<LogoutOutlined />} onClick={handleLogout} style={{ color: 'rgba(255,255,255,0.45)', marginTop: 4 }}>
              退出
            </Button>
          </div>
        </Sider>
      )}

      <Layout>
        <Header
          style={{
            background: resolved === 'dark' ? '#0f1011' : '#fff',
            padding: isMobile ? '0 12px' : '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: resolved === 'dark' ? '1px solid rgba(255,255,255,0.06)' : '1px solid #f0f0f0',
            height: 56,
            lineHeight: '56px',
            gap: 12,
          }}
        >
          <GlobalSearch />
          <Button
            type="text"
            size="small"
            icon={resolved === 'dark' ? <SunOutlined /> : <MoonOutlined />}
            onClick={() => setMode(resolved === 'dark' ? 'light' : 'dark')}
            title={`当前: ${mode === 'system' ? '跟随系统' : mode === 'dark' ? '暗色' : '亮色'}，点击切换`}
            style={{ flexShrink: 0 }}
          />
          {isMobile && (
            <Button type="text" size="small" icon={<LogoutOutlined />} onClick={handleLogout} style={{ flexShrink: 0 }} />
          )}
        </Header>
        <Content style={{
          margin: isMobile ? 12 : 24,
          marginBottom: isMobile ? 68 : 24,
        }}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/projects/:id" element={<ProjectDetail />} />
            <Route path="/tasks/:id" element={<TaskDetail />} />
            <Route path="/templates" element={<Templates />} />
            <Route path="/knowledge" element={<Knowledge />} />
            <Route path="/memories" element={<Memories />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </Content>
      </Layout>

      {isMobile && (
        <div
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            background: resolved === 'dark' ? '#0f1011' : '#fff',
            borderTop: resolved === 'dark' ? '1px solid rgba(255,255,255,0.06)' : '1px solid #f0f0f0',
            display: 'flex',
            justifyContent: 'space-around',
            alignItems: 'center',
            height: 56,
            zIndex: 999,
            boxShadow: resolved === 'dark' ? '0 -2px 8px rgba(0,0,0,0.3)' : '0 -2px 8px rgba(0,0,0,0.06)',
          }}
        >
          {menuItems.map((item) => (
            <div
              key={item.key}
              onClick={() => navigate(item.key)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                flex: 1,
                height: '100%',
                cursor: 'pointer',
                color: selectedKey === item.key ? '#7170ff' : (resolved === 'dark' ? '#8a8f98' : '#8c8c8c'),
                fontSize: 11,
                gap: 2,
                transition: 'color 0.2s',
              }}
            >
              <span style={{ fontSize: 20 }}>{item.icon}</span>
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      )}

      <AIChat />
    </Layout>
  );
};

const AppInner: React.FC = () => {
  const { resolved } = useTheme();
  return (
    <ConfigProvider theme={resolved === 'dark' ? darkTheme : lightTheme}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/*" element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          } />
        </Routes>
      </BrowserRouter>
    </ConfigProvider>
  );
};

const App: React.FC = () => (
  <ThemeProvider>
    <AppInner />
  </ThemeProvider>
);

export default App;
