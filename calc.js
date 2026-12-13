/* MEDHELP calculators: scores, criteria and formulas used across the chapters.
   Pure logic and short interpretation notes only; no chapter text lives here.
   Each calculator: id, name, short, cat, chapters (ids that use it), fields, compute(values) -> result or null,
   about (what it is for), formula, source, examples (validation cases run by tools/test-calcs.js). */
(function (root) {
  'use strict';

  /* ---------- Field helpers ---------- */
  // num: number box. unit = canonical unit; alt = [[label, factor]] where canonical = typed value × factor.
  function num(id, label, o) { o = o || {}; return { t: 'num', id: id, label: label, unit: o.unit || '', alt: o.alt || [], min: o.min, max: o.max, step: o.step || 'any', hint: o.hint || '', opt: !!o.opt }; }
  function yn(id, label, pts, hint) { return { t: 'yn', id: id, label: label, pts: pts == null ? 1 : pts, hint: hint || '' }; }
  // sel: pick one. opts = [[text, value]]
  function sel(id, label, opts, o) { o = o || {}; return { t: 'sel', id: id, label: label, opts: opts, hint: o.hint || '', def: o.def, opt: !!o.opt }; }
  function head(text) { return { t: 'head', label: text }; }

  var SEX = sel('sex', 'Sex', [['Female', 'f'], ['Male', 'm']]);
  var AGE = num('age', 'Age', { unit: 'years', min: 18, max: 110, step: 1 });
  var SCR = num('scr', 'Serum creatinine', { unit: 'mg/dL', alt: [['µmol/L', 1 / 88.4]], min: 0.1, max: 25 });
  var WT = num('wt', 'Weight', { unit: 'kg', min: 20, max: 300 });
  var HT = num('ht', 'Height', { unit: 'cm', alt: [['m', 100], ['inches', 2.54]], min: 100, max: 230 });
  var BILI = num('bili', 'Bilirubin (total)', { unit: 'mg/dL', alt: [['µmol/L', 1 / 17.1]], min: 0.1, max: 60 });
  var ALB = num('alb', 'Albumin', { unit: 'g/dL', alt: [['g/L', 0.1]], min: 0.5, max: 7 });
  var INR = num('inr', 'INR', { unit: '', min: 0.5, max: 15 });
  var NA = num('na', 'Sodium', { unit: 'mmol/L', min: 100, max: 180 });
  var PLT = num('plt', 'Platelets', { unit: '×10⁹/L', alt: [['/µL', 0.001]], min: 1, max: 2000 });
  var AST = num('ast', 'AST', { unit: 'U/L', min: 1, max: 10000 });
  var ALT = num('alt', 'ALT', { unit: 'U/L', min: 1, max: 10000 });
  var TC = num('tc', 'Total cholesterol', { unit: 'mg/dL', alt: [['mmol/L', 38.67]], min: 50, max: 700 });
  var HDL = num('hdl', 'HDL cholesterol', { unit: 'mg/dL', alt: [['mmol/L', 38.67]], min: 5, max: 200 });
  var TG = num('tg', 'Triglycerides', { unit: 'mg/dL', alt: [['mmol/L', 88.57]], min: 10, max: 5000 });

  function r(x, d) { var p = Math.pow(10, d || 0); return Math.round(x * p + (x >= 0 ? 1e-9 : -1e-9)) / p; }
  function f(x, d) { return r(x, d).toFixed(d || 0); }
  function sum(v, ids) { return ids.reduce(function (a, k) { return a + (+v[k] || 0); }, 0); }
  function pct(x, d) { return f(x * 100, d == null ? 1 : d); }

  /* ---------- Shared formulas ---------- */
  function ckdEpiCr(scr, age, sex) {           // CKD-EPI 2021 creatinine, race-free
    var fem = sex === 'f', k = fem ? 0.7 : 0.9, a = fem ? -0.241 : -0.302;
    return 142 * Math.pow(Math.min(scr / k, 1), a) * Math.pow(Math.max(scr / k, 1), -1.2) * Math.pow(0.9938, age) * (fem ? 1.012 : 1);
  }
  function ckdEpiCrCys(scr, scys, age, sex) {  // CKD-EPI 2021 creatinine–cystatin C
    var fem = sex === 'f', k = fem ? 0.7 : 0.9, a = fem ? -0.219 : -0.144;
    return 135 * Math.pow(Math.min(scr / k, 1), a) * Math.pow(Math.max(scr / k, 1), -0.544) *
      Math.pow(Math.min(scys / 0.8, 1), -0.323) * Math.pow(Math.max(scys / 0.8, 1), -0.778) * Math.pow(0.9961, age) * (fem ? 0.963 : 1);
  }
  function gStage(e) { return e >= 90 ? 'G1' : e >= 60 ? 'G2' : e >= 45 ? 'G3a' : e >= 30 ? 'G3b' : e >= 15 ? 'G4' : 'G5'; }
  function aStage(acr) { return acr < 30 ? 'A1' : acr <= 300 ? 'A2' : 'A3'; }
  var KDIGO_RISK = { // rows G1..G5, cols A1..A3 → 0 low, 1 moderate, 2 high, 3 very high
    G1: [0, 1, 2], G2: [0, 1, 2], G3a: [1, 2, 3], G3b: [2, 3, 3], G4: [3, 3, 3], G5: [3, 3, 3] };
  function ibw(htCm, sex) { var inch = htCm / 2.54 - 60; return (sex === 'm' ? 50 : 45.5) + 2.3 * inch; }

  var LV = ['ok', 'warn', 'bad'];

  /* ---------- Calculators ---------- */
  var C = [];

  /* ===== Kidney ===== */
  C.push({
    id: 'egfr', name: 'eGFR (CKD-EPI 2021)', short: 'eGFR', cat: 'kidney',
    chapters: ['ckd', 't2dm', 'htn', 'hf', 'af', 'gout', 'lipid', 'kneeoa', 'cystitis', 'osteoporosis', 'ra', 'neuropain', 'oab', 'bph', 'masld', 'obesity'],
    about: 'Estimated GFR from creatinine, with cystatin C if you have it. Race-free 2021 equations, as used by KDIGO 2024.',
    fields: [AGE, SEX, SCR, num('cys', 'Cystatin C', { unit: 'mg/L', min: 0.2, max: 10, opt: true })],
    compute: function (v) {
      var e = ckdEpiCr(v.scr, v.age, v.sex), x = [];
      if (v.cys) { var e2 = ckdEpiCrCys(v.scr, v.cys, v.age, v.sex); x.push('Creatinine only: ' + Math.round(e) + ' mL/min/1.73 m²'); e = e2; }
      var g = gStage(e), lvl = e >= 60 ? 'ok' : e >= 30 ? 'warn' : 'bad';
      x.push('For drug doses that use creatinine clearance (DOACs, many antibiotics), use the Cockcroft–Gault calculator instead.');
      return { v: Math.round(e), u: 'mL/min/1.73 m²', lvl: lvl, h: 'Stage ' + g + (v.cys ? ' (creatinine–cystatin C)' : ''),
        t: { G1: 'Normal or high. CKD only if another marker of kidney damage is present.', G2: 'Mildly decreased. CKD only if another marker of kidney damage is present.',
          G3a: 'Mildly to moderately decreased.', G3b: 'Moderately to severely decreased.', G4: 'Severely decreased. Refer to nephrology.', G5: 'Kidney failure.' }[g] +
          ' CKD needs the change to last more than 3 months; stage with urine ACR too.', x: x };
    },
    formula: 'eGFR = 142 × min(Scr/κ, 1)^α × max(Scr/κ, 1)^−1.200 × 0.9938^age × 1.012 [if female]; κ 0.7 (F) or 0.9 (M), α −0.241 (F) or −0.302 (M). With cystatin C: 135 × min(Scr/κ,1)^α × max(Scr/κ,1)^−0.544 × min(Scys/0.8,1)^−0.323 × max(Scys/0.8,1)^−0.778 × 0.9961^age × 0.963 [if female]; α −0.219 (F) or −0.144 (M).',
    source: 'Inker LA et al. New creatinine- and cystatin C–based equations to estimate GFR without race. N Engl J Med 2021;385:1737–49. KDIGO 2024 CKD guideline.',
    examples: [
      { in: { age: 43, sex: 'f', scr: 1.5 }, out: 44, note: 'preventr R package test (CKD-EPI 2021)' },
      { in: { age: 43, sex: 'm', scr: 88 / 88.4 }, out: 96, note: 'preventr R package test, 88 µmol/L' },
      { in: { age: 60, sex: 'm', scr: 1.2, cys: 1.4 }, out: 59, note: 'Creatinine–cystatin C 2021, hand calculation: 135 × 0.855 × 0.647 × 0.791 = 59' }
    ]
  });

  C.push({
    id: 'crcl', name: 'Creatinine clearance (Cockcroft–Gault)', short: 'CrCl', cat: 'kidney',
    chapters: ['af', 'vte', 'neuropain', 'hepb', 'osteoporosis', 'ckd', 'cellulitis', 'epilepsy', 'tb', 'typhoid', 'cystitis', 'cap', 'stroke'],
    about: 'Creatinine clearance for drug dosing. DOAC labels and most renal dose tables were built on this, not on eGFR.',
    fields: [AGE, SEX, WT, SCR, num('ht', 'Height (for ideal body weight)', { unit: 'cm', alt: [['m', 100], ['inches', 2.54]], min: 100, max: 230, opt: true })],
    compute: function (v) {
      var cg = function (w) { return (140 - v.age) * w / (72 * v.scr) * (v.sex === 'f' ? 0.85 : 1); };
      var c = cg(v.wt), x = [];
      if (v.ht) {
        var i = ibw(v.ht, v.sex), adj = i + 0.4 * (v.wt - i);
        x.push('Ideal body weight ' + f(i, 1) + ' kg → CrCl ' + f(cg(i), 0) + ' mL/min');
        if (v.wt > 1.2 * i) x.push('Weight is over 120% of ideal. Adjusted body weight ' + f(adj, 1) + ' kg → CrCl ' + f(cg(adj), 0) + ' mL/min. Many references use adjusted weight in obesity; DOAC labels use actual weight.');
      }
      var lvl = c >= 50 ? 'ok' : c >= 30 ? 'warn' : 'bad';
      return { v: Math.round(c), u: 'mL/min', lvl: lvl, h: c >= 50 ? 'Above 50 mL/min' : c >= 30 ? '30–49 mL/min' : c >= 15 ? '15–29 mL/min' : 'Below 15 mL/min',
        t: 'Use this band with the dose table in the chapter for the drug. Recheck when the patient is unwell or dehydrated.', x: x };
    },
    formula: 'CrCl (mL/min) = (140 − age) × weight (kg) ÷ (72 × serum creatinine in mg/dL) × 0.85 if female. Ideal body weight = 50 (M) or 45.5 (F) + 2.3 kg per inch over 5 feet; adjusted = IBW + 0.4 × (actual − IBW).',
    source: 'Cockcroft DW, Gault MH. Prediction of creatinine clearance from serum creatinine. Nephron 1976;16:31–41. Devine BJ, Drug Intell Clin Pharm 1974 (ideal body weight).',
    examples: [
      { in: { age: 60, sex: 'm', wt: 72, scr: 1.0 }, out: 80, note: 'Hand calculation: 80 × 72 ÷ 72 = 80' },
      { in: { age: 80, sex: 'f', wt: 55, scr: 1.2 }, out: 32, note: 'Hand calculation: 60 × 55 ÷ 86.4 × 0.85 = 32.5' }
    ]
  });

  C.push({
    id: 'kdigo', name: 'CKD stage and risk (KDIGO G and A)', short: 'KDIGO', cat: 'kidney',
    chapters: ['ckd', 't2dm', 'htn'],
    about: 'Puts eGFR and urine albumin–creatinine ratio (ACR) together into the KDIGO G/A stage and its risk colour.',
    fields: [num('egfr', 'eGFR', { unit: 'mL/min/1.73 m²', min: 1, max: 200 }), num('acr', 'Urine ACR', { unit: 'mg/g', alt: [['mg/mmol', 8.84]], min: 0, max: 20000 })],
    compute: function (v) {
      var g = gStage(v.egfr), a = aStage(v.acr), k = KDIGO_RISK[g][['A1', 'A2', 'A3'].indexOf(a)];
      var names = ['Low risk (green)', 'Moderately increased risk (yellow)', 'High risk (orange)', 'Very high risk (red)'];
      var x = ['Record as cause + ' + g + ' ' + a + ', for example "diabetic CKD ' + g + ' ' + a + '".'];
      if ((g === 'G1' || g === 'G2') && a === 'A1') x.push('No CKD unless another marker of kidney damage is present (haematuria, structural change).');
      if (v.acr > 700) x.push('ACR above 700 mg/g: KDIGO lists this as a reason to refer.');
      if (v.egfr < 30) x.push('eGFR below 30: refer to nephrology.');
      return { v: g + ' ' + a, u: '', lvl: k === 0 ? 'ok' : k === 1 ? 'warn' : 'bad', h: names[k], t: 'Higher risk means more frequent monitoring and earlier referral. Both results must be persistent (over 3 months).', x: x };
    },
    formula: 'G1 ≥90, G2 60–89, G3a 45–59, G3b 30–44, G4 15–29, G5 <15 mL/min/1.73 m². A1 <30, A2 30–300, A3 >300 mg/g (3 and 30 mg/mmol). Risk colour from the KDIGO heat map.',
    source: 'KDIGO 2024 Clinical Practice Guideline for the Evaluation and Management of CKD. Kidney Int 2024;105(4S):S117–S314.',
    examples: [
      { in: { egfr: 52, acr: 120 }, out: 'G3a A2', note: 'KDIGO heat map: G3a A2 = high risk' },
      { in: { egfr: 95, acr: 10 }, out: 'G1 A1', note: 'KDIGO heat map: low risk' }
    ]
  });

  C.push({
    id: 'kfre', name: 'Kidney failure risk (KFRE, 4-variable)', short: 'KFRE', cat: 'kidney',
    chapters: ['ckd'],
    about: 'Risk of needing dialysis or a transplant in 2 and 5 years, for adults with CKD G3–G5. Uses the non-North American calibration.',
    fields: [AGE, SEX, num('egfr', 'eGFR', { unit: 'mL/min/1.73 m²', min: 5, max: 60 }), num('acr', 'Urine ACR', { unit: 'mg/g', alt: [['mg/mmol', 8.84]], min: 1, max: 20000 })],
    compute: function (v) {
      var s = -0.2201 * (v.age / 10 - 7.036) + 0.2467 * ((v.sex === 'm' ? 1 : 0) - 0.5642) - 0.5567 * (v.egfr / 5 - 7.222) + 0.4510 * (Math.log(v.acr) - 5.137);
      var r2 = 1 - Math.pow(0.9832, Math.exp(s)), r5 = 1 - Math.pow(0.9365, Math.exp(s));
      var lvl = r5 >= 0.4 ? 'bad' : r5 >= 0.03 ? 'warn' : 'ok';
      return { v: pct(r5), u: '% in 5 years', lvl: lvl, h: '2-year risk ' + pct(r2) + '%',
        t: r5 >= 0.4 ? '5-year risk 40% or more: plan for kidney replacement therapy with nephrology (KDIGO uses 2-year risk above 10% to start planning).' :
          r5 >= 0.03 ? '5-year risk 3–5% or more: KDIGO suggests nephrology referral.' : 'Low risk of kidney failure. Keep treating to slow progression and cut cardiovascular risk.',
        x: ['Valid for eGFR below 60. Less accurate in people over 75 and in rapidly changing kidney function.'] };
    },
    formula: 'Score = −0.2201 × (age/10 − 7.036) + 0.2467 × (male − 0.5642) − 0.5567 × (eGFR/5 − 7.222) + 0.4510 × (ln ACR[mg/g] − 5.137). Risk = 1 − 0.9832^exp(score) at 2 years; 1 − 0.9365^exp(score) at 5 years (non-North America).',
    source: 'Tangri N et al. Multinational assessment of accuracy of equations for predicting risk of kidney failure. JAMA 2016;315:164–74. KDIGO 2024.',
    examples: [
      { in: { age: 60, sex: 'm', egfr: 30, acr: 300 }, out: 20.9, note: 'kfre Python package 0.1.18 risk_pred (4-variable, non-North America): 5-year 20.86%, 2-year 5.86%' },
      { in: { age: 70, sex: 'f', egfr: 20, acr: 1000 }, out: 53.6, note: 'kfre Python package 0.1.18: 5-year 53.64%, 2-year 18.01%' }
    ]
  });

  /* ===== Heart and vessels ===== */
  C.push({
    id: 'chadsva', name: 'CHA₂DS₂-VA (AF stroke risk)', short: 'CHA₂DS₂-VA', cat: 'heart',
    chapters: ['af', 'stroke'],
    about: 'Stroke risk in atrial fibrillation, to decide on an oral anticoagulant. ESC 2024 dropped the point for female sex.',
    fields: [yn('chf', 'Congestive heart failure (or LVEF 40% or less)'), yn('htn', 'Hypertension (or on treatment)'),
      sel('agep', 'Age', [['Under 65', 0], ['65–74', 1], ['75 or older', 2]]), yn('dm', 'Diabetes'),
      yn('stroke', 'Previous stroke, TIA or systemic embolism', 2), yn('vasc', 'Vascular disease (MI, peripheral artery disease, aortic plaque)'),
      sel('sex', 'Sex (only for the older CHA₂DS₂-VASc)', [['Female', 'f'], ['Male', 'm']], { opt: true })],
    compute: function (v) {
      var s = sum(v, ['chf', 'htn', 'agep', 'dm', 'stroke', 'vasc']);
      var x = ['Hypertrophic cardiomyopathy or cardiac amyloidosis: anticoagulate whatever the score.', 'Aspirin is not stroke prevention for AF.'];
      if (v.sex) x.unshift('CHA₂DS₂-VASc (US guideline) = ' + (s + (v.sex === 'f' ? 1 : 0)) + '. Treat men at 2 or more and women at 3 or more.');
      return { v: s, u: '/ 8', lvl: s >= 2 ? 'bad' : s === 1 ? 'warn' : 'ok',
        h: s >= 2 ? 'Anticoagulation recommended' : s === 1 ? 'Anticoagulation should be considered' : 'Anticoagulation not needed for stroke prevention',
        t: s >= 2 ? 'Offer a DOAC unless contraindicated. Fix modifiable bleeding risks; do not withhold anticoagulation on a bleeding score alone.' :
          s === 1 ? 'Discuss with the patient; ESC 2024 says OAC should be considered.' : 'Reassess risk factors at least yearly.', x: x };
    },
    formula: 'C 1, H 1, A₂ (age 75+) 2, D 1, S₂ (stroke/TIA/embolism) 2, V 1, A (65–74) 1. Range 0–8.',
    source: 'Van Gelder IC et al. 2024 ESC Guidelines for the management of atrial fibrillation. Eur Heart J 2024;45:3314–414. Joglar JA et al. 2023 ACC/AHA/ACCP/HRS AF guideline (CHA₂DS₂-VASc).',
    examples: [
      { in: { chf: 0, htn: 1, agep: 1, dm: 1, stroke: 0, vasc: 0 }, out: 3, note: 'ESC 2024: hypertension + age 65–74 + diabetes = 3' },
      { in: { chf: 0, htn: 0, agep: 0, dm: 0, stroke: 0, vasc: 0, sex: 'f' }, out: 0, note: 'Woman with no risk factors: VA 0 (VASc 1, still no OAC)' }
    ]
  });

  C.push({
    id: 'hasbled', name: 'HAS-BLED (bleeding risk on anticoagulation)', short: 'HAS-BLED', cat: 'heart',
    chapters: ['af', 'vte'],
    about: 'Flags patients on anticoagulants who need closer review and correction of bleeding risk factors. It is not a reason on its own to withhold anticoagulation.',
    fields: [yn('h', 'Uncontrolled hypertension (systolic above 160)'), yn('ren', 'Abnormal kidney function (dialysis, transplant, creatinine 2.26 mg/dL / 200 µmol/L or more)'),
      yn('liv', 'Abnormal liver function (cirrhosis, or bilirubin above 2× and AST/ALT above 3× normal)'), yn('s', 'Previous stroke'),
      yn('b', 'Previous major bleeding or bleeding tendency (anaemia, low platelets)'), yn('l', 'Labile INR (on warfarin, time in range under 60%)'),
      yn('e', 'Age over 65'), yn('d', 'Drugs that raise bleeding risk (antiplatelet, NSAID)'), yn('a', 'Alcohol 8 or more drinks a week')],
    compute: function (v) {
      var s = sum(v, ['h', 'ren', 'liv', 's', 'b', 'l', 'e', 'd', 'a']);
      return { v: s, u: '/ 9', lvl: s >= 3 ? 'bad' : s === 2 ? 'warn' : 'ok', h: s >= 3 ? 'High bleeding risk' : s === 2 ? 'Moderate bleeding risk' : 'Low bleeding risk',
        t: s >= 3 ? 'Correct what can be changed (BP, NSAIDs, antiplatelets, alcohol, labile INR) and review more often. The stroke benefit usually still outweighs the bleeding risk.' :
          'Still correct modifiable factors at each review.', x: ['ESC 2024 prefers looking for modifiable risk factors over relying on any one bleeding score.'] };
    },
    formula: 'One point each: Hypertension, Abnormal renal, Abnormal liver, Stroke, Bleeding, Labile INR, Elderly (>65), Drugs, Alcohol. Range 0–9; 3 or more = high risk.',
    source: 'Pisters R et al. A novel user-friendly score (HAS-BLED) to assess 1-year risk of major bleeding in patients with atrial fibrillation. Chest 2010;138:1093–100. ESC 2024 AF guideline.',
    examples: [
      { in: { h: 1, e: 1, d: 1 }, out: 3, note: 'Pisters 2010: H + E + D = 3, high risk' },
      { in: {}, out: 0, note: 'No risk factors' }
    ]
  });

  C.push({
    id: 'prevent', noPts: true, name: 'PREVENT 10-year cardiovascular risk', short: 'PREVENT', cat: 'heart',
    chapters: ['lipid', 't2dm', 'htn', 'obesity', 'ckd'],
    about: 'AHA PREVENT base equations: 10-year risk of total cardiovascular disease, atherosclerotic disease (ASCVD) and heart failure. For adults 30–79 without known cardiovascular disease.',
    fields: [num('age', 'Age', { unit: 'years', min: 30, max: 79, step: 1 }), SEX, TC, HDL, num('sbp', 'Systolic BP', { unit: 'mmHg', min: 90, max: 200 }),
      yn('bptx', 'On blood pressure medicine'), yn('dm', 'Diabetes'), yn('smk', 'Current smoker'),
      num('egfr', 'eGFR', { unit: 'mL/min/1.73 m²', min: 15, max: 140, hint: 'Use the eGFR calculator if you only have creatinine.' }),
      num('bmi', 'BMI', { unit: 'kg/m²', min: 18.5, max: 39.9 }), yn('statin', 'On a statin')],
    compute: function (v) {
      var co = PREVENT[v.sex], mmol = 0.02586;
      var age = (v.age - 55) / 10, nh = (v.tc - v.hdl) * mmol - 3.5, hd = (v.hdl * mmol - 1.3) / 0.3,
        sl = (Math.min(v.sbp, 110) - 110) / 20, sh = (Math.max(v.sbp, 110) - 130) / 20,
        bl = (Math.min(v.bmi, 30) - 25) / 5, bh = (Math.max(v.bmi, 30) - 30) / 5,
        el = (Math.min(v.egfr, 60) - 60) / -15, eh = (Math.max(v.egfr, 60) - 90) / -15,
        dm = v.dm ? 1 : 0, sm = v.smk ? 1 : 0, bp = v.bptx ? 1 : 0, st = v.statin ? 1 : 0;
      var x = [age, nh, hd, sl, sh, dm, sm, bl, bh, el, eh, bp, st, bp * sh, st * nh, age * nh, age * hd, age * sh, age * dm, age * sm, age * bh, age * el, 1];
      function risk(b) { var lo = 0; for (var i = 0; i < x.length; i++) lo += b[i] * x[i]; return Math.exp(lo) / (1 + Math.exp(lo)); }
      var cvd = risk(co.cvd), as = risk(co.ascvd), hf = risk(co.hf), p = as * 100;
      var band = p >= 10 ? 'High (10% or more)' : p >= 5 ? 'Intermediate (5% to under 10%)' : p >= 3 ? 'Borderline (3% to under 5%)' : 'Low (under 3%)';
      return { v: pct(as), u: '% ASCVD in 10 years', lvl: p >= 10 ? 'bad' : p >= 3 ? 'warn' : 'ok', h: band,
        t: p >= 10 ? 'Statin indicated for primary prevention; see the dyslipidaemia chapter for intensity and LDL goal.' :
          p >= 3 ? 'Discuss a statin. Risk enhancers favour treatment, and South Asian ancestry is one of them.' : 'Lifestyle advice; reassess in 4–6 years or sooner if risk factors change.',
        x: ['Total CVD ' + pct(cvd) + '% · Heart failure ' + pct(hf) + '% in 10 years.', 'PREVENT has not been validated in Pakistani populations.', 'Not for people with known ASCVD, LDL-C 190 mg/dL or more, or most adults with diabetes aged 40–75 (these already qualify for a statin).'] };
    },
    formula: 'Logistic model with sex-specific coefficients: age, non-HDL-C, HDL-C, systolic BP (spline at 110), diabetes, smoking, BMI (heart failure only), eGFR (spline at 60), BP treatment, statin and age interactions. Risk = e^x ÷ (1 + e^x).',
    source: 'Khan SS et al. Development and validation of the American Heart Association PREVENT equations. Circulation 2024;149:430–49 (coefficients from the supplement, as packaged in the preventr R package). 2026 ACC/AHA dyslipidaemia guideline for risk bands.',
    examples: [
      { in: { age: 50, sex: 'f', tc: 200, hdl: 45, sbp: 160, bptx: 1, dm: 1, smk: 0, egfr: 90, bmi: 35, statin: 0 }, out: 9.2, note: 'Khan 2024 supplement Table S25 example: ASCVD 9.2% (total CVD 14.7%, HF 8.1%)' }
    ]
  });
  // PREVENT base 10-year coefficients (Khan 2024 supplement), order matches x[] above.
  var PREVENT = {
    f: { cvd: [0.793933, 0.030524, -0.160686, -0.2394, 0.360078, 0.86676, 0.536074, 0, 0, 0.604592, 0.043377, 0.315167, -0.147765, -0.066361, 0.119788, -0.081972, 0.030677, -0.094635, -0.27057, -0.078715, 0, -0.163781, -3.307728],
      ascvd: [0.719883, 0.117697, -0.151185, -0.083536, 0.359285, 0.834858, 0.483108, 0, 0, 0.486462, 0.039778, 0.226531, -0.059237, -0.039576, 0.084442, -0.056784, 0.032569, -0.103598, -0.241754, -0.079114, 0, -0.167149, -3.819975],
      hf: [0.899823, 0, 0, -0.455977, 0.35765, 1.038346, 0.583916, -0.007229, 0.299771, 0.745164, 0.055709, 0.353444, 0, -0.098151, 0, 0, 0, -0.094666, -0.358104, -0.115945, -0.003878, -0.188429, -4.310409] },
    m: { cvd: [0.768853, 0.073617, -0.095443, -0.434735, 0.336266, 0.769286, 0.438687, 0, 0, 0.537898, 0.016483, 0.288879, -0.133735, -0.047592, 0.150273, -0.051787, 0.019117, -0.104948, -0.225195, -0.089507, 0, -0.15437, -3.031168],
      ascvd: [0.709985, 0.165866, -0.114429, -0.283721, 0.323998, 0.71896, 0.395697, 0, 0, 0.369007, 0.020362, 0.203652, -0.086558, -0.032292, 0.114563, -0.03, 0.023275, -0.092702, -0.201852, -0.097053, 0, -0.121708, -3.500655],
      hf: [0.897264, 0, 0, -0.681147, 0.363446, 0.923776, 0.502374, -0.048584, 0.372693, 0.692692, 0.025183, 0.298092, 0, -0.049773, 0, 0, 0, -0.12892, -0.304092, -0.140169, 0.006813, -0.179778, -3.946391] }
  };

  C.push({
    id: 'ldl', name: 'LDL cholesterol (Friedewald and Sampson) and non-HDL', short: 'LDL-C', cat: 'heart',
    chapters: ['lipid', 'ihd', 't2dm'],
    about: 'Calculated LDL-C from a standard lipid profile, plus non-HDL cholesterol.',
    fields: [TC, HDL, TG],
    compute: function (v) {
      var nh = v.tc - v.hdl, fr = v.tc - v.hdl - v.tg / 5,
        sa = v.tc / 0.948 - v.hdl / 0.971 - (v.tg / 8.56 + v.tg * nh / 2140 - v.tg * v.tg / 16100) - 9.44;
      var x = ['Non-HDL cholesterol: ' + Math.round(nh) + ' mg/dL (' + f(nh / 38.67, 2) + ' mmol/L).'];
      if (v.tg >= 400) x.push('Friedewald is not valid with triglycerides 400 mg/dL or more' + (v.tg > 800 ? ' and Sampson not above 800; ask for a direct LDL.' : '; Sampson is used instead.'));
      else x.push('Friedewald: ' + Math.round(fr) + ' mg/dL.');
      var ldl = v.tg >= 400 ? sa : (v.tg > 150 || fr < 70 ? sa : fr);
      return { v: Math.round(ldl), u: 'mg/dL LDL-C', lvl: ldl >= 190 ? 'bad' : ldl >= 100 ? 'warn' : 'ok',
        h: (v.tg >= 400 || v.tg > 150 || fr < 70 ? 'Sampson (NIH) equation' : 'Friedewald') + ' · ' + f(ldl / 38.67, 2) + ' mmol/L',
        t: ldl >= 190 ? 'LDL-C 190 mg/dL or more: high-intensity statin without a risk calculation; think of familial hypercholesterolaemia.' : 'Compare with the LDL-C goal for the patient\'s risk group in the dyslipidaemia chapter.',
        x: x.concat(['Sampson LDL-C: ' + Math.round(sa) + ' mg/dL. The Sampson equation is more accurate when triglycerides are high or LDL-C is low.']) };
    },
    formula: 'Friedewald (mg/dL): LDL = TC − HDL − TG/5. Sampson (mg/dL): LDL = TC/0.948 − HDL/0.971 − (TG/8.56 + TG × non-HDL/2140 − TG²/16100) − 9.44. Non-HDL = TC − HDL.',
    source: 'Friedewald WT et al. Clin Chem 1972;18:499–502. Sampson M et al. A new equation for calculation of LDL-C in patients with normolipidemia and/or hypertriglyceridemia. JAMA Cardiol 2020;5:540–8.',
    examples: [
      { in: { tc: 200, hdl: 50, tg: 150 }, out: 120, note: 'Friedewald hand calculation: 200 − 50 − 30 = 120' },
      { in: { tc: 220, hdl: 40, tg: 300 }, out: 127, note: 'Sampson equation, independent Python calculation (TG 300): 126.7 mg/dL' }
    ]
  });

  C.push({
    id: 'qtc', name: 'Corrected QT interval (QTc)', short: 'QTc', cat: 'heart',
    chapters: ['af', 'malaria', 'depression', 'cap', 'typhoid'],
    about: 'Corrects the measured QT for heart rate before giving QT-prolonging drugs (macrolides, quinolones, antimalarials, citalopram, ondansetron).',
    fields: [num('qt', 'Measured QT', { unit: 'ms', min: 200, max: 700 }), num('hr', 'Heart rate', { unit: 'beats/min', min: 30, max: 200 }), SEX],
    compute: function (v) {
      var rr = 60 / v.hr, fr = v.qt / Math.pow(rr, 1 / 3), bz = v.qt / Math.sqrt(rr), lim = v.sex === 'f' ? 460 : 450;
      return { v: Math.round(fr), u: 'ms (Fridericia)', lvl: fr >= 500 ? 'bad' : fr > lim ? 'warn' : 'ok',
        h: fr >= 500 ? 'Markedly prolonged' : fr > lim ? 'Prolonged' : 'Normal',
        t: fr >= 500 ? 'QTc 500 ms or more: avoid QT-prolonging drugs, check potassium and magnesium, and get senior advice.' : fr > lim ? 'Avoid adding QT-prolonging drugs where possible; correct potassium and magnesium.' : 'No QT reason to avoid the drug.',
        x: ['Bazett: ' + Math.round(bz) + ' ms (overestimates at fast heart rates).', 'Upper normal: ' + lim + ' ms for ' + (v.sex === 'f' ? 'women' : 'men') + '.'] };
    },
    formula: 'RR = 60 ÷ heart rate (s). Fridericia QTc = QT ÷ RR^(1/3). Bazett QTc = QT ÷ √RR.',
    source: 'Fridericia LS 1920; Bazett HC 1920. Drew BJ et al. AHA/ACCF scientific statement on prevention of torsade de pointes in hospital settings. Circulation 2010;121:1047–60.',
    examples: [
      { in: { qt: 400, hr: 60, sex: 'm' }, out: 400, note: 'At 60 beats/min RR = 1 s, so QTc = QT' },
      { in: { qt: 360, hr: 100, sex: 'f' }, out: 427, note: 'Fridericia hand calculation: 360 ÷ 0.6^(1/3) = 427' }
    ]
  });

  /* ===== Blood clots ===== */
  C.push({
    id: 'wellsdvt', name: 'Wells score for DVT (two-level)', short: 'Wells DVT', cat: 'clot',
    chapters: ['vte'],
    about: 'Pre-test probability of deep vein thrombosis, to choose between D-dimer and ultrasound.',
    fields: [yn('ca', 'Active cancer (treatment now, within 6 months, or palliative)'), yn('par', 'Paralysis, paresis or recent leg plaster cast'),
      yn('bed', 'Bedridden 3 days or more, or major surgery within 12 weeks'), yn('ten', 'Tenderness along the deep veins'), yn('leg', 'Entire leg swollen'),
      yn('calf', 'Calf swelling 3 cm or more versus the other leg (10 cm below tibial tuberosity)'), yn('pit', 'Pitting oedema in the symptomatic leg only'),
      yn('col', 'Collateral superficial (non-varicose) veins'), yn('prev', 'Previously documented DVT'), yn('alt', 'Alternative diagnosis at least as likely as DVT', -2)],
    compute: function (v) {
      var s = sum(v, ['ca', 'par', 'bed', 'ten', 'leg', 'calf', 'pit', 'col', 'prev', 'alt']);
      return { v: s, u: 'points', lvl: s >= 2 ? 'bad' : 'ok', h: s >= 2 ? 'DVT likely' : 'DVT unlikely',
        t: s >= 2 ? 'Proximal leg ultrasound within 4 hours; if delayed, D-dimer and interim anticoagulation, then scan within 24 hours.' :
          'Quantitative D-dimer. Negative: DVT excluded. Positive: ultrasound.', x: [] };
    },
    formula: 'One point each for 9 features, minus 2 if another diagnosis is at least as likely. 2 or more = likely; 1 or less = unlikely.',
    source: 'Wells PS et al. Evaluation of D-dimer in the diagnosis of suspected deep-vein thrombosis. N Engl J Med 2003;349:1227–35. NICE NG158 (2020, updated 2023).',
    examples: [{ in: { ca: 1, leg: 1, calf: 1 }, out: 3, note: 'Wells 2003: 3 points = likely' }, { in: { ten: 1, alt: -2 }, out: -1, note: 'Tenderness but cellulitis as likely: −1, unlikely' }]
  });

  C.push({
    id: 'wellspe', name: 'Wells score for PE (two-level)', short: 'Wells PE', cat: 'clot',
    chapters: ['vte'],
    about: 'Pre-test probability of pulmonary embolism. Anyone with suspected PE and abnormal vital signs belongs in emergency care.',
    fields: [yn('dvt', 'Clinical signs of DVT (leg swelling and pain on deep vein palpation)', 3), yn('alt', 'PE is the most likely diagnosis', 3),
      yn('hr', 'Heart rate above 100', 1.5), yn('imm', 'Immobilised 3 days or more, or surgery in the last 4 weeks', 1.5),
      yn('prev', 'Previous DVT or PE', 1.5), yn('hae', 'Haemoptysis', 1), yn('ca', 'Cancer (treated in last 6 months or palliative)', 1)],
    compute: function (v) {
      var s = sum(v, ['dvt', 'alt', 'hr', 'imm', 'prev', 'hae', 'ca']);
      return { v: s, u: 'points', lvl: s > 4 ? 'bad' : 'warn', h: s > 4 ? 'PE likely' : 'PE unlikely',
        t: s > 4 ? 'Same-day CT pulmonary angiography (emergency referral from OPD). Interim anticoagulation if imaging is delayed and bleeding risk allows.' :
          'D-dimer. Negative: PE unlikely, consider other causes. Positive: CT pulmonary angiography.', x: ['If clinical suspicion is very low, PERC can avoid the D-dimer.'] };
    },
    formula: 'DVT signs 3, PE most likely 3, HR >100 1.5, immobilisation/surgery 1.5, previous VTE 1.5, haemoptysis 1, cancer 1. More than 4 = likely.',
    source: 'Wells PS et al. Thromb Haemost 2000;83:416–20. NICE NG158.',
    examples: [{ in: { dvt: 1, hr: 1 }, out: 4.5, note: 'Wells 2000: 4.5 = likely' }, { in: { hr: 1, hae: 1 }, out: 2.5, note: 'Unlikely' }]
  });

  C.push({
    id: 'perc', noPts: true, name: 'PERC rule (rule out PE)', short: 'PERC', cat: 'clot',
    chapters: ['vte'],
    about: 'Use only when your clinical suspicion of PE is already very low (under about 15%). If every answer is no, PE can be ruled out without a D-dimer.',
    fields: [yn('age', 'Age 50 or older'), yn('hr', 'Heart rate 100 or more'), yn('sat', 'SpO₂ below 95% on air'), yn('hae', 'Haemoptysis'),
      yn('oes', 'Oestrogen use (pill, HRT)'), yn('prev', 'Previous DVT or PE'), yn('leg', 'One-sided leg swelling'), yn('sx', 'Surgery or trauma needing admission in the last 4 weeks')],
    compute: function (v) {
      var s = sum(v, ['age', 'hr', 'sat', 'hae', 'oes', 'prev', 'leg', 'sx']);
      return { v: s === 0 ? 'Negative' : 'Positive', u: '', lvl: s === 0 ? 'ok' : 'warn', h: s === 0 ? 'All 8 criteria absent' : s + ' criteri' + (s > 1 ? 'a' : 'on') + ' present',
        t: s === 0 ? 'With low clinical suspicion, PE is ruled out; no D-dimer needed.' : 'PE is not ruled out by PERC. Use Wells and D-dimer.', x: ['PERC was derived in US emergency departments; calibration may differ in Pakistan.'] };
    },
    formula: 'Eight criteria; negative only if all are absent and gestalt probability is low.',
    source: 'Kline JA et al. Clinical criteria to prevent unnecessary diagnostic testing in emergency department patients with suspected pulmonary embolism. J Thromb Haemost 2004;2:1247–55.',
    examples: [{ in: {}, out: 'Negative', note: 'All absent' }, { in: { oes: 1 }, out: 'Positive', note: 'One criterion present' }]
  });

  C.push({
    id: 'spesi', name: 'Simplified PESI (confirmed PE)', short: 'sPESI', cat: 'clot',
    chapters: ['vte'],
    about: '30-day mortality risk after a confirmed pulmonary embolism, to help judge who might be managed at home.',
    fields: [yn('age', 'Age over 80'), yn('ca', 'Cancer'), yn('cp', 'Chronic heart failure or chronic lung disease'), yn('hr', 'Heart rate 110 or more'),
      yn('sbp', 'Systolic BP below 100'), yn('sat', 'SpO₂ below 90%')],
    compute: function (v) {
      var s = sum(v, ['age', 'ca', 'cp', 'hr', 'sbp', 'sat']);
      return { v: s, u: '/ 6', lvl: s === 0 ? 'ok' : 'bad', h: s === 0 ? 'Low risk (30-day mortality about 1%)' : 'Not low risk (30-day mortality about 10%)',
        t: s === 0 ? 'Home treatment can be considered if there is no RV strain, support is good, drugs are available and follow-up is quick.' : 'Admit.', x: [] };
    },
    formula: 'One point each for 6 items. 0 = low risk; 1 or more = high risk.',
    source: 'Jiménez D et al. Simplification of the Pulmonary Embolism Severity Index. Arch Intern Med 2010;170:1383–9. AHA/ACC 2026 PE guideline.',
    examples: [{ in: {}, out: 0, note: 'Low risk' }, { in: { ca: 1, hr: 1 }, out: 2, note: 'High risk' }]
  });

  /* ===== Lungs ===== */
  C.push({
    id: 'curb65', name: 'CURB-65 / CRB-65 (pneumonia severity)', short: 'CURB-65', cat: 'lung',
    chapters: ['cap'],
    about: 'Severity of community-acquired pneumonia, to help decide between home treatment and admission. Leave urea blank to get CRB-65.',
    fields: [yn('c', 'New confusion'), num('urea', 'Urea', { unit: 'mmol/L', alt: [['BUN mg/dL', 0.357], ['urea mg/dL', 1 / 6.006]], min: 0.5, max: 100, opt: true, hint: 'Point if urea above 7 mmol/L (BUN above 19 mg/dL).' }),
      yn('rr', 'Respiratory rate 30 or more'), yn('bp', 'Systolic BP below 90 or diastolic 60 or less'), yn('age', 'Age 65 or older')],
    compute: function (v) {
      var hasU = v.urea != null && v.urea !== '', s = sum(v, ['c', 'rr', 'bp', 'age']) + (hasU && v.urea > 7 ? 1 : 0), name = hasU ? 'CURB-65' : 'CRB-65';
      var t = hasU ? (s <= 1 ? 'Low risk (30-day mortality under 3%): usually home treatment.' : s === 2 ? 'Moderate risk (about 9%): consider short admission or closely supervised outpatient care.' : 'High risk (15–40%): admit urgently; assess for severe pneumonia.')
        : (s === 0 ? 'Low risk (under 1%): usually home treatment.' : s <= 2 ? 'Intermediate risk (1–10%): consider hospital assessment.' : 'High risk (over 10%): urgent admission.');
      return { v: s, u: name, lvl: s <= (hasU ? 1 : 0) ? 'ok' : s <= 2 ? 'warn' : 'bad', h: name + ' ' + s, t: t,
        x: ['Low oxygen saturation (below 92%), inability to take oral medicine, poor support or serious comorbidity can mean admission at any score.'] };
    },
    formula: 'One point each: Confusion, Urea >7 mmol/L, Respiratory rate ≥30, low BP, age ≥65. CRB-65 omits urea.',
    source: 'Lim WS et al. Defining community acquired pneumonia severity on presentation to hospital. Thorax 2003;58:377–82. NICE NG138/CG191; BTS 2009.',
    examples: [{ in: { urea: 9, age: 1 }, out: 2, note: 'Lim 2003: urea + age = CURB-65 2' }, { in: { c: 1, rr: 1 }, out: 2, note: 'No urea: CRB-65 2' }]
  });

  C.push({
    id: 'goldabe', name: 'GOLD ABE group (COPD)', short: 'GOLD ABE', cat: 'lung',
    chapters: ['copd'],
    about: 'Places a patient with confirmed COPD into group A, B or E to choose the first inhaler.',
    fields: [sel('mmrc', 'Breathlessness (mMRC)', [['0: only with strenuous exercise', 0], ['1: hurrying on the level or walking up a slight hill', 1],
      ['2: walks slower than peers, or stops for breath at own pace', 2], ['3: stops after about 100 m or a few minutes on the level', 3], ['4: too breathless to leave the house, or when dressing', 4]]),
      num('cat', 'CAT (CAAT) score', { unit: '/ 40', min: 0, max: 40, step: 1, opt: true }),
      num('mod', 'Moderate exacerbations in the last year', { unit: '', min: 0, max: 20, step: 1, hint: 'Needing steroids or antibiotics.' }),
      num('hosp', 'Exacerbations leading to hospital admission in the last year', { unit: '', min: 0, max: 20, step: 1 })],
    compute: function (v) {
      var e = (v.mod + v.hosp) >= 2 || v.hosp >= 1, hi = v.mmrc >= 2 || (v.cat != null && v.cat !== '' && v.cat >= 10);
      var g = e ? 'E' : hi ? 'B' : 'A';
      return { v: 'Group ' + g, u: '', lvl: g === 'A' ? 'ok' : g === 'B' ? 'warn' : 'bad',
        h: g === 'E' ? 'Exacerbation risk' : g === 'B' ? 'More symptoms, low exacerbation risk' : 'Fewer symptoms, low exacerbation risk',
        t: { A: 'Start a long-acting bronchodilator (GOLD 2027: a LAMA).', B: 'Start LABA + LAMA; assess for pulmonary rehabilitation.', E: 'Start LABA + LAMA; consider adding ICS if blood eosinophils are 300/µL or more; pulmonary rehabilitation.' }[g],
        x: ['The chapter flags the GOLD 2027 group E definition as not re-verified; this calculator uses the established rule (2 or more moderate, or 1 or more hospitalised).'] };
    },
    formula: 'E: 2 or more moderate exacerbations, or 1 or more leading to admission. Otherwise B if mMRC ≥2 or CAT ≥10, else A.',
    source: 'Global Initiative for Chronic Obstructive Lung Disease (GOLD) 2023–2027 reports, ABE assessment tool.',
    examples: [{ in: { mmrc: 2, mod: 0, hosp: 0 }, out: 'Group B', note: 'GOLD: mMRC 2, no exacerbations = B' }, { in: { mmrc: 1, mod: 0, hosp: 1 }, out: 'Group E', note: 'One admission = E' }]
  });

  C.push({
    id: 'gina', name: 'Asthma symptom control (GINA)', short: 'GINA control', cat: 'lung',
    chapters: ['asthma'],
    about: 'Four questions about the last 4 weeks to grade asthma control before stepping treatment up or down.',
    fields: [head('In the past 4 weeks, has the patient had:'), yn('day', 'Daytime symptoms more than twice a week'), yn('night', 'Any night waking due to asthma'),
      yn('saba', 'Reliever needed more than twice a week (not counting ICS-formoterol reliever)'), yn('act', 'Any activity limited by asthma')],
    compute: function (v) {
      var s = sum(v, ['day', 'night', 'saba', 'act']);
      return { v: s, u: '/ 4', lvl: s === 0 ? 'ok' : s <= 2 ? 'warn' : 'bad', h: s === 0 ? 'Well controlled' : s <= 2 ? 'Partly controlled' : 'Uncontrolled',
        t: s === 0 ? 'Keep treatment; consider stepping down after 2–3 months of good control (never stop ICS in adults).' :
          'Before stepping up: confirm it is asthma, check inhaler technique and adherence, treat rhinitis, remove triggers.', x: ['Also assess risk: exacerbations in the last year, low FEV₁, smoking, SABA overuse.'] };
    },
    formula: 'Count of "yes" answers: 0 well controlled, 1–2 partly controlled, 3–4 uncontrolled.',
    source: 'Global Initiative for Asthma (GINA) 2024–2026 strategy report, Box 2-2.',
    examples: [{ in: {}, out: 0, note: 'Well controlled' }, { in: { day: 1, night: 1, saba: 1 }, out: 3, note: 'Uncontrolled' }]
  });

  C.push({
    id: 'packyr', name: 'Pack-years of smoking', short: 'Pack-years', cat: 'lung',
    chapters: ['copd', 'lipid', 'osteoporosis'],
    about: 'Cumulative tobacco exposure.',
    fields: [num('cpd', 'Cigarettes per day', { unit: '', min: 0, max: 200 }), num('yrs', 'Years smoked', { unit: 'years', min: 0, max: 90 })],
    compute: function (v) {
      var p = v.cpd / 20 * v.yrs;
      return { v: f(p, 1), u: 'pack-years', lvl: p >= 20 ? 'bad' : p >= 10 ? 'warn' : 'ok', h: p >= 20 ? '20 or more pack-years' : p >= 10 ? '10–19 pack-years' : 'Under 10 pack-years',
        t: 'Offer stop-smoking support at every visit. Ask about other tobacco and biomass smoke exposure too.', x: [] };
    },
    formula: 'Pack-years = (cigarettes per day ÷ 20) × years smoked.',
    source: 'Standard definition (one pack = 20 cigarettes). USPSTF 2021 lung cancer screening uses 20 pack-years.',
    examples: [{ in: { cpd: 20, yrs: 20 }, out: '20.0', note: 'Hand calculation' }, { in: { cpd: 10, yrs: 30 }, out: '15.0', note: 'Hand calculation' }]
  });

  /* ===== Liver ===== */
  C.push({
    id: 'childpugh', name: 'Child–Pugh score', short: 'Child–Pugh', cat: 'liver',
    chapters: ['cld', 'hepb', 'hepc', 'af', 'bph', 'oab', 'ibs', 'ra'],
    about: 'Severity of cirrhosis; also used by drug labels for liver dose limits.',
    fields: [BILI, ALB, INR, sel('asc', 'Ascites', [['None', 1], ['Slight (controlled with diuretics)', 2], ['Moderate to severe (or refractory)', 3]]),
      sel('he', 'Hepatic encephalopathy', [['None', 1], ['Grade 1–2 (or controlled with medicine)', 2], ['Grade 3–4 (or refractory)', 3]])],
    compute: function (v) {
      var b = v.bili < 2 ? 1 : v.bili <= 3 ? 2 : 3, a = v.alb > 3.5 ? 1 : v.alb >= 2.8 ? 2 : 3, i = v.inr < 1.7 ? 1 : v.inr <= 2.3 ? 2 : 3;
      var s = b + a + i + (+v.asc) + (+v.he), cl = s <= 6 ? 'A' : s <= 9 ? 'B' : 'C';
      return { v: s, u: 'Class ' + cl, lvl: cl === 'A' ? 'ok' : cl === 'B' ? 'warn' : 'bad', h: 'Child–Pugh ' + cl + ' (' + s + ' points)',
        t: { A: 'Well-compensated disease. One-year survival around 100% in the original series.', B: 'Significant functional compromise. Many drugs need a lower dose or are avoided; check the label.', C: 'Decompensated disease. Refer for transplant assessment; avoid most hepatically cleared drugs.' }[cl],
        x: ['Points: bilirubin ' + b + ', albumin ' + a + ', INR ' + i + ', ascites ' + v.asc + ', encephalopathy ' + v.he + '.', 'Track MELD-Na as well for referral decisions.'] };
    },
    formula: 'Bilirubin <2 / 2–3 / >3 mg/dL; albumin >3.5 / 2.8–3.5 / <2.8 g/dL; INR <1.7 / 1.7–2.3 / >2.3; ascites and encephalopathy none / mild / severe = 1 / 2 / 3 points each. A 5–6, B 7–9, C 10–15.',
    source: 'Pugh RN et al. Transection of the oesophagus for bleeding oesophageal varices. Br J Surg 1973;60:646–9 (modified Child–Turcotte).',
    examples: [{ in: { bili: 2.1, alb: 2.9, inr: 1.4, asc: 3, he: 1 }, out: 9, note: 'Decompensated CLD chapter worked example: Child–Pugh B' }, { in: { bili: 1, alb: 4, inr: 1.1, asc: 1, he: 1 }, out: 5, note: 'Class A' }]
  });

  C.push({
    id: 'meld', noPts: true, name: 'MELD-Na and MELD 3.0', short: 'MELD', cat: 'liver',
    chapters: ['cld'],
    about: '90-day mortality in cirrhosis; used for transplant referral and listing.',
    fields: [BILI, SCR, INR, NA, ALB, SEX, yn('dial', 'Dialysis twice in the last week (or 24 h CVVHD)', 1)],
    compute: function (v) {
      var cr = v.dial ? 4 : Math.min(Math.max(v.scr, 1), 4), bi = Math.max(v.bili, 1), inr = Math.max(v.inr, 1), na = Math.min(Math.max(v.na, 125), 137);
      var mi = 0.957 * Math.log(cr) + 0.378 * Math.log(bi) + 1.120 * Math.log(inr) + 0.643, m = r(mi * 10, 1);
      var mna = m > 11 ? m + 1.32 * (137 - na) - 0.033 * m * (137 - na) : m;
      var cr3 = v.dial ? 3 : Math.min(Math.max(v.scr, 1), 3), al = Math.min(Math.max(v.alb, 1.5), 3.5);
      var m3 = 1.33 * (v.sex === 'f' ? 1 : 0) + 4.56 * Math.log(bi) + 0.82 * (137 - na) - 0.24 * (137 - na) * Math.log(bi) + 9.09 * Math.log(inr) +
        11.14 * Math.log(cr3) + 1.85 * (3.5 - al) - 1.83 * (3.5 - al) * Math.log(cr3) + 6;
      mna = Math.round(Math.min(Math.max(mna, 6), 40)); m3 = Math.round(Math.min(Math.max(m3, 6), 40));
      var mort = mna < 10 ? 'about 2%' : mna < 20 ? 'about 6%' : mna < 30 ? 'about 20%' : mna < 40 ? 'about 50%' : 'over 70%';
      return { v: mna, u: 'MELD-Na', lvl: mna >= 15 ? 'bad' : mna >= 10 ? 'warn' : 'ok', h: '90-day mortality ' + mort,
        t: mna >= 15 ? 'MELD 15 or more: refer for liver transplant assessment.' : 'Recalculate at each visit to follow the trend.',
        x: ['MELD 3.0: ' + m3 + ' (adds sex and albumin; used for US listing since 2023).', 'Lower limits of 1.0 apply to bilirubin, creatinine and INR; sodium is capped at 125–137.'] };
    },
    formula: 'MELD(i) = 0.957 ln(Cr) + 0.378 ln(bili) + 1.120 ln(INR) + 0.643, ×10. If MELD > 11: MELD-Na = MELD + 1.32 × (137 − Na) − 0.033 × MELD × (137 − Na). MELD 3.0 = 1.33 (female) + 4.56 ln(bili) + 0.82 (137 − Na) − 0.24 (137 − Na) ln(bili) + 9.09 ln(INR) + 11.14 ln(Cr) + 1.85 (3.5 − alb) − 1.83 (3.5 − alb) ln(Cr) + 6.',
    source: 'Kim WR et al. Hyponatremia and mortality among patients on the liver-transplant waiting list. N Engl J Med 2008;359:1018–26 (OPTN 2016 MELD-Na). Kim WR et al. MELD 3.0. Gastroenterology 2021;161:1887–95.',
    examples: [{ in: { bili: 2.1, scr: 0.9, inr: 1.4, na: 134, alb: 2.9, sex: 'm', dial: 0 }, out: 16, note: 'CLD chapter patient. Hand calculation: creatinine floored to 1; MELD 13.0; 13 + 1.32×3 − 0.033×13×3 = 15.7 → MELD-Na 16' }, { in: { bili: 1, scr: 1, inr: 1, na: 140, alb: 4, sex: 'm', dial: 0 }, out: 6, note: 'All at lower bounds = 6' }]
  });

  C.push({
    id: 'fib4', name: 'FIB-4 (liver fibrosis)', short: 'FIB-4', cat: 'liver',
    chapters: ['masld', 'hepc', 'obesity', 'hepb', 't2dm'],
    about: 'Simple blood-test score for advanced liver fibrosis in fatty liver disease and viral hepatitis.',
    fields: [AGE, AST, ALT, PLT, sel('ctx', 'Setting', [['Fatty liver (MASLD)', 'masld'], ['Hepatitis C', 'hcv']], { def: 'masld' })],
    compute: function (v) {
      var s = v.age * v.ast / (v.plt * Math.sqrt(v.alt)), low = v.age > 65 ? 2.0 : 1.3, x = [];
      if (v.ctx === 'hcv') {
        x.push(s > 3.25 ? 'Above 3.25: presume cirrhosis (AASLD); treat as cirrhosis for regimen choice and liver cancer surveillance.' : 'A low score does not exclude cirrhosis; also look for clinical signs and platelets below 150.');
      }
      if (v.age < 35) x.push('Less accurate under age 35.');
      x.push('Do not calculate during acute hepatitis or acute illness.');
      return { v: f(s, 2), u: '', lvl: s > 2.67 ? 'bad' : s >= low ? 'warn' : 'ok',
        h: s > 2.67 ? 'High risk of advanced fibrosis' : s >= low ? 'Indeterminate' : 'Low risk of advanced fibrosis',
        t: s > 2.67 ? 'Refer for specialist staging; second-line test (elastography) if available.' : s >= low ? 'Second-line test: elastography (VCTE) or ELF.' : 'Manage metabolic risk factors; repeat in 1–3 years.', x: x };
    },
    formula: 'FIB-4 = age (years) × AST (U/L) ÷ (platelets [10⁹/L] × √ALT [U/L]). MASLD cut-offs: below 1.3 (below 2.0 if over 65) low; 1.3–2.67 indeterminate; above 2.67 high.',
    source: 'Sterling RK et al. Hepatology 2006;43:1317–25. McPherson S et al. Am J Gastroenterol 2017 (age 65 cut-off). EASL–EASD–EASO 2024 MASLD guideline; AASLD 2023.',
    examples: [{ in: { age: 52, ast: 54, alt: 64, plt: 170, ctx: 'masld' }, out: '2.06', note: 'MASLD chapter worked example → 2.06' }, { in: { age: 48, ast: 45, alt: 58, plt: 210, ctx: 'hcv' }, out: '1.35', note: 'Hepatitis C chapter worked example → 1.35' }]
  });

  C.push({
    id: 'apri', name: 'APRI (AST to platelet ratio index)', short: 'APRI', cat: 'liver',
    chapters: ['hepb', 'hepc'],
    about: 'Fibrosis score used by WHO and the Pakistan hepatitis guidelines where elastography is not available.',
    fields: [AST, num('uln', 'AST upper limit of normal (your lab)', { unit: 'U/L', min: 10, max: 100 }), PLT],
    compute: function (v) {
      var s = (v.ast / v.uln) / v.plt * 100;
      return { v: f(s, 2), u: '', lvl: s > 1 ? 'bad' : s > 0.5 ? 'warn' : 'ok', h: s > 1 ? 'Suggests cirrhosis' : s > 0.5 ? 'Suggests significant fibrosis' : 'Significant fibrosis not suggested',
        t: s > 1 ? 'Treat as possible cirrhosis with clinical support: confirm with elastography if available; liver cancer surveillance.' : s > 0.5 ? 'In hepatitis B, APRI above 0.5 supports treatment eligibility (WHO 2024).' : 'A low APRI does not exclude advanced disease. Repeat every 1–2 years.',
        x: ['In hepatitis C, do not pick treatment duration from an APRI cut-off alone.'] };
    },
    formula: 'APRI = (AST ÷ AST upper limit of normal) ÷ platelets (10⁹/L) × 100. WHO 2024 hepatitis B: above 0.5 significant fibrosis; above 1 cirrhosis.',
    source: 'Wai CT et al. A simple noninvasive index can predict both significant fibrosis and cirrhosis in chronic hepatitis C. Hepatology 2003;38:518–26. WHO hepatitis B guidelines 2024.',
    examples: [{ in: { ast: 56, uln: 40, plt: 180 }, out: '0.78', note: 'Hepatitis B chapter worked example → 0.78' }, { in: { ast: 40, uln: 40, plt: 250 }, out: '0.40', note: 'Hand calculation' }]
  });

  /* ===== Gut ===== */
  C.push({
    id: 'truelove', noPts: true, name: 'Truelove and Witts (UC flare severity)', short: 'Truelove–Witts', cat: 'gut',
    chapters: ['uc', 'crohns'],
    about: 'Separates an acute severe ulcerative colitis flare, which needs urgent admission, from mild and moderate flares.',
    fields: [num('stools', 'Bloody stools per day', { unit: '', min: 0, max: 40, step: 1 }), yn('temp', 'Temperature above 37.8°C'), yn('pulse', 'Pulse above 90'),
      yn('hb', 'Haemoglobin below 10.5 g/dL'), yn('esr', 'ESR above 30 mm/h (or CRP above 30 mg/L)')],
    compute: function (v) {
      var sys = sum(v, ['temp', 'pulse', 'hb', 'esr']), sev = v.stools >= 6 && sys >= 1, mild = v.stools < 4 && sys === 0;
      return { v: sev ? 'Severe' : mild ? 'Mild' : 'Moderate', u: '', lvl: sev ? 'bad' : mild ? 'ok' : 'warn',
        h: sev ? 'Acute severe ulcerative colitis' : mild ? 'Mild flare' : 'Moderate flare',
        t: sev ? 'Admit urgently. Not an outpatient flare: no antimotility drugs and no outpatient steroid escalation.' : 'Manage as in the UC chapter; review response within 2 weeks.', x: [sys + ' systemic feature' + (sys === 1 ? '' : 's') + ' present.'] };
    },
    formula: 'Severe: 6 or more bloody stools a day plus at least one of temperature >37.8°C, pulse >90, Hb <10.5 g/dL, ESR >30 mm/h. Mild: fewer than 4 stools and no systemic features. Moderate: in between.',
    source: 'Truelove SC, Witts LJ. Cortisone in ulcerative colitis. Br Med J 1955;2:1041–8. ECCO 2022 and ACG 2025 UC guidelines.',
    examples: [{ in: { stools: 8, pulse: 1 }, out: 'Severe', note: 'Truelove–Witts: ≥6 + tachycardia = severe' }, { in: { stools: 3 }, out: 'Mild', note: 'Mild' }]
  });

  /* ===== Brain and nerves ===== */
  C.push({
    id: 'abcd2', name: 'ABCD² (stroke risk after TIA)', short: 'ABCD²', cat: 'brain',
    chapters: ['stroke'],
    about: 'Short-term stroke risk after a TIA. Guidelines no longer use it to decide how urgently to refer: every suspected TIA is seen by a specialist within 24 hours.',
    fields: [yn('age', 'Age 60 or older'), yn('bp', 'BP 140/90 or higher at first assessment'),
      sel('cl', 'Clinical features', [['Neither', 0], ['Speech disturbance without weakness', 1], ['One-sided weakness', 2]]),
      sel('dur', 'Duration of symptoms', [['Under 10 minutes', 0], ['10–59 minutes', 1], ['60 minutes or more', 2]]), yn('dm', 'Diabetes')],
    compute: function (v) {
      var s = sum(v, ['age', 'bp', 'cl', 'dur', 'dm']);
      return { v: s, u: '/ 7', lvl: s >= 6 ? 'bad' : s >= 4 ? 'warn' : 'ok', h: s >= 6 ? 'High risk (2-day stroke risk about 8%)' : s >= 4 ? 'Moderate risk (2-day risk about 4%)' : 'Low risk (2-day risk about 1%)',
        t: 'Give aspirin 300 mg now (unless contraindicated) and refer to be seen within 24 hours, whatever the score. ' + (s >= 4 ? 'ABCD² 4 or more is one entry criterion for short dual antiplatelet therapy; decide with the stroke team after imaging.' : ''),
        x: ['Crescendo TIAs, AF or anticoagulant use need same-day specialist review.'] };
    },
    formula: 'Age ≥60 1; BP ≥140/90 1; weakness 2 or speech only 1; duration ≥60 min 2 or 10–59 min 1; diabetes 1.',
    source: 'Johnston SC et al. Validation and refinement of scores to predict very early stroke risk after transient ischaemic attack. Lancet 2007;369:283–92. NICE NG128.',
    examples: [{ in: { age: 1, bp: 1, cl: 2, dur: 2, dm: 1 }, out: 7, note: 'Johnston 2007: maximum 7' }, { in: { cl: 1, dur: 1 }, out: 2, note: 'Low' }]
  });

  var NIH = [
    ['n1a', '1a. Level of consciousness', [['Alert', 0], ['Not alert, rousable by minor stimulation', 1], ['Needs repeated or painful stimulation', 2], ['Unresponsive or reflex responses only', 3]]],
    ['n1b', '1b. Questions (month, age)', [['Both correct', 0], ['One correct', 1], ['Neither correct', 2]]],
    ['n1c', '1c. Commands (open and close eyes, grip and release)', [['Both performed', 0], ['One performed', 1], ['Neither', 2]]],
    ['n2', '2. Best gaze', [['Normal', 0], ['Partial gaze palsy', 1], ['Forced deviation', 2]]],
    ['n3', '3. Visual fields', [['No loss', 0], ['Partial hemianopia', 1], ['Complete hemianopia', 2], ['Bilateral hemianopia or blind', 3]]],
    ['n4', '4. Facial palsy', [['Normal', 0], ['Minor (flat nasolabial fold)', 1], ['Partial (lower face)', 2], ['Complete (upper and lower)', 3]]],
    ['n5a', '5a. Left arm motor', [['No drift for 10 s', 0], ['Drift', 1], ['Some effort against gravity', 2], ['No effort against gravity', 3], ['No movement', 4]]],
    ['n5b', '5b. Right arm motor', [['No drift for 10 s', 0], ['Drift', 1], ['Some effort against gravity', 2], ['No effort against gravity', 3], ['No movement', 4]]],
    ['n6a', '6a. Left leg motor', [['No drift for 5 s', 0], ['Drift', 1], ['Some effort against gravity', 2], ['No effort against gravity', 3], ['No movement', 4]]],
    ['n6b', '6b. Right leg motor', [['No drift for 5 s', 0], ['Drift', 1], ['Some effort against gravity', 2], ['No effort against gravity', 3], ['No movement', 4]]],
    ['n7', '7. Limb ataxia', [['Absent', 0], ['Present in one limb', 1], ['Present in two limbs', 2]]],
    ['n8', '8. Sensory', [['Normal', 0], ['Mild to moderate loss', 1], ['Severe or total loss', 2]]],
    ['n9', '9. Best language', [['No aphasia', 0], ['Mild to moderate aphasia', 1], ['Severe aphasia', 2], ['Mute or global aphasia', 3]]],
    ['n10', '10. Dysarthria', [['Normal', 0], ['Mild to moderate', 1], ['Severe, unintelligible or mute', 2]]],
    ['n11', '11. Extinction and inattention', [['None', 0], ['In one modality', 1], ['Profound, or in more than one modality', 2]]]];
  C.push({
    id: 'nihss', name: 'NIH Stroke Scale (NIHSS)', short: 'NIHSS', cat: 'brain',
    chapters: ['stroke'],
    about: 'Standard stroke severity score. NIHSS 3 or less defines the minor stroke that can qualify for short dual antiplatelet therapy.',
    fields: NIH.map(function (n) { return sel(n[0], n[1], n[2]); }),
    compute: function (v) {
      var s = sum(v, NIH.map(function (n) { return n[0]; }));
      var h = s === 0 ? 'No stroke symptoms' : s <= 4 ? 'Minor stroke' : s <= 15 ? 'Moderate stroke' : s <= 20 ? 'Moderate to severe stroke' : 'Severe stroke';
      return { v: s, u: '/ 42', lvl: s <= 4 ? (s <= 3 ? 'ok' : 'warn') : 'bad', h: h,
        t: 'Any new stroke within the thrombolysis or thrombectomy window is an emergency: transfer now. ' + (s <= 3 ? 'NIHSS 3 or less: minor stroke for the 21-day DAPT criterion (with imaging and the stroke team).' : ''), x: ['Score untestable items (amputation, joint fusion) as 0 and note why.'] };
    },
    formula: 'Sum of 15 items, 0–42.',
    source: 'Brott T et al. Measurements of acute cerebral infarction: a clinical examination scale. Stroke 1989;20:864–70. NIH Stroke Scale (public domain). CHANCE and POINT trials for NIHSS ≤3.',
    examples: [{ in: { n1a: 0, n1b: 0, n1c: 0, n2: 0, n3: 0, n4: 1, n5a: 0, n5b: 1, n6a: 0, n6b: 0, n7: 0, n8: 0, n9: 1, n10: 0, n11: 0 }, out: 3, note: 'Minor stroke: facial 1 + arm drift 1 + language 1' }]
  });

  C.push({
    id: 'gcs', name: 'Glasgow Coma Scale', short: 'GCS', cat: 'brain',
    chapters: ['malaria', 'typhoid', 'stroke', 'epilepsy'],
    about: 'Level of consciousness. A low GCS in malaria, typhoid or after a seizure means emergency admission.',
    fields: [sel('e', 'Eye opening', [['Spontaneous', 4], ['To sound', 3], ['To pressure', 2], ['None', 1]]),
      sel('vb', 'Verbal response', [['Oriented', 5], ['Confused', 4], ['Words', 3], ['Sounds', 2], ['None', 1]]),
      sel('m', 'Motor response', [['Obeys commands', 6], ['Localises', 5], ['Normal flexion', 4], ['Abnormal flexion', 3], ['Extension', 2], ['None', 1]])],
    compute: function (v) {
      var s = +v.e + +v.vb + +v.m;
      return { v: s, u: '/ 15', lvl: s >= 15 ? 'ok' : s >= 13 ? 'warn' : 'bad', h: s >= 13 ? (s === 15 ? 'Normal' : 'Mild impairment') : s >= 9 ? 'Moderate impairment' : 'Severe impairment (coma)',
        t: s <= 8 ? 'GCS 8 or less: protect the airway and transfer now.' : s < 15 ? 'Any new drop in GCS needs urgent assessment. In malaria, GCS below 11 (adults) is a criterion for severe malaria.' : 'Recheck if the condition changes.',
        x: ['Record as E' + v.e + ' V' + v.vb + ' M' + v.m + '.'] };
    },
    formula: 'Eyes 1–4 + Verbal 1–5 + Motor 1–6 = 3–15.',
    source: 'Teasdale G, Jennett B. Assessment of coma and impaired consciousness. Lancet 1974;2:81–4. WHO severe malaria criteria 2026.',
    examples: [{ in: { e: 4, vb: 5, m: 6 }, out: 15, note: 'Normal' }, { in: { e: 2, vb: 2, m: 4 }, out: 8, note: 'Coma threshold' }]
  });

  var DN4 = [['d1', 'Burning'], ['d2', 'Painful cold'], ['d3', 'Electric shocks'], ['d4', 'Tingling'], ['d5', 'Pins and needles'], ['d6', 'Numbness'], ['d7', 'Itching'],
    ['d8', 'Exam: less sensation to touch in the painful area'], ['d9', 'Exam: less sensation to pinprick in the painful area'], ['d10', 'Exam: brushing the area causes or increases pain']];
  C.push({
    id: 'dn4', name: 'DN4 (neuropathic pain)', short: 'DN4', cat: 'brain',
    chapters: ['neuropain', 'lbp'],
    about: 'Ten-item check for whether pain is neuropathic. Seven interview questions and three examination items.',
    fields: [head('Does the pain have these features, or come with them in the same area?')].concat(DN4.map(function (d) { return yn(d[0], d[1]); })),
    compute: function (v) {
      var s = sum(v, DN4.map(function (d) { return d[0]; }));
      return { v: s, u: '/ 10', lvl: s >= 4 ? 'warn' : 'ok', h: s >= 4 ? 'Neuropathic pain likely' : 'Neuropathic pain less likely',
        t: s >= 4 ? 'Supports neuropathic pain; confirm a plausible lesion and distribution, then treat as in the neuropathic pain chapter.' : 'Below the cut-off; mixed pain is still possible.', x: [] };
    },
    formula: 'One point per item present. 4 or more out of 10 = neuropathic pain likely (sensitivity 83%, specificity 90% in the original study).',
    source: 'Bouhassira D et al. Comparison of pain syndromes associated with nervous or somatic lesions and development of a new neuropathic pain diagnostic questionnaire (DN4). Pain 2005;114:29–36. NeuPSIG 2025.',
    examples: [{ in: { d1: 1, d4: 1, d6: 1, d9: 1 }, out: 4, note: 'Bouhassira 2005 cut-off 4' }]
  });

  /* ===== Mental health and sleep ===== */
  var FREQ = [['Not at all', 0], ['Several days', 1], ['More than half the days', 2], ['Nearly every day', 3]];
  var PHQ = ['Little interest or pleasure in doing things', 'Feeling down, depressed, or hopeless', 'Trouble falling or staying asleep, or sleeping too much', 'Feeling tired or having little energy',
    'Poor appetite or overeating', 'Feeling bad about yourself, or that you are a failure or have let yourself or your family down', 'Trouble concentrating on things, such as reading the newspaper or watching television',
    'Moving or speaking so slowly that other people could have noticed, or the opposite: being so fidgety or restless that you have been moving around a lot more than usual', 'Thoughts that you would be better off dead, or of hurting yourself in some way'];
  C.push({
    id: 'phq9', name: 'PHQ-9 (depression severity)', short: 'PHQ-9', cat: 'mind',
    chapters: ['depression', 'insomnia', 'ibs'],
    about: 'Nine questions about the last 2 weeks. Grades severity and tracks response; it does not make the diagnosis on its own.',
    fields: [head('Over the last 2 weeks, how often has the patient been bothered by:')].concat(PHQ.map(function (q, i) { return sel('q' + (i + 1), (i + 1) + '. ' + q, FREQ); })),
    compute: function (v) {
      var s = sum(v, ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9']), x = [];
      var h = s <= 4 ? 'Minimal' : s <= 9 ? 'Mild' : s <= 14 ? 'Moderate' : s <= 19 ? 'Moderately severe' : 'Severe';
      if (+v.q9 > 0) x.push('Item 9 is positive: ask directly about suicidal thoughts, plans and means today. Same-day psychiatric help if there is a plan or intent.');
      x.push('NICE NG222 calls a PHQ-9 under 16 "less severe" and 16 or more "more severe" depression.');
      x.push('PHQ-2 (first two items): ' + ((+v.q1) + (+v.q2)) + ' / 6; 3 or more is a positive screen.');
      return { v: s, u: '/ 27', lvl: +v.q9 > 0 || s >= 15 ? 'bad' : s >= 10 ? 'warn' : 'ok', h: h + ' depressive symptoms',
        t: s >= 16 ? 'More severe depression: offer a choice of combined CBT plus antidepressant or either alone.' : s >= 5 ? 'Less severe depression: start with the least intrusive option, usually guided self-help; antidepressants only if the patient prefers.' : 'Below the threshold for depression treatment; review if symptoms persist.', x: x };
    },
    formula: 'Nine items scored 0–3; total 0–27. 0–4 minimal, 5–9 mild, 10–14 moderate, 15–19 moderately severe, 20–27 severe.',
    source: 'Kroenke K, Spitzer RL, Williams JB. The PHQ-9. J Gen Intern Med 2001;16:606–13. PHQ developed by Spitzer, Williams, Kroenke with an educational grant from Pfizer; no permission needed to reproduce. NICE NG222.',
    examples: [{ in: { q1: 2, q2: 2, q3: 2, q4: 2, q5: 1, q6: 1, q7: 1, q8: 0, q9: 0 }, out: 11, note: 'Kroenke 2001 band: moderate' }]
  });

  var GAD = ['Feeling nervous, anxious or on edge', 'Not being able to stop or control worrying', 'Worrying too much about different things', 'Trouble relaxing',
    'Being so restless that it is hard to sit still', 'Becoming easily annoyed or irritable', 'Feeling afraid as if something awful might happen'];
  C.push({
    id: 'gad7', name: 'GAD-7 (anxiety severity)', short: 'GAD-7', cat: 'mind',
    chapters: ['depression', 'insomnia', 'ibs'],
    about: 'Seven questions about the last 2 weeks to grade generalised anxiety and track change.',
    fields: [head('Over the last 2 weeks, how often has the patient been bothered by:')].concat(GAD.map(function (q, i) { return sel('g' + (i + 1), (i + 1) + '. ' + q, FREQ); })),
    compute: function (v) {
      var s = sum(v, ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7']);
      var h = s <= 4 ? 'Minimal' : s <= 9 ? 'Mild' : s <= 14 ? 'Moderate' : 'Severe';
      return { v: s, u: '/ 21', lvl: s >= 15 ? 'bad' : s >= 10 ? 'warn' : 'ok', h: h + ' anxiety',
        t: s >= 10 ? 'A score of 10 or more is a reasonable cut-off for possible GAD; confirm with a clinical interview and look at impairment.' : 'Below the usual cut-off; reassess if symptoms persist.',
        x: ['GAD-2 (first two items): ' + ((+v.g1) + (+v.g2)) + ' / 6; 3 or more is a positive screen.'] };
    },
    formula: 'Seven items scored 0–3; total 0–21. 5, 10 and 15 mark mild, moderate and severe.',
    source: 'Spitzer RL et al. A brief measure for assessing generalized anxiety disorder: the GAD-7. Arch Intern Med 2006;166:1092–7. NICE CG113.',
    examples: [{ in: { g1: 2, g2: 2, g3: 2, g4: 1, g5: 1, g6: 1, g7: 1 }, out: 10, note: 'Spitzer 2006: 10 = moderate' }]
  });

  C.push({
    id: 'isi', name: 'Insomnia Severity Index (ISI)', short: 'ISI', cat: 'mind',
    chapters: ['insomnia'],
    about: 'Seven items on the last 2 weeks of sleep. Grades insomnia and tracks response to CBT-I.',
    fields: [head('Rate the last 2 weeks (0 = none or not at all, 4 = very severe or very much):'),
      sel('i1', '1. Difficulty falling asleep', [['None', 0], ['Mild', 1], ['Moderate', 2], ['Severe', 3], ['Very severe', 4]]),
      sel('i2', '2. Difficulty staying asleep', [['None', 0], ['Mild', 1], ['Moderate', 2], ['Severe', 3], ['Very severe', 4]]),
      sel('i3', '3. Waking up too early', [['None', 0], ['Mild', 1], ['Moderate', 2], ['Severe', 3], ['Very severe', 4]]),
      sel('i4', '4. Satisfaction with current sleep', [['Very satisfied', 0], ['Satisfied', 1], ['Moderately satisfied', 2], ['Dissatisfied', 3], ['Very dissatisfied', 4]]),
      sel('i5', '5. How noticeable the sleep problem is to others', [['Not at all', 0], ['A little', 1], ['Somewhat', 2], ['Much', 3], ['Very much', 4]]),
      sel('i6', '6. How worried or distressed about the sleep problem', [['Not at all', 0], ['A little', 1], ['Somewhat', 2], ['Much', 3], ['Very much', 4]]),
      sel('i7', '7. How much it interferes with daily functioning', [['Not at all', 0], ['A little', 1], ['Somewhat', 2], ['Much', 3], ['Very much', 4]])],
    compute: function (v) {
      var s = sum(v, ['i1', 'i2', 'i3', 'i4', 'i5', 'i6', 'i7']);
      return { v: s, u: '/ 28', lvl: s >= 15 ? 'bad' : s >= 8 ? 'warn' : 'ok', h: s <= 7 ? 'No clinically significant insomnia' : s <= 14 ? 'Subthreshold insomnia' : s <= 21 ? 'Moderate insomnia' : 'Severe insomnia',
        t: 'A fall of about 8 points after treatment is a meaningful improvement. The ISI does not screen for sleep apnoea.', x: [] };
    },
    formula: 'Seven items scored 0–4; total 0–28. 0–7 none, 8–14 subthreshold, 15–21 moderate, 22–28 severe.',
    source: 'Bastien CH, Vallières A, Morin CM. Sleep Med 2001;2:297–307. Morin CM et al. Sleep 2011;34:601–8. Item wording here is shortened; the ISI is copyright C. Morin.',
    examples: [{ in: { i1: 3, i2: 2, i3: 2, i4: 3, i5: 2, i6: 3, i7: 3 }, out: 18, note: 'Morin 2011 band: moderate' }]
  });

  var ESS = ['Sitting and reading', 'Watching TV', 'Sitting inactive in a public place (meeting, theatre)', 'As a passenger in a car for an hour without a break',
    'Lying down to rest in the afternoon when circumstances allow', 'Sitting and talking to someone', 'Sitting quietly after lunch without alcohol', 'In a car, while stopped for a few minutes in traffic'];
  C.push({
    id: 'epworth', name: 'Epworth Sleepiness Scale', short: 'Epworth', cat: 'mind',
    chapters: ['osa', 'insomnia'],
    about: 'Chance of dozing in eight everyday situations. Measures daytime sleepiness; it does not diagnose sleep apnoea.',
    fields: [head('How likely is the patient to doze off in these situations?')].concat(ESS.map(function (q, i) {
      return sel('e' + (i + 1), (i + 1) + '. ' + q, [['Would never doze', 0], ['Slight chance', 1], ['Moderate chance', 2], ['High chance', 3]]); })),
    compute: function (v) {
      var s = sum(v, ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8']);
      return { v: s, u: '/ 24', lvl: s > 15 ? 'bad' : s > 10 ? 'warn' : 'ok', h: s <= 10 ? 'Normal daytime sleepiness' : s <= 12 ? 'Mild excessive sleepiness' : s <= 15 ? 'Moderate excessive sleepiness' : 'Severe excessive sleepiness',
        t: 'Judge driving risk from events (near misses, dozing at the wheel), not from the score. Use STOP-BANG to screen for sleep apnoea.', x: [] };
    },
    formula: 'Eight items scored 0–3; total 0–24. Above 10 = excessive daytime sleepiness.',
    source: 'Johns MW. A new method for measuring daytime sleepiness: the Epworth sleepiness scale. Sleep 1991;14:540–5. Item wording shortened; the ESS is copyright M.W. Johns.',
    examples: [{ in: { e1: 2, e2: 2, e3: 1, e4: 2, e5: 3, e6: 0, e7: 2, e8: 1 }, out: 13, note: 'Johns 1991: above 10 = sleepy' }]
  });

  C.push({
    id: 'stopbang', name: 'STOP-BANG (sleep apnoea screen)', short: 'STOP-BANG', cat: 'mind',
    chapters: ['osa', 'insomnia', 'obesity', 'htn'],
    about: 'Eight yes/no questions for obstructive sleep apnoea risk. Not recommended alone in pregnancy.',
    fields: [yn('s', 'Snoring loudly'), yn('t', 'Tired, fatigued or sleepy during the day'), yn('o', 'Observed stopping breathing or choking during sleep'),
      yn('p', 'High blood pressure (or on treatment)'), yn('b', 'BMI above 35'), yn('a', 'Age over 50'), yn('n', 'Neck circumference above 40 cm'), yn('g', 'Male')],
    compute: function (v) {
      var s = sum(v, ['s', 't', 'o', 'p', 'b', 'a', 'n', 'g']), stop = sum(v, ['s', 't', 'o', 'p']);
      var high = s >= 5 || (stop >= 2 && (v.g || v.b || v.n));
      return { v: s, u: '/ 8', lvl: high ? 'bad' : s >= 3 ? 'warn' : 'ok', h: high ? 'High risk of moderate to severe OSA' : s >= 3 ? 'Intermediate risk' : 'Low risk',
        t: high || s >= 3 ? 'Arrange a sleep study (home test if no major heart or lung disease). Ask about drowsy driving now.' : 'A low score does not rule out OSA if symptoms are strong.',
        x: stop >= 2 && s < 5 && high ? ['High risk because 2 or more STOP items plus male sex, BMI above 35 or a large neck.'] : [] };
    },
    formula: 'One point each; 0–2 low, 3–4 intermediate, 5–8 high. Also high: 2 or more of the 4 STOP items plus male sex, BMI >35 or neck >40 cm.',
    source: 'Chung F, Abdullah HR, Liao P. STOP-Bang questionnaire: a practical approach to screen for obstructive sleep apnea. Chest 2016;149:631–8.',
    examples: [{ in: { s: 1, t: 1, o: 1, p: 1, b: 1, a: 1, n: 1, g: 1 }, out: 8, note: 'OSA chapter worked example: 8/8' }, { in: { s: 1, a: 1 }, out: 2, note: 'Low' }]
  });

  /* ===== Joints and bones ===== */
  C.push({
    id: 'acreular', name: 'ACR/EULAR 2010 rheumatoid arthritis criteria', short: 'RA 2010', cat: 'bone',
    chapters: ['ra'],
    about: 'Classification criteria for patients with at least one swollen joint not better explained by another disease.',
    fields: [sel('j', 'Joints involved (swollen or tender)', [['1 large joint', 0], ['2–10 large joints', 1], ['1–3 small joints', 2], ['4–10 small joints', 3], ['More than 10 joints (at least 1 small)', 5]], { hint: 'Exclude DIP, first CMC and first MTP joints.' }),
      sel('ser', 'Serology', [['RF and anti-CCP negative', 0], ['Low positive (up to 3× upper limit)', 2], ['High positive (above 3× upper limit)', 3]]),
      yn('apr', 'Raised CRP or ESR'), yn('dur', 'Symptoms for 6 weeks or more')],
    compute: function (v) {
      var s = sum(v, ['j', 'ser', 'apr', 'dur']);
      return { v: s, u: '/ 10', lvl: s >= 6 ? 'bad' : 'warn', h: s >= 6 ? 'Meets criteria for definite RA' : 'Does not meet criteria',
        t: s >= 6 ? 'Refer urgently to rheumatology to start a DMARD early.' : 'Early seronegative RA can score below 6; diagnosis stays clinical. Refer any persistent synovitis.', x: [] };
    },
    formula: 'Joints 0–5 + serology 0–3 + acute-phase reactants 0–1 + duration 0–1. 6 or more of 10 = definite RA.',
    source: 'Aletaha D et al. 2010 Rheumatoid arthritis classification criteria. Arthritis Rheum 2010;62:2569–81.',
    examples: [{ in: { j: 3, ser: 2, apr: 1, dur: 1 }, out: 7, note: 'Aletaha 2010: 7 = RA' }, { in: { j: 2, ser: 0, apr: 1, dur: 1 }, out: 4, note: 'Below 6' }]
  });

  C.push({
    id: 'cdai', name: 'RA disease activity (CDAI and SDAI)', short: 'CDAI', cat: 'bone',
    chapters: ['ra'],
    about: 'Joint counts plus global assessments. CDAI needs no blood test; enter CRP to get SDAI too.',
    fields: [num('tjc', 'Tender joint count (28 joints)', { unit: '', min: 0, max: 28, step: 1 }), num('sjc', 'Swollen joint count (28 joints)', { unit: '', min: 0, max: 28, step: 1 }),
      num('pga', 'Patient global assessment', { unit: '0–10', min: 0, max: 10 }), num('ega', 'Clinician global assessment', { unit: '0–10', min: 0, max: 10 }),
      num('crp', 'CRP (for SDAI)', { unit: 'mg/dL', alt: [['mg/L', 0.1]], min: 0, max: 50, opt: true })],
    compute: function (v) {
      var c = v.tjc + v.sjc + v.pga + v.ega, x = [];
      var h = c <= 2.8 ? 'Remission' : c <= 10 ? 'Low activity' : c <= 22 ? 'Moderate activity' : 'High activity';
      if (v.crp != null && v.crp !== '') { var s = c + v.crp; x.push('SDAI ' + f(s, 1) + ': ' + (s <= 3.3 ? 'remission' : s <= 11 ? 'low' : s <= 26 ? 'moderate' : 'high') + ' activity (cut-offs 3.3, 11, 26).'); }
      x.push('Use the same score at every visit.');
      return { v: f(c, 1), u: 'CDAI', lvl: c <= 10 ? 'ok' : c <= 22 ? 'warn' : 'bad', h: h,
        t: c > 10 ? 'Not at target (remission or low activity). Check adherence and dose, then discuss escalation with rheumatology.' : 'At target; keep monitoring every 1–3 months until stable.', x: x };
    },
    formula: 'CDAI = TJC28 + SJC28 + patient global (0–10) + evaluator global (0–10). Remission ≤2.8, low ≤10, moderate ≤22, high >22. SDAI = CDAI + CRP (mg/dL).',
    source: 'Aletaha D, Smolen JS. The SDAI and CDAI. Clin Exp Rheumatol 2005;23(5 Suppl 39):S100–8. ACR 2019 disease activity measures update.',
    examples: [{ in: { tjc: 8, sjc: 6, pga: 6, ega: 4 }, out: '24.0', note: 'RA chapter example range (CDAI 24, high)' }]
  });

  C.push({
    id: 'das28', name: 'DAS28 (ESR or CRP)', short: 'DAS28', cat: 'bone',
    chapters: ['ra'],
    about: '28-joint Disease Activity Score. Enter ESR, CRP or both.',
    fields: [num('tjc', 'Tender joint count (28 joints)', { unit: '', min: 0, max: 28, step: 1 }), num('sjc', 'Swollen joint count (28 joints)', { unit: '', min: 0, max: 28, step: 1 }),
      num('esr', 'ESR', { unit: 'mm/h', min: 1, max: 150, opt: true }), num('crp', 'CRP', { unit: 'mg/L', alt: [['mg/dL', 10]], min: 0, max: 500, opt: true }),
      num('gh', 'Patient global health', { unit: '0–100 mm', min: 0, max: 100 })],
    compute: function (v) {
      var hasE = v.esr != null && v.esr !== '', hasC = v.crp != null && v.crp !== '';
      if (!hasE && !hasC) return { missing: ['ESR or CRP'] };
      var base = 0.56 * Math.sqrt(v.tjc) + 0.28 * Math.sqrt(v.sjc);
      var de = hasE ? base + 0.70 * Math.log(v.esr) + 0.014 * v.gh : null, dc = hasC ? base + 0.36 * Math.log(v.crp + 1) + 0.014 * v.gh + 0.96 : null;
      var d = hasE ? de : dc, nm = hasE ? 'DAS28-ESR' : 'DAS28-CRP';
      var band = function (x) { return x < 2.6 ? 'remission' : x <= 3.2 ? 'low' : x <= 5.1 ? 'moderate' : 'high'; };
      return { v: f(d, 2), u: nm, lvl: d <= 3.2 ? 'ok' : d <= 5.1 ? 'warn' : 'bad', h: band(d).charAt(0).toUpperCase() + band(d).slice(1) + (d < 2.6 ? '' : ' disease activity'),
        t: d > 3.2 ? 'Above the treat-to-target goal (low activity or remission).' : 'At target.', x: hasE && hasC ? ['DAS28-CRP ' + f(dc, 2) + ' (' + band(dc) + '). DAS28-CRP tends to read lower than DAS28-ESR.'] : [] };
    },
    formula: 'DAS28-ESR = 0.56√TJC + 0.28√SJC + 0.70 ln(ESR) + 0.014 × GH. DAS28-CRP = 0.56√TJC + 0.28√SJC + 0.36 ln(CRP mg/L + 1) + 0.014 × GH + 0.96. Remission <2.6, low ≤3.2, moderate ≤5.1, high >5.1.',
    source: 'Prevoo ML et al. Modified disease activity scores that include twenty-eight-joint counts. Arthritis Rheum 1995;38:44–8. Wells G et al. Ann Rheum Dis 2009;68:954–60 (DAS28-CRP).',
    examples: [{ in: { tjc: 4, sjc: 3, esr: 30, gh: 50 }, out: '4.69', note: 'Prevoo 1995 formula, hand calculation: 1.12 + 0.485 + 2.381 + 0.70 = 4.69 (moderate)' }]
  });

  C.push({
    id: 'fraxgc', name: 'FRAX adjustment for steroids', short: 'FRAX steroid', cat: 'bone',
    chapters: ['osteoporosis', 'ra', 'asthma', 'copd'],
    about: 'FRAX itself is calculated on the official FRAX website (choose Pakistan). This tool adjusts the result for the glucocorticoid dose, which FRAX does not do.',
    fields: [num('mof', 'FRAX major osteoporotic fracture risk', { unit: '%', min: 0, max: 100 }), num('hip', 'FRAX hip fracture risk', { unit: '%', min: 0, max: 100 }),
      sel('dose', 'Prednisolone (or equivalent) dose', [['Under 2.5 mg a day', 'low'], ['2.5–7.5 mg a day', 'med'], ['Above 7.5 mg a day', 'high']])],
    compute: function (v) {
      var m = { low: [0.8, 0.65], med: [1, 1], high: [1.15, 1.2] }[v.dose], mof = v.mof * m[0], hip = v.hip * m[1];
      var vh = mof >= 30 || hip >= 4.5;
      return { v: f(mof, 1) + '%', u: 'MOF', lvl: vh ? 'bad' : 'warn', h: 'Adjusted hip risk ' + f(hip, 1) + '%',
        t: vh ? 'Very high risk on steroids (MOF 30% or more or hip 4.5% or more): treat and consider specialist referral.' : 'Compare with the Pakistan thresholds in the osteoporosis chapter.',
        x: ['Open FRAX: https://frax.shef.ac.uk/FRAX/tool.aspx (choose Asia → Pakistan).'] };
    },
    formula: 'Low dose (<2.5 mg): MOF × 0.8, hip × 0.65. Medium (2.5–7.5 mg): no change. High (>7.5 mg): MOF × 1.15, hip × 1.20.',
    source: 'Kanis JA et al. Guidance for the adjustment of FRAX according to the dose of glucocorticoids. Osteoporos Int 2011;22:809–16. ACR 2022 GIOP guideline.',
    examples: [{ in: { mof: 20, hip: 3, dose: 'high' }, out: '23.0%', note: 'Kanis 2011: 20 × 1.15 = 23' }]
  });

  C.push({
    id: 'startback', name: 'STarT Back (low back pain risk)', short: 'STarT Back', cat: 'bone',
    chapters: ['lbp'],
    about: 'Nine questions about the last 2 weeks that sort new back pain into low, medium or high risk of a poor outcome.',
    fields: [head('Thinking about the last 2 weeks, does the patient agree?'), yn('s1', 'My back pain has spread down my leg(s)'), yn('s2', 'I have had pain in the shoulder or neck'),
      yn('s3', 'I have only walked short distances because of my back pain'), yn('s4', 'I have dressed more slowly than usual because of back pain'),
      yn('s5', 'It is not really safe for a person with my condition to be physically active'), yn('s6', 'Worrying thoughts have been going through my mind a lot'),
      yn('s7', 'I feel my back pain is terrible and it is never going to get better'), yn('s8', 'In general I have not enjoyed the things I used to enjoy'),
      sel('s9', 'Overall, how bothersome has the back pain been?', [['Not at all, slightly or moderately', 0], ['Very much or extremely', 1]], { def: 0 })],
    compute: function (v) {
      var t = sum(v, ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9']), ps = sum(v, ['s5', 's6', 's7', 's8', 's9']);
      var g = t <= 3 ? 'Low' : ps <= 3 ? 'Medium' : 'High';
      return { v: g + ' risk', u: '', lvl: g === 'Low' ? 'ok' : g === 'Medium' ? 'warn' : 'bad', h: 'Total ' + t + ' / 9 · psychosocial ' + ps + ' / 5',
        t: { Low: 'Reassurance, advice to keep active and self-management.', Medium: 'Refer for physiotherapy (exercise, with or without manual therapy).', High: 'Physiotherapy with a psychologically informed approach (CBT-based).' }[g], x: [] };
    },
    formula: 'Total 0–3 = low risk. Total 4 or more: psychosocial subscore (items 5–9) 3 or less = medium, 4–5 = high.',
    source: 'Hill JC et al. A primary care back pain screening tool. Arthritis Rheum 2008;59:632–41. Keele University STarT Back (free for clinical use). NICE NG59.',
    examples: [{ in: { s1: 1, s3: 1, s4: 1, s5: 1, s6: 1, s7: 1, s8: 1 }, out: 'High risk', note: 'Hill 2008: total 7, psychosocial 4 = high' }, { in: { s1: 1, s3: 1 }, out: 'Low risk', note: 'Total 2 = low' }]
  });

  /* ===== Urology ===== */
  var IPSSO = [['Not at all', 0], ['Less than 1 time in 5', 1], ['Less than half the time', 2], ['About half the time', 3], ['More than half the time', 4], ['Almost always', 5]];
  C.push({
    id: 'ipss', name: 'IPSS (prostate symptom score)', short: 'IPSS', cat: 'kidney',
    chapters: ['bph', 'oab'],
    about: 'Seven questions on urinary symptoms over the last month, plus one on quality of life.',
    fields: [head('Over the last month, how often:'),
      sel('p1', '1. Sensation of not emptying the bladder completely', IPSSO), sel('p2', '2. Had to urinate again less than 2 hours after finishing', IPSSO),
      sel('p3', '3. Stopped and started again several times while urinating', IPSSO), sel('p4', '4. Found it difficult to postpone urination', IPSSO),
      sel('p5', '5. Had a weak urinary stream', IPSSO), sel('p6', '6. Had to push or strain to begin urination', IPSSO),
      sel('p7', '7. Times getting up at night to urinate', [['None', 0], ['1 time', 1], ['2 times', 2], ['3 times', 3], ['4 times', 4], ['5 or more', 5]]),
      sel('qol', 'Quality of life: if you had to live with these symptoms for the rest of your life', [['Delighted', 0], ['Pleased', 1], ['Mostly satisfied', 2], ['Mixed', 3], ['Mostly dissatisfied', 4], ['Unhappy', 5], ['Terrible', 6]], { opt: true })],
    compute: function (v) {
      var s = sum(v, ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']), st = sum(v, ['p1', 'p3', 'p5', 'p6']), vo = sum(v, ['p2', 'p4', 'p7']);
      var x = ['Voiding (emptying) ' + st + ' / 20 · storage ' + vo + ' / 15.'];
      if (v.qol != null && v.qol !== '') x.push('Quality-of-life score ' + v.qol + ' / 6.');
      return { v: s, u: '/ 35', lvl: s >= 20 ? 'bad' : s >= 8 ? 'warn' : 'ok', h: s <= 7 ? 'Mild symptoms' : s <= 19 ? 'Moderate symptoms' : 'Severe symptoms',
        t: s <= 7 ? 'Usually watchful waiting with lifestyle advice.' : 'Offer drug treatment per the BPH chapter if bothersome; reassess with IPSS after 4–12 weeks.', x: x };
    },
    formula: 'Seven items scored 0–5; total 0–35. 0–7 mild, 8–19 moderate, 20–35 severe.',
    source: 'Barry MJ et al. The American Urological Association symptom index for benign prostatic hyperplasia. J Urol 1992;148:1549–57. EAU 2026 male LUTS guideline.',
    examples: [{ in: { p1: 3, p2: 3, p3: 2, p4: 3, p5: 4, p6: 2, p7: 3 }, out: 20, note: 'BPH chapter worked example: IPSS 20 (severe)' }]
  });

  /* ===== Infection ===== */
  C.push({
    id: 'feverpain', name: 'FeverPAIN (sore throat)', short: 'FeverPAIN', cat: 'infect',
    chapters: ['urti'],
    about: 'Chance of streptococcal sore throat and whether an antibiotic is likely to help. Used by NICE.',
    fields: [yn('f', 'Fever in the last 24 hours'), yn('p', 'Purulence (pus on tonsils)'), yn('a', 'Attended rapidly (within 3 days of onset)'),
      yn('i', 'Inflamed tonsils (severely)'), yn('n', 'No cough or coryza')],
    compute: function (v) {
      var s = sum(v, ['f', 'p', 'a', 'i', 'n']);
      return { v: s, u: '/ 5', lvl: s >= 4 ? 'bad' : s >= 2 ? 'warn' : 'ok', h: s <= 1 ? 'Strep likely in 13–18%' : s <= 3 ? 'Strep likely in 34–40%' : 'Strep likely in 62–65%',
        t: s <= 1 ? 'No antibiotic. Self-care and safety-netting.' : s <= 3 ? 'No antibiotic, or a back-up (delayed) prescription.' : 'Consider an immediate antibiotic, or a back-up prescription.',
        x: ['Follow your local antibiotic choice and duration. Admit if systemically very unwell, quinsy or stridor.'] };
    },
    formula: 'One point each for Fever, Purulence, Attend rapidly (≤3 days), severely Inflamed tonsils, No cough or coryza. 0–5.',
    source: 'Little P et al. Clinical score and rapid antigen detection test to guide antibiotic use for sore throats (PRISM). BMJ 2013;347:f5806. NICE NG84 (2018).',
    examples: [{ in: { f: 1, p: 1, i: 1, n: 1 }, out: 4, note: 'NICE NG84: 4 = consider immediate antibiotic' }]
  });

  C.push({
    id: 'centor', name: 'Centor and McIsaac (sore throat)', short: 'Centor', cat: 'infect',
    chapters: ['urti'],
    about: 'Classic score for group A streptococcal pharyngitis. McIsaac adds an age adjustment.',
    fields: [yn('t', 'Temperature above 38°C'), yn('c', 'No cough'), yn('n', 'Tender, swollen anterior cervical nodes'), yn('x', 'Tonsillar swelling or exudate'),
      sel('ag', 'Age (McIsaac adjustment)', [['15–44 years', 0], ['45 years or older', -1], ['3–14 years', 1]], { def: 0 })],
    compute: function (v) {
      var c = sum(v, ['t', 'c', 'n', 'x']), m = c + (+v.ag || 0);
      return { v: c, u: 'Centor / 4', lvl: c >= 3 ? 'bad' : c === 2 ? 'warn' : 'ok', h: 'McIsaac ' + m + ' · ' + (m <= 1 ? 'strep risk about 1–10%' : m === 2 ? 'about 11–17%' : m === 3 ? 'about 28–35%' : 'about 51–53%'),
        t: c >= 3 ? 'Centor 3–4: consider an antibiotic (or a rapid strep test if available).' : 'Centor 0–2: antibiotic unlikely to help; self-care.', x: [] };
    },
    formula: 'One point each for fever, absent cough, tender anterior nodes, tonsillar exudate or swelling. McIsaac: +1 age 3–14, −1 age 45+.',
    source: 'Centor RM et al. Med Decis Making 1981;1:239–46. McIsaac WJ et al. CMAJ 1998;158:75–83 and JAMA 2004;291:1587–95. NICE NG84.',
    examples: [{ in: { t: 1, c: 1, n: 1, x: 1, ag: -1 }, out: 4, note: 'Centor 4, McIsaac 3' }]
  });

  /* ===== Skin ===== */
  var POEMQ = ['Itchy skin', 'Sleep disturbed because of eczema', 'Skin bleeding', 'Skin weeping or oozing clear fluid', 'Skin cracked', 'Skin flaking off', 'Skin felt dry or rough'];
  var DAYS = [['No days', 0], ['1–2 days', 1], ['3–4 days', 2], ['5–6 days', 3], ['Every day', 4]];
  C.push({
    id: 'poem', name: 'POEM (eczema severity)', short: 'POEM', cat: 'skin',
    chapters: ['atopicderm'],
    about: 'Patient-Oriented Eczema Measure: seven questions about the last week, used for follow-up.',
    fields: [head('Over the last week, on how many days has the patient had:')].concat(POEMQ.map(function (q, i) { return sel('m' + (i + 1), (i + 1) + '. ' + q, DAYS); })),
    compute: function (v) {
      var s = sum(v, ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7']);
      var h = s <= 2 ? 'Clear or almost clear' : s <= 7 ? 'Mild eczema' : s <= 16 ? 'Moderate eczema' : s <= 24 ? 'Severe eczema' : 'Very severe eczema';
      return { v: s, u: '/ 28', lvl: s >= 17 ? 'bad' : s >= 8 ? 'warn' : 'ok', h: h, t: 'A change of 3 or more points is meaningful. Step treatment up or down as in the atopic dermatitis chapter.', x: [] };
    },
    formula: 'Seven items scored 0–4 by number of days; total 0–28. 0–2 clear, 3–7 mild, 8–16 moderate, 17–24 severe, 25–28 very severe.',
    source: 'Charman CR et al. The Patient-Oriented Eczema Measure. Arch Dermatol 2004;140:1513–9. Charman CR et al. Br J Dermatol 2013;169:1326–32 (bands).',
    examples: [{ in: { m1: 4, m2: 2, m3: 1, m4: 0, m5: 2, m6: 2, m7: 4 }, out: 15, note: 'Charman 2013 band: moderate' }]
  });

  C.push({
    id: 'uas7', name: 'UAS7 (chronic urticaria activity)', short: 'UAS7', cat: 'skin',
    chapters: ['urticaria'],
    about: 'Weekly urticaria activity. Each day the patient scores wheals (0 none, 1 under 20, 2 20–50, 3 over 50) and itch (0 none, 1 mild, 2 moderate, 3 intense).',
    fields: [num('wh', 'Wheal scores added over 7 days', { unit: '/ 21', min: 0, max: 21, step: 1 }), num('it', 'Itch scores added over 7 days', { unit: '/ 21', min: 0, max: 21, step: 1 })],
    compute: function (v) {
      var s = v.wh + v.it;
      var h = s === 0 ? 'Itch- and hive-free' : s <= 6 ? 'Well-controlled' : s <= 15 ? 'Mild activity' : s <= 27 ? 'Moderate activity' : 'Severe activity';
      return { v: s, u: '/ 42', lvl: s >= 16 ? 'bad' : s >= 7 ? 'warn' : 'ok', h: h, t: s >= 7 ? 'Not controlled: step up the antihistamine (up to 4× dose) as in the urticaria chapter.' : 'Controlled on current treatment.', x: ['Also check control with the UCT.'] };
    },
    formula: 'Daily wheals 0–3 + itch 0–3, added over 7 days: 0–42. 0 free, 1–6 well controlled, 7–15 mild, 16–27 moderate, 28–42 severe.',
    source: 'Młynek A et al. How to assess disease activity in patients with chronic urticaria? Allergy 2008;63:777–80. Hawro T et al. J Allergy Clin Immunol 2018 (bands). International urticaria guideline 2026.',
    examples: [{ in: { wh: 10, it: 12 }, out: 22, note: 'Moderate' }]
  });

  C.push({
    id: 'uct', name: 'Urticaria Control Test (UCT)', short: 'UCT', cat: 'skin',
    chapters: ['urticaria'],
    about: 'Four questions on the last 4 weeks. Below 12 means poorly controlled urticaria.',
    fields: [head('Over the last 4 weeks:'),
      sel('u1', '1. How much did the patient suffer from physical symptoms (itch, hives, swelling)?', [['Very much', 0], ['Much', 1], ['Somewhat', 2], ['A little', 3], ['Not at all', 4]]),
      sel('u2', '2. How much was quality of life affected?', [['Very much', 0], ['Much', 1], ['Somewhat', 2], ['A little', 3], ['Not at all', 4]]),
      sel('u3', '3. How often was treatment not enough to control symptoms?', [['Very often', 0], ['Often', 1], ['Sometimes', 2], ['Seldom', 3], ['Not at all', 4]]),
      sel('u4', '4. Overall, how well was the urticaria controlled?', [['Not at all', 0], ['A little', 1], ['Somewhat', 2], ['Well', 3], ['Very well', 4]])],
    compute: function (v) {
      var s = sum(v, ['u1', 'u2', 'u3', 'u4']);
      return { v: s, u: '/ 16', lvl: s < 12 ? 'bad' : s < 16 ? 'warn' : 'ok', h: s < 12 ? 'Poorly controlled' : s < 16 ? 'Well controlled' : 'Completely controlled',
        t: s < 12 ? 'Step up treatment as in the urticaria chapter after checking adherence.' : 'Keep current treatment; consider stepping down after a period of complete control.', x: [] };
    },
    formula: 'Four items scored 0–4; total 0–16. Under 12 = poorly controlled; 16 = complete control.',
    source: 'Weller K et al. Development and validation of the Urticaria Control Test. J Allergy Clin Immunol 2014;133:1365–72. Item wording shortened; the UCT is copyright MOXIE GmbH.',
    examples: [{ in: { u1: 2, u2: 2, u3: 2, u4: 2 }, out: 8, note: 'Urticaria chapter example: UCT 8 = poorly controlled' }]
  });

  /* ===== Endocrine and metabolic ===== */
  C.push({
    id: 'bmi', name: 'BMI with Asian cut-offs', short: 'BMI', cat: 'endo',
    chapters: ['obesity', 't2dm', 'masld', 'osa', 'lipid', 'htn', 'kneeoa', 'gerd', 'copd', 'hf'],
    about: 'Body mass index with the lower Asian thresholds, plus waist-to-height ratio if you measure the waist.',
    fields: [WT, HT, num('waist', 'Waist', { unit: 'cm', alt: [['inches', 2.54]], min: 40, max: 250, opt: true })],
    compute: function (v) {
      var m = v.ht / 100, b = v.wt / (m * m), x = [];
      var asian = b < 18.5 ? 'Underweight' : b < 23 ? 'Healthy weight' : b < 27.5 ? 'Increased risk (overweight)' : 'Obesity';
      var who = b < 18.5 ? 'underweight' : b < 25 ? 'normal' : b < 30 ? 'overweight' : b < 35 ? 'obesity class I' : b < 40 ? 'obesity class II' : 'obesity class III';
      x.push('WHO category: ' + who + '.');
      if (v.waist) { var w = v.waist / v.ht; x.push('Waist-to-height ratio ' + f(w, 2) + (w >= 0.5 ? ': central adiposity (0.5 or more).' : ': below 0.5.')); }
      var hm = function (t) { return f(t * m * m, 0); };
      x.push('For this height: BMI 23 = ' + hm(23) + ' kg; 27.5 = ' + hm(27.5) + ' kg.');
      return { v: f(b, 1), u: 'kg/m²', lvl: b >= 27.5 ? 'bad' : b >= 23 || b < 18.5 ? 'warn' : 'ok', h: asian + ' (Asian cut-offs)',
        t: b >= 27.5 ? 'Asian obesity threshold. Assess weight-related complications and discuss treatment options in the obesity chapter.' : b >= 23 ? 'Screen for diabetes, BP and lipids; lifestyle advice.' : b < 18.5 ? 'Look for causes of weight loss (TB, diabetes, malabsorption, depression).' : 'Healthy range.', x: x };
    },
    formula: 'BMI = weight (kg) ÷ height (m)². Asian: <18.5 under, 18.5–22.9 healthy, 23–27.4 increased risk, ≥27.5 obesity. Waist-to-height = waist ÷ height.',
    source: 'WHO Expert Consultation. Appropriate body-mass index for Asian populations. Lancet 2004;363:157–63. NICE CG189/PH46. ADA Standards of Care 2026.',
    examples: [{ in: { wt: 80, ht: 170 }, out: '27.7', note: 'Hand calculation: 80 ÷ 1.7² = 27.7' }, { in: { wt: 60, ht: 165, waist: 85 }, out: '22.0', note: 'Hand calculation' }]
  });

  C.push({
    id: 'hba1c', name: 'HbA1c units and average glucose', short: 'HbA1c', cat: 'endo',
    chapters: ['t2dm'],
    about: 'Converts HbA1c between % (NGSP) and mmol/mol (IFCC), and shows the estimated average glucose.',
    fields: [sel('au', 'Result is in', [['% (NGSP)', 'p'], ['mmol/mol (IFCC)', 'i']], { def: 'p' }), num('a1c', 'HbA1c', { unit: '', min: 3, max: 200 })],
    compute: function (v) {
      var a = v.au === 'i' ? v.a1c / 10.929 + 2.15 : v.a1c, ifcc = (a - 2.15) * 10.929, eag = 28.7 * a - 46.7;
      return { v: f(a, 1) + '%', u: '= ' + Math.round(ifcc) + ' mmol/mol', lvl: a >= 6.5 ? 'bad' : a >= 5.7 ? 'warn' : 'ok',
        h: 'Average glucose about ' + Math.round(eag) + ' mg/dL (' + f(eag / 18.016, 1) + ' mmol/L)',
        t: a >= 6.5 ? 'In the diabetes range (6.5% or more); confirm with a second test unless symptomatic with high glucose.' : a >= 5.7 ? 'Prediabetes range (5.7–6.4%).' : 'Normal range.',
        x: ['Not reliable in anaemia, haemoglobin variants, recent transfusion, pregnancy or advanced CKD.'] };
    },
    formula: 'IFCC (mmol/mol) = (NGSP % − 2.15) × 10.929. eAG (mg/dL) = 28.7 × HbA1c − 46.7.',
    source: 'Nathan DM et al. Translating the A1C assay into estimated average glucose values. Diabetes Care 2008;31:1473–8. IFCC–NGSP master equation (Hoelzel 2004).',
    examples: [{ in: { a1c: 7 }, out: '7.0%', note: 'ADAG: 7% = 154 mg/dL, 53 mmol/mol' }]
  });

  C.push({
    id: 'corrca', name: 'Corrected calcium', short: 'Corr. Ca', cat: 'endo',
    chapters: ['osteoporosis', 'ckd', 'b12'],
    about: 'Adjusts total calcium for a low albumin.',
    fields: [num('ca', 'Total calcium', { unit: 'mg/dL', alt: [['mmol/L', 4.008]], min: 2, max: 20 }), ALB],
    compute: function (v) {
      var c = v.ca + 0.8 * (4 - v.alb);
      return { v: f(c, 1), u: 'mg/dL (' + f(c / 4.008, 2) + ' mmol/L)', lvl: c < 8.5 || c > 10.5 ? (c < 7.5 || c > 12 ? 'bad' : 'warn') : 'ok',
        h: c < 8.5 ? 'Low' : c > 10.5 ? 'High' : 'Normal (about 8.5–10.5 mg/dL)',
        t: c < 8.5 ? 'Correct vitamin D and calcium before starting an antiresorptive. Check magnesium and PTH.' : c > 10.5 ? 'Check PTH; hypercalcaemia above 12 mg/dL or with symptoms needs same-day care.' : 'No correction needed for treatment decisions.', x: ['Ionised calcium is better when albumin is very abnormal.'] };
    },
    formula: 'Corrected Ca (mg/dL) = total Ca + 0.8 × (4.0 − albumin g/dL).',
    source: 'Payne RB et al. Interpretation of serum calcium in patients with abnormal serum proteins. Br Med J 1973;4:643–6.',
    examples: [{ in: { ca: 8, alb: 2.5 }, out: '9.2', note: 'Hand calculation: 8 + 0.8 × 1.5 = 9.2' }]
  });

  C.push({
    id: 'mentzer', name: 'Mentzer index (thalassaemia trait or iron deficiency)', short: 'Mentzer', cat: 'endo',
    chapters: ['ida'],
    about: 'Quick screen in microcytic anaemia. Confirm with ferritin and Hb electrophoresis; it is common in Pakistan to have both.',
    fields: [num('mcv', 'MCV', { unit: 'fL', min: 40, max: 130 }), num('rbc', 'Red cell count', { unit: '×10¹²/L', min: 1, max: 9 })],
    compute: function (v) {
      var m = v.mcv / v.rbc;
      return { v: f(m, 1), u: '', lvl: 'info', h: m < 13 ? 'Suggests thalassaemia trait' : 'Suggests iron deficiency',
        t: m < 13 ? 'Check ferritin, then Hb electrophoresis (HbA2). Iron deficiency can lower HbA2, so repeat after iron if borderline.' : 'Check ferritin and treat iron deficiency; look for the cause of iron loss.', x: ['Sensitivity is modest; do not rely on it alone.'] };
    },
    formula: 'Mentzer index = MCV (fL) ÷ RBC (×10¹²/L). Below 13 favours thalassaemia trait; above 13 favours iron deficiency.',
    source: 'Mentzer WC. Differentiation of iron deficiency from thalassaemia trait. Lancet 1973;1:882.',
    examples: [{ in: { mcv: 62, rbc: 5.6 }, out: '11.1', note: 'Thal trait pattern' }]
  });

  var CONV = { // analyte: [conventional unit, SI unit, factor SI = conv × factor]
    glu: ['Glucose', 'mg/dL', 'mmol/L', 1 / 18.016], cr: ['Creatinine', 'mg/dL', 'µmol/L', 88.4], urea: ['Urea / BUN', 'BUN mg/dL', 'urea mmol/L', 0.357],
    chol: ['Cholesterol (total, LDL, HDL)', 'mg/dL', 'mmol/L', 1 / 38.67], tg: ['Triglycerides', 'mg/dL', 'mmol/L', 1 / 88.57], ca: ['Calcium', 'mg/dL', 'mmol/L', 1 / 4.008],
    bili: ['Bilirubin', 'mg/dL', 'µmol/L', 17.1], uric: ['Uric acid', 'mg/dL', 'µmol/L', 59.48], hb: ['Haemoglobin', 'g/dL', 'g/L', 10], alb: ['Albumin', 'g/dL', 'g/L', 10],
    acr: ['Urine ACR', 'mg/g', 'mg/mmol', 0.113], b12: ['Vitamin B12', 'pg/mL', 'pmol/L', 0.738], vitd: ['Vitamin D (25-OH)', 'ng/mL', 'nmol/L', 2.496], mg: ['Magnesium', 'mg/dL', 'mmol/L', 0.4114], ph: ['Phosphate', 'mg/dL', 'mmol/L', 0.3229]
  };
  C.push({
    id: 'units', name: 'Lab unit converter', short: 'Units', cat: 'endo',
    chapters: ['t2dm', 'ckd', 'lipid', 'gout', 'b12', 'osteoporosis'],
    about: 'Converts common lab results between the units used in Pakistani reports and international guidelines.',
    fields: [sel('an', 'Test', Object.keys(CONV).map(function (k) { return [CONV[k][0], k]; }), { def: 'glu' }),
      sel('dir', 'From', [['Conventional (mg/dL, g/dL…)', 'c'], ['SI (mmol/L, µmol/L…)', 's']], { def: 'c' }), num('val', 'Value', { unit: '', min: 0, max: 100000 })],
    compute: function (v) {
      var c = CONV[v.an]; if (!c) return null;
      var out = v.dir === 'c' ? v.val * c[3] : v.val / c[3], unit = v.dir === 'c' ? c[2] : c[1], from = v.dir === 'c' ? c[1] : c[2];
      var d = out >= 100 ? 0 : out >= 10 ? 1 : 2;
      return { v: f(out, d), u: unit, lvl: 'info', h: v.val + ' ' + from + ' = ' + f(out, d) + ' ' + unit, t: 'Factor: 1 ' + c[1] + ' = ' + (+c[3].toPrecision(4)) + ' ' + c[2] + '.', x: [] };
    },
    formula: 'SI = conventional × factor (glucose ÷ 18.016; creatinine × 88.4; BUN × 0.357 to urea mmol/L; cholesterol ÷ 38.67; triglycerides ÷ 88.57; calcium ÷ 4.008; bilirubin × 17.1; uric acid × 59.48; ACR mg/g × 0.113; B12 × 0.738; vitamin D × 2.496).',
    source: 'SI conversion factors from molar masses (IUPAC); AMA Manual of Style SI conversion table.',
    examples: [{ in: { an: 'glu', dir: 'c', val: 180 }, out: '9.99', note: '180 mg/dL ÷ 18.016 = 9.99 mmol/L' }, { in: { an: 'cr', dir: 's', val: 88.4 }, out: '1.00', note: '88.4 µmol/L = 1.00 mg/dL' }]
  });


  /* ---------- Interpretation bands: every possible result, shown under the result with the patient's band marked.
     Numeric band: [from, to, range label, meaning, level] matches from <= score < to. Text band: [key, range label, meaning, level] matches the shown result. */
  var I = Infinity;
  var BANDS = {
    egfr: [[90, I, '90 or more (G1)', 'Normal or high; CKD only with another marker of damage', 'ok'], [60, 90, '60–89 (G2)', 'Mildly decreased; CKD only with another marker of damage', 'ok'],
      [45, 60, '45–59 (G3a)', 'Mildly to moderately decreased', 'warn'], [30, 45, '30–44 (G3b)', 'Moderately to severely decreased', 'warn'],
      [15, 30, '15–29 (G4)', 'Severely decreased; refer to nephrology', 'bad'], [0, 15, 'Below 15 (G5)', 'Kidney failure', 'bad']],
    crcl: [[50, I, '50 mL/min or more', 'Usually standard doses; check the drug table', 'ok'], [30, 50, '30–49 mL/min', 'Many drugs need a lower dose', 'warn'],
      [15, 30, '15–29 mL/min', 'Many drugs reduced or avoided (e.g. dabigatran contraindicated)', 'bad'], [0, 15, 'Below 15 mL/min', 'Most renally cleared drugs avoided; specialist advice', 'bad']],
    kdigo: function (v) { return [['G1 A1', 'G1–G2 with A1', 'Low risk (green); CKD only with another marker of damage', 'ok'],
      ['*mod', 'G1–G2 A2, or G3a A1', 'Moderately increased risk (yellow)', 'warn'], ['*high', 'G1–G2 A3, G3a A2, or G3b A1', 'High risk (orange)', 'bad'],
      ['*vh', 'G3a A3, G3b A2–A3, or any G4–G5', 'Very high risk (red); refer', 'bad']]; },
    kfre: [[0, 3, 'Under 3% in 5 years', 'Low risk; keep treating to slow progression', 'ok'], [3, 40, '3% to under 40% in 5 years', 'KDIGO: refer to nephrology at 3–5% or more', 'warn'],
      [40, I, '40% or more in 5 years', 'Plan kidney replacement therapy with nephrology', 'bad']],
    chadsva: [[0, 1, '0', 'Anticoagulation not needed for stroke prevention', 'ok'], [1, 2, '1', 'Anticoagulation should be considered', 'warn'], [2, I, '2 or more', 'Anticoagulation recommended', 'bad']],
    hasbled: [[0, 2, '0–1', 'Low bleeding risk', 'ok'], [2, 3, '2', 'Moderate bleeding risk', 'warn'], [3, I, '3 or more', 'High bleeding risk: fix modifiable factors, review more often (not a reason alone to stop OAC)', 'bad']],
    prevent: [[0, 3, 'Under 3%', 'Low risk: lifestyle advice', 'ok'], [3, 5, '3% to under 5%', 'Borderline: discuss a statin; risk enhancers favour it', 'warn'],
      [5, 10, '5% to under 10%', 'Intermediate: discuss a statin; South Asian ancestry is a risk enhancer', 'warn'], [10, I, '10% or more', 'High: statin indicated', 'bad']],
    ldl: [[0, 100, 'Below 100 mg/dL', 'Meets the goal for borderline or intermediate risk (lower goals for higher risk)', 'ok'],
      [100, 190, '100–189 mg/dL', 'Above most goals; compare with the patient\'s risk group', 'warn'], [190, I, '190 mg/dL or more', 'High-intensity statin without risk calculation; think of FH', 'bad']],
    qtc: function (v) { var l = v.sex === 'f' ? 460 : 450; return [[0, l + 1, l + ' ms or less', 'Normal', 'ok'], [l + 1, 500, (l + 1) + '–499 ms', 'Prolonged: avoid adding QT-prolonging drugs', 'warn'], [500, I, '500 ms or more', 'Markedly prolonged: high torsade risk', 'bad']]; },
    wellsdvt: [[-I, 2, '1 or less', 'DVT unlikely: D-dimer first', 'ok'], [2, I, '2 or more', 'DVT likely: ultrasound', 'bad']],
    wellspe: [[-I, 4.01, '4 or less', 'PE unlikely: D-dimer first', 'warn'], [4.01, I, 'More than 4', 'PE likely: CT pulmonary angiography', 'bad']],
    perc: [['Negative', 'All 8 absent', 'PE ruled out if suspicion was already low', 'ok'], ['Positive', 'Any present', 'Not ruled out: use Wells and D-dimer', 'warn']],
    spesi: [[0, 1, '0', 'Low risk (30-day mortality about 1%): home treatment may be possible', 'ok'], [1, I, '1 or more', 'Not low risk (about 10%): admit', 'bad']],
    curb65: function (v) {
      return v.urea != null && v.urea !== '' ? [[0, 2, 'CURB-65 0–1', 'Low risk (under 3%): usually home', 'ok'], [2, 3, 'CURB-65 2', 'Moderate risk (about 9%): short admission or close follow-up', 'warn'], [3, I, 'CURB-65 3–5', 'High risk (15–40%): admit urgently', 'bad']]
        : [[0, 1, 'CRB-65 0', 'Low risk (under 1%): usually home', 'ok'], [1, 3, 'CRB-65 1–2', 'Intermediate risk (1–10%): consider hospital assessment', 'warn'], [3, I, 'CRB-65 3–4', 'High risk (over 10%): urgent admission', 'bad']];
    },
    goldabe: [['Group A', 'Group A', 'mMRC 0–1 and CAT under 10, no exacerbation risk: a long-acting bronchodilator (LAMA)', 'ok'],
      ['Group B', 'Group B', 'mMRC 2+ or CAT 10+, no exacerbation risk: LABA + LAMA', 'warn'], ['Group E', 'Group E', '2+ moderate or 1+ hospitalised exacerbation: LABA + LAMA, ICS if eosinophils 300+', 'bad']],
    gina: [[0, 1, '0', 'Well controlled', 'ok'], [1, 3, '1–2', 'Partly controlled', 'warn'], [3, I, '3–4', 'Uncontrolled', 'bad']],
    packyr: [[0, 10, 'Under 10', 'Lower cumulative exposure', 'ok'], [10, 20, '10–19', 'Moderate exposure', 'warn'], [20, I, '20 or more', 'Heavy exposure (lung cancer screening threshold in USPSTF 2021)', 'bad']],
    childpugh: [[5, 7, '5–6 (Class A)', 'Well-compensated disease', 'ok'], [7, 10, '7–9 (Class B)', 'Significant compromise; many drugs need a lower dose', 'warn'], [10, I, '10–15 (Class C)', 'Decompensated; transplant assessment', 'bad']],
    meld: [[0, 10, 'Under 10', '90-day mortality about 2%', 'ok'], [10, 15, '10–14', '90-day mortality about 6%', 'warn'], [15, 20, '15–19', 'About 6%; refer for transplant assessment', 'bad'],
      [20, 30, '20–29', 'About 20%', 'bad'], [30, 40, '30–39', 'About 50%', 'bad'], [40, I, '40', 'Over 70%', 'bad']],
    fib4: function (v) { var lo = v.age > 65 ? 2.0 : 1.3, L = v.age > 65 ? '2.0' : '1.3';
      var b = [[0, lo, 'Below ' + L + (v.age > 65 ? ' (over 65)' : ''), 'Low risk of advanced fibrosis: repeat in 1–3 years', 'ok'], [lo, 2.6701, L + '–2.67', 'Indeterminate: elastography or ELF', 'warn'], [2.6701, I, 'Above 2.67', 'High risk: refer for specialist staging', 'bad']];
      if (v.ctx === 'hcv') b.push([3.2501, I, 'Above 3.25 (hepatitis C)', 'Presume cirrhosis (AASLD)', 'bad']); return b; },
    apri: [[0, 0.5001, '0.5 or less', 'Significant fibrosis not suggested (does not exclude it)', 'ok'], [0.5001, 1.0001, 'Above 0.5 to 1', 'Significant fibrosis suggested', 'warn'], [1.0001, I, 'Above 1', 'Cirrhosis suggested', 'bad']],
    truelove: [['Mild', 'Mild', 'Fewer than 4 stools a day, no systemic features', 'ok'], ['Moderate', 'Moderate', 'Between mild and severe', 'warn'], ['Severe', 'Severe', '6+ bloody stools plus fever, tachycardia, anaemia or raised ESR/CRP: admit', 'bad']],
    abcd2: [[0, 4, '0–3', 'Low (2-day stroke risk about 1%)', 'ok'], [4, 6, '4–5', 'Moderate (about 4%)', 'warn'], [6, I, '6–7', 'High (about 8%)', 'bad'], ['*all', 'Any score', 'Every suspected TIA: aspirin now and specialist review within 24 hours', 'info']],
    nihss: [[0, 1, '0', 'No stroke symptoms', 'ok'], [1, 4, '1–3', 'Minor stroke (DAPT criterion: 3 or less)', 'ok'], [4, 5, '4', 'Minor stroke', 'warn'], [5, 16, '5–15', 'Moderate stroke', 'bad'], [16, 21, '16–20', 'Moderate to severe', 'bad'], [21, I, '21–42', 'Severe stroke', 'bad']],
    gcs: [[15, I, '15', 'Normal', 'ok'], [13, 15, '13–14', 'Mild impairment', 'warn'], [9, 13, '9–12', 'Moderate impairment', 'bad'], [3, 9, '3–8', 'Severe (coma): protect the airway', 'bad']],
    dn4: [[0, 4, '0–3', 'Neuropathic pain less likely', 'ok'], [4, I, '4–10', 'Neuropathic pain likely', 'warn']],
    phq9: [[0, 5, '0–4', 'Minimal', 'ok'], [5, 10, '5–9', 'Mild', 'ok'], [10, 15, '10–14', 'Moderate', 'warn'], [15, 20, '15–19', 'Moderately severe', 'bad'], [20, I, '20–27', 'Severe', 'bad'],
      ['*q9', 'Item 9 above 0', 'Ask about suicide risk the same day, whatever the total', 'bad']],
    gad7: [[0, 5, '0–4', 'Minimal', 'ok'], [5, 10, '5–9', 'Mild', 'ok'], [10, 15, '10–14', 'Moderate (10+ suggests possible GAD)', 'warn'], [15, I, '15–21', 'Severe', 'bad']],
    isi: [[0, 8, '0–7', 'No clinically significant insomnia', 'ok'], [8, 15, '8–14', 'Subthreshold insomnia', 'warn'], [15, 22, '15–21', 'Moderate insomnia', 'bad'], [22, I, '22–28', 'Severe insomnia', 'bad']],
    epworth: [[0, 11, '0–10', 'Normal daytime sleepiness', 'ok'], [11, 13, '11–12', 'Mild excessive sleepiness', 'warn'], [13, 16, '13–15', 'Moderate excessive sleepiness', 'warn'], [16, I, '16–24', 'Severe excessive sleepiness', 'bad']],
    stopbang: [[0, 3, '0–2', 'Low risk', 'ok'], [3, 5, '3–4', 'Intermediate risk (high if 2+ STOP items with male sex, BMI over 35 or neck over 40 cm)', 'warn'], [5, I, '5–8', 'High risk of moderate to severe OSA', 'bad']],
    acreular: [[0, 6, '0–5', 'Does not meet criteria (early seronegative RA can score low)', 'warn'], [6, I, '6–10', 'Definite RA', 'bad']],
    cdai: [[0, 2.8001, '2.8 or less', 'Remission', 'ok'], [2.8001, 10.0001, 'Above 2.8 to 10', 'Low activity', 'ok'], [10.0001, 22.0001, 'Above 10 to 22', 'Moderate activity', 'warn'], [22.0001, I, 'Above 22', 'High activity', 'bad']],
    das28: [[0, 2.6, 'Below 2.6', 'Remission', 'ok'], [2.6, 3.2001, '2.6–3.2', 'Low activity', 'ok'], [3.2001, 5.1001, 'Above 3.2 to 5.1', 'Moderate activity', 'warn'], [5.1001, I, 'Above 5.1', 'High activity', 'bad']],
    fraxgc: [[0, 30, 'Adjusted MOF under 30% (and hip under 4.5%)', 'Compare with the Pakistan FRAX thresholds in the osteoporosis chapter', 'warn'], [30, I, 'MOF 30% or more, or hip 4.5% or more', 'Very high risk on steroids: treat, consider referral', 'bad']],
    startback: [['Low risk', 'Low (total 0–3)', 'Reassurance, keep active, self-management', 'ok'], ['Medium risk', 'Medium (total 4+, psychosocial 0–3)', 'Physiotherapy', 'warn'], ['High risk', 'High (total 4+, psychosocial 4–5)', 'Psychologically informed physiotherapy', 'bad']],
    ipss: [[0, 8, '0–7', 'Mild symptoms', 'ok'], [8, 20, '8–19', 'Moderate symptoms', 'warn'], [20, I, '20–35', 'Severe symptoms', 'bad']],
    feverpain: [[0, 2, '0–1', 'Strep 13–18%: no antibiotic', 'ok'], [2, 4, '2–3', 'Strep 34–40%: no antibiotic or back-up prescription', 'warn'], [4, I, '4–5', 'Strep 62–65%: immediate or back-up antibiotic', 'bad']],
    centor: [[0, 3, 'Centor 0–2', 'Antibiotic unlikely to help', 'ok'], [3, I, 'Centor 3–4', 'Consider antibiotic or rapid strep test', 'bad']],
    poem: [[0, 3, '0–2', 'Clear or almost clear', 'ok'], [3, 8, '3–7', 'Mild', 'ok'], [8, 17, '8–16', 'Moderate', 'warn'], [17, 25, '17–24', 'Severe', 'bad'], [25, I, '25–28', 'Very severe', 'bad']],
    uas7: [[0, 1, '0', 'Itch- and hive-free', 'ok'], [1, 7, '1–6', 'Well-controlled', 'ok'], [7, 16, '7–15', 'Mild activity', 'warn'], [16, 28, '16–27', 'Moderate activity', 'bad'], [28, I, '28–42', 'Severe activity', 'bad']],
    uct: [[0, 12, '0–11', 'Poorly controlled', 'bad'], [12, 16, '12–15', 'Well controlled', 'warn'], [16, I, '16', 'Completely controlled', 'ok']],
    bmi: [[0, 18.5, 'Below 18.5', 'Underweight', 'warn'], [18.5, 23, '18.5–22.9', 'Healthy weight (Asian)', 'ok'], [23, 27.5, '23–27.4', 'Increased risk / overweight (Asian)', 'warn'], [27.5, I, '27.5 or more', 'Obesity (Asian)', 'bad']],
    hba1c: [[0, 5.7, 'Below 5.7% (39 mmol/mol)', 'Normal', 'ok'], [5.7, 6.5, '5.7–6.4% (39–47)', 'Prediabetes', 'warn'], [6.5, I, '6.5% or more (48+)', 'Diabetes range (confirm unless symptomatic)', 'bad']],
    corrca: [[0, 7.5, 'Below 7.5 mg/dL', 'Markedly low', 'bad'], [7.5, 8.5, '7.5–8.4 mg/dL', 'Low', 'warn'], [8.5, 10.5001, '8.5–10.5 mg/dL', 'Normal', 'ok'], [10.5001, 12.0001, 'Above 10.5 to 12 mg/dL', 'High: check PTH', 'warn'], [12.0001, I, 'Above 12 mg/dL', 'Markedly high: same-day care', 'bad']],
    mentzer: [[0, 13, 'Below 13', 'Favours thalassaemia trait', 'info'], [13, 13.0001, '13', 'Borderline', 'info'], [13.0001, I, 'Above 13', 'Favours iron deficiency', 'info']]
  };
  function bandsFor(calc, v, res) {
    var b = BANDS[calc.id]; if (!b || !res || res.missing) return null;
    if (typeof b === 'function') b = b(v);
    var num = parseFloat(String(res.v).replace(/[^0-9.\-]/g, ''));
    return b.map(function (x) {
      var on;
      if (typeof x[0] === 'number') { on = !isNaN(num) && num >= x[0] && num < x[1]; return { r: x[2], t: x[3], lvl: x[4], on: on }; }
      if (x[0] === '*all') on = true;
      else if (x[0] === '*q9') on = +v.q9 > 0;
      else if (x[0].charAt(0) === '*') on = { '*mod': 'warn', '*high': 'high', '*vh': 'vh' }[x[0]] === kdigoKey(res);
      else on = String(res.v) === x[0];
      return { r: x[1], t: x[2], lvl: x[3], on: on };
    });
  }
  function kdigoKey(res) { return /Very high/.test(res.h) ? 'vh' : /High/.test(res.h) ? 'high' : /Moderately/.test(res.h) ? 'warn' : ''; }

  /* ---------- Categories, lookup and runner ---------- */
  var CATS = [['kidney', 'Kidney and urology'], ['heart', 'Heart and vessels'], ['clot', 'Blood clots'], ['lung', 'Lungs'], ['liver', 'Liver'], ['gut', 'Gut'],
    ['brain', 'Brain and nerves'], ['mind', 'Mental health and sleep'], ['bone', 'Joints and bones'], ['infect', 'Infection'], ['skin', 'Skin'], ['endo', 'Metabolic and lab tools']];
  var byId = {}; C.forEach(function (c) { byId[c.id] = c; });

  // Fills in yes/no defaults, checks required fields, then computes. Values arrive in canonical units.
  function run(calc, vals) {
    var v = {}, missing = [];
    calc.fields.forEach(function (fl) {
      if (fl.t === 'head') return;
      var x = vals[fl.id];
      if (fl.t === 'yn') { v[fl.id] = x ? fl.pts : 0; return; }
      if (fl.t === 'sel') { if ((x === undefined || x === null || x === '') && fl.def !== undefined) x = fl.def; if (x === undefined || x === null || x === '') { if (!fl.opt) missing.push(fl.label); v[fl.id] = ''; } else v[fl.id] = typeof fl.opts[0][1] === 'number' ? +x : x; return; }
      if (x === undefined || x === null || x === '' || isNaN(x)) { if (!fl.opt) missing.push(fl.label); v[fl.id] = ''; } else v[fl.id] = +x;
    });
    if (missing.length) return { missing: missing };
    var res = calc.compute(v);
    if (res && !res.missing) res.bands = bandsFor(calc, v, res);
    return res || { missing: ['more information'] };
  }

  var api = { list: C, byId: byId, cats: CATS, run: run, ckdEpiCr: ckdEpiCr };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MEDCALC = api;
})(this);
