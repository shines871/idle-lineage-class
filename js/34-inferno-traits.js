// 席琳的煉獄。只寫入本次遭遇的個體，所有計時皆使用戰鬥 tick。
const INFERNO_TRAITS = {
    leech:   { name: '吸血', desc: '將造成的實際傷害的 30% 回復為 HP。' },
    revenge: { name: '復仇', desc: '同伴死亡時立即追加一次攻擊。' },
    split:   { name: '分裂', desc: '死亡後分裂成兩個弱化個體，不再給予獎勵。' },
    revive:  { name: '不死', desc: '首次死亡 3 秒後以 30% HP 復活。' },
    drain:   { name: '魔力吞噬', desc: '命中時有 20% 機率吸取 5 MP。' },
    thorns:  { name: '荊棘', desc: '反射近戰傷害的 8%，每次最多造成攻擊者 3% 最大 HP 的傷害。' },
    barrier: { name: '魔法屏障', desc: '抵擋一次直接魔法傷害，冷卻 10 秒。' },
    frenzy:  { name: '狂熱', desc: '連續命中同一目標，每次縮短普攻間隔 5%，上限 20%。' },
    cleanse: { name: '淨化', desc: '每 8 秒解除一種異常狀態。' },
    corrode: { name: '腐蝕', desc: '命中後使目標 AC 惡化 4 點，持續 4 秒，不疊加。' },
    hunter:  { name: '追獵', desc: '優先攻擊可指定目標中 HP 比例最低者，嘲諷仍然有效。' },
    silence: { name: '沉默', desc: '命中時有 12% 機率令目標 2 秒無法施法。' },
    explode: { name: '自爆', desc: '死亡 2 秒後爆炸，對仍在場的玩家與傭兵造成 5% 最大 HP 的傷害。' },
    guard:   { name: '守護', desc: '替同伴分擔 20% 直接傷害，保留自身最後 1 HP，多名守護者不重複分擔。' },
    curse:   { name: '死亡詛咒', desc: '死亡時令擊殺者隨機受到緩速、疾病或沉默，持續 3 秒。' },
    clone:   { name: '複製', desc: '存活 10 秒後召喚一次分身，分身不給予獎勵。' }
};
const INFERNO_TRAIT_IDS = Object.keys(INFERNO_TRAITS);
const INFERNO_RANK_NAMES = ['', '強化', '精英', '稀有精英'];

function infernoHasTrait(mob, id) {
    return !!(mob && mob._infernoTraits && mob._infernoTraits.includes(id));
}

function infernoStatusOf(who) {
    if (who === player || who.curHp != null) return who.statuses || (who.statuses = {});
    if ('outOwner' in who) return who._statuses || (who._statuses = {});
    return null; // 召喚物、護衛沒有異常狀態系統
}

function infernoRollTraits(m) {
    if (!m || m._infernoTraits || m._infernoNoReward || m.noAttack || !infernoActive()) return;
    const r = Math.random(), alert = typeof infernoAlertElite === 'function' && infernoAlertElite();
    // 一般 65%、強化 25%、精英 8%、稀有精英 2%。警戒提升時，將 10% 一般怪改為精英。
    const boss = m.boss || m._infernoRole === 'hunter';
    const rank = boss ? (r < .5 ? 3 : 2) : r < .02 ? 3 : r < (alert ? .20 : .10) ? 2 : r < (alert ? .45 : .35) ? 1 : 0;
    m._infernoRank = rank;
    const ids = m._infernoTraits = [];
    const difficulty = infernoDifficulty();
    const count = rank + (rank >= 2 && difficulty >= 3 ? 1 : 0);   // 噩夢以上，混沌
    if (count) {
        const pool = INFERNO_TRAIT_IDS.slice();
        const canSpawn = typeof infernoCanGroup !== 'function' || infernoCanGroup(infernoFieldState());
        const solo = typeof PURE_BOSS_MAPS !== 'undefined' && PURE_BOSS_MAPS.includes(mapState.current);
        while (ids.length < count && pool.length) {
            const [id] = pool.splice(Math.floor(Math.random() * pool.length), 1);
            if (!canSpawn && (id === 'split' || id === 'clone')) continue;
            if (solo && (id === 'guard' || id === 'revenge')) continue;
            if (id === 'revive' && ids.includes('split') || id === 'split' && ids.includes('revive')) continue;
            ids.push(id);
        }
    }
    if (difficulty >= 2 && !ids.includes('revive') && !ids.includes('split') && Math.random() < .15) ids.push('revive');
    if (difficulty >= 1 && !ids.includes('hunter') && Math.random() < .30) ids.push('hunter');
    if (ids.includes('cleanse')) m._infernoCleanseAt = state.ticks + 80;
    if (ids.includes('clone')) m._infernoCloneAt = state.ticks + 100;
    if (!boss && difficulty >= 4 && Math.random() < .10) {
        // 使用四龍既有的技能與特效，威力按施法者等級計，不複製龍本體的傷害與控場。
        const [skn, ele] = [['地裂術','earth'], ['寒冰噴吐','water'], ['火焰噴吐','fire'], ['閃電風暴','wind']][Math.floor(Math.random() * 4)];
        m._infernoDragon = { skn, ele, dmg: [1, Math.max(1, m.lv)], db: Math.ceil(m.lv / 2) };
        m._infernoDragonAt = state.ticks + 100;
    }
}

