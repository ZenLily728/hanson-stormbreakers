export type Language = 'zh' | 'en';
export const copy = {
  zh: {
    title: '破风者', brand: 'HANSON', subtitle: '扬起风帆，主宰怒海', tagline: '三桅帆船 · 实时海战 · 六人竞技',
    nickname: '船长名号', nicknamePlaceholder: '输入你的昵称', mode: '选择航程', free: '自由海战', storm: '风暴生存', treasure: '宝藏争夺',
    freeDesc: '开阔海域，纯粹舰队对决', stormDesc: '风暴不断收缩，留在安全海域', treasureDesc: '争夺密集宝箱，补给与积分兼得',
    practice: '人机练习', match: '自动匹配', create: '创建房间', join: '房间码加入', roomCode: '六位房间码', sail: '扬帆出航', guide: '航海指南', settings: '设置',
    language: '语言', difficulty: '人机难度', easy: '轻松', normal: '标准', hard: '老练', quality: '画面品质', low: '流畅', high: '精致', volume: '音量', mute: '静音', close: '关闭', save: '完成',
    guideTitle: '船长，准备好破风前行', sailing: '航行', sailingText: '电脑使用 W/S 加减速、A 左舵 / D 右舵转向。手机或 iPad 按住画面拖动，船会按航速追随手指，松手立即停船。',
    cannons: '左右舷火炮', cannonsText: '按 Q 左舷齐射、E 右舷齐射。两舷各自装填 3 秒；将敌舰置于船侧，才能发挥最强火力。手机可一指拖船，另一指点炮。',
    skills: '技能与补给', skillsText: '空格冲刺，R 消耗一份补给修复 38 点耐久。拾取金色宝箱获得 35 分和一份补给，最多携带 3 份。',
    winning: '获胜与重生', winningText: '每局 3 分钟，击沉敌舰 +100 分，宝箱 +35 分，时间结束积分最高者获胜。沉船后 5 秒重生并保留积分。',
    onlineNote: '联机规则', onlineNoteText: '每房最多 6 名真人，空位由电脑补齐；真人加入会接替电脑，离开后电脑接管。联机打开菜单时对局仍会继续。',
    back: '返回港口', resume: '继续航行', restart: '再次出航', menu: '航海菜单', paused: '已真正暂停', onlineContinuing: '联机对局仍在继续', room: '房间码', copy: '复制', copied: '已复制', scoreboard: '舰队积分', health: '船体耐久', supplies: '补给', respawn: '秒后重返战场', sunk: '战舰沉没', time: '剩余时间', minimap: '海图', boost: '冲刺', repair: '修复', leftBroadside: '左舷齐射', rightBroadside: '右舷齐射', forwardCannon: '舰艏炮', reload: '装填', ready: '就绪', result: '战斗结算', victory: '破风称王！', defeat: '航程结束', winner: '本场领航者', kills: '击沉', score: '积分', connecting: '正在集结舰队…', connectionError: '连接失败', local: '单机 · 已暂停', live: '实时对局', stormWarning: '风暴逼近 · 留在金色风暴眼内', dragHint: '按住画面拖动 · 另一指可同时开炮', desktopHint: 'WASD 航行 · Q/E 舷炮 · F 舰艏炮 · 空格冲刺 · R 修复', exitConfirm: '返回港口？当前单机进度将结束。', players: '船员', targetLocked: '目标锁定', scanning: '搜索目标', aimPort: '左舷', aimBow: '舰艏', aimStarboard: '右舷',
  },
  en: {
    title: 'Stormbreakers', brand: 'HANSON', subtitle: 'Raise your sails. Rule the raging sea.', tagline: 'THREE-MASTED SHIPS · REAL-TIME COMBAT · 6-PLAYER ARENA',
    nickname: 'Captain name', nicknamePlaceholder: 'Enter your nickname', mode: 'Choose your voyage', free: 'Open Battle', storm: 'Storm Survival', treasure: 'Treasure Rush',
    freeDesc: 'Open waters. Pure fleet combat.', stormDesc: 'A closing storm. Stay inside safe waters.', treasureDesc: 'Dense treasure spawns. Score and resupply.',
    practice: 'Bot Practice', match: 'Quick Match', create: 'Create Room', join: 'Join by Code', roomCode: 'Six-character room code', sail: 'SET SAIL', guide: 'Captain’s Guide', settings: 'Settings',
    language: 'Language', difficulty: 'Bot difficulty', easy: 'Relaxed', normal: 'Standard', hard: 'Veteran', quality: 'Graphics', low: 'Performance', high: 'Detailed', volume: 'Volume', mute: 'Mute', close: 'Close', save: 'Done',
    guideTitle: 'Captain, ready to break the storm?', sailing: 'Sailing', sailingText: 'On desktop, use W/S to accelerate or reverse and A/D to steer (A to port, D to starboard). On phone or iPad, drag anywhere on the view. It follows at sailing speed and stops immediately on release.',
    cannons: 'Broadside cannons', cannonsText: 'Press Q for port and E for starboard volleys. Each side reloads independently in 3 seconds. Keep enemies abeam for maximum firepower. Drag with one finger and fire with another.',
    skills: 'Skills & supplies', skillsText: 'Space boosts speed. R consumes one supply to repair 38 hull. Golden chests award 35 points and one supply; carry up to three.',
    winning: 'Victory & respawn', winningText: 'Matches last 3 minutes. Sink a ship for +100 and collect treasure for +35. Highest score wins. Respawn after 5 seconds with your score intact.',
    onlineNote: 'Online rules', onlineNoteText: 'Up to 6 humans per room. Bots fill empty places, yield to joining humans, and take over when captains leave. Opening the menu online does not pause combat.',
    back: 'Return to port', resume: 'Resume voyage', restart: 'Sail again', menu: 'Captain’s Menu', paused: 'GAME TRULY PAUSED', onlineContinuing: 'ONLINE BATTLE CONTINUES', room: 'Room code', copy: 'Copy', copied: 'Copied', scoreboard: 'Fleet standings', health: 'Hull integrity', supplies: 'Supplies', respawn: 's to return', sunk: 'SHIP SUNK', time: 'Time remaining', minimap: 'Chart', boost: 'Boost', repair: 'Repair', leftBroadside: 'Port volley', rightBroadside: 'Starboard volley', forwardCannon: 'Bow gun', reload: 'Reloading', ready: 'Ready', result: 'Battle Results', victory: 'Stormbreaker Champion!', defeat: 'Voyage Complete', winner: 'Fleet leader', kills: 'Sunk', score: 'Score', connecting: 'Assembling your fleet…', connectionError: 'Connection failed', local: 'SOLO · PAUSED', live: 'LIVE BATTLE', stormWarning: 'STORM CLOSING · Stay inside the golden ring', dragHint: 'Drag anywhere on the view · fire with a second finger', desktopHint: 'WASD sail · Q/E broadside · F bow gun · Space boost · R repair', exitConfirm: 'Return to port? Your solo voyage will end.', players: 'crew', targetLocked: 'TARGET LOCKED', scanning: 'SCANNING', aimPort: 'PORT', aimBow: 'BOW', aimStarboard: 'STBD',
  }
} as const;
export type Copy = Record<keyof typeof copy.zh, string>;
