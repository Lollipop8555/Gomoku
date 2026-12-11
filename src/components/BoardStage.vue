<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { BLACK, BOARD_SIZE, CELL_COUNT, type Player } from '../game/types'

const props = defineProps<{
  cells: Int8Array
  preselect: number | null
  lastMove: number | null
  winLine: number[]
  turn: Player
  interactive: boolean
  /** Move number (1-based) per board index, shown on the stones during replay. */
  numbers?: Map<number, number> | null
  /** Leave room for the move-list sidebar on wide screens. */
  sidePanel?: boolean
}>()

const emit = defineEmits<{
  pick: [index: number]
  clear: []
}>()

const CELL = 46
const PAD = 38
const BOARD_PX = PAD * 2 + CELL * (BOARD_SIZE - 1)
const STONE_R = CELL * 0.43
const STARS = [
  [3, 3],
  [3, 11],
  [11, 3],
  [11, 11],
  [7, 7],
] as const
const LETTERS = 'ABCDEFGHJKLMNOP'

const hostRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

const view = { scale: 1, x: 0, y: 0 }
let dpr = 1
let width = 0
let height = 0
let fitScale = 1
let sized = false
let userAdjusted = false
let placedAt = 0
let frame = 0
let hover: number | null = null
let resizeObserver: ResizeObserver | null = null

const pointers = new Map<number, { x: number; y: number }>()
let gesture: { moved: boolean; startX: number; startY: number; time: number } | null = null
let pinch: { distance: number; worldX: number; worldY: number; scale: number } | null = null
let panLast: { x: number; y: number } | null = null

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

function pointX(index: number): number {
  return PAD + (index % BOARD_SIZE) * CELL
}

function pointY(index: number): number {
  return PAD + Math.floor(index / BOARD_SIZE) * CELL
}

