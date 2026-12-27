export type PipelineMode = 'hybrid' | 'stream' | 'batch';

export interface PipelineNodeMeta {
  id: string;
  stage: string;
  title: string;
  subtitle: string;
  throughputLabel: string;
  role: string;
  configTitle: string;
  configSnippet: string;
  specs: { label: string; value: string }[];
}

export const PIPELINE_NODES: PipelineNodeMeta[] = [
  {
    id: 'kafka',
    stage: 'Ingestion',
    title: 'Apache Kafka',
    subtitle: 'HL7 / FHIR Vital Streams',
    throughputLabel: '4,200 msg/sec',
    role: 'Buffers continuous bedside monitor waveforms (HR, SpO2, BP, Resp, Lactate labs) across 6 partitioned topics with at-least-once delivery guarantees.',
    configTitle: 'kafka-topic-vitals.properties',
    configSnippet: `topic=icu.vitals.raw.v2
partitions=6
replication.factor=3
retention.ms=604800000
compression.type=snappy`,
    specs: [
      { label: 'Partitions', value: '6 active' },
      { label: 'Serialization', value: 'Avro + Schema Reg' },
      { label: 'Consumer Lag', value: '< 180 ms' },
    ],
  },
  {
    id: 'sqoop',
    stage: 'Ingestion',
    title: 'Apache Sqoop',
    subtitle: 'EHR / RDBMS Batch Sync',
    throughputLabel: '12,800 rows/sec',
    role: 'Extracts historical encounters, ICD-10 diagnoses, labs, and discharge summaries from hospital Oracle/PostgreSQL EHR tables via parallel JDBC mappers.',
    configTitle: 'sqoop-import-ehr.sh',
    configSnippet: `sqoop import \\
  --connect jdbc:postgresql://ehr-replica/mimic4 \\
  --table admissions_enriched \\
  --as-parquetfile --compression-codec snappy \\
  --target-dir /data/raw/ehr/admissions \\
  --num-mappers 8 --incremental append`,
    specs: [
      { label: 'Parallel Mappers', value: '8 JDBC splits' },
      { label: 'Target Format', value: 'Parquet (Snappy)' },
      { label: 'Schedule', value: 'Hourly incremental' },
    ],
  },
  {
    id: 'hdfs',
    stage: 'Storage',
    title: 'Hadoop HDFS',
    subtitle: 'Replicated Parquet Lake',
    throughputLabel: '3x Rack Replicated',
    role: 'Stores immutable longitudinal patient cohorts, imaging metadata, and feature tables partitioned by admission_year and department across 128 MB blocks.',
    configTitle: 'hdfs-site.xml',
    configSnippet: `<property>
  <name>dfs.replication</name>
  <value>3</value>
</property>
<property>
  <name>dfs.blocksize</name>
  <value>134217728</value>
</property>`,
    specs: [
      { label: 'Replication Factor', value: '3x (Rack-aware)' },
      { label: 'Block Size', value: '128 MB' },
      { label: 'Total Records', value: '108,420 encounters' },
    ],
  },
  {
    id: 'hbase',
    stage: 'Storage',
    title: 'Apache HBase',
    subtitle: 'Low-Latency Patient Lookup',
    throughputLabel: '< 12 ms point reads',
    role: 'Serves real-time patient baseline comorbidities, active medications, and rolling 24-hour vital summaries keyed by salted patient_id for instant enrichment.',
    configTitle: 'hbase-table-schema.txt',
    configSnippet: `create 'patient_clinical_state',
  {NAME => 'demographics', VERSIONS => 1, COMPRESSION => 'SNAPPY'},
  {NAME => 'vitals_24h', TTL => 86400, IN_MEMORY => true},
  {NAME => 'risk_scores', VERSIONS => 30}`,
    specs: [
      { label: 'Row Key Design', value: 'Salted patient_id' },
      { label: 'Read Latency (p95)', value: '11.4 ms' },
      { label: 'MemStore Policy', value: 'In-memory vitals' },
    ],
  },
  {
    id: 'spark-stream',
    stage: 'Processing',
    title: 'Spark Streaming',
    subtitle: 'Sliding-Window Sepsis Engine',
    throughputLabel: '10s micro-batches',
    role: 'Consumes Kafka partitions via Structured Streaming, joins incoming vitals with HBase baselines, and flags qSOFA/SIRS deterioration over 60-second sliding windows.',
    configTitle: 'sepsis_stream_job.py',
    configSnippet: `windowed = vitals_stream \\
  .withWatermark("event_time", "20 seconds") \\
  .groupBy(col("bed_id"), window("event_time", "60 seconds", "10 seconds")) \\
  .agg(avg("hr").alias("avg_hr"), min("spo2").alias("min_spo2"),
       min("sbp").alias("min_sbp"), max("lactate").alias("max_lactate"))`,
    specs: [
      { label: 'Trigger Interval', value: '10 seconds' },
      { label: 'Watermark Delay', value: '20 seconds' },
      { label: 'State Store', value: 'RocksDB checkpoint' },
    ],
  },
  {
    id: 'spark-sql',
    stage: 'Processing',
    title: 'Spark SQL & Catalyst',
    subtitle: 'Cohort Analytics & ETL',
    throughputLabel: '108k rows / 1.4s',
    role: 'Executes vectorized Parquet scans with partition pruning to aggregate ICU occupancy forecasts, readmission rates, and chronic disease stratification queries.',
    configTitle: 'cohort_query.sql',
    configSnippet: `SELECT department, risk_tier,
       COUNT(*) AS patients,
       ROUND(AVG(length_of_stay), 1) AS avg_los
FROM parquet.\`/data/curated/patient_features\`
WHERE admission_year = 2026
GROUP BY department, risk_tier;`,
    specs: [
      { label: 'Optimizer', value: 'Catalyst + AQE' },
      { label: 'Engine', value: 'Tungsten Whole-Stage' },
      { label: 'Shuffle Partitions', value: '48 tuned' },
    ],
  },
  {
    id: 'spark-mllib',
    stage: 'Processing',
    title: 'Spark MLlib on YARN',
    subtitle: 'GBT / RF Training & Scoring',
    throughputLabel: 'AUC-ROC 0.874',
    role: 'Builds reproducible VectorAssembler pipelines for Gradient Boosted Trees (GBTClassifier) and Random Forest models predicting 30-day readmission and mortality risk.',
    configTitle: 'spark-submit-train.sh',
    configSnippet: `spark-submit --master yarn --deploy-mode cluster \\
  --num-executors 6 --executor-cores 4 --executor-memory 8g \\
  --conf spark.sql.adaptive.enabled=true \\
  jobs/train_readmission_gbt.py`,
    specs: [
      { label: 'Cluster Manager', value: 'Apache YARN' },
      { label: 'Executors', value: '6 x 8 GB RAM' },
      { label: 'Best Model', value: 'GBT (AUC 0.874)' },
    ],
  },
  {
    id: 'dashboard',
    stage: 'Clinical Layer',
    title: 'Clinical Decision Console',
    subtitle: 'Clinician Alerts & Forecasts',
    throughputLabel: 'Real-time WebSocket',
    role: 'Delivers actionable Sepsis-3 Hour-1 bundle alerts, SHAP-style feature attributions for discharge planning, and 7-day ICU bed demand forecasts.',
    configTitle: 'governance-controls.yaml',
    configSnippet: `security:
  access_control: Apache Ranger RBAC
  encryption_at_rest: HDFS Transparent Encryption (AES-256)
  audit_logging: enabled (HIPAA / India DPDP Act 2023)
  deidentification: Safe Harbor SHA-256 token salt`,
    specs: [
      { label: 'Compliance', value: 'HIPAA & DPDP Act' },
      { label: 'Access Control', value: 'Apache Ranger' },
      { label: 'API Standard', value: 'HL7 FHIR R4 ready' },
    ],
  },
];

