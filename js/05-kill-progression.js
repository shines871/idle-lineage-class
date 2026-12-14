let _audit = { start: Date.now(), gold0: 0, exp: 0, kills: 0, scrollWpn: 0, scrollArm: 0, watch: [], watchCnt: {} };
let _auditView = 'stats';   // 'stats' = 本圖效率統計；'drops' = 本圖掉落物品
const AUDIT_WATCH_KEY = 'lineage_idle_audit_watch';
function saveAuditWatch() { try { localStorage.setItem(AUDIT_WATCH_KEY, JSON.stringify(_audit.watch)); } catch(e) {} }
(function loadAuditWatch() {   // 自訂掉落追蹤清單跨重開保留（只存名稱；計數仍每段觀測重置）
    try {
        let arr = JSON.parse(localStorage.getItem(AUDIT_WATCH_KEY));
        if (Array.isArray(arr)) { _audit.watch = arr.filter(x => typeof x === 'string'); _audit.watch.forEach(t => { _audit.watchCnt[t] = 0; }); }
    } catch(e) {}
})();
const TROLL_DEFEAT_ENDINGS = [
    '對方悻悻然地下線了。',
    '對方抱頭鼠竄地躲回村。',
    '對方怒拔線，畫面直接斷線了。',
    '對方開始對你客氣，連買藥水都先問好。',
    '對方默默把剛剛的狠話全刪了。',
    '對方裝作沒事，轉身就按了回卷。',
    '對方在頻道打到一半突然安靜了。',
    '對方說剛剛只是測試你的傷害。',
    '對方改口說大家都是朋友。',
    '對方的氣勢當場掉到負重超過 100%。',
    '對方把 PK 宣言收回倉庫了。',
    '對方嘴上說還好，腳步已經往村莊跑。',
    '對方開始研究和平相處的可能性。',
    '對方承認今天鍵盤比較滑。',
    '對方一邊退後一邊說有話好說。',
    '對方突然想起自己還有村莊任務要解。',
    '對方把你加入了「先不要惹」名單。',
    '對方的狠話被你的最後一擊打散了。',
    '對方假裝剛剛不是本人操作。',
    '對方說網路延遲，但大家都看見了。',
    '對方立刻改名想重新做人。',
    '對方開始檢討為什麼要嘴那麼快。',
    '對方回村後默默補滿紅水。',
    '對方從此學會先看裝備再說話。',
    '對方輸到開始稱讚你的操作。',
    '對方表示剛剛只是友情切磋。',
    '對方嘴硬三秒後選擇沉默。',
    '對方的戰意被打成未鑑定狀態。',
    '對方把剛剛的挑釁當成誤會。',
    '對方開始用敬語跟你講話。',
    '對方說下次一定，但先回村整理背包。',
    '對方的勇氣藥水效果像是提前結束了。',
    '對方在地上留下了一句「我只是路過」。',
    '對方很快學會什麼叫頻道禮貌。',
    '對方的自信被你打到需要修理。',
    '對方表示今天手感不好，明天再兇。',
    '對方開始懷疑剛剛是不是不該那麼嗆。',
    '對方回村後把廣播音量調小了。',
    '對方說要叫人，結果先叫了傳送師。',
    '對方的嘴砲冷卻時間被延長了。',
    '對方把「來 PK」改成「先不要」。',
    '對方裝忙，說剛好要下線吃飯。',
    '對方從戰鬥頻道消失得非常自然。',
    '對方的囂張被打成稀有掉落。',
    '對方開始覺得安靜也是一種美德。',
    '對方說剛剛那句不是對你講的。',
    '對方回村後站在倉庫前思考人生。',
    '對方把你尊稱為大哥，語氣非常真誠。',
    '對方的下一句垃圾話卡在輸入框裡。',
    '對方決定暫時當個有禮貌的玩家。',
    '對方留下敗者的背影，消失在傳送光裡。'
];
function _killLogEsc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
function _trollDefeatNameHtml(mob) {
    if (typeof pvpNameHtml === 'function') return pvpNameHtml(mob.n, mob._pvpAlignment || 0, 'font-bold');
    return `<span class="font-bold">${_killLogEsc(mob && mob.n)}</span>`;
}
function _trollDefeatEnding() {
    return TROLL_DEFEAT_ENDINGS[Math.floor(Math.random() * TROLL_DEFEAT_ENDINGS.length)] || '對方悻悻然地下線了。';
}
function auditReset() {
    _audit.start = Date.now();
    _audit.gold0 = (typeof player !== 'undefined' && player) ? (player.gold || 0) : 0;
    _audit.exp = 0; _audit.kills = 0; _audit.scrollWpn = 0; _audit.scrollArm = 0;
    _audit.watch.forEach(t => _audit.watchCnt[t] = 0);
    if (typeof _dpsReset === 'function') _dpsReset();   // 🎯 DPS 統計同步歸零（換地圖/重置）
    renderAuditTab();
}
function auditTrackKill(mob) {
    if (!mob || typeof getExpGainMult !== 'function') return;
    // 🪆 必須乘上魔法娃娃 expBonus%（與經驗條實際入帳的 :318-319 同口徑），否則統計頁的「累積經驗／經驗每10分」會系統性低報最多 10%。
    // 📊 v3.6.58 刻意**不乘** getExpGainMult(player.lv)：該倍率在 Lv100 為 0（滿等不入帳），統計頁會整片歸零、
    //    連「這張圖效率如何」都看不出來。此處改記「同條件下應得的經驗」＝練功效率指標（Lv<100 時倍率恆 1，數字與實得完全相同）。
    //    ⚠️ 實際入帳仍在 killMob :320（照樣乘 getExpGainMult）——統計是參考值，不是經驗來源，勿把這裡當入帳口徑。
    let g = Math.floor((mob.exp || 0) * (1 + partyExpBonusPct() / 100) * (1 + (typeof dollFieldVal === 'function' ? dollFieldVal('expBonus') : 0) / 100));   // 🤝 v3.7.62 組隊不再拆分經驗；統計記主玩家完整應得值
    if (g > 0) _audit.exp += g;
    _audit.kills++;
}
function auditTrackGain(res) {
    if (!res || !res.id || typeof DB === 'undefined' || !DB.items[res.id]) return;
    let nm = DB.items[res.id].n || '';
    let amt = Number(res.cnt) || 1;
    if (nm.includes('武器施法的卷軸')) _audit.scrollWpn += amt;   // 一般＋祝福的對武器施法卷軸
    else if (nm.includes('盔甲施法的卷軸')) _audit.scrollArm += amt;   // 一般＋祝福的對盔甲施法卷軸
    let lo = nm.toLowerCase();
    _audit.watch.forEach(t => { if (lo.includes(t.toLowerCase())) _audit.watchCnt[t] = (_audit.watchCnt[t] || 0) + amt; });
}
function auditAddTarget(name) {
    name = (name || '').trim(); if (!name) return;
    if (!_audit.watch.includes(name)) { _audit.watch.push(name); if (_audit.watchCnt[name] === undefined) _audit.watchCnt[name] = 0; saveAuditWatch(); }
    renderAuditTab();
}
function auditRemoveIdx(i) {
    let t = _audit.watch[i];
    if (t !== undefined) { _audit.watch.splice(i, 1); delete _audit.watchCnt[t]; saveAuditWatch(); }
    renderAuditTab();
}
function auditAddFromInput() {
    let inp = document.getElementById('audit-add-input');
    if (inp && inp.value.trim()) auditAddTarget(inp.value.trim());
}
function renderAuditTab() {
    let el = document.getElementById('tab-audit');
    if (!el || el.classList.contains('hidden')) return;
    if (_auditView === 'drops') { renderAuditDrops(el); return; }   // 🔧 本圖掉落物品檢視
    let inp = document.getElementById('audit-add-input');
    if (inp && document.activeElement === inp) return;   // 使用者正在輸入 → 跳過此次重繪
    let _val = inp ? inp.value : '';
    let mins = (Date.now() - _audit.start) / 60000;
    let gold = (typeof player !== 'undefined' && player) ? ((player.gold || 0) - _audit.gold0) : 0;
    let sf = 10 / (mins || 0.001);
    let exp10 = Math.floor(_audit.exp * sf), gold10 = Math.floor(gold * sf);
    // 📊 v3.6.58 滿等：經驗不再入帳，但統計仍記「應得經驗」當練功效率指標 → 標註參考值免得誤會成還在升等
    let expNote = (typeof player !== 'undefined' && player && (player.lv || 1) >= 100) ? '<span class="text-slate-500">（滿等·參考值）</span>' : '';
    let watchHtml = _audit.watch.length ? _audit.watch.map((t, i) => {
        let c = _audit.watchCnt[t] || 0;
        return `<div class="flex justify-between items-center bg-slate-800/60 rounded px-2 py-1"><span>🎯 ${t}：<b class="${c>0?'text-green-400':'text-slate-300'}">${c}</b> 個</span><button onclick="auditRemoveIdx(${i})" class="btn px-2 py-0.5 text-xs bg-red-900 border-red-700 text-red-200">移除</button></div>`;
    }).join('') : '<div class="text-slate-500 text-sm">尚無追蹤目標，於下方輸入物品名稱（模糊比對）新增。</div>';
    // 🎯 DPS 統計：玩家／每個傭兵／召喚／夥伴（本圖累積傷害÷觀測秒數），水平長條圖
    let _dpsSecs = Math.max(0.001, (Date.now() - _audit.start) / 1000);
    let _dpsRows = [{ name: '玩家', dps: (_dps.player || 0) / _dpsSecs, color: '#38bdf8' }];   // 玩家＝天藍
    if (typeof player !== 'undefined' && player && Array.isArray(player.allies)) {
        player.allies.forEach(a => {
            if (!a) return;
            let k = a._slot != null ? String(a._slot) : (a._allyName || '');
            let rec = _dps.allies[k];
            let nm = a._allyName || (typeof allyName === 'function' ? allyName(a) : '傭兵');
            _dpsRows.push({ name: '傭兵·' + nm, dps: (rec ? rec.dmg : 0) / _dpsSecs, color: '#fbbf24' });   // 每個傭兵一條（琥珀）
        });
    }
    if ((_dps.summon || 0) > 0) _dpsRows.push({ name: '召喚', dps: _dps.summon / _dpsSecs, color: '#c084fc' });   // 召喚＝紫（有輸出才顯示）
    if ((_dps.pet || 0) > 0) _dpsRows.push({ name: '夥伴', dps: _dps.pet / _dpsSecs, color: '#4ade80' });        // 夥伴＝綠（有輸出才顯示）
    let _dpsMax = Math.max(1, ..._dpsRows.map(r => r.dps));
    let _dpsHtml = _dpsRows.map(r => {
        let pct = Math.max(2, Math.round(r.dps / _dpsMax * 100));
        return `<div class="flex items-center gap-2">`
            + `<span class="shrink-0 text-slate-300 text-xs" style="width:88px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${r.name}">${r.name}</span>`
            + `<div class="flex-1 bg-slate-900 rounded h-4 overflow-hidden"><div style="width:${pct}%;height:100%;background:${r.color};transition:width .3s;"></div></div>`
            + `<span class="shrink-0 font-bold text-right text-xs" style="width:60px;color:${r.color};">${Math.round(r.dps).toLocaleString()}</span>`
            + `</div>`;
    }).join('');
    el.innerHTML = `
    <div class="flex flex-col gap-3 text-sm">
        <div class="flex items-center justify-between">
            <span class="text-purple-300 font-bold text-base">本圖效率統計</span>
            <div class="flex items-center gap-2">
                <button onclick="toggleAuditView()" class="btn px-3 py-1 text-xs bg-indigo-900 border-indigo-600 text-indigo-200 font-bold">掉落物</button>
                <button onclick="auditReset()" class="btn px-3 py-1 text-xs bg-slate-700 border-slate-500 text-slate-200">重置</button>
            </div>
        </div>
        <div class="text-slate-400 text-xs">已觀測 ${mins.toFixed(2)} 分鐘・擊殺 ${_audit.kills.toLocaleString()}（換地圖會自動重置）</div>
        <div class="grid grid-cols-2 gap-2">
            <div class="bg-slate-800/60 rounded p-2"><div class="text-slate-400 text-xs">累積經驗${expNote}</div><div class="text-yellow-300 font-bold text-base">${_audit.exp.toLocaleString()}</div></div>
            <div class="bg-slate-800/60 rounded p-2"><div class="text-slate-400 text-xs">純金幣淨增</div><div class="text-yellow-400 font-bold text-base">${gold.toLocaleString()}</div></div>
            <div class="bg-slate-800/60 rounded p-2"><div class="text-slate-400 text-xs">經驗 / 10分</div><div class="text-amber-300 font-bold text-base">${exp10.toLocaleString()}</div></div>
            <div class="bg-slate-800/60 rounded p-2"><div class="text-slate-400 text-xs">金幣 / 10分</div><div class="text-green-300 font-bold text-base">${gold10.toLocaleString()}</div></div>
        </div>
        <div class="border-t border-slate-700 pt-2">
            <div class="text-amber-300 font-bold mb-1">強化卷軸掉落</div>
            <div class="flex justify-between"><span>⚔️ 對武器施法的卷軸</span><b class="text-rose-300">${_audit.scrollWpn}</b></div>
            <div class="flex justify-between"><span>🛡️ 對盔甲施法的卷軸</span><b class="text-blue-300">${_audit.scrollArm}</b></div>
        </div>
        <div class="border-t border-slate-700 pt-2">
            <div class="text-emerald-300 font-bold mb-2">DPS 統計 <span class="text-slate-500 text-xs font-normal">（本圖每秒輸出·各傭兵獨立）</span></div>
            <div class="flex flex-col gap-1.5">${_dpsHtml}</div>
        </div>
        <div class="border-t border-slate-700 pt-2">
            <div class="text-cyan-300 font-bold mb-1">自訂掉落追蹤</div>
            <div class="flex flex-col gap-1 mb-2">${watchHtml}</div>
            <div class="flex items-center gap-2">
                <input id="audit-add-input" type="text" placeholder="輸入物品名稱（如：相消）" class="flex-1 bg-slate-900 border border-slate-600 text-white rounded px-2 py-1 text-sm" value="${_val.replace(/"/g,'&quot;')}">
                <button onclick="auditAddFromInput()" class="btn px-3 py-1 text-sm bg-cyan-900 border-cyan-700 text-cyan-200 font-bold">新增</button>
            </div>
        </div>
    </div>`;
}
// 🔧 統計分頁：本圖效率統計 ⇄ 本圖掉落物品 切換
function toggleAuditView() { _auditView = (_auditView === 'stats') ? 'drops' : 'stats'; try { renderAuditTab(); } catch(e) {} }
// 彙整某怪物的掉落物 ID（合併一般/黑暗武器/黑暗水晶三表，去重；不顯示機率）
function _auditMobDrops(mobName) {
    let ids = [];
    let push = (tbl) => { if (tbl && tbl[mobName]) tbl[mobName].forEach(e => { let id = Array.isArray(e) ? e[0] : e; if (id && DB.items[id] && ids.indexOf(id) === -1 && !trialDropBlocked(id)) ids.push(id); }); };   // 🔒 非本職試煉兌換道具不顯示
    if (typeof MOB_DROPS !== 'undefined') push(MOB_DROPS);
    if (typeof DARK_WEAPON_DROPS !== 'undefined') push(DARK_WEAPON_DROPS);
    if (typeof DARK_CRYSTAL_DROPS !== 'undefined') push(DARK_CRYSTAL_DROPS);
    if (typeof DRAGON_DROPS !== 'undefined') push(DRAGON_DROPS);   // 🐉 龍騎士掉落表全職可掉（書板/鎖鏈劍）；妖魔搜索文件等試煉道具由 push 內 trialDropBlocked 對非龍騎士隱藏
    if (typeof WARRIOR_DROPS !== 'undefined') push(WARRIOR_DROPS);   // ⚔️ 戰士技能印記掉落表（全職可掉）
    if (typeof MEM_DROPS !== 'undefined') push(MEM_DROPS);   // 🔮 記憶水晶掉落表（全職可掉）
    return ids;
}
function renderAuditDrops(el) {
    let pool = (typeof DB !== 'undefined' && DB.maps && typeof mapState !== 'undefined') ? (DB.maps[mapState.current] || null) : null;
    let body;
    if (!pool || !pool.length) {
        body = '<div class="text-slate-500 text-sm">目前地圖沒有怪物掉落資料。</div>';
    } else {
        // 🔧 依怪物等級由低到高排序（同級維持原出現順序）
        let sorted = pool.slice().sort((a, b) => ((DB.mobs[a] && DB.mobs[a].lv) || 0) - ((DB.mobs[b] && DB.mobs[b].lv) || 0));
        body = sorted.map(mid => {
            let mob = DB.mobs[mid]; if (!mob) return '';
            let drops = _auditMobDrops(mob.n);
            // 🦊 v3.5.4 變身鏈頭目（玉藻→九尾→殺生石）：後續階不在出怪池無自己的列→掉落物併入鏈根（玉藻）顯示（實際掉落也確實由打倒最終階獲得）
            let _seen = { [mid]: 1 }, _t = mob.transformTo;
            while (_t && DB.mobs[_t] && !_seen[_t]) { _seen[_t] = 1; _auditMobDrops(DB.mobs[_t].n).forEach(id => { if (drops.indexOf(id) === -1) drops.push(id); }); _t = DB.mobs[_t].transformTo; }
            let dropHtml = drops.length
                ? drops.map(id => `<span class="${getItemColor({ id })}">${DB.items[id].n}</span>`).join('、')
                : '<span class="text-slate-500">（無掉落物）</span>';
            let _nameCls = mob.boss ? 'text-orange-400' : getMobColor(mob.lv);   // 🔧 BOSS：橘金色標註（不加呼吸光暈）
            return `<div class="bg-slate-800/60 rounded p-2">
                <div class="font-bold ${_nameCls} mb-1">${mob.boss ? '👑 ' : ''}${mob.n} <span class="text-slate-500 text-xs">Lv.${mob.lv}</span></div>
                <div class="text-xs leading-relaxed">${dropHtml}</div>
            </div>`;
        }).join('');
    }
    el.innerHTML = `<div class="flex flex-col gap-3 text-sm">
        <div class="flex items-center justify-between">
            <span class="text-purple-300 font-bold text-base">本圖掉落物品</span>
            <button onclick="toggleAuditView()" class="btn px-3 py-1 text-xs bg-indigo-900 border-indigo-600 text-indigo-200 font-bold">統計表</button>
        </div>
        <div class="text-slate-400 text-xs">目前地圖出沒的怪物與其掉落物品（不含機率）。</div>
        ${body}
    </div>`;
}
setInterval(() => { try { renderAuditTab(); } catch(e) {} }, 2000);   // 開著統計分頁時每 2 秒刷新即時數字
// 🔧 架構#2：死亡兩段式清算 ——
// killMob() 只負責「標記死亡＋發放獎勵/掉落」；原格清空與目標重鎖延後到 settleDeadMobs()（v2.7.47 起不再遞補壓實）。
// tick 內的擊殺由 gameLoop 在 tick 結束後統一清算；手動操作（點技能/道具）觸發的擊殺立即清算。
// 好處：怪物迭代過程中陣列不再位移，徹底杜絕「怪物被跳過回合 / 索引指到錯的怪」這類隱性錯誤。
// ⚠️v3.0.85 用戶指示：經典模式「掉落率 ×1/10」懲罰移除（歷次：v3.0.82 經驗×0.5／金幣÷2 移除 → v3.0.85 掉落×1/10 移除）。
//   classicDropMult 恆 1 保留為單一真相掛點（十餘個掉落判定點仍乘它·未來要恢復懲罰只改這裡）；trialItemDropMult（試煉道具豁免）同步恆 1。
//   經典模式現存差異：死亡損失 5% 經驗（時空裂痕/攻城區除外）、隱藏祝福/精通/席琳、停用武器/盾/騎士特效。
function classicDropMult() { return 1; }
function trialItemDropMult(id) { return 1; }
// 🤝 v3.7.62 有效隊伍人數＝主玩家＋未倒地傭兵，最高 8 人。寵物各拿完整經驗，但不佔掉落／金幣倍率名額。
function partyActiveMemberCount() { return Math.min(8, 1 + ((player.allies || []).filter(a => a && !a._downed).length)); }
function partyExpShareCount() { return partyActiveMemberCount(); }   // 相容 native-preview／舊外部呼叫；不再作為除數
function partyRewardMult() { return partyActiveMemberCount(); }
function partyDropRate(rate) { return Math.min(1, Math.max(0, Number(rate) || 0) * partyRewardMult()); }
// 任務道具的主玩家與隊員分流：隊員保留個別試煉進度，但所有實體道具都立即交給隊長背包。
function grantPartyTrialQuestDrop(itemId, cnt) {
    cnt = Math.max(1, Math.floor(Number(cnt) || 1));
    let mainActive = typeof trialItemActive !== 'function' || trialItemActive(itemId);
    let main = false;
    if (mainActive) {
        let gained = gainItem(itemId, cnt);
        main = !!(gained && (gained.cnt || 0) > 0);
    }
    let capped = DB.items[itemId] && DB.items[itemId].maxHold;
    let allies = (!mainActive || !capped) && typeof allyQueueTrialQuestItem === 'function' ? allyQueueTrialQuestItem(itemId, cnt) : [];
    return { main: main, allies: allies || [] };
}
function grantPartyStageQuestDrop(itemId, mainActive, cnt) {
    cnt = Math.max(1, Math.floor(Number(cnt) || 1));
    let main = false;
    if (mainActive) {
        let gained = gainItem(itemId, cnt);
        main = !!(gained && (gained.cnt || 0) > 0);
    }
    let capped = DB.items[itemId] && DB.items[itemId].maxHold;
    let allies = (!mainActive || !capped) && typeof allyQueueStageQuestItem === 'function' ? allyQueueStageQuestItem(itemId, cnt) : [];
    return { main: main, allies: allies || [] };
}
function partyQuestDropSubject(result) {
    let names = (result && result.allies) || [];
    if (result && result.main) return names.length ? `你與隊員 ${names.join('、')}` : '你';
    return names.length ? `隊長（隊員 ${names.join('、')}）` : '你';
}
// 🤝 組隊經驗加成保留：每名未倒地隊友使每位存活成員取得的完整怪物經驗再增加（王族隊長 8%／非王族 4%）。
function partyExpBonusPct() {
    let _mates = (player.allies || []).filter(a => a && !a._downed).length;
    if (_mates <= 0) return 0;
    return _mates * ((player && player.cls === 'royal') ? 8 : 4);   // 👑 王族隊長每隊友 +8%；其餘職業每隊友 +4%（減半）
}
// ===== 🌅 三段變身頭目（依《日出之國.md》·玉藻→九尾→殺生石）=====
//  怪物欄位 transformTo（下一階 mob id）＋transformHpPct（HP 門檻·預設 0.5）。兩個觸發點：
//  ① js/03 tick：HP 低於門檻即變身；② killMob 頂端攔截：被一擊打到 0 也「不會死亡而是強制變身」（在 vfxKill/經驗/金幣/掉落/擊殺特效之前 return → 中間階段完全不發獎勵）。
//  原槽位換成下一階滿血新物件：uid 新發（動畫引擎視為新怪 → 無 _animSpawned 自動播 spawn 登場動畫）、_born/_bornMs 沿用（保留最早出生鎖敵優先序）、
//  targetIdx 是槽位索引 → 鎖敵自然轉移到新階段；respawn 讀 DB.maps 池（只放第一階）→ 擊殺最終階後重生必回第一階。
function doMobTransform(idx) {
    let mob = mapState.mobs[idx];
    if (!mob || mob._dead || !mob.transformTo) return;
    let base = DB.mobs[mob.transformTo];
    if (!base) return;
    // 🎴 v3.5.2 變身中間階不掉卡：整鏈三張卡（玉藻/九尾/殺生石）全由最終階 殺生石 擲中時隨機選一張（js/15 rollCardDrops 的 transformTo 閘＋CARD_CHAIN_BY_FINAL 隨機池）。
    let next = { ...base, curHp: base.hp, uid: uid(), _born: mob._born, _magCd: {}, justHit: false, st: newMobStatus(), _bornMs: mob._bornMs || Date.now(), _justTransformedTick: state.ticks };
    mapState.mobs[idx] = next;
    if (typeof applySherineBuff === 'function') { try { applySherineBuff(idx); } catch (e) {} }   // 🔮 審查修：席琳的世界強化跨變身沿用（與 spawnMob/spawnRiftMob 同序·須在 initHardSkin 之前）
    if (base.hard) initHardSkin(next);
    logCombat(mob.transformLogText
        ? `<span class="${getMobColor(mob.lv)}">${mob.n}</span> ${mob.transformLogText}！`
        : `<span class="${getMobColor(mob.lv)}">${mob.n}</span> 的身軀迸發妖力——變身為 <span class="${getMobColor(next.lv)} font-bold">${next.n}</span>！`, 'enemy');   // 🐉 v3.7.59 transformLogText＝前一階自訂變身訊息（完整述句·不接次階名：安塔「受到黑龍之力更深的侵蝕而狂暴」／狂怒「陷入瘋狂，完全失去理智」）；未設者維持通用文
    if (typeof vfxBossEntrance === 'function') { try { vfxBossEntrance(next, mob.transformFxText ? { sub: '◈　頭 目 變 身　◈', name: mob.transformFxText } : null); } catch (e) {} }   // 🌅 v3.4.95 變身名條自訂文字（前一階 transformFxText：玉藻「妖狐展現真面目」／九尾「妖狐露出真身」）
    renderMobs(); updateUI();
}
// 💰 一般怪金幣統一曲線：M=20+3L+0.06L²，區間=M×[0.65,1.35]；hard 非頭目×1.25。
// 頭目保留各自已設定的金額；未設定者才回退同級曲線。席琳／恩賜倍率由旗標補回，避免 0/0 資料漏吃倍率。
function monsterGoldRange(mob) {
    let lv = Math.max(1, Number(mob && mob.lv) || 1);
    let mean = 20 + 3 * lv + 0.06 * lv * lv;
    let diffMult = (mob && mob.hard && !mob.boss) ? 1.25 : 1;
    let gMin, gMax;
    let cfgMin = Number(mob && mob.goldMin), cfgMax = Number(mob && mob.goldMax);
    let bossHasConfiguredGold = !!(mob && mob.boss && Number.isFinite(cfgMin) && Number.isFinite(cfgMax) && cfgMin > 0 && cfgMax >= cfgMin);
    if (bossHasConfiguredGold) {
        // spawn 時席琳／恩賜已直接乘入頭目的 goldMin/goldMax，不再重複計算。
        gMin = Math.floor(cfgMin); gMax = Math.floor(cfgMax);
    } else {
        let worldMult = 1;
        if (mob && mob._sherine) worldMult *= mob._sherineMad ? 10 : 5;
        if (mob && mob._grace) worldMult *= 10;
        gMin = Math.round(mean * 0.65 * diffMult * worldMult);
        gMax = Math.round(mean * 1.35 * diffMult * worldMult);
    }
    return { min: Math.max(1, gMin), max: Math.max(Math.max(1, gMin), gMax) };
}
function killMob(idx) {
    let mob = mapState.mobs[idx];
    if (!mob || mob._dead) return;        // 冪等保護：同一隻怪只結算一次獎勵
    if (mob._justTransformedTick != null && state.ticks - mob._justTransformedTick <= 5 && mob.curHp > 0) return;   // 🌅 審查修：同一擊內的過時二次 killMob（on-hit 特效先殺→主判定又用舊 target.curHp 呼叫同槽位）→剛變身的滿血新階段不吃這種幽靈擊殺（真死亡 curHp<=0 不受影響）
    if (mob.transformTo && DB.mobs[mob.transformTo]) { doMobTransform(idx); return; }   // 🌅 三段變身：即使 HP=0 也不會死亡而是強制變身（先於 _dead/特效/獎勵）
    if (mob._infernoTraits && infernoRevive(mob)) return;
    if (state.antharas && mapState.current === 'antharas_lair' && mob.n === '被侵蝕的瘋狂安塔瑞斯' &&
        typeof antharasClaimDailyClear === 'function') {
        let _antClaim = antharasClaimDailyClear();
        if (!_antClaim.ok) {
            if (_antClaim.storageError) {
                mob.curHp = 1;
                logSys('<span class="text-red-400 font-bold">安塔瑞斯通關紀錄暫時無法寫入，頭目恢復 1 HP；請再次攻擊重試。</span>');
                return;
            }
            mob._dead = true; mob.curHp = 0;
            state.antharas = 0; state._antAdvance = false;
            let _usedNames = (_antClaim.names || []).join('、') || '隊伍中的角色';
            logSys(`<span class="text-amber-300 font-bold">${_usedNames} 今日已完成過安塔瑞斯副本，本次不重複結算通關與掉落。</span>`);
            setMapSelectors('town_witon'); changeMap(true);
            try { saveGame(); } catch (e) {}
            return;
        }
    }
    mob._dead = true;
    try { vfxKill(mob); } catch(e){}   // ✨ VFX：擊殺粒子爆裂（趁格子 DOM 仍在、重繪前）
    try { playMobKill(mob); } catch(e){}   // 🔊 音效：怪物死亡（依怪名對應專屬死亡音，查無→通用擊殺音）
    if (mob.curHp > 0) mob.curHp = 0;     // 待清算期間不可被當成活目標
    if (mob._infernoNoReward) { if (!state.inTick) settleDeadMobs(); return; } // 衍生怪僅走正常死亡清場，不產生掉落、任務或連鎖分裂。
    if (mob._infernoNatural && infernoActive()) {
        infernoOnMonsterDeath(mob);
        infernoWorldKill(mob);
    }
    let _kbRoom = !!KING_ROOMS[mapState.current];   // 🔧 軍王之室
    let _kbNoReward = _kbRoom && !mob.boss;                     // 除頭目外（地獄束縛犬）：不給金錢/掉落
    _sherineLootCtx = mob._sherine ? { mad: !!mob._sherineMad } : null;   // 🔮 一般怪祝福率 ×3／×5；頭目由 rollAffixesNew 搭配 _lootMobInfo 固定為 20%／30%
    _tradLootCtx = traditionalActive();   // 🏛️ 傳統模式：本次擊殺掉落的裝備隨機自帶強化值＋抑制施法卷軸（於 _sherineLootCtx 清除處一併關閉）
    _vfxLootCtx = true;   // ✨ VFX：本次擊殺掉落期間→gainItem 對潘朵拉權重=1 物品閃光
    _lootMobInfo = { n: mob.n, lv: mob.lv, boss: !!mob.boss };   // 🐾 本次擊殺掉落來源；頭目裝備由 gainItem 套用 10% 祝福率
    // 🩹 v3.3.25 擊殺／掉落訊息一律歸「玩家」來源：寵物/召喚/傭兵補刀時 _combatSrc 為 'pet'/'summon'/'mercenary'，
    //   killMob 的「擊敗了…」與 gainItem 掉落訊息若繼承該來源，會被戰鬥日誌「來源過濾」隱藏 → 玩家把該來源關掉時，
    //   頭目被寵物/召喚補刀致死看起來就像「無訊息直接消失、又沒掉落」。擊殺是全隊事件，強制以 'player' 記錄（不影響 DPS，
    //   傷害於呼叫端已結算）。finally 還原原來源，避免污染呼叫端後續（如寵物/召喚 tick 的 _dps 歸屬）。
    let _svKillSrc = _combatSrc; _combatSrc = 'player';
    try {
    if (typeof pvpOnKillMob === 'function') pvpOnKillMob(mob);
    if (typeof necroBookOnKill === 'function') necroBookOnKill(mob);   // 🏺 v3.8.12 死靈之書：全隊1%回復＋骷髏復生（建築由函式內排除）
    if(typeof auditTrackKill === 'function') auditTrackKill(mob);   // 統計：累計經驗/擊殺
    // 🔧 轉場建築（往上層的樓梯 / 遺忘之島傳送門）：擊敗即進入下一層/島，不顯示「擊敗了…」戰鬥訊息（race 建築且 noAutoTeleport，排除攻城塔/城門）
    let _hideKillMsg = (mob.race === '建築' && mob.noAutoTeleport);
    if(!_hideKillMsg) logCombat(`擊敗了 <span class="${getMobColor(mob.lv)}">${mob.n}</span>！`, 'player-heavy');  // 👈 新增
    // 🤝 v3.7.62 組隊經驗不再拆分：主玩家、每名未倒地傭兵、每隻未倒地寵物各取得完整經驗；既有組隊加成保留。
    let _expEach = mob.exp * (1 + partyExpBonusPct() / 100);
    let _petExpGain = Math.floor(_expEach * (1 + dollFieldVal('expBonus') / 100));   // 🐾 每隻存活寵物各得完整玩家份額；玩家滿等不影響養寵
    let _playerExpGain = Math.floor(_petExpGain * getExpGainMult(player.lv));   // ⚠️v3.0.82 經典×0.5 已移除；Lv100 玩家自身仍不獲得經驗
    player.exp += _playerExpGain;
    checkLvUp();
    // 🐾 寵物經驗：每隻未倒地出戰寵物各得完整份額；不受玩家 Lv100 經驗封頂影響（升級需求＝玩家表 1/10）
    if (typeof petsGainExp === 'function') petsGainExp(_petExpGain);
    // 🤝 協力傭兵各得完整份額（以自身等級計 getExpGainMult·滿等歸0·不減其他人）。
    if (player.allies && player.allies.length && mob.exp) {
        player.allies.forEach(a => {
            if (!a || a._downed) return;
            let _gain = Math.floor(_expEach * getExpGainMult(a.lv || 1));
            if (_gain <= 0) return;
            a.exp = (a.exp || 0) + _gain;
            a._expGained = (a._expGained || 0) + _gain;
            let _up = 0;
            while ((a.lv || 1) < 100 && a.exp >= getExpReq(a.lv)) { a.exp -= getExpReq(a.lv); a.lv++; if (a.lv >= 50) a.bonus = (a.bonus || 0) + 1; _up++; }   // 比照 checkLvUp 升級曲線
            if ((a.lv || 1) >= 100) a.exp = 0;
            if (_up > 0) { try { if (typeof _allyLevelRecompute === 'function') _allyLevelRecompute(a); } catch (e) {} logCombat(`<span class="text-yellow-300 font-bold">協力傭兵 ${a._allyName} 升級了！目前 Lv.${a.lv}</span>`, 'mercenary'); try { renderSquadPanel(); } catch (e) {} }
        });
    }
    let _goldDropRate = mob.boss ? 1 : 0.7;   // 💰 一般怪 70%；頭目 100%
    if (!_kbNoReward && !mob.noGold && Math.random() < _goldDropRate) {
        let _goldRange = monsterGoldRange(mob);
        let g = _goldRange.min + Math.floor(Math.random() * (_goldRange.max - _goldRange.min + 1));
        g = Math.max(1, Math.floor(g * (0.9 + Math.random() * 0.2)));   // 💰 最終金額額外浮動 −10%～+10%
        // ⚠️v3.0.82 經典模式金幣÷2 已移除（一般＝經典；歷次：×1/10 → ×1/3 → ×1/2 → ×1）
        g = Math.floor(g * (1 + dollFieldVal('goldBonus') / 100) * partyRewardMult());   // 🪆 娃娃加成後再乘有效隊伍人數（最高 ×8）
        player.gold += g;
        // 🔧 金幣不再逐殺輸出於系統日誌；改由 gameLoop 累積、flushAwaySummary 以「掛機期間獲得總金幣」統一顯示。

    }
    // 🦴 v3.1.71 用戶要求：取消「怪物直接掉落席琳遺骸」——遺骸唯一取得管道＝席琳結晶（NPC 伊奧兌換）／菈克希絲拆分舊詞綴裝備。
    //    原掉落機率公式已移轉到下方「席琳結晶」掉落（見該區塊）。
    // 🐾 v3.2.17 誘捕捕捉：身上有對應誘捕狀態且擊殺對應動物 → 寵物保管獲得基本等級寵物並失去該狀態
    //   （舊「肉→taming→項圈」與「屬性怪掉舊進化果實」已隨項圈系統移除；新進化果實改由亞丁諾斯製作）
    if (typeof petCaptureOnKill === 'function') petCaptureOnKill(mob);
    // 🗡️ 吉爾塔斯之劍：任意擊殺後 10 秒內依主玩家邪惡值取得額外傷害（滿邪惡 +10；傷害端＝js/03 getPhysicalDmg／js/06 傭兵普攻）
    if (player.eq && player.eq.wpn && player.eq.wpn.id === 'wpn_giltas_sword') player._giltasFuryUntil = state.ticks + 100;
    if (player.allies && player.allies.length) player.allies.forEach(a => { if (a && !a._downed && a.eq && a.eq.wpn && a.eq.wpn.id === 'wpn_giltas_sword') a._giltasFuryUntil = state.ticks + 100; });
    // 🏺 v3.5.27 食屍鬼的啃食面容：擊殺敵人時恢復 30 HP（玩家與傭兵各自看自己的頭盔·比照吉爾塔斯之劍擊殺掛點）
    if (player.eq && player.eq.helm && (DB.items[player.eq.helm.id] || {}).killHealHp && !player.dead && player.hp > 0) player.hp = Math.min(player.mhp, player.hp + DB.items[player.eq.helm.id].killHealHp);
    if (player.allies && player.allies.length) player.allies.forEach(a => { if (a && !a._downed && a.eq && a.eq.helm && (DB.items[a.eq.helm.id] || {}).killHealHp) a.curHp = Math.min(a.mhp || 1, (a.curHp || 0) + DB.items[a.eq.helm.id].killHealHp); });
    // 🪄 吉爾塔斯魔杖：任意擊殺後 10 秒內依主玩家邪惡值取得額外魔法點數（滿邪惡 +20）；再次擊殺刷新時間。
    let _giltasWandTriggered = [];
    if (player.eq && player.eq.wpn && player.eq.wpn.id === 'wpn_giltas_wand') { player._giltasWandFuryUntil = state.ticks + 100; _giltasWandTriggered.push(player); }
    if (player.allies && player.allies.length) player.allies.forEach(a => { if (a && !a._downed && a.eq && a.eq.wpn && a.eq.wpn.id === 'wpn_giltas_wand') { a._giltasWandFuryUntil = state.ticks + 100; _giltasWandTriggered.push(a); } });
    if (_giltasWandTriggered.includes(player)) calcStats();
    _giltasWandTriggered.forEach(a => { if (a !== player && typeof _allyLevelRecompute === 'function') _allyLevelRecompute(a); });

    // === 🔧 卡瑞：擊殺後扣除四樣任務道具各一個 ===
    if (mob.n === '卡瑞') {
        ['item_dragon_claw', 'item_lizard_horn', 'item_crystal_ball', 'item_orc_amulet'].forEach(q => {
            let st = player.inv.find(i => i.id === q && i.cnt > 0);
            if (st) st.cnt--;
        });
        player.inv = player.inv.filter(i => i.cnt == null || i.cnt > 0);   // ⚠️ null-safe：cnt 未定義的舊存檔物品不得被當成 0 而靜默刪除
        logSys('<span class="text-amber-300 font-bold">封印之物失去了力量：</span><span class="text-amber-200">飛龍的爪子、蜥蜴的角、水晶球、妖魔戰士護身符 各消耗了 1 個。</span>');
    }

    // === 🏅 精通任務：接取後擊敗職業對應頭目必得「精通之證」（身上已有一枚則不再掉落）===
    if (player.masteryQuest === 'active' && MASTERY_DATA[player.cls] && mob.n === MASTERY_DATA[player.cls].boss
        && !player.inv.some(i => i.id === 'item_mastery_proof')) {
        gainItem('item_mastery_proof', 1);
        logSys('<span class="text-amber-300 font-bold">✦ 你從強敵的殘骸中拾起了「精通之證」——回威頓村找漢吧。</span>');
    }

    // === 🔥 50級試煉條件掉落 ===
    { let main = player.cls === 'knight' && player.trialStage === 1 && mob.n === '黑暗妖精將軍' && !player.inv.some(i => i.id === 'item_dantes_letter');
      let ally = mob.n === '黑暗妖精將軍' && typeof allyStageQuestItemActive === 'function' && allyStageQuestItemActive('item_dantes_letter');
      if ((main || ally) && Math.random() < partyDropRate(0.01)) { let got = grantPartyStageQuestDrop('item_dantes_letter', main); if (got.main || got.allies.length) logSys(`<span class="text-amber-300 font-bold">✦ ${partyQuestDropSubject(got)}取得了 丹特斯的召書。</span>`); } }
    { let main = player.cls === 'elf' && player.trialStage === 1 && mob.n === '巨大兵蟻' && !player.inv.some(i => i.id === 'item_ancient_book');
      let ally = mob.n === '巨大兵蟻' && typeof allyStageQuestItemActive === 'function' && allyStageQuestItemActive('item_ancient_book');
      if ((main || ally) && Math.random() < partyDropRate(0.01)) { let got = grantPartyStageQuestDrop('item_ancient_book', main); if (got.main || got.allies.length) logSys(`<span class="text-amber-300 font-bold">✦ ${partyQuestDropSubject(got)}取得了 古代黑妖之秘笈。</span>`); } }
    { let main = player.cls === 'dark' && player.trialStage === 1 && mob.n === '黑暗棲林者' && !player.inv.some(i => i.id === 'item_chaos_key');
      let ally = mob.n === '黑暗棲林者' && typeof allyStageQuestItemActive === 'function' && allyStageQuestItemActive('item_chaos_key');
      if ((main || ally) && Math.random() < partyDropRate(0.01)) { let got = grantPartyStageQuestDrop('item_chaos_key', main); if (got.main || got.allies.length) logSys(`<span class="text-amber-300 font-bold">✦ ${partyQuestDropSubject(got)}取得了 混沌鑰匙。</span>`); } }
    { let main = player.cls === 'royal' && player.trialStage === 1 && mob.n === '小惡魔' && !player.inv.some(i => i.id === 'item_royal_order');
      let ally = mob.n === '小惡魔' && typeof allyStageQuestItemActive === 'function' && allyStageQuestItemActive('item_royal_order');
      if ((main || ally) && Math.random() < partyDropRate(0.01)) { let got = grantPartyStageQuestDrop('item_royal_order', main); if (got.main || got.allies.length) logSys(`<span class="text-amber-300 font-bold">✦ ${partyQuestDropSubject(got)}取得了 調職命令書。</span>`); } }   // 👑 王族 50 級試煉（唯一，不受經典掉率影響，與其他職業一致）
    { let main = player.cls === 'knight' && player.trialStage === 2 && mapState.current === 'elf_grave' && (player.inv || []).reduce((s, i) => s + (i.id === 'item_elf_whisper' ? (i.cnt || 0) : 0), 0) < 10;
      let ally = mapState.current === 'elf_grave' && typeof allyStageQuestItemActive === 'function' && allyStageQuestItemActive('item_elf_whisper');
      if ((main || ally) && Math.random() < partyDropRate(0.01)) { let got = grantPartyStageQuestDrop('item_elf_whisper', main); if (got.main || got.allies.length) logSys(`<span class="text-amber-300 font-bold">✦ ${partyQuestDropSubject(got)}拾起了 精靈的私語。</span>`); } }   // 已持有 10 個則不再掉落（含鎖定件）
    if (mob.n === '魔族暗殺團') {
        { let main = player.cls === 'elf' && player.trialStage === 2 && !player.inv.some(i => i.id === 'item_sealed_intel'); let ally = typeof allyStageQuestItemActive === 'function' && allyStageQuestItemActive('item_sealed_intel'); if (main || ally) { let got = grantPartyStageQuestDrop('item_sealed_intel', main); if (got.main || got.allies.length) logSys(`<span class="text-amber-300 font-bold">✦ ${partyQuestDropSubject(got)}從魔族暗殺團身上取得了 密封的情報書。</span>`); } }
        { let main = player.cls === 'mage' && player.trialStage === 1 && !player.inv.some(i => i.id === 'item_spy_report'); let ally = typeof allyStageQuestItemActive === 'function' && allyStageQuestItemActive('item_spy_report'); if (main || ally) { let got = grantPartyStageQuestDrop('item_spy_report', main); if (got.main || got.allies.length) logSys(`<span class="text-amber-300 font-bold">✦ ${partyQuestDropSubject(got)}從魔族暗殺團身上取得了 間諜報告書。</span>`); } }
    }

    // === 🔥 炎魔友好度（隱藏值）：於魔族神殿擊殺任意敵人 +1（用於解鎖炎魔謁見所；需先完成 50 級試煉才能進入魔族神殿） ===
    if (mapState.current === 'demon_temple') player.flameAffinity = (player.flameAffinity || 0) + 1;

    // === 攻城敵人：1% 機率額外掉落一件「攜帶物」（抽法同潘朵拉，裝備可能已強化）===
    if (mob.siegeEnemy && !mob.trollPlayer && !mob.siegeV2) pledgeBonusDrop(mob);   // 城戰 V2 守軍由城戰獎勵系統結算，不沿用 V1 的 1% 攜帶物掉落
    if (mob.trollPlayer) {   // 😤 v3.5.59 白目玩家：擊殺→仇恨解除；10% 裝備掉落（經驗/金幣 0）
        if (!mob._siegePlayer && player.trollPlayers) player.trollPlayers = player.trollPlayers.filter(t => t && t.n !== mob.n);
        if (!mob._siegePlayer && typeof pvpReleaseAlignLock === 'function') pvpReleaseAlignLock(mob.n);
        logSys(`<span class="text-amber-300 font-bold">你擊敗了 ${_trollDefeatNameHtml(mob)}，${_trollDefeatEnding()}</span>`);
        pledgeBonusDrop(mob, (typeof playerNpcDropRate === 'function') ? playerNpcDropRate(mob) : 0.10);   // ⚖️ v3.6.16 噴裝率依該 NPC 性向值 10%~3%（越邪惡越高·js/04 playerNpcDropRate）
        if (typeof playerNpcRelicDrop === 'function') playerNpcRelicDrop(mob);   // 🏺 v3.6.11 玩家 NPC 額外 0.001% 掉落隨機遺物（獨立判定·不排擠上方 10% 攜帶物）
    }

    // === 🐉 v3.7.56 四大龍：擊敗各有 10% 機率掉落「頑皮幼龍蛋」／「淘氣幼龍蛋」（兩顆獨立判定・不受經典掉率影響・可重複取得）===
    if (['安塔瑞斯', '法利昂', '巴拉卡斯', '林德拜爾'].includes(mob.n)) {
        if (Math.random() < partyDropRate(0.10)) {
            gainItem('item_dragon_egg', 1);
            logSys('<span class="text-amber-300 font-bold">✦ 你從巨龍的殘骸中拾起了一顆「頑皮幼龍蛋」——它似乎在呼喚著什麼……</span>');
        }
        if (Math.random() < partyDropRate(0.10)) {
            gainItem('item_dragon_egg2', 1);
            logSys('<span class="text-sky-300 font-bold">✦ 你從巨龍的殘骸中拾起了一顆「淘氣幼龍蛋」——蛋殼裡傳來調皮的騷動……</span>');
        }
    }

    // === 怪物專屬掉落（依「怪物掉落資料.md」）：每樣物品各自獨立判定一次 ===
    let dropList = _kbNoReward ? [] : (MOB_DROPS[mob.n] || []);   // 🔧 魔獸軍王之室：除頭目外不掉落物品
    let _dropBase = (mob._grace ? 10 : (mob._sherine ? (mob._sherineMad ? 5 : 3) : 1));   // 🔮 席琳的世界 ×3（瘋狂×5）／恩賜怪 ×10
    let _dropMult = _dropBase * classicDropMult() * partyRewardMult();   // 席琳／恩賜／模式倍率後再乘有效隊伍人數（最高 ×8）
    dropList.forEach(entry => {
        let itemId = entry[0];
        const lizardArmor = LIZARD_ARMOR_DROP_IDS.has(itemId);
        if (lizardArmor && mob.race !== '蜥蜴人') return;
        const ratePct = lizardArmor && mob.lv ? lizardArmorDropPct(mob.lv) : entry[1];
        if(!DB.items[itemId]) return;          // 該物品不存在於資料庫則略過
        if(trialDropBlocked(itemId)) return;   // 🔒 試煉兌換道具：僅本職擊殺才掉＋🔥 v3.0.78 須已接取對應試煉且未達需求數量
        if (typeof trialForced100 === 'function' && trialForced100(itemId)) { grantPartyTrialQuestDrop(itemId, 1); return; }   // 🔥 接取制試煉道具：通過閘門後 100% 掉落
        let _clMult = (mob.n === '卡瑞' && itemId === 'wpn_dragonslayer') ? 1 : trialItemDropMult(itemId);   // 🔧 v2.6.75 卡瑞·屠龍劍固定 100%（獎勵已綁「擊殺消耗四任務道具」的成本）；trialItemDropMult 現恆 1
        let _relicX2 = (DB.items[itemId].relic && typeof mainPlayerHasEquippedEffect === 'function' && mainPlayerHasEquippedEffect('relicDropX2')) ? 2 : 1;   // 幸運暴走兔腳只讀主操作玩家裝備
        let chance = partyDropRate((ratePct * _dropBase * _clMult * _relicX2) / 100);
        // 隊伍、席琳及恩賜倍率套用後，每件蜥蜴人防具仍以 0.1% 為上限。
        if (lizardArmor) chance = Math.min(chance, LIZARD_ARMOR_MAX_PCT / 100);
        if (Math.random() < chance) gainItem(itemId, 1);
    });

    // === 🔧 萬能藥稀有掉落：等級 40 以上、非血盟。一般敵人 0.01%；頭目 1%（排除夢幻之島頭目），擊殺後隨機掉落 6 種萬能藥之一 ===
    if (!_kbNoReward && !mob.siegeV2 && (mob.lv || 0) >= 40 && mob.race !== '血盟') {   // 🗝️ 軍王之室小怪／城戰 V2 守軍不進萬能藥掉落
        let _panRate = mob.boss ? (mapState.current === 'dream_island' ? 0 : 0.01) : 0.0001;   // 頭目 1%（夢幻之島頭目除外）／一般敵人 0.01%
        if (_panRate > 0 && Math.random() < partyDropRate(_panRate * classicDropMult())) {
            const _PANACEA = ['panacea_str', 'panacea_dex', 'panacea_con', 'panacea_int', 'panacea_wis', 'panacea_cha'];
            let _pid = _PANACEA[Math.floor(Math.random() * _PANACEA.length)];
            gainItem(_pid, 1);
            logSys(`<span class="text-pink-300 font-bold">✦ 罕見掉落！</span>你獲得了 <span class="text-pink-300 font-bold">${DB.items[_pid].n}</span>。`);
        }
    }

    // === 🔧 黑魔石掉落（黑暗妖精素材）：沉默洞穴周邊固定掉落（提煉魔石提高）；其餘野外/地監需學提煉魔石才掉（攻城區不掉）===
    {
        // 隊伍被動：在場且未倒地的黑暗妖精傭兵學會提煉魔石時，隊長同樣取得黑魔石掉落效果。
        let _refine = player.skills.includes('sk_dark_refine')
            || (player.allies || []).some(a => a && !a._downed && (a.curHp || 0) > 0
                && a.cls === 'dark' && a.skills && a.skills.includes('sk_dark_refine'));
        let _cdm = classicDropMult();   // 恆 1（經典與一般同掉率）；保留呼叫與其他掉落點同管線
        if (mapState.current === 'silent_outer') {
            if (Math.random() < partyDropRate((_refine ? 0.30 : 0.20) * _cdm)) gainItem('mat_blackstone2', 1);
            if (Math.random() < partyDropRate((_refine ? 0.15 : 0.10) * _cdm)) gainItem('mat_blackstone3', 1);
        } else if (_refine && typeof mapCategoryOf === 'function' && ['wild','dungeon'].includes(mapCategoryOf(mapState.current))) {   // 🔧 野外＋地監均可掉（攻城區不掉）
            if (Math.random() < partyDropRate(0.01 * _cdm))  gainItem('mat_blackstone2', 1);
            if (Math.random() < partyDropRate(0.005 * _cdm)) gainItem('mat_blackstone3', 1);
            if (Math.random() < partyDropRate(0.001 * _cdm)) gainItem('mat_blackstone4', 1);
        }
    }
    // === 🔧 銀礦石掉落（黑暗妖精製作材料）===
    {
        let _oreRates = { '石頭高崙':100, '鋼鐵高崙':100, '侏儒':50, '侏儒戰士':50, '黑騎士':50, '哈柏哥布林':50, '蜥蜴人':50 };
        let _or = _oreRates[mob.n];
        if (!_kbNoReward && _or && Math.random() < partyDropRate(_or / 100 * classicDropMult())) gainItem('mat_silverore', 1);   // 🗝️ 軍王之室小怪零產出
    }
    // === 🏛️ 聖地遺物掉落：持有死亡騎士之印記、於拉斯塔巴德區域擊敗任何怪物，0.1% 機率獲得（製作長老之室武器秘笈用） ===
    if (!_kbNoReward && player.inv.some(i => i.id === 'item_dk_insignia') && typeof mapRegionOf === 'function' && mapRegionOf(mapState.current) === 'rastabad') {   // 🗝️ 軍王之室屬 rastabad 地區→小怪必須排除，否則成為無限刷聖地遺物點
        if (Math.random() < partyDropRate(0.001 * classicDropMult())) gainItem('mat_holy_relic', 1);
    }
    // === 🔧 黑暗妖精武器掉落 ===
    { let _dwd = (typeof DARK_WEAPON_DROPS !== 'undefined') ? DARK_WEAPON_DROPS[mob.n] : null;
      if (_dwd && !_kbNoReward) _dwd.forEach(e => { if (DB.items[e[0]] && Math.random() < (e[1] * _dropMult) / 100) gainItem(e[0], 1); }); }
    // === 🔧 三階黑暗精靈水晶掉落 ===
    { let _dcd = (typeof DARK_CRYSTAL_DROPS !== 'undefined') ? DARK_CRYSTAL_DROPS[mob.n] : null;
      if (_dcd && !_kbNoReward) _dcd.forEach(e => { if (DB.items[e[0]] && Math.random() < (e[1] * _dropMult) / 100) gainItem(e[0], 1); }); }
    // === 🐉 龍騎士掉落（任務道具／書板／鎖鏈劍）：僅龍騎士主玩家擊殺時判定 ===
    { let _drd = (typeof DRAGON_DROPS !== 'undefined') ? DRAGON_DROPS[mob.n] : null;   // 🐉 龍騎士掉落表改為全職可掉（書板/鎖鏈劍·就算不能裝備也掉）；妖魔搜索文件等試煉道具由 trialDropBlocked 限定 dragon＋接取制
      if (_drd && !_kbNoReward) _drd.forEach(e => { if (!DB.items[e[0]] || trialDropBlocked(e[0])) return;
          if (typeof trialForced100 === 'function' && trialForced100(e[0])) { grantPartyTrialQuestDrop(e[0], 1); return; }   // 🔥 v3.0.78 接取制試煉道具：100% 掉落
          if (Math.random() < (e[1] * _dropBase * partyRewardMult() * trialItemDropMult(e[0])) / 100) gainItem(e[0], 1); }); }   // 🐉 龍騎士試煉道具（trialItemDropMult 恆 1）
    // === ⚔️ 戰士技能印記掉落（全職可掉·僅戰士可學）===
    { let _wrd = (typeof WARRIOR_DROPS !== 'undefined') ? WARRIOR_DROPS[mob.n] : null;
      if (_wrd && !_kbNoReward) _wrd.forEach(e => { if (!DB.items[e[0]] || trialDropBlocked(e[0])) return;   // 🔥 v3.0.78 戰士試煉道具（若列於此表）同樣吃接取制閘門
          if (typeof trialForced100 === 'function' && trialForced100(e[0])) { grantPartyTrialQuestDrop(e[0], 1); return; }
          if (Math.random() < (e[1] * _dropMult) / 100) gainItem(e[0], 1); }); }
    // 🔮 記憶水晶掉落（幻術士法術書·全職可掉，獨立 roll·與 MOB_DROPS 並存）
    { let _memd = (typeof MEM_DROPS !== 'undefined') ? MEM_DROPS[mob.n] : null;
      if (_memd && !_kbNoReward) _memd.forEach(e => { if (DB.items[e[0]] && Math.random() < (e[1] * _dropMult) / 100) gainItem(e[0], 1); }); }
    // 🎴 卡片掉落（血盟標籤以外·一般＝經典機率·不乘 classicDropMult·一律進背包不自動賣）
    if (!_kbNoReward && typeof rollCardDrops === 'function') rollCardDrops(mob);   // 🗝️ 軍王之室小怪零產出（小怪固定 5 秒無限重生＝卡片無限刷）

    // === 區域額外掉落：眠龍洞穴1~3樓(zone_15/16/17) / 妖精森林周邊(zone_01) 所有怪物 ===
    // 粗糙的米索莉塊 / 元素石各 2%，學會「世界樹的呼喚」則各 3%；精靈玉維持 20% / 30%
    if (!_kbNoReward && AREA_BONUS_MAPS.includes(mapState.current)) {   // 🗝️ 軍王之室小怪零產出
        let hasWorldTree = player.skills.includes('sk_elf_worldtree');
        AREA_BONUS_ITEMS.forEach(itemId => {
            let baseRate = (itemId === 'new_item_195') ? (hasWorldTree ? 0.30 : 0.20) : (hasWorldTree ? 0.03 : 0.02);
            let bonusRate = baseRate * _dropMult;   // 🔮 席琳的世界×3
            if(DB.items[itemId] && Math.random() < Math.min(1, bonusRate)) gainItem(itemId, 1);
        });
    }

    // === 🔮 席琳結晶：席琳的世界限定掉落（固定機率，不吃掉落倍率）===
    // 🦴 v3.1.71 用戶改制（原「等級分段表＋四大龍10%」全數取代）；⚠️v3.1.79 用戶釐清單位＝「百分比」：
    //    機率＝0.001%×怪物等級（頭目＝0.01%×頭目等級）→ Lv100 頭目＝1%（原誤植為小數比例·Lv100 頭目變 100% 必掉）。
    //    瘋狂的席琳世界再 ×3。結晶＝遺骸的唯一產出來源（NPC 伊奧：1 顆換 1 件指定部位遺骸）。
    if (!_kbNoReward && mob._sherine) {   // 🗝️ 軍王之室小怪零產出
        let _cr = (mob.boss ? 0.0001 : 0.00001) * (mob.lv || 1) * (mob._sherineMad ? 3 : 1);
        if (_cr > 0 && Math.random() < partyDropRate(_cr * classicDropMult())) {
            gainItem('sherine_crystal', 1);
            logSys(`<span class="c-sherine font-bold">✦✦ 席琳結晶 從 ${mob.n} 的殘骸中浮現！✦✦</span>`);
        }
    }
    
    } finally {
        _combatSrc = _svKillSrc;   // 🩹 v3.3.25 還原擊殺前的來源情境（寵物/召喚/傭兵 tick 的 _dps 歸屬不受污染）
        _sherineLootCtx = null;   // 🔮 掉落判定結束，清除上下文（try/finally：縱使中途拋例外也必清，杜絕 _tradLootCtx 殘留洩漏到兌換/任務/其他 forceNormal=false 獎勵）
        _tradLootCtx = false;     // 🏛️ 傳統模式掠奪上下文一併關閉
        _vfxLootCtx = false;      // ✨ VFX：擊殺掉落上下文一併關閉
        _lootMobInfo = null;      // 🐾 掉落來源怪物上下文一併關閉（杜絕殘留洩漏到兌換/任務其他 gainItem）
    }
    renderMobs();
    updateUI();
    if(isSiegeArea(mapState.current)) mapState.suppressSiegeBoss = false;   // 攻城區擊殺後，重生開始可出現城門/守護塔(10%)
    handleSiegeKill(mob);   // 攻城戰：擊殺計數 + 城門/守護塔判定
    if ((mob.boss || mob._infernoRole === 'hunter' || (mob.trollPlayer && !mob._siegePlayer)) && !player.dead) saveGame();   // 頭目／追獵者／PVP玩家擊殺後存檔：保護稀有掉落與一小時密語排程
    if (_kbRoom && mob.boss && !player.dead) {   // 🔧 軍王之室：擊敗頭目並取得掉落後，於清算時傳送回村/回城（🏛️ 雙BOSS祭壇：場上不再有其他存活BOSS時才算全滅）
        let _krm = KING_ROOMS[mapState.current];
        if (!_krm.dual || !mapState.mobs.some(m => m && m.boss && !m._dead && m.uid !== mob.uid)) state._kbVictory = true;
    }
    if (state.prideClimb && mob.boss && !player.dead) state._prideAdvance = true;   // 🗼 攀登中擊敗頭目(樓梯/潔尼斯)：於清算時前進樓層或結算
    if (state.oblivion === 'travel' && mob.boss && !player.dead) state._oblivionAdvance = true;   // 🏝️ 途中擊敗傳送門「遺忘之島」：清算時進入本島
    if (state.antharas && mob.boss && !player.dead) state._antAdvance = mob.n;   // 🐉 v3.7.57 侵蝕的安塔瑞斯巢穴：擊敗區域頭目→清算時推進下一區/結算通關（存怪名以辨識最終階；變身中間階在本函式頂端已被 transformTo 攔截不會到這）
    // 🔧 架構#2：不在此處位移輸送帶（呼叫點可能正在迭代怪物陣列）。
    // tick 內的擊殺延後到 gameLoop 的 settleDeadMobs()；手動操作則立即清算。
    // ⚠️ v3.5.94 必須放在 _kbVictory/_prideAdvance/_oblivionAdvance 三旗標設定「之後」：settleDeadMobs 正是這三個旗標的消費者，
    //    先呼叫的話手動擊殺頭目的傳送/進樓/上島會被延後一個 tick 到 gameLoop 才處理，與上一行「手動操作則立即清算」的承諾不符。
    if (!state.inTick) settleDeadMobs();
}

