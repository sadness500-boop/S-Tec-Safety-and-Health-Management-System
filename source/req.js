/* =====================================================================
 * 📑 고객사 요청서류 — 찾기 · 정리 · 만들기 · 제출 패키지
 *   ① 요청 목록(공문 · 메일 · 엑셀 · 한글 · PDF)을 붙여넣거나 불러오면 서류 사전과 맞춰 봄
 *   ② 사업장 관리대장 · 시기별 서류 · 프로그램 기록으로 「있음 / 자동 작성 / 발급 필요」를 판정
 *   ③ 필요한 서류는 프로그램이 작성 → 요청 순서대로 제출 패키지(ZIP) + 제출 목록표 + 회신 공문
 *   ④ 공개자료(법령 · 안전보건공단 · 고용노동부)를 찾아 가져오면 당사 이름 · 사업장 · 날짜로 바꿔 정리
 *   SH.req[id] = { id, site, client, who, d, due, items:[{ raw, doc, ok, files:[{key,n,type,d}], gen }] }
 *   S-Tec Safety & Health Management System · Rat Rae Choi
 * ===================================================================== */
const RQV = { cur: '', q: '', cat: '', pubQ: '' };
function rqAll() { if (!SH.req || typeof SH.req !== 'object') SH.req = {}; return SH.req; }
const rqPad = n => String(n).padStart(2, '0');

/* ---------- ① 목록 읽기 · 맞추기 ---------- */
const rqNorm = t => String(t || '').toLowerCase().replace(/[\s\u00a0·ㆍ.,()\[\]{}「」『』<>《》"'“”‘’\-_/:;~!?※*•□■○●◎▶►☞|+&]/g, '');
function rqBig(t) { const s = rqNorm(t), o = new Set(); for (let i = 0; i < s.length - 1; i++) o.add(s.slice(i, i + 2)); return o; }
function rqDice(a, b) { const A = rqBig(a), B = rqBig(b); if (!A.size || !B.size) return 0; let n = 0; A.forEach(x => { if (B.has(x)) n++; }); return 2 * n / (A.size + B.size); }
function rqMatch(line, strict) {
  const L = rqNorm(line); let best = null, bs = 0;
  RQ_DOCS.forEach(d => { const hit = [];
    [d.t].concat(d.syn).forEach(k => { const K = rqNorm(k); if (K.length >= 2 && L.includes(K)) hit.push(K.length * 2 + (K === L ? 6 : 0)); });
    hit.sort((a, b) => b - a); let sc = hit.length ? hit[0] + .3 * hit.slice(1).reduce((a, x) => a + x, 0) : 0;
    if (!strict) { const di = rqDice(line, d.t); if (di >= .42) sc = Math.max(sc, di * 12); }
    if (sc > bs) { bs = sc; best = d; } });
  return bs >= 3 ? best.id : '';
}
/* 한 줄에 여러 서류(「A 및 B」 「A, B」)가 있으면 서류마다 한 줄씩 */
function rqItems(line) {
  const whole = rqMatch(line), parts = line.split(/\s*(?:,|，|및|그리고|\/|ㆍ|&|\+)\s*/).filter(x => rqNorm(x).length >= 4);
  const ids = []; if (parts.length > 1) parts.forEach(p => { const id = rqMatch(p, true); if (id && !ids.includes(id)) ids.push(id); });
  if (ids.length > 1) { if (whole && !ids.includes(whole)) ids.unshift(whole); return ids.map(doc => ({ raw: line, doc, files: [] })); }
  return [{ raw: line, doc: whole, files: [] }];
}
function rqLines(txt) {
  const out = [];
  String(txt || '').replace(/\r/g, '').split(/\n|;/).forEach(raw => {
    let x = raw; if (x.includes('\t')) x = x.split('\t').filter(c => /[가-힣A-Za-z]{2,}/.test(c)).sort((a, b) => b.length - a.length)[0] || '';
    x = x.replace(/^\s*(\(?\d{1,2}[.)]|\d{1,2}-\d{1,2}[.)]?|[가-하][.)]|[①-⑳]|[-•·□■○●◎▶►☞※*✔✓]+|\d{1,2}\s)\s*/, '').replace(/\s+/g, ' ').trim();
    if (x.length < 2 || x.length > 140) return;
    if (/^(제출\s*서류|요청\s*(자료|서류)(\s*목록)?|구분|번호|no\.?|비고|서류명|목록|내용|항목|수신|발신|참조|제목|첨부|끝\.?)$/i.test(x)) return;
    if (/^(안녕하|귀사의|아래와 같이|다음과 같이|감사합니다|문의|담당자?\s*[:：])/.test(x)) return;
    if (/^[\[【<〈(].*[\]】>〉)]$/.test(x) || /(요청|제출)\s*(드립니다|합니다|바랍니다|부탁)|요청\s*(사항|목록)$|서류\s*요청$/.test(x)) return;
    out.push(x);
  });
  return out;
}
async function rqFileText(f) {
  const e = ledExt(f.name);
  try {
    if (e === 'docx' || e === 'pptx') return await ledReadText(f, e);
    if (e === 'pdf') return await pdfText(f);
    if (e === 'hwpx') { const z = await JSZip.loadAsync(f); let t = ''; for (const n of Object.keys(z.files).filter(n => /^Contents\/section\d+\.xml$/i.test(n)).sort()) t += (await z.file(n).async('string')).replace(/<\/hp:p>/g, '\n').replace(/<[^>]+>/g, '') + '\n'; return t; }
    if (e === 'xlsx') { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await f.arrayBuffer()); let t = ''; wb.eachSheet(ws => ws.eachRow(r => { t += (r.values || []).slice(1).map(v => v == null ? '' : typeof v === 'object' ? (v.richText ? v.richText.map(x => x.text).join('') : v.text || v.result || '') : String(v)).join('\t') + '\n'; })); return t; }
    if (/^(txt|csv|md|eml|html?)$/.test(e)) return (await f.text()).replace(/<[^>]+>/g, ' ');
  } catch (er) { console.warn(er); }
  return '';
}

/* ---------- ② 판정 ---------- */
const rqSrc = d => { const i = String(d.src).indexOf(':'); return [d.src.slice(0, i), d.src.slice(i + 1)]; };
function rqPerP(s, e) { const ps = perPeriods(e, s, +today().slice(0, 4)); return ps.filter(P => P.from <= today()).pop() || ps[0]; }
const RQ_ST = { ok: ['✅', '비치 · 준비됨', '#1B7A34'], file: ['📎', '첨부됨', '#1B7A34'], gen: ['✎', '작성됨', '#7C3AED'], auto: ['📄', '자동 작성', '#0B1F8A'], ext: ['🏷', '발급 · 첨부 필요', '#B45309'], na: ['➖', '해당 없음', '#9AA3B2'], unk: ['❓', '서류 확인 필요', '#C62828'], nosite: ['🏢', '사업장 선택', '#9AA3B2'] };
function rqStatus(s, it) {
  if (it.ok) return ['ok', ''];
  if ((it.files || []).length) return ['file', ''];
  const d = RQ_ID[it.doc]; if (!d) return ['unk', ''];
  if (!s) return ['nosite', ''];
  const [k, v] = rqSrc(d);
  if (k === 'led') { const L = LED_ID[v]; if (!L) return ['auto', ''];
    if (ledApp(s, L).v === 'n') return ['na', ledApp(s, L).why || ''];
    const b = ((ledAll()[s.key] || {}).it || {})[v] || {};
    if (b.ok) return ['ok', '관리대장 비치'];
    if (L.kind === 'ext' && !(b.files || []).length && !lpHas()) return ['ext', L.docs];
    return [it.gen || b.gen ? 'gen' : 'auto', L.kind === 'post' ? '게시물 — 게시 사진 첨부 권장' : ''];
  }
  if (k === 'per') { const e = PER_ID[v]; if (!e || !perApplies(s, e)) return ['na', '']; const P = rqPerP(s, e), st = perSt(s, e, P); return st === 'ok' ? ['ok', `${P.label} 비치`] : [it.gen ? 'gen' : 'auto', P.label]; }
  if (k === 'gen') return [it.gen ? 'gen' : 'auto', ''];
  return ['ext', v];
}
const rqDone = st => ['ok', 'file', 'gen', 'na'].includes(st);

