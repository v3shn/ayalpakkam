import { useState } from 'react';
import { Link } from 'react-router-dom';
import Emergency from '../components/Emergency.jsx';
import House from '../components/House.jsx';
import { Brand, LanguagePicker } from '../components/Shell.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { KIND_ICONS, KINDS } from '../lib/kinds.js';

const SAMPLE_HOMES = ['Kunjamma', 'Raghavan', 'Aminabeevi', 'Joseph', 'Sarojini', 'Khader', 'Leela'];
const STEPS = [['1', '09:00'], ['2', '09:15'], ['3', '09:30']];
const PEOPLE = ['elder', 'family', 'resident', 'coordinator'];

function SampleLane() {
  const { t } = useLanguage();
  const [lights, setLights] = useState(() => SAMPLE_HOMES.map((_, i) => i !== 2));
  const [last, setLast] = useState(2);

  const tap = (index) => {
    setLights((old) => old.map((on, i) => (i === index ? !on : on)));
    setLast(index);
  };

  return (
    <div className="lane-hero on-dark">
      <ul className="lane">
        {SAMPLE_HOMES.map((name, i) => (
          <li key={name}>
            <button type="button" aria-pressed={lights[i]} onClick={() => tap(i)}>
              <House state={lights[i] ? 'on' : 'waiting'} shape={i} />
              <span>{name}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="lane-ground">
        <p role="status">{t(lights[last] ? 'landing.lane.on' : 'landing.lane.off', { name: SAMPLE_HOMES[last] })}</p>
        <p className="lane-hint">{t('landing.lane')}</p>
      </div>
    </div>
  );
}

export default function Landing() {
  const { t, clock } = useLanguage();
  return (
    <div className="landing">
      <header className="hero">
        <div className="hero-bar">
          <Brand />
          <div className="topbar-tools">
            <LanguagePicker />
            <Link className="hero-login" to="/login">{t('auth.login')}</Link>
          </div>
        </div>
        <div className="hero-text">
          <h1>{t('landing.title')}</h1>
          <p>{t('landing.lead')}</p>
          <div className="button-row">
            <Link className="button button-lamp" to="/register">{t('landing.join')}</Link>
            <Link className="button button-ghost" to="/login">{t('auth.demo')}</Link>
          </div>
        </div>
        <SampleLane />
      </header>

      <main>
        <section className="section">
          <h2>{t('landing.how')}</h2>
          <ol className="steps">
            {STEPS.map(([step, at]) => (
              <li key={step}>
                <time>{clock(at)}</time>
                <h3>{t(`landing.how.${step}`)}</h3>
                <p>{t(`landing.how.${step}.text`)}</p>
              </li>
            ))}
          </ol>
          <p className="section-note">{t('landing.how.note')}</p>
        </section>

        <section className="section section-split">
          <h2>{t('landing.help')}</h2>
          <ul className="kinds">
            {KINDS.map((kind) => {
              const Icon = KIND_ICONS[kind];
              return (
                <li key={kind}>
                  <Icon size={24} aria-hidden="true" />
                  <div>
                    <h3>{t(`kind.${kind}`)}</h3>
                    <p>{t(`kind.${kind}.text`)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="section section-split">
          <h2>{t('landing.who')}</h2>
          <dl className="people">
            {PEOPLE.map((person) => (
              <div key={person}>
                <dt>{t(`landing.who.${person}`)}</dt>
                <dd>{t(`landing.who.${person}.text`)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="section section-split">
          <h2>{t('landing.privacy')}</h2>
          <p className="prose">{t('landing.privacy.text')}</p>
        </section>
      </main>

      <footer className="landing-foot">
        <Emergency />
      </footer>
    </div>
  );
}
