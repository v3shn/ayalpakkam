import { Check as Tick, HeartHandshake, House, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import PlaceField from '../components/PlaceField.jsx';
import PublicPage from '../components/PublicPage.jsx';
import { ErrorNotice, Field, Loaded } from '../components/ui.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useAction, useData } from '../lib/hooks.js';

const ROLES = [['elder', House], ['resident', HeartHandshake], ['family', Users]];

function RegisterForm({ wards }) {
  const { t, language } = useLanguage();
  const { refresh } = useAuth();
  const [form, setForm] = useState({ role: 'resident', name: '', phone: '', password: '', house_name: '', birth_year: '', checkin_by: '09:00', ward_id: wards[0]?.id });
  const [place, setPlace] = useState(null);
  const set = (key) => (event) => setForm((old) => ({ ...old, [key]: event.target.value }));

  const ward = wards.find((item) => item.id === Number(form.ward_id)) ?? wards[0];
  const elder = form.role === 'elder';
  // Family living away is placed at the middle of the ward they follow.
  const house = form.role === 'family' ? ward : place ?? ward;

  const join = useAction(async () => {
    await api('POST', '/register', {
      role: form.role,
      name: form.name,
      phone: form.phone.replace(/\D/g, '').slice(-10),
      password: form.password,
      house_name: form.house_name,
      ward_id: ward.id,
      language,
      lat: house.lat,
      lng: house.lng,
      ...(elder && { birth_year: Number(form.birth_year), checkin_by: form.checkin_by }),
    });
    await refresh();
  });
  const errors = join.error?.fields ?? {};

  return (
    <form className="form panel" noValidate onSubmit={(event) => { event.preventDefault(); join.run(); }}>
      <h1>{t('landing.join')}</h1>
      <fieldset className="field">
        <legend>{t('auth.role')}</legend>
        <div className="choices">
          {ROLES.map(([role, Icon]) => (
            <label className="choice" key={role}>
              <input type="radio" name="role" value={role} checked={form.role === role} onChange={set('role')} />
              <Icon size={24} aria-hidden="true" />
              <span><b>{t(`auth.role.${role}`)}</b><span className="hint">{t(`auth.role.${role}.text`)}</span></span>
              <Tick className="tick" size={20} aria-hidden="true" />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field-pair">
        <Field label={t('auth.name')} autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} />
        <Field label={t('auth.phone')} type="tel" inputMode="numeric" autoComplete="tel-national" value={form.phone} onChange={set('phone')} error={errors.phone} />
      </div>
      <Field label={t('auth.password')} hint={t('auth.password.hint')} type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} />
      <div className="field-pair">
        <Field as="select" label={t('auth.ward')} value={form.ward_id} onChange={(event) => { set('ward_id')(event); setPlace(null); }} error={errors.ward_id}>
          {wards.map((item) => <option key={item.id} value={item.id}>{item.name}, {item.local_body}</option>)}
        </Field>
        {form.role !== 'family' && <Field label={t('auth.house')} optional value={form.house_name} onChange={set('house_name')} error={errors.house_name} />}
      </div>
      {elder && (
        <div className="field-pair">
          <Field label={t('auth.birth_year')} type="text" inputMode="numeric" maxLength={4} value={form.birth_year} onChange={set('birth_year')} error={errors.birth_year} />
          <Field label={t('auth.checkin_by')} type="time" value={form.checkin_by} onChange={set('checkin_by')} error={errors.checkin_by} />
        </div>
      )}
      {form.role !== 'family' && <PlaceField value={house} onChange={setPlace} />}
      <ErrorNotice error={join.error} />
      <button type="submit" className="button button-main" disabled={join.busy}>{t('auth.create')}</button>
      <p>{t('auth.have_account')} <Link to="/login">{t('auth.login')}</Link></p>
    </form>
  );
}

export default function Register() {
  const wards = useData('/wards');
  return (
    <PublicPage>
      <Loaded source={wards}>{(list) => <RegisterForm wards={list} />}</Loaded>
    </PublicPage>
  );
}
