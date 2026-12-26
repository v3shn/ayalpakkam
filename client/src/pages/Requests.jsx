import { List, Map as MapIcon, Plus } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import StatusTag from '../components/StatusTag.jsx';
import { Loaded, Loading, Segments } from '../components/ui.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useData } from '../lib/hooks.js';
import { KIND_ICONS } from '../lib/kinds.js';

const PlacesMap = lazy(() => import('../components/AreaMap.jsx').then((module) => ({ default: module.PlacesMap })));

const FILTERS = {
  near: (request) => !request.mine && !request.helping,
  mine: (request) => request.mine,
  helping: (request) => request.helping,
};

function RequestRow({ request }) {
  const { t, ago } = useLanguage();
  const Icon = KIND_ICONS[request.kind];
  return (
    <li>
      <Link className="request-row" to={`/requests/${request.id}`}>
        <span className={`request-icon${request.urgent && request.status === 'open' ? ' is-alert' : ''}`}><Icon size={24} aria-hidden="true" /></span>
        <span className="request-main">
          <b>{t(`kind.${request.kind}`)}</b>
          <span className="request-details">{request.details}</span>
          <span className="request-meta">
            <span>{ago(request.created_at)}</span>
            {!request.mine && request.distance_km != null && <span>{t('requests.distance', { km: request.distance_km })}</span>}
          </span>
        </span>
        <span className="request-tags">
          {request.urgent && request.status === 'open' && <span className="tag is-alert">{t('requests.urgent')}</span>}
          <StatusTag status={request.status} />
        </span>
      </Link>
    </li>
  );
}

export default function Requests() {
  const { t } = useLanguage();
  const { me } = useAuth();
  const source = useData('/requests', { refresh: true });
  const [filter, setFilter] = useState(['elder', 'family'].includes(me.role) ? 'mine' : 'near');
  const [view, setView] = useState('list');
  const filters = me.role === 'elder' ? ['mine', 'near'] : ['near', 'mine', 'helping'];

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t('requests.title')}</h1>
        <Link className="button button-main" to="/requests/new"><Plus size={20} aria-hidden="true" />{t('requests.new')}</Link>
      </div>
      <div className="page-head">
        <Segments label={t('requests.title')} value={filter} onChange={setFilter} options={filters.map((value) => ({ value, label: t(`requests.${value}`) }))} />
        <Segments
          label={t('requests.map')}
          value={view}
          onChange={setView}
          options={[{ value: 'list', label: t('requests.list'), icon: List }, { value: 'map', label: t('requests.map'), icon: MapIcon }]}
        />
      </div>
      <Loaded source={source}>
        {(all) => {
          const shown = all.filter(FILTERS[filter]);
          if (!shown.length) return <p className="panel empty">{t(`requests.empty.${filter}`)}</p>;
          if (view === 'list') return <ul className="rows panel request-list">{shown.map((request) => <RequestRow key={request.id} request={request} />)}</ul>;
          const active = shown.filter((request) => !['done', 'cancelled'].includes(request.status));
          return (
            <div className="stack-tight">
              <Suspense fallback={<Loading />}>
                <PlacesMap
                  centre={me.ward}
                  places={active.map((request) => ({
                    id: request.id, lat: request.lat, lng: request.lng, icon: KIND_ICONS[request.kind], urgent: request.urgent, label: t(`kind.${request.kind}`),
                    content: <Link to={`/requests/${request.id}`}>{t(`kind.${request.kind}`)}</Link>,
                  }))}
                />
              </Suspense>
              <p className="hint">{t('requests.map.note')}</p>
            </div>
          );
        }}
      </Loaded>
      {!me.volunteer && ['resident', 'family'].includes(me.role) && (
        <p className="notice">{t('requests.volunteer')} <Link to="/profile">{t('requests.volunteer.go')}</Link></p>
      )}
    </div>
  );
}
