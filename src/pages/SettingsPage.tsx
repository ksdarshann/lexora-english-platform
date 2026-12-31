import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { LearningLevel, NativeLanguage, ThemeMode } from '../types';

export const SettingsPage: React.FC = () => {
  const {
    state,
    aiStatus,
    refreshAIStatus,
    updatePreferences,
    exportBackup,
    importBackup,
    resetAllProgress,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleDownloadBackup = () => {
    const json = exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lexora-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Backup exported successfully.');
    setErrorMessage(null);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importBackup(text);
      setStatusMessage('Learning data imported and restored.');
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to import backup file.');
      setStatusMessage(null);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Personalization */}
      <section className="surface-card p-5 space-y-5">
        <h2 className="text-lg font-bold">Learning Preferences</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-[var(--text-muted)]">Your Name</span>
            <input
              type="text"
              value={state.preferences.userName}
              onChange={(e) => updatePreferences({ userName: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-default)] bg-transparent"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-[var(--text-muted)]">Learning Level</span>
            <select
              value={state.preferences.level}
              onChange={(e) =>
                updatePreferences({ level: e.target.value as LearningLevel })
              }
              className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)]"
            >
              <option value="beginner">Beginner (A1–A2)</option>
              <option value="intermediate">Intermediate (B1–B2)</option>
              <option value="advanced">Advanced (C1–C2)</option>
            </select>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              Daily Learning Goal
            </span>
            <select
              value={state.preferences.dailyGoalMinutes}
              onChange={(e) =>
                updatePreferences({ dailyGoalMinutes: Number(e.target.value) })
              }
              className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)]"
            >
              <option value={10}>10 minutes / day</option>
              <option value={20}>20 minutes / day</option>
              <option value={30}>30 minutes / day</option>
              <option value={45}>45 minutes / day</option>
            </select>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-[var(--text-muted)]">Theme</span>
            <select
              value={state.preferences.theme}
              onChange={(e) => updatePreferences({ theme: e.target.value as ThemeMode })}
              className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)]"
            >
              <option value="system">System Default</option>
              <option value="light">Light Mode</option>
              <option value="dark">Dark Mode</option>
            </select>
          </label>
          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              Optional AI Helper Language
            </span>
            <select
              value={state.preferences.nativeLanguage}
              onChange={(e) =>
                updatePreferences({ nativeLanguage: e.target.value as NativeLanguage })
              }
              className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)]"
            >
              <option value="none">English Only (Default)</option>
              <option value="kannada">Kannada</option>
              <option value="tamil">Tamil</option>
              <option value="telugu">Telugu</option>
              <option value="malayalam">Malayalam</option>
              <option value="hindi">Hindi</option>
            </select>
          </label>
        </div>

        <label className="flex items-center justify-between p-3.5 rounded-xl surface-subtle cursor-pointer">
          <div>
            <div className="text-sm font-semibold">Easy English Memory Hints</div>
            <div className="text-xs text-[var(--text-muted)]">
              Show short plain-English memory clues and usage tips across lessons.
            </div>
          </div>
          <input
            type="checkbox"
            checked={state.preferences.easyHints}
            onChange={(e) => updatePreferences({ easyHints: e.target.checked })}
            className="w-4 h-4 accent-indigo-600"
          />
        </label>
      </section>

      {/* AI Proxy Security Status */}
      <section className="surface-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-500" />
            <h2 className="text-base font-bold">DeepSeek Secure Proxy Status</h2>
          </div>
          <button
            type="button"
            onClick={() => void refreshAIStatus()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-subtle text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Re-check
          </button>
        </div>
        <div className="surface-subtle rounded-xl p-4 text-xs space-y-1.5">
          <div>
            <strong>Proxy Endpoint:</strong>{' '}
            {aiStatus.proxyUrl || 'Not configured (VITE_AI_PROXY_URL)'}
          </div>
          <div>
            <strong>Connection:</strong>{' '}
            {aiStatus.reachable
              ? 'Connected to Cloudflare Worker'
              : 'Offline / Built-in Practice Mode'}
          </div>
          {aiStatus.lastError && (
            <div className="text-amber-600 dark:text-amber-400">{aiStatus.lastError}</div>
          )}
          <p className="text-[var(--text-muted)] pt-1">
            Security guarantee: Your DeepSeek API key is never stored in frontend JavaScript or browser localStorage. It lives solely as an encrypted secret inside Cloudflare Workers.
          </p>
        </div>
      </section>

      {/* Local Data Export / Import */}
      <section className="surface-card p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold">Local Progress &amp; Backup</h2>
          <p className="text-xs text-[var(--text-muted)]">
            All vocabulary, streaks, quiz results, and journal entries are saved in your browser. Export regularly to back up across devices.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
          >
            <Download className="w-4 h-4" /> Export JSON Backup
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--border-default)] text-xs font-semibold hover:bg-[var(--bg-subtle)]"
          >
            <Upload className="w-4 h-4" /> Import JSON Backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-rose-500 border border-rose-500/30 text-xs font-semibold hover:bg-rose-500/10"
            >
              <Trash2 className="w-4 h-4" /> Reset All Data
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  resetAllProgress();
                  setConfirmReset(false);
                  setStatusMessage('All local progress has been reset.');
                }}
                className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 rounded-xl surface-subtle text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {statusMessage && (
          <div className="flex items-center gap-2 text-xs text-emerald-500">
            <CheckCircle2 className="w-4 h-4" /> {statusMessage}
          </div>
        )}
        {errorMessage && <div className="text-xs text-rose-500">{errorMessage}</div>}
      </section>
    </div>
  );
};