const infernoBadges = new WeakMap();
function infernoBadge(m) {
    if (m._infernoReviveAt) return '<span class="text-[10px] text-violet-200">不死・復活準備中</span>';
    const ids = m._infernoTraits || [];
    if (!ids.length && !m._infernoLabel && !m._infernoDragon) return '';
    if (infernoBadges.has(m)) return infernoBadges.get(m);
    const label = [m._infernoLabel, INFERNO_RANK_NAMES[m._infernoRank], m._infernoDragon && '龍威'].filter(Boolean).join('・');
    const title = ids.map(id => INFERNO_TRAITS[id].name + '　' + INFERNO_TRAITS[id].desc);
    if (m._infernoDragon) title.push('每 10 秒施展' + m._infernoDragon.skn);
    const names = ids.map(id => INFERNO_TRAITS[id].name).join('・');
    const html = '<span class="px-1 rounded text-[10px] font-bold" style="background:#43131f;color:#fecaca;overflow:hidden;text-overflow:ellipsis" title="' +
        [label, ...title].filter(Boolean).join('&#10;') + '">' + [label, names].filter(Boolean).join(' ') + '</span> ';
    infernoBadges.set(m, html);
    return html;
}

function infernoLog(m, name, message) {
    if (!state.ff) logCombat('【' + name + '】' + m.n + message, 'enemy', 'enemy');
}

function infernoRevive(m) {
    if (!infernoHasTrait(m, 'revive') || m._infernoRevived || m._infernoNoReward || !infernoActive()) return false;
    m._infernoRevived = true;
    infernoKillers.delete(m);
    m._infernoReviveAt = state.ticks + 30;
    m._dead = true;
    m.curHp = 0;
    if (mapState.mobs[mapState.targetIdx] === m) mapState.targetIdx = -1;
    infernoLog(m, '不死', ' 將於 3 秒後復活。');
    if (!state.ff) renderMobs();
    return true;
}

function infernoTraitTick(m) {
    const now = state.ticks;
    if (m._infernoReviveAt) {
        if (now < m._infernoReviveAt) return;
        m._infernoReviveAt = 0;
        m._dead = false;
        m.curHp = Math.max(1, Math.ceil(m.hp * .30));
        m.st = newMobStatus();
        m.bleeds = [];
        m._bleedMastery = false;
        m._bleedCap = 0;
        m._burnDot = m._burstPoison = null;
        m._atkCd = Math.max(1, Math.floor(m.atkSpd * 10));
        infernoLog(m, '不死', ' 已復活。');
        if (!state.ff) renderMobs();
    }
    if (m._dead || m.curHp <= 0) return;
    if (m._infernoCleanseAt && now >= m._infernoCleanseAt) {
        m._infernoCleanseAt = now + 80;
        const key = m.st && Object.keys(STATUS_NAME).find(k => m.st[k] > 0);
        if (key) {
            m.st[key] = 0;
            if (key === 'poison') {
                m.st.poisonStacks = m.st.poisonDmg = m.st.poisonUnit = 0;
                m.st.poisonSrc = undefined;
            }
            if (key === 'blind') m.st.blindVal = 0;
            infernoLog(m, '淨化', ' 解除' + STATUS_NAME[key] + '。');
        } else if (m.bleeds && m.bleeds.length) {
            m.bleeds = [];
            m._bleedMastery = false;
            m._bleedCap = 0;
            infernoLog(m, '淨化', ' 解除出血。');
        } else if (m._burnDot || m._burstPoison) {
            if (m._burnDot) m._burnDot = null;
            else m._burstPoison = null;
            infernoLog(m, '淨化', ' 解除了持續傷害。');
        }
    }
    if ((m._infernoCloneAt && now >= m._infernoCloneAt) || (m._infernoDragonAt && now >= m._infernoDragonAt)) {
        if (mobActDisabled(m) || m.st && (m.st.vacuum > 0 || m.st.magicseal > 0) ||
            (m.beh === '被動' || !m.boss && isInvisible()) && m.curHp === m.hp || m._delayTicks > 0) return;
        if (m._infernoCloneAt && now >= m._infernoCloneAt) {
            m._infernoCloneAt = 0;
            infernoQueueMob(m, 'clone', 1);
        }
        if (m._infernoDragonAt && now >= m._infernoDragonAt) {
            m._infernoDragonAt = now + 100;
            castMobMagic(m, m._infernoDragon);
        }
    }
}

