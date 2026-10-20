import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { PrivateRoute } from './components/PrivateRoute';
import { LoginPage } from './pages/LoginPage';
import { TodayPage } from './pages/TodayPage';
import { LogWorkoutPage } from './pages/LogWorkoutPage';
import { LogFoodPage } from './pages/LogFoodPage';
import { CalendarPage } from './pages/CalendarPage';
import { ProfilePage } from './pages/ProfilePage';

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<PrivateRoute />}>
          <Route path="/" element={<TodayPage />} />
          <Route path="/treeni" element={<LogWorkoutPage />} />
          <Route path="/ruoka" element={<LogFoodPage />} />
          <Route path="/kalenteri" element={<CalendarPage />} />
          <Route path="/profiili" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
