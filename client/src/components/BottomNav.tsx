import { NavLink } from 'react-router-dom';

const links = [
  { to: '/', label: 'Tänään' },
  { to: '/treeni', label: 'Treeni' },
  { to: '/ruoka', label: 'Ruoka' },
  { to: '/mittaukset', label: 'Mittaukset' },
  { to: '/historia', label: 'Historia' },
];

export function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t border-slate-200 bg-white/95 backdrop-blur">
      {links.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          className={({ isActive }) =>
            `flex-1 py-2.5 text-center text-xs font-medium ${
              isActive ? 'text-emerald-600' : 'text-slate-500'
            }`
          }
          end={link.to === '/'}
        >
          {link.label}
        </NavLink>
      ))}
    </nav>
  );
}
