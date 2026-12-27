import { useEffect, useMemo, useState } from 'react';
import { Play, Pause, RotateCcw, Database, Activity, Cpu, MonitorCheck } from 'lucide-react';
import type { ChartConfiguration } from 'chart.js/auto';
import {
  PIPELINE_NODES,
  type PipelineMode,
  type PipelineNodeMeta,
} from '../data/clinicalData';
import { ChartCanvas } from './ChartCanvas';

interface PipelineTabProps {
  isDark: boolean;
}

interface HdfsBlock {
  id: string;
  rack: 'Rack A' | 'Rack B' | 'Rack C';
  replica: 'Primary' | 'Replica 2' | 'Replica 3';
  sizeMb: number;
}

const HDFS_BLOCKS: HdfsBlock[] = [
  { id: 'blk_1041', rack: 'Rack A', replica: 'Primary', sizeMb: 128 },
  { id: 'blk_1041', rack: 'Rack B', replica: 'Replica 2', sizeMb: 128 },
  { id: 'blk_1041', rack: 'Rack C', replica: 'Replica 3', sizeMb: 128 },
  { id: 'blk_1042', rack: 'Rack B', replica: 'Primary', sizeMb: 128 },
  { id: 'blk_1042', rack: 'Rack C', replica: 'Replica 2', sizeMb: 128 },
  { id: 'blk_1042', rack: 'Rack A', replica: 'Replica 3', sizeMb: 128 },
];

