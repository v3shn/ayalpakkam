import { useLanguage } from '../i18n/index.jsx';

const LOOK = { open: '', accepted: '', on_the_way: '', done: ' is-quiet', cancelled: ' is-quiet' };

export default function StatusTag({ status }) {
  const { t } = useLanguage();
  return <span className={`tag${LOOK[status]}`}>{t(`status.${status}`)}</span>;
}
