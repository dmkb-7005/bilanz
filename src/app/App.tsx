import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { SnackbarProvider } from '../components/Snackbar';
import { GraphPage } from '../features/graph/GraphPage';
import { MonthEndPage } from '../features/month-end/MonthEndPage';
import { OverviewPage } from '../features/overview/OverviewPage';
import { ChangePasswordPage } from '../features/settings/ChangePasswordPage';
import { NewRecoveryKeyPage } from '../features/settings/NewRecoveryKeyPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { RecoverPage } from '../features/unlock/RecoverPage';
import { UnlockPage } from '../features/unlock/UnlockPage';
import { CreateVaultPage } from '../features/welcome/CreateVaultPage';
import { DonePage } from '../features/welcome/DonePage';
import { DropboxJoinPage } from '../features/welcome/DropboxJoinPage';
import { ImportPage } from '../features/import/ImportPage';
import { RestorePage } from '../features/restore/RestorePage';
import { SourceEditPage } from '../features/sources/SourceEditPage';
import { SourcesPage } from '../features/sources/SourcesPage';
import { WelcomePage } from '../features/welcome/WelcomePage';
import { SyncProvider } from '../sync/SyncProvider';
import { useVault, VaultProvider } from '../vault/VaultProvider';
import { TabLayout } from './TabLayout';
import { UpdateProvider } from './UpdateProvider';

/** HashRouter: GitHub Pages has no SPA fallback, and the manifest shortcut points at `./#/…`. */
export function App() {
  return (
    <HashRouter>
      <SnackbarProvider>
        <VaultProvider>
          <SyncProvider>
            <UpdateProvider>
              <GatedRoutes />
            </UpdateProvider>
          </SyncProvider>
        </VaultProvider>
      </SnackbarProvider>
    </HashRouter>
  );
}

/** Where to go after unlocking: the screen that was asked for (e.g. the "Enter month-end balances" shortcut). */
export interface ReturnState {
  from?: string;
}

/** Only the screens of the current vault state are reachable: first run, locked, or unlocked. */
function GatedRoutes() {
  const { status, recoveryHandoff } = useVault();
  const location = useLocation();
  if (status === 'loading') return null;

  if (status === 'empty') {
    return (
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/welcome/create" element={<CreateVaultPage />} />
        <Route path="/welcome/dropbox" element={<DropboxJoinPage />} />
        <Route path="/restore" element={<RestorePage />} />
        <Route path="*" element={<Navigate to="/welcome" replace />} />
      </Routes>
    );
  }

  if (status === 'locked') {
    const from = location.pathname === '/unlock' || location.pathname === '/recover' ? undefined : location.pathname + location.search;
    return (
      <Routes>
        <Route path="/unlock" element={<UnlockPage />} />
        <Route path="/recover" element={<RecoverPage />} />
        <Route path="*" element={recoveryHandoff ? <Navigate to="/recover" replace /> : <Navigate to="/unlock" replace state={{ from } satisfies ReturnState} />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<TabLayout />}>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/month-end" element={<MonthEndPage />} />
        <Route path="/month-end/:month" element={<MonthEndPage />} />
        <Route path="/graph" element={<GraphPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="/settings/import" element={<ImportPage />} />
      <Route path="/settings/sources" element={<SourcesPage />} />
      <Route path="/settings/sources/new" element={<SourceEditPage />} />
      <Route path="/settings/sources/:id" element={<SourceEditPage key={location.pathname} />} />
      <Route path="/settings/password" element={<ChangePasswordPage />} />
      <Route path="/settings/recovery-key" element={<NewRecoveryKeyPage />} />
      <Route path="/restore" element={<RestorePage />} />
      <Route path="/welcome/done" element={<DonePage />} />
      {/* just unlocked / recovered / created: continue where the user was going */}
      <Route path="/unlock" element={<Navigate to={(location.state as ReturnState | null)?.from ?? '/'} replace />} />
      <Route path="/recover" element={<Navigate to="/" replace />} />
      <Route path="/welcome/create" element={<Navigate to="/welcome/done" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
