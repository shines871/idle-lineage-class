// 席琳的煉獄。難度依序疊加，掉落與怪物倍率沿用瘋狂席琳。
const INFERNO_TIERS = [
    { name: '普通', extra: '特殊怪物、區域環境與追獵者', loot: '煉獄碎片', id: 'shard', need: 3, crystals: 1 },
    { name: '困難', extra: '獵殺與軍團，怪物可能追擊低血量隊員或召來援軍', loot: '煉獄結晶', id: 'crystal', need: 1, crystals: 1 },
    { name: '地獄', extra: '亡者，部分怪物會在首次死亡後復活', loot: '煉獄寶箱', id: 'chest', need: 1, crystals: 2 },
    { name: '噩夢', extra: '混沌，精英以上怪物額外獲得一項能力', loot: '高級煉獄寶箱', id: 'rare', need: 1, crystals: 3 },
    { name: '絕望', extra: '龍威，部分一般怪物會施放四龍技能', loot: '煉獄餘燼', id: 'ember', need: 1, crystals: 5 }
];
const INFERNO_TARGET = 1500;

function infernoEnabled() {
    return !!(player && player.sherineInferno && !player.classicMode && player.lv >= 65);
}
function infernoActive() {
    if (!infernoEnabled()) return false;
    const id = mapState && mapState.current;
    return !!id && !id.startsWith('town_') && !isSiegeArea(id) &&
        !(typeof pvpArenaActive === 'function' && pvpArenaActive());
}
function infernoAtShrine() {
    return !player.classicMode && mapState.current === 'town_sherine' && !player.dead;
}
function infernoDifficulty() {
    const index = player.infernoDifficulty;
    return Number.isInteger(index) && INFERNO_TIERS[index] ? index : 0;
}

// 只在讀取舊角色時換算原獎勵階級，不帶入契約的禁藥、禁復活等限制。
function infernoLoad() {
    if (player.infernoDifficulty == null && Array.isArray(player.infernoContracts)) {
        const weights = { noPotion: 3, solo: 5, darkness: 2, undead: 3, hunt: 2, silence: 2,
            barren: 2, legion: 3, noRevive: 3, chaos: 4, dragon: 4, lastStand: 4 };
        const valid = player.infernoContracts.filter(k => typeof k === 'string' && Object.hasOwn(weights, k));
        const score = [...new Set(valid)].slice(0, 5).reduce((s, k) =>
            k === 'solo' && player.allies?.length ? s : s + weights[k], 0);
        player.infernoDifficulty = Math.min(INFERNO_TIERS.length - 1, Math.floor(score / 4));
    }
    player.infernoDifficulty = infernoDifficulty();
    delete player.infernoContracts;
    delete player.infernoAutoReturn;
    delete player.infernoTactics;
    infernoResetWorld();
    player.sherineInferno = infernoEnabled();
    if (player.sherineInferno) player.sherineWorld = player.sherineMad = false;
    const loot = player.infernoLoot || {};
    player.infernoLoot = Object.fromEntries(INFERNO_TIERS.map(({ id }) =>
        [id, Number.isSafeInteger(loot[id]) && loot[id] > 0 ? loot[id] : 0]));
}
function infernoStop() {
    if (player.sherineInferno) {
        player.sherineInferno = false;
        infernoResetWorld();
    }
    infernoUpdateHUD();
}
function toggleSherineInferno() {
    if (!infernoAtShrine() || player.lv < 65) return;
    if (infernoEnabled()) infernoStop();
    else {
        player.sherineWorld = player.sherineMad = false;
        player.sherineInferno = true;
        infernoResetWorld();
    }
    logSys(infernoEnabled() ? '【席琳的煉獄】已開啟・' + INFERNO_TIERS[infernoDifficulty()].name + '。' : '【席琳的煉獄】已關閉。');
    applySherineTheme();
    saveGame();
    renderMobs();
    const div = document.getElementById('interaction-content');
    if (div) renderSherinePray(div);
}
function infernoSetDifficulty(index) {
    if (!infernoAtShrine() || player.lv < 65 || !Number.isInteger(index) ||
        !INFERNO_TIERS[index] || index === infernoDifficulty()) return;
    player.infernoDifficulty = index;
    infernoResetWorld();
    infernoRefreshUI();
    saveGame();
}

