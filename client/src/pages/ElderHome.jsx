import { HeartHandshake, Phone, Volume2, Waves } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Emergency from '../components/Emergency.jsx';
import House from '../components/House.jsx';
import { ErrorNotice, Loaded } from '../components/ui.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useAction, useData } from '../lib/hooks.js';
import { useSpeech } from '../lib/speech.js';

export default function ElderHome() {
  const { t, time, clock, voice } = useLanguage();
  const { me } = useAuth();
  const source = useData('/checkin', { refresh: true });
  const speak = useSpeech(voice);
  const [noVoice, setNoVoice] = useState(false);
  const checkIn = useAction(async () => {
    await api('POST', '/checkin');
    await source.reload();
  });

  return (
    <Loaded source={source}>
      {({ days, family }) => {
        const today = days.at(-1);
        const done = Boolean(today.checked_at);
        const due = clock(me.elder.checkin_by);
        const title = done ? t('elder.done') : t('elder.ask');
        const text = done
          ? t('elder.done.text', { time: time(today.checked_at) })
          : t(today.alert ? 'elder.late' : 'elder.by', { time: due });
        const coming = today.alert?.status === 'responding' && today.alert.responder_name;

        return (
          <div className="elder">
            {me.ward.flood_mode && (
              <div className="notice is-alert"><Waves size={24} aria-hidden="true" /><p>{t('elder.flood')}</p></div>
            )}
            <section className="elder-today">
              <div className="elder-house"><House state={done ? 'on' : 'waiting'} shape={me.id} /></div>
              <div className="elder-words" aria-live="polite">
                <p>{t('elder.hello', { name: me.name })}</p>
                <h1>{title}</h1>
                <p>{text}</p>
                {coming && <p><b>{t('elder.going', { name: coming })}</b></p>}
              </div>
              {!done && (
                <button type="button" className="elder-button" disabled={checkIn.busy} onClick={() => checkIn.run()}>
                  {t('elder.button')}
                </button>
              )}
              <ErrorNotice error={checkIn.error} />
              <button type="button" className="button button-text" onClick={() => setNoVoice(!speak(`${title} ${text}`))}>
                <Volume2 size={22} aria-hidden="true" />
                {t('common.listen')}
              </button>
              {noVoice && <p className="hint" role="status">{t('common.no_voice')}</p>}
            </section>

            <ul className="elder-actions">
              <li>
                <Link to="/requests/new"><HeartHandshake size={26} aria-hidden="true" />{t('elder.help')}</Link>
              </li>
              {me.elder.neighbour_name && (
                <li>
                  <a href={`tel:${me.elder.neighbour_phone}`}><Phone size={26} aria-hidden="true" />{t('elder.call_neighbour', { name: me.elder.neighbour_name })}</a>
                </li>
              )}
              {family.map((person) => (
                <li key={person.id}>
                  <a href={`tel:${person.phone}`}><Phone size={26} aria-hidden="true" />{t('common.call', { name: person.name })}</a>
                </li>
              ))}
            </ul>
            <Emergency />
          </div>
        );
      }}
    </Loaded>
  );
}
