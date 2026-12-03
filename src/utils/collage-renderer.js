function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val))
}

function getBoundingBox(points) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  return {
    x: minX,
    y: minY,
    w: Math.max(1, maxX - minX),
    h: Math.max(1, maxY - minY),
  }
}

function polygonSignedArea(points) {
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    area += a.x * b.y - b.x * a.y
  }
  return area / 2
}

function isBoundaryEdge(normA, normB) {
  const eps = 0.002
  if (normA[0] <= eps && normB[0] <= eps) return true
  if (normA[0] >= 1 - eps && normB[0] >= 1 - eps) return true
  if (normA[1] <= eps && normB[1] <= eps) return true
  if (normA[1] >= 1 - eps && normB[1] >= 1 - eps) return true
  return false
}

function intersectLines(p1, d1, p2, d2) {
  const det = d1.x * d2.y - d1.y * d2.x
  if (Math.abs(det) < 1e-6) {
    return { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }
  }
  const dx = p2.x - p1.x
  const dy = p2.y - p1.y
  const t = (dx * d2.y - dy * d2.x) / det
  return {
    x: p1.x + t * d1.x,
    y: p1.y + t * d1.y,
  }
}

// 对任意凸多边形进行平行内缩，非画布边界的共享斜边按 halfGap 内缩
function insetConvexPolygon(normPoints, contentX, contentY, contentW, contentH, halfGap) {
  const rawPts = normPoints.map(([px, py]) => ({
    x: contentX + px * contentW,
    y: contentY + py * contentH,
  }))

  let orderedNorm = normPoints.slice()
  let orderedPts = rawPts.slice()
  if (polygonSignedArea(orderedPts) < 0) {
    orderedPts.reverse()
    orderedNorm.reverse()
  }

  if (halfGap <= 0.1 || orderedPts.length < 3) {
    return orderedPts
  }

  const n = orderedPts.length
  const shiftedLines = []
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const a = orderedPts[i]
    const b = orderedPts[j]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    // 顺时针方向下，屏幕坐标系内法线为 (-dy/len, dx/len)
    const nx = -dy / len
    const ny = dx / len
    const offset = isBoundaryEdge(orderedNorm[i], orderedNorm[j]) ? 0 : halfGap
    shiftedLines.push({
      p: { x: a.x + nx * offset, y: a.y + ny * offset },
      d: { x: dx / len, y: dy / len },
    })
  }

  const insetPts = []
  for (let i = 0; i < n; i++) {
    const prev = shiftedLines[(i - 1 + n) % n]
    const curr = shiftedLines[i]
    insetPts.push(intersectLines(prev.p, prev.d, curr.p, curr.d))
  }

  // 安全检查：若内缩过大导致面积反转或过小，回退为向质心温和缩放
  const rawArea = Math.abs(polygonSignedArea(orderedPts))
  const insetArea = polygonSignedArea(insetPts)
  if (insetArea < rawArea * 0.04) {
    let cx = 0
    let cy = 0
    for (let i = 0; i < n; i++) {
      cx += orderedPts[i].x
      cy += orderedPts[i].y
    }
    cx /= n
    cy /= n
    const box = getBoundingBox(orderedPts)
    const shrink = clamp(1 - (halfGap * 2) / Math.max(10, Math.min(box.w, box.h)), 0.25, 1)
    return orderedPts.map((p) => ({
      x: cx + (p.x - cx) * shrink,
      y: cy + (p.y - cy) * shrink,
    }))
  }

  return insetPts
}

function getStarPoints(x, y, w, h) {
  const side = Math.min(w, h)
  const cx = x + w / 2
  const cy = y + h * 0.525
  const outerR = side * 0.49
  const innerR = side * 0.23
  const pts = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    pts.push({
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    })
  }
  return pts
}

function getHexagonPoints(x, y, w, h) {
  const side = Math.min(w, h)
  const cx = x + w / 2
  const cy = y + h / 2
  const r = side * 0.49
  const pts = []
  for (let i = 0; i < 6; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 3
    pts.push({
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    })
  }
  return pts
}

function getTrianglePoints(x, y, w, h, down = false) {
  if (down) {
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w / 2, y: y + h },
    ]
  }
  return [
    { x: x + w / 2, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ]
}

