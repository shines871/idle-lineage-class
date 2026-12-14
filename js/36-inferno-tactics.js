// 席琳的煉獄：依當前戰況自動集火。鎖定和受擊紀錄只屬於本次遭遇，不寫入角色存檔。
const INFERNO_SPELL_SLOTS = ['mag','mag2','mag3','mag4','mag5'];
const INFERNO_HEALS = new Set(['heal_allies','pledge_bless','troll_bless','self_heal']);
const INFERNO_NON_ATTACKS = new Set([...INFERNO_HEALS,'reflectwall','terror_visage','counter_barrier','self_buff','self_haste']);
let _infernoLock = null, _infernoLastPick = null, _infernoPickTick = -1;
const _infernoVictims = new WeakMap();
const _infernoAreaWait = new WeakMap();

function infernoClearTargets() {
    _infernoLock = _infernoLastPick = null;
    _infernoPickTick = -1;
}

// 記住近 3 秒真正遭襲的對象。範圍攻擊可能同時威脅多名隊友。
function infernoNoteAttack(m, self, skill, victim) {
    if (!m || !infernoActive() || (skill && INFERNO_NON_ATTACKS.has(skill.type))) return;
    const who = self ? player : victim;
    if (!who) return;
    let victims = _infernoVictims.get(m);
    if (!victims) _infernoVictims.set(m, victims = new Map());
    victims.set(who, state.ticks + 30);
}
function infernoThreatensTeam(m) {
    const victims = _infernoVictims.get(m);
    if (!victims) return false;
    let danger = false;
    for (const [who, until] of victims) {
        const hp = _supHp(who);
        if (until <= state.ticks || who._downed || hp <= 0) victims.delete(who);
        else if (hp <= _supMhp(who) * 0.35) danger = true;
    }
    return danger;
}
function infernoTargetLocked(m) {
    return m === _infernoLock && !!m && infernoActive();
}
function infernoClickTarget(idx) {
    const mob = mapState.mobs[idx];
    if (!mob || mob._dead || !(mob.curHp > 0) || mob._infernoReviveAt) return;
    _infernoLock = _infernoLock === mob ? null : mob;
    _infernoLastPick = null;
    if (_infernoLock) setTarget(idx);
    else if (infernoPickTarget() === mob) renderMobs();
}
function infernoCanCastSoon(m, ticks = 15) {
    if (!(m.mag || m.mag2 || m.mag3 || m.mag4 || m.mag5 || m._infernoDragonAt || m._infernoHealAt)) return false;
    if (m.st?.vacuum > 0 || m.st?.magicseal > 0 || mobActDisabled(m)) return false;
    if (m._infernoHealAt && m._infernoHealAt <= state.ticks + ticks &&
        mapState.mobs.some(t => t && t !== m && !t.boss && !t._dead && t.curHp > 0 && t.curHp < t.hp)) return true;
    if (m.noAttack || m._delayTicks > 0) return false;
    if (m.curHp === m.hp && (m.beh === '被動' || (!m.boss && isInvisible())
        || (m.n === '史巴托' && (player.buffs.sk_reveal > 0 || player.buffs.sk_helm_str2 > 0)))) return false;
    if (m._infernoDragonAt && m._infernoDragonAt <= state.ticks + ticks) return true;
    for (const key of INFERNO_SPELL_SLOTS) {
        const sk = m[key];
        if (!sk || sk.chance === 0 || (sk.reqAlign != null && (m._pvpAlignment || 0) < sk.reqAlign)) continue;
        if (sk.type === 'self_heal' && m.curHp === m.hp) continue;
        if ((m._magCd?.[key] ?? sk.cd) <= ticks) return true;
    }
    return false;
}

function infernoTargetScore(m) {
    if (m._infernoRole === 'hunter') return 9;
    if (infernoThreatensTeam(m)) return 8;
    if (m.boss) return 7;
    if (m._infernoRole === 'scout' && m._infernoCallAt) return 6;
    if ((m._infernoRole === 'healer' && m._infernoHealAt) ||
        INFERNO_SPELL_SLOTS.some(k => m[k] && INFERNO_HEALS.has(m[k].type))) return 5;
    if (m._infernoCallAt || m._infernoCloneAt) return 4;
    if (m.curHp <= m.hp * 0.35) return 3;
    if (infernoCanCastSoon(m)) return 2;
    return m._infernoRank >= 2 ? 1 : 0;
}

// 同一 tick 多次取目標只評估一次。優先級相同時保持當前目標，其次選擇最早出現者。
function infernoPickTarget() {
    const current = mapState.mobs[mapState.targetIdx];
    if (infernoAlive(current) && (current === _infernoLock ||
        (_infernoPickTick === state.ticks && current === _infernoLastPick))) return current;
    _infernoLock = null;
    let best = -1, top = -1, oldest = Infinity;
    for (let i = 0; i < mapState.mobs.length; i++) {
        const m = mapState.mobs[i];
        if (!infernoAlive(m)) continue;
        const score = infernoTargetScore(m);
        const born = m._born ?? Infinity;
        if (score > top || (score === top && (m === current || (best !== mapState.targetIdx && born < oldest)))) {
            best = i;
            oldest = born;
            top = score;
        }
    }
    _infernoPickTick = state.ticks;
    _infernoLastPick = mapState.mobs[best] || null;
    if (best !== mapState.targetIdx) setTarget(best);
    return _infernoLastPick;
}

// 僅適用於玩家已選的自動技能。主動施放、隊友共享、MP 門檻及冷卻仍由原流程處理。
function infernoAllowAutoSkill(id, sk, target) {
    if (!infernoActive()) return true;
    if (id === 'sk_dark_misdirection' || id === 'sk_holy_barrier') {
        if (player.hp <= player.mhp * 0.8) return true;
        let count = 0;
        for (const m of mapState.mobs) {
            if (!infernoAlive(m)) continue;
            if (m.boss || m._infernoRole === 'hunter' || m._infernoRank >= 2 || ++count >= 2) return true;
        }
        return count === 1 && player.mp >= player.mmp * 0.5;
    }
    if (!target || target.boss || target._infernoRole === 'hunter') return true;
    if (id === 'sk_shock_stun') {
        // 施法冷卻剩下 1.5～2 秒時略等，進入打斷時機就出手。無施法能力的敵人仍可正常攻擊。
        if (mobActDisabled(target)) return false;
        return !infernoCanCastSoon(target, 20) || infernoCanCastSoon(target);
    }
    if (sk?.target === 'all' && player.mp < player.mmp * 0.5 && target.curHp <= target.hp * 0.35) {
        // 單一殘血小怪只短暫等待增援，避免唯一的攻擊魔法無限期停用。
        if (mapState.mobs.some(m => m !== target && infernoAlive(m))) return true;
        if (!_infernoAreaWait.has(target)) _infernoAreaWait.set(target, state.ticks + 5);
        return state.ticks >= _infernoAreaWait.get(target);
    }
    return true;
}
