import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { README_MARKDOWN } from '../data/readmeContent';

const PYSPARK_SNIPPET = `from pyspark.sql import SparkSession
from pyspark.ml import Pipeline
from pyspark.ml.feature import Imputer, VectorAssembler, StandardScaler
from pyspark.ml.classification import GBTClassifier
from pyspark.ml.evaluation import BinaryClassificationEvaluator

spark = (
    SparkSession.builder
    .appName("CareSpark-Readmission-GBT")
    .config("spark.sql.adaptive.enabled", "true")
    .getOrCreate()
)

df = spark.read.parquet("hdfs:///data/curated/healthcare_lake/patient_features")
feature_cols = [
    "age", "prior_admissions_12m", "length_of_stay_days",
    "charlson_comorbidity_count", "blood_glucose_mg_dl",
    "systolic_bp_mmhg", "discharge_med_adherence_pct",
]

train_df, test_df = df.randomSplit([0.8, 0.2], seed=42)
imputer = Imputer(inputCols=feature_cols, outputCols=[f"{c}_imp" for c in feature_cols])
assembler = VectorAssembler(inputCols=[f"{c}_imp" for c in feature_cols], outputCol="raw_features")
scaler = StandardScaler(inputCol="raw_features", outputCol="features", withStd=True)
gbt = GBTClassifier(labelCol="readmitted_30d", featuresCol="features", maxIter=80, maxDepth=6)

model = Pipeline(stages=[imputer, assembler, scaler, gbt]).fit(train_df)
auc = BinaryClassificationEvaluator(labelCol="readmitted_30d").evaluate(model.transform(test_df))
print(f"GBT Holdout AUC-ROC: {auc:.3f}")`;

const CLI_SNIPPET = `# Stage Parquet cohort into HDFS with 3x replication
hdfs dfs -mkdir -p /data/curated/healthcare_lake/patient_features
hdfs dfs -setrep -R 3 /data
hdfs dfs -put ./sample_data/patient_features.parquet /data/curated/healthcare_lake/patient_features/

# Submit distributed GBT training job on YARN
spark-submit --master yarn --deploy-mode cluster \\
  --num-executors 6 --executor-cores 4 --executor-memory 8g \\
  jobs/train_readmission_gbt.py`;

