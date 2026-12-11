import { ref } from 'vue'

export type Locale = 'zh' | 'en'

const ZH = {
  'brand.name': '五子棋',
  'brand.sub': '静水落子',

  'home.kicker': 'GOMOKU · 有禁手连珠',
  'home.tagline': '一池静水，两色浮萍。',
  'home.intro':
    '十五路棋盘，黑先白后。与本地引擎对弈，或与朋友同屏轮流落子。',
  'home.settings': '对局设置',
  'home.modeLabel': '对局模式',
  'home.pve': '人机对战',
  'home.pveDesc': '与本地引擎对弈',
  'home.pvp': '双人对战',
  'home.pvpDesc': '同屏轮流落子',
  'home.difficulty': '棋力',
  'home.side': '执子',
  'home.black': '执黑',
  'home.white': '执白',
  'home.random': '随机',
  'home.start': '开始新局',
  'home.resume': '继续对局',
  'home.resumeMeta': '第 {n} 手 · {mode}',
  'home.saved': '已自动保存',
  'home.overwrite': '上一局会被覆盖，确定开始新局？',
  'home.confirm': '开始新局',
  'action.cancel': '取消',
  'home.language': '语言',
  'home.record': '战绩',
  'home.wins': '{n} 胜',
  'home.losses': '{n} 负',
  'home.draws': '{n} 和',
  'home.footnote': '可安装到桌面，离线也能对弈',
  'home.badgeRenju': '有禁手',
  'home.badgeLocal': '本地引擎',
  'home.badgeOffline': '离线可玩',

  'diff.easy': '初识',
  'diff.normal': '从容',
  'diff.hard': '深思',
  'diff.easyDesc': '轻快落子，偶有疏漏',
  'diff.normalDesc': '稳健攻防，识得杀机',
  'diff.hardDesc': '深度推演，步步紧逼',

  'status.yourTurn': '轮到你落子',
  'status.thinking': '引擎推演中',
  'status.blackTurn': '黑方落子',
  'status.whiteTurn': '白方落子',
  'status.moves': '第 {n} 手',
  'status.renju': '有禁手',

  'action.home': '回到开始',
  'action.undo': '悔棋',
  'action.restart': '重开',
  'action.record': '棋谱',
  'action.rules': '规则',
  'action.zoomIn': '放大',
  'action.zoomOut': '缩小',
  'action.resetView': '复位',

  'lang.zh': '中文',
  'lang.en': 'English',

  'hint.confirm': '再次点击同一交叉点落子',
  'hint.forbidden': '禁手点：长连 / 四四 / 三三',

  'result.black': '黑棋连五',
  'result.white': '白棋连五',
  'result.draw': '和棋',
  'result.again': '再来一局',
  'result.record': '复盘',

  'replay.title': '本局棋谱',
  'replay.numbers': '序号',
  'replay.hide': '收起棋谱',
  'replay.empty': '本局尚无落子',
  'replay.play': '自动播放',
  'replay.pause': '暂停',
  'replay.exit': '返回对局',
  'replay.step': '{n} / {total}',

  'rules.title': '对局规则',
  'rules.one': '十五路棋盘，黑先白后。横、竖、斜任一方向先连成五子者胜。',
  'rules.two': '黑棋有禁手：长连、四四、三三均不可落子，界面会直接拦下。成五优先于禁手。',
  'rules.three': '点击交叉点预选，再次点击同一处确认落子。滚轮或双指缩放，拖拽平移棋盘。',
  'rules.four': '未结束的对局会自动保存，刷新或下次进入可以继续；分出胜负即结算，不再提供续局。支持无限悔棋，棋谱只保留当前这一局。',
  'rules.close': '知道了',

  'notice.engine': '引擎未响应，已随机落子',
} as const

export type MessageKey = keyof typeof ZH

