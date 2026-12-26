import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import HomeFacts from '../components/HomeFacts.jsx';
import House from '../components/House.jsx';
import Saved, { useSaved } from '../components/Saved.jsx';
import { ErrorNotice, Field, Loaded } from '../components/ui.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useAction, useData } from '../lib/hooks.js';

const stateOf = (elder) => {
  if (elder.checked_at || elder.alert_outcome === 'safe') return 'on';
  return elder.alert_id ? 'off' : 'waiting';
};

function useStateText() {
  const { t, time, clock } = useLanguage();
  return (elder) => {
    if (elder.checked_at) return t('ward.state.on', { time: time(elder.checked_at) });
    if (elder.alert_status === 'closed') return t('ward.state.visited', { name: elder.responder_name });
    if (elder.alert_status === 'responding') return t('ward.state.going', { name: elder.responder_name });
    return t(elder.alert_id ? 'ward.state.off' : 'ward.state.waiting', { time: clock(elder.checkin_by) });
  };
}

function ElderDetails({ elder, residents, onSaved }) {
  const { t } = useLanguage();
  const { mobility, checkin_by, lives_alone, low_lying, upper_floor, medical_device, neighbour_id } = elder;
  const [facts, setFacts] = useState({ mobility, checkin_by, lives_alone, low_lying, upper_floor, medical_device, neighbour_id });
  const [saved, showSaved] = useSaved();
  const save = useAction(async () => {
    await api('PATCH', `/ward/elders/${elder.id}`, facts);
    await onSaved();
    showSaved();
  });
  const change = (values) => setFacts((old) => ({ ...old, ...values }));
  return (
    <form className="form panel" onSubmit={(event) => { event.preventDefault(); save.run(); }}>
      <div>
        <h2>{t('ward.elder', { name: elder.name })}</h2>
        <p className="request-meta">
          {elder.house_name && <span>{elder.house_name}</span>}
          <span>{t('ward.age', { n: new Date().getFullYear() - elder.birth_year })}</span>
          <a href={`tel:${elder.phone}`}>{elder.phone}</a>
          <span>{t('ward.family_count', { n: elder.family_count })}</span>
        </p>
      </div>
      <Field as="select" label={t('ward.neighbour')} value={facts.neighbour_id ?? ''} onChange={(event) => change({ neighbour_id: event.target.value ? Number(event.target.value) : null })}>
        <option value="">{t('ward.neighbour.none')}</option>
        {residents.map((person) => <option key={person.id} value={person.id}>{person.name}{person.house_name ? `, ${person.house_name}` : ''}</option>)}
      </Field>
      <HomeFacts own={false} value={facts} onChange={change} />
      <ErrorNotice error={save.error} />
      <div className="button-row">
        <button type="submit" className="button button-main" disabled={save.busy}>{t('common.save')}</button>
        <Saved shown={saved} />
      </div>
    </form>
  );
}

function Volunteers({ volunteers, onChange }) {
  const { t } = useLanguage();
  const verify = useAction(async (id, verified) => {
    await api('PATCH', `/ward/volunteers/${id}`, { verified });
    await onChange();
  });
  return (
    <section className="panel">
      <h2>{t('ward.volunteers')}</h2>
      <p className="hint">{t('ward.volunteers.text')}</p>
      <ErrorNotice error={verify.error} />
      {volunteers.length === 0 && <p>{t('ward.volunteers.none')}</p>}
      <ul className="rows">
        {volunteers.map((person) => (
          <li key={person.id} className="volunteer">
            <div>
              <p>
                <b>{person.name}</b>{' '}
                {person.verified && <span className="tag"><ShieldCheck size={16} aria-hidden="true" />{t('ward.verified')}</span>}{' '}
                {!person.available && <span className="tag is-quiet">{t('ward.away')}</span>}
              </p>
              <p className="request-meta">
                {person.skills.length > 0 && <span>{person.skills.map((skill) => t(`kind.${skill}`)).join(', ')}</span>}
                <span>{t('ward.finished', { done: person.completed, all: person.commitments })}</span>
              </p>
            </div>
            <button type="button" className={`button ${person.verified ? 'button-text' : 'button-main'}`} disabled={verify.busy} onClick={() => verify.run(person.id, !person.verified)}>
              {t(person.verified ? 'ward.unverify' : 'ward.verify')}
              <span className="visually-hidden"> {person.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Board({ ward, reload }) {
  const { t, day } = useLanguage();
  const stateText = useStateText();
  const [chosen, setChosen] = useState(null);
  const { elders, volunteers, requests, residents } = ward;
  const count = (state) => elders.filter((elder) => stateOf(elder) === state).length;
  const off = elders.filter((elder) => stateOf(elder) === 'off');
  const picked = elders.find((elder) => elder.id === chosen);

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t('ward.title')}</h1>
        <p>{day(`${ward.day}T12:00:00+05:30`)}</p>
      </div>
      <section className="panel board">
        <p><b>{t('ward.summary', { on: count('on'), waiting: count('waiting'), off: count('off') })}</b></p>
        <ul className="lane-board">
          {elders.map((elder) => {
            const state = stateOf(elder);
            return (
              <li key={elder.id}>
                <button type="button" aria-pressed={chosen === elder.id} onClick={() => setChosen(chosen === elder.id ? null : elder.id)}>
                  <House state={state} shape={elder.id} />
                  <b>{elder.name}</b>
                  <span className={state === 'off' ? 'is-alert-text' : 'hint'}>{stateText(elder)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {!picked && <p className="hint">{t('ward.elder.pick')}</p>}
      </section>
      {picked && <ElderDetails key={picked.id} elder={picked} residents={residents} onSaved={reload} />}

      <div className="ward-columns">
        <section className="panel">
          <h2>{t('ward.off')}</h2>
          {off.length === 0 ? <p>{t('ward.off.none')}</p> : (
            <ul className="rows">
              {off.map((elder) => (
                <li key={elder.id} className="follower">
                  <span><b>{elder.name}</b><br /><span className="hint">{stateText(elder)}</span></span>
                  <Link className="button button-alert" to={`/alerts/${elder.alert_id}`}>{t('family.open_alert')}</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel">
          <h2>{t('ward.requests')}</h2>
          <dl className="numbers">
            {['open', 'active', 'done'].map((key) => <div key={key}><dt>{t(`ward.requests.${key}`)}</dt><dd>{requests[key]}</dd></div>)}
            {requests.median_accept_minutes != null && (
              <div><dt>{t('ward.requests.median')}</dt><dd>{t('ward.minutes', { n: Math.round(requests.median_accept_minutes) })}</dd></div>
            )}
          </dl>
        </section>
      </div>
      <Volunteers volunteers={volunteers} onChange={reload} />
    </div>
  );
}

export default function Ward() {
  const source = useData('/ward', { refresh: true });
  return <Loaded source={source}>{(ward) => <Board ward={ward} reload={source.reload} />}</Loaded>;
}
