// 離職風險：行為定義的五個選項、跡象複選、舊資料相容
const assert = require('assert');
const { seed } = require('./seed');
const { be, tokens, call } = seed();
const base = { r1: 3, r2: 3, r3: 3, s1: 3, s2: 4, t1: 3, t2: 4, a1: 3, a2: 3, kpi: '', strength: '穩定', summary: '穩定', improve: '', develop: '', keyman: '否' };
const save = (a, to = 'E002') => call('save', { token: tokens.E001, form: 'mgr', target: to, answers: Object.assign({}, base, a) });
const flags = id => JSON.parse(be.api.api('dashboard', JSON.stringify({ token: tokens.E000 }))).data.people.filter(p => p.id === id)[0].flags.map(f => f.text);
assert(/尚未選擇/.test(save({ risk: '有一些跡象' }).error), '有一些跡象以上必須選跡象');
assert(/尚未填寫/.test(save({ risk: '明顯跡象', signs: ['其他'] }).error), '選其他必須說明');
assert(!save({ risk: '中' }).ok, '舊選項不能再送出');
assert(save({ risk: '看不出跡象' }).ok && !flags('E002').some(t => /^主管[：判觀]/.test(t)));
assert(save({ risk: '明顯跡象', signs: ['抱怨薪資或福利', '其他'], signsNote: '常提到朋友公司' }).ok);
assert(flags('E002').includes('主管：明顯跡象（抱怨薪資或福利、其他）'));
const row = be.sheets['主管評'].data.filter(r => r.includes('E002') && r.includes('E001'))[0], H = be.sheets['主管評'].data[0];
assert.strictEqual(row[H.indexOf('離職跡象')], '抱怨薪資或福利、其他'); assert.strictEqual(row[H.indexOf('跡象說明')], '常提到朋友公司');
// 觀察不足＋留任意願偏低
call('save', { token: tokens.E002, form: 'voice', target: 'E002', answers: { v1: 4, v2: 4, v3: 4, v4: 4, v5: 4, v6: 4, v7: 4, v8: 4, v9: 3, v10: 4, v11: 4, happy: '', change: '', private: '', meet: '否' } });
assert(save({ risk: '觀察不足' }).ok && flags('E002').includes('主管觀察不足，但同仁的留任意願偏低'));
// 舊資料：直接寫入「高」仍顯示紅燈
row[H.indexOf('離職風險觀察')] = '高'; row[H.indexOf('離職跡象')] = ''; be.expireCache();
const p = JSON.parse(be.api.api('dashboard', JSON.stringify({ token: tokens.E000 }))).data.people.filter(x => x.id === 'E002')[0];
assert(p.flags.some(f => f.text === '主管判斷離職風險高' && f.level === 'red'));
// 主管畫面看得到自己填的跡象（陣列轉成文字）
assert.strictEqual(call('boot', { token: tokens.E001 }).data.reports.filter(r => r.id === 'E002')[0].answers.risk, '高');
console.log('risk ok');
