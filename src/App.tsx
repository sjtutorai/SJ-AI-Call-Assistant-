import { useEffect, useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Bot,
  Mic,
  Phone,
  BookOpen,
  History,
  BarChart3,
  Settings,
  Menu,
  X,
  Sun,
  Moon,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandLogo } from './components/BrandLogo';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { FirstLaunchPermissionModal } from './components/FirstLaunchPermissionModal';
import { WorkspaceProvider } from './lib/workspaceStore';
import { DashboardView, type NavRoute } from './views/DashboardView';
import { AgentsView } from './views/AgentsView';
import { LiveConsoleView, type ConsoleMode } from './views/LiveConsoleView';
import { PhoneNumbersView } from './views/PhoneNumbersView';
import { KnowledgeBaseView } from './views/KnowledgeBaseView';
import { CallsView } from './views/CallsView';
import { AnalyticsView } from './views/AnalyticsView';
import { SettingsView } from './views/SettingsView';

interface NavItem {
  id: NavRoute;
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'agents', label: 'AI Agents', icon: Bot },
  { id: 'live', label: 'Live Voice', icon: Mic },
  { id: 'calls', label: 'Call History', icon: History },
  { id: 'knowledge', label: 'Knowledge Base', icon: BookOpen },
  { id: 'numbers', label: 'Phone Numbers', icon: Phone },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function AppShell() {
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [testAgentId, setTestAgentId] = useState<string | null>(null);
  const [liveMode, setLiveMode] = useState<ConsoleMode>('chat');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('sj_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('sj_theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const handleNavigate = (next: NavRoute) => {
    if (next === 'live') setLiveMode('chat');
    setRoute(next);
    setMobileMenuOpen(false);
  };

  const handleTestAgent = (agentId: string) => {
    setTestAgentId(agentId);
    setLiveMode('chat');
    setRoute('live');
    setMobileMenuOpen(false);
  };

  const handleTestRingFlow = () => {
    setLiveMode('ring_flow');
    setRoute('live');
    setMobileMenuOpen(false);
  };

  const currentNav = NAV_ITEMS.find((item) => item.id === route) ?? NAV_ITEMS[0];

  let mainContent: ReactNode;
  switch (route) {
    case 'dashboard':
      mainContent = (
        <DashboardView
          onNavigate={handleNavigate}
          onTestAgent={handleTestAgent}
          onTestRingFlow={handleTestRingFlow}
        />
      );
      break;
    case 'agents':
      mainContent = <AgentsView onTestAgent={handleTestAgent} />;
      break;
    case 'live':
      mainContent = <LiveConsoleView initialAgentId={testAgentId} initialMode={liveMode} />;
      break;
    case 'numbers':
      mainContent = <PhoneNumbersView onTestRingFlow={handleTestRingFlow} />;
      break;
    case 'knowledge':
      mainContent = <KnowledgeBaseView />;
      break;
    case 'calls':
      mainContent = <CallsView />;
      break;
    case 'analytics':
      mainContent = <AnalyticsView />;
      break;
    case 'settings':
      mainContent = <SettingsView theme={theme} onToggleTheme={toggleTheme} />;
      break;
  }

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-[var(--border-subtle)]">
          <BrandLogo size="sm" />
        </div>

        <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#3978FF] text-white'
                    : 'text-muted-token hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[82vw] bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] flex flex-col h-full z-10">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <BrandLogo size="sm" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg hover:bg-[var(--bg-elevated)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                      active
                        ? 'bg-[#3978FF] text-white'
                        : 'text-muted-token hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-4 sm:px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-sm font-semibold truncate">
              {currentNav.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 rounded-lg hover:bg-[var(--bg-elevated)] text-muted-token hover:text-[var(--text-primary)] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('live')}
              className="px-3.5 py-1.5 rounded-lg bg-[#3978FF] hover:bg-[#2d66e6] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Live Console
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto pb-20 lg:pb-10">
          {mainContent}
        </main>
        <OfflineIndicator />
        <FirstLaunchPermissionModal />

        {/* Compact Mobile Bottom Nav */}
        <nav
          aria-label="Quick mobile navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 h-14 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] grid grid-cols-5 z-30"
        >
          {[
            { id: 'dashboard' as NavRoute, label: 'Home', icon: LayoutDashboard },
            { id: 'agents' as NavRoute, label: 'Agents', icon: Bot },
            { id: 'live' as NavRoute, label: 'Voice', icon: Mic },
            { id: 'calls' as NavRoute, label: 'Calls', icon: History },
            { id: 'settings' as NavRoute, label: 'Settings', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                  active ? 'text-[#3978FF]' : 'text-muted-token'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceProvider>
        <AppShell />
      </WorkspaceProvider>
    </ErrorBoundary>
  );
}
