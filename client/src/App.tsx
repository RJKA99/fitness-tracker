import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { PrivateRoute } from './components/PrivateRoute';
import { LoginPage } from './pages/LoginPage';
import { TodayPage } from './pages/TodayPage';
import { PlanWorkoutPage } from './pages/PlanWorkoutPage';
import { StartWorkoutPage } from './pages/StartWorkoutPage';
import { LogFoodPage } from './pages/LogFoodPage';
import { CalendarPage } from './pages/CalendarPage';
import { ProfilePage } from './pages/ProfilePage';
import { ProgressPage } from './pages/ProgressPage';
import { AdminPage } from './pages/AdminPage';
import { AdminRoute } from './components/AdminRoute';
import { PlanPage } from './pages/PlanPage';
import { PlanImportPage } from './pages/PlanImportPage';
import { HelpPage } from './pages/HelpPage';

declare const __COMMIT_SHA__: string;

// iOS "Add to Home Screen" shortcuts often resume a backgrounded WebView
// instead of doing a fresh navigation, so a new deploy can go unnoticed
// indefinitely. Re-check against the server's build commit whenever the app
// is foregrounded, and force a real reload if it's stale.
function useReloadOnStaleDeploy() {
  useEffect(() => {
    if (!__COMMIT_SHA__) return;

    async function checkForUpdate() {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        const data = await res.json();
        if (data.commit && data.commit !== __COMMIT_SHA__) {
          window.location.reload();
        }
      } catch {
        // offline or request failed — just try again next time it's foregrounded
      }
    }

    checkForUpdate();
    function onVisible() {
      if (document.visibilityState === 'visible') checkForUpdate();
    }
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
}

export function App() {
  useReloadOnStaleDeploy();
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<PrivateRoute />}>
          <Route path="/" element={<TodayPage />} />
          <Route path="/treeni" element={<PlanWorkoutPage />} />
          <Route path="/treeni/:id" element={<StartWorkoutPage />} />
          <Route path="/ohjelma" element={<PlanPage />} />
          <Route path="/ohjelma/tuo" element={<PlanImportPage />} />
          <Route path="/ohje" element={<HelpPage />} />
          <Route path="/ruoka" element={<LogFoodPage />} />
          <Route path="/kalenteri" element={<CalendarPage />} />
          <Route path="/kehitys" element={<ProgressPage />} />
          <Route path="/profiili" element={<ProfilePage />} />
          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<AdminPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