// 🔧 架構#2：統一清算所有已標記死亡的怪。⚠️v2.7.47 取消輸送帶遞補（用戶要求）：死亡怪原格清空、存活怪不移動位置（固定站位）；
//    空格交回 tick 出怪迴圈依格序(0→4)重排程新怪。目標死亡→-1，由 getTarget 依 [0,1,2,3,4] 自動鎖定下一個活著的位置。
function settleDeadMobs() {
    let changed = false;
    // 🆕 v2.7.47 取消死亡遞補（輸送帶壓實）：怪物死亡→原格清空(null)、存活怪維持原位不移動；空格交回出怪迴圈依格序(0→4)重新排程新怪。
    //    目標死亡→targetIdx=-1，下一 tick getTarget 自動鎖定「最早出生(_born 最小·場上存活最久)」的活怪（v3.0.11 由格位序改為出生序）。存活的目標位置不變（免 uid 重映射）。
    let _tgtDied = mapState.targetIdx >= 0 && mapState.mobs[mapState.targetIdx] && mapState.mobs[mapState.targetIdx]._dead;
    for (let i = 0; i < mapState.mobs.length; i++) {
        if (mapState.mobs[i] && mapState.mobs[i]._dead && !mapState.mobs[i]._infernoReviveAt) { mapState.mobs[i] = null; if (mapState.spawnAt) mapState.spawnAt[i] = null; changed = true; }
    }
    if (_tgtDied) mapState.targetIdx = -1;
    if (typeof npcClanGroupBattleActive === 'function' && npcClanGroupBattleActive() &&
        typeof npcClanGroupBattleFill === 'function') npcClanGroupBattleFill();
    if (typeof wcMassTauntGroupBattleActive === 'function' && wcMassTauntGroupBattleActive() &&
        typeof wcMassTauntGroupBattleFill === 'function') wcMassTauntGroupBattleFill();
    if (changed) renderMobs();
    // 🔧 軍王之室：擊敗頭目（掉落已於 killMob 發放）後處理；補跑期間延後到回到即時再執行。
    //   身上仍有「軍王的鑰匙」→ 留在室內，清空全部怪物，5 秒後消耗 1 把鑰匙從頭復活軍王；
    //   無鑰匙 → 傳送回村/回城（原行為）。
    if (state._kbVictory) {   // 🔧 背景/離線補跑(ff)時也照常結算，達成掛機自動刷新
        state._kbVictory = false;
        let _krm = KING_ROOMS[mapState.current];
        let _keyId = (_krm && _krm.key) || 'item_king_key';
        let _keyNm = DB.items[_keyId] ? DB.items[_keyId].n : '鑰匙';
        let _hasKey = _krm && player.inv.some(i => i.id === _keyId && (i.cnt || 1) >= 1);
        if (_hasKey) {
            mapState.mobs = [null, null, null, null, null];
            mapState.spawnAt = [null, null, null, null, null];
            mapState.targetIdx = -1;
            state._kbRespawnAt = state.ticks + 50;   // 5 秒（50 tick）後復活（2026-06 用戶調整 15 秒→5 秒）
            if (!state.ff) { renderMobs(); updateUI(); }   // 補跑期間不逐次刷新，跑完由 gameLoop 統一刷新
            logSys(`<span class="text-amber-300 font-bold">⚔ ${_krm.dual ? '兩位神祇' : '軍王'}已倒下！室內怪物盡數消散…</span> 5 秒後將消耗 <span class="text-amber-300">1 把${_keyNm}</span>，${_krm.dual ? '神祇' : '軍王'}再度甦醒。`);
        } else {
            kbVictoryTeleport();
        }
    }
    // 🗼 傲慢之塔攀登：擊敗樓梯→前往下一層；擊敗 F10 頭目→開放2~10樓並結算
    if (state._prideAdvance) {
        state._prideAdvance = false;
        prideOnBossKill();
    }
    // 🏝️ 遺忘之島途中：擊敗傳送門後於清算時進入本島
    if (state._oblivionAdvance) {
        state._oblivionAdvance = false;
        oblivionOnPortalKill();
    }
    // 🐉 侵蝕的安塔瑞斯巢穴：擊敗區域頭目後於清算時推進
    if (state._antAdvance) {
        let _an = state._antAdvance; state._antAdvance = false;
        antharasOnBossKill(_an);
    }
}
// 🔧 魔獸軍王之室：擊敗巴蘭卡後的傳送（目的地同「回村/回城」按鈕：攻城獲勝→獲勝城池城堡，否則→上一個待過的安全區·無紀錄回起始村）
function kbVictoryTeleport() {
    logSys('<span class="text-amber-300 font-bold">⚔ 你擊敗了軍王！封印之力消散，將你送回了安全之地。</span>');
    let _kingRegion = (typeof mapRegionOf === 'function') ? mapRegionOf(mapState.current) : null;   // 🗝️ 傳送前先取得軍王之室所屬地區
    setMapSelectors(siegeVictoryActive() ? victoryCityCfg().castle : getLastTown());   // 🏘️ v3.0.94 與「回村」按鈕一致：回上一個待過的安全區
    changeMap(true);   // force：略過受控狀態檢查與鑰匙消耗
    // 🗝️ 清掉該地區的最後位置記憶，避免下次在下拉選同地區時自動重進 BOSS 房並白扣一把鑰匙
    //    （舊寫法寫 lastMapByCat.special，分類改用 MAP_REGIONS 後已無此鍵＝死碼）
    if (!player.lastMapByCat) player.lastMapByCat = {};
    if (_kingRegion) delete player.lastMapByCat[_kingRegion];
    saveGame();        // 傳送後存檔，使重新載入時人物位於村莊（而非已清空的BOSS房）
}
// 🔧 軍王之室：等待 5 秒後消耗 1 把「軍王的鑰匙」，從頭重生中央軍王與兩側小怪；沒鑰匙則保險傳送回村/回城
function kbRoomRespawn() {
    let _kr = KING_ROOMS[mapState.current];
    if (!_kr) { state._kbRespawnAt = null; return; }
    let _keyId = _kr.key || 'item_king_key';
    let _keyNm = DB.items[_keyId] ? DB.items[_keyId].n : '鑰匙';
    let _ki = player.inv.findIndex(i => i.id === _keyId && (i.cnt || 1) >= 1);
    if (_ki < 0) { kbVictoryTeleport(); return; }   // 等待期間鑰匙意外用罄：傳送回村/回城
    let _kit = player.inv[_ki];
    if ((_kit.cnt || 1) > 1) _kit.cnt -= 1; else player.inv.splice(_ki, 1);
    if (_kr.dual) { _kr.bosses.forEach((bid, k) => spawnMob(k)); }   // 🏛️ 雙BOSS祭壇：兩隻BOSS同時復活
    else { spawnMob(1); spawnMob(0); spawnMob(2); }                  // 中央軍王 + 兩側小怪，全新滿血
    mapState.spawnAt = [null, null, null, null, null];
    mapState.targetIdx = -1;
    logSys(`<span class="text-amber-300 font-bold">你消耗了 1 把 ${_keyNm}，${_kr.dual ? '兩位神祇' : '軍王'}再度甦醒！</span>`);
    if (!state.ff) { renderTabs(true); renderMobs(); updateUI(); saveGame(); }   // 🔧 補跑期間不逐次刷新/存檔，跑完由 gameLoop 統一處理（避免大量 localStorage 寫入）
}

