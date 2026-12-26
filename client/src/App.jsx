import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Shell from './components/Shell.jsx';
import { ErrorNotice, Loading } from './components/ui.jsx';
import { startPage, useAuth } from './lib/auth.jsx';
import Alert from './pages/Alert.jsx';
import ElderHome from './pages/ElderHome.jsx';
import Family from './pages/Family.jsx';
import Flood from './pages/Flood.jsx';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import NotFound from './pages/NotFound.jsx';
import Notifications from './pages/Notifications.jsx';
import Profile from './pages/Profile.jsx';
import Register from './pages/Register.jsx';
import RequestNew from './pages/RequestNew.jsx';
import RequestPage from './pages/RequestPage.jsx';
import Requests from './pages/Requests.jsx';

const Ward = lazy(() => import('./pages/Ward.jsx'));
const Research = lazy(() => import('./pages/Research.jsx'));

/** Lets in only people who are logged in, and only the given roles. */
function Private({ roles, children }) {
  const { me } = useAuth();
  const { pathname } = useLocation();
  if (!me) return <Navigate to="/login" replace state={{ from: pathname }} />;
  if (roles && !roles.includes(me.role)) return <Navigate to={startPage(me)} replace />;
  return children;
}

function Guest({ children }) {
  const { me } = useAuth();
  const { state } = useLocation();
  return me ? <Navigate to={state?.from ?? startPage(me)} replace /> : children;
}

export default function App() {
  const { me, failed, refresh } = useAuth();
  if (me === undefined) {
    return (
      <div className="content">
        {failed ? <ErrorNotice error={{ code: 'network' }} onRetry={refresh} /> : <Loading />}
      </div>
    );
  }
  return (
    <Suspense fallback={<div className="content"><Loading /></div>}>
      <Routes>
        <Route path="/" element={<Guest><Landing /></Guest>} />
        <Route path="/login" element={<Guest><Login /></Guest>} />
        <Route path="/register" element={<Guest><Register /></Guest>} />
        <Route element={<Private><Shell /></Private>}>
          <Route path="/home" element={<Private roles={['elder']}><ElderHome /></Private>} />
          <Route path="/requests" element={<Requests />} />
          <Route path="/requests/new" element={<RequestNew />} />
          <Route path="/requests/:id" element={<RequestPage />} />
          <Route path="/family" element={<Private roles={['family', 'resident', 'coordinator']}><Family /></Private>} />
          <Route path="/alerts/:id" element={<Alert />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/flood" element={<Flood />} />
          <Route path="/ward" element={<Private roles={['coordinator']}><Ward /></Private>} />
          <Route path="/research" element={<Private roles={['coordinator']}><Research /></Private>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