function localPoint(event: { clientX: number; clientY: number }): { x: number; y: number } {
  const canvas = canvasRef.value
  if (!canvas) return { x: 0, y: 0 }
  const rect = canvas.getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

function cellAt(x: number, y: number): number | null {
  const worldX = (x - view.x) / view.scale
  const worldY = (y - view.y) / view.scale
  const col = Math.round((worldX - PAD) / CELL)
  const row = Math.round((worldY - PAD) / CELL)
  if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return null
  const distance = Math.hypot(worldX - (PAD + col * CELL), worldY - (PAD + row * CELL))
  if (distance > CELL * 0.62) return null
  return row * BOARD_SIZE + col
}

/* ------------------------------------------------------------------ */
/* View transform                                                     */
/* ------------------------------------------------------------------ */

/** Space kept free for the floating islands around the board. */
function insets(): { top: number; bottom: number; left: number; right: number } {
  if (width < 640) {
    return { top: 80, bottom: 96, left: 14, right: 14 }
  }
  // On wide screens the move list is a right sidebar; shift the board left
  // instead of covering it.
  const panel = props.sidePanel && width >= 1024 ? 316 : 0
  return { top: 98, bottom: 104, left: 30, right: 30 + panel }
}

function safeArea(): { x: number; y: number; w: number; h: number } {
  const pad = insets()
  return {
    x: pad.left,
    y: pad.top,
    w: Math.max(1, width - pad.left - pad.right),
    h: Math.max(1, height - pad.top - pad.bottom),
  }
}

function clampView(): void {
  const board = BOARD_PX * view.scale
  const area = safeArea()
  if (board <= area.w) {
    view.x = area.x + (area.w - board) / 2
  } else {
    view.x = clamp(view.x, width - board - 24, 24)
  }
  if (board <= area.h) {
    view.y = area.y + (area.h - board) / 2
  } else {
    view.y = clamp(view.y, height - board - 24, 24)
  }
}

function resetView(): void {
  userAdjusted = false
  const area = safeArea()
  view.scale = fitScale
  view.x = area.x + (area.w - BOARD_PX * view.scale) / 2
  view.y = area.y + (area.h - BOARD_PX * view.scale) / 2
  requestDraw()
}

function zoomAt(px: number, py: number, factor: number): void {
  const worldX = (px - view.x) / view.scale
  const worldY = (py - view.y) / view.scale
  const next = clamp(view.scale * factor, fitScale * 0.72, fitScale * 3.6)
  view.scale = next
  view.x = px - worldX * next
  view.y = py - worldY * next
  userAdjusted = true
  clampView()
  requestDraw()
}

function zoomBy(factor: number): void {
  zoomAt(width / 2, height / 2, factor)
}

/* ------------------------------------------------------------------ */
/* Rendering                                                          */
/* ------------------------------------------------------------------ */

function requestDraw(): void {
  if (frame) return
  frame = requestAnimationFrame(tick)
}

function tick(now: number): void {
  frame = 0
  draw(now)
  const dropping = now - placedAt < 200
  if (props.preselect !== null || dropping) requestDraw()
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function drawStone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  player: number,
  radius: number,
  options: { alpha?: number; pop?: number; shadow?: boolean } = {},
): void {
  const { alpha = 1, pop = 1, shadow = true } = options

  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.translate(x, y)
  ctx.scale(pop, pop)

  if (shadow) {
    ctx.shadowColor = 'rgba(43, 58, 64, 0.30)'
    ctx.shadowBlur = 9
    ctx.shadowOffsetY = 3
  }

  const body = ctx.createRadialGradient(
    -radius * 0.36,
    -radius * 0.42,
    radius * 0.1,
    0,
    0,
    radius * 1.15,
  )
  if (player === BLACK) {
    body.addColorStop(0, '#7b8c96')
    body.addColorStop(0.42, '#3b4d57')
    body.addColorStop(1, '#1d2930')
  } else {
    body.addColorStop(0, '#ffffff')
    body.addColorStop(0.55, '#fbf7ec')
    body.addColorStop(1, '#ded6c2')
  }

  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.fillStyle = body
  ctx.fill()

  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetY = 0

  ctx.beginPath()
  ctx.arc(0, 0, radius - 0.5, 0, Math.PI * 2)
  ctx.strokeStyle =
    player === BLACK ? 'rgba(255, 255, 255, 0.14)' : 'rgba(120, 118, 100, 0.26)'
  ctx.lineWidth = Math.max(0.7, radius * 0.055)
  ctx.stroke()

  const shine = ctx.createRadialGradient(
    -radius * 0.34,
    -radius * 0.4,
    0,
    -radius * 0.34,
    -radius * 0.4,
    radius * 0.62,
  )
  shine.addColorStop(
    0,
    player === BLACK ? 'rgba(255, 255, 255, 0.30)' : 'rgba(255, 255, 255, 0.92)',
  )
  shine.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.fillStyle = shine
  ctx.fill()

  ctx.restore()
}

function drawBoard(ctx: CanvasRenderingContext2D): void {
  ctx.save()
  ctx.shadowColor = 'rgba(52, 72, 74, 0.22)'
  ctx.shadowBlur = 26
  ctx.shadowOffsetY = 10
  roundRect(ctx, 0, 0, BOARD_PX, BOARD_PX, 28)
  const paper = ctx.createLinearGradient(0, 0, BOARD_PX, BOARD_PX)
  paper.addColorStop(0, '#faf7ee')
  paper.addColorStop(0.52, '#f3f2e6')
  paper.addColorStop(1, '#e6efe8')
  ctx.fillStyle = paper
  ctx.fill()
  ctx.restore()

  ctx.save()
  roundRect(ctx, 0.5, 0.5, BOARD_PX - 1, BOARD_PX - 1, 28)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()
}

function drawGrid(ctx: CanvasRenderingContext2D): void {
  const start = PAD
  const end = PAD + (BOARD_SIZE - 1) * CELL
  const hair = Math.max(0.75, 1 / view.scale)

  ctx.strokeStyle = 'rgba(104, 128, 126, 0.34)'
  ctx.lineWidth = hair
  ctx.beginPath()
  for (let i = 0; i < BOARD_SIZE; i += 1) {
    const offset = PAD + i * CELL
    ctx.moveTo(start, offset)
    ctx.lineTo(end, offset)
    ctx.moveTo(offset, start)
    ctx.lineTo(offset, end)
  }
  ctx.stroke()

  ctx.strokeStyle = 'rgba(104, 128, 126, 0.6)'
  ctx.lineWidth = hair * 1.4
  ctx.strokeRect(start, start, end - start, end - start)

  ctx.fillStyle = 'rgba(104, 128, 126, 0.6)'
  for (const [r, c] of STARS) {
    ctx.beginPath()
    ctx.arc(PAD + c * CELL, PAD + r * CELL, CELL * 0.075, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawCoordinates(ctx: CanvasRenderingContext2D): void {
  const fontSize = CELL * 0.3
  ctx.fillStyle = 'rgba(96, 118, 116, 0.62)'
  ctx.font = `${fontSize}px "Avenir Next", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const end = PAD + (BOARD_SIZE - 1) * CELL
  for (let i = 0; i < BOARD_SIZE; i += 1) {
    ctx.fillText(LETTERS[i] ?? '', PAD + i * CELL, end + PAD * 0.62)
    ctx.fillText(String(BOARD_SIZE - i), PAD * 0.5, PAD + i * CELL)
  }
}

function drawWinLine(ctx: CanvasRenderingContext2D): void {
  if (props.winLine.length < 2) return
  const first = props.winLine[0]
  const last = props.winLine[props.winLine.length - 1]
  const x1 = pointX(first)
  const y1 = pointY(first)
  const x2 = pointX(last)
  const y2 = pointY(last)

  ctx.save()
  ctx.lineCap = 'round'
  ctx.strokeStyle = 'rgba(185, 115, 127, 0.22)'
  ctx.lineWidth = CELL * 0.24
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(185, 115, 127, 0.9)'
  ctx.lineWidth = CELL * 0.09
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
  ctx.restore()
}

function drawMoveNumber(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  player: number,
  number: number,
): void {
  const text = String(number)
  const size = CELL * (text.length >= 3 ? 0.29 : text.length === 2 ? 0.34 : 0.38)
  ctx.save()
  ctx.font = `600 ${size}px "Avenir Next", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle =
    player === BLACK ? 'rgba(255, 252, 243, 0.94)' : 'rgba(45, 63, 70, 0.9)'
  ctx.fillText(text, x, y + size * 0.04)
  ctx.restore()
}

function draw(now: number): void {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)

  ctx.save()
  ctx.translate(view.x, view.y)
  ctx.scale(view.scale, view.scale)

  drawBoard(ctx)
  drawGrid(ctx)
  drawCoordinates(ctx)

  const dropAge = now - placedAt

  for (let index = 0; index < CELL_COUNT; index += 1) {
    const player = props.cells[index]
    if (!player) continue
    let pop = 1
    if (index === props.lastMove && dropAge < 200) {
      pop = 0.86 + 0.14 * easeOutCubic(dropAge / 200)
    }
    drawStone(ctx, pointX(index), pointY(index), player, STONE_R, { pop })

    const number = props.numbers?.get(index)
    if (number !== undefined) {
      drawMoveNumber(ctx, pointX(index), pointY(index), player, number)
    }
  }

  if (
    props.lastMove !== null &&
    props.winLine.length === 0 &&
    props.cells[props.lastMove]
  ) {
    const x = pointX(props.lastMove)
    const y = pointY(props.lastMove)
    ctx.beginPath()
    ctx.arc(x, y, STONE_R + CELL * 0.07, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(185, 115, 127, 0.8)'
    ctx.lineWidth = Math.max(1, 2 / view.scale)
    ctx.stroke()
  }

  if (hover !== null && props.interactive && props.cells[hover] === 0) {
    ctx.beginPath()
    ctx.arc(pointX(hover), pointY(hover), CELL * 0.16, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(77, 102, 104, 0.28)'
    ctx.lineWidth = Math.max(0.8, 1.5 / view.scale)
    ctx.stroke()
  }

  if (props.preselect !== null && props.interactive && props.cells[props.preselect] === 0) {
    const x = pointX(props.preselect)
    const y = pointY(props.preselect)

    drawStone(ctx, x, y, props.turn, STONE_R, { alpha: 0.42, shadow: false })

    const pulse = 0.5 + 0.5 * Math.sin(now / 380)
    ctx.beginPath()
    ctx.arc(x, y, STONE_R + CELL * 0.1 + pulse * CELL * 0.05, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(185, 115, 127, ${0.55 + pulse * 0.35})`
    ctx.lineWidth = Math.max(1.2, 2.4 / view.scale)
    ctx.stroke()
  }

  drawWinLine(ctx)
  ctx.restore()
}

/* ------------------------------------------------------------------ */
/* Sizing                                                             */
/* ------------------------------------------------------------------ */

function resize(): void {
  const host = hostRef.value
  const canvas = canvasRef.value
  if (!host || !canvas) return

  const rect = host.getBoundingClientRect()
  width = Math.max(1, rect.width)
  height = Math.max(1, rect.height)
  dpr = Math.min(window.devicePixelRatio || 1, 2.5)

  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`

  const area = safeArea()
  fitScale = Math.max(0.05, Math.min(area.w / BOARD_PX, area.h / BOARD_PX))

  if (!sized) {
    sized = true
    resetView()
  } else if (!userAdjusted) {
    resetView()
  } else {
    view.scale = clamp(view.scale, fitScale * 0.72, fitScale * 3.6)
    clampView()
    requestDraw()
  }
}

/* ------------------------------------------------------------------ */
/* Gestures                                                           */
/* ------------------------------------------------------------------ */

function startPinch(): void {
  const values = [...pointers.values()]
  if (values.length < 2) return
  const [a, b] = values
  const midX = (a.x + b.x) / 2
  const midY = (a.y + b.y) / 2
  pinch = {
    distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    worldX: (midX - view.x) / view.scale,
    worldY: (midY - view.y) / view.scale,
    scale: view.scale,
  }
  gesture = null
}

function onPointerDown(event: PointerEvent): void {
  const canvas = canvasRef.value
  if (!canvas) return
  try {
    canvas.setPointerCapture(event.pointerId)
  } catch {
    /* ignore */
  }

  const point = localPoint(event)
  pointers.set(event.pointerId, point)

  if (pointers.size === 1) {
    gesture = {
      moved: false,
      startX: event.clientX,
      startY: event.clientY,
      time: performance.now(),
    }
    panLast = point
  } else if (pointers.size === 2) {
    startPinch()
  }
}

function onPointerMove(event: PointerEvent): void {
  const point = localPoint(event)

  if (!pointers.has(event.pointerId)) {
    if (event.pointerType === 'mouse') {
      const next = cellAt(point.x, point.y)
      if (next !== hover) {
        hover = next
        requestDraw()
      }
    }
    return
  }

  pointers.set(event.pointerId, point)

  if (pointers.size >= 2 && pinch) {
    const values = [...pointers.values()]
    const [a, b] = values
    const midX = (a.x + b.x) / 2
    const midY = (a.y + b.y) / 2
    const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
    const next = clamp(
      (pinch.scale * distance) / pinch.distance,
      fitScale * 0.72,
      fitScale * 3.6,
    )
    view.scale = next
    view.x = midX - pinch.worldX * next
    view.y = midY - pinch.worldY * next
    userAdjusted = true
    clampView()
    requestDraw()
    return
  }

  if (gesture) {
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY
    if (!gesture.moved && Math.hypot(dx, dy) > 7) gesture.moved = true
    if (gesture.moved && panLast) {
      view.x += point.x - panLast.x
      view.y += point.y - panLast.y
      userAdjusted = true
      clampView()
      requestDraw()
    }
    panLast = point
  }
}

function onPointerUp(event: PointerEvent): void {
  const point = pointers.get(event.pointerId)
  const single = pointers.size === 1
  pointers.delete(event.pointerId)

  if (pointers.size === 0) {
    if (gesture && !gesture.moved && single && point && performance.now() - gesture.time < 600) {
      const index = cellAt(point.x, point.y)
      if (index === null) emit('clear')
      else emit('pick', index)
    }
    gesture = null
    pinch = null
    panLast = null
    return
  }

  if (pointers.size === 1) {
    pinch = null
    gesture = null
    const [remaining] = [...pointers.values()]
    panLast = remaining
  }
}

function onPointerLeave(): void {
  if (hover !== null) {
    hover = null
    requestDraw()
  }
}

function onWheel(event: WheelEvent): void {
  const point = localPoint(event)
  const factor = Math.exp(-event.deltaY * 0.0015)
  zoomAt(point.x, point.y, factor)
}

/* ------------------------------------------------------------------ */
/* Lifecycle                                                          */
/* ------------------------------------------------------------------ */

onMounted(() => {
  const host = hostRef.value
  if (host) {
    resizeObserver = new ResizeObserver(() => resize())
    resizeObserver.observe(host)
  }
  resize()
  window.addEventListener('resize', resize)
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('resize', resize)
  if (frame) cancelAnimationFrame(frame)
})

watch(
  () => props.lastMove,
  () => {
    placedAt = performance.now()
    requestDraw()
  },
)

watch(
  () => props.sidePanel,
  () => {
    userAdjusted = false
    resize()
  },
)

watch(
  () => [props.cells, props.preselect, props.winLine, props.interactive, props.numbers],
  () => requestDraw(),
)

defineExpose({ zoomBy, resetView })
</script>

<template>
  <div ref="hostRef" class="absolute inset-0">
    <canvas
      ref="canvasRef"
      class="block h-full w-full touch-none select-none"
      :class="interactive ? 'cursor-crosshair' : 'cursor-grab'"
      @wheel.prevent="onWheel"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @pointerleave="onPointerLeave"
      @contextmenu.prevent
    />
  </div>
</template>
