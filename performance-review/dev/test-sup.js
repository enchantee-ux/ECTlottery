// 督導共同評分、額外評核人、給督導的匿名與具名回饋
const assert = require('assert');
const { seed } = require('./seed');

const { be, tokens, call } = seed();
const ok = r => { assert(r.ok, r.error); return r.data; };
const roster = be.sheets['名冊'], H = roster.data[0];
const col = n => H.indexOf(n);
assert(col('督導') >= 0 && col('額外評核人') >= 0);
const row = id => roster.data.filter(r => r[0] === id)[0];
const set = (id, n, v) => { const r = row(id); while (r.length <= col(n)) r.push(''); r[col(n)] = v; };
// 銷售部：主管 E013，同仁 E014、E015、E016（新進，不參加評等）。加入兼職督導 S001
const sv = new Array(H.length).fill('');
[['編號', 'S001'], ['姓名', '範例督導'], ['部門', '銷售'], ['職稱', '業務督導'], ['直屬主管', '範例執行長'], ['到職日', '2022-04-28'], ['Email', 's001@example.com'], ['參加評等', '否']].forEach(x => { sv[col(x[0])] = x[1]; });
roster.data.push(sv);
['E014', 'E015', 'E016'].forEach(id => set(id, '督導', '範例督導'));
set('E013', '額外評核人', 'S001');
be.expireCache();
ok(call('requestCode', { email: 's001@example.com' }));
tokens.S001 = ok(call('verifyCode', { email: 's001@example.com', code: be.outbox[be.outbox.length - 1].subject.match(/\d{6}/)[0] })).token;
const boot = id => ok(call('boot', { token: tokens[id] }));
const dash = () => ok(call('dashboard', { token: tokens.E000 }));
const person = id => dash().people.filter(q => q.id === id)[0];
const mgrAns = v => ({ r1: v, r2: v, r3: v, s1: v, s2: v, t1: v, t2: v, a1: v, a2: v, kpi: '', strength: '主動', summary: '穩定', improve: '', develop: '', risk: '已表達想離開', signs: ['提到其他工作機會或面試'], keyman: '否' });

// 督導看到的畫面
let s = boot('S001');
assert.strictEqual(s.me.rated, false);
assert.deepStrictEqual(s.reports.map(r => r.id).sort(), ['E014', 'E015'], '只評參加評等的對象');
assert(s.reports.every(r => r.sup && !r.raters.length && !r.pool.length), '督導不指定同儕，也看不到同儕名單');
assert.strictEqual(s.tasks.assign, 'na'); assert.strictEqual(s.tasks.mgr, 'todo'); assert.strictEqual(s.tasks.self, 'na');
assert.deepStrictEqual(s.peers.filter(p => p.assigned).map(p => p.id), ['E013'], '督導是主管的額外同儕評核人');
assert.strictEqual(s.peerCandidates.length, 0, '不參加評等的人不能自選同儕');
assert(!call('save', { token: tokens.S001, form: 'peer', target: 'E002', answers: { p1: 4, p2: 4, p3: 4, p4: 4, praise: 'x' } }).ok);
assert(!call('save', { token: tokens.S001, form: 'mgr', target: 'E002', answers: mgrAns(3) }).ok, '不能評不是自己督導的人');
assert(!JSON.stringify(s).match(/salary|bonus|月薪/));

// 分數：督導沒評時全部採主管評；評了之後主管 35、督導 25
const before = person('E014');
assert.strictEqual(before.supName, '範例督導'); assert.strictEqual(before.score.sup, null); assert(/督導尚未評分/.test(before.score.note));
ok(call('save', { token: tokens.S001, form: 'mgr', target: 'E014', answers: mgrAns(1) }));
ok(call('save', { token: tokens.S001, form: 'mgr', target: 'E015', answers: mgrAns(5) }));
const after = person('E014'), sc = after.score;
assert.strictEqual(sc.sup, 20);
const expect = Math.round((35 * sc.mgr + 25 * 20 + 25 * sc.peer + 15 * sc.self) / 100 * 10) / 10;
assert(Math.abs(sc.total - expect) <= 0.15, sc.total + ' vs ' + expect);
assert(after.score.total < before.score.total);
assert(after.flags.some(f => /^(主管|督導)：已表達想離開（提到其他工作機會或面試）$/.test(f.text)), JSON.stringify(after.flags));
assert.strictEqual(person('E002').supName, '');
assert.strictEqual(boot('S001').tasks.mgr, 'done');
assert(dash().mgrSpread.some(m => m.id === 'S001' && m.n === 2));

