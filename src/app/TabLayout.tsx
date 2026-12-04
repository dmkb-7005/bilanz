import { useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ChartIcon, GearIcon, MonthEndIcon, TableIcon } from '../components/icons';
import { NightRidges } from '../components/NightRidges';
import styles from './TabLayout.module.css';

/** `end: false` keeps a tab active on its subpages (e.g. /settings/password). */
const TABS = [
  { to: '/', label: 'Overview', icon: TableIcon, end: true },
  { to: '/month-end', label: 'Month-end', icon: MonthEndIcon, end: false },
  { to: '/graph', label: 'Graph', icon: ChartIcon, end: true },
  { to: '/settings', label: 'Settings', icon: GearIcon, end: false },
] as const;

/** Screens that use the full width (ARCHITECTURE §1: a wide table, the keypad beside the list and a chart need the space). */
const isWide = (path: string) => path === '/' || path === '/graph' || path === '/month-end' || path.startsWith('/month-end/');

/** Height of the bottom navigation without the safe area (64 px items + 16 px below). */
export const NAV_HEIGHT = 80;

/**
 * Tab screens share the night-ridges background and the navigation: a bottom bar on phones and tablets in
 * portrait, a left rail from 900 px wide (laptop), with the content in a centred 560 px column, or the full width
 * for Overview and Graph.
 */
export function TabLayout() {
  const { pathname } = useLocation();
  // tells the snackbar (rendered outside this layout) that the laptop rail takes the left 88 px
  useEffect(() => {
    document.documentElement.dataset.rail = '';
    return () => {
      delete document.documentElement.dataset.rail;
    };
  }, []);
  return (
    <div className={`${styles.shell} ${isWide(pathname) ? styles.shellWide : ''}`}>
      <NightRidges />
      <div className={`${styles.main} ${isWide(pathname) ? styles.mainWide : ''}`}>
        <Outlet />
      </div>
      <nav className={styles.nav} aria-label="Main">
        {TABS.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={styles.navItem}>
            <span className={styles.navIcon}><Icon /></span>
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