/* ---------- ③ 만들기 ---------- */
async function rqBuild(s, d, R) {
  const [k, v] = rqSrc(d);
  if (k === 'led') { const L = LED_ID[v]; let fs = [];
    if (lpHas()) { try { fs = (await lpBuildItem(s, v)).filter(f => f.kind !== 'err'); } catch (er) { console.warn(er); fs = []; } }
    if (!fs.length && LG[v]) fs = [{ name: `${v} ${L.t}.docx`, blob: await packDocx(blocksToDocx(ledBlocks(s, v)), `${s.name} ${L.t}`) }];
    for (const f of ((((ledAll()[s.key] || {}).it || {})[v] || {}).files || [])) { const b = await ldbGet(f.key).catch(() => null); if (b) fs.push({ name: '[대장 첨부] ' + f.n, blob: b }); }
    return fs.map(f => ({ name: f.name, blob: f.blob })); }
  if (k === 'per') { const e = PER_ID[v]; return e ? perBuild(s, e, rqPerP(s, e)) : []; }
  if (k === 'gen' && RQG[v]) { const c = ledCtx(s); c.req = R || {}; const B = RQG[v](c, d);
    B.push({ k: 'p', t: `작성: ${APP.ko} ${APP.version} · ${fmtDs(today())} · ${d.t} · Designed & Developed by Rat Rae Choi`, size: 14, color: C.gray });
    return [{ name: `${d.t}.docx`, blob: await packDocx(blocksToDocx(B), `${s.name} ${d.t}`) }]; }
  return [];
}
function rqExtTxt(d, s) {
  const [, v] = rqSrc(d), url = RQ_ISSUER[v] || '';
  return [`[${d.t}] — 발급 · 첨부가 필요한 서류`, '', `사업장: ${s ? s.name : '-'}`, `발급처: ${v}${url ? ' (' + url + ')' : ''}`, `근거: ${d.law}`, `준비 방법: ${d.how}`, '',
    '※ 발급받은 파일을 프로그램 「📑 요청서류」에서 해당 줄의 📎 로 첨부하면 다음 제출 패키지에 자동으로 들어갑니다.', '', 'S-Tec Safety & Health Management System · Rat Rae Choi'].join('\r\n');
}
async function rqOne(R, i) {
  const s = SITE[R.site], it = R.items[i], d = RQ_ID[it.doc]; if (!s) return toast('위에서 사업장을 먼저 고르세요'); if (!d) return toast('먼저 오른쪽 칸에서 어떤 서류인지 고르세요');
  busy(true, `${d.t} 작성 중…`);
  try { const fs = await rqBuild(s, d, R);
    if (!fs.length) { await download(new Blob([rqExtTxt(d, s)], { type: 'text/plain' }), lpNm(`${d.t} 발급 안내.txt`)); return; }
    if (fs.length === 1) await download(fs[0].blob, lpNm(`${s.name} ${fs[0].name}`));
    else { const z = new JSZip(); fs.forEach(f => z.file(lpNm(f.name), f.blob)); await download(await z.generateAsync({ type: 'blob', compression: 'DEFLATE' }), lpNm(`${fileStamp()} ${s.name} ${d.t}.zip`)); }
    it.gen = today(); saveSH(); toast(`${d.t}을(를) 만들었습니다`);
  } catch (er) { console.error(er); toast('만들지 못했습니다: ' + (er.message || er), 5000); }
  finally { busy(false); RENDER.req(); }
}
async function rqPack(R) {
  const s = SITE[R.site]; if (!s) return toast('사업장을 먼저 고르세요');
  busy(true, '제출 패키지 만드는 중…'); const z = new JSZip(), log = [];
  try {
    for (let i = 0; i < R.items.length; i++) { const it = R.items[i], d = RQ_ID[it.doc], dir = `${rqPad(i + 1)}. ${lpNm(it.raw).slice(0, 60)}/`, [st] = rqStatus(s, it);
      busy(true, `제출 패키지 만드는 중… ${i + 1}/${R.items.length}`);
      for (const f of (it.files || [])) { const b = await ldbGet(f.key).catch(() => null); if (b) z.file(dir + lpNm(f.n), b); }
      let n = (it.files || []).length;
      if (d && st !== 'na' && !(n && rqSrc(d)[0] === 'ext')) { const fs = await rqBuild(s, d, R); fs.forEach(f => z.file(dir + lpNm(f.name), f.blob)); n += fs.length; if (fs.length) it.gen = it.gen || today();
        if (!fs.length && !(it.files || []).length) z.file(dir + lpNm(`${d.t} — 발급 안내.txt`), rqExtTxt(d, s)); }
      if (!d) z.file(dir + '확인 필요 — 어떤 서류인지 고르세요.txt', `요청 원문: ${it.raw}\r\n프로그램 서류 사전에서 맞는 서류를 찾지 못했습니다. 「📑 요청서류」에서 서류를 고르거나 파일을 첨부하세요.`);
      if (st === 'na') z.file(dir + '해당 없음.txt', `${d ? d.t : it.raw} — 이 사업장은 해당 없음 (${rqStatus(s, it)[1] || '사업장 특성'})`);
      let st2 = rqStatus(s, it)[0]; if (st2 === 'ext' && n) st2 = (it.files || []).length ? 'file' : 'gen';
      log.push({ i, it, d, st: st2, n });
      await new Promise(r => setTimeout(r, 0)); }
    const c = ledCtx(s); c.req = R;
    z.file('00 제출 목록표.docx', await packDocx(blocksToDocx(rqListBlocks(c, R, log)), '제출 목록표'));
    z.file('00 회신 공문.docx', await packDocx(blocksToDocx(rqLetterBlocks(c, R, log)), '회신 공문'));
    const miss = log.filter(x => !rqDone(x.st) && !x.n); if (miss.length) z.file('00 미비 서류 안내.txt', ['아직 준비되지 않은 서류', ''].concat(miss.map(x => `${rqPad(x.i + 1)}. ${x.it.raw} — ${x.d ? x.d.how : '서류 확인 필요'}`)).join('\r\n'));
    R.packD = today(); saveSH();
    await download(await z.generateAsync({ type: 'blob', compression: 'DEFLATE' }), lpNm(`${fileStamp()} ${R.client || s.name} 요청서류 제출 패키지.zip`));
    toast(`제출 패키지를 만들었습니다 — ${R.items.length}건${miss.length ? ` (미비 ${miss.length}건은 안내 파일 참고)` : ''}`, 4500);
  } catch (er) { console.error(er); toast('만들지 못했습니다: ' + (er.message || er), 5000); }
  finally { busy(false); RENDER.req(); }
}
const rqCoName = c => (c.co && c.co.n) || '주식회사 에스텍베스트';
function rqListBlocks(c, R, log) {
  return [{ k: 'title', t: '안전보건 관련 요청자료 제출 목록', approval: APPROVAL, sub: `${R.client || c.s.name} 요청 · ${R.d ? fmtDs(R.d) : ''} 요청 / ${fmtDs(today())} 제출` },
    { k: 'info', rows: [['수신', R.client || c.s.name, '사업장', c.s.name], ['요청일', R.d ? fmtD(R.d) : '-', '제출 기한', R.due ? fmtD(R.due) : '-'], ['제출처 담당', R.who || '-', '작성', `${c.label || ''} ${c.headPos} ${c.head || ''}`.trim()]] },
    { k: 'table', head: ['No', '요청 서류(원문)', '제출 서류', '근거', '상태', '파일'], w: [.4, 2, 1.9, 1.7, .8, .5], align: ['c', '', '', '', 'c', 'c'],
      rows: log.map(x => [rqPad(x.i + 1), x.it.raw, x.d ? x.d.t : '확인 필요', x.d ? x.d.law : '', RQ_ST[x.st] ? RQ_ST[x.st][1] : '', x.n || '']) },
    ldNote('※ 상태: 비치 · 준비됨(관리대장 비치) / 작성됨(이번 제출용 작성) / 첨부됨(발급 서류 첨부) / 해당 없음(사업장 특성상 대상 아님) / 발급 · 첨부 필요(추후 제출).'),
    ldNote('※ 개인정보(주민등록번호 · 주소 · 건강진단 개인 결과)는 제출하지 않으며, 필요 시 열람으로 갈음합니다.')];
}
function rqLetterBlocks(c, R, log) {
  const ok = log.filter(x => rqDone(x.st) || x.n), miss = log.filter(x => !rqDone(x.st) && !x.n), coN = rqCoName(c);
  return [{ k: 'title', t: coN, sub: `${c.co.addr || ''}` },
    { k: 'info', rows: [['문서번호', `${c.label || '지사'} 제 ${c.y}-    호`, '시행일자', fmtD(today())], ['수신', R.client || c.s.name, '참조', R.who || '안전보건 담당자'], ['제목', '안전보건 관련 요청자료 제출의 건', '', '']] },
    { k: 'p', t: `1. 귀사의 무궁한 발전을 기원합니다.\n2. 귀사에서 ${R.d ? fmtD(R.d) + ' ' : ''}요청하신 「${c.s.name}」 안전보건 관련 자료를 아래와 같이 제출합니다.\n3. 당사는 산업안전보건법 및 중대재해 처벌 등에 관한 법률에 따른 안전 · 보건 확보 의무를 성실히 이행하고, 귀사의 안전보건 기준과 협의체 · 합동점검 등에 적극 협조하겠습니다.` },
    { k: 'h2', t: '제출 자료' },
    { k: 'table', head: ['No', '제출 자료', '비고'], w: [.5, 4.4, 1.6], align: ['c', '', 'c'], rows: ok.map((x, j) => [j + 1, x.d ? x.d.t : x.it.raw, RQ_ST[x.st] ? RQ_ST[x.st][1] : '']) },
    ...(miss.length ? [{ k: 'h2', t: '추후 제출 자료' }, { k: 'table', head: ['No', '자료', '사유 · 제출 예정'], w: [.5, 3.4, 2.6], align: ['c', '', ''], rows: miss.map((x, j) => [j + 1, x.d ? x.d.t : x.it.raw, x.d ? `${rqSrc(x.d)[1] || ''} 발급 후 제출` : '확인 후 제출']) }] : []),
    { k: 'p', t: `붙임  제출 자료 ${ok.length}종(제출 목록표 참조).  끝.` },
    { k: 'p', t: `\n${coN}\n대표이사  ${c.co.ceo || ''}   (직인 생략)\n\n담당: ${c.label || ''} ${c.headPos} ${c.head || ''}${c.tel ? ' · ☎ ' + c.tel : ''}` }];
}

