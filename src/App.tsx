import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AppProvider } from './context/AppContext';
import { DailyChallengePage } from './pages/DailyChallengePage';
import { DashboardPage } from './pages/DashboardPage';
import { GrammarPage } from './pages/GrammarPage';
import { ReadingPage } from './pages/ReadingPage';
import { SettingsPage } from './pages/SettingsPage';
import { SmartToolsPage } from './pages/SmartToolsPage';
import { SpeakingPage } from './pages/SpeakingPage';
import { TutorPage } from './pages/TutorPage';
import { VocabularyPage } from './pages/VocabularyPage';
import { WritingPage } from './pages/WritingPage';

export const App: React.FC = () => {
  return (
    <AppProvider>
      <HashRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/tutor" element={<TutorPage />} />
            <Route path="/grammar" element={<GrammarPage />} />
            <Route path="/vocabulary" element={<VocabularyPage />} />
            <Route path="/writing" element={<WritingPage />} />
            <Route path="/speaking" element={<SpeakingPage />} />
            <Route path="/reading" element={<ReadingPage />} />
            <Route path="/daily-challenge" element={<DailyChallengePage />} />
            <Route path="/smart-tools" element={<SmartToolsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </HashRouter>
    </AppProvider>
  );
};

export default App;
