import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Pause, Play, ShieldAlert } from 'lucide-react';
import type { ChartConfiguration } from 'chart.js/auto';
import { ICU_PATIENTS } from '../data/clinicalData';
import { ChartCanvas } from './ChartCanvas';

interface IcuTelemetryTabProps {
  isDark: boolean;
}

interface VitalSample {
  time: string;
  hr: number;
  sbp: number;
  spo2: number;
  lactate: number;
}

interface WindowAlert {
  id: number;
  timestamp: string;
  bed: string;
  score: number;
  level: 'Watch' | 'Critical';
  trigger: string;
}

const HISTORY_LEN = 24;

function formatClock(date: Date): string {
  return date.toTimeString().slice(0, 8);
}

function seedVitals(patientIdx: number): VitalSample[] {
  const p = ICU_PATIENTS[patientIdx];
  const now = Date.now();
  return Array.from({ length: HISTORY_LEN }, (_, idx) => {
    const t = new Date(now - (HISTORY_LEN - 1 - idx) * 2000);
    return {
      time: formatClock(t),
      hr: Math.round(p.baselineHr + Math.sin(idx * 0.5) * 3 + (Math.random() - 0.5) * 2),
      sbp: Math.round(p.baselineSbp + Math.cos(idx * 0.4) * 3 + (Math.random() - 0.5) * 3),
      spo2: Math.min(100, Math.round(p.baselineSpo2 + (Math.random() - 0.5) * 1.4)),
      lactate: Number(Math.max(0.6, p.baselineLactate + (Math.random() - 0.5) * 0.16).toFixed(2)),
    };
  });
}

function computeSepsisScore(v: VitalSample): number {
  let score = 8;
  if (v.hr > 90) score += Math.min(24, (v.hr - 90) * 0.65);
  if (v.sbp < 105) score += Math.min(26, (105 - v.sbp) * 0.95);
  if (v.spo2 < 95) score += Math.min(22, (95 - v.spo2) * 2.8);
  if (v.lactate > 2.0) score += Math.min(28, (v.lactate - 2.0) * 11.5);
  return Math.min(98, Math.max(4, Math.round(score)));
}