/* ---------- 자동 작성 서식 (RQG) ---------- */
const rqLedSt = (s, id) => { const L = LED_ID[id]; if (!L) return '-'; if (ledApp(s, L).v === 'n') return '해당 없음'; const b = ((ledAll()[s.key] || {}).it || {})[id] || {}; return b.ok ? '비치' : b.gen ? '작성' : '준비 중'; };
const rqY3 = c => [c.y - 2, c.y - 1, c.y];
const rqEv = (c, f) => Object.values(SH.ev || {}).filter(e => e.site === c.s.key && (!f || f(e))).sort((a, b) => a.d < b.d ? 1 : -1);
const RQ_PPE = { sec: '안전화 · 반사조끼 · 경광봉 · 방한복(동절기) · 우의', cln: '미끄럼 방지 안전화 · 고무장갑 · 보안경 · 방진마스크 · 앞치마', fac: '안전모 · 안전화 · 절연장갑 · 안전대 · 보안경 · 귀마개', prk: '반사조끼 · 안전화 · 경광봉 · 방한복 · 우의', info: '편한 근무화 · 동절기 방한복', cook: '조리 안전화(미끄럼 방지) · 내열장갑 · 앞치마 · 위생모 · 베임방지장갑' };
const RQ_SAFE = { sec: '안전보건 의식 고취 · 폭언 · 폭행 대응 · 순찰 중 넘어짐 · 교통사고 예방', cln: '넘어짐 · 화학물질 · 근골격계 · 사다리 작업', fac: '감전 · 추락 · 끼임 · 밀폐공간 · 화재', prk: '차량 충돌 · 협착 · 폭언', info: '고객응대 · 감정노동', cook: '화상 · 베임 · 넘어짐 · 근골격계' };
const RQG = {};
RQG.sysstat = c => { const s = c.s, L = (id, t) => [t, id, rqLedSt(s, id)];
  const rows = [
    ['1호', '안전 · 보건 목표와 경영방침', '대표이사 경영방침 · 연간 목표 수립, 사업장 게시', ...L('1-1', '').slice(1)],
    ['2호', '안전 · 보건 업무 전담 조직', '본사 안전보건 전담 조직(본부 Staff) 운영 · 지사 · 사업장 안전보건 조직도', ...L('1-2', '').slice(1)],
    ['3호', '유해 · 위험요인 확인 · 개선 절차와 반기 점검', '위험성평가 실시규정 · 정기(연) · 수시 평가 · 개선 실행계획 · 반기 점검', ...L('3-1', '').slice(1)],
    ['4호', '안전 · 보건 예산 편성 · 집행', '보호구 · 교육 · 점검 · 건강진단 · 시설개선 예산 편성과 반기 집행 실적', ...L('5-1', '').slice(1)],
    ['5호', '관리책임자 등 권한 · 예산 · 평가', '관리책임자 · 관리감독자 지정, 업무분장, 반기 업무수행 평가', ...L('1-4', '').slice(1)],
    ['6호', '안전관리자 등 전문인력 배치', '선임 대상 시 선임 또는 전문기관 위탁 (대상 아님: 해당 없음)', '1-5', [rqLedSt(s, '1-5'), rqLedSt(s, '1-6')].join(' / ')],
    ['7호', '종사자 의견 청취 · 개선', '분기 의견청취 회의 · 아차사고 · 위험 신고 접수와 조치 결과 공유', ...L('5-2', '').slice(1)],
    ['8호', '중대산업재해 대비 매뉴얼 · 반기 점검', '작업중지 · 대피 · 구호 · 보고 매뉴얼, 분기 비상훈련', ...L('5-3', '').slice(1)],
    ['9호', '도급 · 용역 시 수급인 평가 기준', '당사가 도급인일 때 수급인 평가 기준 · 절차 운영 / 수급인일 때 도급인 평가에 협조', '6-2', ledApp(s, LED_ID['6-2']).v === 'n' ? '협조(수급인)' : rqLedSt(s, '6-2')],
    ['제5조', '안전 · 보건 관계 법령 의무이행', '반기 관계법령 의무이행 점검 · 미이행 조치, 법정 교육 실시', ...L('5-5', '').slice(1)]];
  return ldHead(c, '안전보건관리체계 구축 · 이행 현황', '중대재해 처벌 등에 관한 법률 제4조 · 시행령 제4조 · 제5조').concat([
    { k: 'table', head: ['시행령', '의무 내용', '당사 이행 내용', '증빙(대장)', '상태'], w: [.6, 1.6, 2.9, .7, .8], align: ['c', '', '', 'c', 'c'], rows },
    ldNote('※ 증빙은 사업장 「안전보건관리대장」 해당 항목(번호)에 비치되어 있으며 요청 시 열람 · 제출합니다.'),
    ldSign([['작성', c.mgrPos, c.mgr], ['확인', c.headPos, c.head]], today())]); };
RQG.plan = c => { const s = c.s, hz = ldHaz(c).items.map(h => Object.assign({ r: h.p * h.s }, h)).sort((a, b) => b.r - a.r).slice(0, 8), ev = rqEv(c, e => e.d >= `${c.y - 2}-01-01`);
  return ldHead(c, '안전보건관리계획서', `도급 · 용역 · 위탁 적격 수급인 평가 제출용 · 산업안전보건법 제61조 · 중대재해처벌법 시행령 제4조 제9호${c.req && c.req.client ? ' · 제출처 ' + c.req.client : ''}`).concat([
    { k: 'h2', t: '1. 일반 현황' },
    { k: 'table', head: ['항목', '내용'], w: [1.4, 5], rows: [['회사명 · 대표', `${rqCoName(c)} · 대표이사 ${c.co.ceo || ''}`], ['업종', c.co.biz || '경비 · 시설 · 미화 용역'], ['사업장 · 소속', `${s.name} · ${c.label || ''}`], ['투입 직종 · 인원', `${c.jobsN || '-'} · ${c.total || '-'}명`], ['현장 책임자', `${c.mgrPos} ${c.mgr}`], ['연락처', c.tel || '-']] },
    { k: 'h2', t: '2. 안전보건 경영방침 · 목표' },
    { k: 'bullets', items: ['경영방침: 「사람의 생명과 안전을 모든 업무보다 우선한다」 — 대표이사 경영방침을 사업장에 게시하고 교육합니다.', `목표: 중대재해 0건 · 휴업재해 0건 · 법정 교육 이수율 100% · 아차사고 발굴 월 1건 이상 · 위험성평가 개선 이행률 100%`, '경영방침과 목표는 매년 검토해 개정합니다(관리대장 1-1).'] },
    { k: 'h2', t: '3. 안전보건 조직 · 책임' },
    { k: 'table', head: ['구분', '직책 · 성명', '주요 역할'], w: [1.3, 1.6, 3.5], rows: [['경영책임자', `대표이사 ${c.co.ceo || ''}`, '안전보건관리체계 구축 · 이행, 예산 · 인력 지원, 반기 점검'], ['안전보건관리책임자', `${c.headPos} ${c.head || ''}`, '사업장 안전보건 총괄 · 분기 순회점검 · 개선 승인'], ['관리감독자', `${c.mgrPos} ${c.mgr}`, '작업 전 TBM · 주간 순회점검 · 보호구 착용 지도 · 사고 보고'], ['근무자', `${c.jobsS} 근무자 ${c.total || ''}명`, '안전수칙 준수 · 위험 신고 · 교육 참여 · 작업중지 요청권']] },
    { k: 'h2', t: '4. 위험성평가 · 주요 유해위험요인' },
    { k: 'p', t: '위험성평가는 「가능성(3) × 중대성(3)」 방식으로 연 1회 정기 · 작업 변경 · 사고 발생 시 수시로 실시하며, 위험성 4 이상은 개선 실행계획을 세워 이행합니다(관리대장 3-1).', size: 18 },
    { k: 'table', head: ['작업', '유해 · 위험요인', '재해 형태', '감소대책'], w: [1.2, 2.2, .9, 2.4], rows: hz.map(h => [h.task, h.hz, h.type, h.ctrl]) },
    { k: 'h2', t: '5. 안전보건교육' },
    { k: 'table', head: ['교육', '대상 · 시간', '시기'], w: [1.8, 2.8, 1.8], rows: [['근로자 정기교육', '매반기 12시간 이상(사무직 6시간)', '매월 실시'], ['채용 시 교육', '8시간(1개월 이하 계약 4시간)', '업무 배치 전'], ['작업내용 변경 시 교육', '2시간', '변경 시'], ['관리감독자 정기교육', '연 16시간 이상', '연중'], ['MSDS 교육', '취급 근로자', '연 1회 · 신규 물질'], ['TBM(작업 전 회의)', '전 근무자 10~30분', '매일']] },
    { k: 'h2', t: '6. 보호구 지급' },
    { k: 'table', head: ['직종', '지급 보호구'], w: [1.4, 5], rows: c.jobs.map(j => [JOBS[j].n, RQ_PPE[j] || '']) },
    { k: 'h2', t: '7. 비상대응' },
    { k: 'bullets', items: ['중대산업재해 대응 매뉴얼(작업중지 · 대피 · 구호 · 보고) 비치 및 교육(관리대장 5-3)', '분기 1회 비상대응 훈련(화재 · 대피 · 응급처치) 실시 · 결과 기록', `비상연락망: 현장 ${c.mgr} → 지사 ${c.head || ''} → 본사 · 도급인(${c.req && c.req.client || s.name}) 동시 보고`] },
    { k: 'h2', t: '8. 최근 3년 재해 현황' },
    { k: 'table', head: ['연도', '재해', '아차사고', '중대재해'], w: [1.2, 1.7, 1.7, 1.7], align: ['c', 'c', 'c', 'c'], rows: rqY3(c).map(y => { const E = ev.filter(e => String(e.d).slice(0, 4) === String(y)); return [y, E.filter(e => e.type !== 'nm').length, E.filter(e => e.type === 'nm').length, E.filter(e => /^(A|S)$/.test(e.grade || '')).length]; }) },
    { k: 'h2', t: '9. 안전보건 예산' },
    { k: 'p', t: '보호구 구입 · 안전보건교육 · 건강진단 · 안전점검 · 시설개선 · 비상용품 항목으로 연간 예산을 편성하고 반기마다 집행 실적을 점검합니다(관리대장 5-1).', size: 18 },
    { k: 'h2', t: '10. 도급인 협조 사항' },
    { k: 'bullets', items: ['도급인 안전보건 협의체 · 합동점검 참석 및 지적사항 개선', '도급인 작업허가(화기 · 고소 · 밀폐 · 전기) 절차 준수', '도급인이 제공한 위험정보(산업안전보건법 제65조) 근무자 교육', '재해 · 아차사고 즉시 공유와 재발방지대책 제출'] },
    ldSign([['작성', c.mgrPos, c.mgr], ['검토', c.headPos, c.head], ['승인', '대표이사', c.co.ceo]], today())]); };