export interface IcuPatientProfile {
  id: string;
  bed: string;
  name: string;
  age: number;
  ward: string;
  diagnosis: string;
  baselineHr: number;
  baselineSpo2: number;
  baselineSbp: number;
  baselineLactate: number;
}

export const ICU_PATIENTS: IcuPatientProfile[] = [
  {
    id: 'p1',
    bed: 'Bed 04-A',
    name: 'M. Rao (Synthetic)',
    age: 64,
    ward: 'Cardiac ICU',
    diagnosis: 'Post-CABG Day 2',
    baselineHr: 78,
    baselineSpo2: 97,
    baselineSbp: 122,
    baselineLactate: 1.3,
  },
  {
    id: 'p2',
    bed: 'Bed 07-C',
    name: 'A. Patel (Synthetic)',
    age: 71,
    ward: 'Medical ICU',
    diagnosis: 'Community Pneumonia',
    baselineHr: 86,
    baselineSpo2: 95,
    baselineSbp: 114,
    baselineLactate: 1.7,
  },
  {
    id: 'p3',
    bed: 'Bed 11-B',
    name: 'E. Chen (Synthetic)',
    age: 52,
    ward: 'Surgical ICU',
    diagnosis: 'Intra-abdominal Recovery',
    baselineHr: 74,
    baselineSpo2: 98,
    baselineSbp: 126,
    baselineLactate: 1.1,
  },
];