function infernoBonusChest() {
    if (!infernoActive()) return;
    const { name, loot, id } = INFERNO_TIERS[infernoDifficulty()];
    const wallet = player.infernoLoot ??= {};
    wallet[id] = (wallet[id] || 0) + 1;
    const earnedTitle = id === 'ember' && !player.infernoTitle;
    if (earnedTitle) player.infernoTitle = true;
    logSys(`<span class="c-sherine">【${name}】討伐完成，${loot} ×1 已存入席琳神殿。${earnedTitle ? '獲得稱號「煉獄征服者」。' : ''}</span>`);
}

// 預覽和結算共用同一算法。交易鎖取得後再核對餘額，零散碎片留至下次。
function infernoExchangeTotal() {
    return INFERNO_TIERS.reduce((sum, { id, need, crystals }) =>
        sum + Math.floor((player.infernoLoot?.[id] || 0) / need) * crystals, 0);
}
function infernoExchangeAll() {
    if (!infernoAtShrine() || !player.infernoLoot) return false;
    const total = infernoExchangeTotal();
    if (!Number.isSafeInteger(total) || total <= 0) return false;
    if (!_itemTransaction) return runItemTransaction('煉獄戰利品兌換', infernoExchangeAll);
    for (const { id, need } of INFERNO_TIERS) {
        player.infernoLoot[id] = (player.infernoLoot[id] || 0) % need;
    }
    if (!gainItem('sherine_crystal', total, false, true)) _itemTransactionAbort('席琳結晶發放失敗');
    saveGame();
    _deferItemTransactionEffect(infernoRefreshUI, []);
    return true;
}