// ======================= 🗼 傲慢之塔：攀登 / 排名 =======================
// 排名/攀登狀態存於 state（非存檔；重載一律回城，避免重載刷分）
// 傳送禁用：排名模式一律禁止；11F+ 樓層區間需持有對應支配符（dom）。2~10 攀登/farming 不限制。
function prideTeleportBlocked() {
    if (state.riftRun) return true;   // 🌀 時空裂痕：禁止傳送（單一戰場，避免洗怪/逃頭目刷時間）
    if (state.prideRanked) return true;
    let cur = mapState.current;
    if (typeof cur === 'string') {
        let m = cur.match(/^pride_(\d+)_\d+$/);
        if (m) { let tier = parseInt(m[1]); if (tier >= 11 && !prideHasTalisman(tier, ['dom'])) return true; }
    }
    return false;
}
// 進入指定攀登樓層（pride_fN）：複製 changeMap 戰鬥進場流程（補跑期間不操作 DOM）
function enterPrideFloor(n) {
    if (typeof mercenaryRoleBattleBlocked === 'function' && mercenaryRoleBattleBlocked('pride_f' + n)) return false;
    saveSiegeBossHp();
    mapState.current = 'pride_f' + n;
    player.lastBattleMap = mapState.current;   // 🗼 記錄攀登位置：回村後點「出發」會被導回傲慢之塔1樓（見 departToLastBattle）
    state.prideFloor = n;
    mapState.mobs = [null, null, null, null, null];
    state._kbRespawnAt = null;
    mapState.forceBoss = false;
    mapState.targetIdx = -1;
    let t0 = state.ticks;
    mapState.spawnAt = [t0 + 70, t0 + 50, t0 + 90];
    mapState.suppressSiegeBoss = true;
    if (typeof auditReset === 'function') auditReset();
    try { if (typeof closeWarehouseWindow === 'function') closeWarehouseWindow(); } catch (e) {}   // 🏦 v3.5.94 本函式複製 changeMap 的戰鬥進場流程但不經過 changeMap→浮動倉庫視窗(position:fixed·z-index 72·不隨 town-view 隱藏)會殘留到狩獵區並遮住 battle-view，故比照 js/11 changeMap「離開安全區」分支一併關閉
    if (!state.ff) {
        let mapPanel = document.getElementById('town-view').parentElement;
        document.getElementById('battle-view').classList.remove('hidden');
        document.getElementById('combat-log-panel').classList.remove('hidden');
        document.getElementById('town-view').classList.add('hidden');
        document.getElementById('town-view').classList.remove('flex');
        mapPanel.classList.remove('flex-1', 'overflow-hidden');
        logSys(`<span class="text-rose-200 font-bold">--- 傲慢之塔 ${n}F ---</span>`);
        renderMobs();
        syncMapSelectors();
        updateUI();
    }
}
// 從入口按鈕開始攀登（ranked=排名模式）：自 2F 起
function startPrideClimb(ranked) {
    if (typeof mercenaryRoleBattleBlocked === 'function' && mercenaryRoleBattleBlocked('pride_f2')) return;
    if (player.statuses && (player.statuses.stone > 0 || player.statuses.paralyze > 0 || player.statuses.freeze > 0 || player.statuses.stun > 0 || player.statuses.sleep > 0)) {
        logSys('你目前無法行動（石化／麻痺／冰凍／暈眩），無法進入傲慢之塔。'); return;
    }
    state.prideClimb = true;
    state.prideRanked = !!ranked;
    state.prideFloor = 2;
    state.prideStartMs = Date.now();
    logSys(ranked
        ? '<span class="text-amber-300 font-bold">🏆 排名挑戰開始！</span><span class="text-amber-200"> 即使持有支配符也無法使用傳送術與瞬間移動卷軸；回村或擊敗 100 樓頭目時結算。</span>'
        : '<span class="text-rose-300 font-bold">🗼 你踏入傲慢之塔，開始向上攀登……</span>');
    enterPrideFloor(2);
    saveGame();
}
// 攀登中擊敗頭目（樓梯／F10 潔尼斯）後：前進樓層或結算
function prideOnBossKill() {
    let floor = state.prideFloor || 2;
    let isBossFloor = (floor % 10 === 0);   // 10 的倍數樓層擊敗的是該樓頭目；其餘擊敗的是「往上層的樓梯」
    if (isBossFloor) {
        if (floor === 10) player.prideBeatJenis = true;   // 首次擊敗潔尼斯女王：開放 2~10 樓直接挑戰
        logSys(`<span class="text-amber-300 font-bold">⚔ 你擊敗了 傲慢之塔 ${floor} 樓的頭目！</span>` + (floor === 10 ? '<span class="text-amber-200"> 傲慢之塔 2~10 樓 已開放，可於入口直接挑戰。</span>' : ''));
    }
    let next = floor + 1;
    if (DB.maps['pride_f' + next]) {   // 下一層已開放 → 前進
        logSys(isBossFloor
            ? `<span class="text-rose-300 font-bold">封印解除，你前往 傲慢之塔 ${next}F！</span>`
            : `<span class="text-rose-300 font-bold">你踏上往上層的樓梯，前往 傲慢之塔 ${next}F！</span>`);
        enterPrideFloor(next);
        if (!state.ff) saveGame();
    } else {   // 下一層尚未開放（目前最高 F20）→ 結算並送回入口
        prideRecord(floor);
        prideEndClimb(`<span class="text-rose-200">你已抵達目前開放樓層的頂端（${floor}F），被送回了傲慢之塔入口。（更高樓層敬請期待後續更新）</span>`);
    }
}
// 結束攀登：送回傲慢之塔入口
function prideEndClimb(msg) {
    state.prideClimb = false; state.prideRanked = false; state.prideFloor = 0;
    setMapSelectors('town_pride');
    changeMap(true);
    if (msg) logSys(msg);
    saveGame();
}