const RQ_EVAL = [['안전보건 경영방침 수립 · 게시', '1-1'], ['안전보건 조직도 · 비상연락망', '1-2'], ['안전보건관리책임자 지정 · 교육', '1-3'], ['관리감독자 지정 · 연 16h 교육', '1-4'], ['안전보건관리규정(대상 시)', '1-8'], ['산업재해율 확인', '2-1'], ['연간 교육계획', '2-2'], ['정기교육 실시', '2-3'], ['채용 시 교육', '2-4'], ['위험성평가 실시 · 개선', '3-1'], ['보호구 지급 · 인증', '3-6'], ['MSDS 비치 · 교육', '4-1'], ['건강진단 관리', '4-3'], ['근골격계 유해요인조사', '4-6'], ['안전보건 예산', '5-1'], ['종사자 의견 청취', '5-2'], ['비상대응 매뉴얼 · 훈련', '5-3'], ['재해 재발방지 체계', '5-4'], ['관계법령 의무이행 점검', '5-5'], ['TBM · 예방교육', '7-3']];
RQG.selfeval = c => { const rows = RQ_EVAL.map(([t, id], i) => { const v = rqLedSt(c.s, id); return [i + 1, t, id, v === '비치' ? '적합' : v === '해당 없음' ? '해당 없음' : v === '작성' ? '적합(비치 예정)' : '보완', v === '비치' || v === '작성' ? 5 : v === '해당 없음' ? '-' : 0]; });
  const sc = rows.filter(r => r[4] !== '-'), tot = sc.reduce((a, r) => a + r[4], 0);
  return ldHead(c, '안전보건 수준 자가평가표', '적격 수급인 평가 · 계약 갱신 · 반기 점검 대비').concat([
    { k: 'table', head: ['No', '평가 항목', '대장', '결과', '점수'], w: [.4, 3.3, .7, 1.4, .6], align: ['c', '', 'c', 'c', 'c'], rows },
    { k: 'p', t: `종합: ${tot}점 / ${sc.length * 5}점 (${sc.length ? Math.round(tot / (sc.length * 5) * 100) : 0}%) — 「보완」 항목은 관리대장에서 작성 · 비치 후 다시 평가합니다.` },
    ldSign([['평가', c.mgrPos, c.mgr], ['확인', c.headPos, c.head]], today())]); };
RQG.pledge = c => ldHead(c, '안전보건 준수 서약서', `${c.req && c.req.client ? c.req.client + ' 귀중 · ' : ''}산업안전보건법 · 중대재해 처벌 등에 관한 법률`, true).concat([
  { k: 'p', t: `당사 「${rqCoName(c)}」는 「${c.s.name}」 용역을 수행하면서 종사자의 생명과 안전을 최우선으로 하여 다음 사항을 성실히 지킬 것을 서약합니다.` },
  { k: 'bullets', items: ['산업안전보건법령 및 도급인의 안전보건 규정 · 작업허가 절차를 준수합니다.', '근로자 안전보건교육(채용 시 · 정기 · 특별 · MSDS)을 법정 시간 이상 실시하고 기록합니다.', '작업 전 TBM과 위험성평가를 실시하고 위험요인을 개선합니다.', '작업에 맞는 안전인증 보호구를 지급하고 착용을 관리합니다.', '급박한 위험이 있으면 즉시 작업을 중지하고 근로자를 대피시킵니다.', '산업재해 · 아차사고는 즉시 도급인에게 보고하고 재발방지대책을 제출합니다.', '도급인의 협의체 · 합동점검 · 반기 이행점검에 성실히 참여하고 지적사항을 개선합니다.'] },
  { k: 'p', t: `\n${fmtD(today())}\n\n${rqCoName(c)}\n대표이사  ${c.co.ceo || ''}   (인)\n\n현장 책임자  ${c.mgrPos} ${c.mgr}   (서명)` }]);
RQG.accstat = c => { const ev = rqEv(c, e => e.d >= `${c.y - 2}-01-01`), acc = ev.filter(e => e.type !== 'nm');
  return ldHead(c, '산업재해 발생 현황 (최근 3년)', '산업안전보건법 제57조 · 시행규칙 제72조 — 프로그램 보고 기록 기준').concat([
    { k: 'table', head: ['연도', '재해(부상 · 화재 등)', '아차사고', '중대재해', '비고'], w: [.9, 1.5, 1.2, 1.2, 1.8], align: ['c', 'c', 'c', 'c', ''], rows: rqY3(c).map(y => { const E = ev.filter(e => String(e.d).slice(0, 4) === String(y)); return [y, E.filter(e => e.type !== 'nm').length, E.filter(e => e.type === 'nm').length, E.filter(e => /^(A|S)$/.test(e.grade || '')).length, y === c.y ? `${fmtDs(today())} 현재` : '']; }) },
    acc.length ? { k: 'table', head: ['일자', '구분', '내용', '조치 · 재발방지'], w: [1, .9, 2.6, 2.2], rows: acc.map(e => [fmtDs(e.d), (EV_K[e.type] || {}).n || '', e.title || '', (e.act && (e.act.plan || e.act.done)) || '']) }
      : { k: 'box', title: '확인', items: [`최근 3년(${c.y - 2}~${c.y}) ${c.s.name} 사업장 산업재해 발생 없음 (프로그램 보고 기준)`, '공식 재해율은 안전보건공단 「산업재해율 확인서」로 확인합니다.'] },
    ldSign([['작성', c.mgrPos, c.mgr], ['확인', c.headPos, c.head]], today())]); };
RQG.duty = c => ldHead(c, '안전보건 업무분장 및 업무수행 평가표', '중대재해처벌법 시행령 제4조 제5호 — 반기 1회 평가').concat([
  { k: 'h2', t: '1. 업무분장' },
  { k: 'table', head: ['구분', '직책 · 성명', '안전보건 업무'], w: [1.3, 1.6, 3.6], rows: [['경영책임자', `대표이사 ${c.co.ceo || ''}`, '경영방침 · 목표 수립, 예산 · 인력 지원, 반기 이행 점검'], ['안전보건관리책임자', `${c.headPos} ${c.head || ''}`, '위험성평가 총괄 · 교육계획 승인 · 분기 순회점검 · 재해 원인조사'], ['관리감독자', `${c.mgrPos} ${c.mgr}`, 'TBM · 주간 순회점검 · 보호구 지급 · 작업허가 확인 · 의견 청취 · 사고 보고'], ['근무자', c.jobsS + ' 근무자', '안전수칙 준수 · 보호구 착용 · 위험 신고 · 교육 참여']] },
  { k: 'h2', t: `2. 업무수행 평가 (${c.y}년 ${+today().slice(5, 7) <= 6 ? '상' : '하'}반기)` },
  { k: 'table', head: ['평가 대상', '평가 항목', '배점', '점수', '비고'], w: [1.3, 3.2, .6, .6, .8], align: ['', '', 'c', 'c', ''], rows: [['관리감독자', 'TBM · 순회점검 실시율', 20, '', ''], ['', '교육 실시 · 서명 관리', 20, '', ''], ['', '보호구 지급 · 착용 지도', 20, '', ''], ['', '위험요인 발굴 · 개선', 20, '', ''], ['', '사고 · 아차사고 보고 · 조치', 20, '', ''], ['관리책임자', '분기 순회점검 · 개선 승인', 50, '', ''], ['', '예산 집행 · 교육계획 이행', 50, '', '']] },
  ldSign([['평가', c.headPos, c.head], ['확인', '대표이사', c.co.ceo]], today())]);
RQG.annual = c => { const raM = +(c.info.raMonth || 7), rows = [];
  for (let m = 1; m <= 12; m++) { const q = m % 3 === 0, ev = [];
    if (q) ev.push('의견청취 회의 · 비상훈련 · 책임자 순회 · 휴게시설 점검'); if (m === raM) ev.push('정기 위험성평가'); if (m === 3) ev.push('MSDS 교육'); if (m === 4) ev.push('감정노동 교육'); if (m === 6 || m === 12) ev.push('의무이행 점검 · 예산 실적'); if (m === 1) ev.push('경영방침 · 목표 · 교육계획 수립');
    rows.push([`${m}월`, (TBM_MONTH[m] || [''])[0], '정기교육 · TBM(매일) · 주간 순회 · 월 안전점검', ev.join(' · '), m >= 6 && m <= 9 ? '폭염' : m === 12 || m <= 2 ? '한랭 · 결빙' : '']); }
  return ldHead(c, `${c.y}년 안전보건 추진계획`, '산업안전보건법 제14조 · 중대재해처벌법 시행령 제4조 제1호').concat([
    { k: 'table', head: ['월', '교육 주제', '상시 활동', '정기 활동', '계절 위험'], w: [.5, 2, 1.8, 2, .8], align: ['c', '', '', '', 'c'], rows },
    ldSign([['작성', c.mgrPos, c.mgr], ['승인', c.headPos, c.head]], today())]); };
