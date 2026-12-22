import '@fontsource/shippori-mincho-b1/latin-500.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyStoredTheme, ThemeProvider } from './hooks/useTheme';
import { loadFonts } from './lib/fonts';
import { SettingsProvider } from './state/SettingsProvider';
import { ToastProvider } from './state/ToastProvider';
import { UiStateProvider } from './state/UiStateProvider';
import './styles/index.css';

applyStoredTheme();
loadFonts();

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

createRoot(container).render(
  <StrictMode>
    <ThemeProvider>
      <ToastProvider>
        <UiStateProvider>
          <SettingsProvider>
            <App />
          </SettingsProvider>
        </UiStateProvider>
      </ToastProvider>
    </ThemeProvider>
  </StrictMode>,
);