// ======================= 🏝️ 遺忘之島：旅程 =======================
// 由海音 NPC 依斯巴搭船開始（費用 10 萬金幣）；先進入「遺忘之島途中(野外)」隨機遭遇，
// 擊敗傳送門「遺忘之島」後進入「遺忘之島」本島。旅程狀態存於 state.oblivion（不存檔；重載一律回村）。
function enterOblivionMap(mapKey) {
    if (typeof mercenaryRoleBattleBlocked === 'function' && mercenaryRoleBattleBlocked(mapKey)) return false;
    saveSiegeBossHp();
    mapState.current = mapKey;
    player.lastBattleMap = mapKey;
    mapState.mobs = [null, null, null, null, null];
    state._kbRespawnAt = null;
    mapState.forceBoss = false;
    mapState.targetIdx = -1;
    let t0 = state.ticks;
    mapState.spawnAt = [t0 + 70, t0 + 50, t0 + 90];
    mapState.suppressSiegeBoss = true;
    if (typeof auditReset === 'function') auditReset();
    try { if (typeof closeWarehouseWindow === 'function') closeWarehouseWindow(); } catch (e) {}   // 🏦 v3.5.94 同 enterPrideFloor：不經 changeMap 的戰鬥進場，浮動倉庫視窗必須一併關閉，否則可從依斯巴帶進遺忘之島
    if (!state.ff) {
        let mapPanel = document.getElementById('town-view').parentElement;
        document.getElementById('battle-view').classList.remove('hidden');
        document.getElementById('combat-log-panel').classList.remove('hidden');
        document.getElementById('town-view').classList.add('hidden');
        document.getElementById('town-view').classList.remove('flex');
        mapPanel.classList.remove('flex-1', 'overflow-hidden');
        logSys(`<span class="text-cyan-200 font-bold">--- ${mapKey === 'oblivion_island' ? '遺忘之島' : '遺忘之島途中'} ---</span>`);
        renderMobs();
        syncMapSelectors();
        updatePrideFloorIndicator();
        updateUI();
    }
}
// 由依斯巴搭船：扣 10 萬金幣，進入「遺忘之島途中」
function startOblivion() {
    if (typeof mercenaryRoleBattleBlocked === 'function' && mercenaryRoleBattleBlocked('oblivion_travel')) return;
    if (player.statuses && (player.statuses.stone > 0 || player.statuses.paralyze > 0 || player.statuses.freeze > 0 || player.statuses.stun > 0 || player.statuses.sleep > 0)) {
        logSys('你目前無法行動（石化／麻痺／冰凍／暈眩），無法出發。'); return;
    }
    if ((player.gold || 0) < 100000) { logSys('<span class="text-red-400">金幣不足（前往遺忘之島需 100,000 金幣）。</span>'); return; }
    player.gold -= 100000;
    state.oblivion = 'travel';
    state._oblivionAdvance = false;
    logSys('<span class="text-cyan-300 font-bold">⛵ 你搭上依斯巴的船，前往遺忘之島……</span><span class="text-cyan-200"> 旅途中無法選擇地圖，也無法使用傳送術與瞬間移動卷軸。</span>');
    enterOblivionMap('oblivion_travel');
    updateUI();
    saveGame();
}
// ======================= 🐉 侵蝕的安塔瑞斯巢穴（v3.7.57 副本）=======================
// 由威頓村 NPC 多魯嘉貝爾進入；4 區推進（入口→通道→深處→棲息地），擊敗各區頭目自動深入，
// 擊敗「被侵蝕的瘋狂安塔瑞斯」通關→自動回威頓村。每個角色每日可通關 1 次；擔任主戰或實際出戰傭兵都會消耗該角色次數（UTC+8 凌晨 12 點重置·失敗/離開不耗次數）。
// 狀態存於 state.antharas（1~4·不存檔＝重載回村視同失敗）；區內禁傳送術/瞬移卷軸（js/07/08）；進場複用 enterOblivionMap（泛用戰鬥進場）。
const ANTHARAS_AREAS = ['antharas_nest_1', 'antharas_nest_2', 'antharas_nest_3', 'antharas_lair'];
const ANTHARAS_AREA_NAMES = { antharas_nest_1: '侵蝕的安塔瑞斯巢穴入口', antharas_nest_2: '侵蝕的安塔瑞斯巢穴通道', antharas_nest_3: '侵蝕的安塔瑞斯巢穴深處', antharas_lair: '侵蝕的安塔瑞斯棲息地' };
const ANTHARAS_AREA_BOSS = { antharas_nest_1: 'ant_kama_flame_king', antharas_nest_2: 'ant_kama_nan_king', antharas_nest_3: 'ant_kama_king', antharas_lair: 'ant_antharas_eroded' };
const ANTHARAS_ROLE_DAY_KEY = 'fb5_antharas_role_clear_day_v2_';
function antharasDayKey() { return Math.floor((Date.now() + 8 * 3600000) / 86400000); }   // 🕛 UTC+8 日鍵（凌晨 12 點翻日）
function antharasRoleRef(role, slotN) {
    if (!role || !role.cls) return null;
    let slot = String(slotN == null ? '' : slotN);
    let seed = String(role.enSeed || '').trim();
    let identity = seed
        ? 'seed|' + seed
        : ['legacy', slot, role.name || '', role.cls || ''].join('|');
    return {
        role: role,
        slot: slot,
        name: role.name || role._allyName || ('存檔 ' + (slot || '?')),
        identity: identity,
        classicMode: !!role.classicMode,
        savedDay: Math.max(0, Math.floor(Number(role.antharasClearDay) || 0))
    };
}
function antharasRoleClearKey(ref) {
    return ANTHARAS_ROLE_DAY_KEY + (ref.classicMode ? 'classic_' : 'normal_') + encodeURIComponent(ref.identity);
}
function antharasRoleClearDay(ref) {
    if (!ref) return 0;
    let sharedDay = Math.max(0, Math.floor(Number(_lsGet(antharasRoleClearKey(ref))) || 0));
    return Math.max(ref.savedDay, sharedDay);
}
function antharasForgetRoleClear(role, slotN) {
    let ref = antharasRoleRef(role, slotN);
    if (!ref) return;
    _lsRemove(antharasRoleClearKey(ref));
}
function antharasPartyParticipants() {
    let refs = [], seen = new Set();
    let add = (role, slotN) => {
        let ref = antharasRoleRef(role, slotN);
        if (!ref || seen.has(ref.identity)) return;
        seen.add(ref.identity); refs.push(ref);
    };
    add(player, currentSlot);
    (player.allies || []).forEach(a => { if (a && a._slot != null) add(a, a._slot); });
    return refs;
}
function antharasPartyUsedToday() {
    let today = antharasDayKey();
    return antharasPartyParticipants().filter(ref => antharasRoleClearDay(ref) === today);
}
function antharasClearedToday() {
    let ref = antharasRoleRef(player, currentSlot);
    let cleared = antharasRoleClearDay(ref) === antharasDayKey();
    if (cleared && Number(player.antharasClearDay) !== antharasDayKey()) player.antharasClearDay = antharasDayKey();
    return cleared;
}
function antharasClaimDailyClear() {
    let today = antharasDayKey();
    let refs = antharasPartyParticipants();
    let used = refs.filter(ref => antharasRoleClearDay(ref) === today);
    if (used.length) return { ok: false, names: used.map(ref => ref.name), storageError: false };

    let written = [];
    for (let ref of refs) {
        let key = antharasRoleClearKey(ref);
        let oldValue = _lsGet(key);
        if (!_lsSet(key, String(today))) {
            written.reverse().forEach(rec => {
                try {
                    if (rec.oldValue == null) _lsRemove(rec.key);
                    else _lsSet(rec.key, rec.oldValue);
                } catch (e) {}
            });
            return { ok: false, names: [], storageError: true };
        }
        written.push({ key: key, oldValue: oldValue });
    }
    refs.forEach(ref => { ref.role.antharasClearDay = today; });
    player.antharasClearDay = today;   // 保留角色欄位，讓匯出與舊版仍能辨識主戰角色的通關日。
    return { ok: true, names: refs.map(ref => ref.name), storageError: false };
}
function antharasEnter() {   // NPC 多魯嘉貝爾「進入副本」：守衛＝已在副本/控場中/每日已通關
    if (state.antharas) { logSys('你已身在侵蝕的安塔瑞斯巢穴之中。'); return; }
    if (typeof mercenaryRoleBattleBlocked === 'function' && mercenaryRoleBattleBlocked('antharas_nest_1')) return;
    if (player.statuses && (player.statuses.stone > 0 || player.statuses.paralyze > 0 || player.statuses.freeze > 0 || player.statuses.stun > 0 || player.statuses.sleep > 0)) {
        logSys('你目前無法行動（石化／麻痺／冰凍／暈眩），無法進入。'); return;
    }
    let used = antharasPartyUsedToday();
    if (used.length) {
        logSys(`<span class="text-amber-300">隊伍中的 ${used.map(ref => ref.name).join('、')} 今日已通關；請更換或解散已使用次數的傭兵後再進入（UTC+8 凌晨 12 點重置）。</span>`);
        return;
    }
    state.antharas = 1; state._antAdvance = false;
    logSys('<span class="text-amber-300 font-bold">🐉 你踏入了侵蝕的安塔瑞斯巢穴……</span><span class="text-amber-200"> 區內無法選擇地圖，也無法使用傳送術與瞬間移動卷軸；擊敗各區頭目將自動深入。</span>');
    enterOblivionMap('antharas_nest_1');
    try { if (!document.getElementById('item-modal').classList.contains('hidden')) closeModal(); } catch (e) {}
    updateUI(); saveGame();
}
function antharasOnBossKill(bossName) {   // 清算時呼叫：最終階＝通關回村；其餘＝推進下一區
    if (!state.antharas) return;
    if (bossName === '被侵蝕的瘋狂安塔瑞斯') {
        state.antharas = 0; state._antAdvance = false;
        logSys('<span class="text-amber-300 font-bold">🏆 你擊敗了被侵蝕的瘋狂安塔瑞斯，淨化了巢穴！</span>主戰角色與本次出戰傭兵的今日通關次數均已消耗，自動返回威頓村。');
        setMapSelectors('town_witon'); changeMap(true);
        if (!state.ff) saveGame();
        return;
    }
    let next = Math.min(ANTHARAS_AREAS.length, (state.antharas || 1) + 1);
    state.antharas = next;
    let key = ANTHARAS_AREAS[next - 1];
    logSys(`<span class="text-amber-300 font-bold">🐉 頭目倒下，你繼續深入——${ANTHARAS_AREA_NAMES[key]}。</span>`);
    enterOblivionMap(key);
    if (!state.ff) saveGame();
}
// ---------- 🐉 助戰者系統：由「未雇傭的存檔角色」指定最多 4 位（護衛/抵抗/精準/破壞各 1）·增益僅主玩家（js/02 消費·快照制） ----------
const ANT_HELPER_ROLES = { guard: '護衛', resist: '抵抗', precision: '精準', destroy: '破壞' };
const ANT_HELPER_DESC = {
    guard: '主玩家額外獲得指定傭兵 10% MR 的傷害減免（最高 20%）',
    resist: '主玩家額外獲得指定傭兵 100% 的地屬性抗性（最高 +30）',
    precision: '主玩家額外獲得指定傭兵 5% 等級的額外命中（最高 +20）',
    destroy: '主玩家額外獲得指定傭兵 5% 的近距離傷害、遠距離傷害、魔法傷害、額外魔法點數（每項最高 +20）'
};
function antharasHelperSlots() { let h = player.antharasHelpers || {}; return Object.keys(h).map(k => h[k] && String(h[k].slot)).filter(Boolean); }
function _antReadSlotStats(slotN) {   // 輕量讀取存檔位角色能力快照（不建 ally 物件·不動存檔·同模式限定）
    try {
        let raw = _saveUnwrap(_lzGet('lineage_idle_save_' + String(slotN))).payload;
        if (!raw) return null;
        let p = JSON.parse(raw).p;
        if (!p || !p.cls) return null;
        if (!!p.classicMode !== !!player.classicMode) return null;
        let d = p.d || {};
        return { slot: String(slotN), enSeed: p.enSeed || ('legacy|' + (p.name || '') + '|' + p.cls), name: p.name || ('存檔' + slotN), lv: p.lv || 1, mr: d.mr || 0, resEarth: d.resEarth || 0,
                 meleeDmg: d.meleeDmg || 0, rangedDmg: d.rangedDmg || 0, magicDmg: d.magicDmg || 0, sp: (d.intSp || 0) + (d.itemSp || 0) };
    } catch (e) { return null; }
}
function antharasHelperAssign(role, slotN) {
    if (!ANT_HELPER_ROLES[role]) return;
    player.antharasHelpers = player.antharasHelpers || {};
    if (player.allies && player.allies.some(a => a && String(a._slot) === String(slotN))) { logSys('<span class="text-red-400">該角色已受僱為傭兵，請先解僱再指定為助戰者。</span>'); return; }
    if (antharasHelperSlots().includes(String(slotN))) { logSys('<span class="text-red-400">該角色已擔任其他職務的助戰者。</span>'); return; }
    let snap = _antReadSlotStats(slotN);
    if (!snap) { logSys('<span class="text-red-400">該存檔位沒有可用的同模式角色。</span>'); return; }
    player.antharasHelpers[role] = snap;
    logSys(`<span class="text-emerald-300">已指定 ${snap.name}（Lv.${snap.lv}）擔任「${ANT_HELPER_ROLES[role]}」助戰者。</span>`);
    calcStats(); saveGame(); updateUI();
    let _c = document.getElementById('interaction-content'); if (_c) renderDorugaBell(_c);
}
function antharasHelperRemove(role) {
    if (!player.antharasHelpers || !player.antharasHelpers[role]) return;
    logSys(`已解除「${ANT_HELPER_ROLES[role]}」助戰者 ${player.antharasHelpers[role].name}。`);
    delete player.antharasHelpers[role];
    calcStats(); saveGame(); updateUI();
    let _c = document.getElementById('interaction-content'); if (_c) renderDorugaBell(_c);
}
function antharasRefreshHelpers() {   // 每次對話重讀來源存檔；刪角／同位重創(enSeed 改變)即解除
    let h = player.antharasHelpers || {};
    let changed = false, removed = [];
    Object.keys(ANT_HELPER_ROLES).forEach(role => {
        let cur = h[role]; if (!cur) return;
        let fresh = _antReadSlotStats(cur.slot);
        if (!fresh || (cur.enSeed && fresh.enSeed && cur.enSeed !== fresh.enSeed)) {
            removed.push(`${ANT_HELPER_ROLES[role]}：${cur.name || ('存檔' + cur.slot)}`);
            delete h[role]; changed = true; return;
        }
        if (JSON.stringify(cur) !== JSON.stringify(fresh)) { h[role] = fresh; changed = true; }
    });
    if (changed) {
        player.antharasHelpers = h;
        calcStats(); saveGame(); updateUI();
    }
    if (removed.length) logSys(`<span class="text-amber-300">助戰來源角色已刪除或重建，已自動解除：${removed.join('、')}。</span>`);
}
function renderDorugaBell(div) {   // 🐉 NPC 多魯嘉貝爾：進入副本＋助戰者設定
    antharasRefreshHelpers();
    let usedToday = antharasPartyUsedToday();
    let cleared = usedToday.length > 0;
    let hired = (player.allies || []).filter(Boolean).map(a => String(a._slot));
    let used = antharasHelperSlots();
    let avail = (typeof allySlotList === 'function' ? allySlotList() : []).filter(s => !hired.includes(String(s)) && !used.includes(String(s)) && _antReadSlotStats(s));
    let h = player.antharasHelpers || {};
    let rows = Object.keys(ANT_HELPER_ROLES).map(role => {
        let cur = h[role];
        let curTxt = cur ? `<span class="text-emerald-300 font-bold">${cur.name}</span><span class="text-slate-400">（Lv.${cur.lv}·存檔${cur.slot}）</span> <button onclick="antharasHelperRemove('${role}')" class="btn bg-rose-800 hover:bg-rose-700 border-rose-600 text-xs px-2 py-0.5 rounded">解除</button>`
                         : (avail.length ? avail.map(s => { let st = _antReadSlotStats(s); return `<button onclick="antharasHelperAssign('${role}','${s}')" class="btn bg-slate-700 hover:bg-slate-600 border-slate-500 text-xs px-2 py-0.5 rounded">${st.name} Lv.${st.lv}</button>`; }).join(' ') : '<span class="text-slate-500">（沒有可指定的未雇傭角色）</span>');
        return `<div class="mb-2"><div class="font-bold text-amber-200">${ANT_HELPER_ROLES[role]}</div><div class="text-xs text-slate-400 mb-1">${ANT_HELPER_DESC[role]}</div><div>${curTxt}</div></div>`;
    }).join('');
    div.innerHTML = `
      <div class="text-sm space-y-3">
        <div class="text-slate-300">被侵蝕的龍之巢穴就在村外的地底深處。每個角色每天可擔任主戰或傭兵通關一次；成功時主戰與所有出戰傭兵都會消耗今日次數（UTC+8 凌晨 12 點重置），挑戰失敗不消耗。區內無法選擇地圖，也無法使用傳送術與瞬間移動卷軸。</div>
        ${cleared ? `<div class="text-xs text-amber-300">今日已使用次數：${usedToday.map(ref => ref.name).join('、')}</div>` : ''}
        <button onclick="antharasEnter()" ${cleared ? 'disabled' : ''} class="btn w-full font-bold py-2 rounded ${cleared ? 'bg-slate-700 border-slate-600 opacity-60 cursor-not-allowed' : 'bg-amber-700 hover:bg-amber-600 border-amber-500'}">${cleared ? '隊伍有角色今日已通關' : '🐉 進入 侵蝕的安塔瑞斯巢穴'}</button>
        <div class="border-t border-slate-700 pt-2"><div class="font-bold text-amber-300 mb-2">助戰者設定（最多 4 位·未雇傭角色）</div><div class="text-xs text-slate-400 mb-2">每次對話都會依來源角色的最新存檔刷新助戰能力；若角色遭刪除或在同一存檔位重建，將自動解除。助戰限制只套用目前角色的傭兵名單，不影響同模式其他角色。</div>${rows}</div>
      </div>`;
}
// ---------- 🐉 地龍之魔眼（slot:eye·eyePetrify）：被石化時觸發（js/04 石化分支呼叫） ----------
function antEyeTryTrigger() {
    let e = player.eq && player.eq.eye; if (!e) return false;
    let dd = DB.items[e.id]; if (!dd || !dd.eyePetrify) return false;
    if ((player._eyePetrifyCdUntil || 0) > state.ticks) return false;   // 每 1 小時最多觸發 1 次
    player.statuses.stone = 0;                       // 解除石化
    player._eyePetrifyUntil = state.ticks + 6000;    // 10 分鐘增益＋石化免疫
    player._eyePetrifyCdUntil = state.ticks + 36000; // 1 小時冷卻
    logCombat('<span class="font-bold" style="color:#fcd34d;text-shadow:0 0 6px #b45309;">【地龍之魔眼】</span>魔眼睜開，石化瞬間崩解！10 分鐘內免疫石化，額外傷害／額外命中／ER +5。', 'player-special');
    calcStats();
    return true;
}
// ---------- 🐉 萊利的輔佐官：安塔瑞斯材料→積分（同模式角色共通桶·_lz 存檔類）＋「多魯嘉7世傳家之寶」（10 積分/次·committed RNG） ----------
const ANT_POINT_VALUES = { mat_antharas_scale: 1, mat_antharas_bone: 2, mat_antharas_claw: 3, mat_antharas_blood: 4, mat_antharas_flesh: 5, mat_antharas_fang: 6, mat_antharas_eye: 7 };
function _antPointsKey() { return 'lineage_idle_antharas_points' + modeSuffix(!!player.classicMode); }
function antPointsGet() { return Math.max(0, parseInt(_lzGet(_antPointsKey()) || '0', 10) || 0); }
function antPointsAdd(n) { let v = antPointsGet() + Math.floor(n); _lzSet(_antPointsKey(), String(Math.max(0, v))); return v; }
function antPointsExchange(itemId) {   // 兌換身上全部該材料
    let per = ANT_POINT_VALUES[itemId]; if (!per) return;
    let inst = player.inv.find(i => i.id === itemId && (i.cnt || 0) > 0);
    if (!inst) { logSys('<span class="text-red-400">身上沒有這種材料。</span>'); return; }
    let cnt = inst.cnt || 1;
    player.inv = player.inv.filter(i => i.uid !== inst.uid);
    let total = antPointsAdd(per * cnt);
    logSys(`<span class="text-emerald-300">兌換 ${DB.items[itemId].n} ×${cnt} → 積分 +${per * cnt}（目前 ${total} 分）。</span>`);
    saveGame(); updateUI(); renderTabs();
    let _c = document.getElementById('interaction-content'); if (_c) renderRileyAide(_c);
}
// 傳家之寶獎池（機率%·總和100）：裝備類 10% 機率附加祝福
const ANT_HEIRLOOM_POOL = [
    ['gold_1m', 20],
    ['rng_water', 6], ['rng_earth', 6], ['rng_wind', 6], ['rng_fire', 6],
    ['wpn_demon_axe', 4], ['wpn_ori_dagger', 4], ['wpn_official_2h', 4], ['wpn_dual_silver', 4], ['wpn_chain_destroyer', 4],
    ['wpn_qigu_obsidian', 4], ['wpn_steel_manawand_red', 4], ['wpn_steel_manawand_blue', 4], ['wpn_rotten_longbow', 4],
    ['arm_ancient_dragonscale_wind', 3], ['arm_ancient_dragonscale_fire', 3], ['arm_ancient_dragonscale_earth', 3], ['arm_ancient_dragonscale_water', 3],
    ['armguard_archer', 3], ['armguard_fighter', 3],
    ['rng_sage', 0.5], ['acc_thebes_horus', 0.5], ['acc_thebes_anubis', 0.5], ['blt_thebes_osiris', 0.5]
];
function antHeirloomOpen() {
    if (antPointsGet() < 10) { logSys('<span class="text-red-400">積分不足（開啟一次需 10 積分）。</span>'); return; }
    _lzSet(_antPointsKey(), String(antPointsGet() - 10));
    player.antHeirSeq = (player.antHeirSeq || 0) + 1;   // 🔒 committed RNG：序號入存檔·SL 不可重抽
    let r = _seededFloat(player.enSeed + '|antheir|' + player.antHeirSeq) * 100, acc = 0, pick = null;
    for (let i = 0; i < ANT_HEIRLOOM_POOL.length; i++) { acc += ANT_HEIRLOOM_POOL[i][1]; if (r < acc) { pick = ANT_HEIRLOOM_POOL[i][0]; break; } }
    if (!pick) pick = 'gold_1m';
    if (pick === 'gold_1m') {
        player.gold += 1000000;
        logSys('<span class="text-yellow-300 font-bold">📦 多魯嘉7世傳家之寶：1,000,000 金幣！</span>');
    } else {
        gainItem(pick, 1);
        let dd = DB.items[pick];
        if (dd && (dd.type === 'wpn' || dd.type === 'arm' || dd.type === 'acc') && _seededFloat(player.enSeed + '|antheirb|' + player.antHeirSeq) < 0.10) {
            let inst = player.inv.slice().reverse().find(i => i.id === pick);
            if (inst) { inst.bless = true; logSys('<span class="text-cyan-300 font-bold">✨ 寶物受到祝福！</span>'); }
        }
        logSys(`<span class="text-yellow-300 font-bold">📦 多魯嘉7世傳家之寶：</span>獲得 <span class="text-amber-200">${dd ? dd.n : pick}</span>！`);
    }
    saveGame(); updateUI(); renderTabs();
    let _c = document.getElementById('interaction-content'); if (_c) renderRileyAide(_c);
}
function renderRileyAide(div) {
    let rows = Object.keys(ANT_POINT_VALUES).map(id => {
        let have = player.inv.filter(i => i.id === id).reduce((s, i) => s + (i.cnt || 0), 0);
        return `<div class="flex items-center justify-between mb-1"><span>${DB.items[id].n} <span class="text-slate-400 text-xs">+${ANT_POINT_VALUES[id]}分/個·持有 ${have}</span></span><button onclick="antPointsExchange('${id}')" ${have ? '' : 'disabled'} class="btn text-xs px-2 py-0.5 rounded ${have ? 'bg-slate-700 hover:bg-slate-600 border-slate-500' : 'bg-slate-800 border-slate-700 opacity-50 cursor-not-allowed'}">兌換全部</button></div>`;
    }).join('');
    let pts = antPointsGet();
    div.innerHTML = `
      <div class="text-sm space-y-3">
        <div class="text-amber-300 font-bold">目前積分：${pts}（同一模式角色共通累積）</div>
        <div class="border border-slate-700 rounded p-2">${rows}</div>
        <button onclick="antHeirloomOpen()" ${pts >= 10 ? '' : 'disabled'} class="btn w-full font-bold py-2 rounded ${pts >= 10 ? 'bg-purple-700 hover:bg-purple-600 border-purple-500' : 'bg-slate-700 border-slate-600 opacity-60 cursor-not-allowed'}">📦 開啟 多魯嘉7世傳家之寶（10 積分）</button>
        <div class="text-xs text-slate-400">依機率獲得金幣、四靈戒指、各式名武具、古代龍鱗盔甲、古代臂甲，稀有時甚至有賢者之戒與底比斯遺產；若是裝備，有一成機率附加祝福。</div>
      </div>`;
}
// 擊敗傳送門「遺忘之島」後：進入遺忘之島本島
function oblivionOnPortalKill() {
    state.oblivion = 'island';
    logSys('<span class="text-cyan-300 font-bold">🏝️ 迷霧散去，你發現了遺忘之島！</span>');
    enterOblivionMap('oblivion_island');
    if (!state.ff) saveGame();
}
// 依斯巴：港口搭船 UI
function renderIsbaTravel(el) {
    el.innerHTML = `
        <div class="flex flex-col gap-3 p-1">
            <div class="text-slate-300 text-sm leading-relaxed">依斯巴：要搭船前往遺忘之島嗎？那是一座被迷霧籠罩的孤島……航程中無法選擇地圖，也無法使用傳送。</div>
            <div class="flex items-center justify-between gap-2 bg-slate-800/60 border border-slate-600 rounded p-3">
                <div class="text-sm text-slate-200 leading-relaxed">前往 <span class="text-cyan-300 font-bold">遺忘之島</span><br><span class="text-xs text-slate-400">費用：100,000 金幣（目前持有：${(player.gold||0).toLocaleString()}）</span></div>
                <button class="btn bg-cyan-700 hover:bg-cyan-600 border-cyan-500 py-2 px-4 font-bold shrink-0" onclick="startOblivion()">⛵ 前往遺忘之島</button>
            </div>
        </div>`;
}
// 紀錄結算：更新本次紀錄與最高紀錄（更高樓層優先；同樓層比時間短）
//   席琳的世界 與 一般 兩種狀態各自獨立計算（席琳期間中途無法切換，故以結算當下的狀態歸類）
function prideRecord(floor) {
    let key = sherineWorldActive() ? 'prideRankSherine' : 'prideRank';
    if (!player[key]) player[key] = { best: null, last: null, isNew: false };
    let r = player[key];
    let ms = state.prideStartMs ? (Date.now() - state.prideStartMs) : 0;
    r.last = { floor: floor, ms: ms };
    let b = r.best;
    if (!b || floor > b.floor || (floor === b.floor && ms < b.ms)) {
        r.best = { floor: floor, ms: ms };
        r.isNew = true;
    } else {
        r.isNew = false;
    }
}