RQG.sop = c => { const B = ldHead(c, '표준작업절차서 (작업 안전지침)', '산업안전보건기준에 관한 규칙 · 위험성평가 결과 반영');
  c.jobs.forEach((j, i) => { if (i) B.push({ k: 'pb' }); B.push({ k: 'h', t: `${JOBS[j].ic} ${JOBS[j].n}` },
    { k: 'h2', t: '작업 전' }, { k: 'bullets', items: [`보호구 착용: ${RQ_PPE[j] || ''}`, 'TBM(작업 전 안전점검 회의) 참석 — 오늘의 위험요인 · 대책 확인', '장비 · 공구 · 통로 이상 유무 확인, 이상 시 관리감독자 보고'] },
    { k: 'h2', t: '작업 중 안전수칙' }, { k: 'bullets', items: (TBM_RULES[j] || []).concat(['급박한 위험이 있으면 즉시 작업을 멈추고 대피 · 보고(작업중지권)']) },
    { k: 'h2', t: '위험요인별 대책' }, { k: 'table', head: ['작업', '유해 · 위험요인', '대책'], w: [1.3, 2.4, 2.8], rows: (HAZ[j] || []).map(h => [h[0], h[1], h[6]]) },
    { k: 'h2', t: '작업 후 · 비상 시' }, { k: 'bullets', items: ['장비 · 약품 정리 및 잠금, 이상 사항 인수인계', '사고 발생 시: 작업중지 → 119 · 응급조치 → 관리감독자 · 도급인 보고 → 현장 보존'] }); });
  B.push(ldSign([['작성', c.mgrPos, c.mgr], ['승인', c.headPos, c.head]], today())); return B; };
RQG.workplan = c => { const rows = []; c.jobs.forEach(j => (HAZ[j] || []).filter(h => h[3] * h[4] >= 6).forEach(h => rows.push([JOBS[j].s, h[0], h[1], h[6]])));
  return ldHead(c, '작업계획서', '산업안전보건기준에 관한 규칙 제38조 — 해당 작업 시작 전 작성 · 근로자에게 알림').concat([
    { k: 'table', head: ['항목', '내용'], w: [1.4, 5], rows: [['작업명', ''], ['작업 일시 · 장소', `${c.y}.   .   .  (  :  ~  :  ) / ${c.s.name}`], ['작업 인원 · 작업지휘자', `     명 / ${c.mgrPos} ${c.mgr}`], ['사전조사 결과', '□ 작업 장소 상태  □ 장비 · 공구 점검  □ 통로 · 출입 통제  □ 기상(옥외)'], ['작업 방법 · 순서', '1.\n2.\n3.'], ['비상 시 조치', '작업중지 → 119 · 응급조치 → 관리감독자 · 도급인 보고']] },
    { k: 'h2', t: '위험작업별 안전대책 (위험성 6 이상)' },
    { k: 'table', head: ['직종', '작업', '유해 · 위험요인', '안전대책'], w: [.7, 1.4, 2.2, 2.4], rows: rows.length ? rows : [['', '', '', '']] },
    ldSign([['작성', c.mgrPos, c.mgr], ['확인', '도급인 담당', ''], ['근로자 확인', '', '']], '')]); };
const RQ_PERMIT = [['화기작업', ['가연물 제거 · 방화포 덮음', '소화기 비치(작업 장소 5m 이내)', '화재감시자 배치', '가스 · 증기 농도 측정', '작업 후 30분 잔불 확인']],
  ['밀폐공간 작업', ['산소 18% 이상 23.5% 미만 · 황화수소 · 일산화탄소 측정', '작업 전 · 중 환기', '감시인 배치 · 연락 수단', '공기호흡기 · 송기마스크 · 구조 장비 비치', '출입 인원 확인']],
  ['고소작업 (2m 이상)', ['작업발판 · 안전난간 확인', '안전대 부착설비 · 안전대 체결', '사다리 2인 1조 · 전도 방지', '하부 출입 통제', '강풍 · 강우 시 작업 중지']],
  ['정전 · 전기작업 (LOTO)', ['차단기 개방 · 잠금장치 · 표지 부착', '검전기로 무전압 확인', '절연 보호구 착용', '접지 · 단락', '작업 종료 후 복전 절차 확인']]];
RQG.permit = c => { const B = []; RQ_PERMIT.forEach(([t, items], i) => { if (i) B.push({ k: 'pb' }); B.push(...ldHead(c, `안전작업허가서 — ${t}`, '산업안전보건기준에 관한 규칙 · 도급인 작업허가 절차와 함께 사용'),
  { k: 'table', head: ['항목', '내용'], w: [1.4, 5], rows: [['작업 내용', ''], ['작업 일시', `${c.y}.   .   .   (  :  ~  :  )`], ['작업 장소', c.s.name], ['작업자', ''], ['작업지휘자', `${c.mgrPos} ${c.mgr}`]] },
  { k: 'table', head: ['안전조치 확인', '확인'], w: [5.4, 1], align: ['', 'c'], rows: items.map(x => [x, '□']) },
  ldSign([['신청', c.mgrPos, c.mgr], ['허가', '도급인 담당', ''], ['완료 확인', '', '']], '')); }); return B; };
RQG.keep = c => ldHead(c, '안전보건 서류 보존 현황', '산업안전보건법 제164조 · 중대재해처벌법 이행 증빙(5년 보관 권장)').concat([
  { k: 'table', head: ['서류', '근거', '보존', '현황', '보관(대장)'], w: [2.1, 2.2, .8, .7, .7], align: ['', '', 'c', 'c', 'c'], rows: RQ_DOCS.filter(d => d.keep && d.keep !== '-' && /^(led|per):/.test(d.src)).map(d => { const [k, v] = rqSrc(d), id = k === 'led' ? v : (PER_ID[v] || {}).id; return [d.t, d.law, d.keep, id ? rqLedSt(c.s, id) : '', id || '']; }) },
  ldNote('※ 법정 보존: 산업재해 발생 기록 · 관리책임자 등 선임 서류 3년, 산업안전보건위원회 회의록 2년, 건강진단 결과 5년(발암성 물질 등 30년). 중대재해처벌법 이행 증빙은 5년 이상 보관을 권장합니다.')]);
const RQ_STRESS = [['물리 환경', '야간 · 옥외 · 소음 · 한랭 · 폭염', '휴게시설 · 냉난방 · 보호구 · 교대 휴식'], ['직무 요구', '혼자 근무 · 돌발 상황 · 장시간 근무', '2인 대응 체계 · 근무표 조정 · 비상 연락'], ['직무 자율', '정해진 순찰 · 작업 일정', '업무 개선 의견 반영(의견청취 회의)'], ['관계 갈등', '방문객 · 입주민 · 고객사 직원과의 갈등', '고객응대 매뉴얼 · 폭언 시 즉시 교대 · 보고'], ['직무 불안정', '계약 갱신 · 고용 불안', '계약 정보 공유 · 고충 상담'], ['조직 체계', '지시 체계 · 소통 부족', '월 TBM · 지사 순회 면담'], ['보상 부적절', '노력 대비 인정 부족', '포상 · 칭찬 사례 공유'], ['직장 문화', '야간 · 교대 고립감', '정기 소통 · 동료 지원']];
RQG.stress = c => ldHead(c, '직무스트레스 요인 평가 및 예방 조치', '산업안전보건기준에 관한 규칙 제669조 — 안전보건공단 직무스트레스 요인 8개 영역').concat([
  { k: 'table', head: ['영역', `${c.jobsS} 직무 특성`, '예방 조치', '평가'], w: [1, 2.3, 2.4, .7], align: ['', '', '', 'c'], rows: RQ_STRESS.map(r => [r[0], r[1], r[2], '상 · 중 · 하']) },
  ldNote('※ 근무자 설문(한국형 직무스트레스 측정도구 단축형)을 함께 받으면 영역별 점수로 평가합니다.'), ldAttend(c, 8, '참여')]);
const rqEdus = c => Object.values(SH.edu || {}).filter(e => e.site === c.s.key).sort((a, b) => a.d < b.d ? 1 : -1);
RQG.eduroster = c => { const E = rqEdus(c), last = (w, f) => (E.find(e => f(e) && (e.att || []).includes(w.id)) || {}).d;
  return ldHead(c, '안전보건교육 이수 현황', '산업안전보건법 제29조 — 프로그램 교육 기록 기준').concat([
    { k: 'table', head: ['No', '성명', '직종', '입사일', '채용 시', '최근 정기', 'MSDS', '비고'], w: [.4, 1, .8, .9, .9, .9, .9, .7], align: ['c', 'c', 'c', 'c', 'c', 'c', 'c', 'c'],
      rows: (c.W.length ? c.W : [{}]).map((w, i) => [i + 1, w.name || '', JOBS[w.job] ? JOBS[w.job].s : '', w.hired ? fmtDs(w.hired) : '', fmtDs(last(w, e => e.type === 'hire')), fmtDs(last(w, e => e.type === 'reg')), fmtDs(last(w, e => /msds/i.test(e.type + (e.title || '')))), '']) },
    ldNote('※ 「-」은 프로그램에 기록이 없는 경우입니다. 종이 교육일지 · 수료증으로 확인해 보완합니다.')]); };
RQG.nearmiss = c => { const E = rqEv(c, e => e.type === 'nm');
  return ldHead(c, '아차사고 보고 · 관리대장', '위험성평가 지침(수시평가) · 중대재해처벌법 시행령 제4조 제3호').concat([
    { k: 'table', head: ['일자', '장소', '내용', '조치', '완료'], w: [.9, 1, 2.6, 2, .6], align: ['c', '', '', '', 'c'], rows: E.length ? E.map(e => [fmtDs(e.d), e.loc || '', e.title || '', (e.act && e.act.plan) || '', e.act && e.act.doneD ? '완료' : '진행']) : [['', '', '보고된 아차사고 없음 — 월 1건 이상 발굴을 목표로 합니다', '', '']] }]); };