export interface ReadmissionInput {
  age: number;
  priorAdmissions: number;
  lengthOfStay: number;
  comorbidities: number;
  glucose: number;
  systolicBp: number;
  medAdherence: number;
}

export interface FeatureContribution {
  label: string;
  impact: number; // percentage-point style attribution
  detail: string;
}

export type RiskModelType = 'gbt' | 'rf' | 'lr';

export interface ReadmissionPrediction {
  probability: number; // 0..100
  tier: 'Low' | 'Moderate' | 'High';
  contributions: FeatureContribution[];
  modelAuc: number;
  modelName: string;
  actions: string[];
}

export const READMISSION_PRESETS: { label: string; input: ReadmissionInput }[] = [
  {
    label: 'Low-Risk Recovery',
    input: {
      age: 38,
      priorAdmissions: 0,
      lengthOfStay: 2,
      comorbidities: 1,
      glucose: 102,
      systolicBp: 118,
      medAdherence: 92,
    },
  },
  {
    label: 'Moderate Diabetic',
    input: {
      age: 62,
      priorAdmissions: 1,
      lengthOfStay: 5,
      comorbidities: 3,
      glucose: 215,
      systolicBp: 146,
      medAdherence: 68,
    },
  },
  {
    label: 'High-Risk HF Readmit',
    input: {
      age: 78,
      priorAdmissions: 4,
      lengthOfStay: 11,
      comorbidities: 6,
      glucose: 268,
      systolicBp: 92,
      medAdherence: 38,
    },
  },
];

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