export function IcuTelemetryTab({ isDark }: IcuTelemetryTabProps) {
  const [patientIdx, setPatientIdx] = useState<number>(1);
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [deterioration, setDeterioration] = useState<boolean>(false);
  const [samples, setSamples] = useState<VitalSample[]>(() => seedVitals(1));
  const [alerts, setAlerts] = useState<WindowAlert[]>([]);
  const alertCounterRef = useRef<number>(1);
  const lastAlertTimeRef = useRef<number>(0);

  const patient = ICU_PATIENTS[patientIdx];

  const handleSelectPatient = (idx: number) => {
    setPatientIdx(idx);
    setDeterioration(false);
    setSamples(seedVitals(idx));
    setAlerts([]);
  };

  useEffect(() => {
    if (!isStreaming) return;
    const timer = window.setInterval(() => {
      setSamples((prev) => {
        const last = prev[prev.length - 1];
        const targetHr = deterioration ? patient.baselineHr + 44 : patient.baselineHr;
        const targetSbp = deterioration ? Math.max(76, patient.baselineSbp - 34) : patient.baselineSbp;
        const targetSpo2 = deterioration ? Math.max(86, patient.baselineSpo2 - 7) : patient.baselineSpo2;
        const targetLactate = deterioration
          ? Math.min(4.8, patient.baselineLactate + 2.4)
          : patient.baselineLactate;

        const nextSample: VitalSample = {
          time: formatClock(new Date()),
          hr: Math.round(last.hr + (targetHr - last.hr) * 0.34 + (Math.random() - 0.5) * 3.5),
          sbp: Math.round(last.sbp + (targetSbp - last.sbp) * 0.34 + (Math.random() - 0.5) * 3.2),
          spo2: Math.min(
            100,
            Math.max(83, Number((last.spo2 + (targetSpo2 - last.spo2) * 0.3 + (Math.random() - 0.5) * 0.8).toFixed(1)))
          ),
          lactate: Number(
            Math.min(
              5.4,
              Math.max(0.6, last.lactate + (targetLactate - last.lactate) * 0.28 + (Math.random() - 0.5) * 0.14)
            ).toFixed(2)
          ),
        };

        const nextScore = computeSepsisScore(nextSample);
        const now = Date.now();
        if (nextScore >= 42 && now - lastAlertTimeRef.current > 3500) {
          lastAlertTimeRef.current = now;
          const triggers: string[] = [];
          if (nextSample.hr > 100) triggers.push(`HR ${nextSample.hr} bpm`);
          if (nextSample.sbp < 100) triggers.push(`SBP ${nextSample.sbp} mmHg`);
          if (nextSample.spo2 < 92) triggers.push(`SpO2 ${nextSample.spo2}%`);
          if (nextSample.lactate >= 2.0) triggers.push(`Lactate ${nextSample.lactate} mmol/L`);

          const entry: WindowAlert = {
            id: alertCounterRef.current++,
            timestamp: nextSample.time,
            bed: patient.bed,
            score: nextScore,
            level: nextScore >= 65 ? 'Critical' : 'Watch',
            trigger: triggers.join(' · ') || 'Composite drift',
          };
          setAlerts((old) => [entry, ...old].slice(0, 6));
        }

        return [...prev.slice(1), nextSample];
      });
    }, 1200);

    return () => window.clearInterval(timer);
  }, [isStreaming, deterioration, patient]);

  const latest = samples[samples.length - 1];
  const sepsisScore = computeSepsisScore(latest);
  const statusTier: 'Nominal' | 'Watch' | 'Critical' =
    sepsisScore >= 65 ? 'Critical' : sepsisScore >= 38 ? 'Watch' : 'Nominal';

  const qsofaCount =
    (latest.sbp <= 100 ? 1 : 0) +
    (latest.hr >= 105 ? 1 : 0) +
    (latest.spo2 <= 92 ? 1 : 0);

  const labels = useMemo(() => samples.map((s) => s.time), [samples]);
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.09)' : 'rgba(15, 23, 42, 0.06)';
  const tickColor = isDark ? '#94A3B8' : '#64748B';

  const hrSbpData: ChartConfiguration<'line'>['data'] = useMemo(
    () => ({
      labels,
      datasets: [
        {
          label: 'Heart Rate (bpm)',
          data: samples.map((s) => s.hr),
          borderColor: isDark ? '#F87171' : '#DC2626',
          backgroundColor: isDark ? 'rgba(248, 113, 113, 0.12)' : 'rgba(220, 38, 38, 0.08)',
          borderWidth: 2,
          pointRadius: 0,
          tension: 0.25,
          fill: false,
        },
        {
          label: 'Systolic BP (mmHg)',
          data: samples.map((s) => s.sbp),
          borderColor: isDark ? '#2DD4BF' : '#0D9488',
          backgroundColor: isDark ? 'rgba(45, 212, 191, 0.12)' : 'rgba(13, 148, 136, 0.08)',
          borderWidth: 2,
          pointRadius: 0,
          tension: 0.25,
          fill: false,
        },
        {
          label: 'Hypotension Threshold (100 mmHg)',
          data: samples.map(() => 100),
          borderColor: isDark ? 'rgba(251, 191, 36, 0.55)' : 'rgba(217, 119, 6, 0.55)',
          borderWidth: 1.5,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false,
        },
      ],
    }),
    [labels, samples, isDark]
  );

  const hrSbpOptions: ChartConfiguration<'line'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          align: 'start',
          labels: {
            color: tickColor,
            boxWidth: 12,
            usePointStyle: false,
            font: { family: 'Plus Jakarta Sans', size: 11 },
          },
        },
        tooltip: {
          backgroundColor: isDark ? '#0F172A' : '#1E293B',
          titleFont: { family: 'JetBrains Mono', size: 11 },
          bodyFont: { family: 'JetBrains Mono', size: 11 },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: tickColor,
            font: { family: 'JetBrains Mono', size: 10 },
            maxTicksLimit: 6,
          },
        },
        y: {
          min: 60,
          max: 155,
          grid: { color: gridColor },
          ticks: {
            color: tickColor,
            font: { family: 'JetBrains Mono', size: 10 },
          },
        },
      },
    }),
    [gridColor, tickColor, isDark]
  );

  const spo2Data: ChartConfiguration<'line'>['data'] = useMemo(
    () => ({
      labels,
      datasets: [
        {
          label: 'SpO2 (%)',
          data: samples.map((s) => s.spo2),
          borderColor: isDark ? '#38BDF8' : '#0284C7',
          backgroundColor: isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(2, 132, 199, 0.08)',
          borderWidth: 2,
          pointRadius: 0,
          tension: 0.25,
          fill: true,
        },
        {
          label: 'Alert Threshold (92%)',
          data: samples.map(() => 92),
          borderColor: isDark ? 'rgba(248, 113, 113, 0.6)' : 'rgba(220, 38, 38, 0.55)',
          borderWidth: 1.5,
          borderDash: [4, 4],
          pointRadius: 0,
          fill: false,
        },
      ],
    }),
    [labels, samples, isDark]
  );

  const spo2Options: ChartConfiguration<'line'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: isDark ? '#0F172A' : '#1E293B',
          titleFont: { family: 'JetBrains Mono', size: 11 },
          bodyFont: { family: 'JetBrains Mono', size: 11 },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: tickColor, font: { family: 'JetBrains Mono', size: 10 }, maxTicksLimit: 5 },
        },
        y: {
          min: 82,
          max: 101,
          grid: { color: gridColor },
          ticks: { color: tickColor, font: { family: 'JetBrains Mono', size: 10 } },
        },
      },
    }),
    [gridColor, tickColor, isDark]
  );

  const lactateData: ChartConfiguration<'line'>['data'] = useMemo(
    () => ({
      labels,
      datasets: [
        {
          label: 'Serum Lactate (mmol/L)',
          data: samples.map((s) => s.lactate),
          borderColor: isDark ? '#FBBF24' : '#D97706',
          backgroundColor: isDark ? 'rgba(251, 191, 36, 0.14)' : 'rgba(217, 119, 6, 0.08)',
          borderWidth: 2,
          pointRadius: 0,
          tension: 0.25,
          fill: true,
        },
        {
          label: 'Sepsis-3 Threshold (2.0)',
          data: samples.map(() => 2.0),
          borderColor: isDark ? 'rgba(248, 113, 113, 0.6)' : 'rgba(220, 38, 38, 0.55)',
          borderWidth: 1.5,
          borderDash: [4, 4],
          pointRadius: 0,
          fill: false,
        },
      ],
    }),
    [labels, samples, isDark]
  );

  const lactateOptions: ChartConfiguration<'line'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: isDark ? '#0F172A' : '#1E293B',
          titleFont: { family: 'JetBrains Mono', size: 11 },
          bodyFont: { family: 'JetBrains Mono', size: 11 },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: tickColor, font: { family: 'JetBrains Mono', size: 10 }, maxTicksLimit: 5 },
        },
        y: {
          min: 0.5,
          max: 5.5,
          grid: { color: gridColor },
          ticks: { color: tickColor, font: { family: 'JetBrains Mono', size: 10 } },
        },
      },
    }),
    [gridColor, tickColor, isDark]
  );

  return (
    <div className="space-y-6">
      {/* Header + controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Real-Time ICU Telemetry &amp; Sepsis Early Warning
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Simulated Apache Spark Structured Streaming · 10-second micro-batch · 60-second sliding window alert scoring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div
            className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            role="group"
            aria-label="ICU patient bed selector"
          >
            {ICU_PATIENTS.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectPatient(idx)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  patientIdx === idx
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {p.bed}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsStreaming((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {isStreaming ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isStreaming ? 'Pause Stream' : 'Resume Stream'}
          </button>

          <button
            type="button"
            onClick={() => setDeterioration((d) => !d)}
            aria-pressed={deterioration}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              deterioration
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 text-white'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            {deterioration ? 'Resolve Deterioration Event' : 'Trigger Clinical Deterioration Event'}
          </button>
        </div>
      </div>

      {/* Patient metadata strip (unboxed text, zero pills) */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
        <span className="font-semibold text-slate-900 dark:text-slate-100">{patient.bed}</span>
        <span aria-hidden="true">·</span>
        <span>{patient.name}</span>
        <span aria-hidden="true">·</span>
        <span>{patient.age} yrs</span>
        <span aria-hidden="true">·</span>
        <span>{patient.ward}</span>
        <span aria-hidden="true">·</span>
        <span>{patient.diagnosis}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono">Synthetic telemetry for academic simulation</span>
      </div>

      {/* Automated Spark Streaming Alert Banner (single hairline border, semantic label + icon) */}
      <div
        className={`rounded-xl border p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between transition-colors ${
          statusTier === 'Critical'
            ? 'border-rose-300 dark:border-rose-800 bg-rose-50/75 dark:bg-rose-950/30'
            : statusTier === 'Watch'
              ? 'border-amber-300 dark:border-amber-800 bg-amber-50/75 dark:bg-amber-950/25'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
        }`}
      >
        <div className="flex items-start gap-3.5">
          {statusTier === 'Critical' ? (
            <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          ) : statusTier === 'Watch' ? (
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-sm font-semibold ${
                  statusTier === 'Critical'
                    ? 'text-rose-800 dark:text-rose-300'
                    : statusTier === 'Watch'
                      ? 'text-amber-800 dark:text-amber-300'
                      : 'text-emerald-800 dark:text-emerald-300'
                }`}
              >
                {statusTier === 'Critical'
                  ? 'Critical Sepsis Alert — Spark Streaming Window Breach'
                  : statusTier === 'Watch'
                    ? 'Elevated Sepsis Watch — Monitoring Trend Drift'
                    : 'Nominal Vitals — No Active Deterioration Alert'}
              </span>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Composite proxy criteria: {qsofaCount}/3 flagged
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300 max-w-3xl">
              {statusTier === 'Critical'
                ? 'Recommended action (Sepsis-3 Hour-1 Bundle): Obtain blood cultures & STAT repeat lactate, initiate broad-spectrum empiric IV antibiotics, administer 30 mL/kg crystalloid bolus for hypotension/lactate >= 4 mmol/L, and alert ICU attending immediately.'
                : statusTier === 'Watch'
                  ? 'Recommended action: Increase bedside vital polling frequency to q15min, verify urine output and peripheral perfusion, and prepare sepsis screening labs.'
                  : 'Continue routine telemetry monitoring via Kafka topic icu.vitals.raw.v2. Toggle "Trigger Clinical Deterioration Event" to simulate a sepsis onset curve.'}
            </p>
          </div>
        </div>

        <div className="shrink-0 lg:text-right border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-200/70 dark:border-slate-700/70">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Sepsis Risk Score
          </div>
          <div
            className={`text-3xl font-semibold font-mono tabular-nums ${
              statusTier === 'Critical'
                ? 'text-rose-700 dark:text-rose-300'
                : statusTier === 'Watch'
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {sepsisScore}
            <span className="text-sm font-normal text-slate-500 dark:text-slate-400 ml-1">
              / 100
            </span>
          </div>
        </div>
      </div>

      {/* Live Numeric Vitals Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Heart Rate</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                latest.hr > 105
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-slate-50'
              }`}
            >
              {latest.hr}
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">bpm</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Ref: 60–100 bpm</div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Systolic Blood Pressure</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                latest.sbp < 100
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-slate-50'
              }`}
            >
              {latest.sbp}
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">mmHg</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Alert below 100 mmHg</div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Oxygen Saturation (SpO2)</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                latest.spo2 < 92
                  ? 'text-rose-600 dark:text-rose-400'
                  : latest.spo2 < 95
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-900 dark:text-slate-50'
              }`}
            >
              {latest.spo2}
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">%</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Ref: 95–100%</div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Serum Lactate</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                latest.lactate >= 2.0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-slate-50'
              }`}
            >
              {latest.lactate.toFixed(2)}
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">mmol/L</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Sepsis-3 cutoff: &ge; 2.0</div>
        </div>
      </div>

      {/* Primary Multi-Line Chart: HR + SBP */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Hemodynamic Stream: Heart Rate &amp; Systolic Blood Pressure
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Synchronized sliding-window vital trace updated every 1.2 seconds
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Latest sample: {latest.time}
          </span>
        </div>
        <ChartCanvas
          type="line"
          data={hrSbpData}
          options={hrSbpOptions}
          height={250}
          ariaLabel="Live heart rate and systolic blood pressure chart"
          updateMode="none"
        />
      </div>

      {/* Secondary charts side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              SpO2 Oxygen Saturation Trend (%)
            </h2>
            <span className="text-xs font-mono text-rose-600 dark:text-rose-400">
              Threshold 92%
            </span>
          </div>
          <ChartCanvas
            type="line"
            data={spo2Data}
            options={spo2Options}
            height={200}
            ariaLabel="Live SpO2 oxygen saturation chart"
            updateMode="none"
          />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Serum Lactate Trend (mmol/L)
            </h2>
            <span className="text-xs font-mono text-rose-600 dark:text-rose-400">
              Threshold 2.0 mmol/L
            </span>
          </div>
          <ChartCanvas
            type="line"
            data={lactateData}
            options={lactateOptions}
            height={200}
            ariaLabel="Live serum lactate chart"
            updateMode="none"
          />
        </div>
      </div>

      {/* Window alert history table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Spark Streaming Window Alert Log
          </h2>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {alerts.length} recorded in session
          </span>
        </div>
        {alerts.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No threshold breaches logged for {patient.bed}. Trigger a clinical deterioration event to generate real-time Spark Streaming window alerts.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-5 font-medium">Window End</th>
                  <th className="py-2.5 px-4 font-medium">Bed</th>
                  <th className="py-2.5 px-4 font-medium">Severity</th>
                  <th className="py-2.5 px-4 font-medium">Trigger Criteria</th>
                  <th className="py-2.5 px-5 font-medium text-right">Risk Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {alerts.map((a) => (
                  <tr
                    key={a.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {a.timestamp}
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 dark:text-slate-100 font-medium">
                      {a.bed}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-medium ${
                        a.level === 'Critical'
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {a.level}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {a.trigger}
                    </td>
                    <td className="py-2.5 px-5 font-mono tabular-nums text-right font-semibold text-slate-900 dark:text-slate-100">
                      {a.score} / 100
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
