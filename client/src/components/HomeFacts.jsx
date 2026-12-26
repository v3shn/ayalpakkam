import { useLanguage } from '../i18n/index.jsx';
import { Check, Field } from './ui.jsx';

const FACTS = ['lives_alone', 'low_lying', 'upper_floor', 'medical_device'];
const MOBILITY = ['independent', 'assisted', 'bedridden'];

/** What rescue teams need to know. `own` picks "I live alone" over "Lives alone". */
export default function HomeFacts({ value, onChange, own = true }) {
  const { t } = useLanguage();
  return (
    <>
      <div className="field-pair">
        <Field as="select" label={t('home.mobility')} value={value.mobility} onChange={(event) => onChange({ mobility: event.target.value })}>
          {MOBILITY.map((item) => <option key={item} value={item}>{t(own ? `mobility.${item}` : `ward.mobility.${item}`)}</option>)}
        </Field>
        <Field label={t('auth.checkin_by')} type="time" value={value.checkin_by} onChange={(event) => event.target.value && onChange({ checkin_by: event.target.value })} />
      </div>
      <div>
        {FACTS.map((fact) => (
          <Check key={fact} checked={value[fact]} onChange={(event) => onChange({ [fact]: event.target.checked })}>
            {t(own ? `home.${fact}` : `ward.${fact}`)}
          </Check>
        ))}
      </div>
    </>
  );
}
