import React, { useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BookOpen,
  CalendarCheck,
  Flame,
  GraduationCap,
  LayoutDashboard,
  Library,
  Menu,
  MessageSquareText,
  Mic,
  Moon,
  PenLine,
  Settings,
  Snowflake,
  Sparkles,
  Sun,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getDueWords, getTodayISO } from '../services/storageService';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tutor', label: 'AI English Tutor', icon: MessageSquareText },
  { to: '/grammar', label: 'Grammar Practice', icon: GraduationCap },
  { to: '/vocabulary', label: 'Vocabulary Builder', icon: Library },
  { to: '/writing', label: 'Writing Studio', icon: PenLine },
  { to: '/speaking', label: 'Speaking Lab', icon: Mic },
  { to: '/reading', label: 'Reading Room', icon: BookOpen },
  { to: '/daily-challenge', label: 'Daily Challenge', icon: CalendarCheck },
  { to: '/smart-tools', label: 'Smart Tools', icon: Sparkles },
  { to: '/settings', label: 'Settings & Data', icon: Settings },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { state, aiStatus, updatePreferences } = useApp();
  const location = useLocation();
  const today = getTodayISO();

  const dueVocabCount = useMemo(
    () => getDueWords(state.savedWords, today).length,
    [state.savedWords, today]
  );

  const dailyChallengeDoneCount = useMemo(() => {
    const dc = state.dailyChallenges[today];
    if (!dc) return 0;
    return [dc.vocabDone, dc.grammarDone, dc.writingDone, dc.speakingDone].filter(Boolean).length;
  }, [state.dailyChallenges, today]);

  const isCurrentlyDark =
    state.preferences.theme === 'dark' ||
    (state.preferences.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const toggleDarkLight = () => {
    updatePreferences({ theme: isCurrentlyDark ? 'light' : 'dark' });
  };

  const currentNav = NAV_ITEMS.find((n) => n.to === location.pathname);

  const getBadgeForPath = (path: string) => {
    if (path === '/vocabulary' && dueVocabCount > 0) {
      return `${dueVocabCount} due`;
    }
    if (path === '/daily-challenge') {
      return `${dailyChallengeDoneCount}/4`;
    }
    return null;
  };

  const SidebarContent = (
    <div className="flex flex-col h-full justify-between p-4">
      <div className="space-y-5">
        {/* Brand */}
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white font-bold flex items-center justify-center shadow-sm">
              Lx
            </div>
            <div>
              <div className="font-bold text-base leading-tight tracking-tight">Lexora</div>
              <div className="text-[11px] text-[var(--text-muted)]">Personal English AI</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-[var(--bg-subtle)]"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
            const badge = getBadgeForPath(to);
            return (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{label}</span>
                    </span>
                    {badge && (
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom AI & Level Status Card */}
      <div className="space-y-3 pt-4 border-t border-[var(--border-default)]">
        <div className="surface-subtle rounded-xl p-3 text-xs space-y-1.5">
          <div className="flex items-center justify-between font-semibold">
            <span>DeepSeek Proxy</span>
            {aiStatus.reachable ? (
              <span className="inline-flex items-center gap-1 text-emerald-500">
                <Wifi className="w-3.5 h-3.5" /> Live
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-500">
                <WifiOff className="w-3.5 h-3.5" /> Offline Mode
              </span>
            )}
          </div>
          <p className="text-[11px] text-[var(--text-muted)] leading-snug">
            {aiStatus.reachable
              ? 'Connected securely via Cloudflare Worker.'
              : 'All modules work with built-in drills. Connect Worker for live AI.'}
          </p>
        </div>

        <div className="flex items-center justify-between px-1 text-xs text-[var(--text-muted)]">
          <span className="capitalize font-medium">Level: {state.preferences.level}</span>
          <div className="flex items-center gap-2.5">
            <span
              className="inline-flex items-center gap-1 font-semibold text-sky-500"
              title="Streak Freezes available"
            >
              <Snowflake className="w-3.5 h-3.5" /> {state.streakFreezes}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-amber-500">
              <Flame className="w-3.5 h-3.5" /> {state.currentStreak}d
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)] pb-16 lg:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[var(--border-default)] bg-[var(--bg-surface)] sticky top-0 h-screen overflow-y-auto">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile Slide-out Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-[var(--bg-surface)] border-r border-[var(--border-default)] transform transition-transform duration-200 lg:hidden overflow-y-auto ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {SidebarContent}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 border-b border-[var(--border-default)] bg-[var(--bg-surface)]/90 backdrop-blur flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-xl hover:bg-[var(--bg-subtle)]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold truncate">
              {currentNav?.label ?? 'Lexora'}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() =>
                updatePreferences({ easyHints: !state.preferences.easyHints })
              }
              className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                state.preferences.easyHints
                  ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-600 dark:text-indigo-400'
                  : 'border-[var(--border-default)] text-[var(--text-muted)]'
              }`}
              title="Toggle Easy English memory hints"
            >
              Easy Hints: {state.preferences.easyHints ? 'On' : 'Off'}
            </button>

            <div
              className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-full surface-subtle text-xs font-semibold text-sky-500"
              title="Streak Freezes protect your streak if you miss 1 day"
            >
              <Snowflake className="w-3.5 h-3.5" />
              <span>{state.streakFreezes}</span>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full surface-subtle text-xs font-semibold">
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              <span>{state.xp} XP</span>
            </div>

            <button
              type="button"
              onClick={toggleDarkLight}
              className="p-2 rounded-xl border border-[var(--border-default)] hover:bg-[var(--bg-subtle)] transition-colors"
              aria-label="Toggle color theme"
              title={isCurrentlyDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isCurrentlyDark ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Quick-Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed bottom-0 inset-x-0 z-30 lg:hidden h-16 px-2 border-t border-[var(--border-default)] bg-[var(--bg-surface)]/95 backdrop-blur grid grid-cols-5 items-center"
      >
        {[
          { to: '/', label: 'Home', icon: LayoutDashboard },
          { to: '/tutor', label: 'Tutor', icon: MessageSquareText },
          { to: '/vocabulary', label: 'Vocab', icon: Library },
          { to: '/writing', label: 'Write', icon: PenLine },
        ].map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium py-1 rounded-xl ${
                isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-[var(--text-muted)]'
              }`
            }
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium py-1 text-[var(--text-muted)]"
        >
          <Menu className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
};
