import { Segmented } from 'antd';
import { useTranslation } from 'react-i18next';

// Language switch in the top bar (it used to be two flag buttons at the foot of the side menu).
// The choice is still saved under localStorage "language", which i18n/config.ts reads at start.
const LanguageSwitcher = () => {
  const { i18n, t } = useTranslation();

  const changeLanguage = (lng: string) => {
    i18n.changeLanguage(lng);
    localStorage.setItem('language', lng);
  };

  return (
    <Segmented
      aria-label={t('language.selectLanguage')}
      title={t('language.selectLanguage')}
      value={i18n.language?.startsWith('vi') ? 'vi' : 'ko'}
      onChange={(lng) => changeLanguage(String(lng))}
      options={[
        { value: 'ko', label: 'KO', title: t('language.korean') },
        { value: 'vi', label: 'VI', title: t('language.vietnamese') },
      ]}
    />
  );
};

export default LanguageSwitcher;
