import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider, Outlet, useLocation } from 'react-router-dom';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/jetbrains-mono';
import { MotionRoot } from '@youpload/shared/client/components/ui/MotionRoot';
import { ErrorBoundary } from '@youpload/shared/client/components/ErrorBoundary';
import App from './App';
import { RouterErrorBoundary } from '@youpload/shared/client/components/RouterErrorBoundary';
import '@youpload/shared/client/index.css';

function RouteScrollReset() {
  const { pathname, hash } = useLocation();

  React.useLayoutEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
}

const router = createBrowserRouter([
  {
    errorElement: <RouterErrorBoundary />,
    hydrateFallbackElement: <></>,
    element: (
      <>
        <RouteScrollReset />
        <Outlet />
      </>
    ),
    children: [
      {
        path: '/',
        element: <App />,
        children: [
          { index: true, element: null },
          { path: 'connect', lazy: async () => { const { ConnectPage } = await import('./components/Connect/ConnectPage'); return { Component: ConnectPage }; } },
          { path: 'menu', lazy: async () => { const { MenuPage } = await import('./components/Menu'); return { Component: MenuPage }; } },
          { path: 'upload', lazy: async () => { const { BulkUpload } = await import('./components/Upload/BulkUpload'); return { Component: BulkUpload }; } },
          { path: 'settings', lazy: async () => { const { SettingsPage } = await import('./components/Settings/SettingsPage'); return { Component: SettingsPage }; } },
          { path: 'help', lazy: async () => { const { HelpPage } = await import('./components/HelpPage'); return { Component: HelpPage }; } },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <MotionRoot>
        <RouterProvider router={router} />
      </MotionRoot>
    </ErrorBoundary>
  </React.StrictMode>
);
