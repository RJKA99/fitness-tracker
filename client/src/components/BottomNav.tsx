import { NavLink, useLocation } from 'react-router-dom';
import { getActiveWorkout } from '../utils/activeWorkout';

const links = [
  { to: '/', label: 'Tänään', icon: '🏠' },
  { to: '/treeni', label: 'Treeni', icon: '🏋️' },
  { to: '/ruoka', label: 'Ruoka', icon: '🍽️' },
  { to: '/kalenteri', label: 'Kalenteri', icon: '📅' },
  { to: '/kehitys', label: 'Kehitys', icon: '📈' },
];

export function BottomNav() {
  const { pathname } = useLocation();
  // Re-read on every render (each page renders its own nav), so the link
  // follows the workout as soon as one is started or finished.
  const active = getActiveWorkout();
  return (
    <nav
      className="fixed inset-x-0 z-10 flex justify-center px-4"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}
    >
      <div className="flex w-full max-w-sm gap-0.5 rounded-2xl border border-sand-200 bg-white/90 p-1.5 shadow-2xl backdrop-blur">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to === '/treeni' && active ? `/treeni/${active.id}` : link.to}
            end={link.to === '/'}
            className={({ isActive: matched }) => {
              // The Treeni tab may point at /treeni/:id, so match the whole section.
              const isActive =
                link.to === '/treeni' ? pathname.startsWith('/treeni') || pathname.startsWith('/ohjelma') : matched;
              return `flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[10px] font-medium transition ${
                isActive ? 'bg-forest-100 text-forest-700' : 'text-ink-muted hover:text-ink'
              }`;
            }}
          >
            <span className="text-base leading-none">{link.icon}</span>
            {link.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
