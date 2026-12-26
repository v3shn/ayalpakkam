import { Check as Tick } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Back, Check, ErrorNotice, Field } from '../components/ui.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useAction, useData } from '../lib/hooks.js';
import { KIND_ICONS, KINDS } from '../lib/kinds.js';

export default function RequestNew() {
  const { t } = useLanguage();
  const { me } = useAuth();
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const { data: family } = useData('/family');
  const [kind, setKind] = useState(null);
  const [details, setDetails] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [elderId, setElderId] = useState(query.get('for') ?? '');

  const send = useAction(async () => {
    const { id } = await api('POST', '/requests', { kind: kind ?? undefined, details, urgent, ...(elderId && { elder_id: Number(elderId) }) });
    navigate(`/requests/${id}`, { replace: true });
  });
  const errors = send.error?.fields ?? {};

  return (
    <div className="narrow stack">
      <Back to={me.role === 'elder' ? '/home' : '/requests'} />
      <form className="form panel" noValidate onSubmit={(event) => { event.preventDefault(); send.run(); }}>
        <h1>{t('requests.new')}</h1>
        {family?.length > 0 && (
          <Field as="select" label={t('form.for')} value={elderId} onChange={(event) => setElderId(event.target.value)}>
            <option value="">{t('form.for.me')}</option>
            {family.map((elder) => <option key={elder.id} value={elder.id}>{elder.name}</option>)}
          </Field>
        )}
        <fieldset className="field">
          <legend>{t('form.kind')}</legend>
          <div className="choices">
            {KINDS.map((item) => {
              const Icon = KIND_ICONS[item];
              return (
                <label className="choice" key={item}>
                  <input type="radio" name="kind" value={item} checked={kind === item} onChange={() => setKind(item)} />
                  <Icon size={24} aria-hidden="true" />
                  <b>{t(`kind.${item}`)}</b>
                  <Tick className="tick" size={20} aria-hidden="true" />
                </label>
              );
            })}
          </div>
          {errors.kind && <span className="field-error">{t(`error.${errors.kind}`)}</span>}
        </fieldset>
        <Field as="textarea" label={t('form.details')} hint={t('form.details.hint')} maxLength={500} value={details} onChange={(event) => setDetails(event.target.value)} error={errors.details} />
        <Check checked={urgent} onChange={(event) => setUrgent(event.target.checked)} hint={t('form.urgent.hint')}>{t('form.urgent')}</Check>
        <ErrorNotice error={send.error} />
        <button type="submit" className="button button-main" disabled={send.busy}>{t('requests.new')}</button>
      </form>
    </div>
  );
}
