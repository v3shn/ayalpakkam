import { MapPin, Phone } from 'lucide-react';
import { useParams } from 'react-router-dom';
import House from '../components/House.jsx';
import { Back, ErrorNotice, Loaded } from '../components/ui.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { startPage, useAuth } from '../lib/auth.jsx';
import { useAction, useData } from '../lib/hooks.js';

const LOOK = { opened: 'is-alert', needs_care: 'is-alert', safe: 'is-lit', checked_in: 'is-lit' };

export default function Alert() {
  const { id } = useParams();
  const { t, time, clock } = useLanguage();
  const { me, refresh } = useAuth();
  const source = useData(`/alerts/${id}`, { refresh: true });
  const act = useAction(async (action, input = {}) => {
    try {
      await api('POST', `/alerts/${id}/${action}`, input);
    } finally {
      await source.reload();
      refresh();
    }
  });

  return (
    <div className="narrow stack">
      <Back to={startPage(me)} />
      <Loaded source={source}>
        {(alert) => {
          const closed = alert.status === 'closed';
          const canClose = !closed && (alert.responder_id === me.id || me.role === 'coordinator');
          const title = closed ? t(`alert.closed.${alert.outcome}`, { name: alert.elder_name }) : t('alert.off', { name: alert.elder_name });
          return (
            <>
              <article className="panel">
                <div className="family-head">
                  <div className="family-house"><House state={closed && alert.outcome !== 'needs_care' ? 'on' : 'off'} shape={alert.elder_id} /></div>
                  <div>
                    <h1>{title}</h1>
                    {alert.house_name && <p>{alert.house_name}</p>}
                    {alert.status === 'responding' && <p><b>{t('alert.responder', { name: alert.responder_name })}</b></p>}
                  </div>
                </div>
                {!closed && <p>{t('alert.intro', { time: clock(alert.checkin_by) })}</p>}
                <div className="button-row">
                  <a className="button button-plain" href={`tel:${alert.elder_phone}`}><Phone size={18} aria-hidden="true" />{t('common.call', { name: alert.elder_name })}</a>
                  <a className="button button-plain" href={`https://www.openstreetmap.org/?mlat=${alert.lat}&mlon=${alert.lng}#map=17/${alert.lat}/${alert.lng}`} target="_blank" rel="noreferrer">
                    <MapPin size={18} aria-hidden="true" />{t('requests.map')}
                  </a>
                  {alert.status === 'open' && me.id !== alert.elder_id && (
                    <button type="button" className="button button-main" disabled={act.busy} onClick={() => act.run('respond')}>{t('alert.going')}</button>
                  )}
                </div>
                <ErrorNotice error={act.error} />
                {canClose && (
                  <div className="alert-close">
                    <h2>{t('alert.after')}</h2>
                    <div className="button-row">
                      <button type="button" className="button button-main" disabled={act.busy} onClick={() => act.run('close', { outcome: 'safe' })}>{t('alert.safe')}</button>
                      <button type="button" className="button button-alert" disabled={act.busy} onClick={() => act.run('close', { outcome: 'needs_care' })}>{t('alert.care')}</button>
                    </div>
                    <p className="hint">{t('alert.care.hint')}</p>
                  </div>
                )}
                {closed && alert.outcome === 'needs_care' && <p className="notice is-alert">{t('alert.care.hint')}</p>}
              </article>
              <section className="panel">
                <h2>{t('alert.timeline')}</h2>
                <ol className="timeline">
                  {alert.events.map((event) => (
                    <li key={`${event.kind}-${event.created_at}`} className={LOOK[event.kind] ?? ''}>
                      <time dateTime={event.created_at}>{time(event.created_at)}</time>
                      <span>{t(`event.${event.kind}`, { name: event.actor_name })}</span>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          );
        }}
      </Loaded>
    </div>
  );
}
