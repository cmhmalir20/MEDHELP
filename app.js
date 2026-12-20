/* OPD MO Guide — app shell. Content lives in content/; this file never holds clinical text. */
(function () {
  'use strict';

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('opd.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('opd.' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  };

  var book = null;          // chapters.json
  var chapters = {};        // id -> { meta, sections: [{n, title, html, plain, subs:[{id,title,plain}]}] }
  var index = [];           // search entries
  var view = document.getElementById('view');
  var barTitle = document.getElementById('barTitle');
  var backBtn = document.getElementById('backBtn');
  var lastQuery = '';

  var ICON_CHEV = '<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  var ICON_TW = '<svg class="tw" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  var ICON_STAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 4h12v16l-6-4-6 4z"/></svg>';
  var ICON_STAR_ON = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 4h12v16l-6-4-6 4z"/></svg>';


  var GROUP_ICON = {
    endocrine: '<path d="M12 3c3 4 6 7.2 6 11a6 6 0 0 1-12 0c0-3.8 3-7 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
    cardio: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M5 12h3l1.5-2.5 2 5 1.5-2.5H19"/>',
    resp: '<path d="M12 4v8"/><path d="M12 10c-1.5 0-2.5-1-4-1-2 0-3 3-3 7 0 2.5 1 4 3 4 2.5 0 4-2 4-5z"/><path d="M12 10c1.5 0 2.5-1 4-1 2 0 3 3 3 7 0 2.5-1 4-3 4-2.5 0-4-2-4-5z"/>',
    renal: '<path d="M8 4c-2.8 0-4 3-4 7s1.5 9 4.5 9S12 17 12 15s-2-3-2-5 2-2.5 2-4-1.5-2-4-2z"/><path d="M16 4c2.8 0 4 3 4 7s-1.5 9-4.5 9"/>',
    gi: '<path d="M10 3v4c0 2-3 2.5-3 6a6 6 0 0 0 6 6h1a4 4 0 0 0 0-8h-1c-1.5 0-2-1-2-2V3"/>',
    blood: '<path d="M12 3c3 4 6 7.2 6 11a6 6 0 0 1-12 0c0-3.8 3-7 6-11z"/><path d="M12 11v6M9 14h6"/>',
    msk: '<path d="M7 4.5a2 2 0 1 1-2.5 2.5L17 19.5a2 2 0 1 1 2.5-2.5z"/>',
    neuro: '<path d="M12 5a3 3 0 0 0-5.5 1.5A3 3 0 0 0 4 11a3 3 0 0 0 1.5 4.5A3 3 0 0 0 9 19.5a3 3 0 0 0 3-1.5"/><path d="M12 5a3 3 0 0 1 5.5 1.5A3 3 0 0 1 20 11a3 3 0 0 1-1.5 4.5 3 3 0 0 1-3.5 4 3 3 0 0 1-3-1.5V5z"/>',
    mental: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2"/><path d="M9 9.5h.01M15 9.5h.01"/>',
    skin: '<path d="M4 8c2-2 4-2 6 0s4 2 6 0 3-1.5 4-1"/><path d="M4 14c2-2 4-2 6 0s4 2 6 0 3-1.5 4-1"/><circle cx="8" cy="18.5" r="1"/><circle cx="15" cy="4.5" r="1"/>',
    infect: '<circle cx="12" cy="12" r="5"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>',
    metabolic: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M7.5 15h9"/>',
    diabetes: '<path d="M12 3c3 4 6 7.2 6 11a6 6 0 0 1-12 0c0-3.8 3-7 6-11z"/><path d="M9.5 14h5"/>',
    liver: '<path d="M3 9c0-2.5 2-4 5-4 4 0 8 1 11 1 1.5 0 2 1 2 2 0 5-6 11-11 11-3 0-7-3.5-7-10z"/><path d="M12 6v6"/>',
    older: '<circle cx="12" cy="5" r="2"/><path d="M12 8v6l-3 7M12 14l3 7M9 11h6"/><path d="M17 11v10"/>',
    nutrition: '<path d="M12 7c-4-3-8 0-8 4.5S7 21 12 19c5 2 8-3 8-7.5S16 4 12 7z"/><path d="M12 7c0-2 1-3.5 3-4"/>'
  };
  function gIcon(id) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (GROUP_ICON[id] || GROUP_ICON.mental) + '</svg>'; }
  var TOOL_ICON = {
    flags: '<path d="M12 3l9.5 16.5h-19z"/><path d="M12 10v4M12 17h.01"/>',
    drugs: '<rect x="3.5" y="9" width="17" height="7" rx="3.5" transform="rotate(-35 12 12.5)"/><path d="M9.2 8.6l5.6 8"/>',
    chapters: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v14a1.5 1.5 0 0 0-1.5-1.5h-5A1.5 1.5 0 0 1 4 17V5.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v14a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 0 20 17V5.5z"/>',
    saved: '<path d="M6 4h12v16l-6-4-6 4z"/>'
  };
  function tIcon(k) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + TOOL_ICON[k] + '</svg>'; }

  // Conditions most often seen in adult OPD. chapters.json can override this with "common": [ids].
  var COMMON_DEFAULT = ['t2dm', 'htn', 'urti', 'cystitis', 'gerd', 'diarrhoea', 'typhoid', 'malaria', 'dengue', 'asthma', 'lbp', 'dyspepsia', 'ida', 'copd', 'cap', 'kneeoa', 'hypothyroid', 'lipid', 'ihd', 'migraine', 'depression', 'gad', 'fungal', 'tb', 'hyperthyroid', 'haemorrhoids'];
  // Chapters that were split or renamed: old id -> new id, so old links, saved sections and recent lists keep working.
  var MOVED = { thyroid: 'hypothyroid', rectal: 'haemorrhoids', hepae: 'hepa' };
  function movedId(id) { return !metas[id] && MOVED[id] && metas[MOVED[id]] ? MOVED[id] : id; }
  function migrateStore() {
    var r = store.get('recent', []), r2 = r.map(movedId).filter(function (x, i, a) { return a.indexOf(x) === i; });
    if (r2.join() !== r.join()) store.set('recent', r2);
    var s = store.get('saved', []), s2 = s.map(function (k) { var i = k.indexOf(':'); return i < 0 ? movedId(k) : movedId(k.slice(0, i)) + k.slice(i); });
    if (s2.join() !== s.join()) store.set('saved', s2.filter(function (x, i, a) { return a.indexOf(x) === i; }));
    var l = store.get('last', null);
    if (l && l.id && movedId(l.id) !== l.id) store.set('last', { id: movedId(l.id), sec: null });
  }
  function commonIds() { return ((book && book.common) || COMMON_DEFAULT).filter(function (id) { return metas[id]; }); }
  function groupTitle(id) { var g = (book.groups || []).filter(function (x) { return x.id === id; })[0]; return g ? g.title : ''; }
  // Short forms doctors type, mapped to words used in the chapters. Matched as whole words.
  var SYN = {
    uti: ['cystitis', 'urinary tract infection', 'urine infection'], dm: ['diabetes'], t2dm: ['diabetes'], sugar: ['diabetes', 'glucose'], htn: ['hypertension'], bp: ['blood pressure', 'hypertension'],
    mi: ['myocardial infarction', 'heart attack'], acs: ['acute coronary'], ihd: ['coronary', 'angina'], cad: ['coronary'], hf: ['heart failure'], ccf: ['heart failure'], af: ['atrial fibrillation'],
    dvt: ['deep vein'], pe: ['pulmonary embol'], vte: ['thromboembolism'], ckd: ['chronic kidney'], aki: ['acute kidney'], copd: ['copd', 'chronic obstructive'], gerd: ['reflux'], gord: ['reflux'],
    pud: ['peptic ulcer'], ugib: ['upper gastrointestinal bleed'], ibs: ['irritable bowel'], ibd: ['crohn', 'ulcerative colitis'], tb: ['tuberculosis'], ptb: ['tuberculosis'], urti: ['upper respiratory', 'common cold'],
    uri: ['upper respiratory'], cap: ['pneumonia'], lbp: ['back pain'], oa: ['osteoarthritis'], ra: ['rheumatoid'], sle: ['lupus'], ida: ['iron deficiency'], b12: ['b12', 'cobalamin'],
    bph: ['prostat'], oab: ['overactive bladder'], osa: ['sleep apnoea'], gad: ['anxiety'], anxiety: ['anxiety', 'worry'], piles: ['haemorrhoid'], hemorrhoids: ['haemorrhoid'], hav: ['hepatitis a'], hev: ['hepatitis e'], jaundice: ['jaundice', 'hepatitis'], hypothyroidism: ['hypothyroid'], hyperthyroidism: ['hyperthyroid', 'thyrotoxicosis'], graves: ['graves', 'thyrotoxicosis'], dhf: ['dengue'], tia: ['transient ischaemic'], cva: ['stroke'], uc: ['ulcerative colitis'], hcv: ['hepatitis c'], hbv: ['hepatitis b'],
    sob: ['breathless'], dyspnoea: ['breathless'], fever: ['fever', 'febrile'], loosemotion: ['diarrhoea'], loose: ['diarrhoea'], diarrhea: ['diarrhoea'], anemia: ['anaemia'], edema: ['oedema'], pain: ['pain'],
    paracetamol: ['paracetamol', 'acetaminophen'], acetaminophen: ['paracetamol'],
    hb: ['haemoglobin', 'anaemia'], itch: ['itch', 'prurit'], itching: ['itch', 'prurit'], itchy: ['itch', 'prurit'], pruritus: ['prurit', 'itch'],
    ocp: ['contracepti', 'combined pill', 'oral contraceptive'], coc: ['contracepti', 'combined pill'], lft: ['liver test', 'lft', 'alt', 'transaminase'], rft: ['creatinine', 'renal function'],
    kft: ['creatinine', 'renal function'], tft: ['tft', 'tsh', 'thyroid function'], ecg: ['ecg', 'electrocardiogram'], cbc: ['cbc', 'blood count'], fbc: ['cbc', 'blood count'],
    gastro: ['gastroenteritis', 'diarrhoea'], gastritis: ['dyspepsia', 'gastritis'], ulcer: ['ulcer'], ckd5: ['dialysis'], esrd: ['dialysis', 'kidney failure'],
    rabies: ['rabies', 'bite'], bite: ['bite'], vertigo: ['vertigo', 'dizz'], giddiness: ['vertigo', 'dizz'], fits: ['seizure', 'epilep'], seizure: ['seizure', 'epilep'],
    stone: ['stone', 'colic', 'calculi'], kidneystone: ['colic'], pcod: ['polycystic'], pcos: ['polycystic'], tremor: ['tremor', 'parkinson']
  };
  // US spellings and common forms typed in clinic, mapped to the British spellings used in the chapters.
  function ukForms(t) {
    var out = [], v = t
      .replace(/^hem/, 'haem').replace(/([^a])emia/, '$1aemia').replace(/^esoph/, 'oesoph').replace(/^edema/, 'oedema').replace(/diarrhea/, 'diarrhoea')
      .replace(/^anem/, 'anaem').replace(/tumor/, 'tumour').replace(/^estrogen/, 'oestrogen').replace(/^pediatr/, 'paediatr').replace(/^gonorrhea/, 'gonorrhoea')
      .replace(/ischemi/, 'ischaemi').replace(/^leuk/, 'leuk').replace(/^celiac/, 'coeliac').replace(/^dyspnea/, 'dyspnoea').replace(/^apnea/, 'apnoea').replace(/^orthopedic/, 'orthopaedic');
    if (v !== t) out.push(v);
    return out;
  }
  function matcher(t) {
    var alts = SYN[t], uk = ukForms(t);
    if (!alts && uk.length) alts = uk;
    if (!alts && t.length <= 3) {
      // Short forms (Hb, AF, MI) match as whole words, so "hb" does not find "HBV".
      var wb0 = new RegExp('(^|[^a-z0-9])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)');
      return function (low) { return wb0.test(low); };
    }
    if (!alts) return function (low) { return low.indexOf(t) >= 0; };
    var wb = new RegExp('(^|[^a-z0-9])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)');
    return function (low) { return wb.test(low) || alts.some(function (a) { return low.indexOf(a) >= 0; }); };
  }
  function hlTerms(terms) { var out = []; terms.forEach(function (t) { out.push(t); (SYN[t] || ukForms(t)).forEach(function (a) { if (out.indexOf(a) < 0) out.push(a); }); }); return out; }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40); }
  function fmtDate(iso) {
    var d = new Date(iso + 'T00:00:00');
    return isNaN(d) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /* ---------- Settings ---------- */
  function applySettings() {
    var fs = store.get('fs', 16), th = store.get('theme', 'system');
    document.documentElement.style.setProperty('--fs', fs + 'px');
    if (th === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', th);
    document.querySelectorAll('#fsSeg button').forEach(function (b) { b.classList.toggle('on', +b.dataset.fs === fs); });
    document.querySelectorAll('#thSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.th === th); });
  }
  document.getElementById('fsSeg').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { store.set('fs', +b.dataset.fs); applySettings(); } });
  document.getElementById('thSeg').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { store.set('theme', b.dataset.th); applySettings(); } });
  var sheet = document.getElementById('sheetWrap');
  document.getElementById('setBtn').addEventListener('click', function () { sheet.hidden = false; });
  document.getElementById('sheetBg').addEventListener('click', function () { sheet.hidden = true; });
  backBtn.addEventListener('click', function () { if (history.length > 1) history.back(); else location.hash = ''; });
  applySettings();

  /* ---------- Content loading ---------- */
  // Evidence tags like [ADA R9.6] or [Label] become small chips. Markdown links [text](url) are left alone.
  function tagEvidence(md) {
    return md.replace(/\[([A-Z][^\]\n]{0,60})\](?!\()/g, function (m, inner) { return '<span class="ev">' + esc(inner) + '</span>'; });
  }

  // Tables with 3 or more columns become one card per row on phones (CSS), so no column hides off-screen.
  // Each cell carries its column name; columns about exceptions (renal, hepatic, avoid, stop/hold) are marked.
  var EXC_COL = /renal|hepatic|kidney|liver|do not use|contraindicat|avoid|stop|hold|caution|reduced dose|interaction|pregnan|elderly|adjust/i;
  function stackTable(t, w) {
    var ths = Array.prototype.map.call(t.querySelectorAll('thead th'), function (th) { return th.textContent.replace(/\s+/g, ' ').trim(); });
    if (ths.length < 3) return;
    t.classList.add('stack'); w.classList.add('stack');
    t.querySelectorAll('tbody tr').forEach(function (tr) {
      Array.prototype.forEach.call(tr.children, function (td, i) {
        var l = ths[i] || ''; if (l) td.setAttribute('data-label', l);
        if (i > 0 && EXC_COL.test(l) && td.textContent.trim() && !/^(ok|none|no change|—|-|n\/a)$/i.test(td.textContent.trim())) td.classList.add('exc');
      });
    });
  }

  function buildChapter(meta, md) {
    var html = marked.parse(tagEvidence(md), { gfm: true, breaks: false });
    var tmp = document.createElement('div');
    tmp.innerHTML = html;
    var sections = [];
    var cur = { n: '0', title: 'About this chapter', nodes: [] };
    Array.prototype.slice.call(tmp.childNodes).forEach(function (node) {
      if (node.nodeName === 'H2') {
        var t = node.textContent.trim();
        var m = t.match(/^(\d+)\.\s*(.*)$/);
        if (!m && cur.n === '0') { cur.nodes.push(node); return; }
        if (cur.nodes.length) sections.push(cur);
        cur = m ? { n: m[1], title: m[2], nodes: [] } : { n: 'x' + sections.length, title: t, nodes: [] };
      } else cur.nodes.push(node);
    });
    if (cur.nodes.length) sections.push(cur);

    sections.forEach(function (s) {
      var box = document.createElement('div');
      s.nodes.forEach(function (n) {
        if (n.nodeName === 'TABLE') { var w = document.createElement('div'); w.className = 'tbl'; stackTable(n, w); w.appendChild(n); box.appendChild(w); }
        else if (n.nodeName === 'H2') { var h = document.createElement('h3'); h.textContent = n.textContent; box.appendChild(h); }
        else box.appendChild(n);
      });
      s.subs = [];
      box.querySelectorAll('h3').forEach(function (h, i) {
        h.id = meta.id + '-s' + s.n + '-' + (i + 1);
        if (/emergency|red flag|transfer now/i.test(h.textContent)) h.classList.add('flag');
      });
      linkCalcs(box, meta.id);
      if (s.n === '4') tagDrugRows(box, meta.id);
      // Contraindication matrix legend words get a colour band.
      box.querySelectorAll('td').forEach(function (td) {
        var m = td.textContent.trim().match(/^(Preferred|Acceptable|Caution|Hold|Avoid)\b/);
        if (m) td.classList.add('rx', 'rx-' + m[1].toLowerCase());
      });
      // A paragraph that opens with a bold emergency label is shown in red.
      box.querySelectorAll('p').forEach(function (p) {
        var b = p.firstChild;
        if (b && b.nodeName === 'STRONG' && /emergency|same[- ]day hospital|transfer now/i.test(b.textContent)) p.classList.add('flag-p');
      });
      s.html = box.innerHTML;
      // Search chunks: the section intro, then each h3 with the content under it.
      var chunk = { id: null, title: s.title, text: '' };
      Array.prototype.slice.call(box.childNodes).forEach(function (n) {
        if (n.nodeName === 'H3') { s.subs.push(chunk); chunk = { id: n.id, title: n.textContent.replace(/\s*Calculate$/, ''), text: '' }; }
        else chunk.text += ' ' + (n.textContent || '');
      });
      s.subs.push(chunk);
      delete s.nodes;
    });
    chapters[meta.id] = { meta: meta, sections: sections };
    collectTools(meta, sections);

    sections.forEach(function (s) {
      s.subs.forEach(function (c) {
        var text = c.text.replace(/\s+/g, ' ').trim();
        if (!text && !c.id) return;
        index.push({ ch: meta.id, sec: s.n, secTitle: s.title, id: c.id, title: c.title, text: text, low: (c.title + ' ' + text).toLowerCase(), lowTitle: c.title.toLowerCase() });
      });
    });
  }


  /* ---------- Cross-chapter tools: drug dose index and red flags ---------- */
  var drugs = [];   // { name, low, ch }
  var flags = [];   // { ch, finding, action }
  var FLAG_RE = /emergency|immediately|transfer|same[- ]day|urgent|refer now|admit|sepsis|anaphylaxis|call 1122|\bED\b/i;
  // Medicine name from the first cell of a dose-table row, cleaned for the A–Z list. Returns '' for rows that are not one medicine.
  // Table rows that are not one medicine, and other spellings of the same medicine, for the Drug doses list.
  var DRUG_NOT = /^(why\b|precautions|limits|individuali[sz]e|specialist|patch|gum|lozenge|interactions|cirrhosis|suspected|decolonisation|cpap|glucose-lowering|antibiotics|biologics|smoking cessation|antihypertensives|systemic steroids)\b|\?$/i;
  var DRUG_ALIAS = { 'cephalexin': 'Cefalexin', 'tmp-smx': 'Co-trimoxazole', 'co-trimoxazole ds': 'Co-trimoxazole', 'penicillin v': 'Phenoxymethylpenicillin', 'co-amoxiclav': 'Amoxicillin-clavulanate',
    'nitrofurantoin plain': 'Nitrofurantoin', 'cholestyramine': 'Colestyramine', 'ispaghula husk': 'Ispaghula', 'inhaled corticosteroids': 'Inhaled corticosteroid', 'nsaids': 'NSAID', 'ppis': 'PPI',
    'anticoagulants': 'Anticoagulant', 'calcium and vitamin d': 'Calcium + vitamin D', 'gtn sublingual': 'GTN SL', 'tenofovir disoproxil': 'Tenofovir DF', 'tenofovir disoproxil fumarate': 'Tenofovir DF',
    'tenofovir alafenamide': 'Tenofovir AF', 'mycophenolate': 'Mycophenolate mofetil', 'lactulose syrup': 'Lactulose', 'beta-blockers': 'Beta-blocker', 'statins': 'Statin', 'benzodiazepines': 'Benzodiazepine',
    'doxycycline capsule': 'Doxycycline', 'tetracycline hydrochloride': 'Tetracycline', 'prednisone / prednisolone': 'Prednisolone', 'oral iron': 'Iron', 'mpff': 'Micronised purified flavonoid fraction' };
  function drugName(tr) {
    var table = tr.closest('table'), th = table && table.querySelector('th');
    if (!th || !/drug|medicine|generic|option|regimen|product|culprit|form|agent|nutrient/i.test(th.textContent)) return '';
    var td = tr.querySelector('td'); if (!td) return '';
    var st = td.querySelector('strong'), raw = st ? st.textContent : cellText(td);
    var name = raw.split(/\s\(|\s+\d|:|,|;/)[0].replace(/\*/g, '').replace(/\s*\/\s*/g, ' / ').replace(/\s+/g, ' ').trim();
    name = name.replace(/\s+(vial|ampoule)\b.*$/i, '');
    for (var k = 0; k < 3; k++) name = name.replace(/\s+(tablets?|tab|capsules?|cap|SC|IM|IV|PO|oral|injection|cream|ointment|IR|ER|XR|MR|SR|CR|LA|PR|or|and)$/i, '').replace(/\s*\/$/, '').trim();
    if (name.length < 3 || name.length > 40 || /^\d/.test(name)) return '';
    if (/^(none|other|any|all|step|patient|if|when|see|also)\b/i.test(name) || /\b(if|for|brand|brands|examples?|regimen|needed|month|week|day|allergy)\b/i.test(name)) return '';
    if (DRUG_NOT.test(name)) return '';
    name = name.replace(/^([A-Za-z][\w-]{3,}) [A-Z][a-z]{3,}$/, '$1');   // a brand name after the generic ("Aspirin Evoprin")
    name = name.charAt(0).toUpperCase() + name.slice(1);
    return DRUG_ALIAS[name.toLowerCase()] || name;
  }
  function tagDrugRows(box, chId) {
    box.querySelectorAll('table tbody tr').forEach(function (tr) {
      var n = drugName(tr); if (!n) return;
      var id = chId + '-d-' + slug(n), k = 2;
      while (box.querySelector('#' + id)) id = chId + '-d-' + slug(n) + '-' + (k++);
      tr.id = id; tr.setAttribute('data-drug', n);
    });
  }
  function cellText(td) { return td ? td.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function collectTools(meta, sections) {
    drugs = drugs.filter(function (d) { return d.ch !== meta.id; });
    flags = flags.filter(function (f) { return f.ch !== meta.id; });
    sections.forEach(function (s) {
      if (s.n !== '1' && s.n !== '4') return;   // only triage and dose sections feed these tools
      var box = document.createElement('div'); box.innerHTML = s.html;
      if (s.n === '4') {
        box.querySelectorAll('tr[data-drug]').forEach(function (tr) {
          var name = tr.getAttribute('data-drug');
          drugs.push({ name: name, low: name.toLowerCase(), ch: meta.id, row: tr.id });
        });
      }
      if (s.n === '1') collectFlags(meta, box);
    });
  }
  // Urgency tiers used on the Red flags screen. Emergency = transfer now; Same day = hospital or specialist today; Soon = within days.
  var TIER_SOON = /\(days\)|within (a few |\d+[–-]?\d* )?days|same[- ]week|this week|within \d+ weeks?|\bsoon\b/i;
  var TIER_EMERG = /emergency|transfer|immediately|ambulance|call 1122|resuscitat|\bICU\b|\bED\b|anaphylaxis|send immediately|critical care/i;
  var TIER_SAME = /same[- ]day|today|admit|hospital|urgent|sepsis|refer now/i;
  function tierOf(t) {
    if (/urgent \(days\)/i.test(t)) return 1;
    if (TIER_EMERG.test(t)) return 3;
    var a = t.search(TIER_SAME), b = t.search(TIER_SOON);
    return a < 0 && b < 0 ? 0 : b < 0 || (a >= 0 && a < b) ? 2 : 1;
  }
  var TIER_DEFAULT = { 3: 'Emergency transfer', 2: 'Same-day hospital or specialist review', 1: 'Refer soon' };
  // Text of a node without evidence chips and reference numbers.
  function plainText(n) { var c = n.cloneNode(true); c.querySelectorAll('.ev, sup').forEach(function (x) { x.remove(); }); return cellText(c); }
  var TIER_NAME = { 3: 'Emergency', 2: 'Same day', 1: 'Soon' };
  function cleanLabel(t) {
    return t.replace(/\s+/g, ' ').replace(/\[[^\]]*\]/g, '').replace(/\b(if|when) (any|one) of (these|the following)( (is|are) present)?/i, '').replace(/\s*(if there is|if any)\s*$/i, '')
      .replace(/[\s:.,]+$/, '').replace(/^\d+\s+/, '').trim();
  }
  // Red flags come from section 1: rows of triage tables, list items under an urgent heading or label, and urgent bold-labelled paragraphs.
  function collectFlags(meta, box) {
    var label = '', labelTier = 0, labelFresh = false, seen = {};
    function add(finding, action, tier) {
      finding = finding.replace(/\s+/g, ' ').replace(/\s*\[[^\]]*\]\s*$/, '').trim(); action = action.replace(/\s+/g, ' ').replace(/[.:]\s*$/, '').trim();
      if (action.length > 80 || !action) action = TIER_DEFAULT[tier];
      finding = finding.replace(/\s+([.,;:])/g, '$1'); if (/^[a-z][a-z]/.test(finding)) finding = finding.charAt(0).toUpperCase() + finding.slice(1);
      if (!finding || !tier || /^(treat|manage|stable|continue)\b[^.]{0,20}\b(opd|outpatient)/i.test(action) || /^any .*(above|listed)/i.test(finding)) return;
      var k = finding.toLowerCase(); if (seen[k]) return; seen[k] = 1;
      flags.push({ ch: meta.id, finding: finding, action: action, tier: tier });
    }
    function setLabel(t) { label = cleanLabel(t); labelTier = tierOf(t); labelFresh = true; }
    Array.prototype.slice.call(box.children).forEach(function (n) {
      var tag = n.nodeName;
      if (tag === 'H3' || tag === 'H4') { setLabel(n.textContent.replace(/\s*Calculate$/, '')); return; }
      if (tag === 'P') {
        var txt = plainText(n), st = n.firstElementChild;
        if (st && st.nodeName === 'STRONG' && n.firstChild === st) {
          var lab = plainText(st), rest = txt.slice(lab.length).replace(/^[\s:.–-]+/, '');
          if (!rest) { setLabel(lab); return; }
          if (tierOf(lab) && lab.length < 90) { add(rest, cleanLabel(lab), tierOf(lab)); labelFresh = false; return; }
        }
        if (/:\s*$/.test(txt) && txt.length < 220) { setLabel(txt); return; }
        if (labelTier && labelFresh) add(txt, label, labelTier);
        labelFresh = false; return;
      }
      if (tag === 'UL' || tag === 'OL') {
        if (labelTier) n.querySelectorAll(':scope > li').forEach(function (li) { var t = plainText(li); add(t, label, labelTier === 2 && /same[- ]week|within (a few )?days/i.test(t) ? 1 : labelTier); });
        labelFresh = false; return;
      }
      var table = tag === 'TABLE' ? n : n.querySelector && n.querySelector('table');
      if (!table) { labelFresh = false; return; }
      labelFresh = false;
      var ths = table.querySelectorAll('thead th'), h0 = ths[0] ? plainText(ths[0]) : '', hAll = plainText(table.querySelector('thead') || table);
      if (/dose|regimen|drug|component|medicine/i.test(hAll)) return;
      var headTier = tierOf(h0) && !/^(setting|level|urgency|priority)\b/i.test(h0) ? tierOf(h0) : 0;
      table.querySelectorAll('tbody tr').forEach(function (tr) {
        var tds = tr.querySelectorAll('td'); if (tds.length < 2) return;
        if (/^(setting|level|urgency|priority)\b/i.test(h0)) {
          var lvl = plainText(tds[0]), last = tds.length > 2 ? plainText(tds[tds.length - 1]) : '', t = tierOf(lvl + ' ' + last);
          add(plainText(tds[1]), lvl + (last ? ': ' + last : ''), t); return;
        }
        var fd = plainText(tds[0]), act = plainText(tds[tds.length - 1]), stg = tds[tds.length - 1].querySelector('strong');
        if (fd.length < 14 || /^[\d≥≤<>]/.test(fd)) fd = (label ? label.replace(/\s*\(.*\)\s*$/, '') + ' ' : '') + fd;
        if (headTier) { add(fd, cleanLabel(h0) + ': ' + act, Math.max(headTier, tierOf(act))); return; }
        var t2 = tierOf(act); if (!t2) return;
        add(fd, stg && stg.textContent.length > 6 ? stg.textContent : act, t2);
      });
    });
  }

  function load() {
    // Secure build: secure/auth.js signs the user in and hands over chapters only after approval.
    var src = window.OPDAuth ? window.OPDAuth.load() :
      fetch('content/chapters.json').then(function (r) { return r.json(); }).then(function (b) {
        var md = {};
        return Promise.all(b.chapters.map(function (c) {
          return fetch('content/' + c.file).then(function (r) { return r.text(); }).then(function (t) { md[c.id] = t; });
        })).then(function () { return { book: b, md: md }; });
      });
    return src.then(function (res) {
      book = res.book; chapters = {}; index = []; drugs = []; flags = []; calcRankCache = {}; chText = {}; vocab = null; metas = {}; ready = false;
      document.getElementById('aboutText').textContent = book.chapters.length + ' chapters for adult patients (18 years and over).';
      book.chapters = book.chapters.filter(function (c) { return res.md[c.id] != null; });
      book.chapters.forEach(function (c) { metas[c.id] = c; });
      mdPending = res.md;
      migrateStore();
      // Build what the first screen needs now; the rest is built in small steps so the app opens quickly.
      var first = (location.hash.match(/^#([a-z0-9]+)/) || [])[1], last = store.get('last', null);
      [first, last && last.id].forEach(function (id) { if (id) ensureChapter(movedId(id)); });
      setTimeout(buildRest, 0);
    });
  }
  var metas = {}, mdPending = {}, ready = false;
  function ensureChapter(id) {
    if (!chapters[id] && metas[id] && mdPending[id] != null) { buildChapter(metas[id], mdPending[id]); delete mdPending[id]; }
    return chapters[id];
  }
  function buildRest() {
    var t0 = Date.now(), list = book.chapters;
    for (var i = 0; i < list.length; i++) {
      if (chapters[list[i].id]) continue;
      ensureChapter(list[i].id);
      if (Date.now() - t0 > 40) { setTimeout(buildRest, 0); return; }
    }
    ready = true; vocab = null;
    // Order the cross-chapter lists as in the book, then refresh screens that show them.
    var pos = {}; list.forEach(function (c, i) { pos[c.id] = i; });
    index.sort(function (a, b) { return pos[a.ch] - pos[b.ch]; });
    drugs.sort(function (a, b) { return pos[a.ch] - pos[b.ch]; });
    flags.sort(function (a, b) { return pos[a.ch] - pos[b.ch]; });
    var h = location.hash.replace(/^#/, '');
    if (!h) { var y = window.scrollY; route(); window.scrollTo(0, y); }
    else if (h === 'drugs' || h === 'redflags' || h === 'saved') route();
    else if (h === 'search') { var q = document.getElementById('q'); if (q) q.dispatchEvent(new Event('input')); }
  }
  function notReady() { return '<p class="loading">Loading all chapters…</p>'; }

  function setBar(title, sub, showBack) {
    barTitle.innerHTML = (title === 'MEDHELP' ? '<span class="brand"><b>MED</b><i>HELP</i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg></span>' : esc(title)) + (sub ? '<span class="sub">' + esc(sub) + '</span>' : '');
    backBtn.hidden = !showBack;
  }
  function setTab(t) { document.querySelectorAll('.tab').forEach(function (a) { a.classList.toggle('on', a.dataset.tab === t); }); }

  function chapterRow(c, sub) {
    return '<a class="ch-row" href="#' + c.id + '"><span class="ch-code">' + esc(c.short) + '</span><span class="ch-meta"><span class="ch-title">' + esc(c.title) +
      '</span>' + (sub ? '<span class="ch-sub">' + esc(sub) + '</span>' : '') + '</span>' + ICON_CHEV + '</a>';
  }
  function searchField(id, ph) {
    return '<div class="searchbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>' +
      '<input id="' + id + '" type="search" placeholder="' + ph + '" autocomplete="off" enterkeyhint="search"></div>';
  }

  function renderHome() {
    setBar('MEDHELP', 'Adult OPD guide for medical officers', false); setTab('home');
    document.body.classList.add('is-home');
    var last = store.get('last', null), recent = store.get('recent', []).filter(function (id) { return metas[id]; });
    var drugN = {}; drugs.forEach(function (d) { drugN[d.low] = 1; });
    var h = '<section class="hero"><h2>What do you need?</h2>' + searchField('homeSearch', 'Search a drug, dose, symptom…') + '</section>';
    h += '<div class="tools">' +
      '<a class="tool t-flag" href="#redflags">' + tIcon('flags') + '<b>Red flags</b><span>' + (ready ? flags.length + ' danger signs' : 'Loading…') + '</span></a>' +
      '<a class="tool" href="#drugs">' + tIcon('drugs') + '<b>Drug doses</b><span>' + (ready ? 'A–Z · ' + Object.keys(drugN).length + ' medicines' : 'Loading…') + '</span></a>' +
      (MC ? '<a class="tool t-calc" href="#calc">' + tIcon('calc') + '<b>Calculators</b><span>' + MC.list.length + ' scores and formulas: CHA₂DS₂-VA, CURB-65, eGFR, Wells…</span></a>' : '') + '</div>';
    if (last && ensureChapter(last.id)) {
      var lc = chapters[last.id], ls = lc.sections.filter(function (x) { return x.n === last.sec; })[0];
      h += '<a class="resume" href="#' + last.id + (last.sec ? '-s' + last.sec : '') + '"><span class="resume-k">Continue reading</span><span class="resume-t">' + esc(lc.meta.title) + '</span>' +
        (ls ? '<span class="resume-s">' + esc(ls.title) + '</span>' : '') + ICON_CHEV + '</a>';
    }
    if (recent.length > 1) {
      h += '<div class="eyebrow">Recently opened</div><div class="recent">' + recent.slice(0, 6).map(function (id) {
        return '<a class="chip" href="#' + id + '">' + esc(metas[id].title) + '</a>'; }).join('') + '</div>';
    }
    var com = commonIds();
    if (com.length) h += '<div class="eyebrow">Common in OPD</div><div class="recent wrap common">' + com.slice(0, 12).map(function (id) {
      return '<a class="chip" href="#' + id + '">' + esc(metas[id].title) + '</a>'; }).join('') +
      (com.length > 12 ? '<a class="chip chip-all" href="#chapters">All common conditions</a>' : '') + '</div>';
    h += '<div class="eyebrow">Body systems <a class="eb-link" href="#chapters">All ' + book.chapters.length + ' chapters</a></div><div class="systems">';
    book.groups.forEach(function (g) {
      var n = book.chapters.filter(function (c) { return c.group === g.id; }).length; if (!n) return;
      h += '<a class="sys sys-' + esc(g.id) + '" href="#chapters:' + esc(g.id) + '">' + gIcon(g.id) + '<b>' + esc(g.title) + '</b><span>' + n + ' chapter' + (n > 1 ? 's' : '') + '</span></a>';
    });
    h += '</div>';
    view.innerHTML = h;
    var inp = document.getElementById('homeSearch');
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && inp.value.trim()) { lastQuery = inp.value.trim(); location.hash = 'search'; } });
    inp.addEventListener('focus', function () { lastQuery = inp.value; location.hash = 'search'; });
    window.scrollTo(0, 0);
  }

  function renderChapters(groupId) {
    setBar('Chapters', book.chapters.length + ' conditions', false); setTab('chapters');
    var g0 = groupId && book.groups.some(function (g) { return g.id === groupId; }) ? groupId : 'all';
    var h = '<nav class="chips filt" id="filt"><button class="chip' + (g0 === 'all' ? ' on' : '') + '" data-g="all">All</button>' +
      book.groups.filter(function (g) { return book.chapters.some(function (c) { return c.group === g.id; }); }).map(function (g) {
        return '<button class="chip' + (g0 === g.id ? ' on' : '') + '" data-g="' + esc(g.id) + '">' + esc(g.title) + '</button>'; }).join('') + '</nav><div id="chList"></div>';
    view.innerHTML = h;
    var com = commonIds();
    function rank(a, b) {
      var ia = com.indexOf(a.id), ib = com.indexOf(b.id);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      return book.chapters.indexOf(a) - book.chapters.indexOf(b);
    }
    function draw(gid) {
      var out = '';
      if (gid === 'all' && com.length) out += '<div class="eyebrow">Common in OPD</div><div class="ch-list">' + com.map(function (id) { var c = metas[id]; return chapterRow(c, groupTitle(c.group)); }).join('') + '</div>';
      book.groups.forEach(function (g) {
        if (gid !== 'all' && g.id !== gid) return;
        var list = book.chapters.filter(function (c) { return c.group === g.id; }).sort(rank);
        if (!list.length) return;
        out += '<div class="eyebrow eb-icon">' + gIcon(g.id) + esc(g.title) + '</div><div class="ch-list">' + list.map(function (c) { return chapterRow(c, com.indexOf(c.id) >= 0 ? 'Common in OPD' : ''); }).join('') + '</div>';
      });
      document.getElementById('chList').innerHTML = out;
    }
    draw(g0);
    document.getElementById('filt').addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      document.querySelectorAll('#filt .chip').forEach(function (c) { c.classList.toggle('on', c === b); });
      history.replaceState(null, '', '#chapters' + (b.dataset.g === 'all' ? '' : ':' + b.dataset.g)); draw(b.dataset.g);
    });
    window.scrollTo(0, 0);
  }

  function renderDrugs() {
    setBar('Drug doses A–Z', 'From each chapter’s dose table', true); setTab('home');
    if (!ready) { view.innerHTML = notReady(); return; }
    var by = {};
    drugs.forEach(function (d) { (by[d.low] = by[d.low] || { name: d.name, chs: [] }); if (by[d.low].chs.indexOf(d.ch) < 0) by[d.low].chs.push(d.ch); });
    var keys = Object.keys(by).sort();
    view.innerHTML = searchField('dq', 'Filter medicines…') + '<p class="tool-note">Tap a medicine to open the dose table in that chapter.</p><div id="dl"></div>';
    function draw(q) {
      q = (q || '').toLowerCase().trim(); var cur = '', out = '';
      keys.filter(function (k) { return !q || k.indexOf(q) >= 0; }).forEach(function (k) {
        var L = k.charAt(0).toUpperCase(); if (!/[A-Z]/.test(L)) L = '#';
        if (L !== cur) { if (cur) out += '</div>'; out += '<div class="az">' + L + '</div><div class="ch-list">'; cur = L; }
        out += '<div class="drug"><span class="drug-n">' + esc(by[k].name) + '</span><span class="drug-c">' + by[k].chs.map(function (id) {
          var row = drugs.filter(function (d) { return d.low === k && d.ch === id; })[0];
          return '<a class="chip" href="#' + id + '-s4" data-row="' + esc(row ? row.row : '') + '" data-drug="' + esc(by[k].name) + '">' + esc(metas[id].short) + '</a>'; }).join('') + '</span></div>';
      });
      document.getElementById('dl').innerHTML = cur ? out + '</div>' : '<p class="empty">No medicine matches “' + esc(q) + '”.</p>';
    }
    var inp = document.getElementById('dq'); inp.addEventListener('input', function () { draw(inp.value); }); draw('');
    document.getElementById('dl').addEventListener('click', function (e) {
      var a = e.target.closest('a[data-row]'); if (!a || !a.dataset.row) return;
      e.preventDefault(); pending = { anchor: a.dataset.row, terms: [], row: true }; location.hash = a.getAttribute('href').slice(1);
    });
    window.scrollTo(0, 0);
  }

  function renderFlags() {
    setBar('Red flags', 'Danger signs from each chapter’s triage section', true); setTab('home');
    if (!ready) { view.innerHTML = notReady(); return; }
    var com = commonIds(), g0 = 'all';
    var order = book.chapters.slice().sort(function (a, b) {
      var ia = com.indexOf(a.id), ib = com.indexOf(b.id);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      return a.title.localeCompare(b.title);
    });
    var h = searchField('fq', 'Filter: chest pain, fever, pregnancy…') +
      '<nav class="chips filt" id="ffilt"><button class="chip on" data-g="all">All</button>' + book.groups.filter(function (g) {
        return book.chapters.some(function (c) { return c.group === g.id && flags.some(function (f) { return f.ch === c.id; }); }); }).map(function (g) {
        return '<button class="chip" data-g="' + esc(g.id) + '">' + esc(g.title) + '</button>'; }).join('') + '</nav>' +
      '<p class="tool-note flag-note"><span class="tier t3">Emergency</span> transfer now. <span class="tier t2">Same day</span> hospital or specialist today. <span class="tier t1">Soon</span> within days. Tap a condition for its full triage section.</p><div id="fl"></div>';
    view.innerHTML = h;
    function draw() {
      var q = document.getElementById('fq').value.toLowerCase().trim(), terms = q.split(/\s+/).filter(Boolean), out = '', n = 0;
      var ms = terms.map(matcher);
      order.forEach(function (c) {
        if (g0 !== 'all' && c.group !== g0) return;
        var head = (c.title + ' ' + c.short).toLowerCase();
        var list = flags.filter(function (f) {
          if (f.ch !== c.id) return false;
          var low = head + ' ' + (f.finding + ' ' + f.action).toLowerCase();
          return ms.every(function (m) { return m(low); });
        });
        if (!list.length) return; n += list.length;
        list = list.slice().sort(function (a, b) { return b.tier - a.tier; });
        out += '<section class="rf"><a class="rf-h" href="#' + c.id + '-s1"><span class="ch-code">' + esc(c.short) + '</span><b>' + esc(c.title) + '</b>' + ICON_CHEV + '</a><ul>' +
          list.map(function (f) { return '<li><span class="rf-f">' + esc(f.finding) + '</span><span class="rf-a"><span class="tier t' + f.tier + '">' + TIER_NAME[f.tier] + '</span>' + esc(f.action) + '</span></li>'; }).join('') +
          '<li class="rf-more"><a href="#' + c.id + '-s1">Full triage section</a></li></ul></section>';
      });
      document.getElementById('fl').innerHTML = out || '<p class="empty">No red flag matches “' + esc(q) + '”.</p>';
    }
    document.getElementById('fq').addEventListener('input', draw);
    document.getElementById('ffilt').addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return; g0 = b.dataset.g;
      document.querySelectorAll('#ffilt .chip').forEach(function (c) { c.classList.toggle('on', c === b); }); draw();
    });
    draw(); window.scrollTo(0, 0);
  }

  /* ---------- Report a problem (sign-in build only: reports go to the editor's Admin tab) ---------- */
  function canReport() { return !!(window.OPDAuth && window.OPDAuth.report); }
  function openReport(meta, sec) {
    var old = document.getElementById('repBox'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'repBox'; d.className = 'rep-wrap';
    d.innerHTML = '<div class="rep-bg"></div><form class="rep-card"><h3>Report a problem</h3><p class="rep-where">' + esc(meta.title) + ' · ' + esc(sec.n) + ' ' + esc(sec.title) + '</p>' +
      '<label>What is wrong or unclear? Quote the line if you can, and give your source if a dose or recommendation is out of date.<textarea id="repText" rows="5" maxlength="1500" required></textarea></label>' +
      '<p class="rep-warn">Do not include patient names, phone numbers, CNIC or other identifiers.</p>' +
      '<p class="rep-msg" id="repMsg" role="status"></p><div class="rep-act"><button type="button" class="btn" id="repCancel">Cancel</button><button class="btn btn-main" id="repSend">Send to editor</button></div></form>';
    document.body.appendChild(d);
    var ta = document.getElementById('repText'), msg = document.getElementById('repMsg');
    function close() { d.remove(); }
    d.querySelector('.rep-bg').onclick = close; document.getElementById('repCancel').onclick = close;
    d.querySelector('form').onsubmit = function (e) {
      e.preventDefault();
      var t = ta.value.trim(); if (t.length < 5) { msg.textContent = 'Please describe the problem.'; return; }
      var btn = document.getElementById('repSend'); btn.disabled = true; msg.textContent = 'Sending…';
      window.OPDAuth.report({ ch: meta.id, chTitle: meta.title, sec: sec.n, secTitle: sec.title, version: meta.version || '', text: t }).then(function () {
        msg.textContent = 'Sent. Thank you, the editor will review it.'; setTimeout(close, 1400);
      }, function (err) { btn.disabled = false; msg.textContent = 'Could not send: ' + (err && err.message || err) + '. Try again when online.'; });
    };
    setTimeout(function () { ta.focus(); }, 50);
  }

  function renderChapter(id, secN, anchor, terms) {
    var ch = ensureChapter(id); if (!ch) return renderHome();
    var rec = store.get('recent', []).filter(function (x) { return x !== id; }); rec.unshift(id); store.set('recent', rec.slice(0, 8));
    store.set('last', { id: id, sec: secN || null });
    var m = ch.meta, labels = book.sectionLabels || {};
    setBar(m.title, groupTitle(m.group), true); setTab('home');
    var saved = store.get('saved', []);
    var h = '<div class="ch-head"><h2>' + esc(m.title) + '</h2>';
    var cl = calcsFor(id), CMAX = 4;
    if (cl.length) h += '<div class="ch-calcs"><span class="ch-calcs-k">' + tIcon('calc') + 'Calculators</span>' + cl.map(function (c, i) {
      return '<a class="chip' + (i >= CMAX ? ' more-c' : '') + '" href="#calc/' + c.id + '"' + (i >= CMAX ? ' hidden' : '') + '>' + esc(c.short) + '</a>'; }).join('') +
      (cl.length > CMAX ? '<button type="button" class="chip chip-more" id="calcMore">+' + (cl.length - CMAX) + ' more</button>' : '') + '</div>';
    h += '</div><nav class="chips" id="chips">';
    ch.sections.forEach(function (s) {
      if (!/^\d+$/.test(s.n) || s.n === '0') return;
      h += '<button class="chip" data-sec="' + s.n + '"><span class="n">' + s.n + '</span>' + esc(labels[s.n] || s.title) + '</button>';
    });
    h += '</nav>';
    ch.sections.forEach(function (s) {
      var key = id + ':' + s.n, on = saved.indexOf(key) >= 0;
      var open = (secN ? s.n === secN : s.n === '1');
      h += '<details class="sec" id="' + id + '-s' + s.n + '"' + (open ? ' open' : '') + '><summary><span class="sec-n">' + (/^\d+$/.test(s.n) && s.n !== '0' ? s.n : 'i') + '</span>' +
        '<span class="sec-t">' + esc(s.title) + '</span><button class="star' + (on ? ' on' : '') + '" data-key="' + key + '" aria-label="' + (on ? 'Remove from saved' : 'Save section') + '">' + (on ? ICON_STAR_ON : ICON_STAR) + '</button>' + ICON_TW + '</summary>' +
        '<div class="sec-body prose">' + s.html + (canReport() ? '<button type="button" class="rep" data-sec="' + esc(s.n) + '">Report a problem with this section</button>' : '') + '</div></details>';
    });
    var order = book.chapters, at = order.map(function (c) { return c.id; }).indexOf(id), prev = order[at - 1], next = order[at + 1];
    h += '<nav class="pn">' + (prev ? '<a href="#' + prev.id + '"><span>Previous</span>' + esc(prev.title) + '</a>' : '<span></span>') +
      (next ? '<a class="nx" href="#' + next.id + '"><span>Next</span>' + esc(next.title) + '</a>' : '<span></span>') + '</nav>';
    view.innerHTML = h;
    var cm = document.getElementById('calcMore');
    if (cm) cm.addEventListener('click', function () { view.querySelectorAll('.ch-calcs .more-c').forEach(function (a) { a.hidden = false; }); cm.remove(); });

    view.querySelectorAll('.rep').forEach(function (b) {
      b.addEventListener('click', function () { var s2 = ch.sections.filter(function (x) { return x.n === b.dataset.sec; })[0]; openReport(m, s2); });
    });
    view.querySelector('#chips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      var d = document.getElementById(id + '-s' + b.dataset.sec); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    view.querySelectorAll('.star').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var list = store.get('saved', []), k = b.dataset.key, i = list.indexOf(k);
        if (i >= 0) list.splice(i, 1); else list.push(k);
        store.set('saved', list);
        var on = i < 0; b.classList.toggle('on', on); b.innerHTML = on ? ICON_STAR_ON : ICON_STAR; b.setAttribute('aria-label', on ? 'Remove from saved' : 'Save section');
      });
    });
    // Highlight the chip of the section on screen.
    var chips = view.querySelectorAll('.chip');
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (ents) {
        ents.forEach(function (en) {
          if (!en.isIntersecting) return;
          var n = en.target.id.split('-s').pop(); store.set('last', { id: id, sec: n });
          chips.forEach(function (c) { var on = c.dataset.sec === n; c.classList.toggle('on', on); if (on) c.scrollIntoView({ block: 'nearest', inline: 'center' }); });
        });
      }, { rootMargin: '-130px 0px -60% 0px' });
      view.querySelectorAll('.sec').forEach(function (s) { io.observe(s); });
    }

    if (terms && terms.length) highlight(document.getElementById(id + '-s' + secN), terms);
    var target = anchor ? document.getElementById(anchor) : (secN ? document.getElementById(id + '-s' + secN) : null);
    if (target && target.nodeName === 'TR') target.classList.add('hit');
    if (target) setTimeout(function () { target.scrollIntoView({ block: target.nodeName === 'TR' ? 'center' : 'start' }); }, 30);
    else window.scrollTo(0, 0);
  }

  function highlight(root, terms) {
    if (!root) return;
    var re = new RegExp('(' + terms.map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'gi');
    var walker = document.createTreeWalker(root.querySelector('.sec-body') || root, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (n) {
      if (!re.test(n.nodeValue)) return; re.lastIndex = 0;
      var span = document.createElement('span'); span.innerHTML = esc(n.nodeValue).replace(re, '<mark>$1</mark>');
      n.parentNode.replaceChild(span, n);
    });
  }

  // How well a chapter as a whole fits the query: title, short name and keywords.
  // A chapter fits when at least one word names it (title, short name, keywords) and every other word appears somewhere in it.
  var chText = {};
  function chapterText(id) {
    if (!chText[id]) chText[id] = index.filter(function (e) { return e.ch === id; }).map(function (e) { return e.low; }).join(' ');
    return chText[id];
  }
  function chapterFit(meta, terms, ms) {
    var title = (meta.title + ' ' + meta.short).toLowerCase(), kw = (meta.keywords || []).join(' | ').toLowerCase(), fit = 0, named = false;
    for (var i = 0; i < terms.length; i++) {
      if (ms[i](title)) { fit += 3; named = true; }
      else if (ms[i](kw)) { fit += 2; named = true; }
      else if (!ms[i](chapterText(meta.id))) return 0;
    }
    return named ? fit : 0;
  }
  function search(q) {
    var terms = q.toLowerCase().replace(/[?,]/g, ' ').split(/\s+/).filter(function (t) { return t.length > 1; });
    if (!terms.length) return { terms: [], hits: [], chs: [], hl: [] };
    var ms = terms.map(matcher), fits = {}, hits = [];
    book.chapters.forEach(function (c) { var f = chapterFit(c, terms, ms); if (f) fits[c.id] = f; });
    index.forEach(function (e) {
      var fit = fits[e.ch] || 0;
      if (!ms.every(function (m) { return m(e.low); }) && !(fit && e.sec === '1' && !e.id)) return;
      var score = fit * 3;
      terms.forEach(function (t, i) { if (ms[i](e.lowTitle)) score += 5; score += Math.min(5, e.low.split(t).length - 1); });
      if (fit && e.sec === '1') score += 4;
      hits.push({ e: e, score: score });
    });
    hits.sort(function (a, b) { return b.score - a.score; });
    var chs = Object.keys(fits).sort(function (a, b) {
      var ca = commonIds().indexOf(a) >= 0 ? 1 : 0, cb = commonIds().indexOf(b) >= 0 ? 1 : 0;
      return fits[b] - fits[a] || cb - ca; }).slice(0, 5);
    return { terms: terms, hits: hits.slice(0, 60), chs: chs, hl: hlTerms(terms) };
  }

  function snippet(text, terms) {
    var low = text.toLowerCase(), at = -1;
    terms.forEach(function (t) { var i = low.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; });
    var start = Math.max(0, at - 60), s = (start ? '…' : '') + text.slice(start, start + 180) + (start + 180 < text.length ? '…' : '');
    var re = new RegExp('(' + terms.map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'gi');
    return esc(s).replace(re, '<mark>$1</mark>');
  }

  /* ---------- Spelling suggestions for searches that find nothing ---------- */
  var vocab = null;   // word -> weight (chapter titles, keywords and drug names weigh most)
  function buildVocab() {
    vocab = {};
    function add(w, n) { w = w.toLowerCase(); if (w.length < 4 || !/^[a-z][a-z0-9-]+$/.test(w)) return; vocab[w] = (vocab[w] || 0) + n; }
    book.chapters.forEach(function (c) { (c.title + ' ' + (c.keywords || []).join(' ')).split(/[^A-Za-z0-9-]+/).forEach(function (w) { add(w, 50); }); });
    drugs.forEach(function (d) { d.name.split(/[^A-Za-z0-9-]+/).forEach(function (w) { add(w, 20); }); });
    index.forEach(function (e) { e.lowTitle.split(/[^a-z0-9-]+/).forEach(function (w) { add(w, 3); }); e.low.split(/[^a-z0-9-]+/).forEach(function (w) { if (w.length >= 5) add(w, 1); }); });
  }
  // Damerau–Levenshtein distance, giving up once it passes max.
  function editDist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) {
      var best = 99;
      for (j = 1; j <= b.length; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        if (d[i][j] < best) best = d[i][j];
      }
      if (best > max) return max + 1;
    }
    return d[a.length][b.length];
  }
  function suggestWord(t) {
    if (t.length < 4 || vocab[t]) return null;
    var max = t.length >= 8 ? 2 : 1, best = null, bd = max + 1, bw = 0;
    Object.keys(vocab).forEach(function (w) {
      var dd = editDist(t, w, max); if (dd > max) return;
      if (dd < bd || (dd === bd && vocab[w] > bw)) { best = w; bd = dd; bw = vocab[w]; }
    });
    return best;
  }
  function correctQuery(q) {
    if (!vocab) buildVocab();
    var words = q.toLowerCase().replace(/[?,]/g, ' ').split(/\s+/).filter(Boolean), changed = false;
    var out = words.map(function (w) {
      if (index.some(function (e) { return e.low.indexOf(w) >= 0; })) return w;
      var s2 = suggestWord(w); if (s2) { changed = true; return s2; } return w;
    });
    return changed ? out.join(' ') : null;
  }

  function renderSearch() {
    setBar('Search', 'All chapters', false); setTab('search');
    view.innerHTML = '<div class="searchbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>' +
      '<input id="q" type="search" placeholder="Search drugs, doses, red flags…" autocomplete="off"></div><div class="results" id="res"></div>';
    var inp = document.getElementById('q'), res = document.getElementById('res');
    var shownQ = '';
    function resultsHtml(q) {
      var r = search(q);
      if (!r.terms.length) return '';
      var cms = r.terms.map(matcher);
      var ch = MC ? MC.list.filter(function (c) { var hay = (c.name + ' ' + c.short + ' ' + c.about).toLowerCase(); return r.terms.length && cms.every(function (m) { return m(hay); }); }).slice(0, 4) : [];
      var chHtml = r.chs.length ? '<div class="ch-list res-chs">' + r.chs.map(function (id) { var m = metas[id]; return chapterRow(m, groupTitle(m.group)); }).join('') + '</div>' : '';
      var dts = r.terms.filter(function (t) { return t.length >= 4; }), dHit = {}, com = commonIds();
      // Dose rows: the chapter that the search names, then common chapters, first.
      var drugHtml = drugs.filter(function (d) {
        if (dHit[d.low + d.ch] || !dts.some(function (t) { return d.low.indexOf(t) === 0; })) return false; dHit[d.low + d.ch] = 1; return true; })
        .sort(function (a, b) {
          var fa = r.chs.indexOf(a.ch), fb = r.chs.indexOf(b.ch), ca = com.indexOf(a.ch), cb = com.indexOf(b.ch);
          return (fa < 0 ? 99 : fa) - (fb < 0 ? 99 : fb) || (ca < 0 ? 999 : ca) - (cb < 0 ? 999 : cb) || a.name.length - b.name.length; })
        .slice(0, 4).map(function (d) {
        return '<a class="res res-drug" href="#' + d.ch + '-s4" data-anchor="' + esc(d.row) + '" data-row="1"><div class="res-path">Dose · ' + esc(metas[d.ch].title) + '</div><div class="res-h">' + esc(d.name) + '</div></a>'; }).join('');
      var calcHtml = ch.map(function (c) { return '<a class="res res-calc" href="#calc/' + c.id + '"><div class="res-path">Calculator</div><div class="res-h">' + esc(c.name) + '</div><div class="res-snip">' + esc(c.about) + '</div></a>'; }).join('');
      var top = chHtml + drugHtml + calcHtml;
      return top + r.hits.map(function (h) {
        var e = h.e, m = metas[e.ch], labels = book.sectionLabels || {};
        var path = m.title + (/^\d+$/.test(e.sec) && e.sec !== '0' ? ' · ' + e.sec + ' ' + (labels[e.sec] || e.secTitle) : ' · About');
        return '<a class="res" href="#' + e.ch + '-s' + e.sec + '" data-anchor="' + (e.id || '') + '"><div class="res-path">' + esc(path) + '</div>' +
          '<div class="res-h">' + esc(e.title) + '</div><div class="res-snip">' + snippet(e.text, r.hl) + '</div></a>';
      }).join('');
    }
    function commonChips() {
      return '<div class="hint-row">' + commonIds().slice(0, 10).map(function (id) { return '<a class="chip" href="#' + id + '">' + esc(metas[id].title) + '</a>'; }).join('') + '</div>';
    }
    function run() {
      lastQuery = inp.value; shownQ = inp.value;
      if (!inp.value.trim()) {
        res.innerHTML = '<div class="hint-row">' + ['metformin', 'eGFR', 'emergency', 'Ramadan', 'potassium', 'amlodipine', 'pregnancy'].map(function (w) { return '<button class="chip" data-w="' + w + '">' + w + '</button>'; }).join('') + '</div>';
        return;
      }
      var html = resultsHtml(inp.value);
      if (!ready) { res.innerHTML = notReady() + html; return; }
      if (html) { res.innerHTML = html; return; }
      // Nothing matched: try the nearest spelling of each word.
      var fixed = correctQuery(inp.value);
      if (fixed && (html = resultsHtml(fixed))) {
        shownQ = fixed;
        res.innerHTML = '<p class="didyou">Showing results for <b>' + esc(fixed) + '</b>. No match for “' + esc(inp.value) + '”.</p>' + html;
        return;
      }
      res.innerHTML = '<p class="empty">Nothing found for “' + esc(inp.value) + '”. Try a generic drug name, a symptom or a shorter word, or open a common condition:</p>' + commonChips();
    }
    inp.value = lastQuery; inp.addEventListener('input', run); run();
    res.addEventListener('click', function (e) {
      var w = e.target.closest('[data-w]'); if (w) { inp.value = w.dataset.w; run(); return; }
      var a = e.target.closest('.res'); if (!a || a.classList.contains('res-calc')) return;
      e.preventDefault();
      pending = { anchor: a.dataset.anchor || null, terms: a.dataset.row ? [] : search(shownQ).hl };
      location.hash = a.getAttribute('href').slice(1);
    });
    setTimeout(function () { inp.focus(); }, 50);
  }

  function renderSaved() {
    setBar('Saved', 'Sections you bookmarked', false); setTab('saved');
    var list = store.get('saved', []).filter(function (k) { var p = k.split(':'); return ensureChapter(p[0]); });
    if (!list.length) { view.innerHTML = '<p class="empty">No saved sections yet. Tap the bookmark on any section heading to keep it here.</p>'; return; }
    var labels = book.sectionLabels || {};
    view.innerHTML = '<div class="results">' + list.map(function (k) {
      var p = k.split(':'), ch = chapters[p[0]], s = ch.sections.filter(function (x) { return x.n === p[1]; })[0];
      if (!s) return '';
      return '<a class="res" href="#' + p[0] + '-s' + p[1] + '"><div class="res-path">' + esc(ch.meta.title) + (labels[p[1]] ? ' · ' + esc(labels[p[1]]) : '') + '</div><div class="res-h">' + esc(s.title) + '</div></a>';
    }).join('') + '</div>';
  }


  /* ---------- Calculators (logic in calc.js; this is the screen) ---------- */
  var MC = window.MEDCALC || null;
  var calcVals = {};   // calc id -> { field id: canonical value }
  var CALC_ICON = '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8 7h8M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 15h.01M12 15h.01M15.5 15h.01M8.5 18h.01M12 18h3.5"/>';
  TOOL_ICON.calc = CALC_ICON;
  // Score names that link from chapter text to their calculator (only in chapters the calculator lists).
  var CALC_LINKS = [
    [/CHA₂DS₂-VA(?!Sc)|CHA2DS2-VA(?!Sc)/, 'chadsva'], [/HAS-BLED/, 'hasbled'], [/CURB-65|CRB-65/, 'curb65'], [/two-level Wells|Two-level DVT Wells score|Wells score/, 'wellsdvt'],
    [/\bPERC\b/, 'perc'], [/\bsPESI\b/, 'spesi'], [/Child[–-]Pugh/, 'childpugh'], [/MELD-Na|\bMELD\b/, 'meld'], [/FIB-4/, 'fib4'], [/\bAPRI\b/, 'apri'],
    [/PHQ-9/, 'phq9'], [/GAD-7/, 'gad7'], [/STOP-BANG|STOP-Bang/, 'stopbang'], [/Epworth Sleepiness Scale|Epworth scale/, 'epworth'], [/Insomnia Severity Index/, 'isi'],
    [/ABCD²|ABCD2/, 'abcd2'], [/NIHSS/, 'nihss'], [/\bGCS\b/, 'gcs'], [/\bCDAI\b/, 'cdai'], [/DAS28/, 'das28'], [/2010 ACR\/EULAR classification/, 'acreular'],
    [/\bIPSS\b/, 'ipss'], [/\bDN4\b/, 'dn4'], [/STarT Back/, 'startback'], [/\bPOEM\b/, 'poem'], [/\bUAS7\b/, 'uas7'], [/Urticaria Control Test|\bUCT\b/, 'uct'],
    [/Truelove[–-]Witts/, 'truelove'], [/\bKFRE\b/, 'kfre'], [/Cockcroft[–-]Gault/, 'crcl'], [/CKD-EPI/, 'egfr'], [/PREVENT/, 'prevent'], [/mMRC/, 'goldabe'],
    [/\bFRAX\b/, 'fraxgc'], [/waist-to-height ratio|Waist-to-height ratio/, 'bmi'], [/Hb electrophoresis/, 'mentzer'],
    [/partial Mayo|Mayo score/, 'pmayo'], [/Ganzoni/, 'ganzoni'], [/\bAUDIT(-C)?\b/, 'audit'], [/NEWS2/, 'news2'], [/qSOFA/, 'qsofa'], [/Blatchford/, 'gbs'], [/Rockall/, 'rockall'],
    [/Harvey[–-]Bradshaw/, 'hbi'], [/Burch[–-]Wartofsky/, 'bws'], [/FINDRISC/, 'findrisc'], [/HEART score/, 'heart'], [/TIMI (risk )?score/, 'timi'], [/Maddrey/, 'maddrey'], [/LRINEC/, 'lrinec'], [/CIWA/, 'ciwa'], [/ROSIER/, 'rosier']
  ];
  var calcRankCache = {};
  function calcMentions(c, chId) {
    var ch = chapters[chId]; if (!ch) return 0;
    var key = chId + ':' + c.id; if (key in calcRankCache) return calcRankCache[key];
    var text = ch.sections.map(function (s) { return s.subs.map(function (x) { return x.title + ' ' + x.text; }).join(' '); }).join(' ');
    var n = 0, res = CALC_LINKS.filter(function (r) { return r[1] === c.id; }).map(function (r) { return new RegExp(r[0].source, 'g'); });
    if (c.short.length > 2 && !/^(units|osmolality)$/i.test(c.short)) res.push(new RegExp('(^|[^A-Za-z0-9])' + c.short.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9])', 'g'));
    res.forEach(function (re) { n += (text.match(re) || []).length; });
    return (calcRankCache[key] = n);
  }
  function calcsFor(chId) {
    return MC ? MC.list.filter(function (c) { return c.chapters.indexOf(chId) >= 0; })
      .map(function (c, i) { return { c: c, n: calcMentions(c, chId), i: i }; })
      .sort(function (a, b) { return b.n - a.n || a.i - b.i; }).map(function (x) { return x.c; }) : [];
  }
  function linkCalcs(box, chId) {
    if (!MC) return;
    var rules = CALC_LINKS.filter(function (r) { return MC.byId[r[1]] && MC.byId[r[1]].chapters.indexOf(chId) >= 0; });
    if (!rules.length) return;
    var done = {};
    // A heading that names a score gets a calculator button beside it.
    box.querySelectorAll('h3').forEach(function (h) {
      for (var i = 0; i < rules.length; i++) {
        var rid = rules[i][1]; if (done[rid] || !rules[i][0].test(h.textContent)) continue;
        done[rid] = 1;
        var a = document.createElement('a'); a.className = 'calc-pill'; a.href = '#calc/' + rid;
        a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + CALC_ICON + '</svg>Calculate';
        h.appendChild(document.createTextNode(' ')); h.appendChild(a); return;
      }
    });
    var tw = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), tn = [];
    while (tw.nextNode()) tn.push(tw.currentNode);
    tn.forEach(function (n) {
      var p = n.parentNode; if (!p || p.closest && p.closest('a, .ev, h3, th, code')) return;
      for (var i = 0; i < rules.length; i++) {
        var rid = rules[i][1]; if (done[rid]) continue;
        var m = n.nodeValue.match(rules[i][0]); if (!m) continue;
        done[rid] = 1;
        var after = n.splitText(m.index); after.nodeValue = after.nodeValue.slice(m[0].length);
        var a = document.createElement('a'); a.className = 'calc-link'; a.href = '#calc/' + rid; a.title = 'Open the ' + MC.byId[rid].short + ' calculator';
        a.innerHTML = esc(m[0]) + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + CALC_ICON + '</svg>';
        n.parentNode.insertBefore(a, after);
        return;
      }
    });
  }

  function calcRow(c) {
    return '<a class="ch-row calc-row" href="#calc/' + c.id + '"><span class="ch-code">' + esc(c.short.length > 7 ? c.short.slice(0, 6) + '…' : c.short) + '</span><span class="ch-meta"><span class="ch-title">' + esc(c.name) +
      '</span><span class="ch-sub">' + esc(c.about.split('. ')[0].replace(/\.$/, '')) + '</span></span>' + ICON_CHEV + '</a>';
  }

  function renderCalcList() {
    setBar('Calculators', (MC ? MC.list.length : 0) + ' scores, criteria and formulas', false); setTab('calc');
    if (!MC) { view.innerHTML = '<p class="empty">Calculators could not be loaded.</p>'; return; }
    var recent = store.get('calcRecent', []).filter(function (id) { return MC.byId[id]; });
    var h = searchField('cq', 'Find a calculator: CURB-65, eGFR, Wells…');
    h += '<p class="tool-note">Every calculator shows its formula, source and the worked examples it was checked against. Results support, and do not replace, clinical judgement.</p>';
    if (recent.length) h += '<div class="eyebrow">Recently used</div><div class="recent">' + recent.slice(0, 6).map(function (id) { return '<a class="chip" href="#calc/' + id + '">' + esc(MC.byId[id].short) + '</a>'; }).join('') + '</div>';
    h += '<div id="cl"></div>';
    view.innerHTML = h;
    var TOP = ['egfr', 'crcl', 'bmi', 'curb65', 'chadsva', 'wellsdvt', 'hba1c', 'heart', 'centor', 'phq9', 'gad7', 'fib4', 'qsofa', 'edd'].filter(function (id) { return MC.byId[id]; });
    function draw(q) {
      q = (q || '').toLowerCase().trim(); var out = '';
      if (!q && TOP.length) out += '<div class="eyebrow">Most used in OPD</div><div class="ch-list">' + TOP.map(function (id) { return calcRow(MC.byId[id]); }).join('') + '</div>';
      MC.cats.forEach(function (cat) {
        var list = MC.list.filter(function (c) {
          if (c.cat !== cat[0]) return false;
          if (!q) return true;
          var hay = (c.name + ' ' + c.short + ' ' + c.about + ' ' + c.chapters.map(function (id) { return metas[id] ? metas[id].title : ''; }).join(' ')).toLowerCase();
          return q.split(/\s+/).every(function (t) { return hay.indexOf(t) >= 0; });
        });
        if (list.length) out += '<div class="eyebrow">' + esc(cat[1]) + '</div><div class="ch-list">' + list.map(calcRow).join('') + '</div>';
      });
      document.getElementById('cl').innerHTML = out || '<p class="empty">No calculator matches “' + esc(q) + '”.</p>';
    }
    var inp = document.getElementById('cq'); inp.addEventListener('input', function () { draw(inp.value); }); draw('');
    window.scrollTo(0, 0);
  }

  function unitOf(fl) { var u = store.get('unit.' + fl.id, null), all = [fl.unit].concat(fl.alt.map(function (a) { return a[0]; })); return all.indexOf(u) >= 0 ? u : fl.unit; }
  function factorOf(fl, u) { if (u === fl.unit) return 1; var a = fl.alt.filter(function (x) { return x[0] === u; })[0]; return a ? a[1] : 1; }
  function fmtIn(x) { return x == null || x === '' ? '' : String(+(+x).toPrecision(6)); }

  function renderCalc(id) {
    var c = MC && MC.byId[id]; if (!c) return renderCalcList();
    var rec = store.get('calcRecent', []).filter(function (x) { return x !== id; }); rec.unshift(id); store.set('calcRecent', rec.slice(0, 8));
    setBar(c.short, 'Calculator', true); setTab('calc');
    var vals = calcVals[id] = calcVals[id] || {};
    var h = '<div class="ch-head"><h2>' + esc(c.name) + '</h2><p class="calc-about">' + esc(c.about) + '</p></div><div class="calc-form">';
    c.fields.forEach(function (fl) {
      if (fl.t === 'head') { h += '<div class="cf-head">' + esc(fl.label) + '</div>'; return; }
      if (fl.t === 'yn') {
        var on = !!vals[fl.id];
        h += '<button type="button" class="cf cf-yn' + (on ? ' on' : '') + '" data-id="' + fl.id + '" aria-pressed="' + on + '"><span class="cf-l">' + esc(fl.label) + (fl.hint ? '<small>' + esc(fl.hint) + '</small>' : '') + '</span>' +
          (c.noPts ? '' : '<span class="cf-pts">' + (fl.pts > 0 ? '+' : '') + fl.pts + '</span>') + '<span class="sw"><i></i></span></button>';
        return;
      }
      if (fl.t === 'sel') {
        var cur = vals[fl.id] != null ? vals[fl.id] : fl.def, long = fl.opts.length > 3 || fl.opts.some(function (o) { return o[0].length > 22; });
        h += '<div class="cf cf-sel"><div class="cf-l">' + esc(fl.label) + (fl.opt ? ' <em>optional</em>' : '') + (fl.hint ? '<small>' + esc(fl.hint) + '</small>' : '') + '</div><div class="opts' + (long ? ' long' : '') + '" data-id="' + fl.id + '">' +
          fl.opts.map(function (o) {
            var isOn = cur !== undefined && cur !== null && cur !== '' && String(cur) === String(o[1]);
            var showPts = typeof o[1] === 'number' && c.id !== 'units' && !c.noPts;
            return '<button type="button" class="opt' + (isOn ? ' on' : '') + '" data-v="' + esc(String(o[1])) + '"><span>' + esc(o[0]) + '</span>' + (showPts ? '<b>' + o[1] + '</b>' : '') + '</button>'; }).join('') + '</div></div>';
        return;
      }
      if (fl.t === 'date') {
        h += '<label class="cf cf-num"><span class="cf-l">' + esc(fl.label) + '</span><span class="numwrap"><input type="date" class="cf-date" data-id="' + fl.id + '" value="' + esc(vals[fl.id] || '') + '"></span></label>';
        return;
      }
      var u = unitOf(fl), fac = factorOf(fl, u), shown = vals[fl.id] != null && vals[fl.id] !== '' ? fmtIn(vals[fl.id] / fac) : '';
      h += '<label class="cf cf-num"><span class="cf-l">' + esc(fl.label) + (fl.opt ? ' <em>optional</em>' : '') + (fl.hint ? '<small>' + esc(fl.hint) + '</small>' : '') + '</span><span class="numwrap">' +
        '<input type="text" inputmode="decimal" autocomplete="off" data-id="' + fl.id + '" value="' + esc(shown) + '" placeholder="–">' +
        (fl.alt.length ? '<button type="button" class="unit" data-id="' + fl.id + '" aria-label="Change unit">' + esc(u) + ' ⇄</button>' : (u ? '<span class="unit fixed">' + esc(u) + '</span>' : '')) + '</span></label>';
    });
    h += '</div><button type="button" class="calc-reset" id="calcReset">Clear all</button>';
    h += '<section class="calc-res" id="calcRes" aria-live="polite"></section>';
    var chs = c.chapters.filter(function (x) { return metas[x]; });
    if (chs.length) h += '<div class="eyebrow">Used in these chapters</div><div class="recent wrap">' + chs.map(function (x) { return '<a class="chip" href="#' + x + '">' + esc(metas[x].title) + '</a>'; }).join('') + '</div>';
    h += '<details class="sec calc-how"><summary><span class="sec-n">ƒ</span><span class="sec-t">Formula, source and checks</span>' + ICON_TW + '</summary><div class="sec-body prose">' +
      '<h3>Formula</h3><p>' + esc(c.formula) + '</p><h3>Source</h3><p>' + esc(c.source) + '</p><h3>Checked against</h3><ul>' +
      c.examples.map(function (ex) { return '<li>' + esc(ex.note) + ' → <b>' + esc(String(ex.out)) + '</b></li>'; }).join('') + '</ul></div></details>';
    h += '<div class="calc-bar" id="calcBar"></div>';
    view.innerHTML = h;
    document.body.classList.add('in-calc');

    var resEl = document.getElementById('calcRes'), bar = document.getElementById('calcBar');
    function update() {
      var r = MC.run(c, vals);
      if (r.missing) {
        var n = r.missing.length;
        resEl.className = 'calc-res pending'; resEl.innerHTML = '<p>Answer ' + (n === 1 ? esc(r.missing[0].replace(/^\d+[a-z]?\.\s*/, '')) : n + ' more items') + ' to see the result.</p>';
        bar.className = 'calc-bar pending'; bar.innerHTML = '<span class="cb-v">–</span><span class="cb-h">' + (n === 1 ? '1 item left' : n + ' items left') + '</span>';
        return;
      }
      resEl.className = 'calc-res lv-' + r.lvl;
      resEl.innerHTML = '<div class="cr-top"><span class="cr-v">' + esc(String(r.v)) + '</span><span class="cr-u">' + esc(r.u || '') + '</span></div><div class="cr-h">' + esc(r.h) + '</div>' +
        '<p class="cr-t"><b>Interpretation:</b> ' + esc(r.t) + '</p>' + (r.x && r.x.length ? '<ul class="cr-x">' + r.x.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
        (r.bands && r.bands.length ? '<div class="bands"><div class="bands-k">All interpretations</div>' + r.bands.map(function (b) {
          return '<div class="band b-' + b.lvl + (b.on ? ' on' : '') + '"><span class="band-r">' + esc(b.r) + '</span><span class="band-t">' + esc(b.t) + '</span>' + (b.on ? '<span class="band-you">This patient</span>' : '') + '</div>'; }).join('') + '</div>' : '');
      bar.className = 'calc-bar lv-' + r.lvl; bar.innerHTML = '<span class="cb-v">' + esc(String(r.v)) + ' <small>' + esc(r.u || '') + '</small></span><span class="cb-h">' + esc(r.h) + '</span>';
    }
    bar.addEventListener('click', function () { resEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
    view.querySelectorAll('.cf-yn').forEach(function (b) {
      b.addEventListener('click', function () { var on = !vals[b.dataset.id]; vals[b.dataset.id] = on ? 1 : 0; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); update(); });
    });
    view.querySelectorAll('.opts').forEach(function (g) {
      g.addEventListener('click', function (e) {
        var o = e.target.closest('.opt'); if (!o) return;
        var fl = c.fields.filter(function (x) { return x.id === g.dataset.id; })[0], same = String(vals[fl.id]) === o.dataset.v && fl.opt;
        vals[fl.id] = same ? '' : (typeof fl.opts[0][1] === 'number' ? +o.dataset.v : o.dataset.v);
        g.querySelectorAll('.opt').forEach(function (x) { x.classList.toggle('on', !same && x === o); });
        update();
      });
    });
    view.querySelectorAll('input.cf-date').forEach(function (inp) {
      inp.addEventListener('input', function () { vals[inp.dataset.id] = inp.value; update(); });
    });
    view.querySelectorAll('.cf-num input:not(.cf-date)').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var fl = c.fields.filter(function (x) { return x.id === inp.dataset.id; })[0], t = inp.value.replace(',', '.').trim(), n = parseFloat(t);
        vals[fl.id] = t === '' || isNaN(n) ? '' : n * factorOf(fl, unitOf(fl));
        var bad = t !== '' && (isNaN(n) || (fl.min != null && vals[fl.id] < fl.min) || (fl.max != null && vals[fl.id] > fl.max));
        inp.parentNode.classList.toggle('bad', bad);
        update();
      });
    });
    view.querySelectorAll('button.unit').forEach(function (b) {
      b.addEventListener('click', function () {
        var fl = c.fields.filter(function (x) { return x.id === b.dataset.id; })[0], all = [fl.unit].concat(fl.alt.map(function (a) { return a[0]; }));
        var nu = all[(all.indexOf(unitOf(fl)) + 1) % all.length]; store.set('unit.' + fl.id, nu); b.textContent = nu + ' ⇄';
        var inp = b.parentNode.querySelector('input'); if (vals[fl.id] !== '' && vals[fl.id] != null) inp.value = fmtIn(vals[fl.id] / factorOf(fl, nu));
      });
    });
    document.getElementById('calcReset').addEventListener('click', function () { calcVals[id] = {}; renderCalc(id); });
    update();
    window.scrollTo(0, 0);
  }

  /* ---------- Router: #, #search, #saved, #<chapter>, #<chapter>-s<N> ---------- */
  var pending = null;
  function route() {
    var h = location.hash.replace(/^#/, '');
    sheet.hidden = true;
    if (!book || document.body.classList.contains('gated')) return;
    document.body.classList.remove('is-home', 'in-calc');
    if (!h) return renderHome();
    if (h === 'chapters' || h.indexOf('chapters:') === 0) return renderChapters(h.split(':')[1]);
    if (h === 'drugs') return renderDrugs();
    if (h === 'redflags') return renderFlags();
    if (h === 'calc') return renderCalcList();
    if (h.indexOf('calc/') === 0) return renderCalc(h.slice(5));
    if (h === 'search') return renderSearch();
    if (h === 'saved') return renderSaved();
    if (h === 'admin' && window.OPDAuth && window.OPDAuth.isAdmin()) { setBar('Admin', 'Approve doctors and update chapters', true); setTab('admin'); return window.OPDAuth.renderAdmin(view); }
    // #id, #id-s4 (a section) or #id-s4-2 (the second sub-heading of section 4).
    var m = h.match(/^([a-z0-9]+?)(?:-s(\d+)(?:-(\d+))?)?$/);
    if (m && !metas[m[1]] && movedId(m[1]) !== m[1]) { location.replace('#' + movedId(m[1])); return; }
    if (m && ensureChapter(m[1])) {
      var p = pending; pending = null;
      return renderChapter(m[1], m[2] || null, m[3] ? h : p && p.anchor, p && p.terms);
    }
    renderHome();
  }
  window.addEventListener('hashchange', route);

  window.OPDApp = { reload: function () { return load().then(route); } };
  load().then(route).catch(function (err) {
    view.innerHTML = '<p class="empty">The chapters could not be loaded. Check your connection and reopen the app.<br><small>' + esc(err.message) + '</small></p>';
  });

  // Offline support when installed as a web app (ignored where service workers are unavailable).
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    try { navigator.serviceWorker.register('sw.js').catch(function () {}); } catch (e) { /* not allowed here */ }
  }
})();
