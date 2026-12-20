import { Navigate, Route, Routes } from 'react-router-dom';
import { Spinner } from './components/Loader.jsx';
import { useAuth } from './hooks/useAuth.js';
import Feed from './pages/Feed.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';

function RouteLoader() {
  return (
    <div className="route-loader">
      <Spinner size={28} label="Loading TaskNet" />
    </div>
  );
}

/** Waits for the stored session to be verified before rendering the page. */
function SessionReady({ children }) {
  const { loading } = useAuth();
  if (loading) return <RouteLoader />;
  return children;
}

/** Auth pages redirect signed-in users back to the feed. */
function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <RouteLoader />;
  if (user) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <SessionReady>
            <Feed />
          </SessionReady>
        }
      />
      <Route
        path="/login"
        element={
          <PublicOnly>
            <Login />
          </PublicOnly>
        }
      />
      <Route
        path="/signup"
        element={
          <PublicOnly>
            <Signup />
          </PublicOnly>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
