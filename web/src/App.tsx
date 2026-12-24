import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './app/AuthContext';
import { DeviceStoreProvider } from './app/DeviceStoreContext';
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage';
import { LoginPage } from './features/auth/LoginPage';
import { RegisterPage } from './features/auth/RegisterPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { LandingPage } from './features/landing/LandingPage';
import { PairingPage } from './features/pairing/PairingPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { ScreenViewerPage } from './features/viewer/ScreenViewerPage';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/pair"
        element={
          <ProtectedRoute>
            <PairingPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/viewer/:deviceId"
        element={
          <ProtectedRoute>
            <ScreenViewerPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <DeviceStoreProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </DeviceStoreProvider>
    </AuthProvider>
  );
}

export default App;
