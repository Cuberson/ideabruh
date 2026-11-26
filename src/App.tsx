import { useCallback, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GeneratorView } from './components/GeneratorView';
import { Header, type AppRoute } from './components/Header';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { TooltipProvider } from './components/ui/tooltip';
import { IdeationProvider } from './context/IdeationContext';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

const BASE_PATH = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

function stripBasePath(pathname: string): string {
  if (BASE_PATH && pathname.startsWith(BASE_PATH)) {
    const stripped = pathname.slice(BASE_PATH.length);
    return stripped || '/';
  }
  return pathname || '/';
}

function withBasePath(route: AppRoute): string {
  if (!BASE_PATH) {
    return route;
  }
  return route === '/' ? `${BASE_PATH}/` : `${BASE_PATH}${route}`;
}

function resolveRouteFromPath(pathname: string): AppRoute {
  const clean = stripBasePath(pathname);
  if (clean === '/history') {
    return '/history';
  }
  if (clean === '/settings') {
    return '/settings';
  }
  return '/';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    resolveRouteFromPath(window.location.pathname),
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(resolveRouteFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute) => {
    const targetUrl = withBasePath(nextRoute);
    if (window.location.pathname !== targetUrl) {
      window.history.pushState(null, '', targetUrl);
    }
    setRoute(nextRoute);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <IdeationProvider>
          <div className="min-h-screen bg-background text-foreground flex flex-col">
            <Header currentRoute={route} onNavigate={navigate} />

            <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
              {route === '/' && (
                <GeneratorView
                  onOpenSettings={() => navigate('/settings')}
                  onOpenHistory={() => navigate('/history')}
                />
              )}
              {route === '/history' && (
                <HistoryView onGoToGenerator={() => navigate('/')} />
              )}
              {route === '/settings' && <SettingsView />}
            </main>

            <footer className="border-t border-slate-200 bg-white/70 py-4 dark:border-slate-800 dark:bg-slate-950/70">
              <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6 lg:px-8 dark:text-slate-400">
                <span>VentureForge · Structured Startup Ideation</span>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                  >
                    Generator
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/history')}
                    className="hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                  >
                    History
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/settings')}
                    className="hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                  >
                    Settings
                  </button>
                </div>
              </div>
            </footer>
          </div>
        </IdeationProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}
