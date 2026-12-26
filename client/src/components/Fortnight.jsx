import { Check, X } from 'lucide-react';
import { useLanguage } from '../i18n/index.jsx';

const kindOf = (day, isToday) => {
  if (day.checked_at) return 'on';
  if (day.alert) return 'missed';
  return isToday ? 'due' : 'none';
};

/** Fourteen days of check-ins, oldest first. */
export default function Fortnight({ days }) {
  const { t, day: dayName, time } = useLanguage();
  const label = { on: 'family.day.on', missed: 'family.day.off', none: 'family.day.none', due: 'family.today.waiting' };
  return (
    <div className="stack-tight">
      <ol className="fortnight">
        {days.map((day, i) => {
          const kind = kindOf(day, i === days.length - 1);
          const text = `${dayName(`${day.day}T12:00:00+05:30`)}: ${t(label[kind])}${day.checked_at ? `, ${time(day.checked_at)}` : ''}`;
          return (
            <li key={day.day} className={`is-${kind}`} title={text}>
              <i aria-hidden="true">
                {kind === 'on' && <Check size={16} strokeWidth={3} />}
                {kind === 'missed' && <X size={16} strokeWidth={3} />}
              </i>
              <span aria-hidden="true">{Number(day.day.slice(-2))}</span>
              <span className="visually-hidden">{text}</span>
            </li>
          );
        })}
      </ol>
      <p className="legend" aria-hidden="true">
        <span><i />{t('family.day.on')}</span>
        <span className="is-missed"><i />{t('family.day.off')}</span>
        <span className="is-none"><i />{t('family.day.none')}</span>
      </p>
    </div>
  );
}
