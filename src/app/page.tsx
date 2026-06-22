"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { calculateRO, ROInputs, ROOutputs, ROResult } from "@/lib/ro-engine";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

/* ─── Types ─── */
interface HistoryEntry {
  id: number;
  timestamp: string;
  inputs: ROInputs;
  outputs: ROOutputs;
}

/* ─── Saved History Helpers ─── */
const STORAGE_KEY = "ro_calc_history";
const LOGGER_PARAMS_KEY = "ro_logger_params";
const LOGGER_DATA_KEY = "ro_logger_data";

function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveToStorage<T>(key: string, data: T) {
  localStorage.setItem(key, JSON.stringify(data));
}

/* ─── Logger Types ─── */
interface LogParam {
  id: string;
  name: string;
  unit: string;
  type: "number" | "text";
}

interface LogEntry {
  id: string;
  timestamp: string;
  [paramId: string]: string | number;
}

/* ─── Field Descriptors ─── */
interface Field {
  key: keyof ROInputs;
  label: string;
  unit: string;
  placeholder: string;
}

const SECTION1_FIELDS: Field[] = [
  { key: "gpd", label: "Membrane Rating", unit: "GPD", placeholder: "e.g. 100" },
  { key: "am", label: "Active Area", unit: "m²", placeholder: "e.g. 0.58" },
  { key: "test_qp", label: "Test Permeate Flow", unit: "L/hr", placeholder: "e.g. 15.75" },
  { key: "test_p", label: "Test Pressure", unit: "psi", placeholder: "e.g. 65" },
  { key: "test_tds", label: "Test Feed TDS", unit: "ppm", placeholder: "e.g. 500" },
  { key: "test_rej", label: "Test Salt Rejection", unit: "%", placeholder: "e.g. 98" },
];

const SECTION2_FIELDS: Field[] = [
  { key: "oper_tds", label: "Operating Feed TDS", unit: "ppm", placeholder: "e.g. 1500" },
  { key: "qf_lhr", label: "Desired Feed Flow Rate (Qf)", unit: "L/hr", placeholder: "e.g. 1.5" },
  { key: "qr_mlmin", label: "Flow Restrictor Rating (Qr)", unit: "ml/min", placeholder: "e.g. 10" },
];

/* ─── Output Labels ─── */
interface OutputDef {
  key: keyof ROOutputs;
  label: string;
  unit: string;
  format: (v: number) => string;
  highlight?: boolean;
}

const OUTPUT_DEFS: OutputDef[] = [
  { key: "kw", label: "Water Permeating Constant (Kw)", unit: "LMH/psi", format: (v) => v.toFixed(3) },
  { key: "qp_lhr", label: "Target Permeate (Qp)", unit: "L/hr", format: (v) => v.toFixed(2) },
  { key: "recovery", label: "System Recovery", unit: "%", format: (v) => (v * 100).toFixed(1) },
  { key: "qavg_lhr", label: "Average Flow (Q_avg)", unit: "L/hr", format: (v) => v.toFixed(2) },
  { key: "V", label: "Crossflow Velocity", unit: "m/s", format: (v) => v.toFixed(5) },
  { key: "jw_lmh", label: "Membrane Flux (Jw)", unit: "LMH", format: (v) => v.toFixed(2) },
  { key: "beta", label: "Concentration Polarization (β)", unit: "", format: (v) => v.toFixed(2) },
  { key: "permeate_tds", label: "Permeate TDS", unit: "ppm", format: (v) => v.toFixed(1), highlight: true },
  { key: "reject_tds", label: "Reject TDS", unit: "ppm", format: (v) => v.toFixed(1) },
  { key: "pi_wall", label: "Wall Osmotic Pressure", unit: "psi", format: (v) => v.toFixed(1) },
  { key: "ndp", label: "Required NDP", unit: "psi", format: (v) => v.toFixed(1) },
  { key: "req_pressure", label: "Total Pump Pressure", unit: "psi", format: (v) => v.toFixed(1), highlight: true },
];

