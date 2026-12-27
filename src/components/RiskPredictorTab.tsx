import { useMemo, useState } from 'react';
import { RotateCcw, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ChartConfiguration } from 'chart.js/auto';
import {
  predictReadmission,
  READMISSION_PRESETS,
  type ReadmissionInput,
  type RiskModelType,
} from '../data/clinicalData';
import { ChartCanvas } from './ChartCanvas';

interface RiskPredictorTabProps {
  isDark: boolean;
}

const DEFAULT_INPUT: ReadmissionInput = READMISSION_PRESETS[1].input;

interface SliderField {
  key: keyof ReadmissionInput;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  hint: string;
}

const SLIDER_FIELDS: SliderField[] = [
  { key: 'age', label: 'Patient Age', unit: 'yrs', min: 18, max: 95, step: 1, hint: 'Higher risk >= 65 yrs' },
  { key: 'priorAdmissions', label: 'Prior Admissions (12m)', unit: 'visits', min: 0, max: 8, step: 1, hint: 'Strongest tree split feature' },
  { key: 'lengthOfStay', label: 'Length of Stay', unit: 'days', min: 1, max: 21, step: 1, hint: 'Index hospitalization duration' },
  { key: 'comorbidities', label: 'Comorbidity Count', unit: 'index', min: 0, max: 10, step: 1, hint: 'Charlson Comorbidity Index proxy' },
  { key: 'glucose', label: 'Blood Glucose', unit: 'mg/dL', min: 60, max: 350, step: 1, hint: 'Normal: 70–140 mg/dL' },
  { key: 'systolicBp', label: 'Systolic Blood Pressure', unit: 'mmHg', min: 75, max: 200, step: 1, hint: 'Target: 100–139 mmHg' },
  { key: 'medAdherence', label: 'Discharge Med Adherence', unit: '%', min: 15, max: 100, step: 1, hint: 'Refill / compliance score' },
];

