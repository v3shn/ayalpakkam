import { ChevronLeft, CircleAlert, LoaderCircle } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../i18n/index.jsx';

export function Loading() {
  const { t } = useLanguage();
  return (
    <p className="loading" role="status">
      <LoaderCircle size={20} aria-hidden="true" />
      {t('common.loading')}
    </p>
  );
}

export function ErrorNotice({ error, onRetry }) {
  const { t } = useLanguage();
  if (!error) return null;
  return (
    <div className="notice is-alert" role="alert">
      <CircleAlert size={20} aria-hidden="true" />
      <div>
        <p>{t(`error.${error.code}`)}</p>
        {onRetry && (
          <button type="button" className="button button-text is-alert" onClick={onRetry}>
            {t('common.retry')}
          </button>
        )}
      </div>
    </div>
  );
}

/** Shows the loading or error state until there is data. */
export function Loaded({ source, children }) {
  if (source.data) return children(source.data);
  if (source.error) return <ErrorNotice error={source.error} onRetry={source.reload} />;
  return <Loading />;
}

export function Back({ to, children }) {
  const { t } = useLanguage();
  return (
    <Link className="back" to={to}>
      <ChevronLeft size={20} aria-hidden="true" />
      {children ?? t('common.back')}
    </Link>
  );
}

/** A labelled input. Pass `as="select"` or `as="textarea"` for the other kinds. */
export function Field({ label, hint, error, optional, as: Tag = 'input', children, ...props }) {
  const { t } = useLanguage();
  const id = useId();
  const notes = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {optional && <span className="hint"> ({t('common.optional')})</span>}
      </label>
      {hint && <span className="hint" id={`${id}-hint`}>{hint}</span>}
      <Tag className="input" id={id} aria-invalid={error ? 'true' : undefined} aria-describedby={notes || undefined} {...props}>
        {children}
      </Tag>
      {error && <span className="field-error" id={`${id}-error`}>{t(`error.${error}`)}</span>}
    </div>
  );
}

export function Check({ children, hint, ...props }) {
  return (
    <label className="check">
      <input type="checkbox" {...props} />
      <span>
        {children}
        {hint && <span className="hint">{hint}</span>}
      </span>
    </label>
  );
}

export function Segments({ label, options, value, onChange }) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.icon && <option.icon size={18} aria-hidden="true" />}
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Asks before something that is hard to take back. */
export function Confirm({ question, yes, no, danger = false, onYes, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="dialog" onCancel={onClose} aria-label={question}>
      <p>{question}</p>
      <div className="button-row">
        <button type="button" className={`button ${danger ? 'button-alert' : 'button-main'}`} onClick={onYes}>{yes}</button>
        <button type="button" className="button button-plain" onClick={onClose}>{no}</button>
      </div>
    </dialog>
  );
}
