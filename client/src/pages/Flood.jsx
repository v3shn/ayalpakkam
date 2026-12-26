import { Phone, Waves } from 'lucide-react';
import { useState } from 'react';
import Emergency from '../components/Emergency.jsx';
import { Confirm, ErrorNotice, Loaded, Segments } from '../components/ui.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useAction, useData } from '../lib/hooks.js';

const STATUSES = ['waiting', 'moving', 'safe'];

export default function Flood() {
  const { t, time, day } = useLanguage();
  const { me, refresh } = useAuth();
  const source = useData('/flood', { refresh: true });
  const [asking, setAsking] = useState(false);
  const lead = me.role === 'coordinator';

  const toggle = useAction(async (on) => {
    await api('PUT', '/flood', { on });
    await Promise.all([source.reload(), refresh()]);
  });
  const mark = useAction(async (id, status) => {
    await api('PATCH', `/flood/${id}`, { status });
    await source.reload();
  });

  return (
    <Loaded source={source}>
      {({ flood_mode: on, flood_since: since, helper, houses }) => (
        <div className="stack">
          <div className="page-head">
            <h1>{t('flood.title')}</h1>
            {lead && (
              <button type="button" className={`button ${on ? 'button-plain' : 'button-alert'}`} disabled={toggle.busy} onClick={() => setAsking(true)}>
                <Waves size={20} aria-hidden="true" />{t(on ? 'flood.stop' : 'flood.start')}
              </button>
            )}
          </div>
          <ErrorNotice error={toggle.error ?? mark.error} />
          {on ? (
            <div className="notice is-alert">
              <Waves size={22} aria-hidden="true" />
              <div>
                <p><b>{t('flood.on', { time: `${day(since)}, ${time(since)}` })}</b></p>
                <p>{t('flood.resident')}</p>
              </div>
            </div>
          ) : (
            <p>{t(lead ? 'flood.off.lead' : 'flood.off')}</p>
          )}
          {helper && houses.length > 0 && (
            <section className="panel">
              <div className="page-head">
                <h2>{t('flood.order')}</h2>
                {on && <b>{t('flood.progress', { safe: houses.filter((h) => h.status === 'safe').length, all: houses.length })}</b>}
              </div>
              <ol className="rows rescue">
                {houses.map((house, i) => (
                  <li key={house.id} className={house.status === 'safe' && on ? 'is-safe' : ''}>
                    <span className="rescue-place">{i + 1}</span>
                    <div className="rescue-main">
                      <p><b>{house.name}</b>{house.house_name && <span>, {house.house_name}</span>}</p>
                      <ul className="reasons">{house.reasons.map((reason) => <li key={reason} className="tag is-quiet">{t(`reason.${reason}`)}</li>)}</ul>
                      <p className="hint">{t('flood.points', { n: house.points })}</p>
                    </div>
                    <div className="rescue-actions">
                      {on && (
                        <Segments label={house.name} value={house.status} onChange={(status) => mark.run(house.id, status)} options={STATUSES.map((value) => ({ value, label: t(`flood.${value}`) }))} />
                      )}
                      <a className="button button-plain" href={`tel:${house.phone}`}><Phone size={18} aria-hidden="true" />{house.phone}</a>
                      {on && house.updated_by && <span className="hint">{t('flood.updated', { name: house.updated_by })}</span>}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <Emergency />
          {asking && (
            <Confirm danger={!on} question={t(on ? 'flood.stop.sure' : 'flood.start.sure')} yes={t(on ? 'flood.stop' : 'flood.start')} no={t('common.cancel')} onClose={() => setAsking(false)} onYes={() => { setAsking(false); toggle.run(!on); }} />
          )}
        </div>
      )}
    </Loaded>
  );
}