/* ─── Chart colour palette ─── */
const CHART_COLORS = ["#38bdf8", "#34d399", "#fbbf24", "#f87171", "#a78bfa", "#fb923c"];

/* ─── Graph metric options ─── */
const GRAPH_METRICS: { key: keyof ROOutputs; label: string }[] = [
  { key: "req_pressure", label: "Pump Pressure (psi)" },
  { key: "permeate_tds", label: "Permeate TDS (ppm)" },
  { key: "recovery", label: "Recovery (%)" },
  { key: "jw_lmh", label: "Flux (LMH)" },
  { key: "beta", label: "Conc. Pol. (β)" },
  { key: "reject_tds", label: "Reject TDS (ppm)" },
];

/* ================================================================ */
/*                       MAIN PAGE COMPONENT                        */
/* ================================================================ */
export default function Home() {
  /* --- state --- */
  const emptyInputs: ROInputs = {
    gpd: 0, am: 0, test_qp: 0, test_p: 0, test_tds: 0, test_rej: 0,
    oper_tds: 0, qf_lhr: 0, qr_mlmin: 0,
  };

  const [inputs, setInputs] = useState<ROInputs>(emptyInputs);
  const [result, setResult] = useState<ROResult | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [selectedMetrics, setSelectedMetrics] = useState<(keyof ROOutputs)[]>(["req_pressure", "permeate_tds"]);
  const [activeTab, setActiveTab] = useState<"calculator" | "history" | "graphs" | "logger">("calculator");

  /* --- logger state --- */
  const [logParams, setLogParams] = useState<LogParam[]>([]);
  const [logData, setLogData] = useState<LogEntry[]>([]);
  const [newParam, setNewParam] = useState<Partial<LogParam>>({ name: "", unit: "", type: "number" });
  const [newRowData, setNewRowData] = useState<Record<string, string>>({});

  useEffect(() => {
    setHistory(loadFromStorage<HistoryEntry[]>(STORAGE_KEY, []));
    setLogParams(loadFromStorage<LogParam[]>(LOGGER_PARAMS_KEY, []));
    setLogData(loadFromStorage<LogEntry[]>(LOGGER_DATA_KEY, []));
  }, []);

  /* --- logger handlers --- */
  const handleAddParam = () => {
    if (!newParam.name) return;
    const param: LogParam = {
      id: `p_${Date.now()}`,
      name: newParam.name,
      unit: newParam.unit || "",
      type: newParam.type as "number" | "text",
    };
    const updated = [...logParams, param];
    setLogParams(updated);
    saveToStorage(LOGGER_PARAMS_KEY, updated);
    setNewParam({ name: "", unit: "", type: "number" });
  };

  const handleRemoveParam = (id: string) => {
    const updated = logParams.filter((p) => p.id !== id);
    setLogParams(updated);
    saveToStorage(LOGGER_PARAMS_KEY, updated);
  };

  const handleAddLogEntry = () => {
    if (logParams.length === 0) return;
    const entry: LogEntry = {
      id: `row_${Date.now()}`,
      timestamp: new Date().toLocaleString(),
    };
    logParams.forEach((p) => {
      const val = newRowData[p.id] || "";
      entry[p.id] = p.type === "number" && val !== "" ? Number(val) : val;
    });
    const updated = [...logData, entry];
    setLogData(updated);
    saveToStorage(LOGGER_DATA_KEY, updated);
    setNewRowData({});
  };

  const handleRemoveLogEntry = (id: string) => {
    const updated = logData.filter((r) => r.id !== id);
    setLogData(updated);
    saveToStorage(LOGGER_DATA_KEY, updated);
  };

  const exportToCSV = () => {
    if (logData.length === 0 || logParams.length === 0) return;

    // Headers (quoted to handle commas in names)
    const headers = ['"Timestamp"', ...logParams.map(p => {
      const label = `${p.name}${p.unit ? ` (${p.unit})` : ''}`;
      return `"${label.replace(/"/g, '""')}"`;
    })];

    // Rows
    const rows = logData.map(entry => {
      const row = [`"${String(entry.timestamp).replace(/"/g, '""')}"`];
      logParams.forEach(p => {
        const val = entry[p.id] ?? "";
        row.push(`"${String(val).replace(/"/g, '""')}"`);
      });
      return row.join(",");
    });

    // UTF-8 BOM for proper Excel/Sheets encoding
    const BOM = "\uFEFF";
    const csvContent = BOM + [headers.join(","), ...rows].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ro_experiment_data_${new Date().toISOString().slice(0, 10)}.csv`;
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  /* --- CSV import --- */
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parseCSVLine = (line: string): string[] => {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < line.length && line[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          current += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ",") {
          result.push(current.trim());
          current = "";
        } else {
          current += ch;
        }
      }
    }
    result.push(current.trim());
    return result;
  };

  const importFromCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result as string;
      if (!text) return;

      // Strip BOM if present
      const clean = text.replace(/^\uFEFF/, "");
      const lines = clean.split(/\r?\n/).filter(l => l.trim() !== "");
      if (lines.length < 2) return; // need at least header + 1 row

      // Parse headers → create parameters
      const headers = parseCSVLine(lines[0]);
      // First column is assumed to be Timestamp (or row label)
      const paramHeaders = headers.slice(1);

      const newParams: LogParam[] = paramHeaders.map((h, i) => {
        // Try to extract unit from "Name (unit)" format
        const match = h.match(/^(.+?)\s*\((.+)\)$/);
        const name = match ? match[1].trim() : h;
        const unit = match ? match[2].trim() : "";
        return {
          id: `imp_${Date.now()}_${i}`,
          name,
          unit,
          type: "number" as const,
        };
      });

      // Parse data rows
      const newData: LogEntry[] = [];
      for (let r = 1; r < lines.length; r++) {
        const cells = parseCSVLine(lines[r]);
        if (cells.length < 2) continue;

        const entry: LogEntry = {
          id: `imp_row_${Date.now()}_${r}`,
          timestamp: cells[0] || new Date().toLocaleString(),
        };

        newParams.forEach((p, ci) => {
          const raw = cells[ci + 1] ?? "";
          const num = Number(raw);
          entry[p.id] = raw !== "" && !isNaN(num) ? num : raw;
          // If any value in this column is non-numeric, mark param as text
          if (raw !== "" && isNaN(num)) {
            newParams[ci] = { ...newParams[ci], type: "text" };
          }
        });

        newData.push(entry);
      }

      // Replace existing logger state with imported data
      setLogParams(newParams);
      setLogData(newData);
      saveToStorage(LOGGER_PARAMS_KEY, newParams);
      saveToStorage(LOGGER_DATA_KEY, newData);
    };

    reader.readAsText(file);
    // Reset file input so same file can be re-imported
    e.target.value = "";
  };

  /* --- handlers --- */
  const handleChange = useCallback(
    (key: keyof ROInputs, value: string) => {
      setInputs((prev) => ({ ...prev, [key]: parseFloat(value) || 0 }));
    },
    []
  );

  const handleCalculate = () => {
    const res = calculateRO(inputs);
    setResult(res);
    if (res.success && res.outputs) {
      const entry: HistoryEntry = {
        id: Date.now(),
        timestamp: new Date().toLocaleString(),
        inputs: { ...inputs },
        outputs: res.outputs,
      };
      const updated = [entry, ...history].slice(0, 50);
      setHistory(updated);
      saveToStorage(STORAGE_KEY, updated);
    }
  };

  const handleClear = () => {
    setInputs(emptyInputs);
    setResult(null);
  };

  const handleClearHistory = () => {
    setHistory([]);
    saveToStorage(STORAGE_KEY, []);
  };

  const toggleMetric = (key: keyof ROOutputs) => {
    setSelectedMetrics((prev) =>
      prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key]
    );
  };

  /* --- graph data --- */
  const graphData = [...history].reverse().map((entry, idx) => {
    const point: Record<string, number | string> = { run: `#${idx + 1}` };
    GRAPH_METRICS.forEach((m) => {
      const val = entry.outputs[m.key];
      point[m.key] = m.key === "recovery" ? Number(((val as number) * 100).toFixed(1)) : Number((val as number).toFixed(2));
    });
    return point;
  });

  /* ─── Render ─── */
  return (
    <div className="min-h-screen bg-background">
      {/* ── Header ── */}
      <header className="border-b border-border sticky top-0 z-50 backdrop-blur-md bg-background/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-accent to-cyan-400 flex items-center justify-center text-background font-bold text-lg">
                RO
              </div>
              <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-success water-drip" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground tracking-tight">
                RO System Design Calculator
              </h1>
              <p className="text-xs text-muted">
                Domestic Reverse Osmosis Analysis
              </p>
            </div>
          </div>

          {/* Tab Navigation */}
          <nav className="flex gap-1 bg-surface rounded-lg p-1">
            {(["calculator", "history", "graphs", "logger"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 capitalize ${activeTab === tab
                  ? "bg-accent text-background shadow-md"
                  : "text-muted hover:text-foreground hover:bg-surface-alt"
                  }`}
              >
                {tab === "logger" ? "Data Logger" : tab}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {/* ════════════════  CALCULATOR TAB  ════════════════ */}
        {activeTab === "calculator" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* ── Left: Inputs ── */}
            <div className="space-y-6">
              {/* Section 1 */}
              <section className="bg-surface border border-border rounded-xl p-6">
                <div className="flex items-center gap-2 mb-5">
                  <div className="w-7 h-7 rounded-full bg-accent/20 text-accent flex items-center justify-center text-xs font-bold">
                    1
                  </div>
                  <h2 className="text-base font-semibold text-foreground">
                    Membrane Test Conditions
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {SECTION1_FIELDS.map((f) => (
                    <InputField
                      key={f.key}
                      field={f}
                      value={inputs[f.key]}
                      onChange={handleChange}
                    />
                  ))}
                </div>
              </section>

              {/* Section 2 */}
              <section className="bg-surface border border-border rounded-xl p-6">
                <div className="flex items-center gap-2 mb-5">
                  <div className="w-7 h-7 rounded-full bg-accent/20 text-accent flex items-center justify-center text-xs font-bold">
                    2
                  </div>
                  <h2 className="text-base font-semibold text-foreground">
                    Operating Target Conditions
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {SECTION2_FIELDS.map((f) => (
                    <InputField
                      key={f.key}
                      field={f}
                      value={inputs[f.key]}
                      onChange={handleChange}
                    />
                  ))}
                </div>
              </section>

              {/* Action Buttons */}
              <div className="flex gap-3">
                <button
                  onClick={handleCalculate}
                  className="flex-1 py-3 px-6 rounded-xl bg-gradient-to-r from-accent to-cyan-400 text-background font-semibold text-sm
                    hover:shadow-lg hover:shadow-accent/30 active:scale-[0.98] transition-all duration-200"
                >
                  ▶ Calculate
                </button>
                <button
                  onClick={handleClear}
                  className="py-3 px-6 rounded-xl border border-border text-muted font-medium text-sm
                    hover:border-danger hover:text-danger transition-all duration-200"
                >
                  ✕ Clear
                </button>
              </div>
            </div>

            {/* ── Right: Results ── */}
            <div>
              {result === null && (
                <div className="bg-surface border border-border rounded-xl p-12 flex flex-col items-center justify-center text-center h-full min-h-[400px]">
                  <div className="w-20 h-20 rounded-2xl bg-surface-alt flex items-center justify-center mb-4">
                    <span className="text-4xl">💧</span>
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-2">
                    Ready to Analyze
                  </h3>
                  <p className="text-sm text-muted max-w-xs">
                    Enter your membrane test conditions and operating targets, then click Calculate.
                  </p>
                </div>
              )}

              {result && !result.success && (
                <div className="bg-surface border border-danger/50 rounded-xl p-8">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-danger/20 flex items-center justify-center text-danger text-xl flex-shrink-0">
                      ⚠
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-danger mb-1">
                        Calculation Error
                      </h3>
                      <p className="text-sm text-muted">{result.error}</p>
                    </div>
                  </div>
                </div>
              )}

              {result && result.success && result.outputs && (
                <div className="bg-surface border border-border rounded-xl p-6 result-glow">
                  <div className="flex items-center justify-between mb-5">
                    <h2 className="text-base font-semibold text-foreground">
                      System Results
                    </h2>
                    <span className="text-xs px-2 py-1 bg-success/20 text-success rounded-full font-medium">
                      ● Calculated
                    </span>
                  </div>
                  <div className="space-y-2">
                    {OUTPUT_DEFS.map((def) => (
                      <ResultRow
                        key={def.key}
                        def={def}
                        value={result.outputs![def.key]}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ════════════════  HISTORY TAB  ════════════════ */}
        {activeTab === "history" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-foreground">
                Calculation History
                <span className="text-sm text-muted ml-2">
                  ({history.length} runs)
                </span>
              </h2>
              {history.length > 0 && (
                <button
                  onClick={handleClearHistory}
                  className="text-sm text-muted hover:text-danger transition-colors"
                >
                  Clear All
                </button>
              )}
            </div>

            {history.length === 0 && (
              <div className="bg-surface border border-border rounded-xl p-12 text-center">
                <p className="text-muted">No calculations yet. Use the calculator to generate results.</p>
              </div>
            )}

            <div className="grid gap-4">
              {history.map((entry) => (
                <div
                  key={entry.id}
                  className="bg-surface border border-border rounded-xl p-5 hover:border-accent/40 transition-colors"
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs text-muted font-mono">
                      {entry.timestamp}
                    </span>
                    <span className="text-xs px-2 py-1 bg-accent/10 text-accent rounded-full">
                      TDS {entry.inputs.oper_tds} ppm → {entry.outputs.permeate_tds.toFixed(1)} ppm
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <MiniStat label="Recovery" value={`${(entry.outputs.recovery * 100).toFixed(1)}%`} />
                    <MiniStat label="Pump Pressure" value={`${entry.outputs.req_pressure.toFixed(1)} psi`} />
                    <MiniStat label="Permeate TDS" value={`${entry.outputs.permeate_tds.toFixed(1)} ppm`} />
                    <MiniStat label="Flux" value={`${entry.outputs.jw_lmh.toFixed(2)} LMH`} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ════════════════  GRAPHS TAB  ════════════════ */}
        {activeTab === "graphs" && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-foreground mb-1">
                Performance Trends
              </h2>
              <p className="text-sm text-muted">
                Select metrics to compare across your saved calculation runs.
              </p>
            </div>

            {/* Metric toggles */}
            <div className="flex flex-wrap gap-2">
              {GRAPH_METRICS.map((m, idx) => (
                <button
                  key={m.key}
                  onClick={() => toggleMetric(m.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all duration-200 ${selectedMetrics.includes(m.key)
                    ? "border-transparent text-background"
                    : "border-border text-muted hover:border-accent/40"
                    }`}
                  style={
                    selectedMetrics.includes(m.key)
                      ? { backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }
                      : undefined
                  }
                >
                  {m.label}
                </button>
              ))}
            </div>

            {graphData.length < 2 ? (
              <div className="bg-surface border border-border rounded-xl p-12 text-center">
                <p className="text-muted">
                  Run at least 2 calculations to see trend charts.
                </p>
              </div>
            ) : (
              <div className="bg-surface border border-border rounded-xl p-6">
                <ResponsiveContainer width="100%" height={420}>
                  <LineChart data={graphData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e3a5f" />
                    <XAxis dataKey="run" stroke="#64748b" fontSize={12} />
                    <YAxis stroke="#64748b" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#111827",
                        border: "1px solid #1e3a5f",
                        borderRadius: "8px",
                        color: "#e2e8f0",
                        fontSize: "12px",
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: "12px", color: "#64748b" }}
                    />
                    {selectedMetrics.map((metricKey) => {
                      const metricIdx = GRAPH_METRICS.findIndex(
                        (m) => m.key === metricKey
                      );
                      const metricDef = GRAPH_METRICS[metricIdx];
                      return (
                        <Line
                          key={metricKey}
                          type="monotone"
                          dataKey={metricKey}
                          name={metricDef?.label ?? metricKey}
                          stroke={CHART_COLORS[metricIdx % CHART_COLORS.length]}
                          strokeWidth={2}
                          dot={{ r: 4 }}
                          activeDot={{ r: 6 }}
                        />
                      );
                    })}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}

        {/* ════════════════  LOGGER TAB  ════════════════ */}
        {activeTab === "logger" && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-foreground mb-1">
                  Experimental Data Logger
                </h2>
                <p className="text-sm text-muted">
                  Define custom parameters and log manual observations to export to CSV.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="py-2.5 px-5 rounded-lg bg-surface border border-border text-foreground font-medium text-sm hover:border-accent hover:text-accent transition-all flex items-center gap-2"
                >
                  <span>⬆</span> Import CSV
                </button>
                <button
                  onClick={exportToCSV}
                  disabled={logData.length === 0}
                  className="py-2.5 px-5 rounded-lg bg-surface border border-border text-foreground font-medium text-sm hover:border-accent hover:text-accent transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  <span>⬇</span> Export CSV
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={importFromCSV}
                className="hidden"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* ── Left: Parameter Setup ── */}
              <div className="lg:col-span-1 space-y-6">
                <section className="bg-surface border border-border rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-foreground mb-4">
                    1. Define Parameters
                  </h3>

                  <div className="space-y-3 mb-5">
                    <div>
                      <input
                        type="text"
                        placeholder="Parameter Name (e.g. Pump Temp)"
                        value={newParam.name}
                        onChange={(e) => setNewParam({ ...newParam, name: e.target.value })}
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted/50 focus:border-accent outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="Unit (e.g. °C)"
                        value={newParam.unit}
                        onChange={(e) => setNewParam({ ...newParam, unit: e.target.value })}
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted/50 focus:border-accent outline-none"
                      />
                      <select
                        value={newParam.type}
                        onChange={(e) => setNewParam({ ...newParam, type: e.target.value as "number" | "text" })}
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground outline-none"
                      >
                        <option value="number">Number</option>
                        <option value="text">Text</option>
                      </select>
                    </div>
                    <button
                      onClick={handleAddParam}
                      disabled={!newParam.name}
                      className="w-full py-2 rounded-lg bg-surface-alt text-foreground text-sm font-medium hover:bg-border transition-colors disabled:opacity-50"
                    >
                      + Add Parameter
                    </button>
                  </div>

                  {logParams.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs text-muted mb-2 uppercase tracking-wider font-semibold">Active Parameters</p>
                      {logParams.map((p) => (
                        <div key={p.id} className="flex justify-between items-center bg-background border border-border rounded-md px-3 py-2">
                          <span className="text-sm text-foreground">
                            {p.name} {p.unit && <span className="text-muted text-xs">({p.unit})</span>}
                          </span>
                          <button onClick={() => handleRemoveParam(p.id)} className="text-muted hover:text-danger text-lg -mt-1">
                            &times;
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* ── Right: Data Entry & Table ── */}
              <div className="lg:col-span-2 space-y-6">
                <section className="bg-surface border border-border rounded-xl p-5 overflow-hidden flex flex-col h-[500px]">
                  <h3 className="text-sm font-semibold text-foreground mb-4 shrink-0">
                    2. Data Entry
                  </h3>

                  {logParams.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-center">
                      <p className="text-muted text-sm">Define at least one parameter on the left to start logging data.</p>
                    </div>
                  ) : (
                    <>
                      {/* Entry Form */}
                      <div className="flex flex-wrap items-end gap-3 p-4 bg-background border border-border rounded-lg mb-4 shrink-0">
                        {logParams.map((p) => (
                          <div key={`entry_${p.id}`} className="min-w-[120px] flex-1">
                            <label className="block text-xs text-muted mb-1 truncate">{p.name}</label>
                            <input
                              type={p.type === "number" ? "number" : "text"}
                              step="any"
                              value={newRowData[p.id] || ""}
                              onChange={(e) => setNewRowData({ ...newRowData, [p.id]: e.target.value })}
                              className="w-full bg-surface-alt border border-border rounded-md px-3 py-1.5 text-sm outline-none focus:border-accent"
                              placeholder={p.unit || "value"}
                            />
                          </div>
                        ))}
                        <button
                          onClick={handleAddLogEntry}
                          className="px-5 py-2 h-[34px] rounded-md bg-accent text-background font-semibold text-sm hover:bg-cyan-400 transition-colors"
                        >
                          Log Row
                        </button>
                      </div>

                      {/* Log Table */}
                      <div className="flex-1 overflow-auto border border-border rounded-lg bg-background">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead className="sticky top-0 bg-surface-alt border-b border-border z-10">
                            <tr>
                              <th className="py-2 px-3 text-muted font-medium sticky left-0 bg-surface-alt z-20 w-[140px]">Timestamp</th>
                              {logParams.map(p => (
                                <th key={`th_${p.id}`} className="py-2 px-3 text-muted font-medium whitespace-nowrap">
                                  {p.name} {p.unit && `(${p.unit})`}
                                </th>
                              ))}
                              <th className="py-2 px-3 text-muted font-medium w-[40px]"></th>
                            </tr>
                          </thead>
                          <tbody>
                            {logData.length === 0 ? (
                              <tr>
                                <td colSpan={logParams.length + 2} className="py-8 text-center text-muted">No entries logged yet.</td>
                              </tr>
                            ) : (
                              logData.map((row) => (
                                <tr key={row.id} className="border-b border-border hover:bg-surface/50 group">
                                  <td className="py-2 px-3 text-xs text-muted font-mono whitespace-nowrap sticky left-0 group-hover:bg-surface/50 bg-background">{row.timestamp.split(',')[1]}</td>
                                  {logParams.map(p => (
                                    <td key={`td_${row.id}_${p.id}`} className="py-2 px-3 text-foreground whitespace-nowrap">
                                      {row[p.id] !== undefined ? String(row[p.id]) : "-"}
                                    </td>
                                  ))}
                                  <td className="py-2 px-3 text-center">
                                    <button onClick={() => handleRemoveLogEntry(row.id)} className="text-muted hover:text-danger opacity-0 group-hover:opacity-100 transition-opacity">
                                      &times;
                                    </button>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

/* ─── Sub-components ─── */

function InputField({
  field,
  value,
  onChange,
}: {
  field: Field;
  value: number;
  onChange: (key: keyof ROInputs, value: string) => void;
}) {
  return (
    <div className="group">
      <label className="block text-xs font-medium text-muted mb-1.5 group-focus-within:text-accent transition-colors">
        {field.label}
        <span className="ml-1 text-accent/60">({field.unit})</span>
      </label>
      <input
        type="number"
        step="any"
        value={value || ""}
        placeholder={field.placeholder}
        onChange={(e) => onChange(field.key, e.target.value)}
        className="w-full bg-surface-alt border border-border rounded-lg px-3 py-2.5 text-sm text-foreground
          placeholder:text-muted/50 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/30
          transition-all duration-200"
      />
    </div>
  );
}

function ResultRow({ def, value }: { def: OutputDef; value: number }) {
  return (
    <div
      className={`flex items-center justify-between py-2.5 px-3 rounded-lg ${def.highlight
        ? "bg-accent/10 border border-accent/20"
        : "hover:bg-surface-alt"
        } transition-colors`}
    >
      <span className={`text-sm ${def.highlight ? "text-foreground font-medium" : "text-muted"}`}>
        {def.label}
      </span>
      <span className="flex items-center gap-1.5">
        <span
          className={`font-mono text-sm font-semibold ${def.highlight ? "text-accent" : "text-foreground"
            }`}
        >
          {def.format(value)}
        </span>
        {def.unit && (
          <span className="text-xs text-muted">{def.unit}</span>
        )}
      </span>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-surface-alt rounded-lg p-2.5">
      <p className="text-[10px] text-muted uppercase tracking-wider mb-0.5">
        {label}
      </p>
      <p className="text-sm font-mono font-semibold text-foreground">{value}</p>
    </div>
  );
}
