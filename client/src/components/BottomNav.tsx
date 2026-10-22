import { NavLink } from 'react-router-dom';

const links = [
  { to: '/', label: 'Tänään', icon: '🏠' },
  { to: '/treeni', label: 'Treeni', icon: '🏋️' },
  { to: '/ruoka', label: 'Ruoka', icon: '🍽️' },
  { to: '/kalenteri', label: 'Kalenteri', icon: '📅' },
  { to: '/kehitys', label: 'Kehitys', icon: '📈' },
];

export function BottomNav() {
  return (
    <nav
      className="fixed inset-x-0 z-10 flex justify-center px-4"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}
    >
      <div className="flex w-full max-w-sm gap-0.5 rounded-2xl border border-white/10 bg-slate-900/90 p-1.5 shadow-2xl backdrop-blur">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === '/'}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[10px] font-medium transition ${
                isActive ? 'bg-emerald-500/15 text-emerald-400' : 'text-slate-400 hover:text-slate-200'
              }`
            }
          >
            <span className="text-base leading-none">{link.icon}</span>
            {link.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
