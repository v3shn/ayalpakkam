import { House, LocateFixed } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { useLanguage } from '../i18n/index.jsx';
import { Loading } from './ui.jsx';

const PlacePicker = lazy(() => import('./AreaMap.jsx').then((module) => ({ default: module.PlacePicker })));

export default function PlaceField({ value, onChange }) {
  const { t } = useLanguage();
  const [failed, setFailed] = useState(false);

  const locate = () => {
    setFailed(false);
    if (!navigator.geolocation) return setFailed(true);
    return navigator.geolocation.getCurrentPosition(
      ({ coords }) => onChange({ lat: coords.latitude, lng: coords.longitude }),
      () => setFailed(true),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  return (
    <fieldset className="field">
      <legend>{t('auth.location')}</legend>
      <span className="hint">{t('auth.location.hint')}</span>
      <Suspense fallback={<Loading />}>
        <PlacePicker value={value} icon={House} label={t('auth.location')} onPick={onChange} />
      </Suspense>
      <div>
        <button type="button" className="button button-text" onClick={locate}>
          <LocateFixed size={18} aria-hidden="true" />
          {t('auth.location.use')}
        </button>
      </div>
      {failed && <span className="field-error" role="alert">{t('auth.location.failed')}</span>}
    </fieldset>
  );
}
