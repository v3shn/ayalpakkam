import { Bell, FlaskConical, HeartHandshake, House, Languages, User, Users, Waves } from 'lucide-react';
import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useLanguage } from '../i18n/index.jsx';
import { LANGUAGES } from '../i18n/languages.js';
import { api } from '../lib/api.js';
import { startPage, useAuth } from '../lib/auth.jsx';

export function Brand({ to = '/' }) {
  const { t } = useLanguage();
  return (
    <Link className="brand" to={to}>
      <img src="/icon.svg" alt="" width="32" height="32" />
      {t('app.name')}
    </Link>
  );
}

export function LanguagePicker() {
  const { t, language, setLanguage } = useLanguage();
  const { me, refresh } = useAuth();
  const change = async (event) => {
    const next = event.target.value;
    setLanguage(next);
    if (me) {
      await api('PATCH', '/me', { language: next }).catch(() => {});
      refresh();
    }
  };
  return (
    <label className="language">
      <Languages size={20} aria-hidden="true" />
      <span className="visually-hidden">{t('common.language')}</span>
      <select value={language} onChange={change}>
        {LANGUAGES.map(({ code, name }) => <option key={code} value={code} lang={code}>{name}</option>)}
      </select>
    </label>
  );
}

function linksFor(me) {
  const flood = me.ward.flood_mode && { to: '/flood', key: 'nav.flood', icon: Waves };
  const requests = { to: '/requests', key: 'nav.requests', icon: HeartHandshake };
  const family = { to: '/family', key: 'nav.family', icon: Users };
  const profile = { to: '/profile', key: 'nav.profile', icon: User };
  const links = {
    elder: [{ to: '/home', key: 'nav.home', icon: House }, requests, profile],
    family: [family, requests, flood, profile],
    resident: [requests, family, flood, profile],
    coordinator: [
      { to: '/ward', key: 'nav.ward', icon: House }, requests,
      { to: '/flood', key: 'nav.flood', icon: Waves },
      { to: '/research', key: 'nav.research', icon: FlaskConical }, profile,
    ],
  }[me.role];
  return links.filter(Boolean);
}

export default function Shell() {
  const { t } = useLanguage();
  const { me } = useAuth();
  const { pathname } = useLocation();
  const links = linksFor(me);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="shell">
      <a className="skip" href="#content">{t('common.skip')}</a>
      <header className="topbar">
        <Brand to={startPage(me)} />
        <div className="topbar-tools">
          <LanguagePicker />
          <NavLink className="icon-button" to="/notifications" aria-label={me.unread ? `${t('nav.notifications')} (${me.unread})` : t('nav.notifications')}>
            <Bell size={22} aria-hidden="true" />
            {me.unread > 0 && <span className="count" aria-hidden="true">{me.unread > 9 ? '9+' : me.unread}</span>}
          </NavLink>
        </div>
      </header>
      <nav className="nav" aria-label={t('app.name')}>
        {links.map(({ to, key, icon: Icon }) => (
          <NavLink key={to} to={to}>
            <Icon size={22} aria-hidden="true" />
            <span>{t(key)}</span>
          </NavLink>
        ))}
      </nav>
      <main id="content" className="content" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