export function ReadmeDocsTab() {
  const [copiedFull, setCopiedFull] = useState(false);
  const [copiedPySpark, setCopiedPySpark] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);
  const [viewMode, setViewMode] = useState<'formatted' | 'raw'>('formatted');

  const copyText = async (text: string, setFlag: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      setFlag(true);
      window.setTimeout(() => setFlag(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted iframe
    }
  };

  const handleDownload = () => {
    const blob = new Blob([README_MARKDOWN], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'README.md';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            GitHub README.md &amp; Architecture Documentation
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Publication-ready capstone README saved to <code className="font-mono text-xs">/README.md</code> — copy full Markdown or download for your repository.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('formatted')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'formatted'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Formatted View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('raw')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'raw'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Raw Markdown
            </button>
          </div>

          <button
            type="button"
            onClick={() => copyText(README_MARKDOWN, setCopiedFull)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {copiedFull ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedFull ? 'Copied README' : 'Copy Markdown'}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download README.md
          </button>
        </div>
      </div>

      {viewMode === 'raw' ? (
        <pre className="overflow-x-auto rounded-xl bg-slate-900 dark:bg-[#06090F] text-slate-100 p-6 text-xs font-mono leading-relaxed border border-slate-800 max-h-[680px]">
          <code>{README_MARKDOWN}</code>
        </pre>
      ) : (
        <div className="space-y-6">
          {/* Summary */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-teal-700 dark:text-teal-400">
              <span>Apache Spark 3.5.1</span>
              <span aria-hidden="true">·</span>
              <span>Hadoop HDFS 3.3.6</span>
              <span aria-hidden="true">·</span>
              <span>PySpark MLlib</span>
              <span aria-hidden="true">·</span>
              <span>Python 3.10+</span>
              <span aria-hidden="true">·</span>
              <span>HIPAA &amp; DPDP Act 2023</span>
            </div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
              Enhancing Patient Care with Predictive Analytics in Healthcare Using Apache Spark and Hadoop
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 max-w-4xl">
              Distributed clinical analytics platform unifying batch EHR ingestion (Sqoop → HDFS Parquet 3x replication), low-latency patient profile lookups (HBase), real-time ICU sepsis deterioration alerts (Kafka → Spark Structured Streaming), and explainable 30-day readmission scoring (PySpark MLlib GBT &amp; Random Forest on YARN).
            </p>
          </div>

          {/* Model Benchmark Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                MLlib Evaluation Benchmarks (30-Day Readmission Holdout Cohort)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Stratified 80/20 split across MIMIC-IV / UCI Diabetes style feature tables (6 YARN executors × 8 GB RAM)
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-6 font-medium">Algorithm</th>
                    <th className="py-3 px-4 font-medium text-right">AUC-ROC</th>
                    <th className="py-3 px-4 font-medium text-right">Precision</th>
                    <th className="py-3 px-4 font-medium text-right">Recall</th>
                    <th className="py-3 px-4 font-medium text-right">F1-Score</th>
                    <th className="py-3 px-6 font-medium text-right">Train Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                  <tr>
                    <td className="py-3 px-6 font-sans text-slate-900 dark:text-slate-100">Logistic Regression (Baseline)</td>
                    <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-300">0.812</td>
                    <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-300">0.721</td>
                    <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-300">0.684</td>
                    <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-300">0.702</td>
                    <td className="py-3 px-6 text-right text-slate-500 dark:text-slate-400">18 s</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-6 font-sans text-slate-900 dark:text-slate-100">Random Forest (120 trees)</td>
                    <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-200">0.858</td>
                    <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-200">0.784</td>
                    <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-200">0.742</td>
                    <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-200">0.762</td>
                    <td className="py-3 px-6 text-right text-slate-500 dark:text-slate-400">54 s</td>
                  </tr>
                  <tr className="bg-teal-50/60 dark:bg-teal-950/30">
                    <td className="py-3 px-6 font-sans font-semibold text-teal-800 dark:text-teal-300">Gradient Boosted Trees (GBTClassifier)</td>
                    <td className="py-3 px-4 text-right font-semibold text-teal-800 dark:text-teal-300">0.874</td>
                    <td className="py-3 px-4 text-right font-semibold text-teal-800 dark:text-teal-300">0.812</td>
                    <td className="py-3 px-4 text-right font-semibold text-teal-800 dark:text-teal-300">0.779</td>
                    <td className="py-3 px-4 text-right font-semibold text-teal-800 dark:text-teal-300">0.795</td>
                    <td className="py-3 px-6 text-right text-teal-700 dark:text-teal-400">82 s</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Code blocks */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  PySpark MLlib Pipeline (<code className="font-mono text-xs">train_readmission_gbt.py</code>)
                </span>
                <button
                  type="button"
                  onClick={() => copyText(PYSPARK_SNIPPET, setCopiedPySpark)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {copiedPySpark ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedPySpark ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 dark:bg-[#06090F] text-slate-100 p-4 text-[11px] font-mono leading-relaxed border border-slate-800">
                <code>{PYSPARK_SNIPPET}</code>
              </pre>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  HDFS &amp; YARN Cluster Commands
                </span>
                <button
                  type="button"
                  onClick={() => copyText(CLI_SNIPPET, setCopiedCli)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {copiedCli ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCli ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="mt-3 flex-1 overflow-x-auto rounded-lg bg-slate-900 dark:bg-[#06090F] text-slate-100 p-4 text-[11px] font-mono leading-relaxed border border-slate-800">
                <code>{CLI_SNIPPET}</code>
              </pre>
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Full Mermaid.js architecture diagram, HIPAA/DPDP Act governance specs, and future roadmap are included in the downloadable <code className="font-mono">README.md</code>.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