export function predictReadmission(
  input: ReadmissionInput,
  model: RiskModelType
): ReadmissionPrediction {
  // Base log-odds representing 14.5% cohort baseline readmission rate
  const baseLogit = -1.75;

  // Non-linear tree-style feature effects mimicking Spark MLlib GBT splits
  const ageEffect =
    input.age >= 75 ? 0.52 : input.age >= 65 ? 0.34 : input.age >= 50 ? 0.14 : -0.18;
  const priorEffect =
    input.priorAdmissions >= 4
      ? 1.18
      : input.priorAdmissions === 3
        ? 0.92
        : input.priorAdmissions === 2
          ? 0.58
          : input.priorAdmissions === 1
            ? 0.25
            : -0.28;
  const losEffect =
    input.lengthOfStay >= 10
      ? 0.55
      : input.lengthOfStay >= 6
        ? 0.31
        : input.lengthOfStay >= 4
          ? 0.12
          : -0.16;
  const comorbidityEffect =
    input.comorbidities >= 5
      ? 0.84
      : input.comorbidities >= 3
        ? 0.44
        : input.comorbidities >= 2
          ? 0.15
          : -0.22;
  const glucoseEffect =
    input.glucose >= 240
      ? 0.46
      : input.glucose >= 180
        ? 0.26
        : input.glucose < 70
          ? 0.34
          : -0.09;
  const bpEffect =
    input.systolicBp < 95
      ? 0.52
      : input.systolicBp >= 165
        ? 0.38
        : input.systolicBp >= 145
          ? 0.18
          : -0.08;
  const adherenceEffect =
    input.medAdherence < 45
      ? 0.72
      : input.medAdherence < 65
        ? 0.39
        : input.medAdherence < 80
          ? 0.08
          : -0.36;

  // Mild non-linear interaction term for GBT vs RF vs LR differentiation
  const interaction =
    model === 'gbt'
      ? (input.priorAdmissions >= 2 && input.medAdherence < 60 ? 0.28 : 0) +
        (input.comorbidities >= 4 && input.age >= 70 ? 0.2 : 0)
      : model === 'rf'
        ? (input.priorAdmissions >= 2 && input.medAdherence < 60 ? 0.14 : 0)
        : 0;

  const modelScale = model === 'gbt' ? 1.0 : model === 'rf' ? 0.91 : 0.78;

  const rawComponents = [
    {
      label: 'Prior Admissions (12m)',
      val: priorEffect * modelScale,
      detail: `${input.priorAdmissions} prior visits`,
    },
    {
      label: 'Medication Adherence',
      val: adherenceEffect * modelScale,
      detail: `${input.medAdherence}% adherence`,
    },
    {
      label: 'Comorbidity Count',
      val: comorbidityEffect * modelScale,
      detail: `Charlson index ${input.comorbidities}`,
    },
    {
      label: 'Length of Stay',
      val: losEffect * modelScale,
      detail: `${input.lengthOfStay} inpatient days`,
    },
    {
      label: 'Patient Age',
      val: ageEffect * modelScale,
      detail: `${input.age} yrs`,
    },
    {
      label: 'Blood Glucose',
      val: glucoseEffect * modelScale,
      detail: `${input.glucose} mg/dL`,
    },
    {
      label: 'Systolic Blood Pressure',
      val: bpEffect * modelScale,
      detail: `${input.systolicBp} mmHg`,
    },
  ];

  const totalLogit =
    baseLogit + rawComponents.reduce((sum, item) => sum + item.val, 0) + interaction;
  const prob = Math.min(96, Math.max(4, sigmoid(totalLogit) * 100));
  const baseProb = sigmoid(baseLogit) * 100;
  const totalShift = prob - baseProb;
  const sumRaw = rawComponents.reduce((sum, item) => sum + item.val, 0);

  // Convert log-odds contributions proportionally into interpretable percentage-point SHAP-style deltas
  const scaleFactor =
    Math.abs(sumRaw) > 0.05 ? totalShift / sumRaw : 10;

  const contributions: FeatureContribution[] = rawComponents
    .map((item) => ({
      label: item.label,
      impact: Number((item.val * Math.min(22, Math.max(8, Math.abs(scaleFactor)))).toFixed(1)),
      detail: item.detail,
    }))
    .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  const tier: 'Low' | 'Moderate' | 'High' =
    prob >= 55 ? 'High' : prob >= 28 ? 'Moderate' : 'Low';

  const actions: string[] = [];
  if (input.priorAdmissions >= 2) {
    actions.push('Enroll patient in Transitional Care Management (TCM) with 48-hour nurse call.');
  }
  if (input.medAdherence < 65) {
    actions.push('Schedule pharmacist discharge reconciliation and simplified blister-pack dosing.');
  }
  if (input.glucose >= 180 || input.glucose < 70) {
    actions.push('Flag endocrinology review and adjust outpatient glycemic monitoring plan.');
  }
  if (input.systolicBp < 95 || input.systolicBp >= 150) {
    actions.push('Verify antihypertensive titration and order home blood pressure cuff follow-up.');
  }
  if (input.comorbidities >= 4 || input.lengthOfStay >= 7) {
    actions.push('Coordinate 7-day multidisciplinary clinic appointment prior to discharge.');
  }
  if (actions.length === 0) {
    actions.push('Proceed with standard discharge instructions and 14-day primary care check-in.');
  }

  return {
    probability: Number(prob.toFixed(1)),
    tier,
    contributions,
    modelAuc: model === 'gbt' ? 0.874 : model === 'rf' ? 0.858 : 0.812,
    modelName:
      model === 'gbt'
        ? 'Gradient Boosted Trees (GBT)'
        : model === 'rf'
          ? 'Random Forest (120 trees)'
          : 'Logistic Regression (Baseline)',
    actions,
  };
}

