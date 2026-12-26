import { Check, MapPin, Phone, ShieldCheck, Star } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import StatusTag from '../components/StatusTag.jsx';
import { Back, Confirm, ErrorNotice, Loaded } from '../components/ui.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useAction, useData } from '../lib/hooks.js';
import { KIND_ICONS } from '../lib/kinds.js';

const STAGES = ['open', 'accepted', 'on_the_way', 'done'];

function Progress({ status }) {
  const { t } = useLanguage();
  const at = STAGES.indexOf(status);
  if (at < 0) return null;
  return (
    <ol className="progress">
      {STAGES.map((stage, i) => (
        <li key={stage} className={i <= at ? 'is-past' : ''} aria-current={i === at ? 'step' : undefined}>
          <i aria-hidden="true">{i < at || status === 'done' ? <Check size={14} strokeWidth={3} /> : null}</i>
          {t(`status.${stage}`)}
        </li>
      ))}
    </ol>
  );
}

function Person({ title, name, phone, house, place }) {
  const { t } = useLanguage();
  return (
    <div className="person">
      <div>
        <p className="hint">{title}</p>
        <p><b>{name}</b></p>
        {house && <p>{house}</p>}
      </div>
      <div className="button-row">
        <a className="button button-plain" href={`tel:${phone}`}><Phone size={18} aria-hidden="true" />{phone}</a>
        {place && (
          <a className="button button-plain" href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=17/${place.lat}/${place.lng}`} target="_blank" rel="noreferrer">
            <MapPin size={18} aria-hidden="true" />{t('requests.map')}
          </a>
        )}
      </div>
    </div>
  );
}

function Rating({ onRate, busy }) {
  const { t } = useLanguage();
  const [hover, setHover] = useState(0);
  return (
    <div className="rating" role="group" aria-label={t('request.rate')}>
      <h2>{t('request.rate')}</h2>
      <div onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className="icon-button" disabled={busy} aria-label={t('request.rate.value', { n })} onMouseEnter={() => setHover(n)} onFocus={() => setHover(n)} onClick={() => onRate(n)}>
            <Star size={28} fill={n <= hover ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}

function Offers({ offers }) {
  const { t } = useLanguage();
  const scored = offers.filter((offer) => offer.parts.km !== undefined);
  if (!scored.length) return null;
  const percent = (value) => Math.round(value * 100);
  return (
    <section className="panel">
      <h2>{t('ward.offers')}</h2>
      <p className="hint">{t('ward.offers.text')}</p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">{t('ward.offers.name')}</th>
              <th scope="col" className="number">{t('ward.offers.score')}</th>
              <th scope="col" className="number">{t('ward.offers.distance')}</th>
              <th scope="col">{t('ward.offers.skill')}</th>
              <th scope="col" className="number">{t('ward.offers.trust')}</th>
              <th scope="col">{t('ward.offers.answer')}</th>
            </tr>
          </thead>
          <tbody>
            {scored.map((offer) => (
              <tr key={offer.name}>
                <th scope="row">{offer.name}</th>
                <td className="number">{percent(offer.score)}</td>
                <td className="number">{offer.parts.km.toFixed(1)} km</td>
                <td>{offer.parts.skill ? t('common.yes') : t('common.no')}</td>
                <td className="number">{percent(offer.parts.trust)}</td>
                <td>{t(`ward.answer.${offer.response}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function RequestPage() {
  const { id } = useParams();
  const { t, ago } = useLanguage();
  const { refresh } = useAuth();
  const source = useData(`/requests/${id}`, { refresh: true });
  const [asking, setAsking] = useState(false);
  const act = useAction(async (action, input = {}) => {
    try {
      await api('POST', `/requests/${id}/${action}`, input);
    } finally {
      await source.reload();
      refresh();
    }
  });

  return (
    <div className="narrow stack">
      <Back to="/requests" />
      <Loaded source={source}>
        {(request) => {
          const Icon = KIND_ICONS[request.kind];
          const open = request.status === 'open';
          const active = ['accepted', 'on_the_way'].includes(request.status);
          const button = (action, look = 'button-main') => (
            <button type="button" className={`button ${look}`} disabled={act.busy} onClick={() => act.run(action)}>{t(`request.${action}`)}</button>
          );
          return (
            <>
              <article className="panel">
                <div className="request-head">
                  <span className={`request-icon${request.urgent && open ? ' is-alert' : ''}`}><Icon size={26} aria-hidden="true" /></span>
                  <div>
                    <h1>{t(`kind.${request.kind}`)}</h1>
                    <p className="request-meta">
                      <span>{ago(request.created_at)}</span>
                      {!request.mine && request.distance_km != null && <span>{t('requests.distance', { km: request.distance_km })}</span>}
                      {request.created_by_name && <span>{t('request.asked_by', { name: request.created_by_name })}</span>}
                    </p>
                  </div>
                  {request.urgent && open && <span className="tag is-alert">{t('requests.urgent')}</span>}
                  {request.status === 'cancelled' && <StatusTag status="cancelled" />}
                </div>
                <p className="request-text">{request.details}</p>
                <Progress status={request.status} />
                {request.mine && open && <p>{t('request.waiting')}</p>}
                {request.exact && !request.mine && (
                  <Person title={t('request.asker')} name={request.requester_name} phone={request.requester_phone} house={request.house_name} place={request} />
                )}
                {request.volunteer_name && !request.helping && (
                  <Person title={t(request.mine ? 'request.helper' : 'role.volunteer')} name={request.volunteer_name} phone={request.volunteer_phone} />
                )}
                <ErrorNotice error={act.error} />
                {request.needs_verification && <p className="notice"><ShieldCheck size={20} aria-hidden="true" />{t('request.verify')}</p>}
                <div className="button-row">
                  {request.can_accept && button('accept')}
                  {request.can_accept && request.offered_to_me && button('decline', 'button-plain')}
                  {request.helping && request.status === 'accepted' && button('start')}
                  {request.helping && active && button('finish', request.status === 'on_the_way' ? 'button-main' : 'button-plain')}
                  {request.helping && active && button('release', 'button-text')}
                  {request.mine && (open || active) && (
                    <button type="button" className="button button-text is-alert" onClick={() => setAsking(true)}>{t('request.cancel')}</button>
                  )}
                </div>
                {request.mine && request.status === 'done' && (
                  request.rating ? <p>{t('request.rated', { n: request.rating })}</p> : <Rating busy={act.busy} onRate={(rating) => act.run('rate', { rating })} />
                )}
              </article>
              {request.offers?.length > 0 && <Offers offers={request.offers} />}
              {asking && (
                <Confirm danger question={t('request.cancel.sure')} yes={t('request.cancel')} no={t('request.keep')} onClose={() => setAsking(false)} onYes={() => { setAsking(false); act.run('cancel'); }} />
              )}
            </>
          );
        }}
      </Loaded>
    </div>
  );
}