// 同仁看到的比例與說明
const e14 = boot('E014');
assert.deepStrictEqual(e14.cfg.weights, { mgr: 35, sup: 25, peer: 25, self: 15 }); assert.strictEqual(e14.cfg.supName, '範例督導');
assert.deepStrictEqual(boot('E002').cfg.weights, { mgr: 60, sup: 0, peer: 25, self: 15 });
assert(!e14.peerCandidates.some(p => p.id === 'S001'));

// 督導的同儕回饋算進主管 E013 的同儕分數，但不佔名額
const m13 = boot('E000').reports.filter(r => r.id === 'E013')[0];
assert(!m13.raters.includes('S001') && m13.extra.includes('範例督導') && !m13.pool.some(p => p.id === 'S001'));
const n0 = person('E013').score.peerN;
ok(call('save', { token: tokens.S001, form: 'peer', target: 'E013', answers: { p1: 5, p2: 5, p3: 5, p4: 5, praise: '合作順暢' } }));
assert.strictEqual(person('E013').score.peerN, n0 + 1);

// 給督導的回饋：三位匿名、主管具名
const upA = { u1: 4, u2: 4, u3: 4, u4: 4, u5: 4, u6: 4, u7: 4, good: '教得清楚', better: '' };
const fresh = seed({ fill: false });   // 沒填過回饋的乾淨資料
{
  const r2 = fresh.be.sheets['名冊'], sv2 = sv.slice(); r2.data.push(sv2);
  ['E014', 'E015', 'E016'].forEach(id => { const r = r2.data.filter(x => x[0] === id)[0]; while (r.length <= col('督導')) r.push(''); r[col('督導')] = '範例督導'; });
  const r13 = r2.data.filter(x => x[0] === 'E013')[0]; while (r13.length <= col('額外評核人')) r13.push(''); r13[col('額外評核人')] = 'S001';
  fresh.be.expireCache();
  const c = fresh.call, tk = fresh.tokens, ok2 = r => { assert(r.ok, r.error); return r.data; };
  let b = ok2(c('boot', { token: tk.E014 }));
  assert.strictEqual(b.up.total, 2); assert.strictEqual(b.up.target.id, 'E013'); assert(!b.up.named);
  b = ok2(c('save', { token: tk.E014, form: 'up', target: 'E013', answers: upA }));
  assert.strictEqual(b.tasks.up, 'todo'); assert.strictEqual(b.up.target.name, '範例督導'); assert.strictEqual(b.up.role, 'sup'); assert(!b.up.named);
  b = ok2(c('save', { token: tk.E014, form: 'up', target: b.up.target.id, answers: upA }));
  assert.strictEqual(b.tasks.up, 'done');
  assert(!c('save', { token: tk.E014, form: 'up', target: 'S001', answers: upA }).ok, '不能重複送出');
  assert(!c('save', { token: tk.E002, form: 'up', target: 'S001', answers: upA }).ok, '不是督導的對象不能填');
  const svId = () => fresh.be.sheets['名冊'].data.filter(x => x[1] === '範例督導')[0][0];
  ['E015', 'E016'].forEach(id => ok2(c('save', { token: tk[id], form: 'up', target: svId(), answers: upA })));
  // 主管 E013：對自己的主管匿名，對督導具名
  b = ok2(c('boot', { token: tk.E013 }));
  assert.strictEqual(b.up.total, 2);
  b = ok2(c('save', { token: tk.E013, form: 'up', target: b.up.target.id, answers: upA }));
  assert(b.up.named && b.up.target.name === '範例督導');
  ok2(c('save', { token: tk.E013, form: 'up', target: b.up.target.id, answers: Object.assign({}, upA, { good: '分工清楚' }) }));
  const up = ok2(c('dashboard', { token: tk.E000 })).upward.filter(m => m.name === '範例督導')[0];
  assert.strictEqual(up.n, 3); assert.strictEqual(up.team, 3); assert(up.shown);
  assert.strictEqual(up.named.length, 1); assert.strictEqual(up.named[0].from, '銷售主管'); assert.strictEqual(up.named[0].a.good, '分工清楚');
  const anon = fresh.be.sheets['主管回饋'];
  assert(!anon.data[0].some(h => /填寫人|時間/.test(h)) && anon.data.slice(1).filter(r => r.includes('範例督導')).length === 3, '具名回饋不寫進匿名表');
  assert(fresh.be.sheets['具名回饋'].data.length === 2);
}
console.log('sup ok', { before: before.score.total, after: sc.total });
