import type { ReactNode } from 'react';
import { AppLink } from './Link';
import { ClearIcon, LibraryIcon, ListeningIcon, PersonIcon, TimelineIcon } from './icons';

const RETURN_KEY = 'poetry-profile-return';

export function rememberProfileReturn(path: string) {
  try {
    sessionStorage.setItem(RETURN_KEY, path);
  } catch {
    // Private mode can block storage. Close profile still goes home.
  }
}

export function profileReturnPath(): string {
  try {
    const stored = sessionStorage.getItem(RETURN_KEY);
    if (stored && stored !== '/profile') return stored;
  } catch {
    // Fall through to home.
  }
  return '/';
}

export function TopBar({
  title,
  subtitle,
  lang,
  actions,
  onCloseProfile,
}: {
  title?: string;
  subtitle?: string;
  lang?: string;
  actions?: ReactNode;
  onCloseProfile?: () => void;
}) {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const onProfile = path === '/profile';

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-lead">
          <AppLink href="/" className="wordmark" aria-current={path === '/' ? 'page' : undefined}>
            Poetry
          </AppLink>
          {title ? (
            <div className="topbar-title" lang={lang}>
              <h1>{title}</h1>
              {subtitle ? <p>{subtitle}</p> : null}
            </div>
          ) : null}
        </div>
        {actions ? <div className="topbar-actions">{actions}</div> : null}
        <nav className="topbar-nav" aria-label="Sections">
          <AppLink
            href="/timeline"
            className="tap"
            aria-label="Timeline"
            aria-current={path === '/timeline' ? 'page' : undefined}
          >
            <TimelineIcon />
          </AppLink>
          <AppLink
            href="/library"
            className="tap"
            aria-label="Library"
            aria-current={path === '/library' ? 'page' : undefined}
          >
            <LibraryIcon />
          </AppLink>
          <AppLink
            href="/listening"
            className="tap"
            aria-label="Listening"
            aria-current={path === '/listening' ? 'page' : undefined}
          >
            <ListeningIcon />
          </AppLink>
          {onProfile ? (
            <button type="button" className="tap" aria-label="Close profile" onClick={onCloseProfile}>
              <ClearIcon />
            </button>
          ) : (
            <AppLink href="/profile" className="tap" aria-label="Profile">
              <PersonIcon />
            </AppLink>
          )}
        </nav>
      </div>
    </header>
  );
}
