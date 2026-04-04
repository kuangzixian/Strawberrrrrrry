import type { ThemeConfig } from 'antd';
import { theme } from 'antd';

const commonTokens = {
  fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif",
  borderRadius: 6,
  borderRadiusLG: 8,
  borderRadiusSM: 4,
  controlHeight: 36,
  fontSize: 14,
  colorPrimary: '#5e6ad2',
  colorLink: '#7170ff',
  colorLinkHover: '#828fff',
  colorSuccess: '#27a644',
};

export const lightTheme: ThemeConfig = {
  token: {
    ...commonTokens,
    colorBgContainer: '#ffffff',
    colorBgElevated: '#ffffff',
    colorBgLayout: '#f7f8f8',
    colorBgSpotlight: '#f3f4f5',
    colorText: '#1a1a1a',
    colorTextSecondary: '#454545',
    colorTextTertiary: '#8a8f98',
    colorTextQuaternary: '#b0b0b0',
    colorBorder: '#e6e6e6',
    colorBorderSecondary: '#f0f0f0',
    colorSplit: '#f0f0f0',
  },
  components: {
    Layout: {
      siderBg: '#1a1a2e',
      headerBg: '#ffffff',
      bodyBg: '#f7f8f8',
    },
    Menu: {
      darkItemBg: '#1a1a2e',
      darkItemSelectedBg: 'rgba(94, 106, 210, 0.2)',
      darkItemColor: '#d0d6e0',
      darkItemSelectedColor: '#ffffff',
    },
    Card: {
      borderRadiusLG: 8,
    },
  },
};

export const darkTheme: ThemeConfig = {
  algorithm: theme.darkAlgorithm,
  token: {
    ...commonTokens,
    colorBgContainer: '#191a1b',
    colorBgElevated: '#1f2022',
    colorBgLayout: '#0f1011',
    colorBgSpotlight: '#28282c',
    colorText: '#f7f8f8',
    colorTextSecondary: '#d0d6e0',
    colorTextTertiary: '#8a8f98',
    colorTextQuaternary: '#62666d',
    colorBorder: 'rgba(255,255,255,0.08)',
    colorBorderSecondary: 'rgba(255,255,255,0.05)',
    colorSplit: 'rgba(255,255,255,0.06)',
  },
  components: {
    Layout: {
      siderBg: '#0a0a0b',
      headerBg: '#0f1011',
      bodyBg: '#0f1011',
    },
    Menu: {
      darkItemBg: '#0a0a0b',
      darkItemSelectedBg: 'rgba(94, 106, 210, 0.2)',
      darkItemColor: '#8a8f98',
      darkItemSelectedColor: '#f7f8f8',
    },
    Card: {
      colorBgContainer: '#191a1b',
      borderRadiusLG: 8,
    },
    Modal: {
      contentBg: '#191a1b',
      headerBg: '#191a1b',
    },
    Table: {
      colorBgContainer: '#191a1b',
      headerBg: '#1f2022',
    },
    Input: {
      colorBgContainer: 'rgba(255,255,255,0.04)',
    },
    Select: {
      colorBgContainer: 'rgba(255,255,255,0.04)',
    },
    Popconfirm: {
      colorBgElevated: '#1f2022',
    },
  },
};