export type DepartmentKey = 'All' | 'Cardiology' | 'ICU' | 'General Medicine' | 'Oncology';

export interface DepartmentCohort {
  key: DepartmentKey;
  label: string;
  records: number;
  capacityBeds: number;
  currentOccupancy: number;
  highRiskShare: number;
  avgLos: number;
  readmissionRate: number;
  occupancy7d: number[];
  occupancy14d: number[];
  chronicStratification: {
    condition: string;
    low: number;
    moderate: number;
    high: number;
  }[];
}

export const DEPARTMENT_COHORTS: Record<DepartmentKey, DepartmentCohort> = {
  All: {
    key: 'All',
    label: 'All Departments',
    records: 108420,
    capacityBeds: 420,
    currentOccupancy: 84.2,
    highRiskShare: 21.8,
    avgLos: 5.4,
    readmissionRate: 14.6,
    occupancy7d: [84.2, 86.1, 88.5, 90.3, 89.4, 87.0, 85.8],
    occupancy14d: [84.2, 86.1, 88.5, 90.3, 89.4, 87.0, 85.8, 86.4, 88.9, 91.6, 92.4, 90.1, 87.8, 86.2],
    chronicStratification: [
      { condition: 'Diabetes', low: 14200, moderate: 9800, high: 4600 },
      { condition: 'Heart Failure', low: 6400, moderate: 7200, high: 5900 },
      { condition: 'COPD', low: 7800, moderate: 6100, high: 3800 },
      { condition: 'CKD Stage 3+', low: 5200, moderate: 6400, high: 4900 },
      { condition: 'Sepsis History', low: 3100, moderate: 4800, high: 4400 },
    ],
  },
  Cardiology: {
    key: 'Cardiology',
    label: 'Cardiology',
    records: 28940,
    capacityBeds: 110,
    currentOccupancy: 86.5,
    highRiskShare: 26.4,
    avgLos: 5.8,
    readmissionRate: 18.2,
    occupancy7d: [86.5, 88.0, 91.2, 92.8, 91.5, 89.4, 88.1],
    occupancy14d: [86.5, 88.0, 91.2, 92.8, 91.5, 89.4, 88.1, 89.0, 92.3, 94.1, 93.2, 90.8, 89.0, 87.9],
    chronicStratification: [
      { condition: 'Diabetes', low: 3400, moderate: 2900, high: 1620 },
      { condition: 'Heart Failure', low: 2100, moderate: 3600, high: 3420 },
      { condition: 'COPD', low: 1400, moderate: 1120, high: 780 },
      { condition: 'CKD Stage 3+', low: 1600, moderate: 2100, high: 1580 },
      { condition: 'Sepsis History', low: 480, moderate: 620, high: 490 },
    ],
  },
  ICU: {
    key: 'ICU',
    label: 'ICU',
    records: 19650,
    capacityBeds: 80,
    currentOccupancy: 91.0,
    highRiskShare: 38.7,
    avgLos: 8.6,
    readmissionRate: 21.4,
    occupancy7d: [91.0, 92.5, 94.8, 96.2, 95.1, 93.4, 92.0],
    occupancy14d: [91.0, 92.5, 94.8, 96.2, 95.1, 93.4, 92.0, 93.1, 95.8, 97.5, 96.8, 94.6, 92.9, 91.4],
    chronicStratification: [
      { condition: 'Diabetes', low: 1200, moderate: 1750, high: 1380 },
      { condition: 'Heart Failure', low: 920, moderate: 1460, high: 1690 },
      { condition: 'COPD', low: 880, moderate: 1320, high: 1240 },
      { condition: 'CKD Stage 3+', low: 760, moderate: 1390, high: 1520 },
      { condition: 'Sepsis History', low: 740, moderate: 1850, high: 2420 },
    ],
  },
  'General Medicine': {
    key: 'General Medicine',
    label: 'General Medicine',
    records: 41280,
    capacityBeds: 155,
    currentOccupancy: 80.4,
    highRiskShare: 14.2,
    avgLos: 4.1,
    readmissionRate: 11.4,
    occupancy7d: [80.4, 82.1, 83.9, 85.4, 84.8, 82.2, 81.0],
    occupancy14d: [80.4, 82.1, 83.9, 85.4, 84.8, 82.2, 81.0, 81.8, 84.2, 86.0, 86.8, 85.1, 82.9, 81.2],
    chronicStratification: [
      { condition: 'Diabetes', low: 7900, moderate: 4100, high: 1120 },
      { condition: 'Heart Failure', low: 2800, moderate: 1650, high: 520 },
      { condition: 'COPD', low: 4650, moderate: 2980, high: 1340 },
      { condition: 'CKD Stage 3+', low: 2150, moderate: 2180, high: 1240 },
      { condition: 'Sepsis History', low: 1420, moderate: 1760, high: 980 },
    ],
  },
  Oncology: {
    key: 'Oncology',
    label: 'Oncology',
    records: 18550,
    capacityBeds: 75,
    currentOccupancy: 81.6,
    highRiskShare: 24.5,
    avgLos: 6.2,
    readmissionRate: 15.9,
    occupancy7d: [81.6, 83.4, 85.6, 87.1, 86.3, 84.0, 82.8],
    occupancy14d: [81.6, 83.4, 85.6, 87.1, 86.3, 84.0, 82.8, 83.5, 85.9, 88.2, 89.0, 86.7, 84.3, 83.1],
    chronicStratification: [
      { condition: 'Diabetes', low: 1700, moderate: 1050, high: 480 },
      { condition: 'Heart Failure', low: 580, moderate: 490, high: 270 },
      { condition: 'COPD', low: 870, moderate: 680, high: 440 },
      { condition: 'CKD Stage 3+', low: 690, moderate: 730, high: 560 },
      { condition: 'Sepsis History', low: 460, moderate: 570, high: 510 },
    ],
  },
};

export function getSparkSqlForDepartment(dept: DepartmentKey, days: 7 | 14): string {
  const whereClause =
    dept === 'All'
      ? `WHERE event_date >= CURRENT_DATE - INTERVAL ${days} DAYS`
      : `WHERE department = '${dept}'\n  AND event_date >= CURRENT_DATE - INTERVAL ${days} DAYS`;

  return `SELECT
  department,
  COUNT(DISTINCT encounter_id) AS cohort_records,
  ROUND(AVG(icu_occupancy_pct), 1) AS avg_icu_occupancy_pct,
  ROUND(SUM(CASE WHEN readmit_risk_tier = 'High' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) AS high_risk_pct,
  ROUND(AVG(predicted_los_days), 1) AS mean_projected_los
FROM parquet.\`/data/curated/healthcare_lake/patient_cohorts\`
${whereClause}
GROUP BY department
ORDER BY avg_icu_occupancy_pct DESC;`;
}
