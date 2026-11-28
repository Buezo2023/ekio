import type { ReactNode } from 'react';
import {
  AudioLines,
  ChartNoAxesColumnIncreasing,
  Flame,
  Gem,
  Home,
  Images,
  Map,
  Settings,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { Screen } from '../types';
import { useApp } from '../context/AppContext';
import { levelFromXp } from '../lib/progress';
import { isAdmin } from '../lib/admin';
import { ROUTE_BY_ID } from '../data/book';
import { localDayKey } from '../lib/utils';
import { displayStreak } from '../lib/streak';
import { Logo, ProgressRing } from './ui';

const NAV = [
  { id: 'home' as Screen, label: 'Inicio', icon: Home },
  { id: 'map' as Screen, label: 'Ruta', icon: Map },
  { id: 'practice' as Screen, label: 'Práctica', icon: AudioLines },
  { id: 'flashcards' as Screen, label: 'Tarjetas', icon: Images },
  { id: 'progress' as Screen, label: 'Progreso', icon: ChartNoAxesColumnIncreasing },
];

export function Sidebar({
  screen,
  onNavigate,
  onSettings,
}: {
  screen: Screen;
  onNavigate: (screen: Screen) => void;
  onSettings: () => void;
}) {
  const { state } = useApp();
  const todayXp = state.daily[localDayKey()]?.xp ?? 0;
  const goal = state.profile.goal;
  const level = levelFromXp(state.xp);
  const initials = (state.profile.name || 'ekio')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <aside className="sidebar">
      <button className="sidebar__brand" onClick={() => onNavigate('home')} aria-label="Ir al inicio">
        <Logo onBlue />
      </button>

      <nav className="sidebar__nav" aria-label="Navegación principal">
        <span className="sidebar__label">Aprender</span>
        {NAV.slice(0, 2).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className={screen === item.id ? 'nav-item is-active' : 'nav-item'}
              onClick={() => onNavigate(item.id)}
              aria-current={screen === item.id ? 'page' : undefined}
            >
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>{item.label}</span>
              {screen === item.id && <span className="nav-item__dot" aria-hidden="true" />}
            </button>
          );
        })}
        <span className="sidebar__label">Entrenar</span>
        {NAV.slice(2).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className={screen === item.id ? 'nav-item is-active' : 'nav-item'}
              onClick={() => onNavigate(item.id)}
              aria-current={screen === item.id ? 'page' : undefined}
            >
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>{item.label}</span>
              {screen === item.id && <span className="nav-item__dot" aria-hidden="true" />}
            </button>
          );
        })}
        {isAdmin(state) && (
          <>
            <span className="sidebar__label">Administrar</span>
            <button
              className={screen === 'admin' ? 'nav-item is-active' : 'nav-item'}
              onClick={() => onNavigate('admin')}
              aria-current={screen === 'admin' ? 'page' : undefined}
            >
              <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>Panel admin</span>
              {screen === 'admin' && <span className="nav-item__dot" aria-hidden="true" />}
            </button>
          </>
        )}
      </nav>

      <div className="sidebar__goal">
        <ProgressRing
          value={Math.min(100, (todayXp / goal) * 100)}
          size={62}
          stroke={6}
          color="var(--wca-gold)"
          track="rgba(248,248,248,.18)"
        >
          <Zap size={16} />
        </ProgressRing>
        <div>
          <strong>Meta diaria</strong>
          <span>{todayXp} / {goal} XP</span>
        </div>
      </div>

      <div className="sidebar__stats">
        <span aria-label={`${displayStreak(state)} días de racha`}><Flame size={15} aria-hidden="true" /> {displayStreak(state)}</span>
        <span aria-label={`${state.gems} gemas`}><Gem size={15} aria-hidden="true" /> {state.gems}</span>
      </div>

      <div className="sidebar__user">
        <button className="avatar" onClick={onSettings} aria-label="Abrir ajustes">
          {initials}
        </button>
        <div>
          <strong>{state.profile.name || 'Estudiante'}</strong>
          <span>
            {isAdmin(state) ? 'Admin · ' : ''}Nivel {level.level} · {ROUTE_BY_ID[state.profile.route ?? 'core'].label}
            {state.profile.cohort ? ` · ${state.profile.cohort}` : ''}
          </span>
        </div>
        <button className="icon-btn icon-btn--sm" onClick={onSettings} aria-label="Ajustes">
          <Settings size={17} />
        </button>
      </div>
    </aside>
  );
}

export function MobileTop({ onSettings }: { onSettings: () => void }) {
  const { state } = useApp();
  return (
    <div className="mobile-top">
      <Logo compact />
      <div className="mobile-top__right">
        <span className="mini-stat" aria-label={`${displayStreak(state)} días de racha`}><Flame size={15} aria-hidden="true" /> {displayStreak(state)}</span>
        <span className="mini-stat" aria-label={`${state.gems} gemas`}><Gem size={15} aria-hidden="true" /> {state.gems}</span>
        <button className="icon-btn icon-btn--sm" onClick={onSettings} aria-label="Ajustes">
          <Settings size={17} />
        </button>
      </div>
    </div>
  );
}

export function MobileNav({ screen, onNavigate }: { screen: Screen; onNavigate: (screen: Screen) => void }) {
  return (
    <nav className="mobile-nav" aria-label="Navegación móvil">
      {NAV.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            className={screen === item.id ? 'mobile-nav__item is-active' : 'mobile-nav__item'}
            onClick={() => onNavigate(item.id)}
            aria-current={screen === item.id ? 'page' : undefined}
          >
            <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: ReactNode;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {description && <p className="page-head__desc">{description}</p>}
      </div>
      {action && <div className="page-head__action">{action}</div>}
    </header>
  );
}
