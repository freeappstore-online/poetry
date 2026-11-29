import { useEffect, useState, useSyncExternalStore } from 'react';
import { type NavItem, Shell } from '@freeappstore/sdk/ui';
import { fas } from './fas';
import { poemById } from './catalog';
import { CatalogPage } from './pages/CatalogPage';
import { LibraryPage } from './pages/LibraryPage';
import { ReaderPage } from './pages/ReaderPage';
import { SettingsPage } from './pages/SettingsPage';
import { PlayerBar } from './components/PlayerBar';
import { NavigateContext } from './components/navigate';
import { bindMediaKeys, player } from './lib/speech';

const NAV: NavItem[] = [
  { label: 'Poems', href: '/', title: 'Poetry' },
  { label: 'Library', href: '/library', title: 'Library — Poetry' },
  { label: 'Listening', href: '/listening', title: 'Listening — Poetry' },
];

function screenFor(path: string) {
  if (path === '/library') return <LibraryPage />;
  if (path === '/listening') return <SettingsPage />;
  const match = path.match(/^\/read\/([^/]+)\/?$/);
  if (match) return <ReaderPage id={decodeURIComponent(match[1])} />;
  return <CatalogPage />;
}

export default function App() {
  const [path, setPath] = useState(() => window.location.pathname);
  const snapshot = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  const playerOpen = Boolean(snapshot.poemId && poemById(snapshot.poemId));

  useEffect(() => {
    const sync = () => setPath(window.location.pathname);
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

  const navigate = (href: string) => {
    const url = new URL(href, window.location.origin);
    window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
    setPath(url.pathname);
  };

  return (
    <NavigateContext.Provider value={navigate}>
      <Shell app={fas} appName="Poetry" nav={NAV} onNavigate={navigate} statusBar={false}>
        <div className={playerOpen ? 'app-frame has-player' : 'app-frame'}>
          {screenFor(path)}
          <PlayerBar />
        </div>
      </Shell>
    </NavigateContext.Provider>
  );
}
