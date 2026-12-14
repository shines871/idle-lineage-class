// 席琳的煉獄：地圖、警戒與候補怪。警戒於同次遊戲內保留，候補與環境計時只屬於本次戰場。
const infernoEnvironments = {
    dragon: { area: '龍之谷', name: '龍威', desc: '恐懼使人暈眩 0.8 秒。精神、暈眩抗性或免疫可抵抗。', hunter: '龍骨追獵者' },
    lava: { area: '火龍窟', name: '熔岩熱浪', desc: '每波灼燒 4 秒，最多累積 3 層。火抗、灼燒免疫或相消可應對。', hunter: '熔岩追獵者' },
    frost: { area: '歐瑞', name: '極寒', desc: '每波普攻間隔增加 6%，最多 18%。水抗或緩速抗性可抵抗。', hunter: '冰原追獵者' },
    depth: { area: '海音地監與海域', name: '深海壓力', desc: '施法消耗 MP 最多增加 20%。水抗可降低增幅，也可用回魔裝備。', hunter: '深海追獵者' },
    ambush: { area: '海賊島', name: '海賊伏擊', desc: '每波有 35% 機會從現有敵人召來援軍。速殺或範圍攻擊可化解。', hunter: '黑帆追獵者' },
    ivory: { area: '象牙塔', name: '魔力紊亂', desc: '攻擊施法間隔增加 20%。可用普攻或提高施法速度。', hunter: '禁咒追獵者' },
    curse: { area: '遺忘之島', name: '遠古詛咒', desc: '自己的治癒藥水恢復量減少 25%。治癒魔法與吸血仍有效。', hunter: '遺忘追獵者' },
    rot: { area: '傲慢之塔', name: '腐化', desc: '逐波累積弱化與疾病。魔法相消術或擊殺守護者可清除。', hunter: '傲慢追獵者' },
    toxic: { area: '蟻洞', name: '毒霧', desc: '每波可能中毒 4 秒。解毒術、中毒免疫、毒液化身可應對。', hunter: '毒巢追獵者' },
    shadow: { area: '拉斯塔巴德', name: '黑暗侵蝕', desc: '法師、幻術士及遠攻隊員被集火權重加倍。用嘲諷或高仇恨前衛保護。', hunter: '暗影追獵者' },
    ruin: { area: '吉爾塔斯聖地', name: '世界崩壞', desc: '每 10 秒輪換一次，怪物減免 25% 物理或魔法直擊。可搭配混合隊伍或持續傷害。', hunter: '崩壞追獵者' },
    rift: { area: '時空裂痕', name: '時間錯位', desc: '每 10 秒輪換普攻或攻擊施法間隔增加 15%。可交替使用兩者。', hunter: '時隙追獵者' },
    wild: { area: '其他狩獵地區', name: '荒野迷霧', desc: '每波有 30% 機會弱化 4 秒。異常抵抗、相消或魔法攻擊可應對。', hunter: '荒野追獵者' }
};
const INFERNO_STAGES = ['平靜', '注意', '警戒', '敵視', '討伐', '殲滅'];
const INFERNO_LIMITS = [0, 100, 300, 600, 1000, INFERNO_TARGET];
const INFERNO_ROLES = { scout: '偵察兵', guard: '護衛', healer: '治療者', assassin: '刺客', sentinel: '守護者',
    clone: '分身', split: '分裂體', reinforcement: '援軍' };

function infernoZoneId(map) {
    if (/^(dark_elf_sanctuary|cursed_dark_elf_sanctuary|collapsed_elder_council_hall)$/.test(map)) return 'ruin';
    if (/^oblivion_/.test(map)) return 'curse';
    if (/^antharas_/.test(map)) return 'dragon';
    if (/^(pirate_|elf_grave)/.test(map)) return 'ambush';
    if (/^zone_3[23]$/.test(map)) return 'toxic';
    if (/^zone_(3[789]|4[01])$/.test(map) || isHiddenArea(map)) return 'ivory';
    if (map === 'shadow_temple' || map === 'silent_outer' || map === 'hidden_cave') return 'shadow';
    if (map === 'desert') return 'lava';
    return ({ dragonvalley: 'dragon', witon: 'lava', heine: 'depth', oren: 'frost', tower: 'rot',
        rastabad: 'shadow', rift: 'rift' })[mapRegionOf(map)] || 'wild';
}

let infernoField = null;
function infernoClearField() {
    infernoField = null;
    infernoClearTargets();
}
function infernoResetWorld() {
    infernoClearField();
    player.infernoKills = 0;
}
function infernoAlertLevel() {
    const kills = player.infernoKills || 0;
    let lv = 0;
    while (lv < 5 && kills >= INFERNO_LIMITS[lv + 1]) lv++;
    return lv;
}
function infernoAlertElite() { return (player.infernoKills || 0) >= 300; }

