import { Link } from 'react-router-dom';
import { useLanguage } from '../i18n/index.jsx';

export default function NotFound() {
  const { t } = useLanguage();
  return (
    <div className="stack">
      <h1>{t('common.not_found')}</h1>
      <p><Link to="/">{t('common.home')}</Link></p>
    </div>
  );
}
