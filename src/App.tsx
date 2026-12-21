import {
  lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from 'react';
import { faInstagram } from '@fortawesome/free-brands-svg-icons/faInstagram';
import { faYoutube } from '@fortawesome/free-brands-svg-icons/faYoutube';
import FaIcon from './FaIcon';
import { CreatorHeader, SiteHeader } from './SiteHeader';
import { GalleryFilters, VideoGrid } from './VideoGrid';
import { data, postingCreators, videoCreators } from './catalog';
import type { Video } from './types';

const About = lazy(() => import('./About').then((m) => ({ default: m.About })));
const Creators = lazy(() => import('./Creators').then((m) => ({ default: m.Creators })));
const VideoModal = lazy(() => import('./VideoModal').then((m) => ({ default: m.VideoModal })));

const socialLinks = [
  { name: 'Instagram', url: 'https://www.instagram.com/_quence_art', icon: faInstagram },
  { name: 'YouTube', url: 'https://youtube.com/@quence', icon: faYoutube },
];

type Route = { page: 'gallery' | 'creators' | 'about' } | { page: 'creator'; creator: string };

function currentRoute(): Route {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/');
  if (parts[0] === 'about') return { page: 'about' };
  if (parts[0] !== 'creators') return { page: 'gallery' };
  if (!parts[1]) return { page: 'creators' };
  try {
    const creator = decodeURIComponent(parts.slice(1).join('/'));
    return data.videos.some((video) => videoCreators(video).includes(creator)) ? { page: 'creator', creator } : { page: 'creators' };
  } catch {
    return { page: 'creators' };
  }
}

function ViewNav({ page }: { page: 'gallery' | 'creators' | 'about' }) {
  const navRef = useRef<HTMLElement>(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0, page, animate: false });
  useLayoutEffect(() => {
    const updateIndicator = () => {
      const nav = navRef.current;
      const active = nav?.querySelector<HTMLAnchorElement>('[aria-current="page"]');
      if (!nav || !active) return;
      const navRect = nav.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      setIndicator((prev) => ({
        left: activeRect.left - navRect.left,
        width: activeRect.width,
        page,
        animate: prev.page !== page,
      }));
    };
    updateIndicator();
    window.addEventListener('resize', updateIndicator);
    return () => {
      window.removeEventListener('resize', updateIndicator);
    };
  }, [page]);

  return (
    <nav ref={navRef} className="view-nav" aria-label="Portfolio sections">
      <span
        className="view-nav-indicator"
        aria-hidden="true"
        style={{
          transform: `translateX(${String(indicator.left)}px)`,
          width: indicator.width,
          transition: indicator.animate ? undefined : 'none',
        }}
      />
      <a href="#/" className={page === 'gallery' ? 'active' : ''} aria-current={page === 'gallery' ? 'page' : undefined}>Gallery</a>
      <a href="#/creators" className={page === 'creators' ? 'active' : ''} aria-current={page === 'creators' ? 'page' : undefined}>Creators</a>
      <a href="#/about" className={page === 'about' ? 'active' : ''} aria-current={page === 'about' ? 'page' : undefined}>About</a>
    </nav>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer-socials">
        {socialLinks.map(({ name, url, icon }) => (
          <a key={name} href={url} target="_blank" rel="noreferrer" aria-label={name}>
            <FaIcon icon={icon} />
          </a>
        ))}
      </div>
      <span className="site-footer-copyright">© 2026 by Spencer Vilicic</span>
    </footer>
  );
}

export default function App() {
  const [route, setRoute] = useState<Route>(currentRoute);
  const routeCreator = route.page === 'creator' ? route.creator : null;
  const [filters, setFilters] = useState({ creator: 'all', role: 'all', sort: 'newest' });
  const { creator, role, sort } = filters;
  const [selected, setSelected] = useState<Video | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeModal = useCallback(() => {
    setSelected(null);
    requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  }, []);
  useEffect(() => {
    const updateRoute = () => {
      setRoute(currentRoute());
    };
    updateRoute();
    window.addEventListener('hashchange', updateRoute);
    return () => {
      window.removeEventListener('hashchange', updateRoute);
    };
  }, []);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [route.page, routeCreator]);
  const videos = useMemo(
    () => data.videos
      .filter((video) => (
        (route.page === 'creator' ? videoCreators(video).includes(route.creator)
          : creator === 'all' || postingCreators(video).includes(creator))
        && (role === 'all' || video.roles.includes(role))
      ))
      .sort((a, b) => (sort === 'views' ? (b.views ?? 0) - (a.views ?? 0) : (b.publishDate ?? '').localeCompare(a.publishDate ?? ''))),
    [creator, role, route, sort],
  );

  return (
    <main>
      {route.page === 'creator' ? (
        <CreatorHeader creator={route.creator} videos={videos} />
      ) : (
        <>
          <SiteHeader />
          <ViewNav page={route.page} />
        </>
      )}
      {route.page === 'about' ? (
        <Suspense fallback={null}><About /></Suspense>
      ) : route.page === 'creators' ? (
        <Suspense fallback={null}><Creators /></Suspense>
      ) : (
        <>
          <GalleryFilters filters={filters} onChange={setFilters}
            count={videos.length} onCreatorPage={route.page === 'creator'} />
          <VideoGrid videos={videos} onOpen={(video, trigger) => {
            triggerRef.current = trigger;
            setSelected(video);
          }} />
        </>
      )}
      {selected && (
        <Suspense fallback={null}>
          <VideoModal video={selected} close={closeModal} pageCreator={routeCreator} />
        </Suspense>
      )}
      <Footer />
    </main>
  );
}