const RQ_SUBCHK = [['경영방침 · 목표 게시 · 교육', '1-1'], ['관리감독자 지정 · 활동(TBM · 순회)', '1-4'], ['위험성평가 실시 · 개선', '3-1'], ['정기 · 채용 시 교육', '2-3'], ['보호구 지급 · 착용', '3-6'], ['MSDS 비치 · 교육', '4-1'], ['비상대응 훈련', '5-3'], ['종사자 의견 청취', '5-2'], ['재해 · 아차사고 보고와 재발방지', '5-4'], ['도급인 협의체 · 합동점검 참여', '6-2'], ['관계법령 의무이행 점검', '5-5']];
RQG.subcheck = c => ldHead(c, `수급인 안전보건 이행점검 회신서 (${c.y}년 ${+today().slice(5, 7) <= 6 ? '상' : '하'}반기)`, `중대재해처벌법 시행령 제4조 제9호 — ${c.req && c.req.client ? c.req.client + ' ' : ''}반기 점검 회신`).concat([
  { k: 'table', head: ['No', '점검 항목', '당사 이행 상태', '증빙(대장)', '보완 계획'], w: [.4, 2.4, 1.2, .9, 1.6], align: ['c', '', 'c', 'c', ''], rows: RQ_SUBCHK.map(([t, id], i) => { const v = rqLedSt(c.s, id); return [i + 1, t, v === '비치' ? '이행' : v === '해당 없음' ? '해당 없음' : v === '작성' ? '이행(비치 중)' : '보완 중', id, v === '준비 중' ? `${fmtDs(addMonths(today(), 1))}까지 보완` : '']; }) },
  ldSign([['작성', c.mgrPos, c.mgr], ['확인', c.headPos, c.head]], today())]);
RQG.roster = c => ldHead(c, '투입 근로자 명단', '개인정보(주민등록번호 · 주소 · 연락처) 제외 — 출입 · 교육 확인용').concat([
  { k: 'table', head: ['No', '성명', '직종', '직책', '입사일', '채용 시 교육', '비고'], w: [.4, 1.2, .9, .9, 1, 1, 1], align: ['c', 'c', 'c', 'c', 'c', 'c', ''],
    rows: (c.W.length ? c.W : [{}]).map((w, i) => { const h = rqEdus(c).find(e => e.type === 'hire' && (e.att || []).includes(w.id)); return [i + 1, w.name || '', JOBS[w.job] ? JOBS[w.job].s : '', w.role || '', w.hired ? fmtDs(w.hired) : '', h ? fmtDs(h.d) : '', '']; }) },
  { k: 'p', t: `${fmtD(today())} 현재 ${c.W.length}명 · ${rqCoName(c)} ${c.label || ''}` }]);
RQG.guardedu = c => { const W = c.W.filter(w => w.job === 'sec'), G = rqEdus(c).filter(e => e.type === 'guard');
  return ldHead(c, '경비원 신임 · 직무교육 이수 현황', '경비업법 제13조 — 신임교육(채용 전 이수) · 직무교육(매월)').concat([
    { k: 'table', head: ['No', '성명', '입사일', '신임교육 이수', '최근 직무교육', '비고'], w: [.4, 1.2, 1, 1.4, 1.3, 1], align: ['c', 'c', 'c', 'c', 'c', ''],
      rows: (W.length ? W : [{}]).map((w, i) => [i + 1, w.name || '', w.hired ? fmtDs(w.hired) : '', '□ 이수증 확인', fmtDs((G.find(e => (e.att || []).includes(w.id)) || {}).d), '']) },
    ldNote('※ 신임교육 이수증은 근무자 개별 보관 사본으로 확인합니다(주민번호 뒷자리 가림).')]); };

/* ---------- ④ 공개자료 → 당사 양식으로 정리 ---------- */
function rqAdaptText(txt, c) {
  const s = c.s, co = rqCoName(c), y = c.y;
  return String(txt || '')
    .replace(/(\(주\)|㈜|주식회사)\s*[○◯OoＯxX△]{2,}|[○◯OoＯ]{2,}\s*(\(주\)|㈜|주식회사)|[○◯OＯ]{2,}\s*회사|회사명|업체명/g, co)
    .replace(/[○◯OＯ]{2,}\s*(사업장|현장|공장|센터)|사업장명|현장명/g, s.name)
    .replace(/대표(이사)?\s*[:：]?\s*[○◯OＯ]{2,}/g, `대표이사 ${c.co.ceo || ''}`)
    .replace(/(관리감독자|현장\s*책임자|현장소장)\s*[:：]?\s*[○◯OＯ]{2,}/g, `$1 ${c.mgr}`)
    .replace(/(안전보건관리책임자|관리책임자)\s*[:：]?\s*[○◯OＯ]{2,}/g, `$1 ${c.head || ''}`)
    .replace(/20\s*[○◯OＯxX]{2}\s*년/g, `${y}년`).replace(/20\s{1,}\.\s*\.\s*\./g, fmtDs(today()))
    .replace(/\n{3,}/g, '\n\n');
}
function rqAdaptBlocks(c, title, txt, src) {
  const B = ldHead(c, title || '공개자료 정리', `${src ? '출처: ' + src + ' · ' : ''}당사 · 사업장 기준으로 정리`), lines = rqAdaptText(txt, c).split('\n'); let buf = [];
  const flush = () => { if (buf.length) { B.push({ k: 'p', t: buf.join('\n'), size: 18 }); buf = []; } };
  lines.forEach(l => { const t = l.trim(); if (!t) { flush(); return; }
    if (/^(제\s*\d+\s*조|[0-9]{1,2}\.\s|[IVX]+\.\s|[가-하]\.\s|【|■|◆)/.test(t) && t.length < 60) { flush(); B.push({ k: 'h2', t: t.replace(/^[■◆【]\s*|】$/g, '') }); } else buf.push(t); });
  flush(); B.push(ldNote('※ 공개자료를 당사 실정에 맞게 정리한 문서입니다. 원문과 달라진 부분 · 사업장 특성은 담당자가 확인 후 사용하세요.'));
  return B;
}
function rqPubModal(s, d, R, idx) {
  const q = d ? d.t : (RQV.pubQ || ''), laws = d ? rqLawLinks(d.law) : [];
  const links = RQ_PUB.filter(p => !p.when || p.when(d)).map(p => `<a class="btn sm" target="_blank" rel="noopener" href="${esc(p.u(q))}">${p.ic} ${esc(p.n)}</a>`).join('');
  const iss = d && rqSrc(d)[0] === 'ext' && RQ_ISSUER[rqSrc(d)[1]] ? `<a class="btn sm pri" target="_blank" rel="noopener" href="${esc(RQ_ISSUER[rqSrc(d)[1]])}">🏷 발급처: ${esc(rqSrc(d)[1])}</a>` : '';
  openModal(`<h2>🔎 공개자료 찾기 · 당사 양식으로 정리</h2><div class="sub">${d ? esc(d.t) + ' · ' + esc(d.law) : '검색어로 찾기'}</div>
    ${d ? `<p class="hint">${esc(d.how)}</p>` : ''}
    <div class="row"><input id="pqQ" value="${esc(q)}" placeholder="찾을 서류 · 양식 이름" style="flex:1"><button class="btn" id="pqGo">찾기</button></div>
    <div class="rqlinks" id="pqL">${iss}${laws.map(l => `<a class="btn sm" target="_blank" rel="noopener" href="${esc(l.u)}">⚖ ${esc(l.law)} ${esc(l.art)}</a>`).join('')}${links}</div>
    <h3 style="margin:14px 0 6px">📥 가져온 자료를 당사 양식으로</h3>
    <p class="hint">공개 양식 · 지침(Word · PDF · 한글 hwpx · 텍스트)을 불러오거나 내용을 붙여넣으면 <b>회사명 · 대표이사 · 사업장 · 관리감독자 · 날짜</b>(○○ · OO 자리)를 ${s ? esc(s.name) + ' 기준으로' : '사업장 기준으로'} 바꾸고 결재란이 있는 당사 서식(Word)으로 만듭니다.</p>
    <div class="row"><input id="pqT" placeholder="문서 제목" value="${esc(d ? d.t : '')}" style="flex:1"><input id="pqS" placeholder="출처(누리집 · 자료명)" style="flex:1"></div>
    <div class="row"><label class="btn sm">📂 파일 불러오기<input type="file" id="pqF" hidden accept=".docx,.pdf,.hwpx,.txt,.pptx,.xlsx"></label><small class="mini" id="pqFn"></small></div>
    <textarea id="pqX" rows="8" placeholder="여기에 공개자료 내용을 붙여넣으세요" style="width:100%"></textarea>
    <div class="mrow"><button class="btn" id="mClose">닫기</button>${R && idx != null ? '<button class="btn" id="pqAt">📎 이 요청 줄에 첨부</button>' : ''}<button class="btn pri" id="pqMk">📄 당사 양식 Word 만들기</button></div>`, md => {
    md.querySelector('#mClose').onclick = closeModal;
    md.querySelector('#pqGo').onclick = () => { const v = md.querySelector('#pqQ').value.trim(); RQV.pubQ = v; const m = RQ_ID[rqMatch(v)];
      md.querySelector('#pqL').innerHTML = (m ? `<span class="mini">사전: <b>${esc(m.t)}</b> · ${esc(m.law)}</span>` + rqLawLinks(m.law).map(l => `<a class="btn sm" target="_blank" rel="noopener" href="${esc(l.u)}">⚖ ${esc(l.law)} ${esc(l.art)}</a>`).join('') : '') + RQ_PUB.filter(p => !p.when || p.when(m)).map(p => `<a class="btn sm" target="_blank" rel="noopener" href="${esc(p.u(v))}">${p.ic} ${esc(p.n)}</a>`).join(''); };
    md.querySelector('#pqF').onchange = async e => { const f = e.target.files[0]; if (!f) return; md.querySelector('#pqFn').textContent = f.name + ' 읽는 중…'; const t = await rqFileText(f); md.querySelector('#pqX').value = t.trim(); md.querySelector('#pqFn').textContent = t.trim() ? f.name : f.name + ' — 글자를 읽지 못했습니다(사진 · 스캔본은 내용을 붙여넣으세요)'; if (!md.querySelector('#pqT').value) md.querySelector('#pqT').value = f.name.replace(/\.[^.]+$/, ''); };
    const make = async () => { if (!s) { toast('위에서 사업장을 먼저 고르세요'); return null; } const x = md.querySelector('#pqX').value.trim(); if (!x) { toast('가져온 내용을 붙여넣거나 파일을 불러오세요'); return null; }
      const t = md.querySelector('#pqT').value.trim() || '공개자료 정리', c = ledCtx(s), B = rqAdaptBlocks(c, t, x, md.querySelector('#pqS').value.trim());
      B.push({ k: 'p', t: `작성: ${APP.ko} ${APP.version} · ${fmtDs(today())} · Designed & Developed by Rat Rae Choi`, size: 14, color: C.gray });
      return { t, blob: await packDocx(blocksToDocx(B), `${s.name} ${t}`) }; };
    md.querySelector('#pqMk').onclick = async () => { const r = await make(); if (r) { await download(r.blob, lpNm(`${s.name} ${r.t}.docx`)); toast('당사 양식으로 정리했습니다'); } };
    const at = md.querySelector('#pqAt'); if (at) at.onclick = async () => { const r = await make(); if (!r) return; await rqAttach(R, idx, [new File([r.blob], lpNm(`${r.t}.docx`), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })]); closeModal(); RENDER.req(); };
  }, true);
}
async function rqAttach(R, i, files) {
  const it = R.items[i]; it.files = it.files || [];
  for (const f of files) { const key = `rq:${R.id}:${uid()}`; await ldbPut(key, f); it.files.push({ key, n: f.name, type: f.type, d: today() }); }
  saveSH(); toast(`${files.length}개 파일을 첨부했습니다`);
}

