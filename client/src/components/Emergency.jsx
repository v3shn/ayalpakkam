import { Phone } from 'lucide-react';
import { useLanguage } from '../i18n/index.jsx';

const NUMBERS = ['112', '108', '1077'];

export default function Emergency() {
  const { t } = useLanguage();
  return (
    <div className="emergency">
      <p>{t('emergency.note')}</p>
      <ul>
        {NUMBERS.map((number) => (
          <li key={number}>
            <a href={`tel:${number}`}>
              <Phone size={18} aria-hidden="true" />
              <b>{number}</b>
              <span>{t(`emergency.${number}`)}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