function infernoFieldState() {
    const map = mapState.current;
    if (!infernoField || infernoField.owner !== player || infernoField.map !== map ||
        infernoField.slots !== mapState.mobs || infernoField.start > state.ticks) {
        // 固定首領與特殊任務的重生格不能插隊，也不能冒充任務首領。
        const open = !PURE_BOSS_MAPS.includes(map) && !KING_ROOMS[map] && !state.antharas &&
            !state.prideClimb && map !== 'rift_battle' && map !== 'oblivion_travel';
        infernoField = { owner: player, map, slots: mapState.mobs, open, zone: infernoZoneId(map),
            start: state.ticks, queue: [], squad: [], stacks: 0, applied: {} };
    }
    return infernoField;
}
function infernoPlayingField() {
    return infernoActive() && !mapState.current.startsWith('town_') ? infernoFieldState() : null;
}
function infernoPhase(f) { return (state.ticks - f.start) % 300; }
function infernoCalm(f) { return infernoPhase(f) >= 200; }
function infernoMagicPhase(f) {
    return infernoPhase(f) >= 100;
}
function infernoCurrentZone() {
    const f = infernoPlayingField();
    return f && !infernoCalm(f) ? f.zone : '';
}
function infernoWorldInfo() {
    const f = infernoPlayingField();
    const env = f ? infernoEnvironments[f.zone] : { name: '休息', desc: '回村會解除警戒。' };
    const level = infernoAlertLevel();
    let name = env.name;
    if (f) {
        if (infernoCalm(f)) name += '・緩和中';
        else if (f.zone === 'ruin') name += infernoMagicPhase(f) ? '・抗魔法' : '・抗物理';
        else if (f.zone === 'rift') name += infernoMagicPhase(f) ? '・施法延遲' : '・普攻延遲';
        else if (f.stacks) name += ' ×' + f.stacks;
    }
    return { name, desc: env.desc, kills: player.infernoKills || 0, level, stage: INFERNO_STAGES[level], next: INFERNO_LIMITS[level + 1] || null };
}

// 技能免費施放維持免費，先套用原有職業及裝備折扣，再計算海域增幅。
function infernoMagicCost(actor, sk, cost) {
    if (!(cost > 0) || !infernoActive()) return cost;
    const pct = infernoCurrentZone() === 'depth' ? Math.max(0, 20 - Math.floor((actor.d.resWater || 0) / 5)) : 0;
    return Math.ceil(cost * (100 + pct) / 100);
}
function infernoPotionHeal(h) {
    return infernoCurrentZone() === 'curse' ? Math.max(1, Math.floor(h * .75)) : h;
}
function infernoAttackDelay() {
    const zone = infernoCurrentZone();
    if (zone === 'frost') return 1 + .06 * infernoField.stacks;
    return zone === 'rift' && !infernoMagicPhase(infernoField) ? 1.15 : 1;
}
function infernoCastDelay() {
    const zone = infernoCurrentZone();
    if (zone === 'ivory') return 1.2;
    return zone === 'rift' && infernoMagicPhase(infernoField) ? 1.15 : 1;
}
function infernoThreatWeight(m, ent, weight) {
    if (!m || !ent || !ent.cls || !infernoActive()) return weight;
    if (m._infernoRole !== 'assassin' && infernoCurrentZone() !== 'shadow') return weight;
    const weapon = ent.eq && ent.eq.wpn && DB.items[ent.eq.wpn.id];
    return ent.cls === 'mage' || ent.cls === 'illusion' || weapon && (weapon.ranged || weapon.isBow) ? weight * 2 : weight;
}
function infernoAlive(m) { return m && !m._dead && !m._infernoReviveAt && m.curHp > 0; }
function infernoZoneResist(mob, dmg, kind) {
    if (!(dmg > 0) || !infernoActive()) return dmg;
    const zone = infernoCurrentZone();
    if (zone === 'ruin' && (kind === 'magic') === infernoMagicPhase(infernoField)) dmg *= .75;
    if (mob._infernoRole !== 'guard' && player.infernoKills >= 1000 &&
        mapState.mobs.some(m => infernoAlive(m) && m._infernoRole === 'guard' && !mobActDisabled(m))) dmg *= .85;
    return Math.max(1, Math.floor(dmg));
}