/* ---------- 화면 ---------- */
function rqNew(s, txt, meta) {
  const id = 'rq_' + uid(), lines = rqLines(txt);
  const R = Object.assign({ id, site: s ? s.key : '', client: s ? s.name : '', who: '', d: today(), due: '', at: new Date().toISOString(), items: [].concat(...lines.map(rqItems)) }, meta || {});
  rqAll()[id] = R; RQV.cur = id; saveSH(); return R;
}
function rqDocOpts(sel) {
  return `<option value="">❓ 서류를 고르세요</option>` + Object.entries(RQ_CAT).map(([k, v]) => `<optgroup label="${v[0]} ${v[1]}">${RQ_DOCS.filter(d => d.cat === k).map(d => `<option value="${d.id}" ${d.id === sel ? 'selected' : ''}>${esc(d.t)}</option>`).join('')}</optgroup>`).join('');
}
function rqProg(R) { const s = SITE[R.site]; const st = R.items.map(it => rqStatus(s, it)[0]); return { n: st.length, done: st.filter(rqDone).length, unk: st.filter(x => x === 'unk').length, ext: st.filter(x => x === 'ext').length }; }
function rqReqCard(R) {
  const s = SITE[R.site], p = rqProg(R), dd = R.due ? Math.round((parseD(R.due) - parseD(today())) / 864e5) : null;
  const rows = R.items.map((it, i) => { const d = RQ_ID[it.doc], [k, why] = rqStatus(s, it), V = RQ_ST[k];
    return `<tr><td class="c">${i + 1}</td><td><input class="rqraw" data-rr="${i}" value="${esc(it.raw)}"></td>
      <td><select data-rd="${i}">${rqDocOpts(it.doc)}</select>${d ? `<small class="lwhy">⚖ ${esc(d.law)} · ${esc(d.cyc)} · 보존 ${esc(d.keep)}</small>` : ''}</td>
      <td class="c"><span class="pill" style="--c:${V[2]}">${V[0]} ${V[1]}</span>${why ? `<small class="lwhy">${esc(why)}</small>` : ''}${(it.files || []).length ? `<small class="lwhy">📎 ${(it.files || []).map(f => esc(f.n)).join(', ')}</small>` : ''}</td>
      <td class="rqact"><button class="btn sm" data-rg="${i}" title="이 서류 만들기 · 내려받기">📄</button><button class="btn sm" data-rp="${i}" title="공개자료 찾기 · 당사 양식으로 정리">🔎</button><label class="btn sm" title="발급받은 파일 첨부">📎<input type="file" data-ra="${i}" hidden multiple></label><button class="btn sm" data-rk="${i}" title="준비됨 표시">${it.ok ? '↩' : '✔'}</button><button class="btn sm" data-rx="${i}" title="이 줄 지우기">✕</button></td></tr>`; }).join('');
  return `<div class="card" style="--c:#0B1F8A"><h2>📋 요청 서류 ${R.items.length}건 — ${esc(R.client || (s ? s.name : ''))} <span class="r">준비 ${p.done}/${p.n}${p.unk ? ` · 확인 필요 ${p.unk}` : ''}${p.ext ? ` · 발급 필요 ${p.ext}` : ''}${dd != null ? ` · 기한 ${dd >= 0 ? 'D-' + dd : (-dd) + '일 지남'}` : ''}</span></h2><div class="body">
    <div class="g4 rqmeta"><label>요청처(고객사)<input data-rm="client" value="${esc(R.client || '')}"></label><label>요청처 담당<input data-rm="who" value="${esc(R.who || '')}"></label><label>요청일<input type="date" data-rm="d" value="${esc(R.d || '')}"></label><label>제출 기한<input type="date" data-rm="due" value="${esc(R.due || '')}"></label></div>
    ${s ? '' : '<p class="hint" style="color:#C62828">위에서 사업장을 고르면 대장 비치 여부를 판정하고 서류를 만들 수 있습니다.</p>'}
    <div class="tblw"><table class="t rqt"><thead><tr><th>No</th><th>요청 서류(원문)</th><th>프로그램 서류</th><th>상태</th><th>할 일</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="empty">줄이 없습니다 — 아래에서 서류를 추가하세요</td></tr>'}</tbody></table></div>
    <div class="row" style="margin-top:8px"><input id="rqAddT" placeholder="➕ 요청 서류 한 줄 추가 (예: 관리감독자 지정서)" style="flex:1"><button class="btn" id="rqAdd">추가</button></div>
    <div class="row" style="margin-top:10px"><button class="btn pri" id="rqPack" ${s ? '' : 'disabled'}>📦 제출 패키지 만들기 (요청 순서 ZIP + 목록표 + 회신 공문)</button><button class="btn" id="rqLet" ${s ? '' : 'disabled'}>📝 회신 공문 · 목록표만</button><button class="btn" id="rqClose">닫기</button></div>
    <p class="plg">${['ok', 'file', 'gen', 'auto', 'ext', 'na', 'unk'].map(k => `<span style="--c:${RQ_ST[k][2]}"><i>${RQ_ST[k][0]}</i> ${RQ_ST[k][1]}</span>`).join('')}</p>
  </div></div>`;
}
function rqDictCard(s) {
  const q = rqNorm(RQV.q), L = RQ_DOCS.filter(d => (!RQV.cat || d.cat === RQV.cat) && (!q || rqNorm(d.t + d.syn.join('') + d.law).includes(q)));
  return `<div class="card" style="--c:#1B7A34"><h2>📚 서류 사전 <span class="r">${RQ_DOCS.length}종 · 산업안전보건법 · 중대재해처벌법 · 경비업법</span></h2><div class="body">
    <div class="row"><input id="rqDq" placeholder="🔍 서류 이름 · 다른 이름 · 법 조문으로 찾기" value="${esc(RQV.q)}" style="flex:1"><select id="rqDc"><option value="">전체 분류</option>${Object.entries(RQ_CAT).map(([k, v]) => `<option value="${k}" ${RQV.cat === k ? 'selected' : ''}>${v[0]} ${v[1]}</option>`).join('')}</select></div>
    <div class="tblw"><table class="t"><thead><tr><th>서류</th><th>근거 · 주기 · 보존</th><th>준비 방법</th>${s ? '<th>이 사업장</th>' : ''}<th></th></tr></thead><tbody>${L.map(d => { const [k] = s ? rqStatus(s, { doc: d.id }) : ['']; const V = RQ_ST[k];
      return `<tr><td><b>${RQ_CAT[d.cat][0]} ${esc(d.t)}</b><small class="lwhy">${esc(d.syn.slice(0, 5).join(' · '))}</small></td><td class="mini">${rqLawLinks(d.law).map(l => `<a target="_blank" rel="noopener" href="${esc(l.u)}">${esc(l.law.replace('산업안전보건', '산안').replace('중대재해 처벌 등에 관한 법률', '중처법'))} ${esc(l.art)}</a>`).join(' · ') || esc(d.law)}<br>${esc(d.cyc)} · 보존 ${esc(d.keep)}</td><td class="mini">${esc(d.how)}</td>${s ? `<td class="c">${V ? `<span class="pill" style="--c:${V[2]}">${V[0]} ${V[1]}</span>` : ''}</td>` : ''}<td class="rqact"><button class="btn sm" data-dg="${d.id}" ${s ? '' : 'disabled'} title="만들기">📄</button><button class="btn sm" data-dp="${d.id}" title="공개자료">🔎</button>${RQV.cur ? `<button class="btn sm" data-da="${d.id}" title="지금 요청에 추가">➕</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="5" class="empty">찾는 서류가 없습니다 — 🔎 공개자료 찾기로 검색해 보세요</td></tr>'}</tbody></table></div>
  </div></div>`;
}
RENDER.req = function renderReq() {
  const host = $('#p-req'), s = curSite(), A = Object.values(rqAll()).sort((a, b) => (b.at || '') > (a.at || '') ? 1 : -1), R = rqAll()[RQV.cur];
  host.innerHTML = siteBarHtml() + `
  <div class="card" style="--c:#C2410C"><h2>📥 고객사 요청 서류 접수 <span class="r">${s ? esc(s.name) : '사업장을 고르세요'} · 찾고 · 정리하고 · 만들어 드립니다</span></h2><div class="body">
    <p class="hint">고객사(도급인)가 보낸 <b>요청 목록</b>을 그대로 붙여넣거나 파일(엑셀 · Word · 한글 hwpx · PDF)을 불러오세요. 프로그램이 서류 사전과 맞춰 <b>관리대장에 있는 것 · 프로그램이 만들 수 있는 것 · 발급받아야 하는 것</b>을 나누고, 요청 순서대로 제출 패키지를 만듭니다.</p>
    <textarea id="rqTx" rows="6" placeholder="예)\n1. 안전보건관리계획서\n2. 관리감독자 지정서 및 교육수료증\n3. 위험성평가 결과\n4. 근로자 정기교육 일지(최근 3개월)\n5. 산재보험 가입증명원\n6. 비상연락망" style="width:100%"></textarea>
    <div class="row" style="margin-top:6px"><label class="btn">📂 요청 파일 불러오기<input type="file" id="rqF" hidden accept=".xlsx,.docx,.pdf,.hwpx,.txt,.csv,.pptx,.eml,.html"></label><small class="mini" id="rqFn"></small><span style="flex:1"></span><button class="btn" id="rqPub">🔎 공개자료 찾기</button><button class="btn pri" id="rqGo">🔍 분석해서 정리하기</button></div>
  </div></div>
  ${R ? rqReqCard(R) : ''}
  <div class="two"><div>${rqDictCard(s)}</div><div>
    <div class="card" style="--c:#6D28D9"><h2>🗂 요청 이력 <span class="r">${A.length}건</span></h2><div class="body">${A.length ? `<div class="tblw"><table class="t"><thead><tr><th>요청처 · 사업장</th><th class="c">요청 · 기한</th><th class="c">준비</th><th></th></tr></thead><tbody>${A.map(x => { const p = rqProg(x), S = SITE[x.site];
      return `<tr ${x.id === RQV.cur ? 'style="background:#EEF1FB"' : ''}><td><b>${esc(x.client || '')}</b><small class="lwhy">${esc(S ? S.name : '사업장 미지정')}</small></td><td class="c mini">${fmtDs(x.d)}<br>${x.due ? '~' + fmtDs(x.due) : ''}</td><td class="c">${p.done}/${p.n}${x.packD ? '<small class="lwhy">📦 ' + fmtDs(x.packD) + '</small>' : ''}</td><td class="rqact"><button class="btn sm" data-ho="${x.id}">열기</button><button class="btn sm" data-hd="${x.id}">✕</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="empty">아직 접수한 요청이 없습니다</p>'}</div></div>
    <div class="card" style="--c:#0E7C86"><h2>💡 이렇게 쓰세요</h2><div class="body"><ol class="hl">
      <li>위에서 <b>사업장</b>을 고르고, 고객사 요청 목록을 붙여넣은 뒤 「🔍 분석해서 정리하기」.</li>
      <li>줄마다 <b>프로그램 서류</b>가 맞는지 확인(틀리면 골라서 바꿈).</li>
      <li>📄 자동 작성 서류는 대장 · 회사 양식 · 사업장 기록으로 바로 만들어집니다.</li>
      <li>🏷 발급 필요 서류는 🔎 로 발급처에 가서 받은 뒤 📎 로 첨부.</li>
      <li>「📦 제출 패키지」 — 요청 순서 폴더 + 제출 목록표 + 회신 공문이 한 번에 나옵니다.</li>
      <li>사전에 없는 양식은 🔎 공개자료 찾기 → 가져온 내용을 붙여넣으면 <b>당사 이름 · 사업장 · 날짜</b>로 바꿔 정리합니다.</li></ol></div></div>
  </div></div>`;
  bindSiteBar(host, () => { if (R && !R.site && curSite()) { R.site = curSite().key; if (!R.client) R.client = curSite().name; saveSH(); } RENDER.req(); });
  const tx = host.querySelector('#rqTx');
  host.querySelector('#rqF').onchange = async e => { const f = e.target.files[0]; if (!f) return; host.querySelector('#rqFn').textContent = f.name + ' 읽는 중…'; const t = await rqFileText(f);
    if (!t.trim()) { host.querySelector('#rqFn').textContent = `${f.name} — 글자를 읽지 못했습니다(사진 · 스캔본 · 구형 hwp는 목록을 붙여넣으세요)`; return; }
    tx.value = rqLines(t).join('\n'); host.querySelector('#rqFn').textContent = `${f.name} — ${rqLines(t).length}줄을 읽었습니다. 확인 후 「분석」을 누르세요`; };
  host.querySelector('#rqGo').onclick = () => { const v = tx.value.trim(); if (!v) return toast('요청 목록을 붙여넣거나 파일을 불러오세요'); const n = rqNew(s, v); toast(`${n.items.length}건을 정리했습니다 — 확인 필요 ${rqProg(n).unk}건`); RENDER.req(); };
  host.querySelector('#rqPub').onclick = () => rqPubModal(s, null);
  host.querySelector('#rqDq').oninput = e => { RQV.q = e.target.value; clearTimeout(RQV.t); RQV.t = setTimeout(() => { RENDER.req(); const x = $('#rqDq'); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }, 350); };
  host.querySelector('#rqDc').onchange = e => { RQV.cat = e.target.value; RENDER.req(); };
  host.querySelectorAll('[data-dg]').forEach(b => b.onclick = async () => { const d = RQ_ID[b.dataset.dg]; busy(true, `${d.t} 작성 중…`); try { const fs = await rqBuild(s, d, R); if (!fs.length) await download(new Blob([rqExtTxt(d, s)], { type: 'text/plain' }), lpNm(`${d.t} 발급 안내.txt`)); else if (fs.length === 1) await download(fs[0].blob, lpNm(`${s.name} ${fs[0].name}`)); else { const z = new JSZip(); fs.forEach(f => z.file(lpNm(f.name), f.blob)); await download(await z.generateAsync({ type: 'blob' }), lpNm(`${s.name} ${d.t}.zip`)); } } catch (er) { console.error(er); toast('만들지 못했습니다: ' + (er.message || er), 5000); } finally { busy(false); } });
  host.querySelectorAll('[data-dp]').forEach(b => b.onclick = () => rqPubModal(s, RQ_ID[b.dataset.dp]));
  host.querySelectorAll('[data-da]').forEach(b => b.onclick = () => { if (!R) return; R.items.push({ raw: RQ_ID[b.dataset.da].t, doc: b.dataset.da, files: [] }); saveSH(); RENDER.req(); });
  host.querySelectorAll('[data-ho]').forEach(b => b.onclick = () => { RQV.cur = b.dataset.ho; const x = rqAll()[RQV.cur]; if (x && x.site && SITE[x.site] && UI.site !== x.site) { UI.site = x.site; saveUI(); } RENDER.req(); });
  host.querySelectorAll('[data-hd]').forEach(b => b.onclick = async () => { const x = rqAll()[b.dataset.hd]; if (!x || !confirmBox(`「${x.client}」 요청(${x.items.length}건)을 지울까요? 첨부 파일도 지워집니다.`)) return; for (const it of x.items) for (const f of (it.files || [])) await ldbDel(f.key); delete rqAll()[x.id]; if (RQV.cur === x.id) RQV.cur = ''; saveSH(); RENDER.req(); });
  if (!R) return;
  const sv = () => { saveSH(); };
  host.querySelectorAll('[data-rm]').forEach(i => i.onchange = () => { R[i.dataset.rm] = i.value; sv(); RENDER.req(); });
  host.querySelectorAll('[data-rr]').forEach(i => i.onchange = () => { const it = R.items[+i.dataset.rr]; it.raw = i.value; if (!it.doc) it.doc = rqMatch(i.value); sv(); RENDER.req(); });
  host.querySelectorAll('[data-rd]').forEach(i => i.onchange = () => { R.items[+i.dataset.rd].doc = i.value; R.items[+i.dataset.rd].gen = ''; sv(); RENDER.req(); });
  host.querySelectorAll('[data-rg]').forEach(b => b.onclick = () => rqOne(R, +b.dataset.rg));
  host.querySelectorAll('[data-rp]').forEach(b => b.onclick = () => rqPubModal(SITE[R.site], RQ_ID[R.items[+b.dataset.rp].doc], R, +b.dataset.rp));
  host.querySelectorAll('[data-ra]').forEach(i => i.onchange = async () => { if (i.files.length) { await rqAttach(R, +i.dataset.ra, [...i.files]); RENDER.req(); } });
  host.querySelectorAll('[data-rk]').forEach(b => b.onclick = () => { const it = R.items[+b.dataset.rk]; it.ok = !it.ok; sv(); RENDER.req(); });
  host.querySelectorAll('[data-rx]').forEach(b => b.onclick = async () => { const it = R.items[+b.dataset.rx]; for (const f of (it.files || [])) await ldbDel(f.key); R.items.splice(+b.dataset.rx, 1); sv(); RENDER.req(); });
  host.querySelector('#rqAdd').onclick = () => { const v = host.querySelector('#rqAddT').value.trim(); if (!v) return; rqLines(v).forEach(raw => R.items.push(...rqItems(raw))); sv(); RENDER.req(); };
  host.querySelector('#rqPack').onclick = () => rqPack(R);
  host.querySelector('#rqLet').onclick = async () => { const S = SITE[R.site]; if (!S) return; const c = ledCtx(S); c.req = R; const log = R.items.map((it, i) => ({ i, it, d: RQ_ID[it.doc], st: rqStatus(S, it)[0], n: (it.files || []).length }));
    await outBlocks(rqLetterBlocks(c, R, log).concat([{ k: 'pb' }], rqListBlocks(c, R, log)), lpNm(`${fileStamp()} ${R.client || S.name} 회신 공문 · 제출 목록표`), 'docx'); };
  host.querySelector('#rqClose').onclick = () => { RQV.cur = ''; RENDER.req(); };
};
