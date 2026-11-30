import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Menu } from 'antd';
import {
  DashboardOutlined,
  InboxOutlined,
  AppstoreOutlined,
  LoginOutlined,
  LogoutOutlined,
  TeamOutlined,
  UserOutlined,
  BarChartOutlined,
} from '@ant-design/icons';
import ThemeSwitcher from '../ThemeSwitcher';

interface SidebarProps {
  open: boolean;
}

// The left menu, as in ALMUS WorkBoard. Items and their order are unchanged; the factory and language
// switches and log-out moved to the top bar, and the light/dark choice sits at the foot.
const Sidebar = ({ open }: SidebarProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const menuItems = [
    { key: '/', icon: <DashboardOutlined />, label: t('nav.dashboard') },
    { key: '/inventory', icon: <InboxOutlined />, label: t('nav.inventory') },
    { key: '/parts', icon: <AppstoreOutlined />, label: t('nav.parts') },
    { key: '/inbound', icon: <LoginOutlined />, label: t('nav.inbound') },
    { key: '/outbound', icon: <LogoutOutlined />, label: t('nav.outbound') },
    { key: '/suppliers', icon: <TeamOutlined />, label: t('nav.suppliers') },
    { key: '/users', icon: <UserOutlined />, label: t('nav.users') },
    { key: '/analytics', icon: <BarChartOutlined />, label: t('nav.analytics') },
  ];

  return (
    <nav className={open ? 'app-side' : 'app-side closed'} aria-label={t('nav.mainMenu')} aria-hidden={!open}>
      {/* The menu scrolls on its own so the footer stays in view on a short window. */}
      <div className="scroll">
        <Menu
          mode="inline"
          inlineIndent={10}
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />
      </div>
      <div className="app-sidefoot">
        <ThemeSwitcher />
      </div>
    </nav>
  );
};

export default Sidebar;