function getDiamondPoints(x, y, w, h) {
  return [
    { x: x + w / 2, y },
    { x: x + w, y: y + h / 2 },
    { x: x + w / 2, y: y + h },
    { x, y: y + h / 2 },
  ]
}

function getInscribedSquareBox(x, y, w, h) {
  const side = Math.min(w, h)
  return {
    x: x + (w - side) / 2,
    y: y + (h - side) / 2,
    w: side,
    h: side,
  }
}

export function computeSlotGeometries(layout, canvasW, canvasH, outerPadding = 20, innerGap = 14, borderRadius = 16) {
  if (!layout || !Array.isArray(layout.slots)) return []

  const refSize = Math.min(canvasW, canvasH)
  const scale = refSize / 1000
  const padPx = clamp((Number(outerPadding) || 0) * scale * 1.4, 0, refSize * 0.22)
  const gapPx = clamp((Number(innerGap) || 0) * scale * 1.4, 0, refSize * 0.16)
  const radiusPx = Math.max(0, (Number(borderRadius) || 0) * scale * 1.5)

  const contentX = padPx
  const contentY = padPx
  const contentW = Math.max(20, canvasW - padPx * 2)
  const contentH = Math.max(20, canvasH - padPx * 2)

  return layout.slots.map((slot, index) => {
    const shape = slot.shape || 'rect'
    if (shape === 'polygon' && Array.isArray(slot.polygon)) {
      const pts = insetConvexPolygon(slot.polygon, contentX, contentY, contentW, contentH, gapPx / 2)
      const box = getBoundingBox(pts)
      return {
        index,
        shape: 'polygon',
        points: pts,
        box,
        drawBox: box,
        radiusPx,
        floating: Boolean(slot.floating),
        scale,
        gapPx,
      }
    }

    const rawX = contentX + slot.x * contentW
    const rawY = contentY + slot.y * contentH
    const rawW = slot.w * contentW
    const rawH = slot.h * contentH

    let bx = rawX
    let by = rawY
    let bw = rawW
    let bh = rawH

    if (!slot.floating) {
      const eps = 0.002
      const half = gapPx / 2
      const insetL = slot.x <= eps ? 0 : half
      const insetR = slot.x + slot.w >= 1 - eps ? 0 : half
      const insetT = slot.y <= eps ? 0 : half
      const insetB = slot.y + slot.h >= 1 - eps ? 0 : half

      const minBox = 12 * scale
      bw = Math.max(minBox, rawW - insetL - insetR)
      bh = Math.max(minBox, rawH - insetT - insetB)
      bx = rawX + insetL
      by = rawY + insetT
      if (rawW - insetL - insetR < minBox) {
        bx = rawX + (rawW - minBox) / 2
      }
      if (rawH - insetT - insetB < minBox) {
        by = rawY + (rawH - minBox) / 2
      }
    }

    const box = { x: bx, y: by, w: bw, h: bh }
    let drawBox = box
    let points = null

    if (shape === 'circle' || shape === 'heart' || shape === 'star' || shape === 'hexagon') {
      drawBox = getInscribedSquareBox(bx, by, bw, bh)
    }

    if (shape === 'star') {
      points = getStarPoints(drawBox.x, drawBox.y, drawBox.w, drawBox.h)
    } else if (shape === 'hexagon') {
      points = getHexagonPoints(drawBox.x, drawBox.y, drawBox.w, drawBox.h)
    } else if (shape === 'triangle') {
      points = getTrianglePoints(bx, by, bw, bh, false)
    } else if (shape === 'triangleDown') {
      points = getTrianglePoints(bx, by, bw, bh, true)
    } else if (shape === 'diamond') {
      points = getDiamondPoints(bx, by, bw, bh)
    }

    return {
      index,
      shape,
      points,
      box,
      drawBox,
      radiusPx,
      floating: Boolean(slot.floating),
      scale,
      gapPx,
    }
  })
}

