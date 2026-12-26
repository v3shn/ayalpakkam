import { HeartHandshake, Phone, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Fortnight from '../components/Fortnight.jsx';
import House from '../components/House.jsx';
import { ErrorNotice, Field, Loaded } from '../components/ui.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useAction, useData } from '../lib/hooks.js';

const RELATIONS = ['son', 'daughter', 'spouse', 'sibling', 'grandchild', 'other'];

function AddElder({ onAdded }) {
  const { t } = useLanguage();
  const [code, setCode] = useState('');
  const [relation, setRelation] = useState('son');
  const add = useAction(async () => {
    await api('POST', '/family', { code, relation });
    setCode('');
    await onAdded();
  });
  return (
    <form className="form panel" noValidate onSubmit={(event) => { event.preventDefault(); add.run(); }}>
      <h2>{t('family.add')}</h2>
      <ErrorNotice error={add.error} />
      <div className="field-pair">
        <Field label={t('family.code')} hint={t('family.code.hint')} className="input code-input" autoCapitalize="characters" autoComplete="off" spellCheck="false" maxLength={8} value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} error={add.error?.fields.code} />
        <Field as="select" label={t('relation.i_am')} value={relation} onChange={(event) => setRelation(event.target.value)}>
          {RELATIONS.map((item) => <option key={item} value={item}>{t(`relation.${item}`)}</option>)}
        </Field>
      </div>
      <div><button type="submit" className="button button-main" disabled={add.busy}><Plus size={20} aria-hidden="true" />{t('family.add')}</button></div>
    </form>
  );
}

function Elder({ elder, onRemove }) {
  const { t, time, clock } = useLanguage();
  const today = elder.days.at(-1);
  const { alert } = today;
  const state = today.checked_at ? 'on' : alert ? 'off' : 'waiting';
  const detail = today.checked_at ? time(today.checked_at) : clock(elder.checkin_by);
  return (
    <article className="panel">
      <div className="family-head">
        <div className="family-house"><House state={state} shape={elder.id} /></div>
        <div>
          <h2>{elder.name}</h2>
          <p><b className={state === 'off' ? 'is-alert-text' : ''}>{t(`family.today.${state}`)}</b></p>
          <p className="hint">{t(`family.today.${state}.text`, { time: detail })}</p>
          {state === 'off' && alert.responder_name && (
            <p>{t(alert.status === 'closed' ? 'family.today.visited' : 'family.today.going', { name: alert.responder_name })}</p>
          )}
        </div>
      </div>
      <div className="button-row">
        {state === 'off' && <Link className="button button-alert" to={`/alerts/${alert.id}`}>{t('family.open_alert')}</Link>}
        <a className="button button-plain" href={`tel:${elder.phone}`}><Phone size={18} aria-hidden="true" />{t('common.call', { name: elder.name })}</a>
        <Link className="button button-plain" to={`/requests/new?for=${elder.id}`}><HeartHandshake size={18} aria-hidden="true" />{t('family.ask')}</Link>
      </div>
      <h3>{t('family.last')}</h3>
      <Fortnight days={elder.days} />
      <button type="button" className="button button-text" onClick={onRemove}>{t('family.remove')}</button>
    </article>
  );
}

export default function Family() {
  const { t } = useLanguage();
  const source = useData('/family', { refresh: true });
  const remove = async (id) => {
    await api('DELETE', `/family/${id}`).catch(() => {});
    source.reload();
  };
  return (
    <div className="stack">
      <h1>{t('family.title')}</h1>
      <Loaded source={source}>
        {(elders) => (
          <>
            {elders.length === 0 && <p>{t('family.empty')}</p>}
            <div className="family-grid">{elders.map((elder) => <Elder key={elder.id} elder={elder} onRemove={() => remove(elder.id)} />)}</div>
            <AddElder onAdded={source.reload} />
          </>
        )}
      </Loaded>
    </div>
  );
}