// ======================= 🌀 時空裂痕（Spacetime Rift）=======================
// 單一戰場、時間制：停留越久 → 抽怪等級範圍越高、頭目越多。狀態存於 state（非存檔，重載回村）。
// 進入消耗 1 顆 龜裂之核(mat_crack_core)；離開以「停留時間」記入排名並產生待領獎勵（潘朵拉權重抽 1 件）。
const RIFT_DRAGONS = ['antaras', 'fafurion', 'valakas', 'lindvior'];           // 四大龍：30 分後才入池、場上至多 1 隻
const RIFT_DRAGON_NAMES = ['安塔瑞斯', '法利昂', '巴拉卡斯', '林德拜爾'];
function riftCoreCount() { return player.inv.reduce((s, i) => s + (i.id === 'mat_crack_core' ? (i.cnt || 1) : 0), 0); }
function enterRift() {
    if (typeof mercenaryRoleBattleBlocked === 'function' && mercenaryRoleBattleBlocked('rift_battle')) return;
    if (player.statuses && (player.statuses.stone > 0 || player.statuses.paralyze > 0 || player.statuses.freeze > 0 || player.statuses.stun > 0 || player.statuses.sleep > 0)) {
        logSys('你目前無法行動（石化／麻痺／冰凍／暈眩），無法進入時空裂痕。'); return;
    }
    if (player.riftRewardMs != null) { logSys('<span class="text-amber-300">請先在時空裂痕入口「領取獎勵」，才能再次進入。</span>'); return; }
    let _ci = player.inv.findIndex(i => i.id === 'mat_crack_core' && (i.cnt || 1) >= 1);
    if (_ci < 0) { logSys('<span class="text-red-400">需要 1 顆 龜裂之核 才能進入時空裂痕（希培利亞村莊・巴特爾，以時空裂痕碎片×100 製作）。</span>'); return; }
    let _c = player.inv[_ci]; if ((_c.cnt || 1) > 1) _c.cnt -= 1; else player.inv.splice(_ci, 1);
    renderTabs(true);
    state.riftRun = true;
    state.riftStartMs = Date.now();
    state.riftBossDue = Date.now() + 300000;   // 首隻強制頭目在 5 分鐘
    enterRiftMap();
    saveGame();
}
function enterRiftMap() {   // 仿 enterPrideFloor 的戰鬥進場（不走 changeMap，避免清掉 riftRun）
    if (typeof mercenaryRoleBattleBlocked === 'function' && mercenaryRoleBattleBlocked('rift_battle')) return false;
    saveSiegeBossHp();
    mapState.current = 'rift_battle';
    player.lastBattleMap = 'rift_battle';
    mapState.mobs = [null, null, null, null, null];
    state._kbRespawnAt = null;
    mapState.forceBoss = false;
    mapState.targetIdx = -1;
    let t0 = state.ticks;
    mapState.spawnAt = [t0 + 30, t0 + 15, t0 + 45];
    mapState.suppressSiegeBoss = true;
    if (typeof auditReset === 'function') auditReset();
    try { if (typeof closeWarehouseWindow === 'function') closeWarehouseWindow(); } catch (e) {}   // 🏦 v3.5.94 同 enterPrideFloor：不經 changeMap 的戰鬥進場，浮動倉庫視窗必須一併關閉，否則可帶進時空裂痕
    if (!state.ff) {
        let mapPanel = document.getElementById('town-view').parentElement;
        document.getElementById('battle-view').classList.remove('hidden');
        document.getElementById('combat-log-panel').classList.remove('hidden');
        document.getElementById('town-view').classList.add('hidden');
        document.getElementById('town-view').classList.remove('flex');
        mapPanel.classList.remove('flex-1', 'overflow-hidden');
        try { applyAreaBackground(); } catch (e) {}
        logSys('<span class="font-bold" style="color:#c4b5fd;">--- 🌀 你撕開時空，踏入了裂痕…… ---</span>');
        renderMobs();
        syncMapSelectors();
        updateUI();
    }
}
function riftEndRun() {   // 離開裂痕：記排名 + 產生待領獎勵
    if (!state.riftRun) return;
    let stayMs = Math.max(0, Date.now() - (state.riftStartMs || Date.now()));
    riftRecord(stayMs);
    player.riftRewardMs = stayMs;
    state.riftRun = false; state.riftStartMs = 0; state.riftBossDue = 0;
    logSys(`<span class="font-bold" style="color:#c4b5fd;">🌀 你離開了時空裂痕，本次停留 ${fmtPrideTime(stayMs)}。請至時空裂痕入口「領取獎勵」。</span>`);
}
function riftEvacuate() {   // 🌀 主動撤離：與戰死等價（照樣記停留時間＋產生待領獎勵），只是不死、回到入口
    if (!state.riftRun) return;
    if (player.statuses && (player.statuses.stone > 0 || player.statuses.paralyze > 0 || player.statuses.freeze > 0 || player.statuses.stun > 0 || player.statuses.sleep > 0)) {
        logSys('你目前無法行動（石化／麻痺／冰凍／暈眩），無法撤離。'); return;
    }
    riftEndRun();            // 記排名 + 產生待領獎勵 + 清 state.riftRun
    setMapSelectors('town_rift');
    changeMap(true);         // 回入口安全區：補滿 HP/MP、清狀態、渲染領獎按鈕
    saveGame();
}
function riftRecord(ms) {
    let key = sherineWorldActive() ? 'riftRankSherine' : 'riftRank';
    if (!player[key]) player[key] = { best: null, last: null, isNew: false };
    let r = player[key];
    r.last = { ms: ms };
    if (!r.best || ms > r.best.ms) { r.best = { ms: ms }; r.isNew = true; } else { r.isNew = false; }
}
function claimRiftReward() {
    if (player.riftRewardMs == null) { logSys('<span class="text-slate-400">目前沒有可領取的時空裂痕獎勵。</span>'); return; }
    let stayMin = Math.floor(player.riftRewardMs / 60000);
    let itemId = drawRiftReward(stayMin);
    player.riftRewardMs = null;
    if (itemId && DB.items[itemId]) {
        gainItem(itemId, 1);
        logSys(`<span class="text-amber-300 font-bold">🎁 時空裂痕獎勵（停留 ${stayMin} 分）：</span>你獲得了 <span class="${DB.items[itemId].c || 'text-white'} font-bold">${DB.items[itemId].n}</span>！`);
    } else {
        logSys('<span class="text-slate-400">這次的時空裂痕未凝聚出任何獎勵。</span>');
    }
    saveGame();
    // 🌀 修：時空裂痕入口已改為「地圖告示 NPC → 浮動視窗」(openTownFloatWindow → renderRiftEntrance 畫進 #interaction-content)，
    //    renderTownNPCs 只重畫地圖並把 #town-npc-container 收合、不再產生入口內容 → 舊寫法刷不到浮動視窗，
    //    導致領獎後按鈕仍停在「（可領取）」、龜裂之核持有數也不更新（純顯示誤導，riftRewardMs 守衛已防重複領取）。
    //    改為就地重繪浮動視窗內容；⚠️ renderRiftEntrance 是 appendChild（不自行清空），必須先清空否則會疊出第二份入口。
    let _c = document.getElementById('interaction-content');
    if (_c) { _c.innerHTML = ''; renderRiftEntrance(_c); }
    updateUI();
}
function drawRiftReward(stayMin) {   // 潘朵拉權重抽 1 件：<30分排除權重1物品；≥30分納入、權重=max(1,分鐘-30)；非權重1物品不額外×2
    let includeW1 = stayMin >= 30;
    let w1w = includeW1 ? Math.max(1, stayMin - 30) : 0;   // 30分→1、1小時(60分)→30
    let total = 0, pool = [];
    for (let id in DB.items) {
        if (DB.items[id].eff === 'card') continue;   // 怪物卡只進黑市／收購 NPC，不加入裂痕獎勵池
        let w = DB.items[id].gachaWeight;
        if (w === undefined) w = 100;
        if (w <= 0) continue;
        if (w === 1) { if (!includeW1) continue; w = w1w; }
        total += w; pool.push({ id: id, w: w });
    }
    if (total <= 0) return null;
    let rand = lootRng('rift') * total, acc = 0;   // 🎲 committed RNG（防 SL 重抽裂痕停留領取獎勵）
    for (let it of pool) { acc += it.w; if (rand <= acc) return it.id; }
    return pool[pool.length - 1].id;
}
// 時空裂痕出怪：依停留時間動態抽「等級範圍內」怪物（沿用既有怪定義，故經驗/掉落正常）
// 🌀 時空裂痕難度遞增：停留滿 30 分後，每多 1 整分鐘，怪物「攻擊力與技能傷害」+20%（線性·僅 rift_battle 內生效；30分=×1、31分=×1.2、60分=×7）
function riftDamageMult() {
    if (!state.riftRun) return 1;
    let minutes = Math.floor((Date.now() - (state.riftStartMs || Date.now())) / 60000);
    return 1 + 0.2 * Math.max(0, minutes - 30);
}
// 🔮 席琳的世界：怪物強化＋恩賜（spawnMob 與 spawnRiftMob 共用單一事實來源；時空裂痕也吃席琳世界）
function applySherineBuff(idx) {
    let _m = mapState.mobs[idx];
    if (!_m) return;
    // 攻城區與血盟敵人除外，其餘怪物強化＋報酬翻倍
    if (sherineWorldActive() && !isSiegeArea(mapState.current) && _m.race !== '血盟') {
        let _mad = sherineMadActive();   // 🔮 瘋狂的席琳世界：更高倍率（值＝[一般/瘋狂]）
        _m.hp = Math.floor(_m.hp * (_mad ? 5 : 3)); _m.curHp = _m.hp;   // HP×[3/5]
        _m.ac = (_m.ac || 0) - (_m.boss ? 20 : 10);                    // 🔮 席琳 AC：頭目 −20、一般怪 −10（2026-07 用戶改：原 ×1.5/1.75 把近戰命中壓到 ~10%·改固定值·瘋狂與一般同值）
        let _baseMr = Math.max(0, Number(_m.mr) || 0);
        _m.mr = Math.floor(_mad
            ? _baseMr + Math.min(_baseMr, 200)                           // 瘋狂：原始 MR＋min(原始 MR, 200)，避免高 MR 頭目被 ×3 壓到近乎魔法免疫
            : _baseMr * 1.5);                                           // 一般：MR×1.5
        _m.exp = Math.floor((_m.exp || 0) * (_mad ? 10 : 5));           // 經驗×[5/10]
        _m.goldMin = Math.floor((_m.goldMin || 0) * (_mad ? 10 : 5));   // 金錢×[5/10]
        _m.goldMax = Math.floor((_m.goldMax || 0) * (_mad ? 10 : 5));
        _m.hit = Math.floor((_m.hit || 0) * (_mad ? 2 : 1.5));          // 命中×[1.5/2]
        _m.dr = (_m.dr || 0) + Math.floor((_m.lv || 1) / 3);            // 額外減傷：等級/3（兩者相同）
        _m._sherine = true;   // 一般攻擊傷害×[2/3]、技能最終傷害×[2/3]、掉落×[3/5]、掉落附帶席琳詞綴／套裝效果
        if (_mad) _m._sherineMad = true;   // 🔮 瘋狂旗標：供傷害/掉落/結晶/套裝效果倍率分流
        if (player.sherineInferno && _m.race !== '建築' && infernoActive() && infernoNatural(_m)) {
            _m._infernoNatural = true;
            infernoWorldSpawn(idx, _m);
            infernoRollTraits(_m);
        }
    }
}
// 🔮 席琳的恩賜：席琳的世界中每次刷新 1% 機率讓場上一隻怪獲得恩賜（血盟除外）
//  一般席琳＝原版：每 3 分鐘最多一次、場上同時僅一隻、頭目(王)不被祝福；🔥 瘋狂席琳：無 3 分鐘冷卻、無「同時一隻」限制、頭目(王)亦可被祝福
function applySherineGrace(idx) {
    let _mad = sherineMadActive();   // 🔥 瘋狂席琳：無冷卻、無「同時一隻」、含頭目；一般席琳維持原版三限制
    if (sherineWorldActive() && !isSiegeArea(mapState.current)
        && mapState.mobs[idx] && mapState.mobs[idx].race !== '血盟'
        && (_mad || state.ticks >= (mapState.graceCdAt || 0))
        && (_mad || !mapState.mobs.some(m => m && m._grace))
        && Math.random() < 0.01) {
        let _gc = mapState.mobs.filter(m => m && !m._dead && m.curHp > 0 && m.race !== '血盟' && !m._infernoNoReward && !m._grace && (_mad || !m.boss));   // 一般：排除頭目；瘋狂：含頭目；!m._grace：已恩賜的怪不可再被選中（防瘋狂模式對同一隻 boss 重複 ×10 HP 爆炸）
        if (_gc.length) {
            let g = _gc[Math.floor(Math.random() * _gc.length)];
            g._grace = true;
            g.hp = Math.floor(g.hp * 10); g.curHp = g.hp;        // HP×10 並完全恢復
            g.exp = Math.floor((g.exp || 0) * 10);
            g.goldMin = Math.floor((g.goldMin || 0) * 10);
            g.goldMax = Math.floor((g.goldMax || 0) * 10);
            if (!_mad) mapState.graceCdAt = state.ticks + 1800;  // 3 分鐘冷卻只在一般席琳設定（瘋狂無冷卻）
            logSys(`<span class="grace-badge font-bold">✦ 席琳的恩賜降臨！</span><span class="c-sherine font-bold">${g.n}</span><span class="text-red-300"> 獲得了席琳的力量……擊敗它以奪取豐厚的報酬！</span>`);
        }
    }
}
function spawnRiftMob(idx) {
    let elapsedSec = (Date.now() - (state.riftStartMs || Date.now())) / 1000;
    let inc = Math.floor(elapsedSec / 30);                 // 每 30 秒範圍 +1
    let minLv = Math.min(40, 1 + inc);                     // 最低封頂 40
    let maxLv = Math.min(100, 40 + inc);                   // 最高封頂 100
    let isBoss;
    if (elapsedSec >= 1200) {                              // 20 分後：每次 50/50 抽一般/頭目
        isBoss = Math.random() < 0.5;
    } else {                                               // 20 分內：一般怪為主，每 5 分鐘強制一隻頭目（不限場上頭目數）
        if (Date.now() >= (state.riftBossDue || Infinity)) { isBoss = true; state.riftBossDue = Date.now() + 300000; }
        else isBoss = false;
    }
    let mobId = pickRiftMob(isBoss, minLv, maxLv, elapsedSec) || pickRiftMob(!isBoss, minLv, maxLv, elapsedSec);
    if (!mobId) return;
    let base = DB.mobs[mobId];
    mapState.mobs[idx] = { ...base, curHp: base.hp, uid: uid(), _born: ++_mobBornSeq, _magCd: {}, justHit: false, st: newMobStatus() };
    applySherineBuff(idx);   // 🔮 時空裂痕也吃席琳世界：怪物強化＋_sherine（詞綴／×3掉／×2傷由 _sherine 帶動）；須在 initHardSkin 前
    if (mapState.mobs[idx].hard) initHardSkin(mapState.mobs[idx]);
    applySherineGrace(idx);   // 🔮 席琳的恩賜（1% 機率）
    if (base.boss && typeof vfxBossEntrance === 'function') { try { vfxBossEntrance(mapState.mobs[idx]); } catch (e) {} }   // 🐉 v3.4.95 時空裂痕頭目也播出場特效（函式內部吃 _vfxMute → 補跑不播）
    if (!state.ff) renderMobs();
}
// 🌅 變身鏈「非第一階」id 集合（transformTo 的目標·載入時建一次）：裂痕動態抽怪排除用
const _TRANSFORM_STAGE_IDS = (() => { const s = new Set(); for (const k in DB.mobs) { const t = DB.mobs[k] && DB.mobs[k].transformTo; if (t) s.add(t); } return s; })();
function pickRiftMob(boss, minLv, maxLv, elapsedSec) {
    let dragonOnField = mapState.mobs.some(m => m && RIFT_DRAGON_NAMES.includes(m.n));
    let pool = [];
    for (let id in DB.mobs) {
        let m = DB.mobs[id];
        if (!m || typeof m.lv !== 'number') continue;
        if (!!m.boss !== !!boss) continue;
        if (m.lv < minLv || m.lv > maxLv) continue;
        if (m.siegeEnemy || m.pledgeEnemy || m.race === '建築' || id === 'kari') continue;   // 排除攻城/血盟/建築/卡瑞
        if (_TRANSFORM_STAGE_IDS.has(id)) continue;   // 🌅 審查修：變身鏈中間/最終階（九尾/殺生石）不獨立入裂痕池——要打就從第一階（玉藻）開打，防最終階掉落表被跳關白拿
        if (RIFT_DRAGONS.includes(id)) {
            if (elapsedSec < 1800) continue;     // 四大龍：30 分後才入池
            if (dragonOnField) continue;          // 場上至多 1 隻四大龍
        }
        pool.push(id);
    }
    if (!pool.length) return null;
    return pool[Math.floor(Math.random() * pool.length)];
}
function renderRiftEntrance(container) {
    let rankBlock = (r, sherine) => {
        r = r || { best: null, last: null, isNew: false };
        let lastTxt = r.last ? `停留時間 ${fmtPrideTime(r.last.ms)}` : '尚無紀錄';
        let bestTxt = r.best ? `停留時間 ${fmtPrideTime(r.best.ms)}` : '尚無紀錄';
        let newBadge = (r.isNew && r.best) ? ' <span class="text-yellow-300 font-bold animate-pulse">new</span>' : '';
        let titleCls = sherine ? 'c-sherine' : 'text-amber-300';
        let bodyCls = sherine ? 'text-green-300' : 'text-slate-200';
        let title = sherine ? '排名紀錄（席琳的世界）' : '排名紀錄（一般）';
        return `<div class="bg-slate-900/70 border ${sherine ? 'border-green-700/60' : 'border-slate-700'} rounded-lg p-3 text-sm leading-relaxed">
            <div class="${titleCls} font-bold mb-1">${title}</div>
            <div class="${bodyCls}">本次紀錄　${lastTxt}</div>
            <div class="${bodyCls}">最高紀錄　${bestTxt}${newBadge}</div>
        </div>`;
    };
    let cores = riftCoreCount();
    let pending = (player.riftRewardMs != null);
    let box = document.createElement('div');
    box.className = 'w-full mt-2 flex flex-col gap-3';
    box.innerHTML = `
        <button onclick="enterRift()" class="btn w-full py-4 text-xl font-bold bg-violet-800 hover:bg-violet-700 border border-violet-400 text-white shadow-lg">🌀 進入時空裂痕</button>
        <button onclick="claimRiftReward()" class="btn w-full py-4 text-xl font-bold ${pending ? 'bg-amber-700 hover:bg-amber-600 border-amber-400' : 'bg-slate-700 border-slate-500'} text-white shadow-lg">🎁 領取獎勵${pending ? '（可領取）' : '（無）'}</button>
        ${rankBlock(player.riftRank, false)}
        ${player.classicMode ? '' : rankBlock(player.riftRankSherine, true)}
        <div class="text-slate-500 text-xs">進入需消耗 <span class="text-amber-300">1 顆 龜裂之核</span>（目前持有 ${cores}）。停留越久排名越前、獎勵越好；裂痕內無法傳送，離開後須先領取上次獎勵才能再次進入。${player.classicMode ? '' : '一般與席琳的世界排名各自獨立。'}</div>`;
    container.appendChild(box);
}

