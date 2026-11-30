import { Segmented } from 'antd';
import { useTranslation } from 'react-i18next';
import { useFactoryStore, useAuthStore } from '../store';

// Factory switch in the top bar. What a click does is unchanged: a system_admin switches the active factory;
// anyone else views another factory read-only (observer mode), marked here with the warning colour.
const FactorySelector = () => {
  const { t } = useTranslation();
  const { factories, activeFactory, viewingFactory, isObserverMode, setViewingFactory, setActiveFactory } = useFactoryStore();
  const { user } = useAuthStore();
  const isSystemAdmin = user?.role === 'system_admin';

  const effectiveFactory = viewingFactory ?? activeFactory;

  const handleFactoryClick = (factoryId: string) => {
    const factory = factories.find(f => f.factory_id === factoryId);
    if (!factory) return;

    if (isSystemAdmin) {
      // system_admin directly switches active factory
      setActiveFactory(factory);
    } else {
      // Non-admin: set viewing factory (observer mode if different from active)
      setViewingFactory(factory.factory_id === activeFactory?.factory_id ? null : factory);
    }
  };

  if (factories.length === 0) return null;

  const isObserving = !isSystemAdmin && isObserverMode;

  return (
    <>
      <span className="lbl" id="factory-selector-label">{t('factory.selectFactory')}</span>
      <Segmented
        className={isObserving ? 'seg-observe' : undefined}
        aria-labelledby="factory-selector-label"
        value={effectiveFactory?.factory_id}
        onChange={(factoryId) => handleFactoryClick(String(factoryId))}
        options={factories.map((factory) => ({
          value: factory.factory_id,
          title: factory.factory_name,
          label: (
            <span className="seg-factory">
              {factory.factory_code}
              {isObserving && effectiveFactory?.factory_id === factory.factory_id && (
                <span className="observe-dot" aria-label={t('factory.observerMode')} role="img" />
              )}
            </span>
          ),
        }))}
      />
    </>
  );
};

export default FactorySelector;
