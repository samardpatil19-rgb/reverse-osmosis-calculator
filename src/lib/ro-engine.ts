/**
 * RO System Design Calculator — Direct 1:1 port of Python script.
 * All variable names and formulas preserved exactly.
 */

export interface ROInputs {
    // Section 1: Membrane Test Conditions
    gpd: number;           // Membrane Rating (GPD)
    am: number;            // Active Area (m²)
    test_qp: number;       // Test Permeate Flow (L/hr)
    test_p: number;        // Test Pressure (psi)
    test_tds: number;      // Test Feed TDS (ppm)
    test_rej: number;      // Test Salt Rejection (%) — entered as %, stored as %

    // Section 2: Operating Targets
    oper_tds: number;      // Operating Feed TDS (ppm)
    qf_lhr: number;        // Desired Feed Flow Rate (L/hr)
    qr_mlmin: number;      // Flow Restrictor Rating (ml/min)
}

export interface ROOutputs {
    kw: number;            // Water Permeating Constant (LMH/psi)
    qp_lhr: number;        // Target Permeate (L/hr)
    recovery: number;      // System Recovery (fraction)
    qavg_lhr: number;      // Average Flow (L/hr)
    V: number;             // Crossflow Velocity (m/s)
    jw_lmh: number;        // Membrane Flux (LMH)
    beta: number;          // Concentration Polarization
    permeate_tds: number;  // Permeate TDS (ppm)
    reject_tds: number;    // Reject TDS (ppm)
    pi_wall: number;       // Wall Osmotic Pressure (psi)
    ndp: number;           // Required NDP (psi)
    req_pressure: number;  // Total Pump Pressure (psi)
}

export interface ROResult {
    success: boolean;
    error?: string;
    outputs?: ROOutputs;
}

export function calculateRO(inputs: ROInputs): ROResult {
    const {
        am,
        test_qp,
        test_p,
        test_tds,
        qf_lhr,
        qr_mlmin,
        oper_tds,
    } = inputs;

    const test_rej = inputs.test_rej / 100.0; // convert % to fraction

    // --- Step 1: Calculate Baseline Kw ---
    const test_recovery = 0.15;
    const test_reject_tds = test_tds * (1 / (1 - test_recovery));
    const test_avg_tds = (test_tds + test_reject_tds) / 2;
    const test_pi = test_avg_tds * 0.011;

    const test_ndp = test_p - test_pi;
    const test_jw = test_qp / am;
    const kw = test_jw / test_ndp;

    // --- Step 2: Flow Mass Balance ---
    const qr_lhr = (qr_mlmin * 60) / 1000;
    const qp_lhr = qf_lhr - qr_lhr;

    if (qp_lhr <= 0) {
        return {
            success: false,
            error:
                "Flow restrictor is too large for this feed flow. No permeate is produced.",
        };
    }
    if (qf_lhr <= qr_lhr) {
        return {
            success: false,
            error: "Feed flow must be greater than reject flow.",
        };
    }

    const recovery = qp_lhr / qf_lhr;

    // --- Step 3: TDS Calculations ---
    const conc_factor = 1 / (1 - recovery);
    const reject_tds = conc_factor * oper_tds;
    const oper_avg_tds = (oper_tds + reject_tds) / 2;
    const permeate_tds = (1 - test_rej) * oper_avg_tds;

    // --- Step 4: Physical Constants & Fluid Dynamics (for Beta) ---
    const rho = 1000;        // kg/m³
    const u = 0.00089;       // Pa·s
    const D = 1.5e-9;        // m²/s
    const hsp = 0.0007112;   // m
    const dh = 2 * hsp;
    const E = 0.85;

    const W = am / 0.254;
    const Ac = W * hsp * E;

    const qavg_lhr = (qf_lhr + qp_lhr) / 2;
    const qavg_m3s = qavg_lhr / (1000 * 3600);

    const V = qavg_m3s / Ac;
    const Re = (rho * V * dh) / u;
    const Sc = u / (rho * D);
    const Sh = 0.644 * Math.pow(Re, 0.5) * Math.pow(Sc, 0.33);
    const K = (Sh * D) / dh;

    const jw_lmh = qp_lhr / am;
    const J_ms = (jw_lmh * 1e-3) / 3600;
    const beta = Math.exp(J_ms / K);

    // --- Step 5: Pressure Stacking ---
    const pi_avg = oper_avg_tds * 0.011;
    const pi_wall = beta * pi_avg;
    const ndp = jw_lmh / kw;
    const req_pressure = ndp + pi_wall;

    return {
        success: true,
        outputs: {
            kw,
            qp_lhr,
            recovery,
            qavg_lhr,
            V,
            jw_lmh,
            beta,
            permeate_tds,
            reject_tds,
            pi_wall,
            ndp,
            req_pressure,
        },
    };
}
