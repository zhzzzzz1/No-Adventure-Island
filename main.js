const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const MAX_SLOTS = 6;

let mainWindow = null;

// v30: 存档目录 - 尝试多个位置，找到 Electron 能写入的
let _savesDirCache = null;
function _tryWriteTest(dir) {
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const testFile = path.join(dir, '.write-test-' + Date.now() + '.tmp');
    fs.writeFileSync(testFile, 'test', 'utf-8');
    fs.unlinkSync(testFile);
    return true;
  } catch (e) {
    console.warn('[saves] 目录不可写 ' + dir + ':', e.code || e.message);
    return false;
  }
}

function getSavesDir() {
  if (_savesDirCache) return _savesDirCache;

  // 候选目录列表（按优先级排序）
  const candidates = [
    path.join(app.getPath('userData'), 'saves'),      // 标准位置
    path.join(__dirname, 'saves'),                      // 项目目录
    path.join(os.tmpdir(), 'bu-maoxian-saves'),        // 系统临时目录
    path.join(require('os').homedir(), 'bu-maoxian-saves')  // 用户主目录
  ];

  let useDir = null;
  for (const dir of candidates) {
    if (_tryWriteTest(dir)) {
      useDir = dir;
      console.log('[saves] 使用存档目录:', useDir);
      break;
    }
  }

  if (!useDir) {
    // 兜底：强制使用 userData（即使写入会失败，至少能读取）
    useDir = path.join(app.getPath('userData'), 'saves');
    console.error('[saves] 所有候选目录都不可写！回退到:', useDir);
  }

  // 迁移旧存档：从其他候选目录复制到选定的目录
  for (const dir of candidates) {
    if (dir === useDir) continue;
    if (fs.existsSync(dir)) {
      try {
        const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
        for (const f of files) {
          const oldPath = path.join(dir, f);
          const newPath = path.join(useDir, f);
          if (!fs.existsSync(newPath)) {
            fs.copyFileSync(oldPath, newPath);
            console.log('[saves] 迁移存档:', f, '从', dir);
          }
        }
      } catch (e) {
        // 忽略迁移错误
      }
    }
  }

  _savesDirCache = useDir;
  return useDir;
}

function getSlotPath(slot) {
  return path.join(getSavesDir(), `slot_${slot}.json`);
}

function readSlot(slot) {
  const file = getSlotPath(slot);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch (e) {
    console.error(`读取存档 ${slot} 失败:`, e);
    return null;
  }
}

// v30: 使用系统临时目录写入，再复制到存档目录（绕过 EPERM）
function writeSlot(slot, data) {
  const file = getSlotPath(slot);
  const json = JSON.stringify(data, null, 2);
  const tmpDir = os.tmpdir();
  const tmp = path.join(tmpDir, 'bu-maoxian-slot-' + slot + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.json');
  const maxRetries = 5;
  let lastErr = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      // 1. 写入系统临时目录（这里通常不会被拦截）
      fs.writeFileSync(tmp, json, 'utf-8');

      // 2. 尝试复制到目标位置
      try {
        // 先尝试 rename（原子操作，最快）
        if (fs.existsSync(file)) {
          try { fs.unlinkSync(file); } catch (_) {}
        }
        try {
          fs.renameSync(tmp, file);
          return; // 成功
        } catch (_) {
          // rename 跨盘符或被占用会失败，回退到 copy
        }
        // 用 copyFileSync 复制
        fs.copyFileSync(tmp, file);
        try { fs.unlinkSync(tmp); } catch (_) {}
        return; // 成功
      } catch (copyErr) {
        console.error(`[writeSlot] 复制失败 (${slot}, attempt ${attempt}):`, copyErr.code || copyErr.message);
        // 复制失败，尝试直接写入目标
        try {
          fs.writeFileSync(file, json, 'utf-8');
          try { fs.unlinkSync(tmp); } catch (_) {}
          return; // 直接写入成功
        } catch (directErr) {
          console.error(`[writeSlot] 直接写入也失败 (${slot}):`, directErr.code || directErr.message);
          throw directErr;
        }
      }
    } catch (e) {
      lastErr = e;
      console.error(`[writeSlot] 第 ${attempt} 次失败 (${slot}): `, e.code || e.message);
      // 清理临时文件
      try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (_) {}
      if (attempt < maxRetries) {
        const sleepMs = 150 * attempt;
        const start = Date.now();
        while (Date.now() - start < sleepMs) { /* 同步等待 */ }
      }
    }
  }
  // 最后一次尝试：直接写入（即使前面都失败了）
  try {
    fs.writeFileSync(file, json, 'utf-8');
    return;
  } catch (e) {
    console.error(`[writeSlot] 最终直接写入失败 (${slot}):`, e.code || e.message);
  }
  throw lastErr || new Error('writeSlot 失败');
}

