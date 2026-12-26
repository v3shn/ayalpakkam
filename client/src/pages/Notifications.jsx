import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Loaded } from '../components/ui.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useData } from '../lib/hooks.js';

const ALERTS = new Set(['light_off', 'elder_needs_care', 'flood_on', 'nobody_left']);

export default function Notifications() {
  const { t, ago } = useLanguage();
  const { refresh } = useAuth();
  const source = useData('/notifications');
  const loaded = Boolean(source.data);

  // Opening the page marks everything as read. The dots stay until the next visit.
  useEffect(() => {
    if (loaded) api('POST', '/notifications/read', {}).then(refresh, () => {});
  }, [loaded, refresh]);

  return (
    <div className="narrow stack">
      <h1>{t('nav.notifications')}</h1>
      <Loaded source={source}>
        {(notes) =>
          notes.length === 0 ? <p className="panel empty">{t('notes.empty')}</p> : (
            <ul className="rows panel notes">
              {notes.map((note) => {
                const values = { ...note.params, ...(note.params.request && { request: t(`kind.${note.params.request}`) }) };
                return (
                  <li key={note.id} className={`${note.read_at ? '' : 'is-new'}${ALERTS.has(note.kind) ? ' is-alert' : ''}`}>
                    <Link to={note.link ?? '/'}>
                      <span>{t(`note.${note.kind}`, values)}</span>
                      <span className="hint">{ago(note.created_at)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
      </Loaded>
    </div>
  );
}
