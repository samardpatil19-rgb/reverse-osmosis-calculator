# 💧 Reverse Osmosis System Design Calculator

A web-based **Computer-Aided Design (CAD)** tool for Domestic Reverse Osmosis water purification systems. Built for engineers, researchers, and technicians to design, analyze, and optimize RO membrane systems with real-time calculations and experimental data logging.

---

## 🎯 Key Highlights

| Metric | Value |
|---|---|
| **Calculation Parameters** | 9 inputs → 12 outputs |
| **Math Engine Accuracy** | 100% digit-for-digit match vs Python reference |
| **Output Metrics Computed** | Kw, Qp, Recovery, Flux, β, TDS (permeate/reject), NDP, Pump Pressure + more |
| **History Storage** | Up to 50 calculation runs (localStorage) |
| **Graph Metrics** | 6 selectable performance trend lines |
| **Data Logger** | Unlimited custom parameters + CSV export |
| **Backend Dependency** | Zero — fully client-side offline operation |

---

## 🧮 Calculation Engine

The core engine is a **1:1 port** of a validated Python RO model (`run_ro_calculator()`), preserving all variable names, formulas, and physical constants.

### Input Parameters (9 total)

#### Section 1 — Membrane Test Conditions (6 fields)
| Parameter | Unit | Example |
|---|---|---|
| Membrane Rating | GPD | 100 |
| Active Area | m² | 0.58 |
| Test Permeate Flow | L/hr | 15.75 |
| Test Pressure | psi | 65 |
| Test Feed TDS | ppm | 500 |
| Test Salt Rejection | % | 98 |

#### Section 2 — Operating Targets (3 fields)
| Parameter | Unit | Example |
|---|---|---|
| Operating Feed TDS | ppm | 1500 |
| Desired Feed Flow Rate (Qf) | L/hr | 1.5 |
| Flow Restrictor Rating (Qr) | ml/min | 10 |

### Output Parameters (12 total)
| Output | Unit | Sample Result |
|---|---|---|
| Water Permeating Constant (Kw) | LMH/psi | 0.460 |
| Target Permeate (Qp) | L/hr | 0.90 |
| System Recovery | % | 60.0 |
| Average Flow (Q_avg) | L/hr | 1.20 |
| Crossflow Velocity (V) | m/s | 0.00024 |
| Membrane Flux (Jw) | LMH | 1.55 |
| Concentration Polarization (β) | — | 1.13 |
| Permeate TDS | ppm | 52.5 |
| Reject TDS | ppm | 3750.0 |
| Wall Osmotic Pressure | psi | 32.7 |
| Required NDP | psi | 3.4 |
| **Total Pump Pressure** | **psi** | **36.1** |

### Physics & Models Used
- **Solution-Diffusion Model** — Water flux through RO membranes
- **Concentration Polarization** — Exponential boundary layer model (`β = exp(J/K)`)
- **Fluid Dynamics** — Reynolds (Re), Schmidt (Sc), Sherwood (Sh) correlations
- **Osmotic Pressure** — Linear TDS-based approximation (`π = TDS × 0.011 psi/ppm`)
- **Mass Balance** — Feed/permeate/reject flow conservation

### Verified Accuracy

Exact same inputs were run through both the Python reference script and the TypeScript engine:

```
Python Output          TypeScript Output      Match
─────────────────────────────────────────────────
Kw:           0.460    Kw:           0.460    ✅
Qp (L/hr):    0.90     Qp (L/hr):    0.90     ✅
Recovery:     60.0%    Recovery:     60.0%    ✅
Q_avg (L/hr): 1.20     Q_avg (L/hr): 1.20     ✅
V (m/s):      0.00024  V (m/s):      0.00024  ✅
Jw (LMH):     1.55     Jw (LMH):     1.55     ✅
Beta:         1.13     Beta:         1.13     ✅
Permeate TDS: 52.5     Permeate TDS: 52.5     ✅
Reject TDS:   3750.0   Reject TDS:   3750.0   ✅
Pi_wall:      32.7     Pi_wall:      32.7     ✅
NDP (psi):    3.4      NDP (psi):    3.4      ✅
Req Pressure: 36.1     Req Pressure: 36.1     ✅
─────────────────────────────────────────────────
                       12/12 outputs matched  ✅
```

---

## 📊 Features

### 1. Real-Time Calculator
- Input membrane specs and operating targets
- Instant results with clear error handling (invalid flow, restrictor mismatch)
- Highlighted key outputs (Permeate TDS, Total Pump Pressure)

### 2. Calculation History
- Auto-saves every successful run to `localStorage`
- Stores up to **50 runs** with full input/output snapshots
- Summary cards showing key metrics at a glance

### 3. Performance Trend Graphs
- **6 selectable metrics**: Pump Pressure, Permeate TDS, Recovery, Flux, β, Reject TDS
- Multi-line overlay comparison across saved runs
- Interactive tooltips and legend (powered by Recharts)
- Requires minimum **2 runs** to generate trends

### 4. Experimental Data Logger
- **Dynamic parameter builder** — define any number of custom columns (Name, Unit, Type)
- **Spreadsheet-like data entry** — quick row logging with inline form
- **Persistent offline storage** — all data saved to localStorage automatically
- **CSV Export** — one-click download formatted for Google Sheets / Excel
- Supports both **numeric** and **text** field types
- Individual row deletion with hover-reveal controls

---

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | Next.js 15 (App Router) |
| **Language** | TypeScript |
| **Styling** | Tailwind CSS v4 |
| **Charts** | Recharts |
| **Storage** | Browser localStorage |
| **Fonts** | Geist Sans + Geist Mono |
| **Build Tool** | Turbopack |

---

## 📁 Project Structure

```
reverse-osmosis-calculator/
├── src/
│   ├── app/
│   │   ├── globals.css          # Design system (dark engineering theme)
│   │   ├── layout.tsx           # Root layout + metadata
│   │   └── page.tsx             # Main UI (Calculator, History, Graphs, Logger)
│   └── lib/
│       └── ro-engine.ts         # Core calculation engine (Python port)
├── public/
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** ≥ 18.x
- **npm** ≥ 9.x

### Installation

```bash
# Clone the repository
git clone https://github.com/samardpatil19-rgb/reverse-osmosis-calculator.git
cd reverse-osmosis-calculator

# Install dependencies
npm install

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build

```bash
npm run build
npm start
```

---

## 📐 How It Works

```
┌─────────────────────┐     ┌──────────────────┐     ┌─────────────────────┐
│   USER INPUTS (9)   │────▶│   RO ENGINE      │────▶│   OUTPUTS (12)      │
│                     │     │                  │     │                     │
│ • Membrane Specs    │     │ • Baseline Kw    │     │ • Permeate Flow     │
│ • Test Conditions   │     │ • Mass Balance   │     │ • Recovery %        │
│ • Operating Targets │     │ • TDS Calc       │     │ • Flux & Velocity   │
│                     │     │ • Fluid Dynamics │     │ • Beta (Conc. Pol.) │
│                     │     │ • Pressure Stack │     │ • TDS (perm/reject) │
│                     │     │                  │     │ • Pump Pressure     │
└─────────────────────┘     └──────────────────┘     └─────────────────────┘
                                                              │
                                                     ┌───────▼───────┐
                                                     │  localStorage │
                                                     │  (50 runs)    │
                                                     └───────┬───────┘
                                                              │
                                                     ┌───────▼───────┐
                                                     │  Recharts     │
                                                     │  Trend Graphs │
                                                     └───────────────┘
```

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).