// 保持可存檔的物件圖，不將角色或隊伍物件掛入怪物。
const infernoVictims = new WeakMap(), infernoKillers = new WeakMap();
function infernoDotKiller(m, src) {
    if (!infernoHasTrait(m, 'curse') || m.curHp > 0 || !src || src.slot == null) return;
    const ally = (player.allies || []).find(a => a && a._slot === src.slot);
    if (ally) infernoKillers.set(m, ally);
}
function infernoHit(m, who, dmg, physical) {
    if (!(dmg > 0) || !m._infernoTraits.length || m._dead || m.curHp <= 0) return;
    const hp = who.curHp == null ? who.hp : who.curHp;
    const dealt = Math.max(0, dmg + Math.min(0, hp));
    if (!dealt) return;
    if (infernoHasTrait(m, 'leech')) m.curHp = Math.min(m.hp, m.curHp + Math.floor(dealt * .30));
    if (physical && infernoHasTrait(m, 'frenzy')) {
        m._infernoFrenzy = infernoVictims.get(m) === who ? Math.min(4, (m._infernoFrenzy || 0) + 1) : 0;
        infernoVictims.set(m, who);
    }
    if (hp <= 0) return;
    if (who.mp > 0 && infernoHasTrait(m, 'drain') && Math.random() < .20) {
        const amount = Math.min(5, who.mp);
        who.mp -= amount;
        infernoLog(m, '魔力吞噬', ' 吸取 ' + amount + ' MP。');
    }
    const st = infernoStatusOf(who);
    if (!st) return;
    if (infernoHasTrait(m, 'corrode')) {
        if (!st.infernoCorrode) infernoLog(m, '腐蝕', ' 令' + (who._allyName || who.form || '你') + '的 AC 惡化 4 點。');
        st.infernoCorrode = 40;
    }
    if (infernoHasTrait(m, 'silence') && !(who.d && who.d.immSilence) && Math.random() < .12) {
        st.silence = Math.max(st.silence || 0, 20);
        infernoLog(m, '沉默', ' 令' + (who._allyName || who.form || '你') + '無法施法。');
    }
}

// 使用原有嘲諷及隱匿判定後的候選池。全體魔法不走此分支。
function infernoHunterAttack(m, pool, pets, sums, guards, sk) {
    if (!infernoHasTrait(m, 'hunter')) return false;
    let who = null, ratio = Infinity, kind = '';
    function consider(actor, k) {
        const max = k === 'pet' && typeof petMhpEff === 'function' ? petMhpEff(actor) : actor.mhp;
        const pct = (k === 'ally' ? actor.curHp : actor.hp) / Math.max(1, max);
        if (pct > 0 && pct < ratio) { who = actor; kind = k; ratio = pct; }
    }
    if (pool.playerIn) consider(player, 'player');
    for (const a of pool.allies) consider(a, 'ally');
    for (const p of pets) consider(p, 'pet');
    if (!sk || sk.dmg) {
        for (const s of sums) consider(s, 'summon');
        for (const g of guards) consider(g, 'guard');
    }
    if (!who) return false;
    if (kind === 'player') sk ? applyMobMagic(m, sk) : enemyPhysicalAttack(m, mapState.mobs.indexOf(m), 0, null, null, true);
    if (kind === 'ally') sk ? applyMobMagicToAlly(m, sk, who) : enemyAttackAlly(m, who, true);
    if (kind === 'pet') sk ? applyMobMagicToPet(m, sk, who) : enemyAttackPet(m, who);
    if (kind === 'summon') sk ? applyMobMagicToSummon(m, sk, who) : enemyAttackSummon(m, who);
    if (kind === 'guard') sk ? applyMobMagicToGuard(m, sk, who) : enemyAttackGuard(m, who);
    return true;
}

function infernoHurt(who, amount, label) {
    const hero = who === player;
    if (player.dead || who._downed || hero && inAbsBarrier()) return;
    const dmg = misdirectionDamage(who, amount);
    const hp = hero || who.curHp == null ? 'hp' : 'curHp';
    if (!(who[hp] > 0)) return;
    who[hp] = Math.max(0, who[hp] - dmg);
    if (!state.ff) logCombat('【' + label + '】' + (who._allyName || who.form || '你') + '受到 ' + dmg + ' 點傷害。', 'enemy', 'enemy');
    if (who[hp] > 0) return;
    if (hero) killPlayer();
    else if (hp === 'curHp') { who._downed = true; who._reviveCd = 150; }
    else if ('outOwner' in who) _petDown(who, label);
    else if (player.guardsV2 && player.guardsV2.includes(who)) _guardDown(who);
    else { who._downed = true; who._diedAt = Date.now(); _petAnimAct(who, 'death'); }
}

