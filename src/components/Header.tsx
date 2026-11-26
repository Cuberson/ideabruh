import { Moon, Sun } from 'lucide-react';
import { useIdeation } from '../context/IdeationContext';
import { cn } from '../lib/utils';
import { Button } from './ui/button';

export type AppRoute = '/' | '/history' | '/settings';

interface HeaderProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

const NAV_ITEMS: Array<{ route: AppRoute; label: string }> = [
  { route: '/', label: 'Generator' },
  { route: '/history', label: 'History' },
  { route: '/settings', label: 'Settings' },
];

export function Header({ currentRoute, onNavigate }: HeaderProps) {
  const { theme, toggleTheme, history } = useIdeation();

  const handleNavClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    route: AppRoute,
  ) => {
    event.preventDefault();
    onNavigate(route);
  };

  return (
    <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:gap-8 sm:px-6 sm:py-3.5 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => handleNavClick(e, '/')}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-md px-0.5 sm:text-lg dark:text-slate-50"
        >
          VentureForge
        </a>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav aria-label="Primary navigation" className="flex items-center gap-3 sm:gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = currentRoute === item.route;
            const showCount = item.route === '/history' && history.length > 0;

            return (
              <a
                key={item.route}
                href={item.route}
                onClick={(e) => handleNavClick(e, item.route)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-sm sm:text-sm',
                  isActive
                    ? 'text-slate-900 dark:text-sky-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
                )}
              >
                <span className="tabular-nums">
                  {item.label}
                  {showCount && (
                    <span className="hidden sm:inline"> ({history.length})</span>
                  )}
                </span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[13px] h-0.5 bg-slate-900 sm:-bottom-[15px] dark:bg-sky-400"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Utility Action */}
        <div className="flex items-center shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="h-8 w-8 px-0 sm:h-9 sm:w-auto sm:px-3 whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-4 w-4 text-sky-400" aria-hidden="true" />
                <span className="hidden sm:inline">Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-slate-700" aria-hidden="true" />
                <span className="hidden sm:inline">Dark Mode</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}