function infernoNatural(m) {
    return !!m && !m.trollPlayer && !m.noAttack && !m.siegeEnemy && m.race !== '血盟' && !m._infernoNoReward;
}
function infernoCanGroup(f) {
    return f.open && !mapState.npcClanBattle && !mapState._wcMassTauntBattle && !mapState.mobs.some(m => m && m.trollPlayer);
}
// 僅取基礎戰鬥欄位，不複製首領、詞綴、再生、掉落、擊殺或任務旗標。候補保留 12 秒，最多五名。
function infernoQueueMob(parent, kind, delayTicks) {
    const f = infernoPlayingField();
    if (!f || !infernoNatural(parent) || !infernoCanGroup(f) || f.queue.length >= 5) return false;
    const hp = Math.max(1, Math.floor(parent.hp * (parent.boss ? .1 : kind === 'split' ? .25 : .45)));
    const { n, img, lv, s, race, e, ac, mr, dr, dmg, db, hit, atkSpd, _sherine, _sherineMad } = parent;
    const due = state.ticks + Math.max(1, delayTicks || 1);
    f.queue.push({ due, mob: { n, img, lv, s, race, e, ac, mr, dr, dmg, db, hit, atkSpd, _sherine, _sherineMad,
        hp, curHp: hp, beh: '主動', exp: 0, goldMin: 0, goldMax: 0, noCharm: true, _infernoNoReward: true,
        _infernoRole: kind, _infernoLabel: INFERNO_ROLES[kind] } });
    return true;
}

function infernoFillSlot(f) {
    if (!f.queue.length) return;
    if (!infernoCanGroup(f)) { f.queue.length = 0; return; }
    while (f.queue.length && f.queue[0].due + 120 < state.ticks) f.queue.shift();
    const pick = f.queue.findIndex(entry => entry.due <= state.ticks);
    if (pick < 0) return;
    const idx = f.slots.findIndex(m => !m);
    if (idx < 0 || idx >= (backSlotsActive() ? 5 : 3)) return;
    const m = f.queue.splice(pick, 1)[0].mob;
    Object.assign(m, { uid: uid(), _born: ++_mobBornSeq, _bornMs: Date.now(), _magCd: {}, st: newMobStatus() });
    f.slots[idx] = m;
    if (mapState.spawnAt) mapState.spawnAt[idx] = null;
    if (!state.ff) renderMobs();
}

function infernoWorldSpawn(idx, mob) {
    if (!infernoNatural(mob) || mob.boss) return;
    const f = infernoPlayingField();
    if (!f || !infernoCanGroup(f)) return;
    const level = infernoAlertLevel();
    let role;
    if (level >= 5 && !f.slots.some(m => m && !m._dead && m._infernoRole === 'hunter')) {
        // 沿用地區普通怪的形象、瘋狂席琳倍率及原掉落。以獨立旗標交給首領技能，避免觸發副本通關。
        role = 'hunter';
        mob.beh = '主動';
        mob.noCharm = true;
        mob._infernoLabel = infernoEnvironments[f.zone].hunter;
        logSys('【殲滅】' + mob._infernoLabel + '・' + mob.n + ' 已現身！');
    } else {
        if (level >= 4 && !f.squad.length && Math.random() < .12) f.squad.push('guard', 'healer', 'assassin');
        if (f.squad.length) role = f.squad.shift();
        else if (level >= 1 && Math.random() < .08) role = 'scout';
        else if (f.zone === 'rot' && Math.random() < .15) role = 'sentinel';
        if (role) {
            mob.beh = '主動';
            mob._infernoLabel = INFERNO_ROLES[role];
            if (role === 'scout') mob._infernoCallAt = state.ticks + 100;
            if (role === 'healer') mob._infernoHealAt = state.ticks + 50;
            if (role === 'assassin') mob._atkCd = Math.max(1, Math.floor(mob.atkSpd * 5));
        }
    }
    if (role) mob._infernoRole = role;
    // 組隊進攻用同一佇列補位，不能再由援軍衍生援軍。
    const groupChance = (level >= 3 ? .14 : 0) + (infernoDifficulty() >= 1 ? .20 : 0);
    if (groupChance && Math.random() < groupChance) {
        mob.beh = '主動';
        infernoQueueMob(mob, 'reinforcement', 3);
    }
}

