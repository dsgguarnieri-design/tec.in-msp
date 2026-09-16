import { Suspense, lazy, useEffect } from 'react';
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import ProtectedRoute from '@/components/ProtectedRoute';
import RequirePermission from '@/components/tecin/RequirePermission';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { DemoModeProvider } from '@/contexts/DemoModeContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import BlockedAccountError from '@/components/BlockedAccountError';
import ScrollToTop from './components/ScrollToTop';
import SkipLink from './components/accessibility/SkipLink';
import AccessibilityToolbar from './components/accessibility/AccessibilityToolbar';
import { AccessibilityProvider } from './contexts/AccessibilityContext';
// Landing page loads eagerly — it's the most visited route
import LandingV2 from './pages/LandingV2';
import AssinaturaEmail from './pages/AssinaturaEmail';
const GuiaChamadosUsuario = lazy(() => import('./pages/GuiaChamadosUsuario'));
const GuiaChamadosGestor = lazy(() => import('./pages/GuiaChamadosGestor'));
// All other pages are code-split for faster initial load
const SentixIA = lazy(() => import('./pages/SentixIA'));
const CloudComputing = lazy(() => import('./pages/CloudComputing'));
const BackupGerenciado = lazy(() => import('./pages/BackupGerenciado'));
const Acessibilidade = lazy(() => import('./pages/Acessibilidade'));
const TIVerde = lazy(() => import('./pages/TIVerde'));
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
const Patrimonio = lazy(() => import('./pages/intranet/Patrimonio'));
const SustainabilityDashboard = lazy(() => import('./pages/intranet/SustainabilityDashboard'));
const MobileLayout = lazy(() => import('./components/mobile/MobileLayout'));
const MobileDashboard = lazy(() => import('./pages/mobile/MobileDashboard'));
const MobileClientDetail = lazy(() => import('./pages/mobile/MobileClientDetail'));
const MobileServiceQueue = lazy(() => import('./pages/mobile/MobileServiceQueue'));
const MobileMonitoring = lazy(() => import('./pages/mobile/MobileMonitoring'));
const MobileAgentChat = lazy(() => import('./pages/mobile/MobileAgentChat'));
const MobilePatrimonio = lazy(() => import('./pages/mobile/MobilePatrimonio'));
const MobileSeguranca = lazy(() => import('./pages/mobile/MobileSeguranca'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const OAuthCallback = lazy(() => import('./pages/OAuthCallback'));

const PageSpinner = () => (
  <div className="fixed inset-0 flex items-center justify-center" role="status" aria-live="polite">
    <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" aria-hidden="true"></div>
    <span className="sr-only">Carregando página</span>
  </div>
);

const AuthenticatedApp = () => {
  const { user, isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  // Conversão SIGNUP (Google Ads): dispara no primeiro render autenticado de
  // um cadastro recém-criado — o cadastro conclui fora das páginas do app
  // (OTP/Google redirecionam de volta autenticados), então este é o ponto
  // confiável de disparo.
  useEffect(() => {
    if (typeof window === 'undefined' || !user || !user.id) return;
    // brand-new signup, not a returning login: created_date within the
    // delayed OTP/resend window (Google/social signups are near-instant)
    const createdDate = String(user.created_date || '');
    const createdDateUtc = /(?:Z|[+-]\d{2}:?\d{2})$/.test(createdDate)
      ? createdDate
      : createdDate + 'Z';
    const createdAtMs = Date.parse(createdDateUtc);
    const isNewSignup = Number.isFinite(createdAtMs) &&
      Date.now() - createdAtMs < 24 * 60 * 60 * 1000;
    const key = '_aw_signup_fired_AW-18455806124/dsteCJ7sjvocEKyBteBE_' + user.id;
    if (!isNewSignup || localStorage.getItem(key)) return;
    // gtag may not exist yet (App's bootstrap effect runs after this child
    // effect), so retry briefly rather than skipping for good
    let tries = 0;
    const fire = () => {
      if (!window.gtag) { if (tries++ < 20) setTimeout(fire, 250); return; }
      // re-check inside the callback: a remount can start a second
      // retry loop that also passed the guard before gtag existed
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
      window.gtag('event', 'conversion', {
        send_to: 'AW-18455806124/dsteCJ7sjvocEKyBteBE',
        transaction_id: user.id,
      });
    };
    fire();
  }, [user]);

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center" role="status" aria-live="polite">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" aria-hidden="true"></div>
        <span className="sr-only">Verificando acesso</span>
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
      <Route path="/cloud" element={<CloudComputing />} />
      <Route path="/backup" element={<BackupGerenciado />} />
      <Route path="/acessibilidade" element={<Acessibilidade />} />
      <Route path="/ti-verde" element={<TIVerde />} />
      <Route path="/assinatura-email" element={<AssinaturaEmail />} />
      <Route path="/sobre" element={<Sobre />} />
      <Route path="/contato" element={<Contato />} />
      <Route path="/artigos" element={<Artigos />} />
      <Route path="/artigos/:slug" element={<ArtigoDetalhe />} />
      <Route path="/guia-usuario" element={<GuiaChamadosUsuario />} />
      <Route path="/guia-gestor" element={<GuiaChamadosGestor />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route element={<MobileLayout />}>
          <Route path="/m/ativos" element={<RequirePermission permission="assets.read"><Ativos /></RequirePermission>} />
          <Route path="/m" element={<RequirePermission permission="dashboard.read"><MobileDashboard /></RequirePermission>} />
          <Route path="/m/clientes/:id" element={<MobileClientDetail />} />
          <Route path="/m/fila" element={<MobileServiceQueue />} />
          <Route path="/m/monitoramento" element={<RequirePermission permission="monitoring.read"><MobileMonitoring /></RequirePermission>} />
          <Route path="/m/seguranca" element={<RequirePermission permission="security.read"><MobileSeguranca /></RequirePermission>} />
          <Route path="/m/backup" element={<RequirePermission permission="backup.read"><BackupService /></RequirePermission>} />
          <Route path="/m/assistente" element={<RequirePermission permission="agent.use"><MobileAgentChat /></RequirePermission>} />
          <Route path="/m/compartilhar" element={<RequirePermission permission={["clients.write","users.write"]}><ShareManager /></RequirePermission>} />
          <Route path="/m/usuarios" element={<RequirePermission permission="users.read"><UserManagement /></RequirePermission>} />
          <Route path="/m/cofre" element={<RequirePermission permission="vault.read"><MeuCofre /></RequirePermission>} />
          <Route path="/m/empresas" element={<RequirePermission permission="clients.read"><Empresas /></RequirePermission>} />
          <Route path="/m/agenda" element={<RequirePermission permission="agenda.read"><Agenda /></RequirePermission>} />
          <Route path="/m/patrimonio" element={<RequirePermission permission="patrimonio.read"><MobilePatrimonio /></RequirePermission>} />
          <Route path="/m/sustentabilidade" element={<RequirePermission permission="sustainability.read"><SustainabilityDashboard /></RequirePermission>} />
        </Route>
        <Route element={<IntranetLayout />}>
          <Route path="/intranet" element={<RequirePermission permission="dashboard.read"><IntranetDashboard /></RequirePermission>} />
          <Route path="/intranet/ativos" element={<RequirePermission permission="assets.read"><Ativos /></RequirePermission>} />
          <Route path="/intranet/monitoramento" element={<RequirePermission permission="monitoring.read"><MonitoringDashboard /></RequirePermission>} />
          <Route path="/intranet/backup" element={<RequirePermission permission="backup.read"><BackupService /></RequirePermission>} />
          <Route path="/intranet/seguranca" element={<RequirePermission permission="security.read"><Seguranca /></RequirePermission>} />
          <Route path="/intranet/divulgacao" element={<RequirePermission permission="divulgacao.read"><Divulgacao /></RequirePermission>} />
          <Route path="/intranet/empresas" element={<RequirePermission permission="clients.read"><Empresas /></RequirePermission>} />
          <Route path="/intranet/clientes/:id" element={<ClientDetail />} />
          <Route path="/intranet/compartilhar" element={<RequirePermission permission={["clients.write","users.write"]}><ShareManager /></RequirePermission>} />
          <Route path="/intranet/usuarios" element={<RequirePermission permission="users.read"><UserManagement /></RequirePermission>} />
          <Route path="/intranet/assistente" element={<RequirePermission permission="agent.use"><AgentChat /></RequirePermission>} />
          <Route path="/intranet/cofre" element={<RequirePermission permission="vault.read"><MeuCofre /></RequirePermission>} />
          <Route path="/intranet/agenda" element={<RequirePermission permission="agenda.read"><Agenda /></RequirePermission>} />
          <Route path="/intranet/patrimonio" element={<RequirePermission permission="patrimonio.read"><Patrimonio /></RequirePermission>} />
          <Route path="/intranet/sustentabilidade" element={<RequirePermission permission="sustainability.read"><SustainabilityDashboard /></RequirePermission>} />
        </Route>
        {/* Mobile routes */}
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </Suspense>
  );
};


function App() {
  // Bootstrap do gtag (Google Ads) — instalado uma única vez por sessão
  useEffect(() => {
    if (typeof window === 'undefined' || window.__gads_loaded) return;
    window.__gads_loaded = true;
    window.dataLayer = window.dataLayer || [];
    const inIframe = (() => { try { return window.self !== window.top; } catch { return true; } })();
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
      if (inIframe) {
        try {
          const args = Array.prototype.slice.call(arguments);
          const cmd = args[0];
          window.parent.postMessage({
            type: 'base44_gtag_event',
            event: {
              source: 'gtag',
              timestamp: new Date().toLocaleTimeString(),
              command: cmd,
              params: args.slice(1),
              type: cmd === 'event' ? (args[1] || 'event') : cmd,
            },
          }, '*');
        } catch (_e) { /* relay must not break gtag */ }
      }
    };
    const s = document.createElement('script');
    s.src = 'https://www.googletagmanager.com/gtag/js?id=AW-18455806124';
    s.async = true;
    document.head.appendChild(s);
    window.gtag('js', new Date());
    window.gtag('config', 'AW-18455806124', { send_page_view: false });
  }, []);

  return (
    <AccessibilityProvider>
      <AuthProvider>
        <DemoModeProvider>
          <QueryClientProvider client={queryClientInstance}>
            <Router>
              <SkipLink />
              <ScrollToTop />
              <AuthenticatedApp />
              <AccessibilityToolbar />
            </Router>
            <Toaster />
          </QueryClientProvider>
        </DemoModeProvider>
      </AuthProvider>
    </AccessibilityProvider>
  )
}

export default App