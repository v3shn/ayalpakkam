import { Check } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n/index.jsx';

/** A short "Saved" beside the button that was pressed. */
export function useSaved() {
  const [shown, setShown] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const show = useCallback(() => {
    setShown(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setShown(false), 3000);
  }, []);
  return [shown, show];
}

export default function Saved({ shown }) {
  const { t } = useLanguage();
  return (
    <span className="saved" role="status">
      {shown && <><Check size={18} aria-hidden="true" />{t('common.saved')}</>}
    </span>
  );
}
