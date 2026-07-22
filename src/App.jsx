import { Suspense, lazy } from 'react';
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import ProtectedRoute from '@/components/ProtectedRoute';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import BlockedAccountError from '@/components/BlockedAccountError';
import ScrollToTop from './components/ScrollToTop';
// Landing page loads eagerly — it's the most visited route
import LandingV2 from './pages/LandingV2';
import AssinaturaEmail from './pages/AssinaturaEmail';
const GuiaChamadosUsuario = lazy(() => import('./pages/GuiaChamadosUsuario'));
const GuiaChamadosGestor = lazy(() => import('./pages/GuiaChamadosGestor'));
// All other pages are code-split for faster initial load
const SentixIA = lazy(() => import('./pages/SentixIA'));
const Servicos = lazy(() => import('./pages/Servicos'));
const Sobre = lazy(() => import('./pages/Sobre'));
const Contato = lazy(() => import('./pages/Contato'));
const Artigos = lazy(() => import('./pages/Artigos'));
const ArtigoDetalhe = lazy(() => import('./pages/ArtigoDetalhe'));
const IntranetLayout = lazy(() => import('./components/tecin/IntranetLayout'));
const IntranetDashboard = lazy(() => import('./pages/intranet/IntranetDashboard'));
const Ativos = lazy(() => import('./pages/intranet/Ativos'));
const MonitoringDashboard = lazy(() => import('./pages/intranet/MonitoringDashboard'));
const BackupService = lazy(() => import('./pages/intranet/BackupService'));
const Seguranca = lazy(() => import('./pages/intranet/Seguranca'));
const Divulgacao = lazy(() => import('./pages/intranet/Divulgacao'));
const Empresas = lazy(() => import('./pages/intranet/Empresas'));
const ClientDetail = lazy(() => import('./pages/intranet/ClientDetail'));
const ShareManager = lazy(() => import('./pages/intranet/ShareManager'));
const UserManagement = lazy(() => import('./pages/intranet/UserManagement'));
const AgentChat = lazy(() => import('./pages/intranet/AgentChat'));
const MeuCofre = lazy(() => import('./pages/intranet/MeuCofre'));
const Agenda = lazy(() => import('./pages/intranet/Agenda'));
const MobileLayout = lazy(() => import('./components/mobile/MobileLayout'));
const MobileDashboard = lazy(() => import('./pages/mobile/MobileDashboard'));
const MobileClientDetail = lazy(() => import('./pages/mobile/MobileClientDetail'));
const MobileServiceQueue = lazy(() => import('./pages/mobile/MobileServiceQueue'));
const MobileMonitoring = lazy(() => import('./pages/mobile/MobileMonitoring'));
const MobileAgentChat = lazy(() => import('./pages/mobile/MobileAgentChat'));
const MobileSeguranca = lazy(() => import('./pages/mobile/MobileSeguranca'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const OAuthCallback = lazy(() => import('./pages/OAuthCallback'));

const PageSpinner = () => (
  <div className="fixed inset-0 flex items-center justify-center">
    <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
  </div>
);

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'account_blocked') {
      return <BlockedAccountError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <Suspense fallback={<PageSpinner />}>
    <Routes>
      {/* Add your page Route elements here */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/oauth-callback" element={<OAuthCallback />} />
      <Route path="/" element={<LandingV2 />} />
      <Route path="/sentix-ia" element={<SentixIA />} />
      <Route path="/assinatura-email" element={<AssinaturaEmail />} />
      <Route path="/servicos" element={<Servicos />} />
      <Route path="/sobre" element={<Sobre />} />
      <Route path="/contato" element={<Contato />} />
      <Route path="/artigos" element={<Artigos />} />
      <Route path="/artigos/:slug" element={<ArtigoDetalhe />} />
      <Route path="/guia-usuario" element={<GuiaChamadosUsuario />} />
      <Route path="/guia-gestor" element={<GuiaChamadosGestor />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route element={<MobileLayout />}>
          <Route path="/m/ativos" element={<Ativos />} />
          <Route path="/m" element={<MobileDashboard />} />
          <Route path="/m/clientes/:id" element={<MobileClientDetail />} />
          <Route path="/m/fila" element={<MobileServiceQueue />} />
          <Route path="/m/monitoramento" element={<MobileMonitoring />} />
          <Route path="/m/seguranca" element={<MobileSeguranca />} />
          <Route path="/m/backup" element={<BackupService />} />
          <Route path="/m/assistente" element={<MobileAgentChat />} />
          <Route path="/m/compartilhar" element={<ShareManager />} />
          <Route path="/m/usuarios" element={<UserManagement />} />
          <Route path="/m/cofre" element={<MeuCofre />} />
          <Route path="/m/empresas" element={<Empresas />} />
          <Route path="/m/agenda" element={<Agenda />} />
        </Route>
        <Route element={<IntranetLayout />}>
          <Route path="/intranet" element={<IntranetDashboard />} />
          <Route path="/intranet/ativos" element={<Ativos />} />
          <Route path="/intranet/monitoramento" element={<MonitoringDashboard />} />
          <Route path="/intranet/backup" element={<BackupService />} />
          <Route path="/intranet/seguranca" element={<Seguranca />} />
          <Route path="/intranet/divulgacao" element={<Divulgacao />} />
          <Route path="/intranet/empresas" element={<Empresas />} />
          <Route path="/intranet/clientes/:id" element={<ClientDetail />} />
          <Route path="/intranet/compartilhar" element={<ShareManager />} />
          <Route path="/intranet/usuarios" element={<UserManagement />} />
          <Route path="/intranet/assistente" element={<AgentChat />} />
          <Route path="/intranet/cofre" element={<MeuCofre />} />
          <Route path="/intranet/agenda" element={<Agenda />} />
        </Route>
        {/* Mobile routes */}
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </Suspense>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
