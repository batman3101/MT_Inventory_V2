import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import { ObserverModeIndicator } from '../ObserverModeIndicator';

// The frame of every signed-in page, after ALMUS WorkBoard: a top bar, the left menu, and one work surface
// on a grey ground. Only the page scrolls; the top bar and the menu stay put. PC widths (1280px and up) only.
const MainLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useTranslation();
  const [sideOpen, setSideOpen] = useState(true);

  return (
    <div className="app">
      <TopBar sideOpen={sideOpen} onToggleSide={() => setSideOpen((open) => !open)} />
      <div className="app-shell">
        <Sidebar open={sideOpen} />
        <main className="app-main" aria-label={t('common.mainContent')}>
          <div className="app-surface">
            <div className="app-page">
              <ObserverModeIndicator />
              {children}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default MainLayout;
