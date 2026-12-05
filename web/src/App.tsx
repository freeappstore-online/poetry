import { useEffect, useRef, useState } from 'react';
import { ProfilePage, useDocumentTitle } from '@freeappstore/sdk/ui';
import { fas } from './fas';
import { CatalogPage } from './pages/CatalogPage';
import { LibraryPage } from './pages/LibraryPage';
import { ReaderPage } from './pages/ReaderPage';
import { TimelinePage } from './pages/TimelinePage';
import { ListeningPrefs } from './components/ListeningPrefs';
import { ReadingReview } from './components/HumanReadings';
import { refreshHumanReadings, useHumanReadings } from './lib/humanReadings';
import { PlayerBar } from './components/PlayerBar';
import { NavigateContext } from './components/navigate';
import { profileReturnPath, rememberProfileReturn, TopBar } from './components/TopBar';
import { bindMediaKeys, player } from './lib/speech';

function canonicalPath(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/';
  return path === '/listening' ? '/profile' : path;
}

function screenFor(path: string, closeProfile: () => void) {
  if (path === '/library') return <LibraryPage />;
  if (path === '/profile') return <ProfileScreen onClose={closeProfile} />;
  if (path === '/timeline') return <TimelinePage />;
  const match = path.match(/^\/read\/([^/]+)\/?$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    return <ReaderPage key={id} id={id} />;
  }
  return <CatalogPage />;
}

function ProfileScreen({ onClose }: { onClose: () => void }) {
  useDocumentTitle('Profile — Poetry');
  return (
    <>
      <TopBar onCloseProfile={onClose} />
      <main className="screen" id="content">
        <ProfilePage
          app={fas}
          appName="Poetry"
          about="Read and listen to public-domain poems. English poems play a generated reading. Listening highlights each line, and a tap on a line starts there. Saved poems and your place stay on this device."
        >
          <ListeningPrefs />
          <ReadingReview />
        </ProfilePage>
      </main>
    </>
  );
}

export default function App() {
  useEffect(() => { void fas.auth.init(); }, []);
  useHumanReadings();
  useEffect(() => {
    const refresh = () => { void refreshHumanReadings().catch(() => {}); };
    refresh(); window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => { window.removeEventListener('focus', refresh); window.clearInterval(timer); };
  }, []);
  const [path, setPath] = useState(() => {
    const next = canonicalPath(window.location.pathname);
    if ((window.location.pathname.replace(/\/+$/, '') || '/') === '/listening') {
      window.history.replaceState(null, '', '/profile');
    }
    return next;
  });
  const skipFocus = useRef(true);

  useEffect(() => {
    const sync = () => {
      const next = canonicalPath(window.location.pathname);
      if ((window.location.pathname.replace(/\/+$/, '') || '/') === '/listening') {
        window.history.replaceState(null, '', '/profile');
      }
      setPath(next);
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  useEffect(() => {
    bindMediaKeys();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') return;
      const snapshot = player.getSnapshot();
      if (!snapshot.poemId) return;
      event.preventDefault();
      if (snapshot.status === 'playing') player.pause();
      else player.resume();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (skipFocus.current) {
      skipFocus.current = false;
      return;
    }
    const heading = document.querySelector('h1');
    if (!(heading instanceof HTMLElement)) return;
    if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }, [path]);

  const navigate = (href: string) => {
    const url = new URL(href, window.location.origin);
    if (url.pathname === '/profile' && window.location.pathname !== '/profile') {
      rememberProfileReturn(window.location.pathname);
    }
    window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
    setPath(url.pathname);
  };

  return (
    <NavigateContext.Provider value={navigate}>
      <a className="skip-link" href="#content">Skip to content</a>
      <div className="app-frame">
        {screenFor(path, () => navigate(profileReturnPath()))}
        <PlayerBar />
      </div>
    </NavigateContext.Provider>
  );
}