export function RiskPredictorTab({ isDark }: RiskPredictorTabProps) {
  const [input, setInput] = useState<ReadmissionInput>(DEFAULT_INPUT);
  const [model, setModel] = useState<RiskModelType>('gbt');

  const prediction = useMemo(() => predictReadmission(input, model), [input, model]);

  const updateField = (key: keyof ReadmissionInput, value: number) => {
    setInput((prev) => ({ ...prev, [key]: value }));
  };

  const shapData: ChartConfiguration<'bar'>['data'] = useMemo(
    () => ({
      labels: prediction.contributions.map((c) => c.label),
      datasets: [
        {
          label: 'Impact on 30-Day Readmission Risk (pp)',
          data: prediction.contributions.map((c) => c.impact),
          backgroundColor: prediction.contributions.map((c) =>
            c.impact > 0
              ? isDark
                ? 'rgba(248, 113, 113, 0.82)'
                : 'rgba(220, 38, 38, 0.80)'
              : isDark
                ? 'rgba(45, 212, 191, 0.82)'
                : 'rgba(13, 148, 136, 0.82)'
          ),
          borderRadius: 4,
          barThickness: 18,
        },
      ],
    }),
    [prediction, isDark]
  );

  const shapOptions: ChartConfiguration<'bar'>['options'] = useMemo(
    () => ({
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: isDark ? '#0F172A' : '#1E293B',
          titleFont: { family: 'Plus Jakarta Sans', size: 11 },
          bodyFont: { family: 'JetBrains Mono', size: 11 },
          callbacks: {
            label: (ctx) => {
              const item = prediction.contributions[ctx.dataIndex];
              const sign = item.impact >= 0 ? '+' : '';
              return `${sign}${item.impact.toFixed(1)} pp (${item.detail})`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: {
            color: isDark ? 'rgba(148, 163, 184, 0.1)' : 'rgba(15, 23, 42, 0.06)',
          },
          ticks: {
            color: isDark ? '#94A3B8' : '#64748B',
            font: { family: 'JetBrains Mono', size: 10 },
            callback: (val) => `${Number(val) > 0 ? '+' : ''}${val} pp`,
          },
        },
        y: {
          grid: { display: false },
          ticks: {
            color: isDark ? '#CBD5E1' : '#334155',
            font: { family: 'Plus Jakarta Sans', size: 11 },
          },
        },
      },
    }),
    [prediction, isDark]
  );

  const gaugeData: ChartConfiguration<'doughnut'>['data'] = useMemo(
    () => ({
      labels: ['Predicted Risk', 'Remaining'],
      datasets: [
        {
          data: [prediction.probability, Math.max(0, 100 - prediction.probability)],
          backgroundColor: [
            prediction.tier === 'High'
              ? isDark
                ? '#F87171'
                : '#DC2626'
              : prediction.tier === 'Moderate'
                ? isDark
                  ? '#FBBF24'
                  : '#D97706'
                : isDark
                  ? '#2DD4BF'
                  : '#0D9488',
            isDark ? '#1E293B' : '#E2E8F0',
          ],
          borderWidth: 0,
        },
      ],
    }),
    [prediction, isDark]
  );

  const gaugeOptions: ChartConfiguration<'doughnut'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      rotation: -90,
      circumference: 180,
      cutout: '76%',
      plugins: {
        legend: { display: false },
        tooltip: { enabled: false },
      },
    }),
    []
  );

  return (
    <div className="space-y-6">
      {/* Header & Model Switcher */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Interactive Patient Risk Predictor (Spark MLlib Simulator)
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Real-time client-side 30-day readmission scoring mimicking trained Spark MLlib tree ensembles with SHAP-style feature attributions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            role="group"
            aria-label="Spark MLlib model selector"
          >
            {(
              [
                { id: 'gbt', label: 'GBT Ensemble' },
                { id: 'rf', label: 'Random Forest' },
                { id: 'lr', label: 'Logistic Reg' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setModel(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  model === opt.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setInput(DEFAULT_INPUT)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Main 2-column split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Clinical Inputs */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Clinical Feature Vector
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              7 input features
            </span>
          </div>

          {/* Preset Profiles */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {READMISSION_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setInput(preset.input)}
                className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-300 transition-colors whitespace-nowrap shrink-0"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="mt-5 space-y-5">
            {SLIDER_FIELDS.map((field) => {
              const val = input[field.key];
              return (
                <div key={field.key}>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor={`field-${field.key}`}
                      className="text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {field.label}
                    </label>
                    <div className="flex items-baseline gap-1 font-mono tabular-nums text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {val}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">{field.unit}</span>
                    </div>
                  </div>
                  <input
                    id={`field-${field.key}`}
                    type="range"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={val}
                    onChange={(e) => updateField(field.key, Number(e.target.value))}
                    className="clinical-slider w-full"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{field.hint}</span>
                    <span className="font-mono tabular-nums">
                      {field.min}–{field.max}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Score Output + SHAP Feature Importance */}
        <div className="lg:col-span-7 space-y-6">
          {/* Score Card */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-5 relative flex flex-col items-center">
                <div className="w-full max-w-[210px]">
                  <ChartCanvas
                    type="doughnut"
                    data={gaugeData}
                    options={gaugeOptions}
                    height={120}
                    ariaLabel={`30-day readmission risk gauge: ${prediction.probability} percent`}
                  />
                </div>
                <div className="-mt-11 text-center">
                  <div
                    className={`text-3xl font-semibold font-mono tabular-nums ${
                      prediction.tier === 'High'
                        ? 'text-rose-600 dark:text-rose-400'
                        : prediction.tier === 'Moderate'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    {prediction.probability.toFixed(1)}%
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    30-Day Readmission Risk
                  </div>
                </div>
              </div>

              <div className="sm:col-span-7 space-y-3">
                <div className="flex items-center gap-2">
                  {prediction.tier === 'High' ? (
                    <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                  ) : prediction.tier === 'Moderate' ? (
                    <Info className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                  )}
                  <span
                    className={`text-lg font-semibold ${
                      prediction.tier === 'High'
                        ? 'text-rose-700 dark:text-rose-300'
                        : prediction.tier === 'Moderate'
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-teal-700 dark:text-teal-300'
                    }`}
                  >
                    {prediction.tier} Risk Tier
                  </span>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  <div>
                    Active model:{' '}
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {prediction.modelName}
                    </span>
                  </div>
                  <div className="font-mono tabular-nums">
                    Holdout benchmark AUC-ROC: {prediction.modelAuc.toFixed(3)} · Cutoff tiers: Low &lt;28% / Moderate 28–54% / High &ge;55%
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Recommended Care Transition Plan
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {prediction.actions.map((act) => (
                      <li key={act}>{act}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* SHAP-Style Feature Importance Chart */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  SHAP-Style Feature Attribution Breakdown
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Red bars increase predicted readmission probability · Teal bars are protective
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Cohort baseline: 14.8%
              </span>
            </div>

            <div className="mt-4">
              <ChartCanvas
                type="bar"
                data={shapData}
                options={shapOptions}
                height={270}
                ariaLabel="SHAP-style horizontal bar chart of feature importances"
              />
            </div>

            <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
              Note: Client-side surrogate tree weights mirror a PySpark MLlib <code className="font-mono">GBTClassifier</code> / <code className="font-mono">RandomForestClassifier</code> trained on synthetic UCI Diabetes &amp; MIMIC-IV style cohorts.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
