import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import PublicPage from '../components/PublicPage.jsx';
import { ErrorNotice, Field } from '../components/ui.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useAction, useData } from '../lib/hooks.js';

const ROLE_TEXT = { elder: 'auth.role.elder', family: 'auth.role.family', volunteer: 'role.volunteer', coordinator: 'role.coordinator' };

export default function Login() {
  const { t } = useLanguage();
  const { refresh } = useAuth();
  const { state } = useLocation();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const { data: samples } = useData('/demo');
  const login = useAction(async (details) => {
    await api('POST', '/login', details);
    await refresh();
  });

  const submit = (event) => {
    event.preventDefault();
    login.run({ phone: phone.replace(/\D/g, ''), password });
  };

  return (
    <PublicPage>
      <form className="form panel" onSubmit={submit} noValidate>
        <h1>{t('auth.login')}</h1>
        {state?.from && !login.error && <p>{t('error.login_required')}</p>}
        <ErrorNotice error={login.error} />
        <Field label={t('auth.phone')} type="tel" inputMode="numeric" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} error={login.error?.fields.phone} />
        <Field label={t('auth.password')} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={login.error?.fields.password} />
        <button type="submit" className="button button-main" disabled={login.busy}>{t('auth.login')}</button>
        <p>{t('auth.no_account')} <Link to="/register">{t('landing.join')}</Link></p>
      </form>

      {samples?.length > 0 && (
        <section className="panel">
          <h2>{t('auth.demo')}</h2>
          <p className="hint">{t('auth.demo.text')}</p>
          <ul className="samples">
            {samples.map((sample) => (
              <li key={sample.phone}>
                <button type="button" className="button button-plain" disabled={login.busy} onClick={() => login.run({ phone: sample.phone, password: sample.password })}>
                  <b>{sample.name}</b>
                  <span className="hint">{t(ROLE_TEXT[sample.role])}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PublicPage>
  );
}