function traceRoundedRect(ctx, x, y, w, h, r) {
  const radius = clamp(r, 0, Math.min(w, h) / 2)
  ctx.beginPath()
  if (radius <= 0.5) {
    ctx.rect(x, y, w, h)
    ctx.closePath()
    return
  }
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function traceRoundedPolygon(ctx, points, r) {
  if (!points || points.length < 3) return
  const n = points.length
  if (r <= 0.5) {
    ctx.beginPath()
    ctx.moveTo(points[0].x, points[0].y)
    for (let i = 1; i < n; i++) {
      ctx.lineTo(points[i].x, points[i].y)
    }
    ctx.closePath()
    return
  }

  ctx.beginPath()
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n]
    const curr = points[i]
    const next = points[(i + 1) % n]

    const v1x = prev.x - curr.x
    const v1y = prev.y - curr.y
    const v2x = next.x - curr.x
    const v2y = next.y - curr.y
    const len1 = Math.hypot(v1x, v1y) || 1
    const len2 = Math.hypot(v2x, v2y) || 1

    const d = Math.min(r, len1 * 0.45, len2 * 0.45)
    const t1x = curr.x + (v1x / len1) * d
    const t1y = curr.y + (v1y / len1) * d
    const t2x = curr.x + (v2x / len2) * d
    const t2y = curr.y + (v2y / len2) * d

    if (i === 0) {
      ctx.moveTo(t1x, t1y)
    } else {
      ctx.lineTo(t1x, t1y)
    }
    ctx.quadraticCurveTo(curr.x, curr.y, t2x, t2y)
  }
  ctx.closePath()
}

function traceHeart(ctx, x, y, w, h) {
  const px = (nx) => x + nx * w
  const py = (ny) => y + ny * h
  ctx.beginPath()
  ctx.moveTo(px(0.5), py(0.28))
  ctx.bezierCurveTo(px(0.5), py(0.12), px(0.30), py(0.04), px(0.18), py(0.08))
  ctx.bezierCurveTo(px(0.02), py(0.14), px(0.02), py(0.40), px(0.10), py(0.56))
  ctx.bezierCurveTo(px(0.18), py(0.72), px(0.36), py(0.84), px(0.50), py(0.96))
  ctx.bezierCurveTo(px(0.64), py(0.84), px(0.82), py(0.72), px(0.90), py(0.56))
  ctx.bezierCurveTo(px(0.98), py(0.40), px(0.98), py(0.14), px(0.82), py(0.08))
  ctx.bezierCurveTo(px(0.70), py(0.04), px(0.50), py(0.12), px(0.50), py(0.28))
  ctx.closePath()
}

export function traceSlotPath(ctx, geom) {
  const { shape, drawBox, points, radiusPx } = geom
  if (shape === 'rect') {
    traceRoundedRect(ctx, drawBox.x, drawBox.y, drawBox.w, drawBox.h, radiusPx)
  } else if (shape === 'circle') {
    ctx.beginPath()
    ctx.arc(
      drawBox.x + drawBox.w / 2,
      drawBox.y + drawBox.h / 2,
      Math.min(drawBox.w, drawBox.h) / 2,
      0,
      Math.PI * 2
    )
    ctx.closePath()
  } else if (shape === 'heart') {
    traceHeart(ctx, drawBox.x, drawBox.y, drawBox.w, drawBox.h)
  } else if (shape === 'star') {
    traceRoundedPolygon(ctx, points, radiusPx * 0.45)
  } else if (points && points.length >= 3) {
    traceRoundedPolygon(ctx, points, radiusPx)
  } else {
    traceRoundedRect(ctx, drawBox.x, drawBox.y, drawBox.w, drawBox.h, radiusPx)
  }
}

export function getImageDrawMetrics(imgW, imgH, box, slotState = {}) {
  const safeW = Math.max(1, imgW || 1)
  const safeH = Math.max(1, imgH || 1)
  const baseScale = Math.max(box.w / safeW, box.h / safeH)
  const userScale = clamp(Number(slotState.scale) || 1, 1, 3.5)
  const actualScale = baseScale * userScale
  const drawW = safeW * actualScale
  const drawH = safeH * actualScale
  const maxOffsetX = Math.max(0, (drawW - box.w) / 2)
  const maxOffsetY = Math.max(0, (drawH - box.h) / 2)
  const offsetX = clamp(Number(slotState.offsetX) || 0, -1, 1)
  const offsetY = clamp(Number(slotState.offsetY) || 0, -1, 1)
  const cx = box.x + box.w / 2 + offsetX * maxOffsetX
  const cy = box.y + box.h / 2 + offsetY * maxOffsetY
  return {
    drawX: cx - drawW / 2,
    drawY: cy - drawH / 2,
    drawW,
    drawH,
    maxOffsetX,
    maxOffsetY,
  }
}