// 施法入口先擋下整次傷害，避免觸發傷害吸血與魔爆。裝備觸發技則沿用扣血後判定。
function infernoBlockMagic(m) {
    if (m._dead || !infernoHasTrait(m, 'barrier') || m._infernoShieldAt > state.ticks) return false;
    const wall = m._reflectWall;
    if (wall && wall.block && wall.kind === 'magic' && state.ticks <= wall.until) return false;
    m._infernoShieldAt = state.ticks + 100;
    infernoLog(m, '魔法屏障', ' 抵擋了一次魔法傷害。');
    return true;
}

// 與原反射牆共用扣血後、死亡前的直接傷害入口。免疫優先，不讓同一擊重複補血。
function infernoDefend(m, dmg, kind, ally) {
    if (!(dmg > 0) || m._dead) return false;
    const wall = m._reflectWall;
    if (wall && wall.block && wall.kind === kind && state.ticks <= wall.until) return false;
    if (kind === 'magic' && infernoBlockMagic(m)) {
        m.curHp = Math.min(m.hp, m.curHp + dmg);
        return true;
    }
    let left = typeof infernoZoneResist === 'function' ? infernoZoneResist(m, dmg, kind, ally) : dmg;
    if (left >= 5) {
        for (const g of mapState.mobs) {
            if (!g || g === m || g._dead || g.curHp <= 1 || !infernoHasTrait(g, 'guard')) continue;
            const share = Math.min(g.curHp - 1, Math.floor(left * .20));
            g.curHp -= share;
            g.justHit = 'normal';
            mobWake(g);
            left -= share;
            break;
        }
    }
    m.curHp += dmg - left;
    const attacker = ally || player;
    if (m.curHp <= 0 && infernoHasTrait(m, 'curse')) infernoKillers.set(m, attacker);
    if (kind === 'melee' && left > 0 && infernoHasTrait(m, 'thorns')) {
        const amount = Math.min(Math.floor(left * .08), Math.ceil(attacker.mhp * .03));
        if (amount > 0) infernoHurt(attacker, amount, '荊棘');
    }
    return left <= 0;
}

// 爆炸只屬於該次遭遇。切換地圖後舊隊列可回收，不保留怪物、圖片或角色參照。
const infernoBlasts = new WeakMap();
function infernoBlastTick() {
    const pending = infernoBlasts.get(mapState.mobs);
    if (!pending || !pending.length || pending[0] > state.ticks) return false;
    while (pending.length && pending[0] <= state.ticks) {
        pending.shift();
        if (!infernoActive()) continue;
        for (const a of player.allies || []) if (a && !a._downed && a.curHp > 0) infernoHurt(a, Math.ceil(a.mhp * .05), '自爆');
        infernoHurt(player, Math.ceil(player.mhp * .05), '自爆');
        if (player.dead) { pending.length = 0; return true; }
    }
    return false;
}

function infernoOnMonsterDeath(m) {
    if (!m || m._infernoNoReward || !infernoActive()) return;
    if (infernoHasTrait(m, 'split')) {
        infernoQueueMob(m, 'split', 1);
        infernoQueueMob(m, 'split', 2);
    }
    if (infernoHasTrait(m, 'explode')) {
        let pending = infernoBlasts.get(mapState.mobs);
        if (!pending) infernoBlasts.set(mapState.mobs, pending = []);
        pending.push(state.ticks + 20);
        infernoLog(m, '自爆', ' 將於 2 秒後爆炸！');
    }
    if (infernoHasTrait(m, 'curse')) {
        const who = infernoKillers.get(m) || player;
        const st = infernoStatusOf(who);
        if (st && !who._downed && !player.dead && !(who === player && inAbsBarrier())) {
            const choices = [['slowAtk', '緩速'], ['disease', '疾病'], ['silence', '沉默']];
            const [key, name] = choices[Math.floor(Math.random() * (who.d && who.d.immSilence ? 2 : 3))];
            st[key] = Math.max(st[key] || 0, 30);
            infernoLog(m, '死亡詛咒', ' 令' + (who._allyName || who.form || '你') + '陷入' + name + '。');
        }
    }
    for (let i = 0; i < mapState.mobs.length && !player.dead; i++) {
        const other = mapState.mobs[i];
        if (!other || other === m || other._dead || other.curHp <= 0 || !infernoHasTrait(other, 'revenge') || mobActDisabled(other)) continue;
        infernoLog(other, '復仇', ' 立即發動復仇攻擊！');
        enemyAttackChooseVictim(other, i);
    }
}
