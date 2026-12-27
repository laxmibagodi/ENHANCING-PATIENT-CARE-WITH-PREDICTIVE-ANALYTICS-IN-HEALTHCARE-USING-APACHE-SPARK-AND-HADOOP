import { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { ChartConfiguration } from 'chart.js/auto';
import {
  DEPARTMENT_COHORTS,
  getSparkSqlForDepartment,
  type DepartmentKey,
} from '../data/clinicalData';
import { ChartCanvas } from './ChartCanvas';

interface PopulationSqlTabProps {
  isDark: boolean;
}

const DEPARTMENTS: DepartmentKey[] = [
  'All',
  'Cardiology',
  'ICU',
  'General Medicine',
  'Oncology',
];

export function PopulationSqlTab({ isDark }: PopulationSqlTabProps) {
  const [department, setDepartment] = useState<DepartmentKey>('All');
  const [horizon, setHorizon] = useState<7 | 14>(7);
  const [copiedSql, setCopiedSql] = useState<boolean>(false);

  const cohort = DEPARTMENT_COHORTS[department];
  const occupancySeries = horizon === 7 ? cohort.occupancy7d : cohort.occupancy14d;
  const peakOccupancy = Math.max(...occupancySeries);
  const peakBedsNeeded = Math.round((peakOccupancy / 100) * cohort.capacityBeds);
  const sqlQuery = getSparkSqlForDepartment(department, horizon);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(sqlQuery);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 1800);
    } catch {
      // Clipboard API may be blocked in restricted iframes
    }
  };

  const dayLabels = useMemo(
    () =>
      Array.from({ length: horizon }, (_, idx) =>
        idx === 0 ? 'Today' : `Day +${idx}`
      ),
    [horizon]
  );

  const gridColor = isDark ? 'rgba(148, 163, 184, 0.09)' : 'rgba(15, 23, 42, 0.06)';
  const tickColor = isDark ? '#94A3B8' : '#64748B';

  const occupancyData: ChartConfiguration<'line'>['data'] = useMemo(
    () => ({
      labels: dayLabels,
      datasets: [
        {
          label: 'Predicted Bed Occupancy (%)',
          data: occupancySeries,
          borderColor: isDark ? '#2DD4BF' : '#0D9488',
          backgroundColor: isDark ? 'rgba(45, 212, 191, 0.14)' : 'rgba(13, 148, 136, 0.10)',
          borderWidth: 2.5,
          pointRadius: 3,
          pointBackgroundColor: isDark ? '#2DD4BF' : '#0D9488',
          tension: 0.3,
          fill: true,
        },
        {
          label: 'Surge Capacity Threshold (92%)',
          data: dayLabels.map(() => 92),
          borderColor: isDark ? 'rgba(248, 113, 113, 0.7)' : 'rgba(220, 38, 38, 0.65)',
          borderWidth: 1.5,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false,
        },
      ],
    }),
    [dayLabels, occupancySeries, isDark]
  );

  const occupancyOptions: ChartConfiguration<'line'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          align: 'start',
          labels: {
            color: tickColor,
            boxWidth: 12,
            font: { family: 'Plus Jakarta Sans', size: 11 },
          },
        },
        tooltip: {
          backgroundColor: isDark ? '#0F172A' : '#1E293B',
          titleFont: { family: 'Plus Jakarta Sans', size: 11 },
          bodyFont: { family: 'JetBrains Mono', size: 11 },
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${Number(ctx.parsed.y).toFixed(1)}%`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: tickColor, font: { family: 'JetBrains Mono', size: 10 } },
        },
        y: {
          min: 70,
          max: 100,
          grid: { color: gridColor },
          ticks: {
            color: tickColor,
            font: { family: 'JetBrains Mono', size: 10 },
            callback: (val) => `${val}%`,
          },
        },
      },
    }),
    [gridColor, tickColor, isDark]
  );

  const stratData: ChartConfiguration<'bar'>['data'] = useMemo(
    () => ({
      labels: cohort.chronicStratification.map((c) => c.condition),
      datasets: [
        {
          label: 'Low Risk',
          data: cohort.chronicStratification.map((c) => c.low),
          backgroundColor: isDark ? 'rgba(45, 212, 191, 0.78)' : 'rgba(13, 148, 136, 0.82)',
          borderRadius: 2,
        },
        {
          label: 'Moderate Risk',
          data: cohort.chronicStratification.map((c) => c.moderate),
          backgroundColor: isDark ? 'rgba(251, 191, 36, 0.78)' : 'rgba(217, 119, 6, 0.80)',
          borderRadius: 2,
        },
        {
          label: 'High Risk',
          data: cohort.chronicStratification.map((c) => c.high),
          backgroundColor: isDark ? 'rgba(248, 113, 113, 0.82)' : 'rgba(220, 38, 38, 0.82)',
          borderRadius: 2,
        },
      ],
    }),
    [cohort, isDark]
  );

  const stratOptions: ChartConfiguration<'bar'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          align: 'start',
          labels: {
            color: tickColor,
            boxWidth: 12,
            font: { family: 'Plus Jakarta Sans', size: 11 },
          },
        },
        tooltip: {
          backgroundColor: isDark ? '#0F172A' : '#1E293B',
          titleFont: { family: 'Plus Jakarta Sans', size: 11 },
          bodyFont: { family: 'JetBrains Mono', size: 11 },
        },
      },
      scales: {
        x: {
          stacked: true,
          grid: { display: false },
          ticks: { color: tickColor, font: { family: 'Plus Jakarta Sans', size: 11 } },
        },
        y: {
          stacked: true,
          grid: { color: gridColor },
          ticks: {
            color: tickColor,
            font: { family: 'JetBrains Mono', size: 10 },
            callback: (val) => `${(Number(val) / 1000).toFixed(0)}k`,
          },
        },
      },
    }),
    [gridColor, tickColor, isDark]
  );

  const summaryRows = (['Cardiology', 'ICU', 'General Medicine', 'Oncology'] as DepartmentKey[]).map(
    (k) => DEPARTMENT_COHORTS[k]
  );

  return (
    <div className="space-y-6">
      {/* Header + Filter Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Population Cohort &amp; Resource Forecasting (Spark SQL)
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Aggregating 108,420 simulated HDFS Parquet patient encounters to forecast ICU bed occupancy and chronic disease risk stratification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            role="group"
            aria-label="Forecast horizon"
          >
            {([7, 14] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setHorizon(d)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  horizon === d
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {d}-Day Forecast
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Department Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
          Department:
        </span>
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          role="group"
          aria-label="Filter by hospital department"
        >
          {DEPARTMENTS.map((dept) => (
            <button
              key={dept}
              type="button"
              onClick={() => setDepartment(dept)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                department === dept
                  ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {dept === 'All' ? 'All Departments' : dept}
            </button>
          ))}
        </div>
      </div>

      {/* Cohort KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            HDFS Cohort Records
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {cohort.records.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Parquet partitions ({cohort.label})
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Peak {horizon}-Day Occupancy
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                peakOccupancy >= 92
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-slate-50'
              }`}
            >
              {peakOccupancy.toFixed(1)}%
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {peakBedsNeeded}/{cohort.capacityBeds} beds
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {peakOccupancy >= 92 ? 'Surge threshold exceeded' : 'Within staffed capacity'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            High-Risk Chronic Share
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {cohort.highRiskShare.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            30d readmission rate: {cohort.readmissionRate.toFixed(1)}%
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Mean Projected LOS
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {cohort.avgLos.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">days</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Spark SQL avg over cohort
          </div>
        </div>
      </div>

      {/* Charts grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Predicted {horizon}-Day ICU Bed Occupancy
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {cohort.label} · Capacity baseline {cohort.capacityBeds} beds
              </p>
            </div>
          </div>
          <ChartCanvas
            type="line"
            data={occupancyData}
            options={occupancyOptions}
            height={260}
            ariaLabel="Predicted ICU bed occupancy chart"
          />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Chronic Disease Risk Stratification
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Patient counts grouped by Spark MLlib risk tier
              </p>
            </div>
          </div>
          <ChartCanvas
            type="bar"
            data={stratData}
            options={stratOptions}
            height={260}
            ariaLabel="Chronic disease risk stratification stacked bar chart"
          />
        </div>
      </div>

      {/* Department summary table + Spark SQL query */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Department Capacity &amp; Risk Summary
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Click row to filter
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-5 font-medium">Department</th>
                  <th className="py-2.5 px-3 font-medium text-right">Records</th>
                  <th className="py-2.5 px-3 font-medium text-right">Current Occ.</th>
                  <th className="py-2.5 px-3 font-medium text-right">High-Risk %</th>
                  <th className="py-2.5 px-5 font-medium text-right">Avg LOS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {summaryRows.map((row) => {
                  const selected = department === row.key;
                  return (
                    <tr
                      key={row.key}
                      onClick={() => setDepartment(row.key)}
                      className={`cursor-pointer transition-colors ${
                        selected
                          ? 'bg-teal-50/70 dark:bg-teal-950/35'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">
                        {row.label}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-right text-slate-600 dark:text-slate-300">
                        {row.records.toLocaleString()}
                      </td>
                      <td
                        className={`py-3 px-3 font-mono tabular-nums text-right font-medium ${
                          row.currentOccupancy >= 90
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {row.currentOccupancy.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-right text-slate-700 dark:text-slate-300">
                        {row.highRiskShare.toFixed(1)}%
                      </td>
                      <td className="py-3 px-5 font-mono tabular-nums text-right text-slate-600 dark:text-slate-300">
                        {row.avgLos.toFixed(1)} d
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Spark SQL Query Inspector
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Catalyst optimizer · Partition pruning active
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedSql ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedSql ? 'Copied' : 'Copy SQL'}
            </button>
          </div>
          <pre className="mt-3 flex-1 overflow-x-auto rounded-lg bg-slate-900 dark:bg-[#06090F] text-slate-100 p-4 text-[11px] font-mono leading-relaxed border border-slate-800">
            <code>{sqlQuery}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
