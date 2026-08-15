// ============ 状态 ============
const state = {
  currentScreen: 'menu',
  selectedSlot: null,
  selectedMode: 'single',
  selectedClass: { 1: null, 2: null },
  currentSave: null,
  saves: [],
  // 大地图/战斗相关
  battleState: null,    // { stage, turn, log, finished }
  // 角色面板
  panelPlayerIdx: 0,    // 当前查看的角色索引（0 或 1）
  panelTab: 'equipment', // 背包当前标签：equipment | materials
  skillTab: 'active'  // v48: 技能界面当前标签：active | inner
};

// v25: 背包分页常量
const INV_PAGE_SIZE = 16;       // 每页 16 格
const PAGE_BUY_PRICE = 100;     // 购买新页所需水晶
// 售价系数：装备按 atk*5+def*3+hp*0.5+mp*0.5 计算，最低 5；材料每个 3 水晶
function calcSellPrice(item, isMaterial) {
  if (isMaterial) return 3;
  const base = (item.atk || 0) * 5 + (item.def || 0) * 3 + (item.hp || 0) * 0.5 + (item.mp || 0) * 0.5;
  return Math.max(5, Math.floor(base));
}
// v25: 获取当前页物品数组
function getInvPage(p, tab) {
  if (tab === 'equipment') {
    const pages = p.inventory.equipmentPages || [[]];
    const idx = Math.min(p.inventory.equipmentPage || 0, pages.length - 1);
    return { pages, idx, items: pages[idx] || [] };
  } else {
    const pages = p.inventory.materialsPages || [[]];
    const idx = Math.min(p.inventory.materialsPage || 0, pages.length - 1);
    return { pages, idx, items: pages[idx] || [] };
  }
}

const CLASS_INFO = {
  warrior: { name: '战士', avatar: '⚔️', color: '#d94a2a' },
  mage:    { name: '法师', avatar: '🔮', color: '#4a6ad9' }
};

const MODE_INFO = {
  single: { name: '单人模式', icon: '👤' },
  double: { name: '双人模式', icon: '👥' }
};

// ============ 关卡数据 ============
// 参考"造梦西游"风格：关卡按路径排布，需依次解锁
// 地标式大地图：每个关卡是一个地标，分布在地图各处
// xPct/yPct 是百分比坐标（相对地图区域），地形 type 决定背景渲染
const STAGES = [
  { id: 1, name: '森林边缘',   xPct: 12, yPct: 78, icon: '🌲', terrain: 'forest',  recommend: 1,  monster: { name: '森林史莱姆', hp: 80,  atk: 12, def: 3, exp: 20, crystals: 30 } },
  { id: 2, name: '幽暗洞窟',   xPct: 28, yPct: 55, icon: '🕳️', terrain: 'cave',    recommend: 3,  monster: { name: '蝙蝠群',     hp: 160, atk: 18, def: 5, exp: 40, crystals: 60 } },
  { id: 3, name: '风暴峡谷',   xPct: 45, yPct: 72, icon: '⚡', terrain: 'canyon',  recommend: 7,  monster: { name: '风暴祖巫',   hp: 4000, atk: 230, def: 35, exp: 400, crystals: 120 } },
  { id: 4, name: '龙脊山脉',   xPct: 58, yPct: 35, icon: '🐉', terrain: 'mountain',recommend: 8,  monster: { name: '幼龙',       hp: 500, atk: 40, def: 15, exp: 150, crystals: 240 } },
  { id: 5, name: '神秘湖畔',   xPct: 75, yPct: 65, icon: '💧', terrain: 'lake',    recommend: 11, monster: { name: '水妖',       hp: 680, atk: 48, def: 18, exp: 240, crystals: 380 } },
  { id: 6, name: '魔王殿',     xPct: 88, yPct: 22, icon: '👹', terrain: 'castle',  recommend: 15, monster: { name: '魔王',       hp: 1200, atk: 70, def: 25, exp: 500, crystals: 900 } }
];

// ============ 装备模板 ============
const EQUIP_TEMPLATES = [
  { slot: 'weapon',    name: '木剑',     icon: '🗡️', atk: 3,  def: 0,  hp: 0,  mp: 0,  rarity: 'common' },
  { slot: 'weapon',    name: '铁剑',     icon: '⚔️', atk: 8,  def: 0,  hp: 0,  mp: 0,  rarity: 'common' },
  { slot: 'weapon',    name: '法师杖',   icon: '🪄', atk: 5,  def: 0,  hp: 0,  mp: 15, rarity: 'common' },
  { slot: 'armor',     name: '布甲',     icon: '👕', atk: 0,  def: 4,  hp: 20, mp: 0,  rarity: 'common' },
  { slot: 'armor',     name: '皮甲',     icon: '🥋', atk: 0,  def: 8,  hp: 40, mp: 0,  rarity: 'common' },
  { slot: 'helmet',    name: '皮帽',     icon: '🧢', atk: 0,  def: 2,  hp: 15, mp: 0,  rarity: 'common' },
  { slot: 'helmet',    name: '铁盔',     icon: '⛑️', atk: 0,  def: 6,  hp: 30, mp: 0,  rarity: 'common' },
  { slot: 'accessory', name: '护身符',   icon: '📿', atk: 0,  def: 0,  hp: 0,  mp: 20, rarity: 'common' },
  { slot: 'accessory', name: '力量戒指', icon: '💍', atk: 4,  def: 0,  hp: 0,  mp: 0,  rarity: 'common' }
];

const MATERIAL_TEMPLATES = [
  { name: '木材',     icon: '🪵' },
  { name: '铁矿',     icon: '🪨' },
  { name: '药草',     icon: '🌿' },
  { name: '魔法粉末', icon: '✨' }
];

// 第一关小怪掉落物品（30% 几率）
const STAGE1_DROP_ITEMS = {
  slime: { name: '凝胶', icon: '🟢' },
  bat:   { name: '丝绸', icon: '🧵' }
};

// 第一关 BOSS 掉落武器（40% 几率）
// v25: 史莱姆剑改为随机属性模板（atk 12-18, def 1-4）
// 掉落时调用 rollSlimeSword() 生成具体属性
// v61: 史莱姆剑改为 uncommon（绿色背景）
const STAGE1_BOSS_WEAPON = {
  slot: 'weapon', name: '史莱姆剑', icon: '🗡️',
  atkMin: 12, atkMax: 18, defMin: 1, defMax: 4, hp: 0, mp: 0, rarity: 'uncommon'
};
function rollSlimeSword() {
  const atk = STAGE1_BOSS_WEAPON.atkMin + Math.floor(Math.random() * (STAGE1_BOSS_WEAPON.atkMax - STAGE1_BOSS_WEAPON.atkMin + 1));
  const def = STAGE1_BOSS_WEAPON.defMin + Math.floor(Math.random() * (STAGE1_BOSS_WEAPON.defMax - STAGE1_BOSS_WEAPON.defMin + 1));
  return {
    slot: 'weapon', name: '史莱姆剑', icon: '🗡️',
    atk: atk, def: def, hp: 0, mp: 0, rarity: 'uncommon',
    uid: 'e' + Date.now() + Math.floor(Math.random() * 1000)
  };
}

// v61: 第二关 BOSS（蝙蝠王）30% 几率掉落"蝙蝠王冠"（头盔，绿色良好品质）
// 属性：回蓝+2~4，HP+90~110，防御+10~15
const STAGE2_BOSS_HELMET = {
  slot: 'helmet', name: '蝙蝠王冠', icon: '👑',
  mpRegenMin: 2, mpRegenMax: 4,
  hpMin: 90, hpMax: 110,
  defMin: 10, defMax: 15,
  rarity: 'uncommon'
};
function rollBatCrown() {
  const mpRegen = STAGE2_BOSS_HELMET.mpRegenMin + Math.floor(Math.random() * (STAGE2_BOSS_HELMET.mpRegenMax - STAGE2_BOSS_HELMET.mpRegenMin + 1));
  const hp = STAGE2_BOSS_HELMET.hpMin + Math.floor(Math.random() * (STAGE2_BOSS_HELMET.hpMax - STAGE2_BOSS_HELMET.hpMin + 1));
  const def = STAGE2_BOSS_HELMET.defMin + Math.floor(Math.random() * (STAGE2_BOSS_HELMET.defMax - STAGE2_BOSS_HELMET.defMin + 1));
  return {
    slot: 'helmet', name: '蝙蝠王冠', icon: '👑',
    atk: 0, def: def, hp: hp, mp: 0, mpRegen: mpRegen, rarity: 'uncommon',
    uid: 'e' + Date.now() + Math.floor(Math.random() * 1000)
  };
}

// v54: 第二关小怪掉落物品（30% 几率）
const STAGE2_DROP_ITEMS = {
  bat:    { name: '蝙蝠翼', icon: '🦇' },
  zombie: { name: '腐肉',   icon: '🥩' }
};

// v54: 第二关盔甲僵尸掉落铁剑（15% 几率）
// 铁剑属性：atk 5-10 随机，def/hp/mp = 0
const STAGE2_IRON_SWORD = {
  slot: 'weapon', name: '铁剑', icon: '⚔️',
  atkMin: 5, atkMax: 10, def: 0, hp: 0, mp: 0, rarity: 'common'
};
function rollIronSword() {
  const atk = STAGE2_IRON_SWORD.atkMin + Math.floor(Math.random() * (STAGE2_IRON_SWORD.atkMax - STAGE2_IRON_SWORD.atkMin + 1));
  return {
    slot: 'weapon', name: '铁剑', icon: '⚔️',
    atk: atk, def: 0, hp: 0, mp: 0, rarity: 'common',
    uid: 'e' + Date.now() + Math.floor(Math.random() * 1000)
  };
}

// v63: 第三关 — 风暴峡谷 小怪掉落物（30% 概率）
const STAGE3_DROP_ITEMS = {
  thunder_bird:  { name: '雷羽',     icon: '⚡' },
  storm_element: { name: '风暴结晶', icon: '💎' }
};

// v63: 第三关 BOSS 风暴祖巫 30% 掉落"风暴铠甲"（防具，精品蓝色品质）
// 属性：防御 24~40，HP 90~140
const STAGE3_BOSS_ARMOR = {
  slot: 'armor', name: '风暴铠甲', icon: '🛡️',
  defMin: 24, defMax: 40,
  hpMin: 90, hpMax: 140,
  rarity: 'rare'
};
function rollStormArmor() {
  const def = STAGE3_BOSS_ARMOR.defMin + Math.floor(Math.random() * (STAGE3_BOSS_ARMOR.defMax - STAGE3_BOSS_ARMOR.defMin + 1));
  const hp = STAGE3_BOSS_ARMOR.hpMin + Math.floor(Math.random() * (STAGE3_BOSS_ARMOR.hpMax - STAGE3_BOSS_ARMOR.hpMin + 1));
  return {
    slot: 'armor', name: '风暴铠甲', icon: '🛡️',
    atk: 0, def: def, hp: hp, mp: 0, rarity: 'rare',
    uid: 'e' + Date.now() + Math.floor(Math.random() * 1000)
  };
}

// v61: 装备稀有度系统 - 白(普通)/绿(良好)/蓝(精品)
const RARITY_INFO = {
  common:   { name: '普通', color: '#ffffff', bg: 'rgba(255,255,255,0.7)', border: '#d9b88a' },
  uncommon: { name: '良好', color: '#4a9a4a', bg: 'rgba(180,230,180,0.85)', border: '#4a9a4a' },
  rare:     { name: '精品', color: '#4a6ad9', bg: 'rgba(160,190,250,0.85)', border: '#4a6ad9' }
};

// ============ 兼容旧存档 ============
function normalizeSave(save) {
  if (!save) return null;
  if (Array.isArray(save.players) && save.players.length > 0) {
    // 兼容早期版本：补全新增字段
    save.crystals = save.crystals || 0;
    save.stages = save.stages || { cleared: [], current: 1 };
    save.players.forEach(p => {
      p.curHp = p.curHp || p.stats.hp;
      p.curMp = p.curMp || p.stats.mp;
      p.equipment = p.equipment || { weapon: null, armor: null, helmet: null, accessory: null };
      // v25: 背包分页结构兼容
      if (!p.inventory) p.inventory = {};
      // 装备：旧 equipment 数组 → 新 equipmentPages 分页数组
      if (Array.isArray(p.inventory.equipment)) {
        const oldEq = p.inventory.equipment;
        delete p.inventory.equipment;
        p.inventory.equipmentPages = oldEq.length > 0 ? [oldEq] : [[]];
        p.inventory.equipmentPage = 0;
      }
      if (!Array.isArray(p.inventory.equipmentPages) || p.inventory.equipmentPages.length === 0) {
        p.inventory.equipmentPages = [[]];
        p.inventory.equipmentPage = 0;
      }
      if (typeof p.inventory.equipmentPage !== 'number') p.inventory.equipmentPage = 0;
      // 材料：旧 materials 数组 → 新 materialsPages 分页数组
      if (Array.isArray(p.inventory.materials)) {
        const oldMat = p.inventory.materials;
        delete p.inventory.materials;
        p.inventory.materialsPages = oldMat.length > 0 ? [oldMat] : [[]];
        p.inventory.materialsPage = 0;
      }
      if (!Array.isArray(p.inventory.materialsPages) || p.inventory.materialsPages.length === 0) {
        p.inventory.materialsPages = [[]];
        p.inventory.materialsPage = 0;
      }
      if (typeof p.inventory.materialsPage !== 'number') p.inventory.materialsPage = 0;
      // v60: 重算旧存档的基础属性以适配新数值（v58 基础构建文档）
      // 原因：旧存档的 stats 持久化了旧基础值（如战士 hp:200），新存档用 hp:250
      //       normalizeSave 之前只补全新增字段，不会重算已有 stats，导致旧存档属性不匹配
      // 修复：根据当前等级用新公式重算 hp/mp/atk/def（str/dex/int/luk 保留原值）
      if (typeof p.level === 'number' && p.level >= 1 && p.stats) {
        var _lv = p.level;
        p.stats.hp = 250 + (_lv - 1) * 20;
        p.stats.mp = 50 + (_lv - 1) * 7;
        p.stats.atk = 35 + (_lv - 1) * 4;
        p.stats.def = 20 + (_lv - 1) * 3;
        // 同步 curHp/curMp 不超过新上限
        if (typeof p.curHp !== 'number' || p.curHp > p.stats.hp) p.curHp = p.stats.hp;
        if (typeof p.curMp !== 'number' || p.curMp > p.stats.mp) p.curMp = p.stats.mp;
      }
      // v34: 技能字段兼容
      if (!Array.isArray(p.skills)) {
        p.skills = SKILLS.map(s => ({ id: s.id, level: 0 }));
      } else {
        for (const sk of SKILLS) {
          if (!p.skills.find(x => x.id === sk.id)) p.skills.push({ id: sk.id, level: 0 });
        }
      }
      if (typeof p.skillPoints !== 'number') p.skillPoints = 0;
      // v48: 主动技能字段兼容
      if (!Array.isArray(p.activeSkills)) {
        p.activeSkills = ACTIVE_SKILLS.map(s => ({ id: s.id, level: 0 }));
      } else {
        for (const sk of ACTIVE_SKILLS) {
          if (!p.activeSkills.find(x => x.id === sk.id)) p.activeSkills.push({ id: sk.id, level: 0 });
        }
      }
    });
    return save;
  }
  // 旧版转新版
  return {
    ...save,
    mode: 'single',
    crystals: 0,
    stages: { cleared: [], current: 1 },
    map: '大地图',
    players: [{
      name: save.name || '无名英雄',
      charClass: save.charClass || 'warrior',
      level: save.level || 1,
      exp: save.exp || 0,
      stats: save.stats || {},
      curHp: (save.stats && save.stats.hp) || 100,
      curMp: (save.stats && save.stats.mp) || 50,
      equipment: { weapon: null, armor: null, helmet: null, accessory: null },
      inventory: { equipmentPages: [[]], equipmentPage: 0, materialsPages: [[]], materialsPage: 0 },
      // v34: 技能系统
      skills: SKILLS.map(s => ({ id: s.id, level: 0 })),
      activeSkills: ACTIVE_SKILLS.map(s => ({ id: s.id, level: 0 })),
      skillPoints: 0
    }]
  };
}

// ============ 屏幕切换 ============
function showScreen(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = document.getElementById('screen-' + name);
  if (el) el.classList.add('active');
  state.currentScreen = name;
}

// ============ 存档选择渲染 ============
async function refreshSaves() {
  try {
    const list = await window.game.save.list();
    state.saves = list.map(normalizeSave);
  } catch (e) {
    console.error('读取存档失败:', e);
    state.saves = new Array(6).fill(null);
  }
  renderSlots();
}

function formatDate(iso) {
  if (!iso) return '——';
  const d = new Date(iso);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function renderSlots() {
  const grid = document.getElementById('slotsGrid');
  grid.innerHTML = '';
  for (let i = 0; i < 6; i++) {
    const slotNum = i + 1;
    const save = state.saves[i];
    const el = document.createElement('div');
    el.className = save ? 'slot' : 'slot empty';

    if (save) {
      const mode = MODE_INFO[save.mode] || MODE_INFO.single;
      const players = save.players || [];
      const playerBadges = players.map(p => {
        const cls = CLASS_INFO[p.charClass] || CLASS_INFO.warrior;
        return `<span class="slot-player-badge"><span class="spb-emoji">${cls.avatar}</span>${escapeHtml(p.name)} · ${cls.name} · Lv.${p.level}</span>`;
      }).join('');
      const progress = `通关 ${(save.stages && save.stages.cleared.length) || 0}/${STAGES.length}`;

      el.innerHTML = `
        <div class="slot-header">
          <div class="slot-num-badge">${slotNum}</div>
          <div class="slot-mode-badge">${mode.icon} ${mode.name}</div>
        </div>
        <div class="slot-players">${playerBadges}</div>
        <div class="slot-footer">
          <span>💎 ${save.crystals || 0} · ${progress} · ${formatDate(save.updatedAt)}</span>
          <button class="slot-delete" data-action="delete-slot" data-slot="${slotNum}">删除</button>
        </div>
      `;
      el.addEventListener('click', (ev) => {
        if (ev.target.closest('[data-action="delete-slot"]')) return;
        enterGame(save);
      });
    } else {
      el.innerHTML = `
        <div class="slot-num">${slotNum}</div>
        <div class="empty-icon">➕</div>
        <div class="empty-text">空槽位 · 点击创建</div>
      `;
      el.addEventListener('click', () => startCreate(slotNum));
    }
    grid.appendChild(el);
  }
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

// ============ 创建存档 ============
function startCreate(slotNum) {
  state.selectedSlot = slotNum;
  state.selectedMode = 'single';
  state.selectedClass = { 1: null, 2: null };
  document.getElementById('charName1').value = '';
  document.getElementById('charName2').value = '';
  document.getElementById('createHint').textContent = '';
  document.querySelectorAll('.mode-card').forEach(c => {
    c.classList.toggle('selected', c.dataset.mode === 'single');
  });
  document.querySelectorAll('.class-card').forEach(c => c.classList.remove('selected'));
  document.getElementById('player2Row').style.display = 'none';
  showScreen('create');
  setTimeout(() => document.getElementById('charName1').focus(), 100);
}

function setMode(mode) {
  state.selectedMode = mode;
  document.querySelectorAll('.mode-card').forEach(c => {
    c.classList.toggle('selected', c.dataset.mode === mode);
  });
  document.getElementById('player2Row').style.display = (mode === 'double') ? '' : 'none';
}

async function confirmCreate() {
  const hint = document.getElementById('createHint');
  const name1 = document.getElementById('charName1').value.trim();
  const name2 = document.getElementById('charName2').value.trim();

  if (!name1) { hint.textContent = '请输入玩家 1 的角色名称'; return; }
  if (!state.selectedClass[1]) { hint.textContent = '请为玩家 1 选择一个职业'; return; }
  if (state.selectedMode === 'double') {
    if (!name2) { hint.textContent = '请输入玩家 2 的角色名称'; return; }
    if (!state.selectedClass[2]) { hint.textContent = '请为玩家 2 选择一个职业'; return; }
  }
  if (!state.selectedSlot) { hint.textContent = '存档位异常，请返回重试'; return; }

  const players = [{ name: name1, charClass: state.selectedClass[1] }];
  if (state.selectedMode === 'double') {
    players.push({ name: name2, charClass: state.selectedClass[2] });
  }

  hint.textContent = '创建中...';
  const res = await window.game.save.create(state.selectedSlot, state.selectedMode, players);
  if (!res.ok) { hint.textContent = res.msg || '创建失败'; return; }
  await refreshSaves();
  enterGame(res.data);
}

// ============ 删除存档 ============
async function deleteSlot(slotNum) {
  const slotEl = document.querySelector(`[data-slot="${slotNum}"]`);
  if (!slotEl) return;
  if (slotEl.dataset.confirming === '1') {
    await window.game.save.remove(slotNum);
    await refreshSaves();
    return;
  }
  slotEl.dataset.confirming = '1';
  const original = slotEl.textContent;
  slotEl.textContent = '再次点击确认删除';
  slotEl.style.background = '#d94a2a';
  slotEl.style.color = '#fff';
  setTimeout(() => {
    if (slotEl.dataset.confirming === '1') {
      delete slotEl.dataset.confirming;
      slotEl.textContent = original;
      slotEl.style.background = '';
      slotEl.style.color = '';
    }
  }, 2500);
}

// ============ 进入游戏（大地图） ============
async function enterGame(save) {
  state.currentSave = save;
  renderMapHeader(save);
  renderMapStage(save);
  showScreen('map');
}

function renderMapHeader(save) {
  // 玩家信息条
  const bar = document.getElementById('mapPlayersBar');
  const players = save.players || [];
  bar.innerHTML = players.map(p => {
    const cls = CLASS_INFO[p.charClass] || CLASS_INFO.warrior;
    return `<span class="mpb"><span class="mpb-emoji">${cls.avatar}</span><span class="mpb-name">${escapeHtml(p.name)}</span><span class="mpb-lv">Lv.${p.level}</span></span>`;
  }).join('');
  // 水晶已移到背包面板，大地图不显示
}

function renderMapStage(save) {
  const stage = document.getElementById('mapStage');
  const cleared = (save.stages && save.stages.cleared) || [];
  const current = (save.stages && save.stages.current) || 1;

  // 地图背景：草地+水域+山脉纹理（用 CSS 渐变 + emoji 装饰）
  let html = '<div class="landmark-map-bg"></div>';

  // 装饰性 emoji（树、花、山）撒在地图上做氛围
  const decor = [
    { e: '🌳', x: 8, y: 30 }, { e: '🌲', x: 20, y: 18 }, { e: '🌴', x: 35, y: 88 },
    { e: 'flower', x: 50, y: 50 }, { e: '⛰️', x: 70, y: 15 }, { e: '🌲', x: 82, y: 50 },
    { e: '🌳', x: 65, y: 85 }, { e: '🌵', x: 92, y: 88 }, { e: '🌿', x: 15, y: 60 },
    { e: '🌷', x: 40, y: 30 }, { e: '🌊', x: 5, y: 90 }, { e: '🌊', x: 95, y: 50 }
  ];
  decor.forEach(d => {
    const ic = d.e === 'flower' ? '🌼' : d.e;
    html += '<div class="map-decor" style="left:' + d.x + '%;top:' + d.y + '%;">' + ic + '</div>';
  });

  // 路径连线（用 SVG 在地标之间画虚线）
  const pathPoints = STAGES.map(s => s.xPct + ',' + s.yPct).join(' ');
  html += '<svg class="map-svg" viewBox="0 0 100 100" preserveAspectRatio="none">' +
    '<polyline points="' + pathPoints + '" fill="none" stroke="#ffe9a0" stroke-width="0.6" stroke-dasharray="1.5 1.2" stroke-linecap="round" stroke-linejoin="round" />' +
    '</svg>';

  // 地标节点
  STAGES.forEach(s => {
    const isCleared = cleared.includes(s.id);
    // v66: 已通关的关卡始终可再次进入（即使 current 前移），保证能回到之前的关卡
    const isLocked = s.id > current && !isCleared;
    const isCurrent = s.id === current;
    let cls = 'landmark';
    if (isCleared) cls += ' cleared';
    if (isCurrent) cls += ' current';
    if (isLocked) cls += ' locked';
    const label = isLocked ? '🔒' : s.icon;
    html += '<div class="' + cls + '" style="left:' + s.xPct + '%;top:' + s.yPct + '%;" data-stage-id="' + s.id + '" data-action="click-stage">' +
      '<div class="landmark-pin">' +
        '<div class="landmark-icon">' + label + '</div>' +
        '<div class="landmark-dot"></div>' +
      '</div>' +
      '<div class="landmark-label">' + escapeHtml(s.name) + '</div>' +
      (isCleared ? '<div class="landmark-check">✓</div>' : '') +
      (isCurrent ? '<div class="landmark-hint">▶</div>' : '') +
      '</div>';
  });
  stage.innerHTML = html;
}
// ============ 关卡详情弹层 ============
function showStagePopup(stageId) {
  const s = STAGES.find(x => x.id === stageId);
  if (!s) return;
  const cleared = (state.currentSave.stages && state.currentSave.stages.cleared) || [];
  const current = (state.currentSave.stages && state.currentSave.stages.current) || 1;
  const isCleared = cleared.includes(s.id);
  // v66: 已通关的关卡始终可再次进入（即使 current 前移），保证能回到之前的关卡
  const isLocked = s.id > current && !isCleared;

  const popup = document.getElementById('stagePopup');
  const content = document.getElementById('stagePopupContent');

  if (isLocked) {
    content.innerHTML = `
      <h3>🔒 ${escapeHtml(s.name)}</h3>
      <p class="popup-locked">尚未解锁</p>
      <p class="popup-tip">通关前一个关卡后解锁</p>
      <button class="btn btn-secondary" data-action="close-stage-popup">关闭</button>`;
  } else {
    content.innerHTML = `
      <h3>${s.icon} ${escapeHtml(s.name)}</h3>
      <div class="popup-info">
        <p>奖励：💎 ${s.monster.crystals} · 经验 ${s.monster.exp}</p>
      </div>
      <div class="popup-actions">
        <button class="btn btn-primary" data-action="enter-battle" data-stage-id="${s.id}">${isCleared ? '🔄 重新挑战' : '⚔️ 进入战斗'}</button>
        <button class="btn btn-secondary" data-action="close-stage-popup">取消</button>
      </div>`;
  }
  popup.style.display = 'flex';
}

function hideStagePopup() {
  document.getElementById('stagePopup').style.display = 'none';
}

// ============ 战斗系统 ============
function enterBattle(stageId) {
  if (stageId === 1 && typeof enterStage1 === 'function') {
    // 第一关：横版卷轴
    enterStage1();
    return;
  }
  // v54: 第二关 — 黑暗洞窟（横版卷轴）
  if (stageId === 2 && typeof enterStage2 === 'function') {
    enterStage2();
    return;
  }
  // v63: 第三关 — 风暴峡谷
  if (stageId === 3 && typeof enterStage3 === 'function') {
    enterStage3();
    return;
  }
  const s = STAGES.find(x => x.id === stageId);
  if (!s) return;
  hideStagePopup();

  // 初始化战斗状态
  const players = state.currentSave.players.map(p => ({
    ...p,
    battleHp: p.curHp,
    battleMp: p.curMp,
    alive: true
  }));
  const enemy = { ...s.monster, maxHp: s.monster.hp, curHp: s.monster.hp };

  state.battleState = {
    stage: s,
    players,
    enemy,
    turn: 0,            // 当前轮到的玩家索引（双人模式轮流）
    log: [`遭遇 ${s.monster.name}！`],
    finished: false,
    result: null        // 'win' | 'lose' | 'flee'
  };

  document.getElementById('battleTitle').textContent = `${s.icon} ${s.name}`;
  renderBattle();
  showScreen('battle');
}

// 计算实际属性（基础 + 装备加成）
// v34: 技能定义（类似造梦西游：升级获得SP，学习/升级技能消耗SP）
// v37: 技能不限制等级（maxLevel=999），加点改用水晶
const SKILLS = [
  { id: 'heavy_strike', name: '重击', icon: '💥', desc: '每级 +5 攻击力', unlockLevel: 1,  maxLevel: 999, effect: 'atk' },
  { id: 'iron_skin',    name: '铁骨', icon: '🛡️', desc: '每级 +3 防御力', unlockLevel: 1,  maxLevel: 999, effect: 'def' },
  { id: 'vitality',     name: '生命强化', icon: '❤️', desc: '每级 +30 最大HP', unlockLevel: 1,  maxLevel: 999, effect: 'hp' },
  { id: 'mana_surge',   name: '灵力涌动', icon: '🔵', desc: '每级 +15 最大MP', unlockLevel: 1,  maxLevel: 999, effect: 'mp' },
  { id: 'crit_master',  name: '暴击精通', icon: '🎯', desc: '每级 +4% 暴击率', unlockLevel: 1, maxLevel: 999, effect: 'crit' },
  { id: 'counter_shield', name: '反击之盾', icon: '⚡', desc: '每级 +4% 减伤', unlockLevel: 1, maxLevel: 999, effect: 'reduce' },
  // v37 新增：每秒回血/回蓝
  { id: 'hp_regen',     name: '回血术', icon: '💚', desc: '每级 +1 每秒回血', unlockLevel: 1, maxLevel: 999, effect: 'hpRegen' },
  { id: 'mp_regen',     name: '冥想', icon: '💫', desc: '每级 +1 每秒回蓝', unlockLevel: 1, maxLevel: 999, effect: 'mpRegen' }
];

// v48: 主动技能（U 键触发）
const ACTIVE_SKILLS = [
  {
    id: 'thrust',
    name: '突刺',
    icon: '🗡️',  // v51: 美化图标（剑）
    desc: '平举剑向前冲刺，对路径敌人造成伤害（U键触发）',
    unlockLevel: 1,        // 1级可学习
    maxLevel: 5,           // 共5个点数
    levelStep: 4,          // 每四级可加点一次
    key: 'U',
    levels: [
      { damage: 80,  mpCost: 10, dashDist: 180, duration: 18 },  // v49: 距离增加 Lv1
      { damage: 130, mpCost: 15, dashDist: 210, duration: 18 },  // Lv2
      { damage: 180, mpCost: 20, dashDist: 240, duration: 18 },  // Lv3
      { damage: 230, mpCost: 25, dashDist: 270, duration: 18 },  // Lv4
      { damage: 280, mpCost: 30, dashDist: 300, duration: 18 }   // Lv5
    ]
  }
];

// v48: 主动技能某等级的解锁等级（每级 +4 玩家等级）
function getActiveSkillUnlockLevel(skill, targetLevel) {
  return skill.unlockLevel + (targetLevel - 1) * skill.levelStep;
}

// v48: 获取玩家主动技能等级
function getActiveSkillLevel(player, skillId) {
  if (!player.activeSkills) return 0;
  const s = player.activeSkills.find(x => x.id === skillId);
  return s ? (s.level || 0) : 0;
}

// v37: 计算技能升级消耗的水晶（当前等级+1）*1000
function getSkillCost(currentLevel) {
  return (currentLevel + 1) * 1000;
}

// v34: 获取玩家技能等级（兼容旧存档）
function getSkillLevel(player, skillId) {
  if (!player.skills) return 0;
  const s = player.skills.find(x => x.id === skillId);
  return s ? (s.level || 0) : 0;
}

// v34: 计算技能总加成
function getSkillBonus(player) {
  const bonus = { atk: 0, def: 0, hp: 0, mp: 0, crit: 0, reduce: 0, hpRegen: 0, mpRegen: 0 };
  if (!player.skills) return bonus;
  for (const sk of SKILLS) {
    const lv = getSkillLevel(player, sk.id);
    if (lv <= 0) continue;
    if (sk.effect === 'atk') bonus.atk += 5 * lv;
    else if (sk.effect === 'def') bonus.def += 3 * lv;
    else if (sk.effect === 'hp') bonus.hp += 30 * lv;
    else if (sk.effect === 'mp') bonus.mp += 15 * lv;
    else if (sk.effect === 'crit') bonus.crit += 4 * lv;
    else if (sk.effect === 'reduce') bonus.reduce += 4 * lv;
    else if (sk.effect === 'hpRegen') bonus.hpRegen += 1 * lv;
    else if (sk.effect === 'mpRegen') bonus.mpRegen += 1 * lv;
  }
  return bonus;
}

// v34: 学习/升级技能
async function learnSkill(skillId) {
  const save = state.currentSave;
  if (!save) return;
  const p = save.players[state.panelPlayerIdx];
  if (!p) return;
  const skill = SKILLS.find(s => s.id === skillId);
  if (!skill) return;
  if ((p.level || 1) < skill.unlockLevel) return;
  const curLevel = getSkillLevel(p, skillId);
  if (curLevel >= skill.maxLevel) return;
  // v37: 改用水晶消耗 = (当前等级+1)*1000
  const cost = getSkillCost(curLevel);
  const crystals = save.crystals || 0;
  if (crystals < cost) return;
  save.crystals = crystals - cost;
  if (!p.skills) p.skills = [];
  const exist = p.skills.find(x => x.id === skillId);
  if (exist) exist.level = curLevel + 1;
  else p.skills.push({ id: skillId, level: 1 });
  renderSkillModal();
  // v37: 同时保存水晶和玩家数据
  await window.game.save.update(save.slot, { players: save.players, crystals: save.crystals });
  // v59: 学习心法后实时刷新角色面板属性（原 renderInventory 函数不存在，属性不会更新）
  if (document.getElementById('overlay-character') && document.getElementById('overlay-character').style.display === 'flex') {
    renderCharacterPanel();
  }
}

// v48: 学习/升级主动技能（按等级解锁，每4级加一点）
async function learnActiveSkill(skillId) {
  const save = state.currentSave;
  if (!save) return;
  const p = save.players[0];
  if (!p) return;
  const skill = ACTIVE_SKILLS.find(s => s.id === skillId);
  if (!skill) return;
  const curLevel = getActiveSkillLevel(p, skillId);
  if (curLevel >= skill.maxLevel) return;
  // v48: 加点等级解锁（每4级）
  const unlockLv = getActiveSkillUnlockLevel(skill, curLevel + 1);
  if ((p.level || 1) < unlockLv) return;
  const cost = getSkillCost(curLevel);
  const crystals = save.crystals || 0;
  if (crystals < cost) return;
  save.crystals = crystals - cost;
  if (!p.activeSkills) p.activeSkills = [];
  const exist = p.activeSkills.find(x => x.id === skillId);
  if (exist) exist.level = curLevel + 1;
  else p.activeSkills.push({ id: skillId, level: 1 });
  renderSkillModal();
  await window.game.save.update(save.slot, { players: save.players, crystals: save.crystals });
  // v59: 学习主动技能后实时刷新角色面板属性
  if (document.getElementById('overlay-character') && document.getElementById('overlay-character').style.display === 'flex') {
    renderCharacterPanel();
  }
}

// v48: 渲染独立技能界面（分页：技能/心法）
function renderSkillModal() {
  const save = state.currentSave;
  if (!save) return;
  const p = save.players[0];
  if (!p) return;
  if (!p.skills) p.skills = [];
  if (!p.activeSkills) p.activeSkills = ACTIVE_SKILLS.map(s => ({ id: s.id, level: 0 }));
  // v37: 显示水晶余额（取代 SP）
  const crystals = save.crystals || 0;
  const crystalBadge = document.getElementById('skillModalSp');
  if (crystalBadge) crystalBadge.textContent = '💎 ' + crystals;
  const infoEl = document.getElementById('skillPlayerInfo');
  if (infoEl) {
    const stats = calcEffectiveStats(p);
    infoEl.innerHTML = '<b>' + escapeHtml(p.name) + '</b> Lv.' + p.level +
      ' · ⚔️攻 ' + stats.atk + ' · 🛡️防 ' + stats.def +
      ' · ❤️HP ' + stats.hp + ' · 🔵MP ' + stats.mp +
      ' · 💚回血 ' + stats.hpRegen + '/s · 💫回蓝 ' + stats.mpRegen + '/s';
  }
  // v48: 更新 tab 高亮
  document.querySelectorAll('.skill-tab').forEach(function(t) {
    t.classList.toggle('active', t.dataset.skillTab === state.skillTab);
  });
  const listEl = document.getElementById('skillModalList');
  if (!listEl) return;
  let html = '';
  if (state.skillTab === 'active') {
    // ===== 主动技能页 =====
    for (const sk of ACTIVE_SKILLS) {
      const lv = getActiveSkillLevel(p, sk.id);
      const nextLv = lv + 1;
      const unlockLv = getActiveSkillUnlockLevel(sk, nextLv);
      const locked = (p.level || 1) < unlockLv;
      const maxed = lv >= sk.maxLevel;
      const cost = getSkillCost(lv);
      const canLearn = !locked && !maxed && crystals >= cost;
      let cardClass = 'skill-card skill-card-active';
      if (locked) cardClass += ' locked';
      else if (maxed) cardClass += ' maxed';
      else if (lv > 0) cardClass += ' learned';
      html += '<div class="' + cardClass + '">';
      html += '<div class="skill-icon">' + sk.icon + '</div>';
      html += '<div class="skill-info">';
      html += '<div class="skill-name">' + escapeHtml(sk.name);
      html += '<span class="skill-key-tag">' + sk.key + '键</span>';
      html += '<span class="skill-level-pips"><span class="skill-level-text">Lv.' + lv + '/' + sk.maxLevel + '</span></span>';
      html += '</div>';
      html += '<div class="skill-desc">' + sk.desc + '</div>';
      // 显示当前等级数值
      if (lv > 0) {
        const cur = sk.levels[lv - 1];
        html += '<div class="skill-stats">伤害 ' + cur.damage + ' · 蓝耗 ' + cur.mpCost + ' · 冲刺 ' + cur.dashDist + 'px</div>';
      }
      // 显示下一级数值
      if (!locked && !maxed) {
        const next = sk.levels[nextLv - 1];
        html += '<div class="skill-next-stats">下一级：伤害 ' + next.damage + ' · 蓝耗 ' + next.mpCost + ' · 冲刺 ' + next.dashDist + 'px</div>';
        html += '<div class="skill-cost">消耗 💎 ' + cost + '</div>';
      }
      html += '</div>';
      if (locked) {
        html += '<span class="skill-locked-tag">Lv.' + unlockLv + ' 解锁</span>';
      } else if (maxed) {
        html += '<span class="skill-maxed-tag">已满级</span>';
      } else {
        html += '<button class="skill-learn-btn" data-action="learn-active-skill" data-skill-id="' + sk.id + '"' + (canLearn ? '' : ' disabled') + '>' + (lv > 0 ? '升级' : '学习') + '</button>';
      }
      html += '</div>';
    }
  } else {
    // ===== 心法页 =====
    for (const sk of SKILLS) {
      const lv = getSkillLevel(p, sk.id);
      const locked = (p.level || 1) < sk.unlockLevel;
      const maxed = lv >= sk.maxLevel;
      const cost = getSkillCost(lv);
      const canLearn = !locked && !maxed && crystals >= cost;
      let cardClass = 'skill-card';
      if (locked) cardClass += ' locked';
      else if (maxed) cardClass += ' maxed';
      else if (lv > 0) cardClass += ' learned';
      let pips = '<span class="skill-level-text">Lv.' + lv + '</span>';
      html += '<div class="' + cardClass + '">';
      html += '<div class="skill-icon">' + sk.icon + '</div>';
      html += '<div class="skill-info">';
      html += '<div class="skill-name">' + escapeHtml(sk.name);
      html += '<span class="skill-level-pips">' + pips + '</span>';
      html += '</div>';
      html += '<div class="skill-desc">' + sk.desc + '</div>';
      if (!locked && !maxed) {
        html += '<div class="skill-cost">消耗 💎 ' + cost + '</div>';
      }
      html += '</div>';
      if (locked) {
        html += '<span class="skill-locked-tag">Lv.' + sk.unlockLevel + ' 解锁</span>';
      } else if (maxed) {
        html += '<span class="skill-maxed-tag">已满级</span>';
      } else {
        html += '<button class="skill-learn-btn" data-action="learn-skill" data-skill-id="' + sk.id + '"' + (canLearn ? '' : ' disabled') + '>' + (lv > 0 ? '升级' : '学习') + '</button>';
      }
      html += '</div>';
    }
  }
  listEl.innerHTML = html;
}

// v35: 打开/关闭技能界面
function openSkills() {
  renderSkillModal();
  document.getElementById('overlay-skills').style.display = 'flex';
}
function closeSkills() {
  document.getElementById('overlay-skills').style.display = 'none';
  // v59: 关闭技能界面时同步刷新背后的角色面板属性（装备+心法加成实时显示）
  if (document.getElementById('overlay-character') && document.getElementById('overlay-character').style.display === 'flex') {
    renderCharacterPanel();
  }
}
// v35: 游戏中打开技能界面（暂停游戏）
function openStageSkills() {
  if (typeof stage1State !== 'undefined') stage1State.paused = true;
  openSkills();
}
function closeStageSkills() {
  if (typeof stage1State !== 'undefined') {
    stage1State.paused = false;
    stage1State.lastTime = performance.now();
  }
  closeSkills();
}

function calcEffectiveStats(player) {
  const base = { ...player.stats };
  // v61: 初始化回血回蓝（装备也可能提供）
  base.hpRegen = 0;
  base.mpRegen = 0;
  const eq = player.equipment || {};
  Object.values(eq).forEach(item => {
    if (!item) return;
    base.atk += item.atk || 0;
    base.def += item.def || 0;
    base.hp += item.hp || 0;
    base.mp += item.mp || 0;
    // v61: 装备附加回血/回蓝加成（蝙蝠王冠有 mpRegen）
    base.hpRegen += item.hpRegen || 0;
    base.mpRegen += item.mpRegen || 0;
  });
  // v34: 应用技能加成
  const sb = getSkillBonus(player);
  base.atk += sb.atk;
  base.def += sb.def;
  base.hp += sb.hp;
  base.mp += sb.mp;
  base.crit = sb.crit;
  base.reduce = sb.reduce;
  // v37: 回血回蓝属性（v61: 与装备加成累加）
  base.hpRegen += sb.hpRegen;
  base.mpRegen += sb.mpRegen;
  return base;
}

function renderBattle() {
  const bs = state.battleState;
  if (!bs) return;

  // 玩家栏
  const playersEl = document.getElementById('battlePlayers');
  playersEl.innerHTML = bs.players.map((p, idx) => {
    const cls = CLASS_INFO[p.charClass] || CLASS_INFO.warrior;
    const stats = calcEffectiveStats(p);
    const hpPct = Math.max(0, Math.min(100, (p.battleHp / stats.hp) * 100));
    const mpPct = Math.max(0, Math.min(100, (p.battleMp / stats.mp) * 100));
    const active = (idx === bs.turn) && !bs.finished ? ' active' : '';
    const dead = !p.alive ? ' dead' : '';
    return `<div class="bp${active}${dead}">
      <div class="bp-head"><span class="bp-emoji">${cls.avatar}</span><span class="bp-name">${escapeHtml(p.name)}</span><span class="bp-lv">Lv.${p.level}</span></div>
      <div class="bp-bar hp"><div class="bp-bar-fill" style="width:${hpPct}%"></div><span class="bp-bar-text">${Math.max(0,p.battleHp)}/${stats.hp}</span></div>
      <div class="bp-bar mp"><div class="bp-bar-fill" style="width:${mpPct}%"></div><span class="bp-bar-text">${Math.max(0,p.battleMp)}/${stats.mp}</span></div>
    </div>`;
  }).join('');

  // 敌人
  const enemyEl = document.getElementById('battleEnemy');
  const e = bs.enemy;
  const eHpPct = Math.max(0, Math.min(100, (e.curHp / e.maxHp) * 100));
  enemyEl.innerHTML = `<div class="be-card">
    <div class="be-emoji">👾</div>
    <div class="be-name">${escapeHtml(e.name)}</div>
    <div class="bp-bar hp"><div class="bp-bar-fill" style="width:${eHpPct}%"></div><span class="bp-bar-text">${Math.max(0,e.curHp)}/${e.maxHp}</span></div>
  </div>`;

  // 日志
  const logEl = document.getElementById('battleLog');
  logEl.innerHTML = bs.log.slice(-4).map(l => `<p>${escapeHtml(l)}</p>`).join('');

  // 行动按钮
  const actEl = document.getElementById('battleActions');
  if (bs.finished) {
    if (bs.result === 'win') {
      actEl.innerHTML = `<button class="btn btn-primary" data-action="finish-battle-win">🎉 领取奖励并返回</button>`;
    } else if (bs.result === 'lose') {
      actEl.innerHTML = `<button class="btn btn-primary" data-action="finish-battle-lose">💀 返回大地图</button>`;
    } else {
      actEl.innerHTML = `<button class="btn btn-secondary" data-action="finish-battle-flee">返回大地图</button>`;
    }
  } else {
    const p = bs.players[bs.turn];
    const cls = CLASS_INFO[p.charClass] || CLASS_INFO.warrior;
    const canSkill = p.battleMp >= 15;
    actEl.innerHTML = `
      <div class="ba-turn">${cls.avatar} ${escapeHtml(p.name)} 的回合</div>
      <div class="ba-buttons">
        <button class="btn btn-primary" data-action="battle-attack">⚔️ 普攻</button>
        <button class="btn ${canSkill ? 'btn-primary' : 'btn-secondary'}" data-action="battle-skill" ${canSkill ? '' : 'disabled'}>🔮 技能 (15 MP)</button>
      </div>`;
  }
}

function battleAttack() {
  const bs = state.battleState;
  if (!bs || bs.finished) return;
  const p = bs.players[bs.turn];
  if (!p.alive) { nextTurn(); return; }
  const stats = calcEffectiveStats(p);
  const dmg = Math.max(1, stats.atk - bs.enemy.def);
  bs.enemy.curHp -= dmg;
  bs.log.push(`${p.name} 攻击 ${bs.enemy.name}，造成 ${dmg} 伤害`);

  if (bs.enemy.curHp <= 0) {
    bs.enemy.curHp = 0;
    bs.finished = true;
    bs.result = 'win';
    bs.log.push(`击败了 ${bs.enemy.name}！`);
    renderBattle();
    return;
  }
  enemyCounter();
}

function battleSkill() {
  const bs = state.battleState;
  if (!bs || bs.finished) return;
  const p = bs.players[bs.turn];
  if (!p.alive) { nextTurn(); return; }
  if (p.battleMp < 15) return;
  p.battleMp -= 15;
  const stats = calcEffectiveStats(p);
  // 法师技能伤害更高，战士技能伤害中等但有吸血
  const multiplier = p.charClass === 'mage' ? 2.0 : 1.5;
  const dmg = Math.max(1, Math.floor(stats.atk * multiplier) - bs.enemy.def);
  bs.enemy.curHp -= dmg;
  bs.log.push(`${p.name} 释放技能，造成 ${dmg} 伤害！`);
  if (p.charClass === 'warrior') {
    const heal = Math.floor(dmg * 0.3);
    p.battleHp = Math.min(stats.hp, p.battleHp + heal);
    bs.log.push(`${p.name} 吸血恢复 ${heal} HP`);
  }

  if (bs.enemy.curHp <= 0) {
    bs.enemy.curHp = 0;
    bs.finished = true;
    bs.result = 'win';
    bs.log.push(`击败了 ${bs.enemy.name}！`);
    renderBattle();
    return;
  }
  enemyCounter();
}

function enemyCounter() {
  const bs = state.battleState;
  // 攻击第一个存活玩家
  const target = bs.players.find(p => p.alive);
  if (!target) {
    bs.finished = true;
    bs.result = 'lose';
    bs.log.push('所有玩家倒下...');
    renderBattle();
    return;
  }
  const stats = calcEffectiveStats(target);
  const dmg = Math.max(1, bs.enemy.atk - stats.def);
  target.battleHp -= dmg;
  bs.log.push(`${bs.enemy.name} 攻击 ${target.name}，造成 ${dmg} 伤害`);
  if (target.battleHp <= 0) {
    target.battleHp = 0;
    target.alive = false;
    bs.log.push(`${target.name} 倒下了！`);
    if (bs.players.every(p => !p.alive)) {
      bs.finished = true;
      bs.result = 'lose';
      bs.log.push('全军覆没...');
      renderBattle();
      return;
    }
  }
  nextTurn();
}

function nextTurn() {
  const bs = state.battleState;
  if (bs.finished) return;
  bs.turn = (bs.turn + 1) % bs.players.length;
  // 跳过已倒下玩家
  let safety = 0;
  while (!bs.players[bs.turn].alive && safety < 10) {
    bs.turn = (bs.turn + 1) % bs.players.length;
    safety++;
  }
  renderBattle();
}

async function finishBattleWin() {
  const bs = state.battleState;
  if (!bs) return;
  const stage = bs.stage;
  const save = state.currentSave;

  // 发放奖励
  save.crystals = (save.crystals || 0) + stage.monster.crystals;
  // 经验分给所有存活玩家
  const survivors = bs.players.filter(p => p.alive);
  survivors.forEach(p => {
    const player = save.players.find(sp => sp.name === p.name);
    if (!player) return;
    player.exp = (player.exp || 0) + stage.monster.exp;
    // 升级判定
    while (player.exp >= player.level * 100) {
      player.exp -= player.level * 100;
      player.level++;
      // 升级提升属性
      // v58: 按基础构建文档调整每级成长（统一：hp+20, mp+7, atk+4, def+3）
      if (player.charClass === 'warrior') {
        player.stats.hp += 20; player.stats.mp += 7;
        player.stats.atk += 4; player.stats.def += 3;
        player.stats.str += 2;
      } else {
        player.stats.hp += 20; player.stats.mp += 7;
        player.stats.atk += 4; player.stats.def += 3;
        player.stats.int += 3;
      }
      player.curHp = player.stats.hp;
      player.curMp = player.stats.mp;
    }
    // 同步战斗结束后的当前 HP/MP
    player.curHp = p.battleHp;
    player.curMp = p.battleMp;
  });
  // 倒下玩家 HP 设为 1（复活）
  bs.players.filter(p => !p.alive).forEach(p => {
    const player = save.players.find(sp => sp.name === p.name);
    if (player) { player.curHp = 1; player.curMp = player.stats.mp; }
  });

  // 解锁下一关
  if (!save.stages.cleared.includes(stage.id)) {
    save.stages.cleared.push(stage.id);
    if (stage.id >= save.stages.current && stage.id < STAGES.length) {
      save.stages.current = stage.id + 1;
    }
  }

  // 掉落装备（50% 概率）
  let dropMsg = '';
  const firstSurvivor = save.players.find(sp => survivors[0] && sp.name === survivors[0].name);
  if (firstSurvivor && Math.random() < 0.5) {
    const tpl = EQUIP_TEMPLATES[Math.floor(Math.random() * EQUIP_TEMPLATES.length)];
    const drop = { ...tpl, uid: 'e' + Date.now() + Math.floor(Math.random()*1000) };
    // v25: 放入第一个有空位的装备页
    {
      const pages = firstSurvivor.inventory.equipmentPages || (firstSurvivor.inventory.equipmentPages = [[]]);
      let placed = false;
      for (let i = 0; i < pages.length; i++) {
        if (pages[i].length < INV_PAGE_SIZE) { pages[i].push(drop); placed = true; break; }
      }
      if (!placed) pages.push([drop]);
    }
    dropMsg = `掉落装备：${drop.icon} ${drop.name}`;
  }
  // 掉落材料（80% 概率）
  if (firstSurvivor && Math.random() < 0.8) {
    const mat = MATERIAL_TEMPLATES[Math.floor(Math.random() * MATERIAL_TEMPLATES.length)];
    // v25: 材料放入第一个有空位的材料页
    {
      const pages = firstSurvivor.inventory.materialsPages || (firstSurvivor.inventory.materialsPages = [[]]);
      let foundPage = -1, foundIdx = -1;
      for (let i = 0; i < pages.length; i++) {
        const idx = pages[i].findIndex(m => m.name === mat.name);
        if (idx >= 0) { foundPage = i; foundIdx = idx; break; }
      }
      if (foundPage >= 0) {
        pages[foundPage][foundIdx].count++;
      } else {
        let placed = false;
        for (let i = 0; i < pages.length; i++) {
          if (pages[i].length < INV_PAGE_SIZE) { pages[i].push({ ...mat, count: 1 }); placed = true; break; }
        }
        if (!placed) pages.push([{ ...mat, count: 1 }]);
      }
    }
    if (dropMsg) dropMsg += '；';
    else dropMsg = '';
    dropMsg += `获得材料：${mat.icon} ${mat.name}`;
  }
  if (dropMsg) {
    // 显示在弹窗？这里简化：直接通过 alert 替代为 log
    // 实际把它加到日志末尾显示
  }

  // 保存
  await window.game.save.update(save.slot, {
    crystals: save.crystals,
    players: save.players,
    stages: save.stages
  });

  state.battleState = null;
  renderMapHeader(save);
  renderMapStage(save);
  showScreen('map');

  // 简单的胜利提示（用 log 区显示）
  if (dropMsg) {
    setTimeout(() => {
      const logEl = document.getElementById('battleLog');
      // 由于已切到 map 屏幕，这里用 popup 提示
      showStagePopup(stage.id);
      const content = document.getElementById('stagePopupContent');
      content.innerHTML = `<h3>🎉 胜利！</h3>
        <div class="popup-info">
          <p>获得 💎 ${stage.monster.crystals}</p>
          <p>获得经验 ${stage.monster.exp}</p>
          ${dropMsg ? `<p>${dropMsg}</p>` : ''}
        </div>
        <button class="btn btn-primary" data-action="close-stage-popup">确定</button>`;
    }, 100);
  }
}

async function finishBattleLose() {
  const save = state.currentSave;
  // 失败：HP 恢复一半
  save.players.forEach(p => {
    p.curHp = Math.max(1, Math.floor(p.stats.hp / 2));
    p.curMp = p.stats.mp;
  });
  await window.game.save.update(save.slot, { players: save.players });
  state.battleState = null;
  renderMapHeader(save);
  renderMapStage(save);
  showScreen('map');
}

function fleeBattle() {
  if (state.battleState && !state.battleState.finished) {
    state.battleState.finished = true;
    state.battleState.result = 'flee';
  }
  state.battleState = null;
  showScreen('map');
}

// ============ 角色面板 ============
function openCharacterPanel() {
  state.panelPlayerIdx = 0;
  state.panelTab = 'equipment';
  renderCharacterPanel();
  document.getElementById('overlay-character').style.display = 'flex';
}

function closeCharacterPanel() {
  document.getElementById('overlay-character').style.display = 'none';
  // 如果当前在关卡内（stage 屏幕），关闭背包时恢复游戏
  if (state.currentScreen === 'stage' && stage1State.active && stage1State.paused) {
    stage1State.paused = false;
    stage1State.lastTime = performance.now();
  }
}

function renderCharacterPanel() {
  const save = state.currentSave;
  if (!save) return;
  const players = save.players || [];

  // 玩家切换标签
  const tabsEl = document.getElementById('charTabs');
  tabsEl.innerHTML = players.map((p, idx) => {
    const cls = CLASS_INFO[p.charClass] || CLASS_INFO.warrior;
    const active = idx === state.panelPlayerIdx ? ' active' : '';
    return `<button class="char-tab${active}" data-char-tab="${idx}">${cls.avatar} ${escapeHtml(p.name)}</button>`;
  }).join('');

  const p = players[state.panelPlayerIdx];
  if (!p) return;

  // 装备槽（v25: 加 tooltip 显示属性）
  // v62: 修复3 - tooltip 添加 mpRegen/hpRegen 显示
  // v62: 修复4 - 装备槽背景色随装备 rarity 变化
  const eq = p.equipment || {};
  ['weapon', 'armor', 'helmet', 'accessory'].forEach(slot => {
    const item = eq[slot];
    const itemEl = document.getElementById('equip-' + slot);
    const slotEl = itemEl ? itemEl.closest('.equip-slot') : null;
    // v62: 清除旧的 rarity class
    if (slotEl) {
      slotEl.classList.remove('rarity-common', 'rarity-uncommon', 'rarity-rare');
    }
    if (item) {
      itemEl.innerHTML = `<span class="ei-icon">${item.icon}</span><span class="ei-name">${escapeHtml(item.name)}</span>`;
      if (slotEl) {
        slotEl.classList.add('has-item');
        // v62: 添加 rarity class 让背景色跟随装备品质
        const rarity = item.rarity || 'common';
        slotEl.classList.add('rarity-' + rarity);
        // v25: 生成 tooltip 内容（v62: 添加 mpRegen/hpRegen）
        const stats = [];
        if (item.atk) stats.push('⚔️ 攻击 +' + item.atk);
        if (item.def) stats.push('🛡️ 防御 +' + item.def);
        if (item.hp) stats.push('❤️ HP +' + item.hp);
        if (item.mp) stats.push('🔵 MP +' + item.mp);
        if (item.mpRegen) stats.push('💫 回蓝 +' + item.mpRegen);
        if (item.hpRegen) stats.push('💚 回血 +' + item.hpRegen);
        const rarityName = (RARITY_INFO[item.rarity] || RARITY_INFO.common).name;
        const slotNames = { weapon: '武器', armor: '盔甲', helmet: '头盔', accessory: '法宝' };
        const tooltip = item.name + ' (' + slotNames[slot] + '·' + rarityName + ')\n' +
          (stats.length > 0 ? stats.join('  ') : '无属性') + '\n点击卸下';
        slotEl.setAttribute('title', tooltip);
        slotEl.dataset.equipTooltip = tooltip;
      }
    } else {
      itemEl.innerHTML = '—';
      if (slotEl) {
        slotEl.classList.remove('has-item');
        slotEl.removeAttribute('title');
        delete slotEl.dataset.equipTooltip;
      }
    }
  });

  // 属性
  const stats = calcEffectiveStats(p);
  const statsEl = document.getElementById('charStats');
  statsEl.innerHTML = `
    <div class="cs-row"><span>❤️ HP</span><b>${stats.hp}</b></div>
    <div class="cs-row"><span>🔵 MP</span><b>${stats.mp}</b></div>
    <div class="cs-row"><span>⚔️ 攻击</span><b>${stats.atk}</b></div>
    <div class="cs-row"><span>🛡️ 防御</span><b>${stats.def}</b></div>
    <div class="cs-row"><span>💚 每秒回血</span><b>${stats.hpRegen}</b></div>
    <div class="cs-row"><span>💫 每秒回蓝</span><b>${stats.mpRegen}</b></div>
    <div class="cs-row"><span>📊 经验</span><b>${p.exp}/${p.level * 100}</b></div>
  `;

  // 背包标签
  document.querySelectorAll('.inv-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.invTab === state.panelTab);
  });

  // v62: 只渲染背包部分（局部刷新）
  renderInventoryOnly(p);
}

// v62: 仅刷新背包部分（不影响装备槽、属性，避免界面乱变）
function renderInventoryOnly(p) {
  const save = state.currentSave;
  if (!save || !p) return;
  // 背包右下角水晶（两角色共用）
  const crystalEl = document.getElementById('panelCrystals');
  if (crystalEl) crystalEl.textContent = '💎 ' + (save.crystals || 0);

  // v26: 背包内容（简化：只显示图标，左键穿戴，右键售卖）
  const invGrid = document.getElementById('invGrid');
  const inv = p.inventory || { equipmentPages: [[]], materialsPages: [[]] };
  const tab = state.panelTab;
  const pageInfo = getInvPage(p, tab);
  const items = pageInfo.items;

  let gridHtml = '';
  for (let i = 0; i < INV_PAGE_SIZE; i++) {
    const item = items[i];
    if (!item) {
      gridHtml += '<div class="inv-item empty-slot"></div>';
    } else if (tab === 'equipment') {
      // 装备：左键穿戴，右键售卖
      // v61: 添加 mpRegen/hpRegen 显示
      const stats = [item.atk ? "+" + item.atk + "攻" : "", item.def ? "+" + item.def + "防" : "", item.hp ? "+" + item.hp + "HP" : "", item.mp ? "+" + item.mp + "MP" : "", item.mpRegen ? "+" + item.mpRegen + "回蓝" : "", item.hpRegen ? "+" + item.hpRegen + "回血" : ""].filter(s => s).join(" ") || "无属性";
      const sellPrice = calcSellPrice(item, false);
      // v61: 稀有度信息
      const rarityInfo = RARITY_INFO[item.rarity] || RARITY_INFO.common;
      const rarityName = rarityInfo.name;
      const tooltip = item.name + ' [' + rarityName + '] | ' + stats + ' | 售价 💎' + sellPrice;
      // v61: 批量出售模式选中状态
      const isSelected = state.batchSellMode && state.batchSellSelection && state.batchSellSelection[item.uid];
      const batchClass = state.batchSellMode ? ' batch-mode' + (isSelected ? ' selected' : '') : '';
      const rarityClass = ' rarity-' + (item.rarity || 'common');
      // v61: 批量模式下点击切换选中；非批量模式下保持原有 use-item 行为
      const actionAttr = state.batchSellMode ? 'data-action="batch-toggle"' : 'data-action="use-item"';
      gridHtml += '<div class="inv-item' + rarityClass + batchClass + '" data-item-uid="' + item.uid + '" ' + actionAttr + ' title="' + escapeHtml(tooltip) + '">' +
        '<div class="ii-icon">' + item.icon + '</div>' +
        '<div class="ii-count">💎' + sellPrice + '</div>' +
        (state.batchSellMode ? '<div class="ii-batch-mark">' + (isSelected ? '✓' : '○') + '</div>' : '') +
        '</div>';
    } else {
      // v29: 材料单击弹出菜单（改名卡等特殊物品只有"使用"）
      const count = item.count || 1;
      const isRenameCard = item.name === '改名卡';
      const sellPrice = calcSellPrice(null, true) * count;
      const tooltip = isRenameCard ? (item.name + ' ×' + count + ' (不可售卖)') : (item.name + ' ×' + count + ' | 售价 💎' + sellPrice);
      gridHtml += '<div class="inv-item material" data-action="use-mat" data-mat-name="' + escapeHtml(item.name) + '" title="' + escapeHtml(tooltip) + '">' +
        '<div class="ii-icon">' + item.icon + '</div>' +
        '<div class="ii-count">×' + count + '</div>' +
        '</div>';
    }
  }
  invGrid.innerHTML = gridHtml;

  // v26: 简化分页控制（只保留翻页+购买新页+水晶）
  renderInvPagination(p, tab, pageInfo);
}

// v26: 简化分页控制（无模式按钮，无文字提示）
function renderInvPagination(p, tab, pageInfo) {
  const bottom = document.getElementById('invBottom');
  if (!bottom) return;
  const pageCount = pageInfo.pages.length;
  const curPage = pageInfo.idx + 1;

  bottom.innerHTML =
    '<div class="inv-page-controls">' +
      '<button class="inv-page-btn" data-action="inv-prev-page" ' + (pageInfo.idx === 0 ? 'disabled' : '') + '>‹</button>' +
      '<span class="inv-page-info">第 ' + curPage + '/' + pageCount + ' 页 (' + pageInfo.items.length + '/' + INV_PAGE_SIZE + ')</span>' +
      '<button class="inv-page-btn" data-action="inv-next-page" ' + (pageInfo.idx >= pageCount - 1 ? 'disabled' : '') + '>›</button>' +
      '<button class="inv-buy-page-btn" data-action="inv-buy-page">+ 新页 💎' + PAGE_BUY_PRICE + '</button>' +
      // v61: 批量出售装备按钮（仅装备标签显示）
      (state.panelTab === 'equipment' ? (
        state.batchSellMode
          ? '<button class="inv-batch-confirm-btn" data-action="inv-batch-sell">确认出售</button>' +
            '<button class="inv-batch-cancel-btn" data-action="inv-batch-cancel">取消</button>'
          : '<button class="inv-batch-sell-btn" data-action="inv-batch-sell">批量出售</button>'
      ) : '') +
      '<span class="inv-crystals" id="panelCrystals">💎 ' + (state.currentSave.crystals || 0) + '</span>' +
    '</div>';
}

// v61: 进入批量出售模式
function enterBatchSellMode() {
  state.batchSellMode = true;
  state.batchSellSelection = {};  // uid -> true
  var p = state.currentSave && state.currentSave.players[state.panelPlayerIdx];
  if (p) renderInventoryOnly(p); else renderCharacterPanel();
}

// v61: 退出批量出售模式
function exitBatchSellMode() {
  state.batchSellMode = false;
  state.batchSellSelection = {};
  var p = state.currentSave && state.currentSave.players[state.panelPlayerIdx];
  if (p) renderInventoryOnly(p); else renderCharacterPanel();
}

// v61: 切换某装备的选中状态
function toggleBatchSellItem(uid) {
  if (!state.batchSellSelection) state.batchSellSelection = {};
  if (state.batchSellSelection[uid]) {
    delete state.batchSellSelection[uid];
  } else {
    state.batchSellSelection[uid] = true;
  }
  var p = state.currentSave && state.currentSave.players[state.panelPlayerIdx];
  if (p) renderInventoryOnly(p); else renderCharacterPanel();
}

// v61: 执行批量出售（二次确认）
async function confirmBatchSell() {
  var save = state.currentSave;
  var p = save.players[state.panelPlayerIdx];
  if (!p || !state.batchSellSelection) return;

  // 收集所有选中装备
  var pageInfo = getInvPage(p, 'equipment');
  var toSell = [];
  var totalPrice = 0;
  for (var i = pageInfo.items.length - 1; i >= 0; i--) {
    var item = pageInfo.items[i];
    if (item && state.batchSellSelection[item.uid]) {
      toSell.push({ idx: i, item: item, price: calcSellPrice(item, false) });
      totalPrice += calcSellPrice(item, false);
    }
  }
  if (toSell.length === 0) {
    exitBatchSellMode();
    return;
  }

  // 二次确认（通过 state._batchSellConfirm 防抖）
  if (!state._batchSellConfirm) {
    state._batchSellConfirm = true;
    // 更新按钮文字提示
    var btn = document.querySelector('[data-action="inv-batch-confirm"]');
    if (btn) {
      btn.textContent = '再次点击确认出售 ' + toSell.length + ' 件 (💎' + totalPrice + ')';
      btn.classList.add('confirming');
    }
    setTimeout(function() { state._batchSellConfirm = false; }, 2500);
    return;
  }
  state._batchSellConfirm = false;

  // 按 idx 倒序删除（避免索引错位）
  toSell.sort(function(a, b) { return b.idx - a.idx; });
  for (var j = 0; j < toSell.length; j++) {
    pageInfo.items.splice(toSell[j].idx, 1);
  }
  save.crystals = (save.crystals || 0) + totalPrice;
  // 退出批量模式并刷新 (v62: 改为局部刷新避免界面乱变)
  state.batchSellMode = false;
  state.batchSellSelection = {};
  renderInventoryOnly(p);
  await saveInventory(save);
}

// v27: 装备/物品右键下拉菜单
function showItemContextMenu(x, y, uid) {
  hideItemContextMenu();
  const p = state.currentSave.players[state.panelPlayerIdx];
  if (!p) return;
  const pageInfo = getInvPage(p, 'equipment');
  const item = pageInfo.items.find(it => it.uid === uid);
  if (!item) return;
  const sellPrice = calcSellPrice(item, false);
  const stats = [item.atk ? "+" + item.atk + "攻" : "", item.def ? "+" + item.def + "防" : "", item.hp ? "+" + item.hp + "HP" : "", item.mp ? "+" + item.mp + "MP" : ""].filter(s => s).join(" ") || "无属性";

  const menu = document.createElement('div');
  menu.className = 'item-context-menu';
  menu.id = 'itemContextMenu';
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';
  menu.innerHTML =
    '<div class="icm-header">' + escapeHtml(item.name) + '</div>' +
    '<div class="icm-stats">' + stats + '</div>' +
    '<div class="icm-item" data-action="ctx-equip" data-item-uid="' + uid + '">穿戴</div>' +
    '<div class="icm-item sell" data-action="ctx-sell-equip" data-item-uid="' + uid + '">售卖 (💎' + sellPrice + ')</div>';
  document.body.appendChild(menu);
  // 防止超出视口右侧
  const rect = menu.getBoundingClientRect();
  if (rect.right > window.innerWidth - 10) {
    menu.style.left = (x - rect.width) + 'px';
  }
  if (rect.bottom > window.innerHeight - 10) {
    menu.style.top = (y - rect.height) + 'px';
  }
}

// v29: 材料下拉菜单（改名卡只有使用，其他含数量选择）
function showMatContextMenu(x, y, matName) {
  hideItemContextMenu();
  const p = state.currentSave.players[state.panelPlayerIdx];
  if (!p) return;
  const pageInfo = getInvPage(p, 'materials');
  const m = pageInfo.items.find(it => it.name === matName);
  if (!m) return;
  const count = m.count || 1;
  const isRenameCard = m.name === '改名卡';

  const menu = document.createElement('div');
  menu.className = 'item-context-menu';
  menu.id = 'itemContextMenu';
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';

  if (isRenameCard) {
    // v29: 改名卡只显示"使用"
    menu.innerHTML =
      '<div class="icm-header">' + escapeHtml(m.name) + ' ×' + count + '</div>' +
      '<div class="icm-stats">使用后可修改角色名称</div>' +
      '<div class="icm-item" data-action="ctx-use-renamecard" data-mat-name="' + escapeHtml(matName) + '">使用</div>';
    document.body.appendChild(menu);
  } else {
    // 普通材料：数量选择 + 售卖
    const unitPrice = calcSellPrice(null, true);
    menu.innerHTML =
      '<div class="icm-header">' + escapeHtml(m.name) + ' ×' + count + '</div>' +
      '<div class="icm-qty">' +
        '<label>数量:</label>' +
        '<button class="icm-qty-btn" data-action="ctx-qty-dec">-</button>' +
        '<input type="number" class="icm-qty-input" id="icmQtyInput" value="1" min="1" max="' + count + '" />' +
        '<button class="icm-qty-btn" data-action="ctx-qty-inc">+</button>' +
        '<span class="icm-qty-max" data-action="ctx-qty-max">最大</span>' +
      '</div>' +
      '<div class="icm-total" id="icmTotal">售价 💎' + unitPrice + '</div>' +
      '<div class="icm-item sell" data-action="ctx-sell-mat" data-mat-name="' + escapeHtml(matName) + '">确认售卖</div>';
    document.body.appendChild(menu);

    // v29: 不自动聚焦（用户要求）
    const qtyInput = document.getElementById('icmQtyInput');
    const totalEl = document.getElementById('icmTotal');
    function updateTotal() {
      const q = Math.max(1, Math.min(count, parseInt(qtyInput.value) || 1));
      qtyInput.value = q;
      totalEl.textContent = '售价 💎' + (unitPrice * q);
    }
    qtyInput.addEventListener('input', updateTotal);
    qtyInput.addEventListener('change', updateTotal);
    menu.querySelector('[data-action="ctx-qty-dec"]').addEventListener('click', () => {
      qtyInput.value = Math.max(1, parseInt(qtyInput.value) - 1);
      updateTotal();
    });
    menu.querySelector('[data-action="ctx-qty-inc"]').addEventListener('click', () => {
      qtyInput.value = Math.min(count, parseInt(qtyInput.value) + 1);
      updateTotal();
    });
    menu.querySelector('[data-action="ctx-qty-max"]').addEventListener('click', () => {
      qtyInput.value = count;
      updateTotal();
    });
    // v29: 移除自动聚焦
  }

  const rect = menu.getBoundingClientRect();
  if (rect.right > window.innerWidth - 10) menu.style.left = (x - rect.width) + 'px';
  if (rect.bottom > window.innerHeight - 10) menu.style.top = (y - rect.height) + 'px';
}

function hideItemContextMenu() {
  const m = document.getElementById('itemContextMenu');
  if (m) m.remove();
  state._ctxSellConfirm = null;
}

// v26: 售卖装备（右键触发，二次确认）
async function sellItem(uid) {
  const save = state.currentSave;
  const p = save.players[state.panelPlayerIdx];
  if (!p) return;
  const pageInfo = getInvPage(p, 'equipment');
  const idx = pageInfo.items.findIndex(it => it.uid === uid);
  if (idx < 0) return;
  const item = pageInfo.items[idx];
  const price = calcSellPrice(item, false);
  // v28: 先本地渲染（立即消失），再异步保存
  pageInfo.items.splice(idx, 1);
  save.crystals = (save.crystals || 0) + price;
  renderCharacterPanel();
  await saveInventory(save);
}

// v28: 售卖材料（支持指定数量，二次确认，及时刷新）
async function sellMaterial(matName, qty) {
  const save = state.currentSave;
  const p = save.players[state.panelPlayerIdx];
  if (!p) return;
  const pageInfo = getInvPage(p, 'materials');
  const idx = pageInfo.items.findIndex(m => m.name === matName);
  if (idx < 0) return;
  const m = pageInfo.items[idx];
  qty = Math.max(1, Math.min(qty || 1, m.count || 1));
  const price = calcSellPrice(null, true) * qty;
  // 扣减数量或移除
  if (m.count > qty) {
    m.count -= qty;
  } else {
    pageInfo.items.splice(idx, 1);
  }
  save.crystals = (save.crystals || 0) + price;
  // v28: 先本地渲染更新（让物品立即消失），再异步保存
  renderCharacterPanel();
  await saveInventory(save);
}

// v31: 使用改名卡（用自定义 modal 替代 Electron 不支持的 prompt）
let _renameCardMatName = null;
function useRenameCard(matName) {
  const save = state.currentSave;
  const p = save.players[state.panelPlayerIdx];
  if (!p) return;
  const pageInfo = getInvPage(p, 'materials');
  const m = pageInfo.items.find(it => it.name === matName);
  if (!m) return;
  // 记录当前要使用的改名卡
  _renameCardMatName = matName;
  // 显示改名 modal
  const overlay = document.getElementById('overlay-rename');
  const input = document.getElementById('renameInput');
  const err = document.getElementById('renameError');
  if (!overlay || !input || !err) return;
  input.value = p.name;
  err.textContent = '';
  overlay.style.display = 'flex';
  // 延迟聚焦（避免触发下拉菜单的点击空白收起逻辑）
  setTimeout(() => { input.focus(); input.select(); }, 50);
}

// v31: 确认改名
async function confirmRename() {
  const save = state.currentSave;
  const p = save.players[state.panelPlayerIdx];
  if (!p) return;
  const input = document.getElementById('renameInput');
  const err = document.getElementById('renameError');
  if (!input || !err) return;
  const newName = input.value.trim();
  if (!newName) {
    err.textContent = '名字不能为空';
    return;
  }
  if (newName.length > 12) {
    err.textContent = '名字不能超过12字';
    return;
  }
  // 找到改名卡并扣减
  const matName = _renameCardMatName;
  if (!matName) { closeRenameModal(); return; }
  const pageInfo = getInvPage(p, 'materials');
  const idx = pageInfo.items.findIndex(m => m.name === matName);
  if (idx < 0) {
    err.textContent = '改名卡不存在';
    return;
  }
  const m = pageInfo.items[idx];
  if (m.count > 1) {
    m.count -= 1;
  } else {
    pageInfo.items.splice(idx, 1);
  }
  // 改名
  p.name = newName;
  _renameCardMatName = null;
  closeRenameModal();
  // 先本地渲染，再保存
  renderCharacterPanel();
  renderMapHeader(save);
  await saveInventory(save);
}

function closeRenameModal() {
  const overlay = document.getElementById('overlay-rename');
  if (overlay) overlay.style.display = 'none';
  _renameCardMatName = null;
}

// v25: 购买新页
async function buyInvPage() {
  const save = state.currentSave;
  if (!save) return;
  if ((save.crystals || 0) < PAGE_BUY_PRICE) {
    showInvTip('水晶不足，需要 💎' + PAGE_BUY_PRICE, '#d94a2a');
    return;
  }
  save.crystals -= PAGE_BUY_PRICE;
  const p = save.players[state.panelPlayerIdx];
  if (!p) return;
  if (state.panelTab === 'equipment') {
    p.inventory.equipmentPages.push([]);
    p.inventory.equipmentPage = p.inventory.equipmentPages.length - 1;
  } else {
    p.inventory.materialsPages.push([]);
    p.inventory.materialsPage = p.inventory.materialsPages.length - 1;
  }
  await saveInventory(save);
  renderInventoryOnly(p);
  showInvTip('已购买新页，剩余 💎' + save.crystals, '#3a8a3a');
}

// v25: 切换页 (v62: 改为局部刷新避免界面乱变)
function changeInvPage(delta) {
  const save = state.currentSave;
  const p = save.players[state.panelPlayerIdx];
  if (!p) return;
  if (state.panelTab === 'equipment') {
    const max = p.inventory.equipmentPages.length - 1;
    p.inventory.equipmentPage = Math.max(0, Math.min(max, (p.inventory.equipmentPage || 0) + delta));
  } else {
    const max = p.inventory.materialsPages.length - 1;
    p.inventory.materialsPage = Math.max(0, Math.min(max, (p.inventory.materialsPage || 0) + delta));
  }
  renderInventoryOnly(p);
}

// v26: 保存背包（异步）
async function saveInventory(save) {
  if (!save) return;
  await window.game.save.update(save.slot, {
    players: save.players,
    crystals: save.crystals
  });
}

// 使用/穿戴装备
function useItem(uid) {
  const save = state.currentSave;
  const p = save.players[state.panelPlayerIdx];
  if (!p) return;
  // v25: 从分页结构中查找
  const pageInfo = getInvPage(p, 'equipment');
  const inv = pageInfo.items;
  const idx = inv.findIndex(it => it.uid === uid);
  if (idx < 0) return;
  const item = inv[idx];
  const slot = item.slot;
  // 如果该槽位已有装备，放回背包（当前页）
  const old = p.equipment[slot];
  if (old) {
    inv.push(old);
  }
  p.equipment[slot] = item;
  inv.splice(idx, 1);
  // 同步到关卡内 player（实时更新装备外观）
  if (stage1State.active && stage1State.player && state.panelPlayerIdx === 0) {
    stage1State.player.equipment = p.equipment;
    // 重新计算属性
    const stats = calcEffectiveStats(p);
    stage1State.player.atk = stats.atk;
    stage1State.player.def = stats.def;
    stage1State.player.maxHp = stats.hp;
    stage1State.player.maxMp = stats.mp;
    // v67: 装备变化后钳制当前 HP/MP 到新上限
    stage1State.player.hp = Math.min(stage1State.player.hp, stats.hp);
    stage1State.player.mp = Math.min(stage1State.player.mp, stats.mp);
  }
  renderCharacterPanel();
}

// 卸下装备
function unequip(slot) {
  const save = state.currentSave;
  const p = save.players[state.panelPlayerIdx];
  if (!p) return;
  const item = p.equipment[slot];
  if (!item) return;
  // v25: 放入当前页（若当前页满则放入第一个有空位的页）
  const pages = p.inventory.equipmentPages || [[]];
  let placed = false;
  for (let i = 0; i < pages.length; i++) {
    if (pages[i].length < INV_PAGE_SIZE) {
      pages[i].push(item);
      placed = true;
      break;
    }
  }
  if (!placed) {
    // 所有页都满了，新建一页
    pages.push([item]);
  }
  p.equipment[slot] = null;
  // 同步到关卡内 player
  if (stage1State.active && stage1State.player && state.panelPlayerIdx === 0) {
    stage1State.player.equipment = p.equipment;
    const stats = calcEffectiveStats(p);
    stage1State.player.atk = stats.atk;
    stage1State.player.def = stats.def;
    stage1State.player.maxHp = stats.hp;
    stage1State.player.maxMp = stats.mp;
    // v67: 装备变化后钳制当前 HP/MP 到新上限
    stage1State.player.hp = Math.min(stage1State.player.hp, stats.hp);
    stage1State.player.mp = Math.min(stage1State.player.mp, stats.mp);
  }
  renderCharacterPanel();
}

async function saveAndExitFromPanel() {
  const save = state.currentSave;
  if (save) {
    await window.game.save.update(save.slot, {
      players: save.players,
      crystals: save.crystals,
      stages: save.stages
    });
  }
  closeCharacterPanel();
  await refreshSaves();
  showScreen('select');
}

// ============ 商城 ============
const SHOP_ITEMS = [
  { id: 'redpacket', name: '五元红包', icon: '🧧', desc: '神秘的五元红包，收藏品', price: 10000, rarity: 'legendary' },
  { id: 'renamecard', name: '改名卡', icon: '🔖', desc: '使用后可修改角色名称', price: 100, rarity: 'common' }
];

function openShop() {
  renderShop();
  document.getElementById('overlay-shop').style.display = 'flex';
}
function closeShop() {
  document.getElementById('overlay-shop').style.display = 'none';
}

function renderShop() {
  const save = state.currentSave;
  if (!save) return;
  document.getElementById('shopCrystals').textContent = '💎 ' + (save.crystals || 0);
  const grid = document.getElementById('shopGrid');
  grid.innerHTML = SHOP_ITEMS.map(item => {
    const canBuy = (save.crystals || 0) >= item.price;
    return '<div class="shop-item">' +
      '<div class="si-icon">' + item.icon + '</div>' +
      '<div class="si-name">' + escapeHtml(item.name) + '</div>' +
      '<div class="si-desc">' + escapeHtml(item.desc) + '</div>' +
      '<div class="si-price">💎 ' + item.price + '</div>' +
      '<button class="btn ' + (canBuy ? 'btn-primary' : 'btn-secondary') + '" data-action="buy-shop-item" data-item-id="' + item.id + '" ' + (canBuy ? '' : 'disabled') + '>' + (canBuy ? '购买' : '水晶不足') + '</button>' +
      '</div>';
  }).join('');
}

async function buyShopItem(itemId) {
  const save = state.currentSave;
  if (!save) return;
  const item = SHOP_ITEMS.find(i => i.id === itemId);
  if (!item) return;
  if ((save.crystals || 0) < item.price) {
    const tip = document.getElementById('shopTip');
    if (tip) {
      tip.textContent = '❌ 水晶不足！需要 ' + item.price + ' 水晶，当前只有 ' + (save.crystals || 0);
      tip.style.color = '#d94a2a';
      tip.style.fontWeight = '700';
      setTimeout(() => { if (tip) tip.textContent = ''; }, 3000);
    }
    return;
  }
  // v30: 先快照本地状态，便于失败回滚
  const prevCrystals = save.crystals;
  const prevPlayers = JSON.parse(JSON.stringify(save.players || []));
  save.crystals -= item.price;
  // 把红包作为材料放入第一个玩家的背包
  const p = save.players[0];
  // v25: 材料放入分页结构
  if (p && p.inventory) {
    const pages = p.inventory.materialsPages || (p.inventory.materialsPages = [[]]);
    let foundPage = -1, foundIdx = -1;
    for (let i = 0; i < pages.length; i++) {
      const idx = pages[i].findIndex(m => m.name === item.name);
      if (idx >= 0) { foundPage = i; foundIdx = idx; break; }
    }
    if (foundPage >= 0) {
      pages[foundPage][foundIdx].count++;
    } else {
      let placed = false;
      for (let i = 0; i < pages.length; i++) {
        if (pages[i].length < INV_PAGE_SIZE) { pages[i].push({ name: item.name, icon: item.icon, count: 1 }); placed = true; break; }
      }
      if (!placed) pages.push([{ name: item.name, icon: item.icon, count: 1 }]);
    }
  }
  // v30: 先刷新 UI（让玩家立即看到水晶扣除和按钮状态变化）
  renderShop();
  const tip = document.getElementById('shopTip');
  let saveOk = true;
  let saveErr = null;
  try {
    await window.game.save.update(save.slot, {
      crystals: save.crystals,
      players: save.players
    });
  } catch (e) {
    saveOk = false;
    saveErr = e;
    console.error('[商城] 存档失败:', e);
    // 回滚本地状态
    save.crystals = prevCrystals;
    save.players = prevPlayers;
    renderShop();
  }
  if (tip) {
    if (saveOk) {
      tip.textContent = '✅ 购买成功！' + item.icon + ' ' + item.name + ' 已加入背包物品栏';
      tip.style.color = '#3a8a3a';
      tip.style.fontWeight = '700';
      setTimeout(() => { if (tip) { tip.textContent = ''; } }, 4000);
      console.log('[商城] 购买成功:', item.name, '剩余水晶:', save.crystals);
    } else {
      tip.textContent = '❌ 购买失败：存档写入失败（' + (saveErr && saveErr.message ? saveErr.message : '未知错误') + '）。已回滚，请重试。';
      tip.style.color = '#d94a2a';
      tip.style.fontWeight = '700';
      setTimeout(() => { if (tip) { tip.textContent = ''; } }, 6000);
    }
  }
}

// ============ 设置面板 ============
function openSettings() {
  document.getElementById('overlay-settings').style.display = 'flex';
}
function closeSettings() {
  document.getElementById('overlay-settings').style.display = 'none';
}

// ============ 事件绑定 ============
document.addEventListener('click', async (ev) => {
  const target = ev.target.closest('[data-action]');
  if (!target) {
    // 模式卡（禁用双人模式）
    const modeCard = ev.target.closest('.mode-card');
    if (modeCard) {
      if (modeCard.classList.contains('disabled')) return;   // 敬请期待
      setMode(modeCard.dataset.mode); return;
    }
    // 职业卡（禁用法师）
    const classCard = ev.target.closest('.class-card');
    if (classCard) {
      if (classCard.classList.contains('disabled')) return;  // 敬请期待
      const playerNum = classCard.dataset.player || '1';
      document.querySelectorAll(`.class-card[data-player="${playerNum}"]`).forEach(c => c.classList.remove('selected'));
      classCard.classList.add('selected');
      state.selectedClass[playerNum] = classCard.dataset.class;
      return;
    }
    // 角色面板切换玩家
    const charTab = ev.target.closest('[data-char-tab]');
    if (charTab) {
      state.panelPlayerIdx = parseInt(charTab.dataset.charTab, 10);
      renderCharacterPanel();
      return;
    }
    // 背包标签
    const invTab = ev.target.closest('[data-inv-tab]');
    if (invTab) {
      state.panelTab = invTab.dataset.invTab;
      // v62: 切换标签只刷新背包部分，避免界面乱变
      var _p = state.currentSave && state.currentSave.players[state.panelPlayerIdx];
      if (_p) renderInventoryOnly(_p); else renderCharacterPanel();
      return;
    }
    // v48: 技能界面标签切换
    const skillTab = ev.target.closest('[data-skill-tab]');
    if (skillTab) {
      state.skillTab = skillTab.dataset.skillTab;
      renderSkillModal();
      return;
    }
    // 背包装备点击
    const invItem = ev.target.closest('[data-item-uid]');
    if (invItem) {
      useItem(invItem.dataset.itemUid);
      return;
    }
    // 装备槽点击（卸下）
    const equipSlot = ev.target.closest('.equip-slot.has-item');
    if (equipSlot) {
      unequip(equipSlot.dataset.slot);
      return;
    }
    return;
  }

  const action = target.dataset.action;
  switch (action) {
    case 'start':
      await refreshSaves();
      showScreen('select');
      break;
    case 'exit':
      await window.game.app.exit();
      break;
    case 'back-to-menu':
      showScreen('menu');
      break;
    case 'back-to-select':
      // 从大地图返回存档选择：先保存
      if (state.currentSave) {
        await window.game.save.update(state.currentSave.slot, {
          players: state.currentSave.players,
          crystals: state.currentSave.crystals,
          stages: state.currentSave.stages
        });
      }
      state.currentSave = null;
      await refreshSaves();
      showScreen('select');
      break;
    case 'confirm-create':
      await confirmCreate();
      break;
    case 'delete-slot': {
      ev.stopPropagation();
      const slotNum = parseInt(target.dataset.slot, 10);
      await deleteSlot(slotNum);
      break;
    }
    // 大地图
    case 'click-stage': {
      const stageId = parseInt(target.dataset.stageId, 10);
      showStagePopup(stageId);
      break;
    }
    case 'close-stage-popup':
      hideStagePopup();
      break;
    case 'enter-battle': {
      const stageId = parseInt(target.dataset.stageId, 10);
      enterBattle(stageId);
      break;
    }
    case 'open-character':
      openCharacterPanel();
      break;
    case 'close-character':
      closeCharacterPanel();
      break;
    case 'open-settings':
      openSettings();
      break;
    case 'close-settings':
      closeSettings();
      break;
    case 'rename-confirm':
      await confirmRename();
      break;
    case 'rename-cancel':
      closeRenameModal();
      break;
    case 'learn-skill':
      await learnSkill(ev.target.dataset.skillId);
      break;
    case 'learn-active-skill':  // v48: 学习主动技能
      await learnActiveSkill(ev.target.dataset.skillId);
      break;
    case 'open-skills':
      openSkills();
      break;
    case 'close-skills':
      // v36: 关卡内关闭技能界面要恢复 paused
      if (typeof stage1State !== 'undefined' && stage1State.active && stage1State.paused) {
        closeStageSkills();
      } else {
        closeSkills();
      }
      break;
    case 'stage-open-skills':
      // 游戏中打开技能：若已打开则关闭，否则打开
      if (document.getElementById('overlay-skills').style.display === 'flex') {
        closeStageSkills();
      } else {
        openStageSkills();
      }
      break;
    case 'open-shop':
      openShop();
      break;
    case 'close-shop':
      closeShop();
      break;
    case 'buy-shop-item': {
      const itemId = target.dataset.itemId;
      await buyShopItem(itemId);
      break;
    }
    case 'back-to-select-from-settings':
      closeSettings();
      if (state.currentSave) {
        await window.game.save.update(state.currentSave.slot, {
          players: state.currentSave.players,
          crystals: state.currentSave.crystals,
          stages: state.currentSave.stages
        });
      }
      state.currentSave = null;
      await refreshSaves();
      showScreen('select');
      break;
    case 'back-to-menu-from-settings':
      closeSettings();
      if (state.currentSave) {
        await window.game.save.update(state.currentSave.slot, {
          players: state.currentSave.players,
          crystals: state.currentSave.crystals,
          stages: state.currentSave.stages
        });
      }
      state.currentSave = null;
      showScreen('menu');
      break;
    case 'exit-from-settings':
      await window.game.app.exit();
      break;
    // 关卡内暂停设置
    case 'stage-resume':
      resumeStage();
      break;
    case 'stage-open-inventory':
      toggleStageInventory();
      break;
    case 'stage-close-inventory':
      closeStageInventory();
      break;
    case 'stage-back-to-map':
      quitStageToMap();
      break;
    // 战斗
    case 'battle-attack':
      battleAttack();
      break;
    case 'battle-skill':
      battleSkill();
      break;
    case 'flee-battle':
      fleeBattle();
      break;
    case 'finish-battle-win':
      await finishBattleWin();
      break;
    case 'finish-battle-lose':
      await finishBattleLose();
      break;
    case 'finish-battle-flee':
      state.battleState = null;
      showScreen('map');
      break;
    case 'use-item':
      // v27: 单击装备弹出下拉菜单（穿戴/售卖）
      showItemContextMenu(event.clientX, event.clientY, target.dataset.itemUid);
      break;
    case 'ctx-equip':
      hideItemContextMenu();
      useItem(target.dataset.itemUid);
      break;
    case 'ctx-sell-equip':
      {
        const uid = target.dataset.itemUid;
        const confirmBtn = target.classList.contains('confirming');
        if (confirmBtn) {
          hideItemContextMenu();
          await sellItem(uid);
        } else {
          // 标记确认状态
          target.classList.add('confirming');
          target.textContent = '再次点击确认售卖';
          state._ctxSellConfirm = uid;
          setTimeout(() => {
            if (state._ctxSellConfirm === uid) {
              hideItemContextMenu();
              state._ctxSellConfirm = null;
            }
          }, 2500);
        }
      }
      break;
    case 'ctx-sell-mat':
      {
        const matName = target.dataset.matName;
        const qtyInput = document.getElementById('icmQtyInput');
        const qty = qtyInput ? Math.max(1, parseInt(qtyInput.value) || 1) : 1;
        const confirmBtn = target.classList.contains('confirming');
        if (confirmBtn) {
          hideItemContextMenu();
          await sellMaterial(matName, qty);
        } else {
          target.classList.add('confirming');
          target.textContent = '再次点击确认售卖 ' + qty + ' 个';
          state._ctxSellConfirm = matName;
          setTimeout(() => {
            if (state._ctxSellConfirm === matName) {
              hideItemContextMenu();
              state._ctxSellConfirm = null;
            }
          }, 2500);
        }
      }
      break;
    // v25: 背包分页/售卖
    case 'sell-item':
      await sellItem(target.dataset.itemUid);
      break;
    case 'sell-material':
      await sellMaterial(target.dataset.matName);
      break;
    case 'use-mat':
      // v27: 材料单击弹出售卖菜单
      showMatContextMenu(event.clientX, event.clientY, target.dataset.matName);
      break;
    case 'ctx-use-renamecard':
      // v29: 使用改名卡
      hideItemContextMenu();
      await useRenameCard(target.dataset.matName);
      break;
    case 'inv-prev-page':
      changeInvPage(-1);
      break;
    case 'inv-next-page':
      changeInvPage(1);
      break;
    case 'inv-buy-page':
      await buyInvPage();
      break;
    // v61: 批量出售装备
    case 'inv-batch-sell':
      if (state.batchSellMode) {
        var _sel = state.batchSellSelection || {};
        var _hasSel = Object.keys(_sel).length > 0;
        if (_hasSel) {
          await confirmBatchSell();
        } else {
          exitBatchSellMode();
        }
      } else {
        enterBatchSellMode();
      }
      break;
    case 'inv-batch-cancel':
      exitBatchSellMode();
      break;
    case 'batch-toggle':
      toggleBatchSellItem(target.dataset.itemUid);
      break;
  }
});

// v31: 点击空白处关闭下拉菜单（点击任何非菜单区域都收起）
document.addEventListener('click', (ev) => {
  const menu = document.getElementById('itemContextMenu');
  if (!menu) return;
  // 点击菜单内元素不处理（由菜单内事件处理）
  if (menu.contains(ev.target)) return;
  // 其他情况（点击空白处、其他UI、inv-item 等）都收起菜单
  hideItemContextMenu();
}, true);
document.addEventListener('contextmenu', (ev) => {
  // 在背包物品上禁用浏览器默认右键菜单
  if (ev.target.closest('.inv-item')) ev.preventDefault();
});

// 回车确认创建
['charName1', 'charName2'].forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') confirmCreate();
    });
  }
});
// v31: 改名输入框回车确认
(() => {
  const renameInput = document.getElementById('renameInput');
  if (renameInput) {
    renameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        confirmRename();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeRenameModal();
      }
    });
  }
})();

// 启动
showScreen('menu');


// ============ 横版卷轴关卡（第一关） ============
// 坐标约定：y 表示角色/怪物的脚部位置；groundY 为地板顶部
// 操作：A/D 移动 · K 跳跃（二段跳，第二段后空翻）· J 挥剑劈砍 · 通关后站光圈下按 W 退出 · ESC 强制退出
const stage1State = {
  stageId: 1,           // v54: 关卡 ID（1=森林边缘，2=黑暗洞窟）
  active: false,
  canvas: null,
  ctx: null,
  player: null,
  enemies: [],
  waves: [],
  currentWave: 0,
  camera: { x: 0 },
  keys: {},
  groundY: 420,         // 地板顶部
  stageWidth: 4200,
  finished: false,
  result: null,
  rafId: 0,
  lastTime: 0,
  attackedThisPress: false,
  jumpedThisPress: false,
  _keyDown: null,
  _keyUp: null,
  exitPortal: null,     // 通关后的退出光圈 {x, y, radius}
  paused: false,        // 暂停状态（ESC 弹出设置界面时为 true）
  hudLastHp: -1,        // HUD 缓存（避免每帧更新 DOM）
  hudLastMp: -1,        // v49: HUD MP 缓存
  hudLastExp: -1,       // HUD 经验缓存
  damageTexts: [],      // 飘字伤害 {x, y, vy, life, text}
  cameraLockedTimer: 0, // 摄像机锁定时长（帧），用于延迟出怪
  cameraTargetX: 0,     // 摄像机目标位置（用于平滑插值）
  pendingExp: 0,        // 本关累积的击杀经验（通关时发放）
  pendingDrops: [],     // 本关累积的掉落物品 [{type:'weapon'|'material', item}]
  groundItems: [],      // 地面掉落物品 [{x, y, vy, onGround, item, type, bobPhase}]
  // ===== v23 背景美化字段 =====
  bgClouds: [],          // 云朵 [{x,y,scale,speed,opacity}]
  bgLeaves: [],          // 飘落叶子 [{x,y,vx,vy,rotation,rotSpeed,size,color,swayPhase}]
  bgBirds: [],           // 飞鸟 [{x,y,speed,wingPhase}]
  bgFireflies: [],       // 萤火虫 [{x,y,brightness,phase,vx,vy}]
  bgDecorations: [],     // 地面装饰（蘑菇/石头/花）[{x,type,scale,hueShift}]
  bgInitialized: false,  // 是否已初始化
  spawnQueue: [],        // v55: 怪物生成队列 [{template, delay, side}] 用于分批生成
};

function enterStage1() {
  hideStagePopup();
  initStage1();
  stage1State.canvas = document.getElementById('stageCanvas');
  stage1State.ctx = stage1State.canvas.getContext('2d');
  stage1State.active = true;
  showScreen('stage');

  stage1State._keyDown = function(e) {
    stage1State.keys[e.code] = true;
    // K 键：跳跃（防重复触发，松开后才能再跳）
    if (e.code === 'KeyK') {
      e.preventDefault();
      if (!stage1State.jumpedThisPress) {
        stageJump();
        stage1State.jumpedThisPress = true;
      }
    }
    // J 键：攻击
    if (e.code === 'KeyJ') {
      e.preventDefault();
      if (!stage1State.attackedThisPress) {
        stageAttack();
        stage1State.attackedThisPress = true;
      }
    }
    // W 键：通关后站光圈下退出
    if (e.code === 'KeyW') {
      if (stage1State.finished && stage1State.result === 'win' && stage1State.exitPortal) {
        const p = stage1State.player;
        const portal = stage1State.exitPortal;
        const dist = Math.abs(p.x + p.width/2 - portal.x);
        if (dist < portal.radius + 10) {
          exitStage1(true);
          return;
        }
      }
    }
    // ESC：暂停游戏并弹出设置界面
    if (e.code === 'Escape') {
      e.preventDefault();
      toggleStagePause();
    }
    // E 键：打开背包
    if (e.code === 'KeyE') {
      e.preventDefault();
      if (!stage1State.paused) toggleStageInventory();
    }
    // v35: Q 键：打开技能界面
    if (e.code === 'KeyQ') {
      e.preventDefault();
      if (document.getElementById('overlay-skills').style.display === 'flex') {
        closeStageSkills();
      } else if (!stage1State.paused) {
        openStageSkills();
      }
    }
    // v48: U 键：释放突刺技能
    if (e.code === 'KeyU') {
      e.preventDefault();
      if (!stage1State.attackedThisPress && !stage1State.paused) {
        castThrust();
        stage1State.attackedThisPress = true;
      }
    }
  };
  stage1State._keyUp = function(e) {
    stage1State.keys[e.code] = false;
    if (e.code === 'KeyJ' || e.code === 'KeyU') {  // v48: U 键也复用 attackedThisPress
      stage1State.attackedThisPress = false;
    }
    if (e.code === 'KeyK') {
      stage1State.jumpedThisPress = false;
    }
  };
  window.addEventListener('keydown', stage1State._keyDown);
  window.addEventListener('keyup', stage1State._keyUp);

  stage1State.lastTime = performance.now();
  stage1State.rafId = requestAnimationFrame(stageLoop);
}

// v54: 进入第二关 — 黑暗洞窟（与 enterStage1 相同的键盘绑定，但调用 initStage2）
function enterStage2() {
  hideStagePopup();
  initStage2();
  stage1State.canvas = document.getElementById('stageCanvas');
  stage1State.ctx = stage1State.canvas.getContext('2d');
  stage1State.active = true;
  showScreen('stage');

  stage1State._keyDown = function(e) {
    stage1State.keys[e.code] = true;
    // K 键：跳跃
    if (e.code === 'KeyK') {
      e.preventDefault();
      if (!stage1State.jumpedThisPress) {
        stageJump();
        stage1State.jumpedThisPress = true;
      }
    }
    // J 键：攻击
    if (e.code === 'KeyJ') {
      e.preventDefault();
      if (!stage1State.attackedThisPress) {
        stageAttack();
        stage1State.attackedThisPress = true;
      }
    }
    // W 键：通关后站光圈下退出（调用 exitStage2）
    if (e.code === 'KeyW') {
      if (stage1State.finished && stage1State.result === 'win' && stage1State.exitPortal) {
        const p = stage1State.player;
        const portal = stage1State.exitPortal;
        const dist = Math.abs(p.x + p.width/2 - portal.x);
        if (dist < portal.radius + 10) {
          exitStage2(true);
          return;
        }
      }
    }
    // ESC：暂停
    if (e.code === 'Escape') {
      e.preventDefault();
      toggleStagePause();
    }
    // E 键：背包
    if (e.code === 'KeyE') {
      e.preventDefault();
      if (!stage1State.paused) toggleStageInventory();
    }
    // Q 键：技能界面
    if (e.code === 'KeyQ') {
      e.preventDefault();
      if (document.getElementById('overlay-skills').style.display === 'flex') {
        closeStageSkills();
      } else if (!stage1State.paused) {
        openStageSkills();
      }
    }
    // U 键：突刺技能
    if (e.code === 'KeyU') {
      e.preventDefault();
      if (!stage1State.attackedThisPress && !stage1State.paused) {
        castThrust();
        stage1State.attackedThisPress = true;
      }
    }
  };
  stage1State._keyUp = function(e) {
    stage1State.keys[e.code] = false;
    if (e.code === 'KeyJ' || e.code === 'KeyU') {
      stage1State.attackedThisPress = false;
    }
    if (e.code === 'KeyK') {
      stage1State.jumpedThisPress = false;
    }
  };
  window.addEventListener('keydown', stage1State._keyDown);
  window.addEventListener('keyup', stage1State._keyUp);

  stage1State.lastTime = performance.now();
  stage1State.rafId = requestAnimationFrame(stageLoop);
}
// v63: 进入第三关 — 风暴峡谷（与 enterStage2 相同的键盘绑定，但调用 initStage3 / exitStage3）
function enterStage3() {
  hideStagePopup();
  initStage3();
  stage1State.canvas = document.getElementById('stageCanvas');
  stage1State.ctx = stage1State.canvas.getContext('2d');
  stage1State.active = true;
  showScreen('stage');

  stage1State._keyDown = function(e) {
    stage1State.keys[e.code] = true;
    if (e.code === 'KeyK') {
      e.preventDefault();
      if (!stage1State.jumpedThisPress) { stageJump(); stage1State.jumpedThisPress = true; }
    }
    if (e.code === 'KeyJ') {
      e.preventDefault();
      if (!stage1State.attackedThisPress) { stageAttack(); stage1State.attackedThisPress = true; }
    }
    if (e.code === 'KeyW') {
      if (stage1State.finished && stage1State.result === 'win' && stage1State.exitPortal) {
        const p = stage1State.player;
        const portal = stage1State.exitPortal;
        const dist = Math.abs(p.x + p.width/2 - portal.x);
        if (dist < portal.radius + 10) { exitStage3(true); return; }
      }
    }
    if (e.code === 'Escape') { e.preventDefault(); toggleStagePause(); }
    if (e.code === 'KeyE') { e.preventDefault(); if (!stage1State.paused) toggleStageInventory(); }
    if (e.code === 'KeyQ') {
      e.preventDefault();
      if (document.getElementById('overlay-skills').style.display === 'flex') closeStageSkills();
      else if (!stage1State.paused) openStageSkills();
    }
    if (e.code === 'KeyU') {
      e.preventDefault();
      if (!stage1State.attackedThisPress && !stage1State.paused) { castThrust(); stage1State.attackedThisPress = true; }
    }
  };
  stage1State._keyUp = function(e) {
    stage1State.keys[e.code] = false;
    if (e.code === 'KeyJ' || e.code === 'KeyU') stage1State.attackedThisPress = false;
    if (e.code === 'KeyK') stage1State.jumpedThisPress = false;
  };
  window.addEventListener('keydown', stage1State._keyDown);
  window.addEventListener('keyup', stage1State._keyUp);

  stage1State.lastTime = performance.now();
  stage1State.rafId = requestAnimationFrame(stageLoop);
}


function initStage1() {
  const save = state.currentSave;
  stage1State.stageId = 1;   // v54: 显式标记为第一关
  const p = save.players[0];
  const stats = calcEffectiveStats(p);
  stage1State.player = {
    x: 80, y: stage1State.groundY,    // y = 脚部 = 地板顶部
    vx: 0, vy: 0,
    width: 40, height: 60,
    facing: 1,
    onGround: true,
    jumpCount: 0,
    isBackflipping: false,
    backflipRotation: 0,
    attackTimer: 0,
    attackCooldown: 0,
    // v37: 进入关卡时回满状态
    hp: stats.hp,
    maxHp: stats.hp,
    mp: stats.mp,
    maxMp: stats.mp,
    atk: stats.atk,
    def: stats.def,
    level: p.level || 1,
    exp: p.exp || 0,
    invincible: 0,
    hitCombo: 0,        // 连续受击计数（每被击中+1，一段时间未受击归零）
    hitComboTimer: 0,   // 连击重置计时器
    ethereal: 0,        // 虚化状态剩余时间（帧），虚化期间无敌
    hitStun: 0,         // v39: 受击僵直剩余时间（帧），僵直期间不能移动/攻击
    hitDir: 0,          // v44: 受击击退方向（1=往右退, -1=往左退, 0=未受击）
    // v48: 突刺技能状态
    thrustTimer: 0,         // 突刺剩余帧数
    thrustDir: 0,           // 突刺方向（1=右, -1=左）
    thrustDamage: 0,        // 突刺伤害
    thrustDist: 0,          // 突刺总距离
    thrustHitSet: null,     // 已命中敌人集合（避免重复伤害）
    thrustTrail: [],        // 突刺残影 [{x,y,age}]
    charClass: p.charClass,
    name: p.name,
    equipment: p.equipment || { weapon: null, armor: null, helmet: null, accessory: null },
    // ===== v20 动画字段 =====
    walkPhase: 0,           // 步频相位（移动时累加）
    runLean: 0,             // 跑步前倾角度（平滑过渡）
    dustParticles: [],      // 脚下尘土粒子 [{x,y,vx,vy,life,maxLife,size,color}]
    backflipTrail: [],      // 后空翻残影 [{x,y,rotation,age}]
    backflipDuration: 36,   // 后空翻总时长（帧）
    backflipElapsed: 0,     // 后空翻已进行时间
    crouchTimer: 0,         // 蓄力下蹲计时器（>0 时下蹲）
    landEffect: 0,          // 落地特效计时器（>0 时显示落地光环）
    prevOnGround: true,     // 上一帧是否在地面（用于检测落地瞬间）
  };

  // v33: 4 波小怪 + 1 BOSS，小怪血量 120，每波左右两侧各出一波（左侧比 v32 再往左 400px）
  stage1State.waves = [
    { triggerX: 1000, spawned: false, cleared: false, enemies: [
      // 右侧
      { type: 'slime', x: 1200, hp: 120, maxHp: 120, atk: 40, w: 36, h: 30, speed: 1.2 },
      { type: 'slime', x: 1300, hp: 120, maxHp: 120, atk: 40, w: 36, h: 30, speed: 1.2 },
      // 左侧（v33: 再往左 400）
      { type: 'slime', x: 400, hp: 120, maxHp: 120, atk: 40, w: 36, h: 30, speed: 1.2 },
      { type: 'slime', x: 300, hp: 120, maxHp: 120, atk: 40, w: 36, h: 30, speed: 1.2 },
    ]},
    { triggerX: 1700, spawned: false, cleared: false, enemies: [
      // 右侧
      { type: 'slime', x: 1900, hp: 120, maxHp: 120, atk: 40, w: 36, h: 30, speed: 1.2 },
      { type: 'bat', x: 1850, hp: 120, maxHp: 120, atk: 40, w: 32, h: 24, speed: 2, flying: true },
      { type: 'slime', x: 2000, hp: 120, maxHp: 120, atk: 40, w: 36, h: 30, speed: 1.2 },
      // 左侧（v33: 再往左 400）
      { type: 'slime', x: 1100, hp: 120, maxHp: 120, atk: 40, w: 36, h: 30, speed: 1.2 },
      { type: 'bat', x: 1150, hp: 120, maxHp: 120, atk: 40, w: 32, h: 24, speed: 2, flying: true },
      { type: 'slime', x: 1000, hp: 120, maxHp: 120, atk: 40, w: 36, h: 30, speed: 1.2 },
    ]},
    { triggerX: 2400, spawned: false, cleared: false, enemies: [
      // 右侧
      { type: 'bat', x: 2600, hp: 120, maxHp: 120, atk: 40, w: 32, h: 24, speed: 2, flying: true },
      { type: 'bat', x: 2650, hp: 120, maxHp: 120, atk: 40, w: 32, h: 24, speed: 2, flying: true },
      { type: 'slime', x: 2700, hp: 120, maxHp: 120, atk: 40, w: 42, h: 34, speed: 1.4 },
      // 左侧（v33: 再往左 400）
      { type: 'bat', x: 1800, hp: 120, maxHp: 120, atk: 40, w: 32, h: 24, speed: 2, flying: true },
      { type: 'bat', x: 1750, hp: 120, maxHp: 120, atk: 40, w: 32, h: 24, speed: 2, flying: true },
      { type: 'slime', x: 1700, hp: 120, maxHp: 120, atk: 40, w: 42, h: 34, speed: 1.4 },
    ]},
    { triggerX: 3100, spawned: false, cleared: false, enemies: [
      // 右侧
      { type: 'bat', x: 3300, hp: 120, maxHp: 120, atk: 40, w: 32, h: 24, speed: 2.2, flying: true },
      { type: 'slime', x: 3400, hp: 120, maxHp: 120, atk: 40, w: 44, h: 36, speed: 1.5 },
      { type: 'slime', x: 3450, hp: 120, maxHp: 120, atk: 40, w: 44, h: 36, speed: 1.5 },
      // 左侧（v33: 再往左 400）
      { type: 'bat', x: 2500, hp: 120, maxHp: 120, atk: 40, w: 32, h: 24, speed: 2.2, flying: true },
      { type: 'slime', x: 2400, hp: 120, maxHp: 120, atk: 40, w: 44, h: 36, speed: 1.5 },
      { type: 'slime', x: 2350, hp: 120, maxHp: 120, atk: 40, w: 44, h: 36, speed: 1.5 },
    ]},
    { triggerX: 3700, spawned: false, cleared: false, isBoss: true, enemies: [
      { type: 'boss_slime', x: 3900, hp: 360, maxHp: 360, atk: 80, w: 80, h: 70, speed: 0.8, jumpTimer: 0 },
    ]},
  ];

  stage1State.enemies = [];
  stage1State.currentWave = 0;
  stage1State.camera = { x: 0 };
  stage1State.finished = false;
  stage1State.result = null;
  stage1State.attackedThisPress = false;
  stage1State.jumpedThisPress = false;
  stage1State.keys = {};
  stage1State.exitPortal = null;
  stage1State.damageTexts = [];
  stage1State.cameraLockedTimer = 0;
  stage1State.cameraTargetX = 0;
  stage1State.pendingExp = 0;
  stage1State.pendingDrops = [];
  stage1State.groundItems = [];
  // v23 初始化背景元素
  initStageBackground();
  // v36: 显式重置 paused，避免上次关卡残留
  stage1State.paused = false;
}

// v54: 第二关 — 黑暗洞窟 初始化（复用 initStage1 的玩家初始化，覆盖波次和关卡参数）
function initStage2() {
  // 先调用 initStage1 完成玩家、HP/MP、初始字段设置（会设置 stageId=1，调用 forest 背景）
  initStage1();
  // 覆盖为第二关配置
  stage1State.stageId = 2;
  stage1State.stageWidth = 6000;   // 第二关更长
  stage1State.groundY = 420;       // 与第一关相同

  // 第二关波次：5 大波，每大波 2 小波；第 5 大波为 BOSS（无子波次）
  // 小怪 HP=400, atk=55；BOSS HP=2000, atk=165
  stage1State.waves = [
    // 大波 1：3 蝙蝠 × 2 小波
    { triggerX: 1000, spawned: false, cleared: false, currentSubWave: 0,
      subWaves: [
        { spawned: false, cleared: false, enemies: [
          { type: 'bat', x: 1150, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true },
          { type: 'bat', x: 1250, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true },
          { type: 'bat', x: 1350, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true }
        ]},
        { spawned: false, cleared: false, enemies: [
          { type: 'bat', x: 1150, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true },
          { type: 'bat', x: 1250, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true },
          { type: 'bat', x: 1350, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true }
        ]}
      ]
    },
    // 大波 2：2 蝙蝠 + 1 僵尸 × 2 小波
    { triggerX: 2200, spawned: false, cleared: false, currentSubWave: 0,
      subWaves: [
        { spawned: false, cleared: false, enemies: [
          { type: 'bat', x: 2350, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true },
          { type: 'bat', x: 2450, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true },
          { type: 'zombie', x: 2550, hp: 400, maxHp: 400, atk: 55, w: 36, h: 56, speed: 1.0 }
        ]},
        { spawned: false, cleared: false, enemies: [
          { type: 'bat', x: 2350, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true },
          { type: 'bat', x: 2450, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true },
          { type: 'zombie', x: 2550, hp: 400, maxHp: 400, atk: 55, w: 36, h: 56, speed: 1.0 }
        ]}
      ]
    },
    // 大波 3：3 僵尸 + 1 蝙蝠 × 2 小波
    { triggerX: 3400, spawned: false, cleared: false, currentSubWave: 0,
      subWaves: [
        { spawned: false, cleared: false, enemies: [
          { type: 'zombie', x: 3550, hp: 400, maxHp: 400, atk: 55, w: 36, h: 56, speed: 1.0 },
          { type: 'zombie', x: 3650, hp: 400, maxHp: 400, atk: 55, w: 36, h: 56, speed: 1.0 },
          { type: 'zombie', x: 3750, hp: 400, maxHp: 400, atk: 55, w: 36, h: 56, speed: 1.0 },
          { type: 'bat', x: 3850, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true }
        ]},
        { spawned: false, cleared: false, enemies: [
          { type: 'zombie', x: 3550, hp: 400, maxHp: 400, atk: 55, w: 36, h: 56, speed: 1.0 },
          { type: 'zombie', x: 3650, hp: 400, maxHp: 400, atk: 55, w: 36, h: 56, speed: 1.0 },
          { type: 'zombie', x: 3750, hp: 400, maxHp: 400, atk: 55, w: 36, h: 56, speed: 1.0 },
          { type: 'bat', x: 3850, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true }
        ]}
      ]
    },
    // 大波 4：2 蝙蝠 + 2 僵尸 × 2 小波
    { triggerX: 4600, spawned: false, cleared: false, currentSubWave: 0,
      subWaves: [
        { spawned: false, cleared: false, enemies: [
          { type: 'bat', x: 4750, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true },
          { type: 'bat', x: 4850, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true },
          { type: 'zombie', x: 4950, hp: 400, maxHp: 400, atk: 55, w: 36, h: 56, speed: 1.0 },
          { type: 'zombie', x: 5050, hp: 400, maxHp: 400, atk: 55, w: 36, h: 56, speed: 1.0 }
        ]},
        { spawned: false, cleared: false, enemies: [
          { type: 'bat', x: 4750, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true },
          { type: 'bat', x: 4850, hp: 400, maxHp: 400, atk: 55, w: 32, h: 24, speed: 2, flying: true },
          { type: 'zombie', x: 4950, hp: 400, maxHp: 400, atk: 55, w: 36, h: 56, speed: 1.0 },
          { type: 'zombie', x: 5050, hp: 400, maxHp: 400, atk: 55, w: 36, h: 56, speed: 1.0 }
        ]}
      ]
    },
    // 大波 5：BOSS 蝙蝠王（无子波次）
    { triggerX: 5600, spawned: false, cleared: false, isBoss: true,
      enemies: [
        { type: 'bat_king', x: 5800, hp: 2400, maxHp: 2400, atk: 132, w: 80, h: 60, speed: 1.5, flying: true }
      ]
    }
  ];

  // 重新初始化背景（此时 stageId=2，initStageBackground 会调用 initCaveBackground）
  initStageBackground();

  // 重置关卡运行时状态
  stage1State.enemies = [];
  stage1State.currentWave = 0;
  stage1State.camera = { x: 0 };
  stage1State.finished = false;
  stage1State.result = null;
  stage1State.exitPortal = null;
  stage1State.damageTexts = [];
  stage1State.cameraLockedTimer = 0;
  stage1State.cameraTargetX = 0;
  stage1State.pendingExp = 0;
  stage1State.pendingDrops = [];
  stage1State.groundItems = [];
  stage1State.spawnQueue = [];   // v55: 重置生成队列
  stage1State.paused = false;
}
// v63: 第三关 — 风暴峡谷 初始化（复用 initStage1 玩家初始化，覆盖波次/关卡/背景）
function initStage3() {
  initStage1();
  stage1State.stageId = 3;
  stage1State.stageWidth = 8000;   // 第三关最长
  stage1State.groundY = 420;

  // 5 大波，非BOSS波各 2 小波；小怪 HP 650~700, atk 85~90；BOSS 风暴祖巫 HP 4000, atk 230
  stage1State.waves = [
    { triggerX: 1000, spawned:false, cleared:false, currentSubWave:0,
      subWaves:[
        {spawned:false,cleared:false,enemies:[
          {type:'thunder_bird',x:1150,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true},
          {type:'thunder_bird',x:1250,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true},
          {type:'thunder_bird',x:1350,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true}
        ]},
        {spawned:false,cleared:false,enemies:[
          {type:'thunder_bird',x:1150,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true},
          {type:'thunder_bird',x:1250,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true},
          {type:'thunder_bird',x:1350,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true}
        ]}
      ]
    },
    { triggerX: 2400, spawned:false, cleared:false, currentSubWave:0,
      subWaves:[
        {spawned:false,cleared:false,enemies:[
          {type:'storm_element',x:2550,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6},
          {type:'storm_element',x:2650,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6},
          {type:'thunder_bird',x:2750,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true}
        ]},
        {spawned:false,cleared:false,enemies:[
          {type:'storm_element',x:2550,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6},
          {type:'storm_element',x:2650,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6},
          {type:'thunder_bird',x:2750,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true}
        ]}
      ]
    },
    { triggerX: 3800, spawned:false, cleared:false, currentSubWave:0,
      subWaves:[
        {spawned:false,cleared:false,enemies:[
          {type:'storm_element',x:3950,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6},
          {type:'storm_element',x:4050,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6},
          {type:'storm_element',x:4150,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6},
          {type:'thunder_bird',x:4250,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true},
          {type:'thunder_bird',x:4350,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true}
        ]},
        {spawned:false,cleared:false,enemies:[
          {type:'storm_element',x:3950,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6},
          {type:'storm_element',x:4050,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6},
          {type:'storm_element',x:4150,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6},
          {type:'thunder_bird',x:4250,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true},
          {type:'thunder_bird',x:4350,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true}
        ]}
      ]
    },
    { triggerX: 5200, spawned:false, cleared:false, currentSubWave:0,
      subWaves:[
        {spawned:false,cleared:false,enemies:[
          {type:'thunder_bird',x:5350,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true},
          {type:'thunder_bird',x:5450,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true},
          {type:'thunder_bird',x:5550,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true},
          {type:'storm_element',x:5650,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6},
          {type:'storm_element',x:5750,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6}
        ]},
        {spawned:false,cleared:false,enemies:[
          {type:'thunder_bird',x:5350,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true},
          {type:'thunder_bird',x:5450,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true},
          {type:'thunder_bird',x:5550,hp:700,maxHp:700,atk:90,w:40,h:28,speed:2.2,flying:true},
          {type:'storm_element',x:5650,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6},
          {type:'storm_element',x:5750,hp:650,maxHp:650,atk:85,w:40,h:52,speed:1.6}
        ]}
      ]
    },
    { triggerX: 6600, spawned:false, cleared:false, isBoss:true,
      enemies:[
        { type:'storm_dragon', x:6900, hp:4000, maxHp:4000, atk:184, w:340, h:240, speed:0, flying:true }
      ]
    }
  ];

  initStageBackground();
  stage1State.enemies = [];
  stage1State.currentWave = 0;
  stage1State.camera = { x: 0 };
  stage1State.finished = false;
  stage1State.result = null;
  stage1State.exitPortal = null;
  stage1State.damageTexts = [];
  stage1State.cameraLockedTimer = 0;
  stage1State.cameraTargetX = 0;
  stage1State.pendingExp = 0;
  stage1State.pendingDrops = [];
  stage1State.groundItems = [];
  stage1State.spawnQueue = [];
  stage1State.stormShots = [];   // v64: 第三关投射物（雷霆箭/雷球）
  stage1State.paused = false;
}


function stageJump() {
  const p = stage1State.player;
  if (p.jumpCount === 0) {
    // 第一段：直跳（带起跳尘土）
    p.vy = -14;
    p.onGround = false;
    p.jumpCount = 1;
    spawnDustBurst(p.x + p.width/2, p.y, 6, 1.2);
  } else if (p.jumpCount === 1) {
    // 第二段：后空翻（蓄力 3 帧后起跳）
    p.vy = -13;
    p.jumpCount = 2;
    p.isBackflipping = true;
    p.backflipRotation = 0;
    p.backflipElapsed = 0;
    p.crouchTimer = 3;           // 蓄力 3 帧
    p.backflipTrail = [];
    // 起跳粒子爆发
    spawnDustBurst(p.x + p.width/2, p.y, 14, 2.5);
  }
}

// 尘土粒子爆发（同心圆辐射）
function spawnDustBurst(cx, cy, count, power) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
    const speed = power * (0.8 + Math.random() * 0.6);
    stage1State.player.dustParticles.push({
      x: cx + (Math.random() - 0.5) * 6,
      y: cy - 2,
      vx: Math.cos(angle) * speed,
      vy: -Math.random() * 1.5 - 0.5,
      life: 25 + Math.random() * 10,
      maxLife: 35,
      size: 3 + Math.random() * 3,
      color: 'rgba(180, 160, 120, 0.8)'
    });
  }
}

// 落地尘土（扇形向上扬起）
function spawnLandDust(cx, cy) {
  for (let i = 0; i < 16; i++) {
    const angle = -Math.PI/2 + (Math.random() - 0.5) * Math.PI * 1.2;
    const speed = 1.5 + Math.random() * 2;
    stage1State.player.dustParticles.push({
      x: cx + (Math.random() - 0.5) * 20,
      y: cy,
      vx: Math.cos(angle) * speed * (Math.random() < 0.5 ? -1 : 1),
      vy: Math.sin(angle) * speed - 0.5,
      life: 30 + Math.random() * 15,
      maxLife: 45,
      size: 4 + Math.random() * 4,
      color: 'rgba(200, 180, 140, 0.85)'
    });
  }
}

// 缓动函数：ease-in-out（开始慢、中间快、收尾慢）
function easeInOutSine(t) {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

// 武器外观配置：根据装备的 weapon 返回绘制颜色
function getWeaponStyle(weapon) {
  if (!weapon) return { blade: '#d0d0e0', hilt: '#6a3a1a', guard: '#c0a040', highlight: '#fff' };
  switch (weapon.name) {
    case '木剑':   return { blade: '#8a6a4a', hilt: '#5a3a1a', guard: '#6a4a2a', highlight: '#c0a080' };
    case '铁剑':   return { blade: '#b8c4d8', hilt: '#3a3a4a', guard: '#888899', highlight: '#e0e8f0' };
    case '法师杖': return { blade: '#7a5a3a', hilt: '#5a3a1a', guard: '#4a6ad9', highlight: '#9ab8ff' };
    case '史莱姆剑': return { blade: '#6acf6a', hilt: '#3a6a3a', guard: '#aacfaa', highlight: '#dff0df' };
    default:      return { blade: '#d0d0e0', hilt: '#6a3a1a', guard: '#c0a040', highlight: '#fff' };
  }
}

// 击杀奖励：经验立即加（无飘字），物品掉到地面（需踩中拾取）
// v54: 根据 stageId 决定经验和掉落（stage1: 5/30，stage2: 15/150）
function grantKillReward(e) {
  const p = stage1State.player;
  const save = state.currentSave;
  const sp = save && save.players[0];
  const isBoss = e.type === 'boss_slime' || e.type === 'bat_king' || e.type === 'storm_dragon';
  const isStage2 = stage1State.stageId === 2;
  const isStage3 = stage1State.stageId === 3;
  // v63: 经验值（stage1: 小怪5/BOSS30，stage2: 小怪15/BOSS150，stage3: 小怪40/BOSS400）
  var expGain;
  if (isStage3) {
    expGain = isBoss ? 400 : 40;
  } else if (isStage2) {
    expGain = isBoss ? 150 : 15;
  } else {
    expGain = isBoss ? 30 : 5;
  }

  // 1. 经验：立即加到 player 和存档（无飘字提示）
  p.exp = (p.exp || 0) + expGain;
  if (sp) sp.exp = (sp.exp || 0) + expGain;

  // 2. 升级判定（每级需要 level*100 经验）
  while (p.exp >= p.level * 100) {
    p.exp -= p.level * 100;
    p.level++;
    // v58: 按基础构建文档调整每级成长（统一：hp+20, mp+7, atk+4, def+3）
    if (p.charClass === 'warrior') {
      p.maxHp += 20; p.maxMp += 7; p.atk += 4; p.def += 3;
    } else {
      p.maxHp += 20; p.maxMp += 7; p.atk += 4; p.def += 3;
    }
    p.hp = p.maxHp;   // 升级回满血
    p.mp = p.maxMp;
    // v34: 每升一级获得 1 点技能点
    p.skillPoints = (p.skillPoints || 0) + 1;
    if (sp) sp.skillPoints = p.skillPoints;
    // v66: 同步基础属性到存档，保证蓝条/属性面板与战斗一致（避免升级后 stats 落后于等级）
    if (sp && sp.stats) {
      sp.stats.hp = (sp.stats.hp || 0) + 20;
      sp.stats.mp = (sp.stats.mp || 0) + 7;
      sp.stats.atk = (sp.stats.atk || 0) + 4;
      sp.stats.def = (sp.stats.def || 0) + 3;
    }
  }
  if (sp) {
    sp.level = p.level;
    sp.exp = p.exp;
  }

  // 3. 掉落物品：生成地面物品（根据关卡和怪物类型）
  let dropItem = null;
  if (isStage3) {
    // 第三关掉落
    if (e.type === 'storm_dragon') {
      // v63: BOSS 风暴祖巫 - 30% 概率掉落"风暴铠甲"（精品蓝色防具）
      if (Math.random() < 0.3) {
        dropItem = rollStormArmor();
      }
    } else {
      // 雷霆鸟/风暴元素等普通小怪：30% 概率掉落材料
      var dropDef3 = STAGE3_DROP_ITEMS[e.type];
      if (dropDef3 && Math.random() < 0.3) {
        dropItem = { name: dropDef3.name, icon: dropDef3.icon };
      }
    }
  } else if (isStage2) {
    // 第二关掉落
    if (e.type === 'bat_king') {
      // v61: BOSS 蝙蝠王 - 30% 几率掉落"蝙蝠王冠"（绿色头盔）
      if (Math.random() < 0.3) {
        dropItem = rollBatCrown();
      }
    } else if (e.type === 'zombie') {
      // 盔甲僵尸：15% 几率掉落铁剑
      if (Math.random() < 0.15) {
        dropItem = rollIronSword();
      }
    } else {
      // 蝙蝠等普通小怪：30% 几率掉落材料
      var dropDef2 = STAGE2_DROP_ITEMS[e.type];
      if (dropDef2 && Math.random() < 0.3) {
        dropItem = { name: dropDef2.name, icon: dropDef2.icon };
      }
    }
  } else {
    // 第一关掉落（原逻辑）
    if (isBoss) {
      if (Math.random() < 0.4) {
        // v25: 使用 rollSlimeSword() 生成随机属性
        dropItem = rollSlimeSword();
      }
    } else {
      var dropDef = STAGE1_DROP_ITEMS[e.type];
      if (dropDef && Math.random() < 0.3) {
        dropItem = { name: dropDef.name, icon: dropDef.icon };
      }
    }
  }

  if (dropItem) {
    stage1State.groundItems.push({
      x: e.x + e.w / 2,
      y: e.y - e.h - 10,
      vy: -4,                 // 初始向上弹起
      onGround: false,
      item: dropItem,
      type: dropItem.slot ? 'weapon' : 'material',
      bobPhase: Math.random() * Math.PI * 2
    });
  }

  // v60: 小怪静默获得关数*10的水晶（不显示飘字，直接加到存档）
  // BOSS 不触发此奖励（BOSS 有独立的通关水晶奖励）
  if (!isBoss && save) {
    var stageLevel = stage1State.stageId || 1;
    var crystalGain = stageLevel * 10;
    save.crystals = (save.crystals || 0) + crystalGain;
    if (sp) sp.crystals = save.crystals;
  }

  // 5. 强制刷新 HUD
  stage1State.hudLastHp = -1;
  stage1State.hudLastMp = -1;  // v49
}

// 拾取地面物品
function pickupGroundItem(g) {
  const save = state.currentSave;
  const sp = save && save.players[0];
  if (!sp) return;
  // v25: 使用分页结构
  if (g.type === 'weapon') {
    const pages = sp.inventory.equipmentPages || (sp.inventory.equipmentPages = [[]]);
    let placed = false;
    for (let i = 0; i < pages.length; i++) {
      if (pages[i].length < INV_PAGE_SIZE) { pages[i].push(g.item); placed = true; break; }
    }
    if (!placed) pages.push([g.item]);
  } else {
    const pages = sp.inventory.materialsPages || (sp.inventory.materialsPages = [[]]);
    let foundPage = -1, foundIdx = -1;
    for (let i = 0; i < pages.length; i++) {
      const idx = pages[i].findIndex(m => m.name === g.item.name);
      if (idx >= 0) { foundPage = i; foundIdx = idx; break; }
    }
    if (foundPage >= 0) {
      pages[foundPage][foundIdx].count = (pages[foundPage][foundIdx].count || 1) + 1;
    } else {
      let placed = false;
      for (let i = 0; i < pages.length; i++) {
        if (pages[i].length < INV_PAGE_SIZE) { pages[i].push({ name: g.item.name, icon: g.item.icon, count: 1 }); placed = true; break; }
      }
      if (!placed) pages.push([{ name: g.item.name, icon: g.item.icon, count: 1 }]);
    }
  }
  // 拾取飘字提示
  stage1State.damageTexts.push({
    x: g.x,
    y: g.y - 20,
    vy: -1.5,
    life: 50,
    text: '获得 ' + g.item.icon + ' ' + g.item.name,
    color: g.type === 'weapon' ? '#ff9a3c' : '#7aff7a'
  });
}

function stageAttack() {
  const p = stage1State.player;
  if (p.attackCooldown > 0 || p.hitStun > 0) return;  // v39: 僵直期间不能攻击
  if (p.thrustTimer > 0) return;  // v48: 突刺期间不能普通攻击
  p.attackTimer = 14;       // 攻击动画持续帧数
  p.attackCooldown = 24;
  // 攻击命中判定（角色前方矩形区域）
  // 水平范围：跳跃时加大（70），地面时正常（60）
  const isJumping = !p.onGround;
  const hitboxW = isJumping ? 75 : 60;
  const hitboxX = p.facing === 1 ? p.x + p.width - 5 : p.x - hitboxW + 5;
  // 垂直范围：从角色头顶延伸到地面（确保空中攻击能打到地面怪物）
  const hitboxYTop = p.y - p.height - 10;   // 头顶上方 10px
  const hitboxYBot = stage1State.groundY;   // 延伸到地面
  let hitAny = false;
  stage1State.enemies.forEach(function(e) {
    if (e.hp <= 0) return;
    if (e.ethereal > 0) return;          // 虚化期间无敌
    // v65: 祖巫BOSS — 巨大不动，只能打固定弱点部位
    if (e.type === 'storm_dragon') {
      var zgPt = null;
      (e.parts || []).forEach(function(pt) {
        if (pt.broken) return;
        var pX = e.x + pt.ox, pY = e.y - e.h + pt.oy;
        if (pX + pt.ow > hitboxX && pX < hitboxX + hitboxW &&
            (pY + pt.oh) > hitboxYTop && pY < hitboxYBot) zgPt = pt;
      });
      if (zgPt) {
        zgPt.hp -= p.atk; e.hp -= p.atk;
        zgPt.hitFlash = 6;
        hitAny = true;
        stage1State.damageTexts.push({ x: e.x + zgPt.ox + zgPt.ow/2, y: e.y - e.h + zgPt.oy, vy: -2, life: 30, text: '-' + p.atk });
        if (zgPt.hp <= 0 && !zgPt.broken) {
          zgPt.broken = true;
          stage1State.damageTexts.push({ x: e.x + e.w/2, y: e.y - e.h - 20, vy: -2.5, life: 60, text: zgPt.name + ' 被击破了！', color: '#ffd966', size: 16, weight: 'bold' });
          // v70: 四个部位全部击破 → 判定 BOSS 死亡（零件血量总和=BOSS血量，全破即死）
          var allBroken = (e.parts || []).every(function(pt){ return pt.broken; });
          if (allBroken) { e.hp = 0; }
        }
        if (e.hp <= 0) { grantKillReward(e); checkWaveClear(); }
      }
      return;
    }
    const eYTop = e.y - e.h;             // 怪物顶部
    const eYBot = e.y;                    // 怪物脚部
    if (e.x + e.w > hitboxX && e.x < hitboxX + hitboxW &&
        eYBot > hitboxYTop && eYTop < hitboxYBot) {
      e.hp -= p.atk;
      e.knockback = p.facing * 10;        // v39: 击退减弱
      e.hitFlash = 8;                     // 受击白色闪烁帧数
      // 怪物连击计数
      e.hitCombo = (e.hitCombo || 0) + 1;
      e.hitComboTimer = 180;
      if (e.hitCombo >= 8) {
        e.ethereal = 60;   // 虚化1秒
        e.hitCombo = 0;
        e.hitComboTimer = 0;
      }
      hitAny = true;
      // 飘字伤害
      stage1State.damageTexts.push({
        x: e.x + e.w/2,
        y: e.y - e.h - 8,
        vy: -2,
        life: 32,
        text: '-' + p.atk
      });
      if (e.hp <= 0) {
        // 击杀奖励：立即生效（经验 + 掉落）
        grantKillReward(e);
        checkWaveClear();
      }
    }
  });
  // 命中后角色小幅后坐（打击感）
  if (hitAny) {
    p.x -= p.facing * 4;
  }
}

// v48: 释放突刺技能
function castThrust() {
  const p = stage1State.player;
  if (p.hitStun > 0) return;            // 僵直中不能释放
  if (p.thrustTimer > 0) return;        // 突刺中不能重复释放
  if (p.attackTimer > 0) return;        // 攻击中不能释放
  // v51: 允许在空中释放突刺（移除 onGround 限制）
  // 检查技能等级
  const save = state.currentSave;
  const save_p = save.players[0];
  const lv = getActiveSkillLevel(save_p, 'thrust');
  if (lv <= 0) return;  // 未学习
  const skill = ACTIVE_SKILLS.find(s => s.id === 'thrust');
  const lvData = skill.levels[lv - 1];
  // 检查 MP
  if (p.mp < lvData.mpCost) return;
  // 扣 MP 并启动突刺
  p.mp -= lvData.mpCost;
  p.thrustTimer = lvData.duration;
  p.thrustDir = p.facing;
  p.thrustDamage = lvData.damage;
  p.thrustDist = lvData.dashDist;
  p.thrustHitSet = new Set();
  p.thrustTrail = [];
  // v53: 突刺优先级高于二段跳 — 取消后空翻状态，强制转为突刺姿势
  if (p.isBackflipping) {
    p.isBackflipping = false;
    p.backflipRotation = 0;
    p.backflipElapsed = 0;
    p.crouchTimer = 0;
    p.backflipTrail = [];
  }
}

function checkWaveClear() {
  const wave = stage1State.waves[stage1State.currentWave];
  if (!wave || !wave.spawned) return;    // 必须已生成才能判定清除
  const aliveCount = stage1State.enemies.filter(function(e) { return e.hp > 0; }).length;
  if (aliveCount > 0) return;
  // v54: 子波次系统
  if (wave.subWaves) {
    // 标记当前子波次为已清除
    var idx = wave.currentSubWave || 0;
    if (wave.subWaves[idx]) wave.subWaves[idx].cleared = true;
    // 还有下一子波次 → spawn 下一波
    if (idx + 1 < wave.subWaves.length) {
      var nextSub = wave.subWaves[idx + 1];
      if (!nextSub.spawned) {
        nextSub.spawned = true;
        wave.currentSubWave = idx + 1;
        // v55: 第二子波次也用分批生成（左1/5右1/5，同类间隔0.5秒）
        var subEnemies = nextSub.enemies;
        var groups2 = {};
        var typeOrder2 = [];
        subEnemies.forEach(function(e) {
          if (!groups2[e.type]) { groups2[e.type] = []; typeOrder2.push(e.type); }
          groups2[e.type].push(e);
        });
        var camX2 = stage1State.camera.x;
        var leftX2 = camX2 + 960 * 0.2;
        var rightX2 = camX2 + 960 * 0.8;
        typeOrder2.forEach(function(type, idx2) {
          var side2 = idx2 % 2 === 0 ? 'left' : 'right';
          var baseX2 = side2 === 'left' ? leftX2 : rightX2;
          groups2[type].forEach(function(e, i) {
            stage1State.spawnQueue.push({
              template: e,
              delay: i * 30,
              side: side2,
              baseX: baseX2
            });
          });
        });
      }
      return;  // 不标记 wave.cleared，等下一子波次也清完
    }
    // 所有子波次都清完
    wave.cleared = true;
  } else {
    // 第一关风格：只有 enemies 数组
    wave.cleared = true;
  }
}

// 界限 X：当前波未清除时，玩家不能越过此 X（给玩家在触发点之后 100px 的战斗空间）
// v68: BOSS 波界限延伸到 BOSS 右侧（BOSS 右缘 + 60px），保证玩家能接近 BOSS 战斗，
//      界限作为 BOSS 战斗竞技场的右侧墙，不会把玩家挡在 BOSS 面前
function getCurrentBarrierX() {
  for (let i = 0; i < stage1State.waves.length; i++) {
    const w = stage1State.waves[i];
    if (!w.cleared) {
      const base = w.triggerX + 100;
      if (w.isBoss && w.enemies && w.enemies[0]) {
        // v70: BOSS 居中时，右界限 = BOSS 中心 + 半个屏幕宽（即屏幕右边缘）
        return w.enemies[0].x + w.enemies[0].w / 2 + 480;
      }
      return base;
    }
  }
  return stage1State.stageWidth;
}

// v70: 左界限（第3关 BOSS 居中时 = BOSS 中心 - 半个屏幕宽，即屏幕左边缘；其余关卡为 0）
// v71: 修复——迭代逻辑与 getCurrentBarrierX 一致，只匹配第一个未清除的波
function getCurrentBarrierLeftX() {
  for (let i = 0; i < stage1State.waves.length; i++) {
    const w = stage1State.waves[i];
    if (!w.cleared) {
      if (w.isBoss && w.enemies && w.enemies[0]) {
        return w.enemies[0].x + w.enemies[0].w / 2 - 480;
      }
      return 0;
    }
  }
  return 0;
}

// v68: 圆角矩形路径助手（用于 HUD 面板等）
function stageRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function stageLoop(timestamp) {
  if (!stage1State.active) return;
  const dt = Math.min(33, timestamp - stage1State.lastTime) / 16.67;
  stage1State.lastTime = timestamp;

  if (!stage1State.paused) {
    updateStage(dt);
  }
  updateStageHud();
  renderStage();

  stage1State.rafId = requestAnimationFrame(stageLoop);
}

function updateStage(dt) {
  const p = stage1State.player;
  // v37: 每秒回血回蓝（60 帧 = 1 秒）
  if (p && !stage1State.finished) {
    const save = state.currentSave;
    const sp = save && save.players[0];
    if (sp) {
      const stats = calcEffectiveStats(sp);
      if (stats.hpRegen > 0 && p.hp < p.maxHp) {
        p._hpRegenAcc = (p._hpRegenAcc || 0) + dt;
        if (p._hpRegenAcc >= 60) {
          p.hp = Math.min(p.maxHp, p.hp + stats.hpRegen);
          p._hpRegenAcc -= 60;
        }
      }
      if (stats.mpRegen > 0 && p.mp < p.maxMp) {
        p._mpRegenAcc = (p._mpRegenAcc || 0) + dt;
        if (p._mpRegenAcc >= 60) {
          p.mp = Math.min(p.maxMp, p.mp + stats.mpRegen);
          p._mpRegenAcc -= 60;
        }
      }
    }
  }
  // v23 背景元素更新
  if (stage1State.bgInitialized) updateStageBackground(dt);

  // 飘字更新（无论是否 finished 都要更新）
  stage1State.damageTexts = stage1State.damageTexts.filter(function(d) {
    d.y += d.vy * dt;
    d.vy += 0.06 * dt;     // 减速
    d.life -= dt;
    return d.life > 0;
  });

  // 地面物品：物理更新 + 碰撞拾取
  stage1State.groundItems.forEach(function(g) {
    if (!g.onGround) {
      g.y += g.vy * dt;
      g.vy += 0.3 * dt;       // 重力
      if (g.y >= stage1State.groundY - 5) {
        g.y = stage1State.groundY - 5;
        g.onGround = true;
      }
    }
  });
  // 玩家踩中物品 → 拾取
  const playerCenterX = p.x + p.width / 2;
  stage1State.groundItems = stage1State.groundItems.filter(function(g) {
    const dx = Math.abs(g.x - playerCenterX);
    const dy = Math.abs(g.y - p.y);
    if (dx < 30 && dy < 50) {
      pickupGroundItem(g);
      return false;
    }
    return true;
  });

  // 怪物状态递减（受击闪烁、虚化、连击重置）
  stage1State.enemies.forEach(function(e) {
    // v57: 修复 hitFlash 减到负数导致状态机永久暂停的 bug
    // 原: if (e.hitFlash > 0) e.hitFlash -= dt;
    // 当 hitFlash=0.5, dt=1 时减到 -0.5，>0 不成立不再递减，!e.hitFlash 永久为 false
    // 导致 BOSS/bat/zombie/bat_king 状态机永久暂停（受击后彻底不动）
    if (e.hitFlash > 0) {
      e.hitFlash -= dt;
      if (e.hitFlash < 0) e.hitFlash = 0;
    }
    if (e.ethereal > 0) {
      e.ethereal -= dt;
      if (e.ethereal < 0) e.ethereal = 0;
    }
    if (e.hitComboTimer > 0) {
      e.hitComboTimer -= dt;
      if (e.hitComboTimer <= 0) e.hitCombo = 0;
    }
  });

  // v55: 处理怪物生成队列（第二关分批生成）
  if (stage1State.spawnQueue.length > 0) {
    stage1State.spawnQueue.forEach(function(q) { q.delay -= dt; });
    var ready = [];
    var pending = [];
    stage1State.spawnQueue.forEach(function(q) {
      if (q.delay <= 0) ready.push(q); else pending.push(q);
    });
    stage1State.spawnQueue = pending;
    ready.forEach(function(q) {
      var e = q.template;
      stage1State.enemies.push(Object.assign({}, e, {
        x: q.baseX,                // v55: 使用左1/5或右1/5位置
        y: e.flying ? stage1State.groundY - 90 : stage1State.groundY,
        originX: q.baseX,
        knockback: 0, hitCooldown: 0, hitFlash: 0, bossVy: undefined,
        attackWindup: 0,
        attackCooldown: 60 + Math.random() * 60,
        windupTotal: 30,
        bossState: 'idle', bossTimer: 0, bossTargetX: 0, bossHasHit: false,
        dashing: 0, dashDir: 0, dashReturn: 0,
        ethereal: 0, hitCombo: 0, hitComboTimer: 0
      }));
    });
  }

  if (stage1State.finished) {
    // 通关后：玩家仍可移动（走光圈），但不再有重力外的逻辑
    // 仍允许水平移动以便走到光圈
    p.vx = 0;
    if (stage1State.keys['ArrowLeft'] || stage1State.keys['KeyA']) {
      p.vx = -4.5;
      p.facing = -1;
    }
    if (stage1State.keys['ArrowRight'] || stage1State.keys['KeyD']) {
      p.vx = 4.5;
      p.facing = 1;
    }
    p.x += p.vx * dt;
    p.x = Math.max(0, Math.min(stage1State.stageWidth - p.width, p.x));
    // 重力
    p.vy += 0.8 * dt;
    p.y += p.vy * dt;
    if (p.y >= stage1State.groundY) {
      p.y = stage1State.groundY;
      p.vy = 0;
      p.onGround = true;
      p.jumpCount = 0;
      p.isBackflipping = false;
      p.backflipRotation = 0;
    } else {
      p.onGround = false;
    }
    if (p.isBackflipping) p.backflipRotation += 18 * dt;
    if (p.invincible > 0) p.invincible -= dt;
    // 摄像机（通关后自由跟随，平滑插值）
    const followCamX = p.x - 480;
    const targetCamX = Math.max(0, Math.min(stage1State.stageWidth - 960, followCamX));
    stage1State.camera.x += (targetCamX - stage1State.camera.x) * 0.05;
    return;
  }

  // 水平移动（v39: 受击僵直期间不能主动移动；v48: 突刺期间也锁定）
  p.vx = 0;
  if ((!p.hitStun || p.hitStun <= 0) && p.thrustTimer <= 0) {
    if (stage1State.keys['ArrowLeft'] || stage1State.keys['KeyA']) {
      p.vx = -4.5;
      p.facing = -1;
    }
    if (stage1State.keys['ArrowRight'] || stage1State.keys['KeyD']) {
      p.vx = 4.5;
      p.facing = 1;
    }
  }

  // 界限检查（当前波未清除时不能越过界限）
  const barrierX = getCurrentBarrierX();
  const barrierLeftX = getCurrentBarrierLeftX();
  if (p.vx > 0 && p.x + p.width + p.vx > barrierX) {
    p.vx = 0;
  }
  if (p.vx < 0 && p.x + p.vx < barrierLeftX) {
    p.vx = 0;
  }
  p.x += p.vx * dt;
  p.x = Math.max(barrierLeftX, Math.min(barrierX - p.width, p.x));

  // 重力（v53: 突刺期间跳过重力，空中突刺平行地面不下落）
  if (p.thrustTimer <= 0) {
    p.vy += 0.8 * dt;
    p.y += p.vy * dt;
    if (p.y >= stage1State.groundY) {
      p.y = stage1State.groundY;
      p.vy = 0;
      p.onGround = true;
      p.jumpCount = 0;
      // 后空翻未完成时强制转到 360°（视觉上=0°，避免旋转中途突变）
      p.isBackflipping = false;
      p.backflipRotation = p.backflipRotation > 180 ? 360 : 0;
    } else {
      p.onGround = false;
    }
  } else {
    // v53: 突刺期间锁定垂直速度为 0，Y 坐标保持不变
    p.vy = 0;
  }

  // ===== v20 动画更新 =====
  // 步频累加（仅在地面移动时）—— v22 系数 0.28→0.12，频率减半更协调
  if (p.onGround && Math.abs(p.vx) > 0.1) {
    p.walkPhase += Math.abs(p.vx) * 0.12 * dt;
    // 跑步时生成脚下尘土
    if (Math.random() < 0.25 * dt) {
      p.dustParticles.push({
        x: p.x + p.width/2 - p.facing * 8,
        y: p.y - 1,
        vx: -p.facing * (0.5 + Math.random() * 0.8),
        vy: -Math.random() * 0.8,
        life: 15 + Math.random() * 8,
        maxLife: 23,
        size: 2 + Math.random() * 2,
        color: 'rgba(180, 160, 120, 0.5)'
      });
    }
    // 平滑过渡到跑步前倾
    p.runLean += (0.12 - p.runLean) * 0.15 * dt;
  } else {
    // 静止：前倾归零
    p.runLean += (0 - p.runLean) * 0.15 * dt;
  }

  // 蓄力下蹲计时
  if (p.crouchTimer > 0) p.crouchTimer -= dt;

  // 落地特效计时
  if (p.landEffect > 0) p.landEffect -= dt;

  // 检测落地瞬间（从空中到地面）
  if (p.onGround && !p.prevOnGround) {
    const fallSpeed = Math.abs(p.vy) || 0;
    if (fallSpeed > 2 || p.prevBackflipping) {
      spawnLandDust(p.x + p.width/2, p.y);
      p.landEffect = 12;     // 落地光环持续 12 帧
    }
  }
  p.prevOnGround = p.onGround;
  p.prevBackflipping = p.isBackflipping;

  // 尘土粒子更新
  p.dustParticles = p.dustParticles.filter(function(particle) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 0.15 * dt;       // 轻微重力
    particle.vx *= Math.pow(0.95, dt);
    particle.life -= dt;
    return particle.life > 0;
  });

  // 后空翻：缓动旋转 + 残影
  if (p.isBackflipping) {
    p.backflipElapsed += dt;
    const t = Math.min(1, p.backflipElapsed / p.backflipDuration);
    const eased = easeInOutSine(t);
    p.backflipRotation = 360 * eased;
    // 记录残影（每 3 帧一次）
    if (Math.floor(p.backflipElapsed) % 3 === 0) {
      p.backflipTrail.push({
        x: p.x, y: p.y,
        rotation: p.backflipRotation,
        age: 0
      });
      if (p.backflipTrail.length > 5) p.backflipTrail.shift();
    }
  }

  // ===== 残影老化 + 清理（每帧都执行，无论是否还在后空翻） =====
  p.backflipTrail.forEach(function(tr) { tr.age += dt; });
  // 残影超过 8 帧自动移除（后空翻进行中）
  if (p.isBackflipping) {
    p.backflipTrail = p.backflipTrail.filter(function(tr) { return tr.age < 8; });
  } else {
    // 后空翻结束后，残影快速淡出（age>=3 全部清除，避免残留）
    p.backflipTrail = p.backflipTrail.filter(function(tr) { return tr.age < 3; });
  }

  // 后空翻旋转完成自动复位
  if (p.isBackflipping && p.backflipElapsed >= p.backflipDuration) {
    p.backflipRotation = 360;
  }

  // 攻击计时
  if (p.attackTimer > 0) p.attackTimer -= dt;
  // v48: 突刺物理处理
  if (p.thrustTimer > 0) {
    p.thrustTimer -= dt;
    // 突刺期间匀速移动
    const speed = p.thrustDist / 18;  // 每帧移动距离（duration=18）
    // v50: 突刺也要遵守边界（barrierX 和 stageWidth）
    const thrustBarrierX = getCurrentBarrierX();
    const thrustBarrierLeftX = getCurrentBarrierLeftX();
    let plannedDx = p.thrustDir * speed * dt;
    if (p.thrustDir > 0) {
      // 向右突刺：不能越过 barrierX
      const maxRight = thrustBarrierX - p.width - p.x;
      if (maxRight <= 0) {
        // v52: 已在边界，保持突刺动作但不移动（不立即结束，让出伤节奏与正常突刺一致）
        plannedDx = 0;
      } else if (plannedDx > maxRight) {
        // v52: 本帧会越过边界，截断到边界（不立即结束突刺，继续完整 18 帧）
        plannedDx = maxRight;
      }
    } else {
      // 向左突刺：不能越过左界限
      const maxLeft = thrustBarrierLeftX - p.x;
      if (plannedDx < maxLeft) {
        plannedDx = maxLeft;
      }
    }
    p.x += plannedDx;
    // 突刺残影
    if (p.thrustTrail) {
      p.thrustTrail.push({ x: p.x, y: p.y, age: 0 });
      if (p.thrustTrail.length > 8) p.thrustTrail.shift();
    }
    // 突刺碰撞检测（前方矩形）
    const hitboxW = 50;
    const hitboxX = p.thrustDir === 1 ? p.x + p.width - 5 : p.x - hitboxW + 5;
    const hitboxYTop = p.y - p.height - 10;
    const hitboxYBot = stage1State.groundY;
    stage1State.enemies.forEach(function(e) {
      if (e.hp <= 0) return;
      if (e.ethereal > 0) return;
      if (p.thrustHitSet && p.thrustHitSet.has(e)) return;
      // v65: 祖巫BOSS 突刺命中部位
      if (e.type === 'storm_dragon') {
        var thPt = null;
        (e.parts || []).forEach(function(pt){
          if (pt.broken) return;
          var pX = e.x + pt.ox, pY = e.y - e.h + pt.oy;
          if (pX + pt.ow > hitboxX && pX < hitboxX + hitboxW && (pY + pt.oh) > hitboxYTop && pY < hitboxYBot) thPt = pt;
        });
        if (thPt && !(p.thrustHitSet && p.thrustHitSet.has(thPt))) {
          thPt.hp -= p.thrustDamage; e.hp -= p.thrustDamage;
          thPt.hitFlash = 6;
          if (p.thrustHitSet) p.thrustHitSet.add(thPt);
          stage1State.damageTexts.push({ x: e.x + thPt.ox + thPt.ow/2, y: e.y - e.h + thPt.oy, vy: -2, life: 36, text: '-' + p.thrustDamage, color: '#ffd966' });
          if (thPt.hp <= 0 && !thPt.broken) { thPt.broken = true; stage1State.damageTexts.push({ x: e.x+e.w/2, y: e.y-e.h-20, vy:-2.5, life:60, text: thPt.name+' 被击破了！', color:'#ffd966', size:16, weight:'bold' }); }
          // v70: 全部部位击破 → 判定 BOSS 死亡
          if ((e.parts || []).every(function(pt){ return pt.broken; })) { e.hp = 0; }
          if (e.hp <= 0) { grantKillReward(e); checkWaveClear(); }
        }
        return;
      }
      const eYTop = e.y - e.h;
      const eYBot = e.y;
      if (e.x + e.w > hitboxX && e.x < hitboxX + hitboxW &&
          eYBot > hitboxYTop && eYTop < hitboxYBot) {
        e.hp -= p.thrustDamage;
        e.knockback = p.thrustDir * 12;
        e.hitFlash = 8;
        e.hitCombo = (e.hitCombo || 0) + 1;
        e.hitComboTimer = 180;
        if (e.hitCombo >= 8) { e.ethereal = 60; e.hitCombo = 0; e.hitComboTimer = 0; }
        if (p.thrustHitSet) p.thrustHitSet.add(e);
        stage1State.damageTexts.push({
          x: e.x + e.w/2, y: e.y - e.h - 8, vy: -2, life: 36,
          text: '-' + p.thrustDamage, color: '#ffd966'
        });
        if (e.hp <= 0) {
          grantKillReward(e);
          checkWaveClear();  // v50: 突刺击杀也要检查波次清除
        }
      }
    });
    // 突刺结束后清理
    if (p.thrustTimer <= 0) {
      p.thrustTimer = 0;
      p.thrustHitSet = null;
      p.thrustTrail = [];
    }
  }
  if (p.attackCooldown > 0) p.attackCooldown -= dt;
  if (p.invincible > 0) p.invincible -= dt;
  if (p.ethereal > 0) p.ethereal -= dt;
  if (p.hitStun > 0) p.hitStun -= dt;  // v39: 受击僵直递减
  if (p.hitComboTimer > 0) {
    p.hitComboTimer -= dt;
    if (p.hitComboTimer <= 0) p.hitCombo = 0;
  }

  // 波次触发：摄像机锁定 1 秒（60帧）后生成怪物
  const currentWave = stage1State.waves[stage1State.currentWave];
  if (currentWave && !currentWave.spawned && stage1State.cameraLockedTimer >= 60) {
    currentWave.spawned = true;
    // v54: 子波次系统 — 第二关用 subWaves，第一关用 enemies（向后兼容）
    var initialEnemies = currentWave.subWaves ? currentWave.subWaves[0].enemies : currentWave.enemies;
    if (currentWave.subWaves) {
      currentWave.subWaves[0].spawned = true;
      currentWave.currentSubWave = 0;
    }
    // v55: 第二关非BOSS波改为分批生成（左1/5右1/5屏幕位置，同类间隔0.5秒，不同类同时）
    var isStage2Batch = stage1State.stageId === 2 && !currentWave.isBoss && initialEnemies.length > 0;
    if (isStage2Batch) {
      // 按 type 分组
      var groups = {};
      var typeOrder = [];
      initialEnemies.forEach(function(e) {
        if (!groups[e.type]) { groups[e.type] = []; typeOrder.push(e.type); }
        groups[e.type].push(e);
      });
      // 计算左右1/5位置（相对于当前摄像机）
      var camX = stage1State.camera.x;
      var leftX = camX + 960 * 0.2;   // 左1/5
      var rightX = camX + 960 * 0.8;  // 右1/5
      // 每种类型交替分配到左侧/右侧，同类型按 30 帧（0.5秒）间隔生成
      typeOrder.forEach(function(type, idx) {
        var side = idx % 2 === 0 ? 'left' : 'right';
        var baseX = side === 'left' ? leftX : rightX;
        groups[type].forEach(function(e, i) {
          stage1State.spawnQueue.push({
            template: e,
            delay: i * 30,   // 同类型间隔 30 帧（0.5秒）
            side: side,
            baseX: baseX
          });
        });
      });
    } else {
      // 第一关 / BOSS 波：原逻辑（直接生成）
      initialEnemies.forEach(function(e) {
        // v55: bat_king 初始冷却更短（0.5-1秒，更快进入战斗）
        var initCd = (e.type === 'bat_king') ? (30 + Math.random() * 30) : (60 + Math.random() * 60);
        stage1State.enemies.push(Object.assign({}, e, {
          y: e.flying ? stage1State.groundY - 90 : stage1State.groundY,
          originX: e.x,
          knockback: 0, hitCooldown: 0, hitFlash: 0, bossVy: undefined,
          attackWindup: 0,
          attackCooldown: initCd,
          windupTotal: 30,
          bossState: 'idle', bossTimer: 0, bossTargetX: 0, bossHasHit: false,
          dashing: 0, dashDir: 0, dashReturn: 0,
          ethereal: 0, hitCombo: 0, hitComboTimer: 0
        }));
      });
    }
  }

  // 当前波清除后推进
  if (currentWave && currentWave.cleared) {
    stage1State.currentWave++;
    if (stage1State.currentWave >= stage1State.waves.length) {
      stage1State.finished = true;
      stage1State.result = 'win';
      // 通关后生成退出光圈（角色前方 140px 处，地板上）
      const portalX = Math.min(p.x + 140, stage1State.stageWidth - 60);
      stage1State.exitPortal = {
        x: portalX,
        y: stage1State.groundY,
        radius: 45
      };
    }
  }

  // 敌人 AI
  const enemyBarrierX = getCurrentBarrierX();   // 怪物不能超过当前界限
  stage1State.enemies.forEach(function(e) {
    if (e.hp <= 0) return;

    // 击退（受击时硬直，不主动移动）
    if (e.knockback) {
      e.x += e.knockback * dt;
      e.knockback *= 0.82;
      if (Math.abs(e.knockback) < 0.5) e.knockback = 0;
    }

    // 受击闪烁/前摇/弹射/回归期间不主动移动
    const isWindup = e.attackWindup > 0;
    const isDashing = e.dashing > 0 || e.dashReturn > 0;
    // v38: BOSS 在非 idle 状态（warning/jumping/charging/slamming）不寻敌
    const isBossBusy = e.type === 'boss_slime' && e.bossState !== 'idle';
    // v54: 僵尸和蝙蝠王在非 idle 状态也不寻敌
    const isZombieBusy = e.type === 'zombie' && e.zombieState && e.zombieState !== 'idle';
    const isBatKingBusy = e.type === 'bat_king' && e.bossState && e.bossState !== 'idle';
    const isDragonBusy = e.type === 'storm_dragon' && e.bossState && e.bossState !== 'idle';
    if ((!e.hitFlash || e.hitFlash <= 0) && !isWindup && !isDashing && !isBossBusy && !isZombieBusy && !isBatKingBusy && !isDragonBusy) {
      const dx = p.x - e.x;
      const dist = Math.abs(dx);
      // v38: 不同怪物的攻击范围
      // v54: 蝙蝠王攻击范围更大
      var atkRange = 70;
      if (e.type === 'boss_slime') atkRange = 500;
      else if (e.type === 'bat_king') atkRange = 700;
      else if (e.type === 'storm_dragon') atkRange = 750;
      if (dist > atkRange) {
        // 在攻击范围外：寻敌走路
        e.x += Math.sign(dx) * e.speed * dt;
      } else if (dist < 20 && e.type !== 'boss_slime') {
        // v38: 防止重叠 — 太近时后退到攻击距离
        e.x -= (Math.sign(dx) || 1) * e.speed * dt;
      }
      // dist 在 20-70 之间：停止走路，准备攻击
    }

    // 史莱姆弹射攻击（飞行怪物和BOSS用接触伤害）
    if (e.type === 'slime') {
      // 冷却递减
      if (e.attackCooldown > 0) e.attackCooldown -= dt;

      // 弹射中：向前冲刺
      if (e.dashing > 0) {
        e.dashing -= dt;
        e.x += e.dashDir * 8 * dt;
        // 弹射中碰到玩家造成伤害
        const newDx = p.x - e.x;
        const newDist = Math.abs(newDx);
        if (newDist < 50 && p.invincible <= 0 && p.ethereal <= 0 && !e.dashHit) {
          const dmg = Math.max(1, e.atk - p.def);
          p.hp -= dmg;
          p.invincible = 25;             // v39: 缩短无敌帧，区分虚化视觉
          // v46: 用 e.dashDir 作为击退方向（弹射方向稳定不变，避免弹射中 e.x 越过 p.x 导致方向反转）
          p.x += e.dashDir * 15;  // 击退方向 = 弹射方向（怪物从左向右冲 → 角色往右退）
          p.hitDir = e.dashDir;   // v46: hitDir = dashDir（1=往右退, -1=往左退）
          p.hitStun = 18;                // v44: 僵直延长到 18 帧（约 0.3 秒）
          p.hitCombo++;
          p.hitComboTimer = 180;
          if (p.hitCombo >= 8) {
            p.ethereal = 60;
            p.hitCombo = 0;
            p.hitComboTimer = 0;
          }
          e.dashHit = true;  // 一次弹射只命中一次
          // v52: 怪物伤害玩家也显示飘字（小且淡）
          stage1State.damageTexts.push({
            x: p.x + p.width/2, y: p.y - 60, vy: -1.5, life: 24,
            text: '-' + dmg, color: '#ff9999', size: 14, weight: 'normal'
          });
          if (p.hp <= 0) {
            p.hp = 0;
            stage1State.finished = true;
            stage1State.result = 'lose';
          }
        }
        // 弹射结束，进入回归
        if (e.dashing <= 0) {
          e.dashing = 0;
          e.dashReturn = 20;  // 回归20帧
        }
      }
      // 回归中：快速回到蓄力位置（不是出生位置）
      else if (e.dashReturn > 0) {
        e.dashReturn -= dt;
        const targetX = e.windupX !== undefined ? e.windupX : e.originX;
        const dx = targetX - e.x;
        if (Math.abs(dx) > 2) {
          e.x += Math.sign(dx) * 6 * dt;
        } else {
          e.x = targetX;
        }
        // 回归结束：强制对齐蓄力位置并重置冷却
        if (e.dashReturn <= 0) {
          e.x = targetX;
          e.dashReturn = 0;
          e.attackCooldown = 90 + Math.random() * 60;  // 回归后冷却 1.5-2.5 秒
        }
      }
      // 检查是否进入前摇（玩家在范围内且冷却结束且不在弹射/回归状态）
      else {
        const dxToPlayer = p.x - e.x;
        const distToPlayer = Math.abs(dxToPlayer);
        // v38: 距离 <= 70 就开始攻击（之前要求 40-200，导致重合时不攻击）
        if (e.attackWindup === 0 && e.attackCooldown <= 0 && distToPlayer <= 70 && distToPlayer >= 10) {
          e.attackWindup = e.windupTotal;
          e.dashDir = Math.sign(dxToPlayer) || 1;  // v38: 防止重叠时方向为 0
          e.windupX = e.x;                    // 记录蓄力位置（弹射后回到这里）
          e.dashHit = false;
        }
        // 前摇倒计时
        if (e.attackWindup > 0) {
          e.attackWindup -= dt;
          // 前摇期间不移动（蓄力）
          // 前摇结束 → 开始弹射
          if (e.attackWindup <= 0) {
            e.attackWindup = 0;
            e.dashing = 15;  // 弹射15帧
          }
        }
      }
    }

    // 怪物界限约束：不能超过当前波次的界限（防止被打出地图外）
    // 界限右侧 50px 内为怪物活动区域缓冲
    const enemyMaxX = enemyBarrierX + 50;
    if (e.x + e.w > enemyMaxX) {
      e.x = enemyMaxX - e.w;
      // 如果有向右的击退，取消
      if (e.knockback > 0) e.knockback = 0;
    }
    // v33: 放宽左侧边界（原 500 改为 1500），让左侧怪物保持远离玩家
    if (e.x < p.x - 1500) {
      e.x = p.x - 1500;
      if (e.knockback < 0) e.knockback = 0;
    }

    // 怪物 y 坐标（脚部）
    if (e.flying) {
      // 飞行敌人悬停（脚部高度 = groundY - 90）
      // v42: 俯冲中（dashing>0）的 y 由俯冲逻辑控制，这里跳过
      // v54: bat_king 的 y 由其 AI 状态机控制，不在此处覆盖
      if (e.type === 'bat_king') {
        // bat_king y 由 bat_king AI 块控制
      } else if (!(e.dashing > 0)) {
        e.y = stage1State.groundY - 90 + Math.sin(Date.now() / 300 + e.x * 0.01) * 20;
      }
    } else if (e.type === 'boss_slime') {
      // BOSS 跳砸攻击状态机
      // 流程：idle(冷却) → warning(预警1秒,显示红圈) → jumping(跳起0.5秒到空中)
      //       → charging(空中蓄力0.75秒) → slamming(砸下0.3秒) → idle(冷却)
      // v56: 受击期间状态机暂停（与 bat/zombie/bat_king 一致），避免受击时状态异常推进导致BOSS卡死
      if (!e.hitFlash) {
        if (e.attackCooldown > 0) e.attackCooldown -= dt;
        e.bossTimer = (e.bossTimer || 0) + dt;

        if (e.bossState === 'idle') {
          e.y = stage1State.groundY;
          // 冷却结束后开始攻击（玩家在范围内）
          if (e.attackCooldown <= 0) {
            const dxToPlayer = p.x - e.x;
            const distToPlayer = Math.abs(dxToPlayer);
            if (distToPlayer < 600) {   // 玩家在 600px 内就发起攻击
              e.bossState = 'warning';
              e.bossTimer = 0;
              e.bossTargetX = p.x;      // 预警玩家当前位置
              e.bossHasHit = false;
            }
          }
        }
        // warning: 预警阶段（1秒），在目标位置显示红色警告圈
        else if (e.bossState === 'warning') {
          e.y = stage1State.groundY;
          if (e.bossTimer >= 60) {      // 60帧 = 1秒
            e.bossState = 'jumping';
            e.bossTimer = 0;
            e.bossVy = -12;             // 起跳初速度
          }
        }
        // jumping: 跳起到空中最高点
        else if (e.bossState === 'jumping') {
          e.y += e.bossVy * dt;
          e.bossVy += 0.6 * dt;         // 重力
          // 跳到最高点（vy >= 0）进入蓄力
          if (e.bossVy >= 0) {
            e.bossState = 'charging';
            e.bossTimer = 0;
          }
        }
        // charging: 空中蓄力0.75秒（45帧），悬停在空中
        else if (e.bossState === 'charging') {
          // 悬停在空中，缓慢移动到目标X正上方
          const targetAirX = e.bossTargetX;
          const dx = targetAirX - e.x;
          if (Math.abs(dx) > 2) {
            e.x += Math.sign(dx) * 3 * dt;
          }
          if (e.bossTimer >= 45) {      // 45帧 = 0.75秒
            e.bossState = 'slamming';
            e.bossTimer = 0;
            e.bossVy = 20;              // 砸下速度
          }
        }
        // slamming: 砸向地面，落地造成伤害
        else if (e.bossState === 'slamming') {
          e.y += e.bossVy * dt;
          e.bossVy += 1.0 * dt;        // 加速下砸
          if (e.y >= stage1State.groundY) {
            e.y = stage1State.groundY;
            e.bossState = 'idle';
            e.bossTimer = 0;
            e.attackCooldown = 120 + Math.random() * 60;  // 冷却 2-3 秒
            // 砸地伤害判定：玩家在 bossTargetX 附近 80px 内
            if (!e.bossHasHit) {
              e.bossHasHit = true;
              const distToTarget = Math.abs(p.x + p.width/2 - e.bossTargetX);
              if (distToTarget < 80 && p.invincible <= 0 && p.ethereal <= 0) {
                const dmg = Math.max(1, e.atk - p.def);
                p.hp -= dmg;
                p.invincible = 25;             // v39: 缩短无敌帧
                // v39: 砸地击退（远离砸地中心）+ 僵直
                p.x += Math.sign(p.x + p.width/2 - e.bossTargetX) * 12;
                p.hitDir = Math.sign(p.x + p.width/2 - e.bossTargetX) || 1;  // v46: 加 || 1 防 0
                p.hitStun = 18;  // v44: 僵直延长
                p.hitCombo++;
                p.hitComboTimer = 180;
                if (p.hitCombo >= 8) { p.ethereal = 60; p.hitCombo = 0; p.hitComboTimer = 0; }
                // v52: BOSS 砸地伤害飘字
                stage1State.damageTexts.push({
                  x: p.x + p.width/2, y: p.y - 60, vy: -1.5, life: 24,
                  text: '-' + dmg, color: '#ff9999', size: 14, weight: 'normal'
                });
                if (p.hp <= 0) { p.hp = 0; stage1State.finished = true; stage1State.result = 'lose'; }
              }
            }
          }
        }
      }
    } else {
      e.y = stage1State.groundY;               // 站在地板上
    }

    // 接触伤害已移除：角色碰到怪物不会受伤，只有怪物的弹射/技能攻击才造成伤害

    // v43: 蝙蝠攻击逻辑（独立 if，不走 else if 链）
    // 根因：原 else if (bat) 连接到 if (e.flying) 的 else if，但蝙蝠 flying=true 永远走 if 分支
    if (e.type === 'bat' && !e.hitFlash) {
      if (e.attackCooldown > 0) e.attackCooldown -= dt;
      const dxToPlayer = p.x - e.x;
      const distToPlayer = Math.abs(dxToPlayer);
      // 进入前摇（玩家在攻击范围内）
      // v56: 移除 distToPlayer >= 10 下限（原条件导致玩家追击蝙蝠贴身时 dist<10 无法触发攻击）
      // v56: 蝙蝠速度2 < 玩家速度4.5，玩家追上蝙蝠后蝙蝠永远无法攻击
      if (e.attackWindup === 0 && e.attackCooldown <= 0 && distToPlayer <= 70) {
        e.attackWindup = e.windupTotal;
        e.dashDir = Math.sign(dxToPlayer) || 1;
        e.dashHit = false;
      }
      // 前摇倒计时
      if (e.attackWindup > 0) {
        e.attackWindup -= dt;
        if (e.attackWindup <= 0) {
          e.attackWindup = 0;
          e.dashing = 12;  // 俯冲12帧
        }
      }
      // 俯冲中（y 同步下降到玩家高度）
      if (e.dashing > 0) {
        e.dashing -= dt;
        e.x += e.dashDir * 6 * dt;
        const dashProgress = 1 - e.dashing / 12;
        const hoverY = stage1State.groundY - 90 + Math.sin(Date.now() / 300 + e.x * 0.01) * 20;
        const targetY = stage1State.groundY - 10;
        if (dashProgress < 0.6) {
          const downProg = dashProgress / 0.6;
          e.y = hoverY + (targetY - hoverY) * downProg;
        } else {
          const upProg = (dashProgress - 0.6) / 0.4;
          e.y = targetY + (hoverY - targetY) * upProg;
        }
        // 碰到玩家造成伤害
        // v56: 命中范围从 40 扩大到 60（原范围过小，玩家同向移动时俯冲追不上导致打空）
        const newDx = p.x - e.x;
        const newDist = Math.abs(newDx);
        if (newDist < 60 && p.invincible <= 0 && p.ethereal <= 0 && !e.dashHit) {
          const dmg = Math.max(1, e.atk - p.def);
          p.hp -= dmg;
          p.invincible = 25;
          // v46: 蝙蝠俯冲击退方向用 e.dashDir（与史莱姆同修复，避免俯冲中位置变化导致方向反转）
          p.x += e.dashDir * 12;
          p.hitDir = e.dashDir;  // v46: hitDir = dashDir
          p.hitStun = 18;  // v44: 僵直延长
          p.hitCombo++;
          p.hitComboTimer = 180;
          if (p.hitCombo >= 8) { p.ethereal = 60; p.hitCombo = 0; p.hitComboTimer = 0; }
          e.dashHit = true;
          // v52: 蝙蝠俯冲伤害飘字
          stage1State.damageTexts.push({
            x: p.x + p.width/2, y: p.y - 60, vy: -1.5, life: 24,
            text: '-' + dmg, color: '#ff9999', size: 14, weight: 'normal'
          });
          if (p.hp <= 0) { p.hp = 0; stage1State.finished = true; stage1State.result = 'lose'; }
        }
        if (e.dashing <= 0) {
          e.dashing = 0;
          e.attackCooldown = 90 + Math.random() * 60;
        }
      }
    }

    // v54: 盔甲僵尸 AI（劈砍状态机：idle → windup → slashing → recover）
    if (e.type === 'zombie' && !e.hitFlash) {
      if (!e.zombieState) e.zombieState = 'idle';
      if (e.attackCooldown > 0) e.attackCooldown -= dt;

      if (e.zombieState === 'idle') {
        // 冷却结束后，玩家在范围内 → 进入前摇
        // v56: 移除 distToPlayer >= 10 下限（与蝙蝠修复一致，防止玩家追击贴身时僵尸无法攻击）
        if (e.attackCooldown <= 0) {
          var dxToPlayer = p.x - e.x;
          var distToPlayer = Math.abs(dxToPlayer);
          if (distToPlayer <= 70) {
            e.zombieState = 'windup';
            e.zombieTimer = 20;   // 举剑前摇 20 帧
            e.zombieFacing = Math.sign(dxToPlayer) || 1;
            e.zombieHasHit = false;
          }
        }
      } else if (e.zombieState === 'windup') {
        e.zombieTimer -= dt;
        if (e.zombieTimer <= 0) {
          e.zombieState = 'slashing';
          e.zombieTimer = 10;   // 劈砍 10 帧
          e.zombieHasHit = false;
        }
      } else if (e.zombieState === 'slashing') {
        e.zombieTimer -= dt;
        // 命中判定（仅一次）：玩家在僵尸前方 70px 内
        // v56: 命中范围从 50 扩大到 70（与攻击触发范围一致，原范围过小导致玩家在50-70px触发攻击后打空）
        if (!e.zombieHasHit) {
          var dxP = p.x - e.x;
          var distToFront = dxP * e.zombieFacing;   // 正值表示玩家在身前
          if (distToFront > -10 && distToFront < 70 && p.invincible <= 0 && p.ethereal <= 0) {
            var dmg = Math.max(1, e.atk - p.def);
            p.hp -= dmg;
            p.invincible = 25;
            // 击退 15px（朝击中方向）
            p.x += e.zombieFacing * 15;
            p.hitDir = e.zombieFacing;
            p.hitStun = 18;   // 僵直 18 帧
            p.hitCombo++;
            p.hitComboTimer = 180;
            if (p.hitCombo >= 8) { p.ethereal = 60; p.hitCombo = 0; p.hitComboTimer = 0; }
            e.zombieHasHit = true;
            // 飘字
            stage1State.damageTexts.push({
              x: p.x + p.width/2, y: p.y - 60, vy: -1.5, life: 24,
              text: '-' + dmg, color: '#ff9999', size: 14, weight: 'normal'
            });
            if (p.hp <= 0) { p.hp = 0; stage1State.finished = true; stage1State.result = 'lose'; }
          }
        }
        if (e.zombieTimer <= 0) {
          e.zombieState = 'recover';
          e.zombieTimer = 15;   // 还原 15 帧
        }
      } else if (e.zombieState === 'recover') {
        e.zombieTimer -= dt;
        if (e.zombieTimer <= 0) {
          e.zombieState = 'idle';
          e.attackCooldown = 60 + Math.random() * 60;   // 冷却 1-2 秒
        }
      }
    }

    // v54: 蝙蝠王 BOSS AI（三种攻击：俯冲 / 声波 / 召唤）
    // 状态机：idle → 选择攻击 → 执行攻击 → idle
    // v62: 重写蝙蝠王 BOSS AI（普通攻击=蝙蝠式俯冲撞击，技能=超声波每6秒一次）
// v62: 修复受击卡死 — 移除 && !e.hitFlash，BOSS 受击时仍可行动
if (e.type === 'bat_king') {
      if (!e.bossState) e.bossState = 'idle';
      if (e.bossTimer === undefined) e.bossTimer = 0;
      if (e.sonicCooldown === undefined) e.sonicCooldown = 360;  // v62: 6秒后首次超声波
      if (e.attackCooldown > 0) e.attackCooldown -= dt;
      if (e.sonicCooldown > 0) e.sonicCooldown -= dt;

      var dxKP = p.x - e.x;
      var distKP = Math.abs(dxKP);

      // idle：悬停 + 靠近玩家 + 选择行动
      if (e.bossState === 'idle') {
        e.y = stage1State.groundY - 120 + Math.sin(Date.now() / 300 + e.x * 0.01) * 25;
        // 主动靠近玩家（保持适当距离）
        if (distKP > 200) {
          e.x += Math.sign(dxKP) * e.speed * 1.5 * dt;
        }
        // 优先释放超声波（每6秒一次）
        if (e.sonicCooldown <= 0) {
          e.bossState = 'sonic_windup';
          e.bossTimer = 30;       // 0.5s 预警
          e.sonicDir = Math.sign(dxKP) || 1;
          e.bossHasHit = false;
        }
        // 否则普通攻击（蝙蝠式俯冲，玩家在范围内）
        else if (e.attackCooldown <= 0 && distKP <= 90) {
          e.bossState = 'attack_windup';
          e.bossTimer = 20;       // 前摇 20帧
          e.diveDir = Math.sign(dxKP) || 1;
          e.bossHasHit = false;
        }
      }
      // 普通攻击：前摇 → 俯冲（蝙蝠式撞击）
      else if (e.bossState === 'attack_windup') {
        e.bossTimer -= dt;
        e.y = stage1State.groundY - 120 + Math.sin(Date.now() / 300) * 25;
        if (e.bossTimer <= 0) {
          e.bossState = 'attack_dive';
          e.bossTimer = 15;       // 俯冲 15帧
          e.bossHasHit = false;
        }
      } else if (e.bossState === 'attack_dive') {
        e.bossTimer -= dt;
        // 俯冲：向前 + 下冲 + 回拉（与普通蝙蝠一致）
        e.x += e.diveDir * 7 * dt;
        var diveProgress = 1 - e.bossTimer / 15;
        var hoverYK = stage1State.groundY - 120;
        var targetYK = stage1State.groundY - 30;
        if (diveProgress < 0.6) {
          var downP = diveProgress / 0.6;
          e.y = hoverYK + (targetYK - hoverYK) * downP;
        } else {
          var upP = (diveProgress - 0.6) / 0.4;
          e.y = targetYK + (hoverYK - targetYK) * upP;
        }
        // 命中判定（仅一次）：范围 70px
        if (!e.bossHasHit) {
          var ndx = p.x - e.x;
          var ndist = Math.abs(ndx);
          if (ndist < 70 && p.invincible <= 0 && p.ethereal <= 0) {
            var dDmg = Math.max(1, e.atk - p.def);
            p.hp -= dDmg;
            p.invincible = 30;
            p.x += e.diveDir * 18;
            p.hitDir = e.diveDir;
            p.hitStun = 22;
            p.hitCombo++;
            p.hitComboTimer = 180;
            if (p.hitCombo >= 8) { p.ethereal = 60; p.hitCombo = 0; p.hitComboTimer = 0; }
            e.bossHasHit = true;
            stage1State.damageTexts.push({
              x: p.x + p.width/2, y: p.y - 60, vy: -1.5, life: 28,
              text: '-' + dDmg, color: '#ff6666', size: 16, weight: 'bold'
            });
            if (p.hp <= 0) { p.hp = 0; stage1State.finished = true; stage1State.result = 'lose'; }
          }
        }
        if (e.bossTimer <= 0) {
          e.bossState = 'idle';
          e.attackCooldown = 90 + Math.random() * 60;   // 1.5-2.5秒冷却
        }
      }
      // 超声波技能：预警 → 释放扇形声波（每6秒一次）
      else if (e.bossState === 'sonic_windup') {
        e.bossTimer -= dt;
        e.y = stage1State.groundY - 120 + Math.sin(Date.now() / 300) * 25;
        if (e.bossTimer <= 0) {
          e.bossState = 'sonic_attack';
          e.bossTimer = 15;
          e.bossHasHit = false;
        }
      } else if (e.bossState === 'sonic_attack') {
        e.bossTimer -= dt;
        e.y = stage1State.groundY - 120 + Math.sin(Date.now() / 300) * 25;
        // 扇形声波命中判定（前方 500px 内，垂直 100px 内）
        if (!e.bossHasHit) {
          var sdx = p.x - e.x;
          var sFront = sdx * e.sonicDir;
          var sdy = (p.y - p.height/2) - (e.y - e.h/2);
          if (sFront > 0 && sFront < 500 && Math.abs(sdy) < 100 && p.invincible <= 0 && p.ethereal <= 0) {
            var sDmg = Math.max(1, Math.floor(e.atk * 0.7) - p.def);
            p.hp -= sDmg;
            p.invincible = 30;
            p.x += e.sonicDir * 12;
            p.hitDir = e.sonicDir;
            p.hitStun = 20;
            p.hitCombo++;
            p.hitComboTimer = 180;
            if (p.hitCombo >= 8) { p.ethereal = 60; p.hitCombo = 0; p.hitComboTimer = 0; }
            e.bossHasHit = true;
            stage1State.damageTexts.push({
              x: p.x + p.width/2, y: p.y - 60, vy: -1.5, life: 28,
              text: '-' + sDmg, color: '#aa66ff', size: 16, weight: 'bold'
            });
            if (p.hp <= 0) { p.hp = 0; stage1State.finished = true; stage1State.result = 'lose'; }
          }
        }
        if (e.bossTimer <= 0) {
          e.bossState = 'idle';
          e.sonicCooldown = 360;   // v62: 6秒冷却
        }
      }
    }

    // v63: 第三关小怪 AI — 雷霆鸟（飞行突袭 / 电光俯冲）
    if (e.type === 'thunder_bird' && !e.hitFlash) {
      // v64: 雷霆鸟重做 — 盘旋高空，蓄力后向玩家直线发射"雷霆箭"，不再模仿蝙蝠俯冲
      if (e.birdState === undefined) e.birdState = 'hover';
      if (e.attackCooldown > 0) e.attackCooldown -= dt;
      var thdx = p.x - e.x;
      var thdst = Math.abs(thdx);
      // 盘旋：保持高空中等高度，水平缓慢靠近玩家（不俯冲）
      e.y = stage1State.groundY - 100 + Math.sin(Date.now() / 260 + e.x * 0.01) * 16;
      if (e.birdState === 'hover') {
        if (thdst > 60) e.x += Math.sign(thdx) * e.speed * 0.9 * dt;
        if (e.attackCooldown <= 0 && thdst <= 130) {
          e.birdState = 'charge'; e.birdTimer = 18; e.birdHasHit = false;
        }
      } else if (e.birdState === 'charge') {
        e.birdTimer -= dt;
        if (e.birdTimer <= 0) {
          e.birdState = 'cooldown'; e.attackCooldown = 84 + Math.random() * 60;
          // 发射"雷霆箭"（直线高速投射物，指向玩家）
          var bang = Math.atan2((p.y - 24) - (e.y - e.h / 2), thdx);
          stage1State.stormShots.push({
            x: e.x + e.w / 2, y: e.y - e.h / 2,
            vx: Math.cos(bang) * 7.2, vy: Math.sin(bang) * 7.2,
            r: 6, dmg: e.atk, kind: 'bolt', from: 'bird', life: 140
          });
        }
      } else if (e.birdState === 'cooldown') {
        if (e.attackCooldown <= 0) e.birdState = 'hover';
      }
    }

    // v63: 第三关小怪 AI — 风暴元素（浮空雷暴冲击波）
    if (e.type === 'storm_element' && !e.hitFlash) {
      if (!e.elementState) e.elementState = 'idle';
      if (e.attackCooldown > 0) e.attackCooldown -= dt;
      e.y = stage1State.groundY - 12 + Math.sin(Date.now() / 250 + e.x * 0.02) * 6;
      if (e.elementState === 'idle') {
        var sdx = p.x - e.x;
        var sdist = Math.abs(sdx);
        if (e.attackCooldown <= 0 && sdist <= 80) {
          e.elementState = 'nova_windup'; e.elementTimer = 22; e.elementHasHit = false;
        }
      } else if (e.elementState === 'nova_windup') {
        e.elementTimer -= dt;
        if (e.elementTimer <= 0) { e.elementState = 'nova_attack'; e.elementTimer = 14; e.elementHasHit = false; }
      } else if (e.elementState === 'nova_attack') {
        e.elementTimer -= dt;
        if (!e.elementHasHit) {
          var sndx = p.x - e.x;
          var sndist = Math.abs(sndx);
          var sdy = (p.y - p.height/2) - (e.y - e.h);
          if (sndist < 90 && Math.abs(sdy) < 70 && p.invincible <= 0 && p.ethereal <= 0) {
            var sdmg = Math.max(1, e.atk - p.def);
            var sdir = Math.sign(sndx || 1);
            p.hp -= sdmg; p.invincible = 25; p.x += sdir * 14; p.hitDir = sdir; p.hitStun = 18;
            p.hitCombo++; p.hitComboTimer = 180;
            if (p.hitCombo >= 8) { p.ethereal = 60; p.hitCombo = 0; p.hitComboTimer = 0; }
            e.elementHasHit = true;
            stage1State.damageTexts.push({ x: p.x + p.width/2, y: p.y - 60, vy: -1.5, life: 24, text: '-' + sdmg, color: '#c9a6ff', size: 14, weight: 'normal' });
            if (p.hp <= 0) { p.hp = 0; stage1State.finished = true; stage1State.result = 'lose'; }
          }
        }
        if (e.elementTimer <= 0) { e.elementState = 'idle'; e.attackCooldown = 90 + Math.random() * 60; }
      }
    }

    // v65: 第三关 BOSS — 风暴祖巫（巨大、不动、固定部位可打、多阶段）
    if (e.type === 'storm_dragon') {
      if (!e.parts) {
        var pw = e.w, ph = e.h;
        e.parts = [
          { id:'head', name:'雷首',   hp:900,  maxHp:900,  ox:Math.round(pw*0.30), oy:Math.round(ph*0.22), ow:Math.round(pw*0.16), oh:Math.round(ph*0.18), broken:false },
          { id:'armL', name:'左臂',   hp:900,  maxHp:900,  ox:-Math.round(pw*0.16), oy:Math.round(ph*0.40), ow:Math.round(pw*0.30), oh:Math.round(ph*0.30), broken:false },
          { id:'armR', name:'右臂',   hp:900,  maxHp:900,  ox:Math.round(pw*0.86), oy:Math.round(ph*0.40), ow:Math.round(pw*0.30), oh:Math.round(ph*0.30), broken:false },
          { id:'core', name:'核心',   hp:1300, maxHp:1300, ox:Math.round(pw*0.34), oy:Math.round(ph*0.48), ow:Math.round(pw*0.32), oh:Math.round(ph*0.26), broken:false }
        ];
        e.baseX = e.x;
        e.y = stage1State.groundY;   // 站立不动
      }
      // 阶段 = 已击破部位数（v70: 4 部位映射到 3 阶段：0=初始,1-2=暴走,3-4=狂暴）
      var eBrk = 0;
      (e.parts || []).forEach(function(pt){ if (pt.broken) eBrk++; });
      e.phase = eBrk >= 3 ? 2 : (eBrk >= 1 ? 1 : 0);
      var atkMult = e.phase === 2 ? 1.4 : (e.phase === 1 ? 1.2 : 1);
      var effAtk = Math.floor(e.atk * atkMult);
      if (!e.bossState) e.bossState = 'idle';
      if (e.bossTimer === undefined) e.bossTimer = 0;
      if (e.stormCooldown === undefined) e.stormCooldown = 360;
      if (e.attackCooldown > 0) e.attackCooldown -= dt;
      if (e.stormCooldown > 0) e.stormCooldown -= dt;
      // 阶段节奏：阶段越高攻击越频繁
      var cdBase = e.phase === 2 ? 46 : (e.phase === 1 ? 64 : 84);
      var cdRnd = e.phase === 2 ? 34 : (e.phase === 1 ? 46 : 60);
      var stCd  = e.phase === 2 ? 210 : (e.phase === 1 ? 300 : 360);
      var dKDp = p.x - e.x;
      var dKDst = Math.abs(dKDp);
      if (e.bossState === 'idle') {
        // 不动：等玩家靠近后攻击
        if (e.stormCooldown <= 0) {
          e.bossState = 'storm_windup'; e.bossTimer = 40; e.bossHasHit = false; e.stormTargetX = p.x;
        } else if (e.attackCooldown <= 0 && dKDst <= 200) {
          // v70: 删除挥臂，改为雷刺地袭（玩家脚下地刺拔起）与雷暴吐息交替
          if (Math.random() < 0.5) { e.bossState = 'spike_windup'; e.bossTimer = 24; e.bossHasHit = false; e.spikeTargetX = p.x; }
          else { e.bossState = 'breath_windup'; e.bossTimer = 24; e.bossHasHit = false; }
        }
      } else if (e.bossState === 'spike_windup') {
        e.bossTimer -= dt;
        if (e.bossTimer <= 0) { e.bossState = 'spike_attack'; e.bossTimer = 16; e.bossHasHit = false; }
      } else if (e.bossState === 'spike_attack') {
        e.bossTimer -= dt;
        if (!e.bossHasHit) {
          e.bossHasHit = true;
          // 雷刺地袭：玩家脚下 3 根雷刺拔地而起（以预警目标点为中心）
          var barL = getCurrentBarrierLeftX(), barR = getCurrentBarrierX();
          var spXs = [e.spikeTargetX - 70, e.spikeTargetX, e.spikeTargetX + 70];
          for (var si = 0; si < spXs.length; si++) {
            var spX = Math.max(barL + 20, Math.min(barR - 20, spXs[si]));
            var spDx = Math.abs((p.x + p.width / 2) - spX);
            if (spDx < 45 && p.invincible <= 0 && p.ethereal <= 0) {
              var spDmg = Math.max(1, Math.floor(effAtk * 0.8) - p.def);
              var spDir = Math.sign((p.x + p.width / 2) - spX || 1);
              p.hp -= spDmg; p.invincible = 30; p.x += spDir * 12; p.hitDir = spDir; p.hitStun = 20;
              p.hitCombo++; p.hitComboTimer = 180;
              if (p.hitCombo >= 8) { p.ethereal = 60; p.hitCombo = 0; p.hitComboTimer = 0; }
              stage1State.damageTexts.push({ x: p.x + p.width/2, y: p.y - 60, vy: -1.5, life: 28, text: '-' + spDmg, color: '#ffd0a0', size: 16, weight: 'bold' });
              if (p.hp <= 0) { p.hp = 0; stage1State.finished = true; stage1State.result = 'lose'; }
            }
          }
        }
        if (e.bossTimer <= 0) { e.bossState = 'idle'; e.attackCooldown = cdBase + Math.random() * cdRnd; }
      } else if (e.bossState === 'breath_windup') {
        e.bossTimer -= dt;
        if (e.bossTimer <= 0) { e.bossState = 'breath_fire'; e.bossTimer = 10; e.bossHasHit = false; }
      } else if (e.bossState === 'breath_fire') {
        e.bossTimer -= dt;
        if (!e.bossHasHit) {
          e.bossHasHit = true;
          // 雷暴吐息：向玩家方向散射 5 根雷箭
          var ox2 = e.x + e.w*0.5, oy2 = e.y - e.h*0.45;
          var baseAng = Math.atan2((p.y - 24) - oy2, p.x - ox2);
          for (var bi = 0; bi < 5; bi++) {
            var a2 = baseAng + (bi - 2) * 0.16;
            stage1State.stormShots.push({
              x: ox2, y: oy2, vx: Math.cos(a2) * 6.5, vy: Math.sin(a2) * 6.5,
              r: 7, dmg: Math.floor(effAtk * 0.55), kind: 'bolt', from: 'dragon', life: 150
            });
          }
        }
        if (e.bossTimer <= 0) { e.bossState = 'idle'; e.attackCooldown = cdBase + Math.random() * cdRnd; }
      } else if (e.bossState === 'storm_windup') {
        e.bossTimer -= dt;
        if (e.bossTimer <= 0) { e.bossState = 'storm_attack'; e.bossTimer = 16; e.bossHasHit = false; }
      } else if (e.bossState === 'storm_attack') {
        e.bossTimer -= dt;
        if (!e.bossHasHit) {
          // v68: 落雷伤害以预警目标点 stormTargetX 为基准（与脚下警示圈一致，闪避有效）
          var slCenter = p.x + p.width / 2;
          var sldist = Math.abs(slCenter - e.stormTargetX);
          if (sldist < 58 && p.invincible <= 0 && p.ethereal <= 0) {
            var slDmg = Math.max(1, Math.floor(effAtk * 0.7) - p.def);
            var sldir = Math.sign(slCenter - e.stormTargetX || 1);
            p.hp -= slDmg; p.invincible = 30; p.x += sldir * 12; p.hitDir = sldir; p.hitStun = 20;
            p.hitCombo++; p.hitComboTimer = 180;
            if (p.hitCombo >= 8) { p.ethereal = 60; p.hitCombo = 0; p.hitComboTimer = 0; }
            e.bossHasHit = true;
            stage1State.damageTexts.push({ x: p.x + p.width/2, y: p.y - 60, vy: -1.5, life: 28, text: '-' + slDmg, color: '#8ae6ff', size: 16, weight: 'bold' });
            if (p.hp <= 0) { p.hp = 0; stage1State.finished = true; stage1State.result = 'lose'; }
          }
        }
        if (e.bossTimer <= 0) { e.bossState = 'idle'; e.stormCooldown = stCd; }
      }
    }
  });

  // v64: 第三关投射物更新 + 碰撞（雷霆箭/雷球）
  (stage1State.stormShots || []).forEach(function(s) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
  });
  stage1State.stormShots = (stage1State.stormShots || []).filter(function(s) {
    if (s.life <= 0 || s.x < -80 || s.x > stage1State.stageWidth + 80) return false;
    var pxc = p.x + p.width / 2;
    var dx = Math.abs(s.x - pxc);
    var dy = Math.abs(s.y - (p.y - p.height / 2));
    if (dx < s.r + 16 && dy < s.r + 26 && p.invincible <= 0 && p.ethereal <= 0) {
      var sdmg = Math.max(1, s.dmg - p.def);
      var sdir = Math.sign(s.vx || 1);
      p.hp -= sdmg; p.invincible = 25; p.x += sdir * 10; p.hitDir = sdir; p.hitStun = 18;
      p.hitCombo++; p.hitComboTimer = 180;
      if (p.hitCombo >= 8) { p.ethereal = 60; p.hitCombo = 0; p.hitComboTimer = 0; }
      stage1State.damageTexts.push({ x: p.x + p.width/2, y: p.y - 60, vy: -1.5, life: 24, text: '-' + sdmg, color: s.kind === 'orb' ? '#c9a6ff' : '#8ae6ff', size: 15, weight: 'bold' });
      if (p.hp <= 0) { p.hp = 0; stage1State.finished = true; stage1State.result = 'lose'; }
      return false;
    }
    return true;
  });

  // 摄像机跟随（边界感知：自由时角色居中，接近界限时摄像机锁定让界限处于屏幕右边缘）
  const followCamX = p.x - 480;
  const barrierX2 = getCurrentBarrierX();
  let targetCamX;
  let isCameraLocked = false;
  // v66: BOSS战中摄像机以巨大 BOSS 为中心，保证 BOSS 一直在屏幕中间
  const bossCamTarget = stage1State.enemies.find(function(be) {
    return (be.type === 'boss_slime' || be.type === 'bat_king' || be.type === 'storm_dragon') && be.hp > 0;
  });
  if (bossCamTarget) {
    // v66: BOSS战中摄像机以巨大 BOSS 为中心，保证 BOSS 一直在屏幕中间
    // v69: 移除夹紧逻辑——夹紧会把 BOSS 推到屏幕偏右；直接居中 BOSS，
    //      界限自然落在屏幕右侧（BOSS 右缘+60），既居中又不挡路
    targetCamX = bossCamTarget.x + bossCamTarget.w / 2 - 480;
  } else if (barrierX2 < stage1State.stageWidth) {
    const barrierCamX = barrierX2 - 960;
    if (followCamX >= barrierCamX) {
      // 摄像机被界限锁定
      targetCamX = barrierCamX;
      isCameraLocked = true;
    } else {
      // 自由跟随
      targetCamX = followCamX;
    }
  } else {
    targetCamX = followCamX;
  }
  targetCamX = Math.max(0, Math.min(stage1State.stageWidth - 960, targetCamX));

  // 锁定计时（用于延迟出怪）
  if (isCameraLocked) {
    stage1State.cameraLockedTimer += dt;
  } else {
    stage1State.cameraLockedTimer = 0;
  }

  // 平滑插值（自由时慢回正，锁定时/BOSS战时快速到位）
  if (isCameraLocked || bossCamTarget) {
    // 锁定时/BOSS战快速到位（0.25 速率，约 4 帧到位）
    stage1State.camera.x += (targetCamX - stage1State.camera.x) * 0.25;
  } else {
    // 自由时缓慢回正（0.05 速率，约 20 帧到位，更舒适）
    stage1State.camera.x += (targetCamX - stage1State.camera.x) * 0.05;
  }
}

// ============ v20 角色绘制（带骨骼动画） ============
function drawStagePlayer(ctx, p, camX) {
  const px = p.x - camX;
  const isWarrior = p.charClass === 'warrior';
  const weaponStyle = getWeaponStyle((p.equipment && p.equipment.weapon) || null);

  // ===== 影子（根据离地高度缩放+变淡） =====
  const heightAbove = stage1State.groundY - p.y;
  const shadowScale = Math.max(0.35, 1 - heightAbove / 220);
  ctx.fillStyle = 'rgba(0,0,0,' + (0.32 * shadowScale) + ')';
  ctx.beginPath();
  ctx.ellipse(px + p.width/2, stage1State.groundY + 2, 22 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // ===== 落地光环特效 =====
  if (p.landEffect > 0) {
    const r = (12 - p.landEffect) * 4;
    const alpha = p.landEffect / 12;
    ctx.strokeStyle = 'rgba(255, 233, 160, ' + alpha + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(px + p.width/2, stage1State.groundY + 1, r, r * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // ===== 尘土粒子（绘制在角色后面） =====
  p.dustParticles.forEach(function(pa) {
    const alpha = pa.life / pa.maxLife;
    ctx.fillStyle = pa.color.replace(/[\d.]+\)$/, (alpha * 0.8).toFixed(2) + ')');
    ctx.beginPath();
    ctx.arc(pa.x - camX, pa.y - pa.size/2, pa.size * alpha, 0, Math.PI * 2);
    ctx.fill();
  });

  // ===== 后空翻残影（半透明旧姿态） =====
  if (p.backflipTrail && p.backflipTrail.length > 0) {
    p.backflipTrail.forEach(function(tr, i) {
      ctx.save();
      const trailAlpha = (i / p.backflipTrail.length) * 0.35;
      ctx.globalAlpha = trailAlpha;
      ctx.translate(tr.x - camX + p.width/2, tr.y);
      if (p.facing === -1) ctx.scale(-1, 1);
      ctx.rotate(tr.rotation * Math.PI / 180);
      drawPlayerBody(ctx, p, isWarrior, weaponStyle, {
        walkPhase: 0, isMoving: false, bodyBob: 0,
        isTuck: true, isAttacking: false, crouchAmount: 1
      });
      ctx.restore();
    });
  }

  // ===== 主体绘制 =====
  ctx.save();
  ctx.translate(px + p.width/2, p.y);   // 原点在角色脚部中心
  if (p.facing === -1) ctx.scale(-1, 1);

  // 跑步前倾（非后空翻时）
  if (!p.isBackflipping && p.onGround) {
    ctx.rotate(p.runLean || 0);
  }
  // 后空翻旋转
  if (p.isBackflipping) {
    ctx.rotate(p.backflipRotation * Math.PI / 180);
  }
  // 空中倾斜（普通跳跃上升时微微仰头，下落时微微低头）
  if (!p.onGround && !p.isBackflipping) {
    ctx.rotate(Math.max(-0.15, Math.min(0.15, p.vy * 0.012)));
  }

  // 透明度（仅虚化时半透明；v41: 受击 invincible 不再闪烁，避免与虚化混淆）
  if (p.ethereal > 0) {
    ctx.globalAlpha = 0.35 + Math.sin(Date.now() / 80) * 0.15;
  }

  // 计算动画参数
  const isMoving = p.onGround && Math.abs(p.vx) > 0.1;
  const breathPhase = (Date.now() / 800) % (Math.PI * 2);
  // 身体浮动：移动时步频驱动，静止时呼吸驱动
  const bodyBob = isMoving
    ? Math.abs(Math.sin(p.walkPhase * 2)) * 2.5
    : Math.sin(breathPhase) * 0.8;
  // 蓄力下蹲（后空翻起跳前 3 帧）
  const crouchAmount = p.crouchTimer > 0 ? Math.min(1, p.crouchTimer / 3) : 0;

  drawPlayerBody(ctx, p, isWarrior, weaponStyle, {
    walkPhase: p.walkPhase,
    isMoving: isMoving,
    bodyBob: bodyBob,
    isTuck: p.isBackflipping,
    isAttacking: p.attackTimer > 0,
    crouchAmount: crouchAmount,
    attackProgress: p.attackTimer > 0 ? (1 - p.attackTimer / 14) : 0,
    isHitStun: (p.hitStun || 0) > 0,  // v41: 受击僵直动作
    isThrusting: (p.thrustTimer || 0) > 0  // v48: 突刺动作
  });

  // 虚化光晕
  if (p.ethereal > 0) {
    ctx.strokeStyle = 'rgba(100, 180, 255, ' + (0.6 + Math.sin(Date.now() / 80) * 0.3) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -p.height/2, p.width * 0.8, p.height * 0.7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

// 角色身体绘制（带骨骼动画）
// opts: {walkPhase, isMoving, bodyBob, isTuck, isAttacking, attackProgress, crouchAmount}
function drawPlayerBody(ctx, p, isWarrior, weaponStyle, opts) {
  const wp = opts.walkPhase || 0;
  const isMoving = opts.isMoving;
  const bodyBob = opts.bodyBob || 0;
  const isTuck = opts.isTuck;
  const isAttacking = opts.isAttacking;
  const attackProgress = opts.attackProgress || 0;
  const crouch = opts.crouchAmount || 0;
  const isHitStun = opts.isHitStun;  // v41: 受击僵直
  const isThrusting = opts.isThrusting;  // v48: 突刺

  // 蓄力下蹲：整体下移 + 略压缩
  const crouchOffset = crouch * 4;
  const squish = 1 - crouch * 0.15;

  // 后空翻蜷缩：腿向后收，身体微微团起
  const tuckLegs = isTuck ? 1 : 0;

  // v43: 僵直动作 — 腿部正常绘制（不动），上身（头+身体+手臂）后仰
  // 应用身体浮动（上下）+ 下蹲压缩
  ctx.save();
  ctx.translate(0, -bodyBob + crouchOffset);
  ctx.scale(1, squish);
  // v48: 突刺期间身体微前倾
  if (isThrusting) {
    ctx.rotate(0.15);
  }

  // ===== 腿（带膝盖弯曲） =====
  ctx.fillStyle = '#3a3a5a';
  if (isTuck) {
    // 后空翻：双腿蜷缩向后
    ctx.save();
    ctx.translate(0, -24);
    ctx.rotate(-0.8);
    // 大腿
    ctx.fillRect(-12, -2, 9, 12);
    // 小腿（弯折）
    ctx.save();
    ctx.translate(-7, 8);
    ctx.rotate(-0.6);
    ctx.fillStyle = '#2a2a4a';
    ctx.fillRect(-4, 0, 8, 12);
    ctx.fillStyle = '#1a1a2a';
    ctx.fillRect(-5, 8, 10, 4);   // 鞋
    ctx.restore();
    ctx.restore();
    // 右腿
    ctx.save();
    ctx.translate(0, -24);
    ctx.rotate(-0.5);
    ctx.fillStyle = '#3a3a5a';
    ctx.fillRect(3, -2, 9, 12);
    ctx.save();
    ctx.translate(8, 8);
    ctx.rotate(-0.4);
    ctx.fillStyle = '#2a2a4a';
    ctx.fillRect(-4, 0, 8, 12);
    ctx.fillStyle = '#1a1a2a';
    ctx.fillRect(-5, 8, 10, 4);
    ctx.restore();
    ctx.restore();
  } else if (isMoving) {
    // 步行：双腿大幅摆动 + 膝盖弯折
    const legSwing = Math.sin(wp) * 12;        // 摆动幅度 12°
    const kneeBend = Math.max(0, Math.sin(wp)) * 25;  // 前腿膝盖弯曲
    const kneeBendBack = Math.max(0, -Math.sin(wp)) * 20;
    // 左腿（前摆时膝盖弯，后摆时伸直）
    ctx.save();
    ctx.translate(-7, -24);
    ctx.rotate(legSwing * Math.PI / 180);
    // 大腿
    ctx.fillStyle = '#3a3a5a';
    ctx.fillRect(-5, 0, 9, 13);
    // 小腿（膝盖弯折）
    ctx.save();
    ctx.translate(-1, 12);
    ctx.rotate(-kneeBend * Math.PI / 180);
    ctx.fillStyle = '#2a2a4a';
    ctx.fillRect(-4, 0, 8, 12);
    // 鞋（带鞋底高光）
    ctx.fillStyle = '#1a1a2a';
    ctx.fillRect(-6, 10, 12, 4);
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(-6, 10, 12, 1);
    ctx.restore();
    ctx.restore();
    // 右腿
    ctx.save();
    ctx.translate(7, -24);
    ctx.rotate(-legSwing * Math.PI / 180);
    ctx.fillStyle = '#3a3a5a';
    ctx.fillRect(-4, 0, 9, 13);
    ctx.save();
    ctx.translate(0, 12);
    ctx.rotate(-kneeBendBack * Math.PI / 180);
    ctx.fillStyle = '#2a2a4a';
    ctx.fillRect(-4, 0, 8, 12);
    ctx.fillStyle = '#1a1a2a';
    ctx.fillRect(-6, 10, 12, 4);
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(-6, 10, 12, 1);
    ctx.restore();
    ctx.restore();
  } else {
    // 待机：双腿并拢（微呼吸）
    const breath = Math.sin(Date.now() / 800) * 0.5;
    ctx.save();
    ctx.translate(0, breath);
    ctx.fillStyle = '#3a3a5a';
    ctx.fillRect(-12, -24, 9, 24);
    ctx.fillRect(3, -24, 9, 24);
    ctx.fillStyle = '#1a1a2a';
    ctx.fillRect(-13, -4, 11, 4);
    ctx.fillRect(2, -4, 11, 4);
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(-13, -4, 11, 1);
    ctx.fillRect(2, -4, 11, 1);
    ctx.restore();
  }

  // v44: 受击僵直 — 上身后仰（腿不动），方向由击退方向决定
  // 击退方向 hitDir：1=往右退（被左边怪物打），-1=往左退（被右边怪物打）
  // 后仰方向：朝击退方向后仰（被左边打→往右退→上身往右后仰）
  if (isHitStun) {
    ctx.save();
    // 缓动曲线：僵直开始时后仰最厉害，逐渐恢复
    const stunProgress = p.hitStun / 18;  // 0=快恢复, 1=刚受击
    const tiltAmount = 0.4 * Math.sin(stunProgress * Math.PI * 0.5);  // 0→最大→0 的缓动
    const hitDir = p.hitDir || 1;  // v45: hitDir=0 时默认往右后仰
    // v47: 视觉后仰方向需与物理击退方向一致。
    // 由于 drawPlayerBody 在 ctx.scale(-1,1) 之后调用（facing=-1 时坐标系翻转），
    // rotate(+) 在翻转坐标系下视觉变成往左倒，所以必须乘以 p.facing 抵消翻转，
    // 让视觉后仰方向与物理击退方向一致（真正与面部朝向无关）。
    const visualDir = hitDir * (p.facing || 1);  // v47: 抵消 facing 翻转
    ctx.translate(0, -24);   // 移到腰部支点
    ctx.rotate(tiltAmount * visualDir);  // 朝击退方向后仰（视觉）
    ctx.translate(0, 24);    // 移回
  }

  // ===== 身体（腿上方 30 高） =====
  ctx.fillStyle = isWarrior ? '#d94a2a' : '#4a6ad9';
  ctx.fillRect(-18, -54, 36, 30);
  // 衣领
  ctx.fillStyle = isWarrior ? '#ff7a5a' : '#7a9aff';
  ctx.fillRect(-18, -54, 36, 5);
  // 腰带
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(-18, -28, 36, 4);
  // 衣服高光（左侧）
  ctx.fillStyle = isWarrior ? 'rgba(255,180,150,0.3)' : 'rgba(150,180,255,0.3)';
  ctx.fillRect(-17, -50, 4, 24);

  // ===== 左手臂（带摆动 + 肘部分段） =====
  ctx.save();
  ctx.translate(-15, -49);
  if (isTuck) {
    // 后空翻：手臂收起
    ctx.rotate(1.2);
    ctx.fillStyle = '#ffd9b0';
    ctx.fillRect(-3, 0, 7, 10);
    ctx.save();
    ctx.translate(0, 10);
    ctx.rotate(0.8);
    ctx.fillRect(-3, 0, 6, 8);
    ctx.restore();
  } else if (isThrusting) {
    // v49: 突刺 — 左手臂自然弯曲护胸
    ctx.rotate(-0.3);  // 微微抬起
    ctx.fillStyle = '#ffd9b0';
    ctx.fillRect(-3, 0, 7, 14);
    ctx.save();
    ctx.translate(0, 14);
    ctx.rotate(0.6);  // 前臂弯曲
    ctx.fillStyle = '#f0c090';
    ctx.fillRect(-3, 0, 6, 8);
    ctx.restore();
  } else if (isAttacking) {
    // 攻击时左手保持
    ctx.fillStyle = '#ffd9b0';
    ctx.fillRect(-9, 0, 7, 20);
  } else if (isMoving) {
    // 步行：手臂前后摆动（与腿反向），肘部弯折
    const armSwing = Math.sin(wp + Math.PI) * 28;    // 摆幅 28°
    const elbowBend = Math.max(0, Math.sin(wp + Math.PI)) * 30;
    ctx.rotate(armSwing * Math.PI / 180);
    // 上臂
    ctx.fillStyle = '#ffd9b0';
    ctx.fillRect(-3, 0, 7, 11);
    // 前臂（肘部弯折）
    ctx.save();
    ctx.translate(0, 11);
    ctx.rotate(elbowBend * Math.PI / 180);
    ctx.fillStyle = '#f0c090';
    ctx.fillRect(-3, 0, 6, 10);
    // 手
    ctx.fillStyle = '#ffd9b0';
    ctx.beginPath();
    ctx.arc(0, 11, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // 待机：手臂微摆（呼吸）
    const breath = Math.sin((Date.now() / 800)) * 3;
    ctx.rotate(breath * Math.PI / 180);
    ctx.fillStyle = '#ffd9b0';
    ctx.fillRect(-3, 0, 7, 20);
    ctx.beginPath();
    ctx.arc(0, 21, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // ===== 头部（Minecraft 风格：方块化、像素化） =====
  const hairColor = isWarrior ? '#5a3a1a' : '#2a2a5a';
  const hairDark = isWarrior ? '#3a2a10' : '#1a1a4a';
  const skinColor = '#f0c090';
  const skinDark = '#c89060';

  // 头部方块（28x28，圆心 0,-68）
  // 头顶头发（上半 14px）
  ctx.fillStyle = hairColor;
  ctx.fillRect(-14, -82, 28, 14);
  // 头发暗边（左右各 1px 立体感）
  ctx.fillStyle = hairDark;
  ctx.fillRect(-14, -82, 1, 14);
  ctx.fillRect(13, -82, 1, 14);
  // 头发顶部高光像素
  ctx.fillStyle = isWarrior ? '#7a4a2a' : '#3a3a6a';
  ctx.fillRect(-10, -80, 4, 2);
  ctx.fillRect(2, -80, 4, 2);

  // 脸部方块（下半 14px）
  ctx.fillStyle = skinColor;
  ctx.fillRect(-14, -68, 28, 14);
  // 脸部右侧暗边（立体感）
  ctx.fillStyle = skinDark;
  ctx.fillRect(12, -68, 2, 14);
  ctx.fillRect(-14, -56, 28, 2);   // 下颌阴影

  // v24 头部柔和暗边（取代突兀的纯黑 strokeRect）
  // 头顶 1px 暗边（用头发暗色，与发丝融合）
  ctx.fillStyle = hairDark;
  ctx.fillRect(-14, -82, 28, 1);
  // 脸部左侧 1px 暗边（用皮肤暗色，自然立体感）
  ctx.fillStyle = skinDark;
  ctx.fillRect(-14, -68, 1, 14);

  // ===== 眼睛（像素化方块眼） =====
  // 眼白
  ctx.fillStyle = '#fff';
  ctx.fillRect(-9, -64, 5, 3);    // 左眼
  ctx.fillRect(4, -64, 5, 3);     // 右眼
  // 瞳孔（像素方块，颜色随职业）
  ctx.fillStyle = isWarrior ? '#3a2a1a' : '#1a1a4a';
  if (isTuck || isHitStun) {  // v45: 受击僵直也闭眼
    // 闭眼：用黑色横线代替
    ctx.fillStyle = '#000';
    ctx.fillRect(-9, -63, 5, 1);
    ctx.fillRect(4, -63, 5, 1);
  } else if (isAttacking) {
    // 攻击：瞳孔放大
    ctx.fillRect(-8, -64, 3, 3);
    ctx.fillRect(5, -64, 3, 3);
  } else {
    // 平静：瞳孔看向右方
    ctx.fillRect(-6, -64, 2, 3);
    ctx.fillRect(7, -64, 2, 3);
  }
  // v24 移除眼睛描边（眼白+瞳孔对比已足够，避免黑边堆叠突兀）

  // ===== 眉毛（像素化，表情变化） =====
  ctx.fillStyle = hairDark;
  if (isTuck || isHitStun) {  // v45: 受击僵直同步皱眉
    // 皱眉（V 形）
    ctx.fillRect(-9, -66, 5, 1);
    ctx.fillRect(4, -66, 5, 1);
    ctx.fillRect(-1, -66, 2, 1);   // 眉间
  } else if (isAttacking) {
    // 怒目（斜下）
    ctx.fillRect(-9, -66, 5, 1);
    ctx.fillRect(4, -66, 5, 1);
    ctx.fillRect(-9, -65, 2, 1);
    ctx.fillRect(8, -65, 2, 1);
  } else {
    // 平静
    ctx.fillRect(-9, -66, 5, 1);
    ctx.fillRect(4, -66, 5, 1);
  }

  // ===== 鼻子（像素化小方块） =====
  ctx.fillStyle = skinDark;
  ctx.fillRect(-1, -60, 2, 3);
  ctx.fillStyle = '#9a6040';
  ctx.fillRect(-1, -58, 2, 1);   // 鼻底阴影

  // v61: 装备头盔外形渲染（蝙蝠王冠显示在头顶）
  var _helmet = (p.equipment && p.equipment.helmet) || null;
  if (_helmet && _helmet.name === '蝙蝠王冠') {
    // 蝙蝠王冠：金色基底 + 红色宝石
    ctx.fillStyle = '#dab020';
    ctx.fillRect(-13, -85, 26, 5);     // 王冠底座
    ctx.fillStyle = '#fadc40';
    ctx.fillRect(-13, -84, 26, 2);     // 高光
    // 王冠尖刺（5个尖）
    ctx.fillStyle = '#dab020';
    ctx.fillRect(-12, -89, 3, 5);
    ctx.fillRect(-6, -90, 3, 6);
    ctx.fillRect(0, -91, 3, 7);
    ctx.fillRect(4, -90, 3, 6);
    ctx.fillRect(9, -89, 3, 5);
    // 中央红色宝石
    ctx.fillStyle = '#e02020';
    ctx.fillRect(-2, -86, 4, 3);
    ctx.fillStyle = '#ff6060';
    ctx.fillRect(-1, -85, 2, 1);       // 宝石高光
  } else if (_helmet && _helmet.name === '铁盔') {
    // 铁盔：银色金属
    ctx.fillStyle = '#8a8a9a';
    ctx.fillRect(-14, -84, 28, 8);
    ctx.fillStyle = '#6a6a7a';
    ctx.fillRect(-14, -84, 28, 2);
    ctx.fillStyle = '#aaaabb';
    ctx.fillRect(-13, -83, 26, 1);     // 高光
  } else if (_helmet && _helmet.name === '皮帽') {
    // 皮帽：棕色
    ctx.fillStyle = '#7a4a2a';
    ctx.fillRect(-14, -83, 28, 5);
    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(-14, -79, 28, 1);
  }

  // ===== 嘴（像素化，表情变化） =====
  if (isTuck) {
    // 紧闭嘴（一字）
    ctx.fillStyle = '#5a2020';
    ctx.fillRect(-4, -56, 8, 1);
  } else if (isAttacking) {
    // 咬牙（露齿）
    ctx.fillStyle = '#5a2020';
    ctx.fillRect(-5, -56, 10, 1);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-4, -56, 8, 1);
    ctx.fillStyle = '#5a2020';
    ctx.fillRect(-5, -55, 1, 1);
    ctx.fillRect(4, -55, 1, 1);
  } else {
    // 微笑（弧形像素）
    ctx.fillStyle = '#5a2020';
    ctx.fillRect(-4, -56, 8, 1);
    ctx.fillRect(-5, -57, 1, 1);
    ctx.fillRect(4, -57, 1, 1);
  }

  // ===== 右手臂 + 剑 =====
  ctx.save();
  ctx.translate(17, -44);

  if (isThrusting) {
    // v49: 平举武器突刺 — 手臂水平前伸，剑水平向前（与攻击姿势同方向）
    ctx.rotate(-0.08);  // 微微上抬，平举感
    // 右手臂（水平前伸，比攻击稍长）
    ctx.fillStyle = '#ffd9b0';
    ctx.fillRect(-4, -3, 20, 7);
    // 手
    ctx.fillStyle = '#ffd9b0';
    ctx.beginPath();
    ctx.arc(16, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    // 剑（水平向前，drawSword 默认水平向右）
    drawSword(ctx, weaponStyle);
  } else if (isAttacking) {
    // 劈砍动画
    const angle = -Math.PI * 2/3 + attackProgress * (Math.PI * 2/3 + Math.PI/6);
    ctx.rotate(angle);
    // 右手臂
    ctx.fillStyle = '#ffd9b0';
    ctx.fillRect(-4, -3, 16, 7);
    // 剑
    drawSword(ctx, weaponStyle);
    // 挥砍残影光弧
    if (attackProgress > 0.2 && attackProgress < 0.8) {
      ctx.strokeStyle = 'rgba(255, 233, 160, 0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 50, -Math.PI/3, Math.PI/4);
      ctx.stroke();
    }
  } else if (isTuck) {
    // 后空翻：剑抱在胸前
    ctx.rotate(-1.0);
    ctx.fillStyle = '#ffd9b0';
    ctx.fillRect(-4, -3, 14, 7);
    drawSword(ctx, weaponStyle, 0.85);
    // 后空翻拖尾光弧（剑尖划出金色弧线）
    ctx.strokeStyle = 'rgba(255, 215, 120, 0.7)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 48, -Math.PI/4, Math.PI/3);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 240, 180, 0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 52, -Math.PI/3, Math.PI/4);
    ctx.stroke();
  } else if (isMoving) {
    // 跑步时剑随手臂摆动
    const armSwing = Math.sin(wp) * 15;
    ctx.rotate(Math.PI / 5 + armSwing * Math.PI / 180 * 0.3);
    ctx.fillStyle = '#ffd9b0';
    ctx.fillRect(-4, -3, 14, 7);
    drawSword(ctx, weaponStyle);
  } else {
    // 待机姿势：剑斜向下
    ctx.rotate(Math.PI / 5);
    ctx.fillStyle = '#ffd9b0';
    ctx.fillRect(-4, -3, 14, 7);
    drawSword(ctx, weaponStyle);
  }
  ctx.restore();

  ctx.restore();   // 结束 bodyBob + crouch 变换

  // v43: 恢复受击僵直上身变换
  if (isHitStun) {
    ctx.restore();
  }
}

// 绘制剑（复用）
function drawSword(ctx, weaponStyle, scale) {
  scale = scale || 1;
  ctx.save();
  ctx.scale(scale, scale);
  // 剑柄
  ctx.fillStyle = weaponStyle.hilt;
  ctx.fillRect(10, -3, 8, 6);
  // 护手
  ctx.fillStyle = weaponStyle.guard;
  ctx.fillRect(16, -6, 4, 12);
  // 剑身
  ctx.fillStyle = weaponStyle.blade;
  ctx.beginPath();
  ctx.moveTo(20, -4);
  ctx.lineTo(46, -2);
  ctx.lineTo(50, 0);
  ctx.lineTo(46, 2);
  ctx.lineTo(20, 4);
  ctx.closePath();
  ctx.fill();
  // 高光
  ctx.fillStyle = weaponStyle.highlight;
  ctx.fillRect(22, -1, 24, 1);
  ctx.restore();
}


// ============ v23 第一关背景美化系统 ============

// 初始化背景元素
function initStageBackground() {
  // v54: 第二关 — 黑暗洞窟背景初始化
  if (stage1State.stageId === 2) {
    initCaveBackground();
    return;
  }
  // v63: 第三关 — 风暴峡谷背景初始化
  if (stage1State.stageId === 3) {
    initStormBackground();
    return;
  }
  // 云朵：8 朵，分布在整个关卡的天空
  stage1State.bgClouds = [];
  for (let i = 0; i < 8; i++) {
    stage1State.bgClouds.push({
      x: Math.random() * stage1State.stageWidth,
      y: 40 + Math.random() * 120,
      scale: 0.7 + Math.random() * 0.8,
      speed: 0.15 + Math.random() * 0.2,
      opacity: 0.7 + Math.random() * 0.3
    });
  }

  // 飞鸟：3 群（每群 3-5 只）
  stage1State.bgBirds = [];
  for (let g = 0; g < 3; g++) {
    const baseX = Math.random() * stage1State.stageWidth;
    const baseY = 80 + Math.random() * 100;
    const count = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      stage1State.bgBirds.push({
        x: baseX + i * 25,
        y: baseY + (i % 2) * 12,
        speed: 0.6 + Math.random() * 0.3,
        wingPhase: Math.random() * Math.PI * 2
      });
    }
  }

  // 远景森林剪影（中景视差）：固定位置数组，用索引存
  stage1State.bgTreeLine = [];
  for (let i = 0; i < 60; i++) {
    stage1State.bgTreeLine.push({
      x: i * 80 + Math.random() * 40,
      h: 60 + Math.random() * 40,
      type: Math.random() < 0.7 ? 'pine' : 'round'
    });
  }

  // 中景大树：15 棵
  stage1State.bgBigTrees = [];
  for (let i = 0; i < 15; i++) {
    stage1State.bgBigTrees.push({
      x: 200 + i * 280 + Math.random() * 80,
      scale: 0.85 + Math.random() * 0.4,
      sway: Math.random() * Math.PI * 2
    });
  }

  // 飘落叶子：15 片
  stage1State.bgLeaves = [];
  for (let i = 0; i < 15; i++) {
    stage1State.bgLeaves.push(createLeaf());
  }

  // 萤火虫：20 只
  stage1State.bgFireflies = [];
  for (let i = 0; i < 20; i++) {
    stage1State.bgFireflies.push({
      x: Math.random() * stage1State.stageWidth,
      y: 200 + Math.random() * 200,
      brightness: Math.random(),
      phase: Math.random() * Math.PI * 2,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.3
    });
  }

  // 地面装饰：30 个（蘑菇/石头/花）
  stage1State.bgDecorations = [];
  const decorTypes = ['mushroom', 'rock', 'flower', 'grass_tuft'];
  for (let i = 0; i < 30; i++) {
    stage1State.bgDecorations.push({
      x: 100 + i * 130 + Math.random() * 60,
      type: decorTypes[Math.floor(Math.random() * decorTypes.length)],
      scale: 0.8 + Math.random() * 0.5,
      hueShift: Math.random() * 30 - 15
    });
  }

  stage1State.bgInitialized = true;
  log_bg('背景元素初始化完成');
}

// ============ v54 第二关 — 黑暗洞窟背景系统 ============

// 初始化洞窟背景元素（火炬/钟乳石/石笋/水晶/水洼）
function initCaveBackground() {
  // 火炬：每隔约 500px 一座，分布在墙壁上
  stage1State.caveTorches = [];
  for (var i = 0; i < Math.floor(stage1State.stageWidth / 500) + 2; i++) {
    stage1State.caveTorches.push({
      x: 200 + i * 500 + Math.random() * 80,
      y: 200 + Math.random() * 40,
      phase: Math.random() * Math.PI * 2
    });
  }

  // 钟乳石（洞顶下垂）：15 根
  stage1State.caveStalactites = [];
  for (var i = 0; i < 20; i++) {
    stage1State.caveStalactites.push({
      x: i * 320 + Math.random() * 100,
      h: 30 + Math.random() * 50,
      w: 12 + Math.random() * 10
    });
  }

  // 石笋（地面突起）：18 根（不会与战斗区域冲突，仅作背景）
  stage1State.caveStalagmites = [];
  for (var i = 0; i < 22; i++) {
    stage1State.caveStalagmites.push({
      x: 100 + i * 280 + Math.random() * 80,
      h: 18 + Math.random() * 28,
      w: 14 + Math.random() * 10
    });
  }

  // 发光水晶：紫色/蓝色，点缀在墙壁上
  stage1State.caveCrystals = [];
  var crystalColors = [
    { core: '#b86eff', glow: 'rgba(184, 110, 255, 0.6)' },
    { core: '#5e9eff', glow: 'rgba(94, 158, 255, 0.6)' },
    { core: '#5effd0', glow: 'rgba(94, 255, 208, 0.5)' }
  ];
  for (var i = 0; i < 18; i++) {
    var c = crystalColors[i % crystalColors.length];
    stage1State.caveCrystals.push({
      x: 150 + i * 340 + Math.random() * 80,
      y: 180 + Math.random() * 180,
      size: 6 + Math.random() * 8,
      phase: Math.random() * Math.PI * 2,
      core: c.core,
      glow: c.glow
    });
  }

  // 水洼：3 处地面水洼
  stage1State.cavePuddles = [];
  for (var i = 0; i < 4; i++) {
    stage1State.cavePuddles.push({
      x: 600 + i * 1500 + Math.random() * 200,
      w: 100 + Math.random() * 80
    });
  }

  // 背景标记已初始化
  stage1State.bgInitialized = true;
  console.log('[v54-cave] 洞窟背景初始化完成');
}

// 绘制黑暗洞窟背景（深色渐变 + 火炬 + 钟乳石 + 石笋 + 水晶 + 水洼 + 岩石地板）
function drawCaveBackground(ctx, W, H, camX, groundLine) {
  // ===== 1. 深色渐变天空（深蓝 → 黑 → 深紫，洞窟氛围） =====
  const sky = ctx.createLinearGradient(0, 0, 0, groundLine);
  sky.addColorStop(0,   '#0a0a1a');    // 顶部深蓝
  sky.addColorStop(0.5, '#000000');    // 中部纯黑
  sky.addColorStop(1,   '#1a0a2a');    // 底部深紫
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, groundLine);

  // ===== 2. 远景洞壁纹理（视差 0.3，深色岩层条纹） =====
  ctx.fillStyle = 'rgba(40, 30, 50, 0.4)';
  for (var i = 0; i < 30; i++) {
    var wallX = (i * 200 - camX * 0.3) % (stage1State.stageWidth + 200);
    if (wallX < -50 || wallX > W + 50) continue;
    ctx.fillRect(wallX, 0, 60, groundLine);
  }

  // ===== 3. 钟乳石（洞顶下垂，视差 0.7） =====
  (stage1State.caveStalactites || []).forEach(function(s) {
    var sx = s.x - camX * 0.7;
    if (sx < -30 || sx > W + 30) return;
    ctx.save();
    ctx.fillStyle = '#3a2a3a';
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx + s.w, 0);
    ctx.lineTo(sx + s.w / 2, s.h);
    ctx.closePath();
    ctx.fill();
    // 高光（左侧）
    ctx.fillStyle = 'rgba(120, 90, 130, 0.4)';
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx + s.w / 2, s.h);
    ctx.lineTo(sx + s.w / 4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  // ===== 4. 墙壁火炬（视差 0.9，橙黄火光带闪烁） =====
  (stage1State.caveTorches || []).forEach(function(t) {
    var sx = t.x - camX * 0.9;
    if (sx < -50 || sx > W + 50) return;
    var flicker = 0.85 + Math.sin(Date.now() / 100 + t.phase) * 0.1 + Math.sin(Date.now() / 37 + t.phase) * 0.05;
    // 火光光晕（径向渐变，大范围照亮墙壁）
    var glowR = 80 * flicker;
    var glowGrad = ctx.createRadialGradient(sx, t.y, 0, sx, t.y, glowR);
    glowGrad.addColorStop(0,   'rgba(255, 180, 80, ' + (0.55 * flicker) + ')');
    glowGrad.addColorStop(0.4, 'rgba(255, 140, 50, ' + (0.25 * flicker) + ')');
    glowGrad.addColorStop(1,   'rgba(255, 120, 40, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(sx - glowR, t.y - glowR, glowR * 2, glowR * 2);
    // 火炬支架（木柄）
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(sx - 2, t.y, 4, 14);
    // 火焰本体（椭圆形，带闪烁）
    var flameH = 14 * flicker;
    var flameW = 7 * flicker;
    ctx.fillStyle = '#ff6020';
    ctx.beginPath();
    ctx.ellipse(sx, t.y - flameH / 2, flameW, flameH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffc040';
    ctx.beginPath();
    ctx.ellipse(sx, t.y - flameH / 2 + 2, flameW * 0.6, flameH * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8c0';
    ctx.beginPath();
    ctx.ellipse(sx, t.y - flameH / 2 + 4, flameW * 0.3, flameH * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // ===== 5. 发光水晶（视差 0.8，紫色/蓝色脉动光晕） =====
  (stage1State.caveCrystals || []).forEach(function(c) {
    var sx = c.x - camX * 0.8;
    if (sx < -30 || sx > W + 30) return;
    var pulse = 0.6 + Math.sin(Date.now() / 500 + c.phase) * 0.4;
    // 外光晕
    var glowR = c.size * 4 * pulse;
    var glowGrad = ctx.createRadialGradient(sx, c.y, 0, sx, c.y, glowR);
    glowGrad.addColorStop(0, c.glow);
    glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(sx - glowR, c.y - glowR, glowR * 2, glowR * 2);
    // 水晶本体（菱形）
    ctx.save();
    ctx.fillStyle = c.core;
    ctx.beginPath();
    ctx.moveTo(sx, c.y - c.size);
    ctx.lineTo(sx + c.size * 0.6, c.y);
    ctx.lineTo(sx, c.y + c.size);
    ctx.lineTo(sx - c.size * 0.6, c.y);
    ctx.closePath();
    ctx.fill();
    // 高光（左上）
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(sx, c.y - c.size);
    ctx.lineTo(sx + c.size * 0.3, c.y - c.size * 0.3);
    ctx.lineTo(sx - c.size * 0.3, c.y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  // ===== 6. 石笋（地面突起，视差 1.0） =====
  (stage1State.caveStalagmites || []).forEach(function(s) {
    var sx = s.x - camX;
    if (sx < -30 || sx > W + 30) return;
    ctx.fillStyle = '#3a2a3a';
    ctx.beginPath();
    ctx.moveTo(sx, groundLine);
    ctx.lineTo(sx + s.w, groundLine);
    ctx.lineTo(sx + s.w / 2, groundLine - s.h);
    ctx.closePath();
    ctx.fill();
    // 高光（右侧）
    ctx.fillStyle = 'rgba(120, 90, 130, 0.4)';
    ctx.beginPath();
    ctx.moveTo(sx + s.w, groundLine);
    ctx.lineTo(sx + s.w / 2, groundLine - s.h);
    ctx.lineTo(sx + s.w * 0.75, groundLine);
    ctx.closePath();
    ctx.fill();
  });

  // ===== 7. 水洼（地面，带倒影效果，视差 1.0） =====
  (stage1State.cavePuddles || []).forEach(function(p) {
    var sx = p.x - camX;
    if (sx + p.w < 0 || sx > W) return;
    // 水面渐变（深蓝紫色，带反光）
    var waterGrad = ctx.createLinearGradient(0, groundLine, 0, groundLine + 8);
    waterGrad.addColorStop(0, 'rgba(80, 60, 120, 0.6)');
    waterGrad.addColorStop(0.5, 'rgba(40, 30, 70, 0.7)');
    waterGrad.addColorStop(1, 'rgba(20, 10, 40, 0.8)');
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.ellipse(sx + p.w / 2, groundLine + 4, p.w / 2, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // 水面波纹高光（随时间晃动）
    var shimmer = Math.sin(Date.now() / 600) * 0.3 + 0.5;
    ctx.fillStyle = 'rgba(180, 200, 255, ' + (0.3 * shimmer) + ')';
    ctx.beginPath();
    ctx.ellipse(sx + p.w / 2, groundLine + 2, p.w / 2 * 0.7, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // ===== 8. 洞窟地板（深灰岩石质感） =====
  // 岩石顶部（地板线）
  const rockTopGrad = ctx.createLinearGradient(0, groundLine, 0, groundLine + 12);
  rockTopGrad.addColorStop(0,   '#4a3a4a');
  rockTopGrad.addColorStop(0.5, '#3a2a3a');
  rockTopGrad.addColorStop(1,   '#2a1a2a');
  ctx.fillStyle = rockTopGrad;
  ctx.fillRect(0, groundLine, W, 12);
  // 高光线（地板顶部）
  ctx.fillStyle = 'rgba(120, 90, 130, 0.5)';
  ctx.fillRect(0, groundLine, W, 2);
  // 下方深岩层
  const rockDeepGrad = ctx.createLinearGradient(0, groundLine + 12, 0, H);
  rockDeepGrad.addColorStop(0, '#2a1a2a');
  rockDeepGrad.addColorStop(0.5, '#1a0a1a');
  rockDeepGrad.addColorStop(1, '#0a000a');
  ctx.fillStyle = rockDeepGrad;
  ctx.fillRect(0, groundLine + 12, W, H - groundLine - 12);
  // 岩石纹理（横向裂纹）
  ctx.fillStyle = 'rgba(10, 5, 15, 0.5)';
  for (var i = 0; i < 20; i++) {
    var y = groundLine + 20 + i * 10;
    if (y >= H) break;
    ctx.fillRect(0, y, W, 2);
  }
  // 小石粒（伪随机分布）
  ctx.fillStyle = 'rgba(60, 40, 70, 0.6)';
  for (var i = 0; i < 50; i++) {
    var seedX = (i * 137 + Math.floor(camX * 0.5)) % W;
    var seedY = groundLine + 25 + (i * 53) % (H - groundLine - 30);
    ctx.fillRect(seedX, seedY, 3, 2);
  }
}
function log_bg(msg) { console.log('[v23-bg] ' + msg); }

// 创建一片飘落叶子
function createLeaf() {
  const colors = ['#d9772a', '#e89a3a', '#c85a1a', '#b8451a', '#a8b030'];
  return {
    x: Math.random() * stage1State.stageWidth,
    y: -20 - Math.random() * 100,
    vx: -0.3 + Math.random() * 0.6,
    vy: 0.4 + Math.random() * 0.5,
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.08,
    size: 6 + Math.random() * 6,
    color: colors[Math.floor(Math.random() * colors.length)],
    swayPhase: Math.random() * Math.PI * 2
  };
}

// 更新背景元素
function updateStageBackground(dt) {
  // v54: 第二关背景无需更新（火炬/水晶动画通过 Date.now() 直接计算）
  if (stage1State.stageId === 2) return;
  const camX = stage1State.camera.x;

  // 云朵漂移
  stage1State.bgClouds.forEach(function(c) {
    c.x += c.speed * dt;
    if (c.x > stage1State.stageWidth + 200) c.x = -200;
  });

  // 飞鸟飞行
  stage1State.bgBirds.forEach(function(b) {
    b.x += b.speed * dt;
    b.wingPhase += 0.15 * dt;
    if (b.x > stage1State.stageWidth + 100) {
      b.x = -100;
      b.y = 80 + Math.random() * 100;
    }
  });

  // 飘落叶子
  stage1State.bgLeaves.forEach(function(l) {
    l.swayPhase += 0.05 * dt;
    l.x += (l.vx + Math.sin(l.swayPhase) * 0.5) * dt;
    l.y += l.vy * dt;
    l.rotation += l.rotSpeed * dt;
    // 落地或飞出：重置
    if (l.y > stage1State.groundY || l.x < -50 || l.x > stage1State.stageWidth + 50) {
      const nl = createLeaf();
      l.x = nl.x; l.y = nl.y; l.vx = nl.vx; l.vy = nl.vy;
      l.rotation = nl.rotation; l.rotSpeed = nl.rotSpeed;
      l.size = nl.size; l.color = nl.color; l.swayPhase = nl.swayPhase;
    }
  });

  // 萤火虫游走 + 闪烁
  stage1State.bgFireflies.forEach(function(f) {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.phase += 0.06 * dt;
    f.brightness = 0.4 + Math.sin(f.phase) * 0.5 + 0.1;
    // 边界反弹
    if (f.x < 0 || f.x > stage1State.stageWidth) f.vx = -f.vx;
    if (f.y < 150 || f.y > stage1State.groundY - 20) f.vy = -f.vy;
  });
}

// ====== 背景子元素绘制函数 ======

// 绘制云朵
function drawCloud(ctx, x, y, scale, opacity) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, 18 * scale, 0, Math.PI * 2);
  ctx.arc(x + 20 * scale, y - 6 * scale, 22 * scale, 0, Math.PI * 2);
  ctx.arc(x + 42 * scale, y, 18 * scale, 0, Math.PI * 2);
  ctx.arc(x + 22 * scale, y + 8 * scale, 18 * scale, 0, Math.PI * 2);
  ctx.fill();
  // 底部阴影
  ctx.fillStyle = 'rgba(180, 200, 220, 0.5)';
  ctx.beginPath();
  ctx.ellipse(x + 22 * scale, y + 12 * scale, 32 * scale, 6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 绘制飞鸟（M 形翅膀拍动）
function drawBird(ctx, x, y, wingPhase) {
  const flap = Math.sin(wingPhase) * 6;
  ctx.strokeStyle = '#2a2a3a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 8, y + flap);
  ctx.quadraticCurveTo(x - 4, y - 4 - flap, x, y);
  ctx.quadraticCurveTo(x + 4, y - 4 - flap, x + 8, y + flap);
  ctx.stroke();
}

// 绘制远山（带雪顶）
function drawMountain(ctx, x, baseY, w, h, color, hasSnow) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.lineTo(x + w * 0.5, baseY - h);
  ctx.lineTo(x + w, baseY);
  ctx.closePath();
  ctx.fill();
  if (hasSnow) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.35, baseY - h * 0.7);
    ctx.lineTo(x + w * 0.5, baseY - h);
    ctx.lineTo(x + w * 0.65, baseY - h * 0.7);
    ctx.lineTo(x + w * 0.58, baseY - h * 0.6);
    ctx.lineTo(x + w * 0.5, baseY - h * 0.75);
    ctx.lineTo(x + w * 0.42, baseY - h * 0.6);
    ctx.closePath();
    ctx.fill();
  }
}

// 绘制远景城堡
function drawDistantCastle(ctx, x, baseY, scale) {
  ctx.save();
  ctx.fillStyle = 'rgba(90, 80, 110, 0.75)';
  // 主城墙
  ctx.fillRect(x, baseY - 50 * scale, 100 * scale, 50 * scale);
  // 三个塔楼
  ctx.fillRect(x - 10 * scale, baseY - 80 * scale, 20 * scale, 80 * scale);
  ctx.fillRect(x + 40 * scale, baseY - 95 * scale, 22 * scale, 95 * scale);
  ctx.fillRect(x + 90 * scale, baseY - 80 * scale, 20 * scale, 80 * scale);
  // 塔顶（三角锥）
  ctx.beginPath();
  ctx.moveTo(x - 10 * scale, baseY - 80 * scale);
  ctx.lineTo(x + 0 * scale, baseY - 100 * scale);
  ctx.lineTo(x + 10 * scale, baseY - 80 * scale);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 40 * scale, baseY - 95 * scale);
  ctx.lineTo(x + 51 * scale, baseY - 118 * scale);
  ctx.lineTo(x + 62 * scale, baseY - 95 * scale);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 90 * scale, baseY - 80 * scale);
  ctx.lineTo(x + 100 * scale, baseY - 100 * scale);
  ctx.lineTo(x + 110 * scale, baseY - 80 * scale);
  ctx.fill();
  // 亮黄窗户（点缀）
  ctx.fillStyle = 'rgba(255, 220, 100, 0.9)';
  ctx.fillRect(x + 45 * scale, baseY - 70 * scale, 4 * scale, 6 * scale);
  ctx.fillRect(x + 53 * scale, baseY - 70 * scale, 4 * scale, 6 * scale);
  ctx.fillRect(x + 45 * scale, baseY - 50 * scale, 4 * scale, 6 * scale);
  ctx.fillRect(x + 53 * scale, baseY - 50 * scale, 4 * scale, 6 * scale);
  ctx.restore();
}

// 绘制中景大树
function drawBigTree(ctx, x, baseY, scale, sway) {
  ctx.save();
  const swayX = Math.sin(sway) * 2;
  // 树干
  ctx.fillStyle = '#5a3a20';
  ctx.fillRect(x - 8 * scale, baseY - 80 * scale, 16 * scale, 80 * scale);
  // 树干高光
  ctx.fillStyle = '#7a5a30';
  ctx.fillRect(x - 6 * scale, baseY - 78 * scale, 4 * scale, 76 * scale);
  // 树冠（多层圆形）
  ctx.fillStyle = '#2a5a1a';
  ctx.beginPath();
  ctx.arc(x + swayX, baseY - 95 * scale, 36 * scale, 0, Math.PI * 2);
  ctx.arc(x - 24 * scale + swayX, baseY - 85 * scale, 28 * scale, 0, Math.PI * 2);
  ctx.arc(x + 24 * scale + swayX, baseY - 85 * scale, 28 * scale, 0, Math.PI * 2);
  ctx.fill();
  // 树冠高光
  ctx.fillStyle = '#4a8a2a';
  ctx.beginPath();
  ctx.arc(x - 8 * scale + swayX, baseY - 100 * scale, 18 * scale, 0, Math.PI * 2);
  ctx.arc(x + 12 * scale + swayX, baseY - 95 * scale, 14 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 绘制飘落叶子
function drawLeaf(ctx, x, y, rotation, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, size, size * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  // 叶脉
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-size, 0);
  ctx.lineTo(size, 0);
  ctx.stroke();
  ctx.restore();
}

// 绘制地面装饰
function drawGroundDecoration(ctx, x, baseY, type, scale, hueShift) {
  ctx.save();
  if (type === 'mushroom') {
    // 蘑菇柄
    ctx.fillStyle = '#f0e0c0';
    ctx.fillRect(x - 3 * scale, baseY - 14 * scale, 6 * scale, 14 * scale);
    // 蘑菇盖
    ctx.fillStyle = '#c83838';
    ctx.beginPath();
    ctx.ellipse(x, baseY - 14 * scale, 12 * scale, 9 * scale, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    // 白点
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x - 4 * scale, baseY - 16 * scale, 2 * scale, 0, Math.PI * 2);
    ctx.arc(x + 3 * scale, baseY - 14 * scale, 1.5 * scale, 0, Math.PI * 2);
    ctx.arc(x + 6 * scale, baseY - 18 * scale, 1.5 * scale, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'rock') {
    ctx.fillStyle = '#8a8a8a';
    ctx.beginPath();
    ctx.ellipse(x, baseY - 5 * scale, 12 * scale, 8 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#aaaaaa';
    ctx.beginPath();
    ctx.ellipse(x - 3 * scale, baseY - 7 * scale, 5 * scale, 3 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'flower') {
    // 茎
    ctx.strokeStyle = '#3a7a2a';
    ctx.lineWidth = 1.5 * scale;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x, baseY - 16 * scale);
    ctx.stroke();
    // 花瓣（5 片）
    const hue = 340 + hueShift;
    ctx.fillStyle = 'hsl(' + hue + ', 70%, 60%)';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 5 * scale, baseY - 16 * scale + Math.sin(a) * 5 * scale, 3.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    // 花心
    ctx.fillStyle = '#ffd700';
    ctx.beginPath();
    ctx.arc(x, baseY - 16 * scale, 2.5 * scale, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'grass_tuft') {
    // 草丛
    ctx.strokeStyle = '#3a7a1a';
    ctx.lineWidth = 1.5 * scale;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 3 * scale, baseY);
      ctx.quadraticCurveTo(x + i * 3 * scale + i, baseY - 10 * scale, x + i * 4 * scale, baseY - 12 * scale);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// 绘制完整背景（在 renderStage 开头调用）

// ============ v63 第三关 — 风暴峡谷背景系统 ============

function initStormBackground() {
  // 风暴云：分布在整个关卡天空
  stage1State.stormClouds = [];
  for (var cI = 0; cI < 14; cI++) {
    stage1State.stormClouds.push({
      x: Math.random() * stage1State.stageWidth,
      y: 20 + Math.random() * 90,
      scale: 1.2 + Math.random() * 1.6,
      speed: 0.5 + Math.random() * 0.6,
      dark: Math.random()
    });
  }
  // 雷击位置（随机分布于关卡）
  stage1State.stormBolts = [];
  for (var bI = 0; bI < 12; bI++) {
    stage1State.stormBolts.push({
      x: Math.random() * stage1State.stageWidth,
      phase: Math.random() * Math.PI * 2,
      freq: 0.3 + Math.random() * 0.5
    });
  }
  // 浮空岩石（中景视差）
  stage1State.floatRocks = [];
  for (var rI = 0; rI < 10; rI++) {
    stage1State.floatRocks.push({
      x: Math.random() * stage1State.stageWidth,
      y: 120 + Math.random() * 160,
      scale: 0.5 + Math.random() * 0.8,
      speed: 0.3 + Math.random() * 0.4,
      bob: Math.random() * Math.PI * 2
    });
  }
  // 峡谷岩柱（近景）
  stage1State.canyonPillars = [];
  for (var pI = 0; pI < 20; pI++) {
    stage1State.canyonPillars.push({
      x: pI * 420 + Math.random() * 120,
      h: 120 + Math.random() * 140,
      w: 90 + Math.random() * 60
    });
  }
  // 雨滴（屏幕空间，降低频率）
  stage1State.rainDrops = [];
  for (var rnI = 0; rnI < 55; rnI++) {
    stage1State.rainDrops.push({
      x: Math.random() * 960,
      y: Math.random() * 540,
      vy: 8 + Math.random() * 5,
      len: 10 + Math.random() * 8,
      delay: 0
    });
  }
  // 发光晶石（中景，视差 0.45）
  stage1State.stormCrystals = [];
  for (var cxI = 0; cxI < 16; cxI++) {
    stage1State.stormCrystals.push({
      x: Math.random() * stage1State.stageWidth,
      y: 120 + Math.random() * 120,
      size: 6 + Math.random() * 9,
      phase: Math.random() * Math.PI * 2,
      hue: Math.random() > 0.5 ? 'teal' : 'purple'
    });
  }
  // 浮空平台（中景，视差 0.5）
  stage1State.stormPlatforms = [];
  for (var pfI = 0; pfI < 9; pfI++) {
    stage1State.stormPlatforms.push({
      x: pfI * 900 + Math.random() * 200,
      y: 150 + Math.random() * 120,
      w: 90 + Math.random() * 60,
      bob: Math.random() * Math.PI * 2
    });
  }
  // 地面雾气（视差 1.0）
  stage1State.stormMist = [];
  for (var mstI = 0; mstI < 12; mstI++) {
    stage1State.stormMist.push({
      x: Math.random() * stage1State.stageWidth,
      r: 80 + Math.random() * 90,
      speed: 0.4 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2
    });
  }
  // 漂浮萤火（视差 0.85）
  stage1State.stormFireflies = [];
  for (var ffI = 0; ffI < 18; ffI++) {
    stage1State.stormFireflies.push({
      x: Math.random() * stage1State.stageWidth,
      y: 60 + Math.random() * 300,
      phase: Math.random() * Math.PI * 2,
      speed: 0.4 + Math.random() * 0.6
    });
  }
  // 地面装饰（裂纹/岩石/发光晶石）
  stage1State.stormDecor = [];
  var decorT = ['crack', 'rock', 'crystal'];
  for (var dI = 0; dI < 24; dI++) {
    stage1State.stormDecor.push({
      x: 80 + dI * 160 + Math.random() * 60,
      type: decorT[Math.floor(Math.random() * decorT.length)],
      scale: 0.7 + Math.random() * 0.6
    });
  }
  stage1State.bgInitialized = true;
}

function drawStormBackground(ctx, W, H, camX, groundLine) {
  var t = Date.now() / 1000;
  // ===== 1. 天空（暗青紫渐变 + 闪电闪烁）=====
  var flash = 0;
  for (var fI = 0; fI < (stage1State.stormBolts || []).length; fI++) {
    var sb0 = stage1State.stormBolts[fI];
    var v = Math.sin(t * sb0.freq + sb0.phase);
    if (v > 0.97) flash = Math.max(flash, (v - 0.97) * 20);
  }
  var sky = ctx.createLinearGradient(0, 0, 0, groundLine);
  sky.addColorStop(0, '#1a1a2e');
  sky.addColorStop(0.4, '#2a2540');
  sky.addColorStop(0.75, '#3a2a4a');
  sky.addColorStop(1, '#4a3550');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, groundLine);
  if (flash > 0.05) {
    ctx.fillStyle = 'rgba(220, 240, 255, ' + Math.min(0.5, flash) + ')';
    ctx.fillRect(0, 0, W, groundLine);
  }

  // ===== 2. 风暴云（视差 0.08）=====
  (stage1State.stormClouds || []).forEach(function(sc) {
    var sx = sc.x - camX * 0.08;
    if (sx < -200 || sx > W + 200) return;
    ctx.fillStyle = sc.dark > 0.5 ? '#2a2a3e' : '#3a3a54';
    for (var ci = 0; ci < 4; ci++) {
      var ox = (ci % 2 === 0 ? -1 : 1) * ci * 14;
      ctx.beginPath();
      ctx.arc(sx + ox, sc.y + Math.sin(ci) * 6, 26 * sc.scale, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // ===== 3. 闪电（视差 0.15）=====
  (stage1State.stormBolts || []).forEach(function(bl) {
    var sx = bl.x - camX * 0.15;
    if (sx < -100 || sx > W + 100) return;
    var v = Math.sin(t * bl.freq + bl.phase);
    if (v > 0.9) {
      var boltAlpha = (v - 0.9) * 10;
      ctx.strokeStyle = 'rgba(200, 235, 255, ' + Math.min(0.9, boltAlpha) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      var bx = sx + (Math.sin(bl.phase * 3) * 40);
      ctx.moveTo(bx, 0);
      var segs = 6 + Math.floor(v * 5);
      for (var bi = 1; bi <= segs; bi++) {
        var segY = (groundLine * 0.5) * (bi / segs);
        ctx.lineTo(bx + (Math.random() - 0.5) * 26, segY);
      }
      ctx.stroke();
    }
  });

  // ===== 4. 浮空岩石（视差 0.3）=====
  (stage1State.floatRocks || []).forEach(function(r) {
    var sx = r.x - camX * 0.3;
    if (sx < -100 || sx > W + 100) return;
    var bob = Math.sin(t + r.bob) * 6;
    ctx.fillStyle = '#3a3a4e';
    ctx.beginPath();
    ctx.moveTo(sx - 20 * r.scale, r.y + bob);
    ctx.lineTo(sx - 8 * r.scale, r.y + bob - 14 * r.scale);
    ctx.lineTo(sx + 10 * r.scale, r.y + bob - 10 * r.scale);
    ctx.lineTo(sx + 18 * r.scale, r.y + bob + 4 * r.scale);
    ctx.lineTo(sx + 4 * r.scale, r.y + bob + 10 * r.scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(sx, stage1State.groundY + 2, 20 * r.scale, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // ===== 5. 峡谷岩柱（视差 0.6）=====
  (stage1State.canyonPillars || []).forEach(function(p) {
    var sx = p.x - camX * 0.6;
    if (sx < -150 || sx > W + 150) return;
    ctx.fillStyle = '#2a2440';
    ctx.beginPath();
    ctx.moveTo(sx - p.w/2, groundLine);
    ctx.lineTo(sx - p.w*0.3, groundLine - p.h);
    ctx.lineTo(sx + p.w*0.3, groundLine - p.h * 0.85);
    ctx.lineTo(sx + p.w/2, groundLine);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(150, 180, 220, 0.12)';
    ctx.beginPath();
    ctx.moveTo(sx - p.w/2, groundLine);
    ctx.lineTo(sx - p.w*0.3, groundLine - p.h);
    ctx.lineTo(sx - p.w*0.2, groundLine - p.h * 0.9);
    ctx.lineTo(sx - p.w*0.3, groundLine);
    ctx.closePath();
    ctx.fill();
  });

  // ===== 6. 地面（暗紫岩石 + 裂纹发光）=====
  var grd = ctx.createLinearGradient(0, groundLine, 0, H);
  grd.addColorStop(0, '#3a2a42');
  grd.addColorStop(1, '#241a30');
  ctx.fillStyle = grd;
  ctx.fillRect(0, groundLine, W, H - groundLine);
  ctx.fillStyle = '#5a4a6a';
  ctx.fillRect(0, groundLine, W, 2);
  (stage1State.stormDecor || []).forEach(function(d) {
    var sx = d.x - camX;
    if (sx < -50 || sx > W + 50) return;
    if (d.type === 'crack') {
      ctx.strokeStyle = 'rgba(150, 120, 200, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, groundLine);
      ctx.lineTo(sx + 6 * d.scale, groundLine + 8 * d.scale);
      ctx.lineTo(sx - 4 * d.scale, groundLine + 16 * d.scale);
      ctx.stroke();
    } else if (d.type === 'rock') {
      ctx.fillStyle = '#4a3a56';
      ctx.beginPath();
      ctx.ellipse(sx, groundLine + 4, 8 * d.scale, 5 * d.scale, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      var cPulse = 0.4 + Math.sin(t * 2 + sx) * 0.3;
      ctx.fillStyle = 'rgba(140, 100, 255, ' + cPulse + ')';
      ctx.beginPath();
      ctx.moveTo(sx, groundLine - 8 * d.scale);
      ctx.lineTo(sx + 4 * d.scale, groundLine);
      ctx.lineTo(sx, groundLine + 4 * d.scale);
      ctx.lineTo(sx - 4 * d.scale, groundLine);
      ctx.closePath();
      ctx.fill();
    }
  });

  // ===== 6.5 地平线光晕（替代远处山脉，更简洁空灵）=====
  var horizon = ctx.createLinearGradient(0, groundLine - 70, 0, groundLine);
  horizon.addColorStop(0, 'rgba(110, 90, 190, 0)');
  horizon.addColorStop(0.6, 'rgba(130, 110, 220, 0.14)');
  horizon.addColorStop(1, 'rgba(150, 130, 240, 0.22)');
  ctx.fillStyle = horizon;
  ctx.fillRect(0, groundLine - 70, W, 70);
  ctx.fillStyle = 'rgba(170, 150, 250, 0.12)';
  ctx.fillRect(0, groundLine - 1, W, 1);

  // ===== 6.6 发光晶石（视差 0.45）=====
  (stage1State.stormCrystals || []).forEach(function(cx) {
    var sx = cx.x - camX * 0.45;
    if (sx < -40 || sx > W + 40) return;
    var pulse = 0.6 + Math.sin(t * 2 + cx.phase) * 0.4;
    var glowHex = cx.hue === 'teal' ? '80, 220, 200' : '170, 120, 255';
    var coreHex = cx.hue === 'teal' ? '#50e0c0' : '#a270ff';
    var gr = ctx.createRadialGradient(sx, cx.y, 0, sx, cx.y, cx.size * 5 * pulse);
    gr.addColorStop(0, 'rgba(' + glowHex + ',' + (0.35 * pulse) + ')');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(sx - cx.size * 5, cx.y - cx.size * 5, cx.size * 10, cx.size * 10);
    ctx.fillStyle = coreHex;
    ctx.beginPath();
    ctx.moveTo(sx, cx.y - cx.size);
    ctx.lineTo(sx + cx.size * 0.6, cx.y);
    ctx.lineTo(sx, cx.y + cx.size);
    ctx.lineTo(sx - cx.size * 0.6, cx.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(sx, cx.y - cx.size);
    ctx.lineTo(sx + cx.size * 0.3, cx.y - cx.size * 0.3);
    ctx.lineTo(sx - cx.size * 0.3, cx.y);
    ctx.closePath();
    ctx.fill();
  });

  // ===== 6.7 浮空平台（视差 0.5）=====
  (stage1State.stormPlatforms || []).forEach(function(pf) {
    var sx = pf.x - camX * 0.5;
    if (sx < -120 || sx > W + 120) return;
    var py = pf.y + Math.sin(t + pf.bob) * 4;
    ctx.fillStyle = '#312a48';
    ctx.beginPath();
    ctx.moveTo(sx - pf.w / 2, py);
    ctx.lineTo(sx - pf.w * 0.3, py - 26);
    ctx.lineTo(sx + pf.w * 0.3, py - 26);
    ctx.lineTo(sx + pf.w / 2, py);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3f3a56';
    ctx.fillRect(sx - pf.w / 2, py, pf.w, 8);
    ctx.fillStyle = 'rgba(120, 200, 160, 0.5)';
    for (var gI = 0; gI < 5; gI++) {
      ctx.fillRect(sx - pf.w / 2 + gI * (pf.w / 5) + 3, py - 4, pf.w / 8, 4);
    }
    ctx.strokeStyle = 'rgba(90, 160, 120, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx - pf.w * 0.3, py);
    ctx.quadraticCurveTo(sx - pf.w * 0.3 + 6, py + 22, sx - pf.w * 0.3 + 10, py + 34);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx + pf.w * 0.2, py);
    ctx.quadraticCurveTo(sx + pf.w * 0.2 - 6, py + 20, sx + pf.w * 0.2 - 10, py + 30);
    ctx.stroke();
  });

  // ===== 6.8 地面雾气（视差 1.0）=====
  (stage1State.stormMist || []).forEach(function(ms) {
    var wrap = stage1State.stageWidth;
    var sx = ((ms.x - camX) % wrap + wrap) % wrap;
    var pulse = 0.5 + Math.sin(t * ms.speed + ms.phase) * 0.3;
    var gr = ctx.createRadialGradient(sx, groundLine + 6, 0, sx, groundLine + 6, ms.r);
    gr.addColorStop(0, 'rgba(120, 110, 180, ' + (0.16 * pulse) + ')');
    gr.addColorStop(1, 'rgba(120, 110, 180, 0)');
    ctx.fillStyle = gr;
    ctx.fillRect(sx - ms.r, groundLine + 6 - ms.r, ms.r * 2, ms.r * 2);
  });

  // ===== 6.9 漂浮萤火（视差 0.85）=====
  ctx.fillStyle = 'rgba(255, 240, 180, 0.8)';
  (stage1State.stormFireflies || []).forEach(function(ff) {
    var sx = ff.x - camX * 0.85;
    if (sx < -20 || sx > W + 20) return;
    var sy = ff.y + Math.sin(t * 1.5 + ff.phase) * 12;
    var tw = 0.4 + Math.sin(t * 3 + ff.phase) * 0.4;
    ctx.globalAlpha = Math.max(0, tw);
    ctx.beginPath();
    ctx.arc(sx, sy, 1.6, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  // ===== 7. 雨（屏幕空间叠加，降低频率）=====
  ctx.strokeStyle = 'rgba(180, 210, 255, 0.3)';
  ctx.lineWidth = 1;
  (stage1State.rainDrops || []).forEach(function(rn) {
    if (rn.delay > 0) { rn.delay -= 1; return; }
    rn.y += rn.vy;
    rn.x -= 4;
    if (rn.y > H) { rn.y = -16; rn.x = Math.random() * W; rn.delay = 50 + Math.random() * 90; }
    if (rn.x < -20) rn.x = W + 10;
    ctx.beginPath();
    ctx.moveTo(rn.x, rn.y);
    ctx.lineTo(rn.x - 4, rn.y - rn.len);
    ctx.stroke();
  });
}

function drawStageBackground(ctx, W, H, camX, groundLine) {
  // v54: 第二关 — 黑暗洞窟背景
  if (stage1State.stageId === 2) {
    drawCaveBackground(ctx, W, H, camX, groundLine);
    return;
  }
  // v63: 第三关 — 风暴峡谷背景
  if (stage1State.stageId === 3) {
    drawStormBackground(ctx, W, H, camX, groundLine);
    return;
  }
  // ===== 1. 天空（4 层渐变：深蓝 → 天蓝 → 浅蓝 → 暖黄） =====
  const sky = ctx.createLinearGradient(0, 0, 0, groundLine);
  sky.addColorStop(0, '#3a6ab0');
  sky.addColorStop(0.4, '#6aa8d8');
  sky.addColorStop(0.75, '#a8d4e8');
  sky.addColorStop(1, '#f0d890');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, groundLine);

  // ===== 2. 太阳（带光晕） =====
  const sunX = 720 - camX * 0.05;
  const sunY = 90;
  if (sunX > -100 && sunX < W + 100) {
    // 光晕
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 80);
    sunGrad.addColorStop(0, 'rgba(255, 240, 180, 0.7)');
    sunGrad.addColorStop(0.5, 'rgba(255, 220, 140, 0.25)');
    sunGrad.addColorStop(1, 'rgba(255, 220, 140, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(sunX - 80, sunY - 80, 160, 160);
    // 太阳本体
    ctx.fillStyle = '#fff5c8';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  // ===== 3. 云朵（视差 0.1） =====
  stage1State.bgClouds.forEach(function(c) {
    const sx = c.x - camX * 0.1;
    if (sx < -100 || sx > W + 100) return;
    drawCloud(ctx, sx, c.y, c.scale, c.opacity);
  });

  // ===== 4. 飞鸟（视差 0.15） =====
  stage1State.bgBirds.forEach(function(b) {
    const sx = b.x - camX * 0.15;
    if (sx < -20 || sx > W + 20) return;
    drawBird(ctx, sx, b.y, b.wingPhase);
  });

  // ===== 5. 远山 3 层视差（0.2 / 0.3 / 0.4） =====
  // 第一层（最远，最浅）
  for (let i = 0; i < 15; i++) {
    const mx = (i * 350 - camX * 0.2) % (stage1State.stageWidth + 350);
    if (mx < -300 || mx > W + 300) continue;
    drawMountain(ctx, mx, groundLine, 240, 110, 'rgba(180, 200, 220, 0.55)', false);
  }
  // 第二层（中远）
  for (let i = 0; i < 18; i++) {
    const mx = (i * 280 - camX * 0.3) % (stage1State.stageWidth + 280);
    if (mx < -250 || mx > W + 250) continue;
    drawMountain(ctx, mx, groundLine, 200, 130, 'rgba(130, 160, 195, 0.7)', i % 3 === 0);
  }
  // 第三层（近远）
  for (let i = 0; i < 20; i++) {
    const mx = (i * 220 - camX * 0.4) % (stage1State.stageWidth + 220);
    if (mx < -220 || mx > W + 220) continue;
    drawMountain(ctx, mx, groundLine, 180, 100, 'rgba(95, 125, 160, 0.85)', i % 4 === 0);
  }

  // ===== 6. 远景城堡（视差 0.35） =====
  const castleX = 1800 - camX * 0.35;
  if (castleX > -200 && castleX < W + 200) {
    drawDistantCastle(ctx, castleX, groundLine, 1);
  }

  // ===== 7. 远景森林剪影（视差 0.5） =====
  ctx.fillStyle = 'rgba(48, 78, 48, 0.7)';
  (stage1State.bgTreeLine || []).forEach(function(t) {
    const sx = t.x - camX * 0.5;
    if (sx < -50 || sx > W + 50) return;
    if (t.type === 'pine') {
      ctx.beginPath();
      ctx.moveTo(sx, groundLine);
      ctx.lineTo(sx + 20, groundLine - t.h);
      ctx.lineTo(sx + 40, groundLine);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(sx + 20, groundLine - t.h * 0.5, t.h * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // ===== 8. 中景大树（视差 0.7） =====
  (stage1State.bgBigTrees || []).forEach(function(t) {
    const sx = t.x - camX * 0.7;
    if (sx < -100 || sx > W + 100) return;
    drawBigTree(ctx, sx, groundLine, t.scale, t.sway + Date.now() / 2000);
  });

  // ===== 9. 飘落叶子（视差 0.8） =====
  stage1State.bgLeaves.forEach(function(l) {
    const sx = l.x - camX * 0.8;
    if (sx < -30 || sx > W + 30) return;
    drawLeaf(ctx, sx, l.y, l.rotation, l.size, l.color);
  });

  // ===== 10. 萤火虫（视差 0.9） =====
  stage1State.bgFireflies.forEach(function(f) {
    const sx = f.x - camX * 0.9;
    if (sx < -20 || sx > W + 20) return;
    const alpha = Math.max(0, f.brightness);
    ctx.fillStyle = 'rgba(255, 240, 120, ' + (alpha * 0.9) + ')';
    ctx.beginPath();
    ctx.arc(sx, f.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    // 光晕
    if (alpha > 0.5) {
      ctx.fillStyle = 'rgba(255, 240, 120, ' + ((alpha - 0.5) * 0.4) + ')';
      ctx.beginPath();
      ctx.arc(sx, f.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // ===== 11. 地面装饰（视差 1.0） =====
  stage1State.bgDecorations.forEach(function(d) {
    const sx = d.x - camX;
    if (sx < -30 || sx > W + 30) return;
    drawGroundDecoration(ctx, sx, groundLine, d.type, d.scale, d.hueShift);
  });

  // ===== 12. 地板（草皮 + 泥土 + 纹理 + 草丛） =====
  // 草皮渐变
  const grassGrad = ctx.createLinearGradient(0, groundLine, 0, groundLine + 13);
  grassGrad.addColorStop(0, '#7ac04a');
  grassGrad.addColorStop(0.5, '#5a8a3a');
  grassGrad.addColorStop(1, '#3a6a1a');
  ctx.fillStyle = grassGrad;
  ctx.fillRect(0, groundLine, W, 13);
  // 草皮高光
  ctx.fillStyle = 'rgba(180, 230, 130, 0.5)';
  ctx.fillRect(0, groundLine, W, 2);
  // 泥土渐变
  const dirtGrad = ctx.createLinearGradient(0, groundLine + 13, 0, H);
  dirtGrad.addColorStop(0, '#8a5a3a');
  dirtGrad.addColorStop(0.5, '#6a4a2a');
  dirtGrad.addColorStop(1, '#4a3018');
  ctx.fillStyle = dirtGrad;
  ctx.fillRect(0, groundLine + 13, W, H - groundLine - 13);
  // 泥土纹理（横纹）
  ctx.fillStyle = 'rgba(60, 35, 15, 0.35)';
  for (let i = 0; i < 25; i++) {
    const y = groundLine + 22 + i * 9;
    if (y >= H) break;
    ctx.fillRect(0, y, W, 2);
  }
  // 泥土小石头
  ctx.fillStyle = 'rgba(50, 30, 15, 0.5)';
  for (let i = 0; i < 60; i++) {
    const seedX = (i * 137 + Math.floor(camX * 0.5)) % W;
    const seedY = groundLine + 30 + (i * 53) % (H - groundLine - 40);
    ctx.fillRect(seedX, seedY, 3, 2);
  }
  // 密集草丛（带摆动）
  ctx.strokeStyle = '#2a5a0a';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 200; i++) {
    const baseX = (i * 28 - camX) % (stage1State.stageWidth + 28);
    if (baseX < -10 || baseX > W + 10) continue;
    const sway = Math.sin(Date.now() / 600 + i * 0.3) * 1.5;
    ctx.beginPath();
    ctx.moveTo(baseX, groundLine);
    ctx.quadraticCurveTo(baseX + sway, groundLine - 6, baseX + sway * 2, groundLine - 10);
    ctx.stroke();
    // 第二根草叶
    ctx.beginPath();
    ctx.moveTo(baseX + 4, groundLine);
    ctx.quadraticCurveTo(baseX + 4 + sway * 0.7, groundLine - 5, baseX + 4 + sway * 1.4, groundLine - 8);
    ctx.stroke();
  }
}

// v51: 绘制左下角技能栏（4 个技能框）
function drawSkillBar(ctx, W, H) {
  const slotSize = 52;
  const slotGap = 6;
  const barX = 12;
  const barY = H - slotSize - 12;
  const slots = 4;

  for (let i = 0; i < slots; i++) {
    const sx = barX + i * (slotSize + slotGap);
    const sy = barY;

    // 框背景
    ctx.save();
    ctx.fillStyle = 'rgba(20, 20, 35, 0.75)';
    ctx.fillRect(sx, sy, slotSize, slotSize);
    // 边框
    ctx.strokeStyle = 'rgba(255, 233, 160, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx + 1, sy + 1, slotSize - 2, slotSize - 2);

    const p = stage1State.player;
    const save = state.currentSave;
    const save_p = save && save.players ? save.players[0] : null;

    if (i === 0) {
      // 第 1 框：突刺技能
      const skill = ACTIVE_SKILLS.find(s => s.id === 'thrust');
      const lv = save_p ? getActiveSkillLevel(save_p, 'thrust') : 0;
      const learned = lv > 0;
      const mpCost = learned ? skill.levels[lv - 1].mpCost : 0;
      const mpEnough = p && p.mp >= mpCost;
      const isCasting = p && p.thrustTimer > 0;

      if (learned) {
        // 已学习：绘制突刺图标（剑 + 速度线）
        ctx.save();
        ctx.translate(sx + slotSize / 2, sy + slotSize / 2);

        // 能量光晕（释放中更亮）
        const glowR = isCasting ? 28 : 22;
        const glowGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, glowR);
        if (isCasting) {
          glowGrad.addColorStop(0, 'rgba(255, 220, 100, 0.6)');
          glowGrad.addColorStop(1, 'rgba(255, 220, 100, 0)');
        } else if (!mpEnough) {
          glowGrad.addColorStop(0, 'rgba(100, 100, 100, 0.3)');
          glowGrad.addColorStop(1, 'rgba(100, 100, 100, 0)');
        } else {
          glowGrad.addColorStop(0, 'rgba(255, 200, 80, 0.35)');
          glowGrad.addColorStop(1, 'rgba(255, 200, 80, 0)');
        }
        ctx.fillStyle = glowGrad;
        ctx.fillRect(-glowR, -glowR, glowR * 2, glowR * 2);

        // 速度线（3 条，左侧，表示向前冲刺）
        ctx.strokeStyle = isCasting ? '#ffe9a0' : 'rgba(255, 220, 100, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-18, -8); ctx.lineTo(-10, -8);
        ctx.moveTo(-20, 0);  ctx.lineTo(-9, 0);
        ctx.moveTo(-18, 8);  ctx.lineTo(-10, 8);
        ctx.stroke();

        // 剑（水平向前，简化版）
        const swordColor = mpEnough ? '#e8e8f0' : '#888';
        const hiltColor = mpEnough ? '#8a5a2a' : '#555';
        // 剑柄
        ctx.fillStyle = hiltColor;
        ctx.fillRect(-6, -2, 6, 4);
        // 护手
        ctx.fillStyle = mpEnough ? '#d9a040' : '#777';
        ctx.fillRect(0, -4, 2, 8);
        // 剑身（三角形向右尖）
        ctx.fillStyle = swordColor;
        ctx.beginPath();
        ctx.moveTo(2, -2);
        ctx.lineTo(14, -1);
        ctx.lineTo(17, 0);
        ctx.lineTo(14, 1);
        ctx.lineTo(2, 2);
        ctx.closePath();
        ctx.fill();
        // 剑身高光
        if (mpEnough) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
          ctx.fillRect(4, -1, 10, 1);
        }

        ctx.restore();

        // 等级徽章（右上角）
        ctx.fillStyle = '#d94a2a';
        ctx.beginPath();
        ctx.arc(sx + slotSize - 8, sy + 8, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px Microsoft YaHei';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('L' + lv, sx + slotSize - 8, sy + 8);

        // 按键提示（底部）
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(sx + slotSize - 14, sy + slotSize - 14, 12, 12);
        ctx.fillStyle = '#ffe9a0';
        ctx.font = 'bold 10px Microsoft YaHei';
        ctx.fillText('U', sx + slotSize - 8, sy + slotSize - 8);
        ctx.textBaseline = 'alphabetic';

        // 释放中：覆盖一层流动光效
        if (isCasting) {
          ctx.fillStyle = 'rgba(255, 220, 100, 0.25)';
          ctx.fillRect(sx, sy, slotSize, slotSize);
        }
      } else {
        // 未学习：灰色锁标
        ctx.fillStyle = 'rgba(80, 80, 80, 0.6)';
        ctx.fillRect(sx, sy, slotSize, slotSize);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.font = '22px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🔒', sx + slotSize / 2, sy + slotSize / 2);
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.font = '10px Microsoft YaHei';
        ctx.fillText('突刺', sx + slotSize / 2, sy + slotSize - 6);
      }
    } else {
      // 第 2-4 框：空技能槽
      ctx.strokeStyle = 'rgba(255, 233, 160, 0.25)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(sx + 4, sy + 4, slotSize - 8, slotSize - 8);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.font = '10px Microsoft YaHei';
      ctx.textAlign = 'center';
      ctx.fillText('空', sx + slotSize / 2, sy + slotSize / 2 + 4);
    }

    ctx.restore();
  }
}

function renderStage() {
  const ctx = stage1State.ctx;
  const W = stage1State.canvas.width;
  const H = stage1State.canvas.height;
  const camX = stage1State.camera.x;
  const groundLine = stage1State.groundY;   // 地板顶部 = 角色脚部

  // ===== v23 美化背景（天空/云/鸟/山/城堡/树/叶子/萤火虫/地面装饰/地板） =====
  drawStageBackground(ctx, W, H, camX, groundLine);

  // v68: 移除红虚线界限墙——界限即屏幕左右边缘，不绘制任何引导线

  // 退出光圈（通关后）
  if (stage1State.exitPortal) {
    const portal = stage1State.exitPortal;
    const px = portal.x - camX;
    const py = portal.y;
    const pulse = Math.sin(Date.now() / 200) * 5;
    const r = portal.radius + pulse;

    // 外光晕（径向渐变）
    const gradient = ctx.createRadialGradient(px, py - 5, 0, px, py - 5, r + 30);
    gradient.addColorStop(0, 'rgba(255, 233, 100, 0.5)');
    gradient.addColorStop(0.6, 'rgba(255, 200, 50, 0.25)');
    gradient.addColorStop(1, 'rgba(255, 200, 50, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(px - r - 30, py - r - 30, (r + 30) * 2, (r + 30) * 2);

    // 光圈外环（椭圆，模拟地面投影）
    ctx.strokeStyle = '#ffe9a0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(px, py - 5, r, r * 0.32, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 光圈内环
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(px, py - 5, r - 10, (r - 10) * 0.32, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 中心光柱（向上发光）
    const beamGrad = ctx.createLinearGradient(px, py - 5, px, py - 120);
    beamGrad.addColorStop(0, 'rgba(255, 233, 100, 0.45)');
    beamGrad.addColorStop(1, 'rgba(255, 233, 100, 0)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(px - r * 0.6, py - 120, r * 1.2, 120);

    // 检测玩家是否在光圈内
    const p = stage1State.player;
    const dist = Math.abs(p.x + p.width/2 - portal.x);
    if (dist < portal.radius + 10) {
      // 提示文字
      ctx.fillStyle = '#ffe9a0';
      ctx.font = 'bold 16px Microsoft YaHei';
      ctx.textAlign = 'center';
      ctx.fillText('按 W 退出', px, py - 130);
    }
  }

  // 敌人
  stage1State.enemies.forEach(function(e) {
    if (e.hp <= 0) return;
    const x = e.x - camX;
    if (x < -120 || x > W + 120) return;

    // 怪物 y 是脚部，绘制时 bodyTop = e.y - e.h
    const by = e.y - e.h;
    const isFlashing = e.hitFlash > 0;
    const isEthereal = e.ethereal > 0;
    if (isEthereal) {
      ctx.globalAlpha = 0.35 + Math.sin(Date.now() / 80) * 0.15;
    }

    if (e.type === 'slime') {
      const isWindup = e.attackWindup > 0;
      const isDashing = e.dashing > 0;
      const windupRatio = isWindup ? (1 - e.attackWindup / e.windupTotal) : 0;
      const shake = isWindup ? Math.sin(Date.now() / 30) * 2 * windupRatio : 0;
      // 前摇时身体变红，弹射时变橙黄
      let bodyColor;
      if (isFlashing) bodyColor = '#ffffff';
      else if (isDashing) bodyColor = '#ffaa44';
      else if (isWindup) {
        const r = 255;
        const g = Math.floor(180 - windupRatio * 130);
        const b = Math.floor(80 - windupRatio * 50);
        bodyColor = 'rgb(' + r + ',' + g + ',' + b + ')';
      }
      else bodyColor = '#6acf6a';

      ctx.save();
      // 弹射拖尾
      if (isDashing) {
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = '#ffaa44';
        for (let t = 1; t <= 3; t++) {
          ctx.beginPath();
          ctx.ellipse(x + e.w/2 - e.dashDir * t * 8, by + e.h/2, e.w/2, e.h/2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      ctx.translate(shake, 0);
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.ellipse(x + e.w/2, by + e.h/2, e.w/2, e.h/2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isFlashing ? '#ffffff' : (isWindup ? '#cc3333' : '#3a8a3a');
      ctx.beginPath();
      ctx.ellipse(x + e.w/2, e.y, e.w/2, 5, 0, 0, Math.PI);
      ctx.fill();
      if (!isFlashing) {
        ctx.fillStyle = '#000';
        ctx.fillRect(x + e.w*0.3, by + e.h*0.35, 4, 4);
        ctx.fillRect(x + e.w*0.6, by + e.h*0.35, 4, 4);
      }
      // 前摇时显示警告符号 + 蓄力提示
      if (isWindup) {
        ctx.fillStyle = 'rgba(255, 50, 50, ' + (0.6 + Math.sin(Date.now() / 50) * 0.4) + ')';
        ctx.font = 'bold 20px Microsoft YaHei';
        ctx.textAlign = 'center';
        ctx.fillText('!', x + e.w/2, by - 8);
        // 蓄力进度条
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(x - 4, by - 4, e.w + 8, 4);
        ctx.fillStyle = '#ff4444';
        ctx.fillRect(x - 4, by - 4, (e.w + 8) * windupRatio, 4);
      }
      ctx.restore();
    } else if (e.type === 'bat') {
      ctx.fillStyle = isFlashing ? '#ffffff' : '#5a3a5a';
      ctx.beginPath();
      ctx.arc(x + e.w/2, by + e.h/2, e.w/3, 0, Math.PI * 2);
      ctx.fill();
      if (!isFlashing) {
        const flap = Math.sin(Date.now() / 80) * 12;
        ctx.beginPath();
        ctx.moveTo(x + e.w/2, by + e.h/2);
        ctx.lineTo(x - 6, by + flap);
        ctx.lineTo(x + 2, by + e.h/2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x + e.w/2, by + e.h/2);
        ctx.lineTo(x + e.w + 6, by + flap);
        ctx.lineTo(x + e.w - 2, by + e.h/2);
        ctx.fill();
        ctx.fillStyle = '#ff4444';
        ctx.fillRect(x + e.w*0.4, by + e.h*0.4, 3, 3);
      }
    } else if (e.type === 'boss_slime') {
      // BOSS 预警圈（warning 和 charging 阶段显示）
      if (e.bossState === 'warning' || e.bossState === 'charging') {
        const targetScreenX = e.bossTargetX - stage1State.camera.x;
        const warningY = stage1State.groundY;
        const pulse = 0.5 + Math.sin(Date.now() / 100) * 0.3;
        ctx.strokeStyle = 'rgba(255, 50, 50, ' + pulse + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(targetScreenX, warningY, 60, 12, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 50, 50, ' + (pulse * 0.3) + ')';
        ctx.beginPath();
        ctx.ellipse(targetScreenX, warningY, 60, 12, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // 空中蓄力时的能量光效
      if (e.bossState === 'charging') {
        const chargeProgress = Math.min(1, e.bossTimer / 45);
        ctx.strokeStyle = 'rgba(255, 200, 50, ' + (0.6 + Math.sin(Date.now() / 50) * 0.3) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x + e.w/2, by + e.h/2, e.w/2 + 8 + chargeProgress * 10, 0, Math.PI * 2);
        ctx.stroke();
      }
      // BOSS 大史莱姆主体
      ctx.fillStyle = isFlashing ? '#ffffff' : '#c84a4a';
      ctx.beginPath();
      ctx.ellipse(x + e.w/2, by + e.h/2, e.w/2, e.h/2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isFlashing ? '#ffffff' : '#8a2a2a';
      ctx.beginPath();
      ctx.ellipse(x + e.w/2, e.y, e.w/2, 8, 0, 0, Math.PI);
      ctx.fill();
      if (!isFlashing) {
        // 眼睛
        ctx.fillStyle = '#fff';
        ctx.fillRect(x + e.w*0.22, by + e.h*0.3, 10, 10);
        ctx.fillRect(x + e.w*0.58, by + e.h*0.3, 10, 10);
        ctx.fillStyle = '#000';
        ctx.fillRect(x + e.w*0.25, by + e.h*0.33, 5, 5);
        ctx.fillRect(x + e.w*0.61, by + e.h*0.33, 5, 5);
        // 嘴
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(x + e.w/2, by + e.h*0.6, 8, 0, Math.PI);
        ctx.fill();
      }
    } else if (e.type === 'zombie') {
      // v54: 盔甲僵尸 — 人形 + 铁剑
      var zFace = e.zombieFacing || 1;
      // 状态颜色（前摇=红，劈砍=橙，还原=灰）
      var armorColor = '#7a7a8a';
      if (isFlashing) armorColor = '#ffffff';
      else if (e.zombieState === 'windup') armorColor = '#aa5a5a';
      else if (e.zombieState === 'slashing') armorColor = '#ff8844';
      else if (e.zombieState === 'recover') armorColor = '#5a5a6a';
      ctx.save();
      // 影子（地面阴影）
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(x + e.w/2, e.y + 2, e.w/2, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      // 双腿（深色裤甲）
      ctx.fillStyle = isFlashing ? '#fff' : '#3a3a4a';
      ctx.fillRect(x + e.w*0.2, by + e.h*0.55, e.w*0.22, e.h*0.45);
      ctx.fillRect(x + e.w*0.58, by + e.h*0.55, e.w*0.22, e.h*0.45);
      // 躯干（盔甲胸甲）
      ctx.fillStyle = armorColor;
      ctx.fillRect(x + e.w*0.15, by + e.h*0.25, e.w*0.7, e.h*0.35);
      // 盔甲细节（胸甲分缝线）
      ctx.fillStyle = isFlashing ? '#fff' : 'rgba(40,40,60,0.6)';
      ctx.fillRect(x + e.w*0.48, by + e.h*0.25, 2, e.h*0.35);
      // 肩甲（两侧突起）
      ctx.fillStyle = armorColor;
      ctx.fillRect(x + e.w*0.05, by + e.h*0.28, e.w*0.15, e.h*0.18);
      ctx.fillRect(x + e.w*0.80, by + e.h*0.28, e.w*0.15, e.h*0.18);
      // 头部（铁盔）
      ctx.fillStyle = isFlashing ? '#fff' : '#6a6a7a';
      ctx.fillRect(x + e.w*0.28, by + e.h*0.05, e.w*0.44, e.h*0.25);
      // 铁盔顶饰（横向凸起）
      ctx.fillStyle = isFlashing ? '#fff' : '#4a4a5a';
      ctx.fillRect(x + e.w*0.28, by + e.h*0.10, e.w*0.44, 3);
      // 眼睛（红色发光）
      if (!isFlashing) {
        ctx.fillStyle = '#ff3030';
        ctx.fillRect(x + e.w*0.36, by + e.h*0.16, 4, 4);
        ctx.fillRect(x + e.w*0.58, by + e.h*0.16, 4, 4);
      }
      // 铁剑（手持，根据状态变化角度）
      var swordAngle = 0;
      if (e.zombieState === 'windup') {
        // 举剑过头（向后倾）
        swordAngle = -Math.PI * 0.6 * (1 - e.zombieTimer / 20);
      } else if (e.zombieState === 'slashing') {
        // 下劈（从后向前挥）
        swordAngle = -Math.PI * 0.6 + Math.PI * 0.9 * (1 - e.zombieTimer / 10);
      } else {
        // 待机/还原：剑斜放身侧
        swordAngle = -Math.PI * 0.15;
      }
      ctx.save();
      ctx.translate(x + e.w*0.5 + zFace * e.w*0.35, by + e.h*0.4);
      ctx.rotate(swordAngle * zFace);
      // 剑柄
      ctx.fillStyle = '#5a3a1a';
      ctx.fillRect(-2, -2, 4, 10);
      // 护手
      ctx.fillStyle = '#c0a040';
      ctx.fillRect(-5, -3, 10, 3);
      // 剑身（金属银色）
      ctx.fillStyle = isFlashing ? '#fff' : '#d0d0e0';
      ctx.beginPath();
      ctx.moveTo(-2, -3);
      ctx.lineTo(2, -3);
      ctx.lineTo(1, -22);
      ctx.lineTo(0, -25);
      ctx.lineTo(-1, -22);
      ctx.closePath();
      ctx.fill();
      // 剑身高光
      ctx.fillStyle = isFlashing ? '#fff' : '#ffffff';
      ctx.fillRect(-1, -22, 1, 18);
      ctx.restore();
      // 前摇警告（红色感叹号 + 进度条）
      if (e.zombieState === 'windup') {
        ctx.fillStyle = 'rgba(255, 50, 50, ' + (0.6 + Math.sin(Date.now() / 50) * 0.4) + ')';
        ctx.font = 'bold 20px Microsoft YaHei';
        ctx.textAlign = 'center';
        ctx.fillText('!', x + e.w/2, by - 8);
        var windupRatio2 = 1 - e.zombieTimer / 20;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(x - 4, by - 4, e.w + 8, 4);
        ctx.fillStyle = '#ff4444';
        ctx.fillRect(x - 4, by - 4, (e.w + 8) * windupRatio2, 4);
      }
      ctx.restore();
    } else if (e.type === 'bat_king') {
      // v54: 蝙蝠王 BOSS — 大型蝙蝠 + 王冠
      // 影子（根据高度缩放）
      var hk = stage1State.groundY - e.y;
      var shScale = Math.max(0.4, 1 - hk / 280);
      ctx.fillStyle = 'rgba(0,0,0,' + (0.4 * shScale) + ')';
      ctx.beginPath();
      ctx.ellipse(x + e.w/2, stage1State.groundY + 2, e.w/2 * shScale, 6 * shScale, 0, 0, Math.PI * 2);
      ctx.fill();
      // 攻击状态预警
      if (e.bossState === 'attack_windup') {
        // 俯冲预警：BOSS 闪烁红色 + 警告符号
        var pulse = 0.5 + Math.sin(Date.now() / 60) * 0.5;
        ctx.strokeStyle = 'rgba(255, 50, 50, ' + pulse + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x + e.w/2, by + e.h/2, e.w/2 + 12, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.bossState === 'sonic_windup') {
        // 声波预警：扇形区域
        var sPulse = 0.4 + Math.sin(Date.now() / 60) * 0.4;
        ctx.fillStyle = 'rgba(170, 102, 255, ' + (sPulse * 0.3) + ')';
        ctx.beginPath();
        var sx0 = x + e.w/2;
        var sy0 = by + e.h/2;
        ctx.moveTo(sx0, sy0);
        var dirSign = e.sonicDir || 1;
        // 扇形：前方 500px，张角约 60°
        for (var sa = -30; sa <= 30; sa += 5) {
          var sar = sa * Math.PI / 180;
          ctx.lineTo(sx0 + dirSign * Math.cos(sar) * 500, sy0 + Math.sin(sar) * 500);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(170, 102, 255, ' + sPulse + ')';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (e.bossState === 'sonic_attack') {
        // 声波释放：实心扇形 + 波纹
        ctx.fillStyle = 'rgba(200, 130, 255, 0.5)';
        ctx.beginPath();
        var sx1 = x + e.w/2;
        var sy1 = by + e.h/2;
        ctx.moveTo(sx1, sy1);
        var dirSign2 = e.sonicDir || 1;
        for (var sb = -25; sb <= 25; sb += 4) {
          var sbr = sb * Math.PI / 180;
          ctx.lineTo(sx1 + dirSign2 * Math.cos(sbr) * 500, sy1 + Math.sin(sbr) * 500);
        }
        ctx.closePath();
        ctx.fill();
      }
      // BOSS 主体（大蝙蝠）
      var kingColor = isFlashing ? '#ffffff' : '#3a1a4a';
      if (e.bossState === 'attack_dive') kingColor = isFlashing ? '#ffffff' : '#5a2a6a';
      // 身体（椭圆）
      ctx.fillStyle = kingColor;
      ctx.beginPath();
      ctx.ellipse(x + e.w/2, by + e.h/2, e.w/2, e.h/2, 0, 0, Math.PI * 2);
      ctx.fill();
      // 翅膀（拍动）
      if (!isFlashing) {
        var kflap = Math.sin(Date.now() / 80) * 18;
        ctx.fillStyle = '#2a0a3a';
        // 左翅
        ctx.beginPath();
        ctx.moveTo(x + e.w/2, by + e.h/2);
        ctx.lineTo(x - 14, by + kflap);
        ctx.lineTo(x + 4, by + e.h/2);
        ctx.fill();
        // 右翅
        ctx.beginPath();
        ctx.moveTo(x + e.w/2, by + e.h/2);
        ctx.lineTo(x + e.w + 14, by + kflap);
        ctx.lineTo(x + e.w - 4, by + e.h/2);
        ctx.fill();
      }
      // 王冠（金色，头顶）
      if (!isFlashing) {
        ctx.fillStyle = '#ffd040';
        ctx.beginPath();
        ctx.moveTo(x + e.w*0.3, by + e.h*0.1);
        ctx.lineTo(x + e.w*0.35, by - 6);
        ctx.lineTo(x + e.w*0.42, by + e.h*0.05);
        ctx.lineTo(x + e.w*0.5, by - 10);
        ctx.lineTo(x + e.w*0.58, by + e.h*0.05);
        ctx.lineTo(x + e.w*0.65, by - 6);
        ctx.lineTo(x + e.w*0.7, by + e.h*0.1);
        ctx.closePath();
        ctx.fill();
        // 王冠宝石（红色）
        ctx.fillStyle = '#ff3030';
        ctx.beginPath();
        ctx.arc(x + e.w*0.5, by + e.h*0.02, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      // 眼睛（红色发光，更大）
      if (!isFlashing) {
        ctx.fillStyle = '#ff2020';
        ctx.beginPath();
        ctx.arc(x + e.w*0.38, by + e.h*0.4, 4, 0, Math.PI * 2);
        ctx.arc(x + e.w*0.62, by + e.h*0.4, 4, 0, Math.PI * 2);
        ctx.fill();
        // 眼睛光晕
        ctx.fillStyle = 'rgba(255, 50, 50, 0.4)';
        ctx.beginPath();
        ctx.arc(x + e.w*0.38, by + e.h*0.4, 8, 0, Math.PI * 2);
        ctx.arc(x + e.w*0.62, by + e.h*0.4, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      // 獠牙
      if (!isFlashing) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.moveTo(x + e.w*0.42, by + e.h*0.7);
        ctx.lineTo(x + e.w*0.45, by + e.h*0.85);
        ctx.lineTo(x + e.w*0.48, by + e.h*0.7);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x + e.w*0.52, by + e.h*0.7);
        ctx.lineTo(x + e.w*0.55, by + e.h*0.85);
        ctx.lineTo(x + e.w*0.58, by + e.h*0.7);
        ctx.closePath();
        ctx.fill();
      }
    }
    // v63: 雷霆鸟 — 青色电光飞鸟
    else if (e.type === 'thunder_bird') {
      var thk = stage1State.groundY - e.y;
      var thScale = Math.max(0.4, 1 - thk / 280);
      ctx.fillStyle = 'rgba(0,0,0,' + (0.4 * thScale) + ')';
      ctx.beginPath();
      ctx.ellipse(x + e.w/2, stage1State.groundY + 2, e.w/2 * thScale, 5 * thScale, 0, 0, Math.PI * 2);
      ctx.fill();
      // 盘旋电光拖尾（v64: 不再模仿蝙蝠拍翅俯冲）
      if (e.birdState === 'hover') {
        ctx.strokeStyle = 'rgba(140, 230, 255, 0.4)'; ctx.lineWidth = 2;
        ctx.beginPath();
        for (var trI = 0; trI <= 4; trI++) {
          var trX = x + e.w/2 - trI * 6;
          var trY = by + e.h/2 + Math.sin(Date.now() / 130 + trI) * 5;
          if (trI === 0) ctx.moveTo(trX, trY); else ctx.lineTo(trX, trY);
        }
        ctx.stroke();
      }
      // 蓄力：喙部凝聚闪电
      if (e.birdState === 'charge') {
        var chPulse = 0.5 + Math.sin(Date.now() / 40) * 0.5;
        ctx.strokeStyle = 'rgba(120, 220, 255, ' + chPulse + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x + e.w*0.5, by + e.h*0.42, e.w/2 + 8, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(200, 245, 255, ' + (0.6 + chPulse * 0.4) + ')';
        ctx.beginPath(); ctx.arc(x + e.w*0.98, by + e.h*0.42, 5 + chPulse * 3, 0, Math.PI * 2); ctx.fill();
      }
      // 流线型闪电鸟身体
      var tbGrad = ctx.createLinearGradient(x, by, x, by + e.h);
      if (isFlashing) { tbGrad.addColorStop(0,'#ffffff'); tbGrad.addColorStop(1,'#ffffff'); }
      else { tbGrad.addColorStop(0,'#e8fbff'); tbGrad.addColorStop(0.5,'#7fd8f0'); tbGrad.addColorStop(1,'#2f6a9e'); }
      ctx.fillStyle = tbGrad;
      ctx.beginPath();
      ctx.ellipse(x + e.w/2, by + e.h*0.5, e.w*0.4, e.h*0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!isFlashing) {
        // 后掠翼（滑翔姿态，宽大延伸）
        var glide = Math.sin(Date.now() / 300) * 2;
        ctx.fillStyle = '#4a90c8';
        ctx.beginPath();
        ctx.moveTo(x + e.w*0.35, by + e.h*0.32);
        ctx.lineTo(x - e.w*0.4, by + e.h*0.02 + glide);
        ctx.lineTo(x + e.w*0.05, by + e.h*0.5);
        ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x + e.w*0.65, by + e.h*0.32);
        ctx.lineTo(x + e.w*1.4, by + e.h*0.02 + glide);
        ctx.lineTo(x + e.w*0.95, by + e.h*0.5);
        ctx.closePath(); ctx.fill();
        // 尖喙（朝右）
        ctx.fillStyle = '#ffd040';
        ctx.beginPath();
        ctx.moveTo(x + e.w*0.55, by + e.h*0.4); ctx.lineTo(x + e.w*1.08, by + e.h*0.46); ctx.lineTo(x + e.w*0.55, by + e.h*0.52);
        ctx.closePath(); ctx.fill();
        // 眼
        ctx.fillStyle = '#eaffff';
        ctx.beginPath(); ctx.arc(x + e.w*0.42, by + e.h*0.38, 2.5, 0, Math.PI * 2); ctx.fill();
        // 身体闪电纹
        ctx.strokeStyle = 'rgba(230, 250, 255, 0.5)'; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + e.w*0.5, by + e.h*0.28); ctx.lineTo(x + e.w*0.45, by + e.h*0.5); ctx.lineTo(x + e.w*0.52, by + e.h*0.55); ctx.lineTo(x + e.w*0.48, by + e.h*0.7);
        ctx.stroke();
      }
    }
    // v63: 风暴元素 — 浮空紫色晶石元素
    else if (e.type === 'storm_element') {
      var sek = stage1State.groundY - e.y;
      var seScale = Math.max(0.4, 1 - sek / 200);
      ctx.fillStyle = 'rgba(0,0,0,' + (0.35 * seScale) + ')';
      ctx.beginPath();
      ctx.ellipse(x + e.w/2, stage1State.groundY + 2, e.w/2 * seScale, 5 * seScale, 0, 0, Math.PI * 2);
      ctx.fill();
      var seGlow = ctx.createRadialGradient(x + e.w/2, by + e.h/2, 2, x + e.w/2, by + e.h/2, e.w);
      seGlow.addColorStop(0, 'rgba(170, 120, 255, 0.35)');
      seGlow.addColorStop(1, 'rgba(170, 120, 255, 0)');
      ctx.fillStyle = seGlow;
      ctx.beginPath(); ctx.arc(x + e.w/2, by + e.h/2, e.w, 0, Math.PI * 2); ctx.fill();
      if (e.elementState === 'nova_windup') {
        var sePulse = 0.5 + Math.sin(Date.now() / 50) * 0.5;
        ctx.strokeStyle = 'rgba(200, 140, 255, ' + sePulse + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x + e.w/2, by + e.h/2, e.h/2 + 8, 0, Math.PI * 2); ctx.stroke();
      }
      if (e.elementState === 'nova_attack') {
        var novaR = e.h * 0.9 + (1 - (e.elementTimer || 14) / 14) * 30;
        ctx.strokeStyle = 'rgba(190, 140, 255, 0.7)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x + e.w/2, by + e.h/2, novaR, 0, Math.PI * 2); ctx.stroke();
      }
      var seGrad = ctx.createLinearGradient(x, by, x, by + e.h);
      if (isFlashing) { seGrad.addColorStop(0,'#ffffff'); seGrad.addColorStop(1,'#ffffff'); }
      else { seGrad.addColorStop(0,'#e8d0ff'); seGrad.addColorStop(0.5,'#b06ae0'); seGrad.addColorStop(1,'#6a2a9e'); }
      ctx.fillStyle = seGrad;
      ctx.beginPath();
      ctx.moveTo(x + e.w/2, by); ctx.lineTo(x + e.w, by + e.h/2); ctx.lineTo(x + e.w/2, by + e.h); ctx.lineTo(x, by + e.h/2);
      ctx.closePath(); ctx.fill();
      if (!isFlashing) {
        var corePulse = 0.6 + Math.sin(Date.now() / 120) * 0.4;
        ctx.fillStyle = 'rgba(255,255,255,' + corePulse + ')';
        ctx.beginPath(); ctx.arc(x + e.w/2, by + e.h/2, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(x + e.w*0.35, by + e.h*0.4, 2.5, 0, Math.PI * 2); ctx.arc(x + e.w*0.65, by + e.h*0.4, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    // v65: 第三关 BOSS — 风暴祖巫（巨型石像，精致霸气）
    else if (e.type === 'storm_dragon') {
      var dgK = stage1State.groundY - e.y;
      var dgScale = Math.max(0.4, 1 - dgK / 320);
      // 阴影
      ctx.fillStyle = 'rgba(0,0,0,' + (0.5 * dgScale) + ')';
      ctx.beginPath();
      ctx.ellipse(x + e.w/2, stage1State.groundY + 4, e.w/2 * dgScale, 9 * dgScale, 0, 0, Math.PI * 2);
      ctx.fill();
      var zgPh = e.phase || 0;
      var bodyTop = by + e.h * 0.18;
      // v68: 风暴祖巫前摇 — 身体散发对应攻击色的蓄力电光 + 头顶醒目警示
      //       详细蓄力进度条/名称/倒计时统一绘制在屏幕顶部 HUD（见 renderStage 末尾，避开血条）
      if (e.bossState === 'storm_windup' || e.bossState === 'spike_windup' || e.bossState === 'breath_windup') {
        var wTotal = e.bossState === 'storm_windup' ? 40 : 24;
        var wRatio = Math.max(0, Math.min(1, 1 - e.bossTimer / wTotal));
        var wPulse = 0.5 + Math.sin(Date.now() / 70) * 0.5;
        var wCol = e.bossState === 'storm_windup' ? '140,217,255' : (e.bossState === 'spike_windup' ? '170,255,120' : '201,166,255');
        // 身体外围蓄力光晕（朝 BOSS 中心收紧）
        var haloR = Math.max(30, e.w * 0.62 * (1 - wRatio * 0.35));
        var hg = ctx.createRadialGradient(x + e.w/2, by + e.h*0.4, 10, x + e.w/2, by + e.h*0.4, haloR);
        hg.addColorStop(0, 'rgba(' + wCol + ',0)');
        hg.addColorStop(0.7, 'rgba(' + wCol + ',' + (0.10 + wPulse*0.12) + ')');
        hg.addColorStop(1, 'rgba(' + wCol + ',0)');
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.ellipse(x + e.w/2, by + e.h*0.4, haloR, haloR*0.8, 0, 0, Math.PI*2); ctx.fill();
        // 头顶警示：红色半透明圆牌 + 白色感叹号（弹性缩放）
        var exMarkY = by - 34;
        var exScale = 1 + Math.sin(Date.now()/90)*0.12;
        ctx.fillStyle = 'rgba(150,20,30,' + (0.55 + wPulse*0.35) + ')';
        ctx.beginPath(); ctx.arc(x + e.w/2, exMarkY, 16*exScale, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,120,120,' + (0.5+wPulse*0.5) + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x + e.w/2, exMarkY, 16*exScale, 0, Math.PI*2); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 22px Microsoft YaHei';
        ctx.textAlign = 'center';
        ctx.fillText('!', x + e.w/2, exMarkY + 8);
        ctx.textAlign = 'left';
      }
      var skinHi = zgPh === 2 ? '#ff6a5a' : (zgPh === 1 ? '#b09aff' : '#8ad8ff');
      var skinLo = zgPh === 2 ? '#7a1a2a' : (zgPh === 1 ? '#4a3a8a' : '#2a4a8a');
      // 全身放电（阶段越高越强）
      var zapN = 3 + zgPh * 2;
      for (var zI = 0; zI < zapN; zI++) {
        var zx = x + e.w*(0.15 + Math.random()*0.7);
        var zy = by + e.h*(0.2 + Math.random()*0.6);
        ctx.strokeStyle = 'rgba(140, 230, 255, ' + (0.3 + Math.random()*0.4) + ')';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(zx, zy);
        ctx.lineTo(zx + (Math.random()-0.5)*20, zy - 8 - Math.random()*14);
        ctx.stroke();
      }
      // 巨大石质躯干（半身像）
      var tGrad = ctx.createLinearGradient(x, bodyTop, x, by + e.h*0.55);
      if (isFlashing) { tGrad.addColorStop(0,'#ffffff'); tGrad.addColorStop(1,'#ffffff'); }
      else { tGrad.addColorStop(0, skinHi); tGrad.addColorStop(1, skinLo); }
      ctx.fillStyle = tGrad;
      ctx.beginPath();
      ctx.moveTo(x + e.w*0.12, bodyTop);
      ctx.quadraticCurveTo(x + e.w*0.5, by + e.h*0.02, x + e.w*0.88, bodyTop);
      ctx.lineTo(x + e.w*0.98, by + e.h*0.55);
      ctx.quadraticCurveTo(x + e.w*0.5, by + e.h*0.72, x + e.w*0.02, by + e.h*0.55);
      ctx.closePath();
      ctx.fill();
      if (!isFlashing) {
        // 肩甲
        ctx.fillStyle = zgPh === 2 ? '#5a1a28' : '#2a3a6a';
        ctx.beginPath(); ctx.ellipse(x + e.w*0.13, bodyTop + 6, e.w*0.13, e.h*0.06, 0, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x + e.w*0.87, bodyTop + 6, e.w*0.13, e.h*0.06, 0, 0, Math.PI*2); ctx.fill();
        // 雷纹
        ctx.strokeStyle = 'rgba(200, 235, 255, 0.35)'; ctx.lineWidth = 2;
        for (var ri = 0; ri < 4; ri++) {
          var ry = bodyTop + e.h*(0.28 + ri*0.09);
          ctx.beginPath();
          ctx.moveTo(x + e.w*0.2, ry);
          ctx.lineTo(x + e.w*0.3, ry - 6);
          ctx.lineTo(x + e.w*0.4, ry + 4);
          ctx.lineTo(x + e.w*0.5, ry - 4);
          ctx.lineTo(x + e.w*0.6, ry + 4);
          ctx.lineTo(x + e.w*0.7, ry - 6);
          ctx.lineTo(x + e.w*0.8, ry);
          ctx.stroke();
        }
      }
      // 部位定位
      var armLp = null, armRp = null, headP = null, coreP = null;
      (e.parts || []).forEach(function(pt){ if(pt.id==='armL') armLp=pt; else if(pt.id==='armR') armRp=pt; else if(pt.id==='head') headP=pt; else if(pt.id==='core') coreP=pt; });
      function drawArmFist(pt) {
        var ax = x + pt.ox, ay = by + pt.oy;
        var aw = pt.ow, ah = pt.oh;
        if (pt.broken) {
          ctx.fillStyle = '#3a303a';
          ctx.beginPath(); ctx.ellipse(ax + aw/2, ay + ah*0.5, aw*0.4, ah*0.3, 0, 0, Math.PI*2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,120,120,0.6)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(ax+aw*0.3, ay+ah*0.4); ctx.lineTo(ax+aw*0.6, ay+ah*0.6); ctx.stroke();
          return;
        }
        var ag = ctx.createLinearGradient(ax, ay, ax, ay+ah);
        ag.addColorStop(0, isFlashing ? '#fff' : (zgPh===2?'#b04a4a':'#6a8ab0'));
        ag.addColorStop(1, isFlashing ? '#fff' : (zgPh===2?'#5a1a2a':'#3a4a6a'));
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.moveTo(ax + aw*0.5, ay);
        ctx.quadraticCurveTo(ax + aw*0.05, ay + ah*0.3, ax + aw*0.1, ay + ah*0.7);
        ctx.quadraticCurveTo(ax + aw*0.5, ay + ah*0.95, ax + aw*0.9, ay + ah*0.7);
        ctx.quadraticCurveTo(ax + aw*0.95, ay + ah*0.3, ax + aw*0.5, ay);
        ctx.closePath();
        ctx.fill();
        // 拳
        ctx.fillStyle = isFlashing ? '#fff' : (zgPh===2?'#c05a4a':'#8aa0c0');
        ctx.beginPath(); ctx.ellipse(ax + aw*0.5, ay + ah*0.85, aw*0.28, ah*0.16, 0, 0, Math.PI*2); ctx.fill();
        // 雷光
        if (zgPh >= 1) {
          ctx.fillStyle = 'rgba(140,230,255,' + (0.4+Math.sin(Date.now()/80)*0.3) + ')';
          ctx.beginPath(); ctx.arc(ax + aw*0.5, ay + ah*0.85, aw*0.12, 0, Math.PI*2); ctx.fill();
        }
      }
      if (armLp) drawArmFist(armLp);
      if (armRp) drawArmFist(armRp);
      // 胸口核心
      if (coreP) {
        var cx2 = x + coreP.ox + coreP.ow/2, cy2 = by + coreP.oy + coreP.oh/2;
        if (coreP.broken) {
          ctx.fillStyle = '#2a2830';
          ctx.beginPath(); ctx.arc(cx2, cy2, coreP.ow*0.3, 0, Math.PI*2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,120,120,0.5)'; ctx.lineWidth=2;
          ctx.beginPath(); ctx.moveTo(cx2-8, cy2-8); ctx.lineTo(cx2+8, cy2+8); ctx.moveTo(cx2+8,cy2-8); ctx.lineTo(cx2-8,cy2+8); ctx.stroke();
        } else {
          var cp = 0.5 + Math.sin(Date.now()/90)*0.5;
          var cg = ctx.createRadialGradient(cx2, cy2, 0, cx2, cy2, coreP.ow*0.6);
          cg.addColorStop(0, 'rgba(200,240,255,'+cp+')');
          cg.addColorStop(0.5, 'rgba(120,180,255,'+(0.5+cp*0.3)+')');
          cg.addColorStop(1, 'rgba(60,80,180,0)');
          ctx.fillStyle = cg;
          ctx.beginPath(); ctx.arc(cx2, cy2, coreP.ow*0.6, 0, Math.PI*2); ctx.fill();
          ctx.fillStyle = isFlashing ? '#fff' : '#cfeaff';
          ctx.beginPath(); ctx.arc(cx2, cy2, coreP.ow*0.22, 0, Math.PI*2); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.8)';
          ctx.beginPath(); ctx.arc(cx2 - coreP.ow*0.06, cy2 - coreP.ow*0.06, coreP.ow*0.05, 0, Math.PI*2); ctx.fill();
        }
      }
      // 头部
      if (headP) {
        var hx = x + headP.ox + headP.ow/2, hy = by + headP.oy + headP.oh/2;
        if (headP.broken) {
          ctx.fillStyle = '#3a2a2a';
          ctx.beginPath(); ctx.arc(hx, hy, headP.ow*0.3, 0, Math.PI*2); ctx.fill();
        } else {
          var hg = ctx.createLinearGradient(hx, hy-headP.oh/2, hx, hy+headP.oh/2);
          hg.addColorStop(0, isFlashing ? '#fff' : (zgPh===2?'#c05a5a':'#8ab0d0'));
          hg.addColorStop(1, isFlashing ? '#fff' : (zgPh===2?'#701a2a':'#3a5a8a'));
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.moveTo(hx - headP.ow*0.42, hy + headP.oh*0.1);
          ctx.quadraticCurveTo(hx - headP.ow*0.4, hy - headP.oh*0.4, hx - headP.ow*0.05, hy - headP.oh*0.42);
          ctx.quadraticCurveTo(hx + headP.ow*0.4, hy - headP.oh*0.4, hx + headP.ow*0.42, hy + headP.oh*0.1);
          ctx.quadraticCurveTo(hx + headP.ow*0.2, hy + headP.oh*0.35, hx - headP.ow*0.2, hy + headP.oh*0.35);
          ctx.closePath(); ctx.fill();
          // 恶魔双角
          ctx.fillStyle = zgPh===2 ? '#ffcc66' : '#ffd040';
          ctx.beginPath();
          ctx.moveTo(hx - headP.ow*0.3, hy - headP.oh*0.3);
          ctx.quadraticCurveTo(hx - headP.ow*0.45, hy - headP.oh*0.7, hx - headP.ow*0.2, hy - headP.oh*0.85);
          ctx.quadraticCurveTo(hx - headP.ow*0.15, hy - headP.oh*0.6, hx - headP.ow*0.15, hy - headP.oh*0.35);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(hx + headP.ow*0.3, hy - headP.oh*0.3);
          ctx.quadraticCurveTo(hx + headP.ow*0.45, hy - headP.oh*0.7, hx + headP.ow*0.2, hy - headP.oh*0.85);
          ctx.quadraticCurveTo(hx + headP.ow*0.15, hy - headP.oh*0.6, hx + headP.ow*0.15, hy - headP.oh*0.35);
          ctx.fill();
          // 发光双眼
          var eyeGlow = 0.6 + Math.sin(Date.now()/70)*0.4;
          ctx.fillStyle = 'rgba(255,60,60,'+eyeGlow+')';
          ctx.beginPath(); ctx.arc(hx - headP.ow*0.12, hy + headP.oh*0.02, headP.ow*0.05, 0, Math.PI*2); ctx.fill();
          ctx.beginPath(); ctx.arc(hx + headP.ow*0.12, hy + headP.oh*0.02, headP.ow*0.05, 0, Math.PI*2); ctx.fill();
          ctx.strokeStyle = 'rgba(140,230,255,'+(0.4+eyeGlow*0.3)+')'; ctx.lineWidth=2;
          ctx.beginPath(); ctx.arc(hx - headP.ow*0.12, hy + headP.oh*0.02, headP.ow*0.1, 0, Math.PI*2); ctx.stroke();
          ctx.beginPath(); ctx.arc(hx + headP.ow*0.12, hy + headP.oh*0.02, headP.ow*0.1, 0, Math.PI*2); ctx.stroke();
          // 下巴鬃毛
          ctx.fillStyle = zgPh===2?'#ff8a5a':'#5a86b0';
          ctx.beginPath();
          ctx.moveTo(hx - headP.ow*0.2, hy + headP.oh*0.3);
          ctx.lineTo(hx, hy + headP.oh*0.55);
          ctx.lineTo(hx + headP.ow*0.2, hy + headP.oh*0.3);
          ctx.closePath(); ctx.fill();
        }
      }
      // v70: 移除阶段漂浮文字——阶段状态以 BOSS 顶部 HUD 的 UI 徽章展示
      // v68: 落雷预警 — 目标落点大范围警示圈（预兆阶段清晰可见，玩家可提前躲避）
      if (e.bossState === 'storm_windup' || e.bossState === 'storm_attack') {
        var slPulse = 0.5 + Math.sin(Date.now()/60)*0.5;
        var tgtX3 = e.stormTargetX !== undefined ? e.stormTargetX - camX : x + e.w/2;
        var tgtY3 = stage1State.groundY;
        if (e.bossState === 'storm_windup') {
          // 预警圈：外缘高亮 + 内圈半透明 + 中心聚光（随蓄力进度收缩）
          var wRatioS2 = Math.max(0, Math.min(1, 1 - e.bossTimer / 40));
          var zoneR = 62 - wRatioS2 * 14;
          // 中心聚光柱（从地面向上，越来越亮）
          var colH = 40 + wRatioS2 * 90;
          var cg = ctx.createLinearGradient(tgtX3, tgtY3, tgtX3, tgtY3 - colH);
          cg.addColorStop(0, 'rgba(140,220,255,' + (0.10 + wRatioS2*0.25) + ')');
          cg.addColorStop(1, 'rgba(140,220,255,0)');
          ctx.fillStyle = cg;
          ctx.fillRect(tgtX3 - zoneR*0.5, tgtY3 - colH, zoneR, colH);
          // 地面警示圆
          var zgFill = ctx.createRadialGradient(tgtX3, tgtY3, 2, tgtX3, tgtY3, zoneR);
          zgFill.addColorStop(0, 'rgba(255,80,80,' + (0.25 + slPulse*0.25) + ')');
          zgFill.addColorStop(0.7, 'rgba(255,140,60,' + (0.15 + slPulse*0.15) + ')');
          zgFill.addColorStop(1, 'rgba(255,200,120,0)');
          ctx.fillStyle = zgFill;
          ctx.beginPath(); ctx.arc(tgtX3, tgtY3, zoneR, 0, Math.PI*2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,90,90,' + (0.6 + slPulse*0.4) + ')'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(tgtX3, tgtY3, zoneR, 0, Math.PI*2); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,220,160,' + (0.4 + slPulse*0.3) + ')'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(tgtX3, tgtY3, zoneR*0.6, 0, Math.PI*2); ctx.stroke();
          // 落雷警示图标
          ctx.fillStyle = 'rgba(255,230,180,' + (0.7 + slPulse*0.3) + ')';
          ctx.font = 'bold 22px Microsoft YaHei';
          ctx.textAlign = 'center';
          ctx.fillText('⚡', tgtX3, tgtY3 - zoneR - 4);
          ctx.textAlign = 'left';
        } else {
          // 落雷命中：粗壮闪电 + 爆裂冲击波
          ctx.strokeStyle = '#eaffff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(tgtX3, 0);
          for (var sli=1;sli<=6;sli++){ ctx.lineTo(tgtX3+(Math.random()-0.5)*30, tgtY3*(sli/6)); }
          ctx.stroke();
          ctx.strokeStyle = '#8ae6ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tgtX3, 0);
          for (var sli2=1;sli2<=6;sli2++){ ctx.lineTo(tgtX3-8+(Math.random()-0.5)*24, tgtY3*(sli2/6)); }
          ctx.stroke();
          // 地面爆裂光环
          var hun = Math.max(0, 1 - e.bossTimer / 16);
          ctx.strokeStyle = 'rgba(200,240,255,' + (0.6*hun) + ')'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(tgtX3, tgtY3, 20 + (1-hun)*70, 0, Math.PI*2); ctx.stroke();
        }
      }
      // v70: 雷刺地袭特效——蓄力时地面亮起警示纹，释放时地刺拔起（电光绿）
      if (e.bossState === 'spike_windup' || e.bossState === 'spike_attack') {
        var spGroundY = stage1State.groundY;
        var spCenter = e.spikeTargetX !== undefined ? e.spikeTargetX - camX : x + e.w/2;
        var spXs = [spCenter - 70, spCenter, spCenter + 70];
        var spPulse = 0.5 + Math.sin(Date.now()/55)*0.5;
        if (e.bossState === 'spike_windup') {
          // 蓄力：地面警示纹（电动绿，随蓄力增强、扩大）
          var sRatio = Math.max(0, Math.min(1, 1 - e.bossTimer/24));
          for (var wi = 0; wi < spXs.length; wi++) {
            var spWx = spXs[wi];
            var wMarkR = 14 + sRatio*10;
            // 底部聚光
            var wg = ctx.createRadialGradient(spWx, spGroundY, 2, spWx, spGroundY, wMarkR);
            wg.addColorStop(0, 'rgba(170,255,120,'+(0.25+sRatio*0.3)+')');
            wg.addColorStop(1, 'rgba(120,255,60,0)');
            ctx.fillStyle = wg;
            ctx.beginPath(); ctx.arc(spWx, spGroundY, wMarkR, 0, Math.PI*2); ctx.fill();
            // 外圈 + 内圈
            ctx.strokeStyle = 'rgba(170,255,120,'+(0.5+spPulse*0.4+sRatio*0.2)+')'; ctx.lineWidth=2.5;
            ctx.beginPath(); ctx.arc(spWx, spGroundY, wMarkR, 0, Math.PI*2); ctx.stroke();
            ctx.strokeStyle = 'rgba(230,255,190,'+(0.4+spPulse*0.3)+')'; ctx.lineWidth=1;
            ctx.beginPath(); ctx.arc(spWx, spGroundY, wMarkR*0.55, 0, Math.PI*2); ctx.stroke();
            // 尖刺预兆小三角
            var spTri = 6 + sRatio*8;
            ctx.fillStyle = 'rgba(200,255,140,'+(0.5+sRatio*0.4)+')';
            ctx.beginPath(); ctx.moveTo(spWx, spGroundY); ctx.lineTo(spWx-spTri, spGroundY-spTri*1.6); ctx.lineTo(spWx+spTri, spGroundY-spTri*1.6); ctx.closePath(); ctx.fill();
          }
        } else {
          // 释放：雷刺拔地而起（锯齿电光柱 + 锋刃 + 电花）
          var sProg = Math.max(0, Math.min(1, 1 - e.bossTimer/16));
          var riseH = Math.min(1, sProg*2.2);      // 前段快速拔起
          var spikeH = 70 + riseH*70;
          for (var si2 = 0; si2 < spXs.length; si2++) {
            var spEx = spXs[si2];
            // 底部光晕
            var eg = ctx.createRadialGradient(spEx, spGroundY, 2, spEx, spGroundY, 30);
            eg.addColorStop(0, 'rgba(170,255,120,'+(0.5*riseH)+')');
            eg.addColorStop(1, 'rgba(120,255,60,0)');
            ctx.fillStyle = eg;
            ctx.beginPath(); ctx.arc(spEx, spGroundY, 30, 0, Math.PI*2); ctx.fill();
            // 锯齿电光柱
            ctx.strokeStyle = 'rgba(170,255,120,'+(0.75*riseH)+')'; ctx.lineWidth=4;
            ctx.beginPath(); ctx.moveTo(spEx, spGroundY);
            var spSegs = 5;
            for (var sg=1; sg<=spSegs; sg++){
              var sgy = spGroundY - spikeH*(sg/spSegs);
              ctx.lineTo(spEx + (Math.sin(sg*3)*6), sgy);
            }
            ctx.stroke();
            // 内层亮芯
            ctx.strokeStyle = 'rgba(235,255,200,'+(0.9*riseH)+')'; ctx.lineWidth=1.5;
            ctx.beginPath(); ctx.moveTo(spEx, spGroundY);
            ctx.lineTo(spEx + Math.sin(1)*6, spGroundY - spikeH);
            ctx.stroke();
            // 尖顶闪光 + 电花
            if (riseH > 0.3) {
              ctx.fillStyle = 'rgba(240,255,210,'+(0.8*riseH)+')';
              ctx.beginPath(); ctx.arc(spEx + Math.sin(5)*6, spGroundY - spikeH, 3.5, 0, Math.PI*2); ctx.fill();
              for (var sps=0; sps<3; sps++){
                ctx.strokeStyle = 'rgba(200,255,140,'+(0.4*riseH)+')'; ctx.lineWidth=1;
                ctx.beginPath(); ctx.moveTo(spEx + Math.sin(5)*6, spGroundY - spikeH);
                ctx.lineTo(spEx + Math.sin(5)*6 + (Math.random()-0.5)*16, spGroundY - spikeH - 6 - Math.random()*10); ctx.stroke();
              }
            }
          }
        }
      }
      // 吐息蓄力：口前凝聚
      if (e.bossState === 'breath_windup' || e.bossState === 'breath_fire') {
        var bPulse = 0.5+Math.sin(Date.now()/45)*0.5;
        ctx.strokeStyle='rgba(200,160,255,'+bPulse+')'; ctx.lineWidth=3;
        ctx.beginPath(); ctx.arc(x+e.w*0.5, by+e.h*0.45, 12+bPulse*6, 0, Math.PI*2); ctx.stroke();
        ctx.fillStyle='rgba(220,190,255,'+(0.5+bPulse*0.4)+')';
        ctx.beginPath(); ctx.arc(x+e.w*0.5, by+e.h*0.45, 8+bPulse*4, 0, Math.PI*2); ctx.fill();
      }
    }

    // HP 条（v41: BOSS 不画小血条，改在屏幕顶部画大血条）
    // v54: bat_king 也不画小血条
    // v63: storm_dragon 也不画小血条（BOSS 用顶部大血条）
    if (e.type !== 'boss_slime' && e.type !== 'bat_king' && e.type !== 'storm_dragon') {
      const barW = e.w;
      const barY = by - 8;
      const barH = 3;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(x, barY, barW, barH);
      ctx.fillStyle = '#ff6666';
      ctx.fillRect(x, barY, barW * Math.max(0, e.hp / e.maxHp), barH);
    }

    // 怪物虚化光晕
    if (isEthereal) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(100, 180, 255, ' + (0.6 + Math.sin(Date.now() / 80) * 0.3) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x + e.w/2, by + e.h/2, e.w * 0.7, e.h * 0.8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });

  // v64: 第三关投射物渲染（雷霆箭/雷球）
  (stage1State.stormShots || []).forEach(function(s) {
    var sx = s.x - camX;
    if (sx < -80 || sx > W + 80) return;
    if (s.kind === 'bolt') {
      // 雷霆箭：锯齿形雷光 + 电头
      ctx.strokeStyle = '#c8f4ff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(sx - s.vx * 3, s.y - s.vy * 3);
      var bsegs = 5;
      for (var bi = 1; bi <= bsegs; bi++) {
        var bx2 = sx - s.vx * 3 + (s.vx * 6) * (bi / bsegs);
        var by2 = s.y - s.vy * 3 + (s.vy * 6) * (bi / bsegs) + ((bi > 0 && bi < bsegs) ? (Math.random() - 0.5) * 8 : 0);
        ctx.lineTo(bx2, by2);
      }
      ctx.stroke();
      ctx.fillStyle = '#eaffff';
      ctx.beginPath(); ctx.arc(sx + s.vx, s.y + s.vy, 4, 0, Math.PI * 2); ctx.fill();
    } else {
      // 雷球：发光紫蓝球体
      var og = ctx.createRadialGradient(sx, s.y, 2, sx, s.y, s.r + 6);
      og.addColorStop(0, 'rgba(220, 190, 255, 0.9)'); og.addColorStop(0.6, 'rgba(150, 100, 255, 0.5)'); og.addColorStop(1, 'rgba(150, 100, 255, 0)');
      ctx.fillStyle = og;
      ctx.beginPath(); ctx.arc(sx, s.y, s.r + 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e6d8ff';
      ctx.beginPath(); ctx.arc(sx, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath(); ctx.arc(sx - s.r * 0.3, s.y - s.r * 0.3, s.r * 0.35, 0, Math.PI * 2); ctx.fill();
    }
  });

  // 玩家（y = 脚部，translate 到脚部中心）
  const p = stage1State.player;
  drawStagePlayer(ctx, p, camX);

  // v41: BOSS 大血条（屏幕中央上方）
  // v54: 同时支持 boss_slime 和 bat_king
  const bossEnemy = stage1State.enemies.find(function(e) { return (e.type === 'boss_slime' || e.type === 'bat_king' || e.type === 'storm_dragon') && e.hp > 0; });
  var bossName = bossEnemy ? (bossEnemy.type === 'storm_dragon' ? '风暴祖巫' : (bossEnemy.type === 'bat_king' ? '蝙蝠王' : '巨史莱姆')) : '';
  if (bossEnemy) {
    const barW = 460;                    // 大血条宽度
    const barH = 26;                     // 大血条高度（更大更醒目）
    const barX = (W - barW) / 2;         // 水平居中
    const barY = 100;                    // v43: 下移到 HUD 下方（HUD 底部约 82），完全避开
    // 外框（黑色描边）
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillRect(barX - 4, barY - 4, barW + 8, barH + 8);
    // 内框背景（深红）
    ctx.fillStyle = '#3a0a0a';
    ctx.fillRect(barX, barY, barW, barH);
    // 血量填充（渐变红）
    const hpRatio = Math.max(0, bossEnemy.hp / bossEnemy.maxHp);
    const hpGrad = ctx.createLinearGradient(barX, barY, barX, barY + barH);
    hpGrad.addColorStop(0, '#ff6666');
    hpGrad.addColorStop(0.5, '#ff2222');
    hpGrad.addColorStop(1, '#aa0000');
    ctx.fillStyle = hpGrad;
    ctx.fillRect(barX, barY, barW * hpRatio, barH);
    // 高光（顶部亮线）
    ctx.fillStyle = 'rgba(255,200,200,0.4)';
    ctx.fillRect(barX, barY, barW * hpRatio, 3);
    // 边框
    ctx.strokeStyle = '#ffaa00';
    ctx.lineWidth = 2;
    ctx.strokeRect(barX, barY, barW, barH);
    // BOSS 标签 + 数值
    ctx.fillStyle = '#ffdd44';
    ctx.font = 'bold 14px Microsoft YaHei';
    ctx.textAlign = 'left';
    ctx.fillText('☠ ' + bossName, barX, barY - 8);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(Math.ceil(bossEnemy.hp) + ' / ' + bossEnemy.maxHp, barX + barW, barY - 8);
    // v65: 祖巫部位条 + 阶段（v70: 阶段改为 UI 徽章展示，不再用漂浮文字）
    if (bossEnemy.type === 'storm_dragon' && bossEnemy.parts) {
      var zgPhase = bossEnemy.phase || 0;
      var zgPhaseName = zgPhase === 2 ? '狂暴' : (zgPhase === 1 ? '暴走' : '初始');
      var zgPhaseCol = zgPhase === 2 ? '#ff5555' : (zgPhase === 1 ? '#ffaa55' : '#8ae6ff');
      var zgPhaseIcon = zgPhase === 2 ? '☇' : (zgPhase === 1 ? '⚡' : '◈');
      // 阶段 UI 徽章（圆角底 + 彩色描边 + 图标 + 名称）
      var zBadgeW = 72, zBadgeH = 16, zBadgeX = barX, zBadgeY = barY + barH + 6;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      stageRoundRect(ctx, zBadgeX, zBadgeY, zBadgeW, zBadgeH, 8); ctx.fill();
      ctx.strokeStyle = zgPhaseCol; ctx.lineWidth = 1.5;
      stageRoundRect(ctx, zBadgeX, zBadgeY, zBadgeW, zBadgeH, 8); ctx.stroke();
      ctx.fillStyle = zgPhaseCol;
      ctx.font = 'bold 11px Microsoft YaHei';
      ctx.textAlign = 'center';
      ctx.fillText(zgPhaseIcon + ' ' + zgPhaseName, zBadgeX + zBadgeW / 2, zBadgeY + 12);
      ctx.textAlign = 'left';
      for (var pi = 0; pi < bossEnemy.parts.length; pi++) {
        var pt = bossEnemy.parts[pi];
        var pbX = barX + 84 + pi * 62;
        var pbY = barY + barH + 8;
        ctx.fillStyle = pt.broken ? 'rgba(80,80,80,0.9)' : 'rgba(120,40,40,0.9)';
        ctx.fillRect(pbX, pbY, 58, 12);
        if (!pt.broken) {
          ctx.fillStyle = '#ffaa55';
          ctx.fillRect(pbX, pbY, 58 * Math.max(0, pt.hp / pt.maxHp), 12);
        }
        ctx.strokeStyle = pt.broken ? '#666' : '#ffcc66';
        ctx.lineWidth = 1;
        ctx.strokeRect(pbX, pbY, 58, 12);
        ctx.fillStyle = pt.broken ? '#888' : '#fff';
        ctx.font = 'bold 10px Microsoft YaHei';
        ctx.textAlign = 'center';
        ctx.fillText(pt.broken ? '已破' : pt.name, pbX + 29, pbY - 3);
      }
      ctx.textAlign = 'left';
    }
  }

  // v69: 移除预警文字 HUD——预警特效（身体蓄力电光 + 头顶感叹号 + 落雷地面圈）已足够清晰，
  //      不再需要文字名称/倒计时/进度条提醒

  // 虚化时画面顶部提示
  if (p.ethereal > 0) {
    ctx.fillStyle = 'rgba(100, 180, 255, ' + (0.7 + Math.sin(Date.now() / 100) * 0.3) + ')';
    ctx.font = 'bold 16px Microsoft YaHei';
    ctx.textAlign = 'center';
    ctx.fillText('✦ 虚化中（无敌）✦', 480, 55);
  }

  // 地面物品
  stage1State.groundItems.forEach(function(g) {
    const x = g.x - camX;
    if (x < -50 || x > W + 50) return;
    const bob = g.onGround ? Math.sin(Date.now() / 300 + g.bobPhase) * 3 : 0;
    // 光晕
    ctx.fillStyle = g.type === 'weapon' ? 'rgba(255, 154, 60, 0.35)' : 'rgba(122, 255, 122, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x, g.y + 5, 16, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // 图标
    ctx.font = '22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(g.item.icon, x, g.y - 8 + bob);
    // 名称
    ctx.font = 'bold 11px Microsoft YaHei';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.strokeText(g.item.name, x, g.y + 14);
    ctx.fillText(g.item.name, x, g.y + 14);
    ctx.textBaseline = 'alphabetic';
  });

  // 飘字伤害/奖励
  stage1State.damageTexts.forEach(function(d) {
    const x = d.x - camX;
    // v52: 弱飘字（怪物打玩家）透明度更低
    const baseAlpha = d.size && d.size < 16 ? 0.7 : 1;
    const alpha = Math.min(baseAlpha, d.life / 16);
    ctx.globalAlpha = alpha;
    // v52: 支持 size 和 weight 字段
    const fontWeight = d.weight || 'bold';
    const fontSize = d.size || 18;
    ctx.font = fontWeight + ' ' + fontSize + 'px Microsoft YaHei';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.strokeText(d.text, x, d.y);
    ctx.fillStyle = d.color || '#ff4444';
    ctx.fillText(d.text, x, d.y);
    ctx.globalAlpha = 1;
  });

  // HP 条已移至左上角 HTML HUD（#stageHud），不再在 canvas 上绘制

  // 波次进度（右上）
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(W - 200, 10, 190, 26);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px Microsoft YaHei';
  ctx.textAlign = 'center';
  const waveNum = Math.min(stage1State.currentWave + 1, 5);
  const waveLabel = stage1State.waves[stage1State.currentWave] && stage1State.waves[stage1State.currentWave].isBoss ? 'BOSS 战' : '第 ' + waveNum + ' / 5 波';
  ctx.fillText(waveLabel, W - 105, 28);

  // v28: 移除底部操作提示（玩家已知晓操作）

  // 通关画面（不遮挡，仅显示提示横幅）
  if (stage1State.finished && stage1State.result === 'win') {
    // 顶部横幅
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(W/2 - 200, 60, 400, 60);
    ctx.fillStyle = '#ffd966';
    ctx.font = 'bold 32px Microsoft YaHei';
    ctx.textAlign = 'center';
    ctx.fillText('🎉 通关成功！', W/2, 100);
    ctx.fillStyle = '#fff';
    ctx.font = '14px Microsoft YaHei';
    ctx.fillText('走到金色光圈下按 W 键退出', W/2, 122);
  } else if (stage1State.finished && stage1State.result === 'lose') {
    // 失败画面（全屏遮罩）
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ff6666';
    ctx.font = 'bold 52px Microsoft YaHei';
    ctx.textAlign = 'center';
    ctx.fillText('💀 战斗失败', W/2, H/2 - 20);
    ctx.font = '20px Microsoft YaHei';
    ctx.fillStyle = '#fff';
    ctx.fillText('按 ESC 返回大地图', W/2, H/2 + 30);
  }

  // v51: 左下角技能栏（4 个技能框）
  drawSkillBar(ctx, W, H);
}

// 更新关卡内 HUD（左上角玩家信息）
function updateStageHud() {
  const p = stage1State.player;
  if (!p) return;
  // HP 或经验变化时更新
  // v49: 加 MP 检查，突刺消耗 MP 后 MP bar 需更新
  if (p.hp === stage1State.hudLastHp && p.exp === stage1State.hudLastExp && p.mp === stage1State.hudLastMp) return;
  stage1State.hudLastHp = p.hp;
  stage1State.hudLastExp = p.exp;
  stage1State.hudLastMp = p.mp;

  const cls = CLASS_INFO[p.charClass] || CLASS_INFO.warrior;
  const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
  const mpPct = Math.max(0, Math.min(100, (p.mp / p.maxMp) * 100));
  // v27: 经验条同步背包公式（level*100）
  const expRequired = p.level * 100;
  const expPct = Math.min(100, (p.exp / expRequired) * 100);

  const avatarEl = document.getElementById('stageHudAvatar');
  if (avatarEl) avatarEl.textContent = cls.avatar;
  const levelEl = document.getElementById('stageHudLevel');
  if (levelEl) levelEl.textContent = p.name + ' · Lv.' + p.level;
  const hpFill = document.getElementById('stageHudHpFill');
  if (hpFill) hpFill.style.width = hpPct + '%';
  const hpLabel = document.getElementById('stageHudHpLabel');
  if (hpLabel) hpLabel.textContent = Math.ceil(p.hp) + '/' + p.maxHp;
  const mpFill = document.getElementById('stageHudMpFill');
  if (mpFill) mpFill.style.width = mpPct + '%';
  const mpLabel = document.getElementById('stageHudMpLabel');
  if (mpLabel) mpLabel.textContent = Math.ceil(p.mp) + '/' + p.maxMp;
  const expFill = document.getElementById('stageHudExpFill');
  if (expFill) expFill.style.width = expPct + '%';
  const expLabel = document.getElementById('stageHudExpLabel');
  if (expLabel) expLabel.textContent = p.exp + '/' + expRequired;
}

// 暂停/恢复关卡（ESC 设置界面）
function toggleStagePause() {
  const overlay = document.getElementById('stagePauseOverlay');
  if (!overlay) return;
  if (overlay.style.display === 'block') {
    resumeStage();
  } else {
    pauseStage();
  }
}

function pauseStage() {
  stage1State.paused = true;
  const overlay = document.getElementById('stagePauseOverlay');
  if (overlay) overlay.style.display = 'flex';
}

function resumeStage() {
  stage1State.paused = false;
  const overlay = document.getElementById('stagePauseOverlay');
  if (overlay) overlay.style.display = 'none';
  // 恢复时重置 lastTime 避免 dt 跳变
  stage1State.lastTime = performance.now();
}

// 关卡内打开/关闭背包（复用大地图的角色面板）
function toggleStageInventory() {
  const overlay = document.getElementById('overlay-character');
  if (!overlay) return;
  if (overlay.style.display === 'flex') {
    closeStageInventory();
  } else {
    openStageInventory();
  }
}

function openStageInventory() {
  // 暂停游戏 + 打开角色面板
  stage1State.paused = true;
  openCharacterPanel();
}

function closeStageInventory() {
  closeCharacterPanel();
  stage1State.paused = false;
  stage1State.lastTime = performance.now();
}

// 从设置界面回到地图
function quitStageToMap() {
  const overlay = document.getElementById('stagePauseOverlay');
  if (overlay) overlay.style.display = 'none';
  stage1State.paused = false;
  // v66: 根据当前关卡调用对应的退出函数（第三关 BOSS 关也要走 exitStage3）
  if (stage1State.stageId === 2 && typeof exitStage2 === 'function') {
    exitStage2(false);
  } else if (stage1State.stageId === 3 && typeof exitStage3 === 'function') {
    exitStage3(false);
  } else {
    exitStage1(false);
  }
}

async function exitStage1(forced) {
  const wasActive = stage1State.active;
  const result = stage1State.result;
  stage1State.active = false;
  if (stage1State.rafId) cancelAnimationFrame(stage1State.rafId);
  if (stage1State._keyDown) window.removeEventListener('keydown', stage1State._keyDown);
  if (stage1State._keyUp) window.removeEventListener('keyup', stage1State._keyUp);

  // 用 try/finally 确保即使存档保存失败也能返回大地图
  try {
    if (wasActive && result === 'win') {
      // 发放奖励（复用关卡 1 的奖励配置）
      const save = state.currentSave;
      const stageData = STAGES.find(function(s) { return s.id === 1; });
      if (save && stageData) {
        save.crystals = (save.crystals || 0) + stageData.monster.crystals;
        // 经验和掉落物品已在击杀时立即发放（grantKillReward）
        // 这里只同步 HP/MP 到存档
        save.players.forEach(function(p) {
          p.curHp = calcEffectiveStats(p).hp;
          p.curMp = calcEffectiveStats(p).mp;
        });
        // 同步战斗后状态：HP/MP/等级/经验/stats
        if (stage1State.player) {
          const p0 = save.players[0];
          if (p0) {
            p0.curHp = Math.max(1, Math.floor(stage1State.player.hp));
            p0.curMp = Math.floor(stage1State.player.mp);
            p0.level = stage1State.player.level;
            p0.exp = stage1State.player.exp;
            // 同步 stats（升级后的基础属性）
            p0.stats = p0.stats || {};
            p0.stats.hp = stage1State.player.maxHp - (calcEffectiveStats(p0).hp - (p0.stats.hp || 0));
            p0.stats.mp = stage1State.player.maxMp - (calcEffectiveStats(p0).mp - (p0.stats.mp || 0));
            p0.stats.atk = stage1State.player.atk - (calcEffectiveStats(p0).atk - (p0.stats.atk || 0));
            p0.stats.def = stage1State.player.def - (calcEffectiveStats(p0).def - (p0.stats.def || 0));
          }
        }
        // 解锁下一关
        if (!save.stages.cleared.includes(1)) {
          save.stages.cleared.push(1);
          if (save.stages.current <= 1) save.stages.current = 2;
        }
        try {
          await window.game.save.update(save.slot, {
            crystals: save.crystals,
            players: save.players,
            stages: save.stages
          });
        } catch (e) {
          console.error('保存存档失败（不影响返回大地图）:', e.message);
        }
      }
    } else if (wasActive && result === 'lose') {
      // 失败：HP 恢复一半
      const save = state.currentSave;
      if (save) {
        save.players.forEach(function(p) {
          p.curHp = Math.max(1, Math.floor(calcEffectiveStats(p).hp / 2));
          p.curMp = calcEffectiveStats(p).mp;
        });
        try {
          await window.game.save.update(save.slot, { players: save.players });
        } catch (e) {
          console.error('保存存档失败（不影响返回大地图）:', e.message);
        }
      }
    }
  } finally {
    // 无论存档是否保存成功，都返回大地图
    const save = state.currentSave;
    if (save) {
      renderMapHeader(save);
      renderMapStage(save);
    }
    showScreen('map');
  }
}

// v54: 退出第二关（参考 exitStage1，解锁第三关）
async function exitStage2(forced) {
  const wasActive = stage1State.active;
  const result = stage1State.result;
  stage1State.active = false;
  if (stage1State.rafId) cancelAnimationFrame(stage1State.rafId);
  if (stage1State._keyDown) window.removeEventListener('keydown', stage1State._keyDown);
  if (stage1State._keyUp) window.removeEventListener('keyup', stage1State._keyUp);
  try {
    if (wasActive && result === 'win') {
      const save = state.currentSave;
      const stageData = STAGES.find(function(s) { return s.id === 2; });
      if (save && stageData) {
        save.crystals = (save.crystals || 0) + stageData.monster.crystals;
        save.players.forEach(function(p) {
          p.curHp = calcEffectiveStats(p).hp;
          p.curMp = calcEffectiveStats(p).mp;
        });
        if (stage1State.player) {
          const p0 = save.players[0];
          if (p0) {
            p0.curHp = Math.max(1, Math.floor(stage1State.player.hp));
            p0.curMp = Math.floor(stage1State.player.mp);
            p0.level = stage1State.player.level;
            p0.exp = stage1State.player.exp;
            p0.stats = p0.stats || {};
            p0.stats.hp = stage1State.player.maxHp - (calcEffectiveStats(p0).hp - (p0.stats.hp || 0));
            p0.stats.mp = stage1State.player.maxMp - (calcEffectiveStats(p0).mp - (p0.stats.mp || 0));
            p0.stats.atk = stage1State.player.atk - (calcEffectiveStats(p0).atk - (p0.stats.atk || 0));
            p0.stats.def = stage1State.player.def - (calcEffectiveStats(p0).def - (p0.stats.def || 0));
          }
        }
        // 解锁第三关
        if (!save.stages.cleared.includes(2)) {
          save.stages.cleared.push(2);
          if (save.stages.current <= 2) save.stages.current = 3;
        }
        try {
          await window.game.save.update(save.slot, {
            crystals: save.crystals,
            players: save.players,
            stages: save.stages
          });
        } catch (e) {
          console.error('保存存档失败（不影响返回大地图）:', e.message);
        }
      }
    } else if (wasActive && result === 'lose') {
      const save = state.currentSave;
      if (save) {
        save.players.forEach(function(p) {
          p.curHp = Math.max(1, Math.floor(calcEffectiveStats(p).hp / 2));
          p.curMp = calcEffectiveStats(p).mp;
        });
        try {
          await window.game.save.update(save.slot, { players: save.players });
        } catch (e) {
          console.error('保存存档失败（不影响返回大地图）:', e.message);
        }
      }
    }
  } finally {
    const save = state.currentSave;
    if (save) {
      renderMapHeader(save);
      renderMapStage(save);
    }
    showScreen('map');
  }
}
// v63: 退出第三关（参考 exitStage2，解锁第四关）
async function exitStage3(forced) {
  const wasActive = stage1State.active;
  const result = stage1State.result;
  stage1State.active = false;
  if (stage1State.rafId) cancelAnimationFrame(stage1State.rafId);
  if (stage1State._keyDown) window.removeEventListener('keydown', stage1State._keyDown);
  if (stage1State._keyUp) window.removeEventListener('keyup', stage1State._keyUp);
  try {
    if (wasActive && result === 'win') {
      const save = state.currentSave;
      const stageData = STAGES.find(function(s) { return s.id === 3; });
      if (save && stageData) {
        save.crystals = (save.crystals || 0) + stageData.monster.crystals;
        save.players.forEach(function(p) {
          p.curHp = calcEffectiveStats(p).hp;
          p.curMp = calcEffectiveStats(p).mp;
        });
        if (stage1State.player) {
          const p0 = save.players[0];
          if (p0) {
            p0.curHp = Math.max(1, Math.floor(stage1State.player.hp));
            p0.curMp = Math.floor(stage1State.player.mp);
            p0.level = stage1State.player.level;
            p0.exp = stage1State.player.exp;
            p0.stats = p0.stats || {};
            p0.stats.hp = stage1State.player.maxHp - (calcEffectiveStats(p0).hp - (p0.stats.hp || 0));
            p0.stats.mp = stage1State.player.maxMp - (calcEffectiveStats(p0).mp - (p0.stats.mp || 0));
            p0.stats.atk = stage1State.player.atk - (calcEffectiveStats(p0).atk - (p0.stats.atk || 0));
            p0.stats.def = stage1State.player.def - (calcEffectiveStats(p0).def - (p0.stats.def || 0));
          }
        }
        // 解锁第四关
        if (!save.stages.cleared.includes(3)) {
          save.stages.cleared.push(3);
          if (save.stages.current <= 3) save.stages.current = 4;
        }
        try {
          await window.game.save.update(save.slot, {
            crystals: save.crystals,
            players: save.players,
            stages: save.stages
          });
        } catch (e) {
          console.error('保存存档失败（不影响返回大地图）:', e.message);
        }
      }
    } else if (wasActive && result === 'lose') {
      const save = state.currentSave;
      if (save) {
        save.players.forEach(function(p) {
          p.curHp = Math.max(1, Math.floor(calcEffectiveStats(p).hp / 2));
          p.curMp = calcEffectiveStats(p).mp;
        });
        try {
          await window.game.save.update(save.slot, { players: save.players });
        } catch (e) {
          console.error('保存存档失败（不影响返回大地图）:', e.message);
        }
      }
    }
  } finally {
    const save = state.currentSave;
    if (save) {
      renderMapHeader(save);
      renderMapStage(save);
    }
    showScreen('map');
  }
}


