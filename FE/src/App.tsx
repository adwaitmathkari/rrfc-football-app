import { Box, CircularProgress } from '@mui/material';
import { Navigate, Outlet, Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import { useAuth } from './context/AuthContext';
import { DirectoryPage } from './pages/DirectoryPage';
import { LiveMatchPage } from './pages/LiveMatchPage';
import { GamesPage } from './pages/GamesPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { PollsPage } from './pages/PollsPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { StatsPage } from './pages/StatsPage';

function Loading() {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', mt: 8 }}>
      <CircularProgress />
    </Box>
  );
}

function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

function PublicOnly() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  return user ? <Navigate to="/home" replace /> : <Outlet />;
}

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route element={<PublicOnly />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route path="/home" element={<HomePage />} />
          <Route path="/me" element={<ProfilePage />} />
          {/* Old link, kept for bookmarks */}
          <Route path="/profile" element={<Navigate to="/me" replace />} />
          <Route path="/polls" element={<PollsPage />} />
          <Route path="/games" element={<GamesPage />} />
          <Route path="/games/:gameId" element={<GamesPage />} />
          <Route path="/games/:gameId/live" element={<LiveMatchPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/directory" element={<DirectoryPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Route>
    </Routes>
  );
}