function checkLvUp() {
    let up = false;
    while(player.lv < 100 && player.exp >= getExpReq(player.lv)) {
        player.exp -= getExpReq(player.lv);   // 達到「升下一等所需經驗」即扣除該需求並升一級（非累積）
        player.lv++;
        if(player.lv >= 50) player.bonus++;
        up = true;
    }
    if (up) {
        logSys(`<span class="text-yellow-400 font-bold text-lg">★★★ 升級了！目前等級 ${player.lv} ★★★</span>`);
        calcStats();
        player.hp = player.mhp; player.mp = player.mmp;
        try { vfxLevelUp(); } catch(e){}   // ✨ VFX：升級慶祝
        try { playSfx('levelup'); } catch(e){}   // 🔊 音效：升級
    }
}

// 🌑 v3.4.16 吉爾塔斯 HP 保留（統一收口·用戶：戰鬥中「離開」也適用）：離開 受詛咒的黑暗妖精聖地 的所有路徑
//    （回村/戰敗復活/切換地圖→changeMap js/11、瞬移→doTeleport js/02）皆呼叫本函式（內自帶地圖 gate·各路徑一次觸發不重複）。
//    吉爾塔斯存活「且已受傷」＋身上有 完整的召喚球 → 消耗 1 顆、記錄 player.giltasKeep={hp}（js/03 spawnMob 還原·一次性）＋系統提示；
//    沒有球 → 清除殘留紀錄（重進＝全新吉爾塔斯）；滿血未傷 → 不消耗（保留滿血＝重生等效·省球）。
function giltasKeepOnLeave() {
    if (!mapState || mapState.current !== 'cursed_dark_elf_sanctuary') return;
    let _gb = mapState.mobs && mapState.mobs.find(m => m && m.n === '吉爾塔斯' && m.curHp > 0);
    let _oi = player.inv.findIndex(i => i.id === 'item_summonorb_full' && (i.cnt || 1) >= 1);
    if (_gb && _gb.curHp < _gb.hp && _oi >= 0) {
        let _ob = player.inv[_oi];
        if ((_ob.cnt || 1) > 1) _ob.cnt -= 1; else player.inv.splice(_oi, 1);
        player.giltasKeep = { hp: Math.max(1, Math.floor(_gb.curHp)) };
        logSys(`<span class="text-cyan-300">完整的召喚球碎裂，將吉爾塔斯的傷勢（剩餘 HP ${player.giltasKeep.hp.toLocaleString()}）封印在原地——直到你再次進入前，牠不會恢復。</span>`);
        try { renderTabs(true); } catch (e) {}
    } else if (player.giltasKeep) {
        player.giltasKeep = null;   // 沒有完整的召喚球（或吉爾塔斯滿血）：清除殘留紀錄（重新進入＝全新吉爾塔斯）
    }
}
function revive() {
    player.dead = false;
    player.statuses = { stun: 0, freeze: 0, stone: 0, poison: 0, poisonDmg: 0, poisonTick: 0, burn: 0, burnDmg: 0, burnTick: 0, scald: 0, scaldDmg: 0, scaldTick: 0, bleed: 0, bleedDmg: 0, bleedTick: 0, sleep: 0, silence: 0, paralyze: 0, magicseal: 0 };  // 復活清除所有異常(含中毒/灼燒/燙傷)，避免復活後立即被持續傷害再次擊殺
    player.summon = null; player.charmed = null; player.manualCd = {}; player.hots = {}; player.buffs.sk_charm = 0;   // 🔧 v3.5.94 移除零讀取的舊制孤兒欄位 hot(單數)；團隊 HoT 休眠機制狀態一律存 hots(複數 dict)
    if (player.allies && player.allies.length) logSys('<span class="text-emerald-300">回城復活，協力傭兵仍在你身邊。</span>');   // 🔧 玩家死亡/復活不再解散傭兵，只有在傭兵公會選「解散」才會解除
    player.skills.forEach(s => { if(DB.skills[s] && DB.skills[s].summon) player.buffs[s] = 0; });   // 清除召喚 buff，避免復活後召喚消失卻長時間不自動重新召喚
    document.getElementById('btn-revive').classList.add('hidden');
    { let ip = document.getElementById('btn-revive-inplace'); if(ip) ip.classList.add('hidden'); }
    
    // 🗼 傲慢之塔：於塔中死亡回城復活 → 結束攀登（排名先依目前樓層結算）
    if (state.prideClimb) {
        if (state.prideRanked) prideRecord(state.prideFloor || 2);
        state.prideClimb = false; state.prideRanked = false; state.prideFloor = 0;
    }
    if (state.riftRun) riftEndRun();   // 🌀 裂痕內死亡：結算停留時間並產生待領獎勵
    if (state.oblivion) { state.oblivion = null; state._oblivionAdvance = false; }   // 🏝️ 旅程中死亡：回村並結束遺忘之島旅程
    if (state.antharas) { state.antharas = 0; state._antAdvance = false; logSys('<span class="text-amber-300">🐉 你在侵蝕的安塔瑞斯巢穴倒下了……挑戰失敗不消耗每日次數，隨時可再次挑戰。</span>'); }   // 🐉 v3.7.57 副本內死亡＝失敗（不耗每日次數·通關才記日鍵）
    // 🌑 v3.4.16 吉爾塔斯 HP 保留：改統一收口 giltasKeepOnLeave()——本函式尾端 changeMap(true) 會在切換地圖前觸發（回村/瞬移/切圖亦同一路徑），此處不再 inline 處理（避免雙重消耗）。
    // 👇 正確的新版起點邏輯
    let startMap = 'town_silver_knight';
    if (player.cls === 'mage') startMap = 'town_talking';
    else if (player.cls === 'elf') startMap = 'town_elf';
    else if (player.cls === 'dark') startMap = 'town_silent';
    else if (player.cls === 'illusion') startMap = 'town_hyperia';
    else if (player.cls === 'dragon') startMap = 'town_behemoth';
    else if (player.cls === 'warrior') startMap = 'town_heine';   // ⚔️ 戰士：海音
    else if (player.cls === 'royal') startMap = 'town_talking';   // 👑 王族：說話之島

    setMapSelectors(startMap);

    calcStats();
    changeMap(true);
    
    logSys(`<span class="text-green-300">一股神聖的力量將你的靈魂自虛空中召回，你在村莊甦醒了...</span>`);
    saveGame();   // 城鎮復活成功後自動存檔：固化死亡懲罰（傭兵解散、召喚清除等），避免重載又把狀態帶回
}

