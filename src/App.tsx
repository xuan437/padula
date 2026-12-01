import { Suspense, lazy, useEffect } from 'react';
import { useApp } from './context/AppContext';
import Sidebar from './components/Sidebar';
import MockModeBanner from './components/MockModeBanner';
import { isMockModeActive } from './lib/config';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const DirectorTempLoginPage = lazy(() => import('./pages/DirectorTempLoginPage'));
const MockLoginPage = lazy(() => import('./pages/MockLoginPage'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const ScorekeeperDashboard = lazy(() => import('./pages/ScorekeeperDashboard'));
const ScorerDashboard = lazy(() => import('./pages/ScorerDashboard'));
const GuestPublicPage = lazy(() => import('./pages/GuestPublicPage'));
const LiveScoreboard = lazy(() => import('./pages/LiveScoreboard'));
const EventSetupPage = lazy(() => import('./pages/EventSetupPage'));
const SetupWizardPage = lazy(() => import('./pages/SetupWizardPage'));
const OfficialsHubPage = lazy(() => import('./pages/OfficialsHubPage'));
const ScorekeeperAssignmentsPage = lazy(() => import('./pages/ScorekeeperAssignmentsPage'));
const RegistrationPage = lazy(() => import('./pages/RegistrationPage'));
const BracketPage = lazy(() => import('./pages/BracketPage'));
const EliminationRoundPage = lazy(() => import('./pages/EliminationRoundPage'));
const AnalyticsDashboard = lazy(() => import('./pages/AnalyticsDashboard'));
const AuditLogPage = lazy(() => import('./pages/AuditLogPage'));
const TopScorersPage = lazy(() => import('./pages/TopScorersPage'));
const AIPredictionsPage = lazy(() => import('./pages/AIPredictionsPage'));
const PlayerDashboard = lazy(() => import('./pages/PlayerDashboard'));
const PlayerStatsDashboard = lazy(() => import('./pages/PlayerStatsDashboard'));
const AccessRequestsPage = lazy(() => import('./pages/AccessRequestsPage'));
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage'));
const AnnouncementsPage = lazy(() => import('./pages/AnnouncementsPage'));
const SchedulePage = lazy(() => import('./pages/SchedulePage'));
const SetPasswordPage = lazy(() => import('./pages/SetPasswordPage'));
const MiniGuideAvatar = lazy(() => import('./components/MiniGuideAvatar'));

const PageLoader = () => (
  <div
    style={{
      minHeight: '50vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      color: 'var(--text-muted)',
      fontSize: 13.5,
      fontWeight: 600,
    }}
  >
    <span className="spinner-border" style={{ width: 18, height: 18 }} />
    <span>Loading...</span>
  </div>
);

function AppContent() {
  const { currentUser, setCurrentUser, activeView, setActiveView, addAuditLog, settings } = useApp();

  // ── URL Hash / Path Detection (Always default to Public View when opening the system) ──
  useEffect(() => {
    const pathname = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    const viewParam = (params.get('view') || '').toLowerCase();
    if (pathname === '/set-password' || viewParam === 'set-password' || params.has('token')) {
      setActiveView('set-password');
    } else if (pathname === '/mock-login' && isMockModeActive()) {
      setActiveView('mock-login');
    } else if (pathname === '/director-login') {
      setActiveView('director-login');
    } else if (pathname === '/settings' || hash === '#/settings' || hash === '#settings') {
      setActiveView('settings');
    } else if (viewParam === 'login') {
      setActiveView('login');
    } else {
      setActiveView('public');
    }
  }, [setActiveView]);

  // ── Role Access Enforcement (Respects Settings permissionsMatrix & Demo Accounts) ──
  useEffect(() => {
    if (currentUser) {
      if (currentUser.status === 'disabled') {
        setCurrentUser(null);
        setActiveView('public');
        return;
      }
      const isDemoUser = Boolean(
        currentUser.isMock ||
          currentUser.email?.toLowerCase().startsWith('demo.') ||
          currentUser.id?.startsWith('mock-') ||
          currentUser.id?.startsWith('demo-')
      );
      const rolePerms = settings?.security?.permissionsMatrix?.[currentUser.role];
      if (currentUser.role === 'scorer' && !isDemoUser) {
        const adminViews = ['admin', 'event-setup', 'setup-wizard', 'officials', 'registration', 'teams', 'analytics', 'audit', 'announcements', 'archive', 'access-requests'];
        if (adminViews.includes(activeView)) {
          setActiveView('scorekeeper');
        } else if (activeView === 'settings' && !rolePerms?.canAccessSettings) {
          setActiveView('scorekeeper');
        }
      }
    } else {
      // If unauthenticated guest attempts to access settings, redirect to public
      if (activeView === 'settings') {
        setActiveView('public');
      }
    }
  }, [currentUser, activeView, setCurrentUser, setActiveView, settings]);

  // ── Inactivity Auto-Logout (Driven by settings.security timeouts) ──
  useEffect(() => {
    let timer: number;
    const scorerMins = settings?.security?.scorerSessionTimeoutMinutes || 120;
    const staffMins = settings?.security?.sessionTimeoutMinutes || 30;
    const timeoutMs = (currentUser?.role === 'scorer' ? scorerMins : staffMins) * 60 * 1000;

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (currentUser) {
          try { sessionStorage.setItem('padula_session_expired', 'true'); } catch {}
          addAuditLog('logout', `Session expired due to inactivity for ${currentUser.name} (${currentUser.role})`);
          setCurrentUser(null);
          setActiveView('login');
        }
      }, timeoutMs);
    };

    const activityEvents = ['mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    activityEvents.forEach(evt => window.addEventListener(evt, resetTimer));
    resetTimer();

    return () => {
      window.clearTimeout(timer);
      activityEvents.forEach(evt => window.removeEventListener(evt, resetTimer));
    };
  }, [currentUser, setCurrentUser, setActiveView, addAuditLog, settings?.security?.scorerSessionTimeoutMinutes, settings?.security?.sessionTimeoutMinutes]);

  // Dedicated One-Time Token Password Setup Page
  if (activeView === 'set-password') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <MockModeBanner />
        <SetPasswordPage onComplete={() => setActiveView('login')} />
      </div>
    );
  }

  // Fallback: Require mandatory password change on first login
  if (currentUser && currentUser.mustChangePassword && activeView !== 'public') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <MockModeBanner />
        <SetPasswordPage
          firstLoginMode={true}
          onComplete={() => setActiveView(currentUser.role === 'scorer' ? 'scorekeeper' : 'admin')}
        />
      </div>
    );
  }

  // Dedicated Mock Login Portal (available only in mock mode)
  if (activeView === 'mock-login') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <MockModeBanner />
        <MockLoginPage />
      </div>
    );
  }

  // Dedicated Hidden Director Temporary Portal
  if (activeView === 'director-login') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <MockModeBanner />
        <DirectorTempLoginPage onBackToPublic={() => setActiveView('public')} />
      </div>
    );
  }

  // If institutional login view is explicitly triggered
  if (activeView === 'login') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <MockModeBanner />
        <LoginPage onBackToPublic={() => setActiveView('public')} />
      </div>
    );
  }

  // When viewing public results or not logged in, render standalone public page
  if (activeView === 'public' || !currentUser) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <MockModeBanner />
        <GuestPublicPage />
      </div>
    );
  }

  const renderPage = () => {
    switch (activeView) {
      case 'live':              return <LiveScoreboard />;
      case 'admin':             return <AdminDashboard />;
      case 'announcements':     return <AnnouncementsPage />;
      case 'schedule':          return <SchedulePage />;
      case 'scorer-dashboard':  return <ScorerDashboard />;
      case 'scorekeeper':       return <ScorekeeperDashboard />;
      case 'registration':      return <RegistrationPage />;
      case 'player':
      case 'players':
      case 'player-list':       return <PlayerDashboard />;
      case 'player-stats':      return <PlayerStatsDashboard />;
      case 'setup-wizard':      return <SetupWizardPage />;
      case 'officials':               return <OfficialsHubPage />;
      case 'scorekeeper-assignments': return <ScorekeeperAssignmentsPage />;
      case 'event-setup':       return <EventSetupPage />;
      case 'teams':             return <RegistrationPage />;
      case 'bracket':           return <BracketPage />;
      case 'elimination-round': return <EliminationRoundPage />;
      case 'scorers':           return <TopScorersPage />;
      case 'analytics':         return <AnalyticsDashboard />;
      case 'archive':           return <AnalyticsDashboard initialTab="archive" />;
      case 'predictions':       return <AIPredictionsPage />;
      case 'access-requests':   return <AccessRequestsPage />;
      case 'settings':          return <SettingsPage />;
      case 'audit':             return <AuditLogPage />;

      default:
        switch (currentUser.role) {
          case 'director':
          case 'coordinator': return <AdminDashboard />;
          case 'scorer':      return <ScorekeeperDashboard />;
          default:            return <GuestPublicPage />;
        }
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <MockModeBanner />
      <div className="app-layout" style={{ flex: 1 }}>
        <Sidebar />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>
          <main className="main-content" style={{ paddingBottom: currentUser.role === 'scorer' ? 88 : undefined }}>
            <Suspense fallback={<PageLoader />}>
              {renderPage()}
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  );
}

function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <AppContent />
      <MiniGuideAvatar />
    </Suspense>
  );
}

export default App;