const EN: Record<MessageKey, string> = {
  'brand.name': 'Gomoku',
  'brand.sub': 'Still Water',

  'home.kicker': 'GOMOKU · RENJU',
  'home.tagline': 'Still water, two colours of duckweed.',
  'home.intro':
    'Fifteen lines, black moves first. Face the local engine or share the screen with a friend.',
  'home.settings': 'Match settings',
  'home.modeLabel': 'Mode',
  'home.pve': 'Vs. engine',
  'home.pveDesc': 'Play the local engine',
  'home.pvp': 'Two players',
  'home.pvpDesc': 'Take turns on one screen',
  'home.difficulty': 'Strength',
  'home.side': 'Your stones',
  'home.black': 'Black',
  'home.white': 'White',
  'home.random': 'Random',
  'home.start': 'Start a game',
  'home.resume': 'Continue',
  'home.resumeMeta': 'Move {n} · {mode}',
  'home.saved': 'Auto-saved',
  'home.overwrite': 'The saved game will be replaced. Start a new one?',
  'home.confirm': 'Start',
  'action.cancel': 'Cancel',
  'home.language': 'Language',
  'home.record': 'Record',
  'home.wins': '{n} won',
  'home.losses': '{n} lost',
  'home.draws': '{n} drawn',
  'home.footnote': 'Installable, and playable offline',
  'home.badgeRenju': 'Renju rules',
  'home.badgeLocal': 'Local engine',
  'home.badgeOffline': 'Offline ready',

  'diff.easy': 'Gentle',
  'diff.normal': 'Balanced',
  'diff.hard': 'Deep',
  'diff.easyDesc': 'Quick, occasionally careless',
  'diff.normalDesc': 'Solid attack and defence',
  'diff.hardDesc': 'Deep reading, relentless pressure',

  'status.yourTurn': 'Your move',
  'status.thinking': 'Thinking',
  'status.blackTurn': 'Black to move',
  'status.whiteTurn': 'White to move',
  'status.moves': 'Move {n}',
  'status.renju': 'Renju',

  'action.home': 'Back to start',
  'action.undo': 'Undo',
  'action.restart': 'Restart',
  'action.record': 'Record',
  'action.rules': 'Rules',
  'action.zoomIn': 'Zoom in',
  'action.zoomOut': 'Zoom out',
  'action.resetView': 'Reset view',

  'lang.zh': '中文',
  'lang.en': 'English',

  'hint.confirm': 'Tap the same point again to place',
  'hint.forbidden': 'Forbidden: overline / double four / double three',

  'result.black': 'Black wins',
  'result.white': 'White wins',
  'result.draw': 'A draw',
  'result.again': 'Play again',
  'result.record': 'Review',

  'replay.title': 'This game',
  'replay.numbers': 'Numbers',
  'replay.hide': 'Hide record',
  'replay.empty': 'No moves yet',
  'replay.play': 'Auto play',
  'replay.pause': 'Pause',
  'replay.exit': 'Back to game',
  'replay.step': '{n} / {total}',

  'rules.title': 'How to play',
  'rules.one':
    'Fifteen lines each way. Black moves first; five stones in a row — horizontal, vertical or diagonal — wins.',
  'rules.two':
    'Black may not create an overline, a double four or a double three. The board blocks such points. A five always wins.',
  'rules.three':
    'Tap a point to preselect it, then tap the same point to place. Drag to pan; use the wheel or two fingers to zoom.',
  'rules.four':
    'Unfinished games are saved automatically, so you can continue after a refresh or on a later visit. A decided game is settled and is not resumable. Undo as often as you like; only the current game is kept.',
  'rules.close': 'Got it',

  'notice.engine': 'Engine did not answer, played a random move',
}

const MESSAGES: Record<Locale, Record<MessageKey, string>> = { zh: ZH, en: EN }

const STORAGE_KEY = 'gomoku.locale'

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'zh' || saved === 'en') return saved
    return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
  } catch {
    return 'zh'
  }
}

export const locale = ref<Locale>(initialLocale())

export function setLocale(next: Locale): void {
  locale.value = next
  try {
    localStorage.setItem(STORAGE_KEY, next)
    document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en'
  } catch {
    /* storage may be unavailable in private mode */
  }
}

/** Reactive translator: re-evaluates when the locale changes. */
export const t = (key: MessageKey, params?: Record<string, string | number>): string => {
  const table = MESSAGES[locale.value]
  let text = table[key] ?? key
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      text = text.split(`{${name}}`).join(String(value))
    }
  }
  return text
}