export function PipelineTab({ isDark }: PipelineTabProps) {
  const [mode, setMode] = useState<PipelineMode>('hybrid');
  const [isSimulating, setIsSimulating] = useState<boolean>(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('hdfs');
  const [tick, setTick] = useState<number>(0);

  const [recordsProcessed, setRecordsProcessed] = useState<number>(108420);
  const [throughput, setThroughput] = useState<number>(14850);
  const [latencyMs, setLatencyMs] = useState<number>(184);
  const [executorMemGb, setExecutorMemGb] = useState<number>(36.4);
  const [activeBlockIdx, setActiveBlockIdx] = useState<number>(0);
  const [throughputHistory, setThroughputHistory] = useState<number[]>([
    13100, 13840, 14210, 13950, 14600, 15120, 14780, 14920, 14410, 14850, 15040, 14850,
  ]);

  useEffect(() => {
    if (!isSimulating) return;
    const timer = window.setInterval(() => {
      setTick((t) => t + 1);
      setActiveBlockIdx((prev) => (prev + 1) % 3);

      const baseRate = mode === 'stream' ? 4600 : mode === 'batch' ? 18400 : 15200;
      const jitter = Math.round((Math.random() - 0.45) * (mode === 'stream' ? 680 : 2100));
      const nextThroughput = Math.max(1200, baseRate + jitter);

      const baseLatency = mode === 'stream' ? 92 : mode === 'batch' ? 410 : 178;
      const nextLatency = Math.max(48, baseLatency + Math.round((Math.random() - 0.5) * 42));

      const baseMem = mode === 'stream' ? 28.5 : mode === 'batch' ? 42.8 : 36.4;
      const nextMem = Number(
        Math.min(47.2, Math.max(18.0, baseMem + (Math.random() - 0.5) * 4.2)).toFixed(1)
      );

      setThroughput(nextThroughput);
      setLatencyMs(nextLatency);
      setExecutorMemGb(nextMem);
      setRecordsProcessed((prev) => prev + Math.round(nextThroughput * 0.4));
      setThroughputHistory((prev) => [...prev.slice(1), nextThroughput]);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isSimulating, mode]);

  const handleReset = () => {
    setRecordsProcessed(108420);
    setThroughput(mode === 'stream' ? 4600 : mode === 'batch' ? 18400 : 14850);
    setLatencyMs(mode === 'stream' ? 92 : mode === 'batch' ? 410 : 184);
    setExecutorMemGb(mode === 'stream' ? 28.5 : mode === 'batch' ? 42.8 : 36.4);
    setThroughputHistory(
      Array(12).fill(mode === 'stream' ? 4600 : mode === 'batch' ? 18400 : 14850)
    );
    setTick(0);
  };

  const selectedNode: PipelineNodeMeta =
    PIPELINE_NODES.find((n) => n.id === selectedNodeId) ?? PIPELINE_NODES[2];

  const isKafkaActive = isSimulating && (mode === 'stream' || mode === 'hybrid');
  const isSqoopActive = isSimulating && (mode === 'batch' || mode === 'hybrid');

  const sparklineData: ChartConfiguration<'line'>['data'] = useMemo(
    () => ({
      labels: throughputHistory.map((_, idx) => `${idx - 11}s`),
      datasets: [
        {
          label: 'Records / sec',
          data: throughputHistory,
          borderColor: isDark ? '#2DD4BF' : '#0D9488',
          backgroundColor: isDark ? 'rgba(45, 212, 191, 0.14)' : 'rgba(13, 148, 136, 0.10)',
          borderWidth: 2,
          pointRadius: 0,
          tension: 0.35,
          fill: true,
        },
      ],
    }),
    [throughputHistory, isDark]
  );

  const sparklineOptions: ChartConfiguration<'line'>['options'] = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: true,
          backgroundColor: isDark ? '#0F172A' : '#1E293B',
          titleFont: { family: 'JetBrains Mono', size: 11 },
          bodyFont: { family: 'JetBrains Mono', size: 11 },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: isDark ? '#64748B' : '#94A3B8',
            font: { family: 'JetBrains Mono', size: 10 },
            maxTicksLimit: 4,
          },
        },
        y: {
          grid: {
            color: isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.06)',
          },
          ticks: {
            color: isDark ? '#64748B' : '#94A3B8',
            font: { family: 'JetBrains Mono', size: 10 },
            maxTicksLimit: 4,
            callback: (val) => `${(Number(val) / 1000).toFixed(0)}k`,
          },
        },
      },
    }),
    [isDark]
  );

  const renderNodeCard = (id: string, isActive: boolean) => {
    const node = PIPELINE_NODES.find((n) => n.id === id);
    if (!node) return null;
    const isSelected = selectedNodeId === node.id;

    return (
      <button
        type="button"
        onClick={() => setSelectedNodeId(node.id)}
        className={`w-full text-left rounded-lg border px-4 py-3.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 ${
          isSelected
            ? 'border-teal-600 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/35'
            : isActive
              ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-500/70'
              : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 opacity-70 hover:opacity-100'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {node.title}
          </span>
          <span
            className={`text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 ${
              isActive
                ? 'text-teal-700 dark:text-teal-300'
                : 'text-slate-500 dark:text-slate-500'
            }`}
          >
            {isActive ? 'Active' : 'Idle'}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 truncate">
          {node.subtitle}
        </p>
        <p className="mt-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {node.throughputLabel}
        </p>
      </button>
    );
  };

  return (
    <div className="space-y-6">
      {/* Control toolbar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Big Data Architecture &amp; Pipeline Simulator
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Interactive node-to-node simulation across Kafka/Sqoop ingestion, 3x replicated Hadoop HDFS blocks, Apache Spark on YARN, and clinical serving.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            role="group"
            aria-label="Ingestion mode"
          >
            {(
              [
                { id: 'hybrid', label: 'Hybrid' },
                { id: 'stream', label: 'Stream' },
                { id: 'batch', label: 'Batch' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mode === opt.id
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
            onClick={() => setIsSimulating((s) => !s)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 transition-colors whitespace-nowrap shrink-0"
          >
            {isSimulating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isSimulating ? 'Pause Ingestion' : 'Simulate Ingestion'}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Key cluster metrics — flat hairline grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            HDFS Replication Factor
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              3x
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              rack-aware
            </span>
          </div>
          <div className="mt-1.5 text-xs font-mono tabular-nums text-teal-700 dark:text-teal-400">
            {recordsProcessed.toLocaleString()} records indexed
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Spark Executor Memory
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {executorMemGb.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              / 48.0 GB
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-teal-600 dark:bg-teal-400 transition-transform duration-500 origin-left"
              style={{ transform: `scaleX(${Math.min(1, executorMemGb / 48)})` }}
            />
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Ingestion Throughput
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {throughput.toLocaleString()}
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              rec/sec
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Mode: {mode === 'hybrid' ? 'Kafka + Sqoop' : mode === 'stream' ? 'Kafka Stream' : 'Sqoop Batch'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            End-to-End Latency
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {latencyMs}
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              ms (p95)
            </span>
          </div>
          <div className="mt-1.5 text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {isSimulating ? `Batch cycle #${tick + 1} · Nominal` : 'Paused'}
          </div>
        </div>
      </div>

      {/* Interactive node-to-node flow diagram */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            End-to-End Data Flow Topology
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Select any node to inspect cluster configuration and throughput specs
          </div>
        </div>

        {/* 4-stage responsive pipeline flow with SVG connectors */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto_1.1fr_auto_0.9fr] gap-4 items-center">
          {/* Stage 1: Ingestion */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Activity className="w-3.5 h-3.5" />
              <span>01. Ingestion Layer</span>
            </div>
            {renderNodeCard('kafka', isKafkaActive)}
            {renderNodeCard('sqoop', isSqoopActive)}
          </div>

          {/* Animated connector 1 */}
          <div className="hidden lg:flex items-center justify-center w-10" aria-hidden="true">
            <svg viewBox="0 0 40 120" className="w-10 h-28 overflow-visible">
              <path
                d="M 0 32 C 20 32, 20 55, 40 55"
                fill="none"
                stroke={isKafkaActive ? (isDark ? '#2DD4BF' : '#0D9488') : isDark ? '#334155' : '#CBD5E1'}
                strokeWidth="2"
                className={isKafkaActive ? 'pipeline-flow-active' : ''}
              />
              <path
                d="M 0 88 C 20 88, 20 65, 40 65"
                fill="none"
                stroke={isSqoopActive ? (isDark ? '#38BDF8' : '#0284C7') : isDark ? '#334155' : '#CBD5E1'}
                strokeWidth="2"
                className={isSqoopActive ? 'pipeline-flow-active' : ''}
              />
            </svg>
          </div>

          {/* Stage 2: Storage */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Database className="w-3.5 h-3.5" />
              <span>02. Storage Layer</span>
            </div>
            {renderNodeCard('hdfs', isSimulating)}
            {renderNodeCard('hbase', isSimulating)}
          </div>

          {/* Animated connector 2 */}
          <div className="hidden lg:flex items-center justify-center w-10" aria-hidden="true">
            <svg viewBox="0 0 40 120" className="w-10 h-28 overflow-visible">
              <path
                d="M 0 40 C 20 40, 20 22, 40 22"
                fill="none"
                stroke={isKafkaActive ? (isDark ? '#2DD4BF' : '#0D9488') : isDark ? '#334155' : '#CBD5E1'}
                strokeWidth="2"
                className={isKafkaActive ? 'pipeline-flow-active' : ''}
              />
              <path
                d="M 0 60 C 20 60, 20 60, 40 60"
                fill="none"
                stroke={isSimulating ? (isDark ? '#38BDF8' : '#0284C7') : isDark ? '#334155' : '#CBD5E1'}
                strokeWidth="2"
                className={isSimulating ? 'pipeline-flow-active' : ''}
              />
              <path
                d="M 0 80 C 20 80, 20 98, 40 98"
                fill="none"
                stroke={isSqoopActive || isKafkaActive ? (isDark ? '#F59E0B' : '#D97706') : isDark ? '#334155' : '#CBD5E1'}
                strokeWidth="2"
                className={isSqoopActive || isKafkaActive ? 'pipeline-flow-active' : ''}
              />
            </svg>
          </div>

          {/* Stage 3: Processing */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Cpu className="w-3.5 h-3.5" />
              <span>03. Spark on YARN</span>
            </div>
            {renderNodeCard('spark-stream', isKafkaActive)}
            {renderNodeCard('spark-sql', isSimulating)}
            {renderNodeCard('spark-mllib', isSqoopActive || isKafkaActive)}
          </div>

          {/* Animated connector 3 */}
          <div className="hidden lg:flex items-center justify-center w-10" aria-hidden="true">
            <svg viewBox="0 0 40 120" className="w-10 h-28 overflow-visible">
              <path
                d="M 0 22 C 20 22, 20 55, 40 55"
                fill="none"
                stroke={isKafkaActive ? (isDark ? '#2DD4BF' : '#0D9488') : isDark ? '#334155' : '#CBD5E1'}
                strokeWidth="2"
                className={isKafkaActive ? 'pipeline-flow-active' : ''}
              />
              <path
                d="M 0 60 L 40 60"
                fill="none"
                stroke={isSimulating ? (isDark ? '#38BDF8' : '#0284C7') : isDark ? '#334155' : '#CBD5E1'}
                strokeWidth="2"
                className={isSimulating ? 'pipeline-flow-active' : ''}
              />
              <path
                d="M 0 98 C 20 98, 20 65, 40 65"
                fill="none"
                stroke={isSimulating ? (isDark ? '#F59E0B' : '#D97706') : isDark ? '#334155' : '#CBD5E1'}
                strokeWidth="2"
                className={isSimulating ? 'pipeline-flow-active' : ''}
              />
            </svg>
          </div>

          {/* Stage 4: Serving */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <MonitorCheck className="w-3.5 h-3.5" />
              <span>04. Serving Layer</span>
            </div>
            {renderNodeCard('dashboard', isSimulating)}
          </div>
        </div>

        {/* Live HDFS Rack Replication strip */}
        <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              HDFS DataNode Block Replication (128 MB Parquet Blocks · 3x Fault Tolerance)
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Write pipeline: {HDFS_BLOCKS[activeBlockIdx].rack} → {HDFS_BLOCKS[(activeBlockIdx + 1) % 3].rack} → {HDFS_BLOCKS[(activeBlockIdx + 2) % 3].rack}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {HDFS_BLOCKS.map((blk, i) => {
              const highlighted = isSimulating && i % 3 === activeBlockIdx;
              return (
                <div
                  key={`${blk.id}-${blk.rack}`}
                  className={`rounded-md border px-3 py-2 font-mono text-[11px] transition-colors ${
                    highlighted
                      ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 block-active'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{blk.id}</span>
                    <span>{blk.sizeMb}M</span>
                  </div>
                  <div className="mt-0.5 text-[10px] opacity-80">
                    {blk.rack} · {blk.replica}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom split: Selected node inspector + Live throughput sparkline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                {selectedNode.stage}
              </span>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {selectedNode.title}
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {selectedNode.configTitle}
            </span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {selectedNode.role}
          </p>

          <div className="mt-4 grid grid-cols-3 gap-4 py-3 border-y border-slate-100 dark:border-slate-800">
            {selectedNode.specs.map((spec) => (
              <div key={spec.label}>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{spec.label}</div>
                <div className="mt-0.5 text-xs font-mono font-medium text-slate-900 dark:text-slate-100">
                  {spec.value}
                </div>
              </div>
            ))}
          </div>

          <pre className="mt-4 flex-1 overflow-x-auto rounded-lg bg-slate-900 dark:bg-[#06090F] text-slate-100 p-4 text-xs font-mono leading-relaxed border border-slate-800">
            <code>{selectedNode.configSnippet}</code>
          </pre>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-col">
          <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Cluster Throughput (Last 12s)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Simulated records processed per second
              </p>
            </div>
            <span className="text-sm font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-400">
              {throughput.toLocaleString()}/s
            </span>
          </div>
          <div className="mt-4 flex-1 flex flex-col justify-center">
            <ChartCanvas
              type="line"
              data={sparklineData}
              options={sparklineOptions}
              height={220}
              ariaLabel="Live cluster ingestion throughput chart"
              updateMode="none"
            />
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>YARN Queue: healthcare-prod</span>
            <span className="font-mono tabular-nums">6 executors · 24 vCores</span>
          </div>
        </div>
      </div>
    </div>
  );
}