function deleteSlot(slot) {
  const file = getSlotPath(slot);
  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1024,
    height: 640,
    minWidth: 960,
    minHeight: 600,
    title: '不冒险的岛',
    backgroundColor: '#1a3a5c',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'src', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ============ 存档 IPC ============

ipcMain.handle('save:list', () => {
  const list = [];
  for (let i = 1; i <= MAX_SLOTS; i++) {
    list.push(readSlot(i));
  }
  return list;
});

ipcMain.handle('save:get', (event, slot) => {
  return readSlot(slot);
});

ipcMain.handle('save:create', (event, { slot, mode, players }) => {
  if (slot < 1 || slot > MAX_SLOTS) return { ok: false, msg: '存档位无效' };
  const existing = readSlot(slot);
  if (existing) return { ok: false, msg: '该存档位已被占用' };

  if (mode !== 'single' && mode !== 'double') {
    return { ok: false, msg: '模式无效' };
  }
  if (!Array.isArray(players) || players.length === 0) {
    return { ok: false, msg: '玩家数据无效' };
  }
  if (mode === 'double' && players.length !== 2) {
    return { ok: false, msg: '双人模式需要两名玩家' };
  }

  // 角色初始属性
  // v58: 按基础构建文档调整一级基础属性（统一：hp:250, mp:50, atk:35, def:20）
  const baseStats = (charClass) => charClass === 'warrior'
    ? { hp: 250, mp: 50, atk: 35, def: 20, str: 20, dex: 10, int: 5, luk: 6 }
    : { hp: 250, mp: 50, atk: 35, def: 20, str: 6, dex: 8, int: 22, luk: 8 };

  // 初始装备槽（4 个槽位：武器/防具/头盔/饰品）和背包
  const emptyEquip = { weapon: null, armor: null, helmet: null, accessory: null };
  const emptyInv = { equipment: [], materials: [] };

  const normalizedPlayers = players.map(p => ({
    name: (p.name || '').trim().slice(0, 12) || '无名英雄',
    charClass: p.charClass === 'mage' ? 'mage' : 'warrior',
    level: 1,
    exp: 0,
    stats: baseStats(p.charClass),
    curHp: baseStats(p.charClass).hp,
    curMp: baseStats(p.charClass).mp,
    equipment: JSON.parse(JSON.stringify(emptyEquip)),
    inventory: JSON.parse(JSON.stringify(emptyInv))
  }));

  const now = new Date().toISOString();
  const data = {
    slot,
    mode,
    players: normalizedPlayers,
    crystals: 0,                              // 共享货币
    stages: { cleared: [], current: 1 },      // 关卡进度：已通关列表 + 当前可进入的最远关卡
    map: '大地图',
    x: 400,
    y: 320,
    createdAt: now,
    updatedAt: now,
    playTime: 0
  };
  writeSlot(slot, data);
  return { ok: true, data };
});

ipcMain.handle('save:update', (event, { slot, patch }) => {
  const data = readSlot(slot);
  if (!data) return { ok: false, msg: '存档不存在' };
  Object.assign(data, patch, { updatedAt: new Date().toISOString() });
  writeSlot(slot, data);
  return { ok: true, data };
});

ipcMain.handle('save:delete', (event, slot) => {
  deleteSlot(slot);
  return { ok: true };
});

ipcMain.handle('app:exit', () => {
  app.quit();
});
