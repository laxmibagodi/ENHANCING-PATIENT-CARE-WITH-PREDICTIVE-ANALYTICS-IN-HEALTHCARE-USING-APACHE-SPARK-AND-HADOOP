import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { PipelineTab } from './components/PipelineTab';
import { IcuTelemetryTab } from './components/IcuTelemetryTab';
import { RiskPredictorTab } from './components/RiskPredictorTab';
import { PopulationSqlTab } from './components/PopulationSqlTab';
import { ReadmeDocsTab } from './components/ReadmeDocsTab';

type TabId = 'pipeline' | 'telemetry' | 'predictor' | 'cohort' | 'readme';

const NAV_ITEMS: { id: TabId; label: string }[] = [
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'telemetry', label: 'ICU Telemetry' },
  { id: 'predictor', label: 'Risk Predictor' },
  { id: 'cohort', label: 'Population SQL' },
  { id: 'readme', label: 'README' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('pipeline');
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('carespark-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore storage restrictions
    }
    return true;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('carespark-theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage restrictions
    }
  }, [isDark]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070B12] dark:text-slate-100 transition-colors">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B111C]/95 backdrop-blur-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('pipeline')}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-500"
          >
            CareSpark
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            className="hidden md:flex items-center gap-6"
            aria-label="Primary dashboard views"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-500 ${
                    active
                      ? 'text-teal-700 dark:text-teal-300'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-teal-600 dark:bg-teal-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single theme action */}
          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
        </div>

        {/* Compact mobile navigation row */}
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 overflow-x-auto">
          <div className="flex items-center gap-1 px-3 py-2 min-w-max">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main content viewport */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-8">
        {activeTab === 'pipeline' && <PipelineTab isDark={isDark} />}
        {activeTab === 'telemetry' && <IcuTelemetryTab isDark={isDark} />}
        {activeTab === 'predictor' && <RiskPredictorTab isDark={isDark} />}
        {activeTab === 'cohort' && <PopulationSqlTab isDark={isDark} />}
        {activeTab === 'readme' && <ReadmeDocsTab />}
      </main>

      {/* Quiet footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B111C]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Enhancing Patient Care with Predictive Analytics in Healthcare Using Apache Spark and Hadoop
          </span>
          <span>Synthetic data simulator · Academic capstone project</span>
        </div>
      </footer>
    </div>
  );
}