function pointInPolygon(x, y, points) {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i].x
    const yi = points[i].y
    const xj = points[j].x
    const yj = points[j].y
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi
    if (intersect) inside = !inside
  }
  return inside
}

export function hitTestSlot(geometries, x, y) {
  if (!Array.isArray(geometries)) return -1
  // 逆序检测，确保浮在最上层的异形槽位优先响应点击
  for (let i = geometries.length - 1; i >= 0; i--) {
    const g = geometries[i]
    if (g.shape === 'circle') {
      const cx = g.drawBox.x + g.drawBox.w / 2
      const cy = g.drawBox.y + g.drawBox.h / 2
      const r = Math.min(g.drawBox.w, g.drawBox.h) / 2
      if (Math.hypot(x - cx, y - cy) <= r) return g.index
    } else if (g.points && g.points.length >= 3) {
      if (pointInPolygon(x, y, g.points)) return g.index
    } else {
      const b = g.drawBox
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        return g.index
      }
    }
  }
  return -1
}

export function renderCollage(ctx, canvasW, canvasH, options) {
  const {
    layout,
    images = [],
    imageCache = {},
    bgColor = '#ffffff',
    outerPadding = 20,
    innerGap = 14,
    borderRadius = 16,
    activeSlotIndex = -1,
    swapSourceIndex = -1,
    isExport = false,
  } = options

  ctx.clearRect(0, 0, canvasW, canvasH)

  const isTransparent = bgColor === 'transparent'
  if (!isTransparent) {
    ctx.fillStyle = bgColor || '#ffffff'
    ctx.fillRect(0, 0, canvasW, canvasH)
  }

  const geometries = computeSlotGeometries(layout, canvasW, canvasH, outerPadding, innerGap, borderRadius)

  for (let i = 0; i < geometries.length; i++) {
    const geom = geometries[i]
    const imgItem = images[i]

    // 浮动前景异形：先在下方绘制描边间隔，使前景异形与底图自然分离
    if (geom.floating) {
      ctx.save()
      traceSlotPath(ctx, geom)
      const strokeW = Math.max(geom.gapPx, 6 * geom.scale)
      if (strokeW > 0.5) {
        ctx.lineJoin = 'round'
        ctx.lineCap = 'round'
        ctx.lineWidth = strokeW * 2
        ctx.strokeStyle = isTransparent ? '#ffffff' : bgColor
        ctx.stroke()
      }
      ctx.restore()
    }

    ctx.save()
    traceSlotPath(ctx, geom)
    ctx.clip()

    const cachedImg = imgItem && imgItem.path ? imageCache[imgItem.path] : null
    if (cachedImg) {
      const m = getImageDrawMetrics(imgItem.width || cachedImg.width, imgItem.height || cachedImg.height, geom.drawBox, imgItem)
      ctx.drawImage(cachedImg, m.drawX, m.drawY, m.drawW, m.drawH)
    } else {
      ctx.fillStyle = '#e2e8f0'
      ctx.fillRect(geom.drawBox.x, geom.drawBox.y, geom.drawBox.w, geom.drawBox.h)
    }
    ctx.restore()
  }

  // 仅在预览状态绘制当前选中 / 交换源高亮框
  if (!isExport) {
    const highlightIdx = swapSourceIndex >= 0 ? swapSourceIndex : activeSlotIndex
    if (highlightIdx >= 0 && geometries[highlightIdx]) {
      const geom = geometries[highlightIdx]
      ctx.save()
      traceSlotPath(ctx, geom)
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.lineWidth = 4
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
      ctx.lineWidth = 2.5
      ctx.strokeStyle = swapSourceIndex >= 0 ? '#0ea5e9' : '#ff6e30'
      if (swapSourceIndex >= 0) {
        ctx.setLineDash([6, 4])
      }
      ctx.stroke()
      ctx.restore()
    }
  }

  return geometries
}