function infernoClearRot(f) {
    // 僅清除這一波施加的狀態，避免一併解除怪物剛施放的同名異常。
    for (const key of ['weaken', 'disease']) {
        // tick 開頭清除時尚未扣秒；擊殺時則可能剛扣過一格。
        const expected = f.applied[key] - state.ticks;
        if (player.statuses[key] === expected || player.statuses[key] === expected - 1) player.statuses[key] = 0;
        delete f.applied[key];
    }
}
function infernoWorldKill(mob) {
    if (!infernoNatural(mob) || !infernoPlayingField() || player.dead) return;
    const f = infernoField;
    if (mob._infernoRole === 'sentinel' || f.zone === 'rot' && mob.boss) infernoClearRot(f);
    if (mob._infernoRole === 'hunter' && player.infernoKills >= INFERNO_TARGET) {
        player.infernoKills = 0;
        f.queue.length = f.squad.length = 0;
        logSys('【煉獄】擊敗' + mob._infernoLabel + '，警戒解除。');
        infernoBonusChest();
        return;
    }
    const prev = infernoAlertLevel();
    player.infernoKills = Math.min(INFERNO_TARGET, (player.infernoKills || 0) + 1);
    const now = infernoAlertLevel();
    if (now !== prev) logSys('【煉獄】警戒提升至 ' + now + '・' + INFERNO_STAGES[now] + '。');
}

function infernoSupport(f, m) {
    if (!(m._infernoCallAt || m._infernoHealAt) || !infernoAlive(m) || mobActDisabled(m)) return;
    if (m._infernoCallAt && state.ticks >= m._infernoCallAt) {
        m._infernoCallAt = 0;
        if (infernoQueueMob(m, 'reinforcement', 1)) logCombat('偵察兵呼叫援軍！', 'enemy');
    }
    if (m._infernoHealAt && state.ticks >= m._infernoHealAt && !m.st.vacuum && !m.st.magicseal) {
        m._infernoHealAt = state.ticks + 60;
        const t = f.slots.find(t => infernoAlive(t) && t !== m && !t.boss && t.curHp < t.hp);
        if (!t) return;
        t.curHp = Math.min(t.hp, t.curHp + Math.ceil(t.hp * .05));
        m._infernoHeals = (m._infernoHeals || 0) + 1;
        if (m._infernoHeals >= 3) m._infernoHealAt = 0;
        logCombat('討伐隊治療者為' + t.n + '恢復生命。', 'enemy');
    }
}

function infernoPulse(f) {
    const st = player.statuses, d = player.d;
    if (!st || !d || inAbsBarrier() || !f.slots.some(m => infernoAlive(m) && infernoNatural(m))) return;
    const resisted = pct => Math.random() * 100 < Math.max(0, Math.min(100, pct || 0));
    switch (f.zone) {
        case 'dragon':
            if (st.stun > 0 || resisted((d.wis || 0) * 2) || playerStatusResisted('stun')) return;
            st.stun = 8;
            break;
        case 'frost':
            if (resisted(d.resWater) || playerStatusResisted('slow') || f.stacks >= 3) return;
            f.stacks++;
            break;
        case 'lava':
            if (st.burn > 0 || resisted(d.resFire) || playerStatusResisted('burn')) return;
            f.stacks = Math.min(3, f.stacks + 1);
            st.burn = 40;
            st.burnTick = 10;
            st.burnDmg = Math.max(1, Math.floor(player.mhp * .003 * f.stacks));
            break;
        case 'toxic':
            if (st.poison > 0 || playerStatusResisted('poison')) return;
            st.poison = 40;
            st.poisonTick = 10;
            st.poisonDmg = Math.max(1, Math.floor(player.mhp * .006));
            break;
        case 'rot': {
            const key = st.weaken > 0 ? 'disease' : 'weaken';
            if (st[key] > 0 || playerStatusResisted(key)) return;
            st[key] = 180;
            f.applied[key] = state.ticks + 180;
            break;
        }
        case 'ambush': {
            const t = f.slots.find(m => infernoAlive(m) && infernoNatural(m) && !m.boss);
            if (!t || Math.random() >= .35 || !infernoQueueMob(t, 'reinforcement', 1)) return;
            break;
        }
        case 'wild':
            if (st.weaken > 0 || Math.random() >= .30 || playerStatusResisted('weaken')) return;
            st.weaken = 40;
            break;
        default: return;
    }
    logCombat('【煉獄環境】' + infernoEnvironments[f.zone].name + (f.stacks ? ' ×' + f.stacks : '') + '。', 'enemy');
}

// 警戒只影響刷怪，討伐完成後自動開始下一輪。
function infernoWorldTick() {
    const f = infernoPlayingField();
    if (!f || player.dead) return;
    infernoFillSlot(f);
    for (const m of f.slots) if (m && m._infernoRole) infernoSupport(f, m);
    const phase = infernoPhase(f);
    if (phase === 200 && infernoCalm(f)) {
        f.stacks = 0;
        if (f.zone === 'rot') infernoClearRot(f);
    }
    if (phase % 60 === 20 && !infernoCalm(f)) infernoPulse(f);
}
