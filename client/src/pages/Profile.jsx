import { Check as Tick, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import HomeFacts from '../components/HomeFacts.jsx';
import PlaceField from '../components/PlaceField.jsx';
import Saved, { useSaved } from '../components/Saved.jsx';
import { Check, ErrorNotice, Field, Loaded } from '../components/ui.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useAction, useData } from '../lib/hooks.js';
import { KIND_ICONS, SKILLS } from '../lib/kinds.js';

function SaveRow({ action, saved }) {
  const { t } = useLanguage();
  return (
    <div className="button-row">
      <button type="submit" className="button button-main" disabled={action.busy}>{t('common.save')}</button>
      <Saved shown={saved} />
    </div>
  );
}

function Details() {
  const { t } = useLanguage();
  const { me, refresh } = useAuth();
  const [form, setForm] = useState({ name: me.name, house_name: me.house_name ?? '' });
  const [place, setPlace] = useState({ lat: me.lat, lng: me.lng });
  const [saved, showSaved] = useSaved();
  const save = useAction(async () => {
    await api('PATCH', '/me', { name: form.name, house_name: form.house_name || null, ...place });
    await refresh();
    showSaved();
  });
  const errors = save.error?.fields ?? {};
  return (
    <form className="form panel" noValidate onSubmit={(event) => { event.preventDefault(); save.run(); }}>
      <div>
        <h2>{t('profile.details')}</h2>
        <p className="hint">{me.phone}, {me.ward.name}, {me.ward.local_body}</p>
      </div>
      <div className="field-pair">
        <Field label={t('auth.name')} autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} error={errors.name} />
        {me.role !== 'family' && <Field label={t('auth.house')} optional value={form.house_name} onChange={(event) => setForm({ ...form, house_name: event.target.value })} error={errors.house_name} />}
      </div>
      {me.role !== 'family' && <PlaceField value={place} onChange={setPlace} />}
      <ErrorNotice error={save.error} />
      <SaveRow action={save} saved={saved} />
    </form>
  );
}

function Volunteering() {
  const { t } = useLanguage();
  const { me, refresh } = useAuth();
  const [skills, setSkills] = useState(me.volunteer?.skills ?? []);
  const [available, setAvailable] = useState(me.volunteer?.available ?? true);
  const [saved, showSaved] = useSaved();
  const save = useAction(async () => {
    await api('PUT', '/me/volunteer', { skills, available });
    await refresh();
    showSaved();
  });
  const toggle = (skill) => setSkills((old) => (old.includes(skill) ? old.filter((item) => item !== skill) : [...old, skill]));
  return (
    <form className="form panel" onSubmit={(event) => { event.preventDefault(); save.run(); }}>
      <div>
        <h2>{t('profile.volunteer')}</h2>
        <p className="hint">{t('profile.volunteer.text')}</p>
      </div>
      <fieldset className="field">
        <legend>{t('profile.skills')}</legend>
        <div className="choices">
          {SKILLS.map((skill) => {
            const Icon = KIND_ICONS[skill];
            return (
              <label className="choice" key={skill}>
                <input type="checkbox" checked={skills.includes(skill)} onChange={() => toggle(skill)} />
                <Icon size={24} aria-hidden="true" />
                <b>{t(`kind.${skill}`)}</b>
                <Tick className="tick" size={20} aria-hidden="true" />
              </label>
            );
          })}
        </div>
      </fieldset>
      <Check checked={available} onChange={(event) => setAvailable(event.target.checked)}>{t('profile.available')}</Check>
      {me.volunteer && (
        <p className="notice">
          <ShieldCheck size={20} aria-hidden="true" />
          <span>{t(me.volunteer.verified ? 'profile.verified' : 'profile.unverified')}{me.volunteer.verified && <br />}{me.volunteer.verified && t('profile.completed', { n: me.volunteer.completed })}</span>
        </p>
      )}
      <ErrorNotice error={save.error} />
      <SaveRow action={save} saved={saved} />
    </form>
  );
}

function ElderHomeFacts() {
  const { t } = useLanguage();
  const { me, refresh } = useAuth();
  const { mobility, checkin_by, lives_alone, low_lying, upper_floor, medical_device } = me.elder;
  const [facts, setFacts] = useState({ mobility, checkin_by, lives_alone, low_lying, upper_floor, medical_device });
  const [saved, showSaved] = useSaved();
  const save = useAction(async () => {
    await api('PATCH', '/me/elder', facts);
    await refresh();
    showSaved();
  });
  return (
    <form className="form panel" onSubmit={(event) => { event.preventDefault(); save.run(); }}>
      <div>
        <h2>{t('profile.home')}</h2>
        <p className="hint">{t('profile.home.text')}</p>
      </div>
      <HomeFacts value={facts} onChange={(change) => setFacts((old) => ({ ...old, ...change }))} />
      <ErrorNotice error={save.error} />
      <SaveRow action={save} saved={saved} />
    </form>
  );
}

function FamilyAccess() {
  const { t } = useLanguage();
  const { me, refresh } = useAuth();
  const source = useData('/checkin');
  const newCode = useAction(async () => {
    await api('POST', '/me/elder/code', {});
    await refresh();
  });
  const remove = useAction(async (id) => {
    await api('DELETE', `/checkin/family/${id}`);
    await source.reload();
  });
  return (
    <section className="panel">
      <h2>{t('profile.code')}</h2>
      <p className="hint">{t('profile.code.text')}</p>
      <p className="family-code">{me.elder.family_code.slice(0, 4)} {me.elder.family_code.slice(4)}</p>
      <button type="button" className="button button-text" disabled={newCode.busy} onClick={() => newCode.run()}>
        <RefreshCw size={18} aria-hidden="true" />{t('profile.code.new')}
      </button>
      <h3>{t('profile.followers')}</h3>
      <ErrorNotice error={newCode.error ?? remove.error} />
      <Loaded source={source}>
        {({ family }) => family.length === 0 ? <p>{t('profile.followers.none')}</p> : (
          <ul className="rows">
            {family.map((person) => (
              <li key={person.id} className="follower">
                <span>{person.name} <span className="hint">{t(`relation.${person.relation}`)}</span></span>
                <button type="button" className="button button-text is-alert" disabled={remove.busy} onClick={() => remove.run(person.id)}>{t('profile.followers.remove', { name: person.name })}</button>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
    </section>
  );
}

export default function Profile() {
  const { t } = useLanguage();
  const { me, refresh } = useAuth();
  const logout = async () => {
    await api('POST', '/logout', {}).catch(() => {});
    refresh();
  };
  return (
    <div className="narrow stack">
      <div className="page-head">
        <h1>{t('nav.profile')}</h1>
        <button type="button" className="button button-plain" onClick={logout}><LogOut size={18} aria-hidden="true" />{t('auth.logout')}</button>
      </div>
      {me.role === 'elder' ? <><FamilyAccess /><ElderHomeFacts /></> : <Volunteering />}
      <Details />
    </div>
  );
}