function infernoOverviewHTML() {
    const index = infernoDifficulty(), tier = INFERNO_TIERS[index], kills = player.infernoKills || 0;
    return `<div role="group" aria-label="煉獄難度" class="inf-tiers">${INFERNO_TIERS.map((t, i) =>
        `<button type="button" aria-pressed="${index === i}" onclick="infernoSetDifficulty(${i})" ${player.lv < 65 ? 'disabled' : ''}>${t.name}</button>`
    ).join('')}</div>
    <p class="inf-hint">${index ? '沿用前階挑戰，再加上' : ''}${tier.extra}。</p>
    <div class="inf-row"><span>討伐獎勵</span><b>${tier.loot} ×1</b></div>
    <div class="inf-row"><span>討伐進度</span><b>${kills >= INFERNO_TARGET ? '等待擊敗追獵者' : kills.toLocaleString('en-US') + ' / 1,500'}</b></div>
    <progress aria-label="討伐進度" max="${INFERNO_TARGET}" value="${kills}"></progress>
    ${kills ? '<p class="inf-hint">換圖、補給回村保留進度。更換難度、關閉煉獄或讀檔會重新計算。</p>' : ''}`;
}
function infernoLootHTML() {
    const total = infernoExchangeTotal();
    const rows = INFERNO_TIERS.map(({ id, loot }) => {
        const n = player.infernoLoot?.[id] || 0;
        return n ? `<span>${loot} <b>×${n}</b></span>` : '';
    }).join('');
    return `<div class="inf-loot-list">${rows || '尚無戰利品'}</div>
        <button type="button" class="btn inf-exchange" onclick="infernoExchangeAll()" ${total > 0 ? '' : 'disabled'}>
        全部兌換${total > 0 ? '・席琳結晶 ×' + total : ''}</button>
        ${player.infernoLoot?.shard % 3 ? '<p class="inf-hint">每 3 個碎片可換 1 顆席琳結晶，剩餘碎片自動保留。</p>' : ''}`;
}
function infernoShrineHTML() {
    if (player.classicMode) return '';
    const active = infernoEnabled();
    const glossary = entries => Object.values(entries).map(e => `<p><b>${e.area ? e.area+'・' : ''}${e.name}</b>　${e.desc}</p>`).join('');
    return `<section class="inf-shrine">
        <div class="inf-row"><strong>席琳的煉獄　Lv.65</strong><b>${active ? '已開啟' : '未開啟'}</b></div>
        <div id="inf-overview">${infernoOverviewHTML()}</div>
        <button type="button" class="btn inf-switch" onclick="toggleSherineInferno()" ${player.lv < 65 ? 'disabled' : ''}>${player.lv < 65 ? '等級不足（需 Lv65）' : (active ? '關閉席琳的煉獄' : '開啟席琳的煉獄')}</button>
        <h4>煉獄戰利品</h4><div id="inf-loot">${infernoLootHTML()}</div>
        <details><summary>煉獄玩法說明</summary>
            <p>沿用瘋狂席琳的怪物數值、恩賜與套裝相關掉落。攻城及決鬥不套用煉獄規則。</p>
            <p>自動選擇目標，沿用已啟用的自動技能。點怪可鎖定，再點一次解除。</p>
            <p>累積擊殺 1,500 隻自然出現的怪物後，一般狩獵區下一隻出現的普通怪會成為追獵者。擊敗後獎勵存入神殿，自動進入下一輪。援軍、分身與分裂體不計入進度。</p>
            <p>換圖、補給回村保留擊殺數。切換難度、關閉煉獄或重新讀檔會清零，已取得的戰利品不受影響。</p>
            <p>每階包含前面所有挑戰。戰利品可換成席琳結晶，向伊奧兌換遺骸。</p>
            ${INFERNO_TIERS.map(t => `<p><b>${t.name}</b>　${t.extra}。<br>${t.loot} ×${t.need} → 席琳結晶 ×${t.crystals}</p>`).join('')}
            <p>${player.infernoTitle ? '已獲得' : '首次完成絕望討伐，解鎖'}稱號「煉獄征服者」。</p>
            <details><summary>警戒與怪物能力</summary>
                <p>100 偵察兵　300 更多精英　600 結隊　1,000 討伐隊　1,500 追獵者。特殊副本不會出現討伐隊或追獵者，可回一般狩獵區繼續討伐。</p>
                ${glossary(INFERNO_TRAITS)}</details>
            <details><summary>區域環境與應對</summary><p>每輪作用 20 秒、緩和 10 秒。</p>${glossary(infernoEnvironments)}</details>
        </details>
    </section>`;
}
function infernoRefreshUI() {
    const overview = document.getElementById('inf-overview'), loot = document.getElementById('inf-loot');
    if (overview) overview.innerHTML = infernoOverviewHTML();
    if (loot) loot.innerHTML = infernoLootHTML();
    infernoUpdateHUD();
}
function infernoUpdateHUD() {
    const bar = document.getElementById('inferno-hud');
    if (!bar) return;
    const active = infernoActive();
    if (bar.hidden === active) bar.hidden = !active;
    if (!active) return;
    const info = infernoWorldInfo(), tier = INFERNO_TIERS[infernoDifficulty()];
    const progress = info.kills >= INFERNO_TARGET
        ? (infernoCanGroup(infernoField) ? '討伐追獵者' : '請至一般狩獵區討伐')
        : info.kills.toLocaleString('en-US') + ' / 1,500';
    const label = (player.infernoTitle ? '煉獄征服者' : '煉獄') + '・' + tier.name + '　' + progress + '　' + info.name;
    if (bar.textContent !== label) {
        bar.textContent = label;
        bar.title = info.stage + '　' + info.desc + '\n討伐獎勵　' + tier.loot;
    }
}
