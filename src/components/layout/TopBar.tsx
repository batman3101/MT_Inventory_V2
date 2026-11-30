import { Button, Popover, Tag, message } from 'antd';
import { MenuFoldOutlined, MenuUnfoldOutlined, PoweroffOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../store';
import LanguageSwitcher from '../LanguageSwitcher';
import FactorySelector from '../FactorySelector';
import AlmusLogo from '../../../assets/images/ALMUS_SYMBOL.png';

interface TopBarProps {
  sideOpen: boolean;
  onToggleSide: () => void;
}

// The top bar, as in ALMUS WorkBoard: menu button and app name on the left; factory, language and the
// account on the right. The factory and language switches and log-out used to sit at the foot of the side menu.
const TopBar = ({ sideOpen, onToggleSide }: TopBarProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { signOut, user } = useAuthStore();
  const [messageApi, contextHolder] = message.useMessage();

  // same steps as the side menu's log-out button had
  const handleLogout = async () => {
    try {
      await signOut();
      messageApi.success(t('auth.logout'));
      navigate('/login');
    } catch {
      messageApi.error(t('auth.loginError'));
    }
  };

  const displayName = user?.full_name || user?.email || '';

  return (
    <header className="app-top">
      {contextHolder}
      <Button
        type="text"
        className="tbtn"
        icon={sideOpen ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
        title={t('layout.toggleSidebar')}
        aria-label={t('layout.toggleSidebar')}
        aria-expanded={sideOpen}
        onClick={onToggleSide}
      />
      <div className="app-brand">
        <img src={AlmusLogo} alt="" />
        <span className="ell">{t('app.title')}</span>
      </div>
      <span className="sp" />
      <FactorySelector />
      <span className="tsep" />
      <LanguageSwitcher />
      {user && (
        <Popover
          trigger="click"
          placement="bottomRight"
          arrow={false}
          content={
            <div className="user-pop">
              <div className="who">
                <b className="ell">{displayName}</b>
                <span className="mail">{user.email}</span>
                <Tag color={user.role === 'system_admin' ? 'processing' : undefined}>
                  {t(`users.roles.${user.role}`, user.role)}
                </Tag>
              </div>
              <div className="msep" />
              <Button type="text" danger block icon={<PoweroffOutlined />} onClick={handleLogout}>
                {t('auth.logout')}
              </Button>
            </div>
          }
        >
          <Button
            type="text"
            className="tbtn"
            title={displayName}
            aria-label={t('layout.account', { name: displayName })}
          >
            <span className="app-avatar" aria-hidden="true">{displayName.trim().charAt(0).toUpperCase()}</span>
          </Button>
        </Popover>
      )}
    </header>
  );
};

export default TopBar;