// 原地復活：返生術(消耗MP，無冷卻) 優先；否則用復活卷軸(消耗1張，設定15秒冷卻)。效果相同：恢復1~200 HP、不恢復MP、留在原地。
function reviveInPlace() {
    if(!player.dead) return;
    if((player.reviveScrollCd || 0) > 0) return;   // 冷卻中：返生術與復活卷軸都不可用
    let rk = DB.skills.sk_resurrection;
    let cost = rk ? player.d.getMpCost(rk.mp, rk.tier) : Infinity;
    let hasRez = player.skills.includes('sk_resurrection') && player.mp >= cost;
    let scroll = player.inv.find(i => i.id === 'scroll_revive');
    if(hasRez) {
        player.mp -= cost;   // 返生術：消耗MP，無冷卻
        logCombat('<span class="text-yellow-300 font-bold">返生術 發動！你從死亡邊緣原地復活了。</span>', 'heal');
    } else if(scroll) {
        scroll.cnt--;
        player.inv = player.inv.filter(i => i.cnt == null || i.cnt > 0);   // ⚠️ null-safe：cnt 未定義的舊存檔物品不得被當成 0 而靜默刪除
        player.reviveScrollCd = 15;   // 復活卷軸：15秒冷卻（僅存活時倒數）
        logCombat('<span class="text-yellow-300 font-bold">復活卷軸 發動！你從死亡邊緣原地復活了。</span>', 'heal');
    } else {
        return;
    }
    player.dead = false;
    player.statuses = { stun: 0, freeze: 0, stone: 0, poison: 0, poisonDmg: 0, poisonTick: 0, burn: 0, burnDmg: 0, burnTick: 0, scald: 0, scaldDmg: 0, scaldTick: 0, bleed: 0, bleedDmg: 0, bleedTick: 0, sleep: 0, silence: 0, paralyze: 0, magicseal: 0 };  // 復活清除所有異常(含中毒/灼燒/燙傷)，避免死亡迴圈
    player.hp = Math.min(player.mhp, roll(1, 200));   // 返生術/復活卷軸相同：1~200 隨機 HP、不恢復 MP
    player.summon = null; player.charmed = null; player.manualCd = {}; player.hots = {}; player.buffs.sk_charm = 0;   // 🔧 v3.5.94 移除零讀取的舊制孤兒欄位 hot(單數)；團隊 HoT 休眠機制狀態一律存 hots(複數 dict)
    player.skills.forEach(s => { if(DB.skills[s] && DB.skills[s].summon) player.buffs[s] = 0; });   // 清除召喚 buff，避免復活後召喚消失卻長時間不自動重新召喚
    document.getElementById('btn-revive').classList.add('hidden');
    { let ip = document.getElementById('btn-revive-inplace'); if(ip) ip.classList.add('hidden'); }
    calcStats(); updateUI();
    if (typeof playSelfFx === 'function') { try { playSelfFx('返生術', (typeof _partyMemberRect === 'function') ? _partyMemberRect(player) : null); } catch (e) {} }   // 🪦 v3.0.102 返生術/復活卷軸→於復活的玩家身上播返生術特效
    if (player.allies && player.allies.length) logSys('<span class="text-emerald-300">原地復活，協力傭兵仍在你身邊。</span>');
    saveGame();   // 原地復活成功後自動存檔（傭兵保留）
}

// 依條件決定是否顯示「原地復活」按鈕：未在冷卻中，且(學會返生術且MP足夠 或 持有復活卷軸)
function updateReviveInPlaceBtn() {
    let btn = document.getElementById('btn-revive-inplace');
    if(!btn) return;
    let onCd = (player.reviveScrollCd || 0) > 0;
    let rk = DB.skills.sk_resurrection;
    let cost = rk ? player.d.getMpCost(rk.mp, rk.tier) : Infinity;
    let hasRez = player.skills.includes('sk_resurrection') && player.mp >= cost;
    let hasScroll = player.inv.some(i => i.id === 'scroll_revive');
    if(player.dead && !onCd && (hasRez || hasScroll)) btn.classList.remove('hidden');
    else btn.classList.add('hidden');
}

// ===================== 異常狀態 / 召喚物 / 手動技能 引擎 =====================
