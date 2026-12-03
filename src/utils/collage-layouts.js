export const ASPECT_RATIOS = [
  { id: '1:1', label: '1:1', desc: '正方形', w: 1, h: 1 },
  { id: '3:4', label: '3:4', desc: '小红书', w: 3, h: 4 },
  { id: '4:3', label: '4:3', desc: '横屏图', w: 4, h: 3 },
  { id: '9:16', label: '9:16', desc: '竖屏海报', w: 9, h: 16 },
  { id: '16:9', label: '16:9', desc: '宽屏封面', w: 16, h: 9 },
  { id: '2:3', label: '2:3', desc: '经典竖版', w: 2, h: 3 },
]

export const EXPORT_QUALITIES = [
  { id: 'standard', label: '标清', size: 1200, desc: '1200px · 极速' },
  { id: 'high', label: '高清', size: 1800, desc: '1800px · 推荐' },
  { id: 'ultra', label: '超清', size: 2400, desc: '2400px · 印刷级' },
]

export const BG_COLOR_PRESETS = [
  { value: 'transparent', label: '透明', isTransparent: true },
  { value: '#ffffff', label: '纯白' },
  { value: '#fdf8f3', label: '奶杏' },
  { value: '#f1f5f9', label: '浅灰' },
  { value: '#1e2538', label: '深蓝灰' },
  { value: '#000000', label: '纯黑' },
  { value: '#ffe4e6', label: '樱花粉' },
  { value: '#ffedd5', label: '蜜桃橙' },
  { value: '#fef3c7', label: '奶油黄' },
  { value: '#dcfce7', label: '薄荷绿' },
  { value: '#e0f2fe', label: '晴空蓝' },
  { value: '#ede9fe', label: '香芋紫' },
  { value: '#ff6e30', label: '活力橙' },
  { value: '#e11d48', label: '玫瑰红' },
  { value: '#0f172a', label: '曜石黑' },
]

// 缩略图 CSS clip-path（兼容 iOS & Android WebView）
const SHAPE_CLIP_MAP = {
  triangle: 'polygon(50% 6%, 95% 94%, 5% 94%)',
  triangleDown: 'polygon(5% 6%, 95% 6%, 50% 94%)',
  diamond: 'polygon(50% 4%, 96% 50%, 50% 96%, 4% 50%)',
  hexagon: 'polygon(50% 3%, 93% 26%, 93% 74%, 50% 97%, 7% 74%, 7% 26%)',
  star: 'polygon(50% 2%, 63% 35%, 98% 36%, 70% 57%, 80% 92%, 50% 71%, 20% 92%, 30% 57%, 2% 36%, 37% 35%)',
  heart: 'polygon(50% 28%, 62% 10%, 82% 8%, 95% 22%, 95% 44%, 84% 64%, 50% 95%, 16% 64%, 5% 44%, 5% 22%, 18% 8%, 38% 10%)',
}

function rectSlot(x, y, w, h, shape = 'rect', extra = {}) {
  return { x, y, w, h, shape, ...extra }
}

function polySlot(points, extra = {}) {
  let minX = 1
  let minY = 1
  let maxX = 0
  let maxY = 0
  for (let i = 0; i < points.length; i++) {
    const [px, py] = points[i]
    if (px < minX) minX = px
    if (py < minY) minY = py
    if (px > maxX) maxX = px
    if (py > maxY) maxY = py
  }
  return {
    x: minX,
    y: minY,
    w: Math.max(0.01, maxX - minX),
    h: Math.max(0.01, maxY - minY),
    shape: 'polygon',
    polygon: points,
    ...extra,
  }
}

function gridSlots(cols, rows, shape = 'rect') {
  const slots = []
  const w = 1 / cols
  const h = 1 / rows
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      slots.push(rectSlot(c * w, r * h, w, h, shape))
    }
  }
  return slots
}

function rowCountsSlots(rowCounts, shape = 'rect') {
  const slots = []
  const rows = rowCounts.length
  const h = 1 / rows
  for (let r = 0; r < rows; r++) {
    const cols = rowCounts[r]
    const w = 1 / cols
    for (let c = 0; c < cols; c++) {
      slots.push(rectSlot(c * w, r * h, w, h, shape))
    }
  }
  return slots
}

function colCountsSlots(colCounts, shape = 'rect') {
  const slots = []
  const cols = colCounts.length
  const w = 1 / cols
  for (let c = 0; c < cols; c++) {
    const rows = colCounts[c]
    const h = 1 / rows
    for (let r = 0; r < rows; r++) {
      slots.push(rectSlot(c * w, r * h, w, h, shape))
    }
  }
  return slots
}

function heroAndGridSlots(pos, ratio, restCols, restRows, shape = 'rect') {
  const slots = []
  if (pos === 'left') {
    slots.push(rectSlot(0, 0, ratio, 1, shape))
    const rw = (1 - ratio) / restCols
    const rh = 1 / restRows
    for (let r = 0; r < restRows; r++) {
      for (let c = 0; c < restCols; c++) {
        slots.push(rectSlot(ratio + c * rw, r * rh, rw, rh, shape))
      }
    }
  } else if (pos === 'right') {
    const rw = (1 - ratio) / restCols
    const rh = 1 / restRows
    for (let r = 0; r < restRows; r++) {
      for (let c = 0; c < restCols; c++) {
        slots.push(rectSlot(c * rw, r * rh, rw, rh, shape))
      }
    }
    slots.push(rectSlot(1 - ratio, 0, ratio, 1, shape))
  } else if (pos === 'top') {
    slots.push(rectSlot(0, 0, 1, ratio, shape))
    const rw = 1 / restCols
    const rh = (1 - ratio) / restRows
    for (let r = 0; r < restRows; r++) {
      for (let c = 0; c < restCols; c++) {
        slots.push(rectSlot(c * rw, ratio + r * rh, rw, rh, shape))
      }
    }
  } else {
    const rw = 1 / restCols
    const rh = (1 - ratio) / restRows
    for (let r = 0; r < restRows; r++) {
      for (let c = 0; c < restCols; c++) {
        slots.push(rectSlot(c * rw, r * rh, rw, rh, shape))
      }
    }
    slots.push(rectSlot(0, 1 - ratio, 1, ratio, shape))
  }
  return slots
}

// 在给定区域 [x0, y0, x1, y1] 内生成 3 个无缝拼接三角形
function threeTrianglesInBox(x0, y0, x1, y1) {
  const mx = (x0 + x1) / 2
  return [
    polySlot([[x0, y0], [mx, y0], [x0, y1]]),
    polySlot([[mx, y0], [x1, y1], [x0, y1]]),
    polySlot([[mx, y0], [x1, y0], [x1, y1]]),
  ]
}

// 在给定区域 [x0, y0, x1, y1] 内生成 4 个 X 型无缝三角形
function xFourTrianglesInBox(x0, y0, x1, y1) {
  const mx = (x0 + x1) / 2
  const my = (y0 + y1) / 2
  return [
    polySlot([[x0, y0], [x1, y0], [mx, my]]),
    polySlot([[x1, y0], [x1, y1], [mx, my]]),
    polySlot([[x1, y1], [x0, y1], [mx, my]]),
    polySlot([[x0, y1], [x0, y0], [mx, my]]),
  ]
}

// 将 cols x rows 网格按对角线切分为 2*cols*rows 个三角形
function diagonalSplitGrid(cols, rows) {
  const slots = []
  const w = 1 / cols
  const h = 1 / rows
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = c * w
      const y0 = r * h
      const x1 = (c + 1) * w
      const y1 = (r + 1) * h
      if ((r + c) % 2 === 0) {
        slots.push(polySlot([[x0, y0], [x1, y0], [x0, y1]]))
        slots.push(polySlot([[x1, y0], [x1, y1], [x0, y1]]))
      } else {
        slots.push(polySlot([[x0, y0], [x1, y0], [x1, y1]]))
        slots.push(polySlot([[x0, y0], [x1, y1], [x0, y1]]))
      }
    }
  }
  return slots
}

// 生成环形围绕布局：中心 1 个异形 + 外围 N-1 个圆形/心形/星形
function ringAroundCenterSlots(outerCount, centerShape, outerShape, centerSize = 0.36, outerSize = 0.24) {
  const slots = [
    rectSlot(0.5 - centerSize / 2, 0.5 - centerSize / 2, centerSize, centerSize, centerShape),
  ]
  const radius = 0.35
  for (let i = 0; i < outerCount; i++) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / outerCount
    const cx = 0.5 + radius * Math.cos(angle)
    const cy = 0.5 + radius * Math.sin(angle)
    slots.push(rectSlot(cx - outerSize / 2, cy - outerSize / 2, outerSize, outerSize, outerShape))
  }
  return slots
}

// 按心形轮廓排列 6~12 张异形小图
function heartArcSlots(count, shape = 'circle', itemSize = 0.20) {
  const slots = []
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2
    // 心形参数方程
    const hx = 16 * Math.pow(Math.sin(t), 3)
    const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))
    const cx = 0.5 + (hx / 18) * 0.38
    const cy = 0.48 + (hy / 18) * 0.38
    slots.push(rectSlot(cx - itemSize / 2, cy - itemSize / 2, itemSize, itemSize, shape))
  }
  return slots
}

const RAW_LAYOUTS_BY_COUNT = {
  1: [
    { id: '1-full', name: '经典满铺', category: 'classic', slots: [rectSlot(0, 0, 1, 1, 'rect')] },
    { id: '1-frame', name: '留白画框', category: 'classic', slots: [rectSlot(0.08, 0.08, 0.84, 0.84, 'rect')] },
    { id: '1-heart', name: '心动相框', category: 'shaped', badge: '心形', slots: [rectSlot(0.04, 0.04, 0.92, 0.92, 'heart')] },
    { id: '1-circle', name: '正圆徽章', category: 'shaped', badge: '圆形', slots: [rectSlot(0.04, 0.04, 0.92, 0.92, 'circle')] },
    { id: '1-star', name: '五角星芒', category: 'shaped', badge: '星形', slots: [rectSlot(0.03, 0.03, 0.94, 0.94, 'star')] },
    { id: '1-triangle', name: '几何三角', category: 'shaped', badge: '三角', slots: [rectSlot(0.04, 0.04, 0.92, 0.92, 'triangle')] },
    { id: '1-hexagon', name: '六边棱镜', category: 'shaped', badge: '六边', slots: [rectSlot(0.04, 0.04, 0.92, 0.92, 'hexagon')] },
    { id: '1-diamond', name: '璀璨菱形', category: 'shaped', badge: '菱形', slots: [rectSlot(0.04, 0.04, 0.92, 0.92, 'diamond')] },
  ],

  2: [
    { id: '2-lr', name: '左右均分', category: 'classic', slots: gridSlots(2, 1, 'rect') },
    { id: '2-tb', name: '上下均分', category: 'classic', slots: gridSlots(1, 2, 'rect') },
    { id: '2-lr-hero', name: '左大右小', category: 'classic', slots: [rectSlot(0, 0, 0.65, 1), rectSlot(0.65, 0, 0.35, 1)] },
    { id: '2-tb-hero', name: '上大下小', category: 'classic', slots: [rectSlot(0, 0, 1, 0.65), rectSlot(0, 0.65, 1, 0.35)] },
    { id: '2-diag', name: '斜角对切', category: 'shaped', badge: '斜切', slots: [polySlot([[0, 0], [1, 0], [0, 1]]), polySlot([[1, 0], [1, 1], [0, 1]])] },
    { id: '2-hearts', name: '双心相印', category: 'shaped', badge: '心形', slots: gridSlots(2, 1, 'heart') },
    { id: '2-circles', name: '双圆并排', category: 'shaped', badge: '圆形', slots: gridSlots(2, 1, 'circle') },
    { id: '2-stars', name: '双星闪耀', category: 'shaped', badge: '星形', slots: gridSlots(2, 1, 'star') },
    { id: '2-triangles', name: '正反三角', category: 'shaped', badge: '三角', slots: [rectSlot(0, 0.05, 0.54, 0.9, 'triangle'), rectSlot(0.46, 0.05, 0.54, 0.9, 'triangleDown')] },
    {
      id: '2-overlay-heart',
      name: '底图+中心心',
      category: 'shaped',
      badge: '心形',
      slots: [rectSlot(0, 0, 1, 1, 'rect'), rectSlot(0.28, 0.28, 0.44, 0.44, 'heart', { floating: true })],
    },
  ],

  3: [
    { id: '3-cols', name: '三列竖拼', category: 'classic', slots: gridSlots(3, 1, 'rect') },
    { id: '3-rows', name: '三行横拼', category: 'classic', slots: gridSlots(1, 3, 'rect') },
    { id: '3-left-hero', name: '左一右二', category: 'classic', slots: heroAndGridSlots('left', 0.58, 1, 2) },
    { id: '3-top-hero', name: '上一下二', category: 'classic', slots: heroAndGridSlots('top', 0.58, 2, 1) },
    { id: '3-bottom-hero', name: '上二下一', category: 'classic', slots: heroAndGridSlots('bottom', 0.58, 2, 1) },
    { id: '3-tri-mosaic', name: '三角拼接', category: 'shaped', badge: '三角', slots: threeTrianglesInBox(0, 0, 1, 1) },
    {
      id: '3-tri-pin',
      name: '品字三圆',
      category: 'shaped',
      badge: '圆形',
      slots: [rectSlot(0.27, 0.04, 0.46, 0.46, 'circle'), rectSlot(0.04, 0.5, 0.46, 0.46, 'circle'), rectSlot(0.5, 0.5, 0.46, 0.46, 'circle')],
    },
    {
      id: '3-hearts',
      name: '三心聚首',
      category: 'shaped',
      badge: '心形',
      slots: [rectSlot(0.27, 0.04, 0.46, 0.46, 'heart'), rectSlot(0.04, 0.5, 0.46, 0.46, 'heart'), rectSlot(0.5, 0.5, 0.46, 0.46, 'heart')],
    },
    {
      id: '3-stars',
      name: '三星连珠',
      category: 'shaped',
      badge: '星形',
      slots: [rectSlot(0.27, 0.04, 0.46, 0.46, 'star'), rectSlot(0.04, 0.5, 0.46, 0.46, 'star'), rectSlot(0.5, 0.5, 0.46, 0.46, 'star')],
    },
    {
      id: '3-diag-strips',
      name: '斜切三栏',
      category: 'shaped',
      badge: '斜切',
      slots: [
        polySlot([[0, 0], [0.44, 0], [0.26, 1], [0, 1]]),
        polySlot([[0.44, 0], [0.74, 0], [0.56, 1], [0.26, 1]]),
        polySlot([[0.74, 0], [1, 0], [1, 1], [0.56, 1]]),
      ],
    },
  ],

  4: [
    { id: '4-grid', name: '经典四宫格', category: 'classic', slots: gridSlots(2, 2, 'rect') },
    { id: '4-cols', name: '四列竖排', category: 'classic', slots: gridSlots(4, 1, 'rect') },
    { id: '4-rows', name: '四行横排', category: 'classic', slots: gridSlots(1, 4, 'rect') },
    { id: '4-left-hero', name: '左一右三', category: 'classic', slots: heroAndGridSlots('left', 0.62, 1, 3) },
    { id: '4-top-hero', name: '上一下三', category: 'classic', slots: heroAndGridSlots('top', 0.62, 3, 1) },
    { id: '4-x-tri', name: '菱心四三角', category: 'shaped', badge: '三角', slots: xFourTrianglesInBox(0, 0, 1, 1) },
    { id: '4-hearts', name: '四叶心语', category: 'shaped', badge: '心形', slots: gridSlots(2, 2, 'heart') },
    { id: '4-stars', name: '四星矩阵', category: 'shaped', badge: '星形', slots: gridSlots(2, 2, 'star') },
    { id: '4-circles', name: '四圆波点', category: 'shaped', badge: '圆形', slots: gridSlots(2, 2, 'circle') },
    {
      id: '4-bg-heart',
      name: '三拼+中心心',
      category: 'shaped',
      badge: '心形',
      slots: [
        ...gridSlots(3, 1, 'rect'),
        rectSlot(0.30, 0.30, 0.40, 0.40, 'heart', { floating: true }),
      ],
    },
  ],

  5: [
    { id: '5-2-3', name: '上二下三', category: 'classic', slots: rowCountsSlots([2, 3]) },
    { id: '5-3-2', name: '上三下二', category: 'classic', slots: rowCountsSlots([3, 2]) },
    { id: '5-left-hero', name: '左一右四', category: 'classic', slots: heroAndGridSlots('left', 0.52, 2, 2) },
    { id: '5-top-hero', name: '上一下四', category: 'classic', slots: heroAndGridSlots('top', 0.52, 2, 2) },
    {
      id: '5-diamond-corners',
      name: '钻石中心五拼',
      category: 'shaped',
      badge: '菱形',
      slots: [
        polySlot([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]),
        polySlot([[0, 0], [0.5, 0], [0, 0.5]]),
        polySlot([[0.5, 0], [1, 0], [1, 0.5]]),
        polySlot([[1, 0.5], [1, 1], [0.5, 1]]),
        polySlot([[0, 0.5], [0.5, 1], [0, 1]]),
      ],
    },
    {
      id: '5-quad-heart',
      name: '四宫+中心心',
      category: 'shaped',
      badge: '心形',
      slots: [...gridSlots(2, 2, 'rect'), rectSlot(0.31, 0.31, 0.38, 0.38, 'heart', { floating: true })],
    },
    {
      id: '5-quad-star',
      name: '四宫+中心星',
      category: 'shaped',
      badge: '星形',
      slots: [...gridSlots(2, 2, 'rect'), rectSlot(0.30, 0.30, 0.40, 0.40, 'star', { floating: true })],
    },
    {
      id: '5-circle-ring',
      name: '五圆梅花',
      category: 'shaped',
      badge: '圆形',
      slots: ringAroundCenterSlots(4, 'circle', 'circle', 0.36, 0.28),
    },
    { id: '5-hearts', name: '五心绽放', category: 'shaped', badge: '心形', slots: rowCountsSlots([2, 3], 'heart') },
    { id: '5-stars', name: '五星闪耀', category: 'shaped', badge: '星形', slots: rowCountsSlots([2, 3], 'star') },
  ],

  6: [
    { id: '6-2x3', name: '2×3 网格', category: 'classic', slots: gridSlots(2, 3, 'rect') },
    { id: '6-3x2', name: '3×2 网格', category: 'classic', slots: gridSlots(3, 2, 'rect') },
    {
      id: '6-l-hero',
      name: '一主五辅',
      category: 'classic',
      slots: [
        rectSlot(0, 0, 2 / 3, 2 / 3),
        rectSlot(2 / 3, 0, 1 / 3, 1 / 3),
        rectSlot(2 / 3, 1 / 3, 1 / 3, 1 / 3),
        rectSlot(0, 2 / 3, 1 / 3, 1 / 3),
        rectSlot(1 / 3, 2 / 3, 1 / 3, 1 / 3),
        rectSlot(2 / 3, 2 / 3, 1 / 3, 1 / 3),
      ],
    },
    { id: '6-top-hero', name: '上大下五', category: 'classic', slots: heroAndGridSlots('top', 0.56, 5, 1) },
    { id: '6-tri-grid', name: '六角三角拼', category: 'shaped', badge: '三角', slots: diagonalSplitGrid(3, 1) },
    { id: '6-hearts', name: '六心连缀', category: 'shaped', badge: '心形', slots: gridSlots(3, 2, 'heart') },
    { id: '6-stars', name: '六星矩阵', category: 'shaped', badge: '星形', slots: gridSlots(3, 2, 'star') },
    { id: '6-circles', name: '六圆波点', category: 'shaped', badge: '圆形', slots: gridSlots(3, 2, 'circle') },
    { id: '6-hexagons', name: '六边蜂窝', category: 'shaped', badge: '六边', slots: gridSlots(3, 2, 'hexagon') },
    { id: '6-heart-ring', name: '环心六图', category: 'shaped', badge: '心形', slots: heartArcSlots(6, 'circle', 0.25) },
  ],

  7: [
    { id: '7-3-4', name: '上三下四', category: 'classic', slots: rowCountsSlots([3, 4]) },
    { id: '7-4-3', name: '上四下三', category: 'classic', slots: rowCountsSlots([4, 3]) },
    { id: '7-2-3-2', name: '二三二阶梯', category: 'classic', slots: rowCountsSlots([2, 3, 2]) },
    { id: '7-left-hero', name: '左一右六', category: 'classic', slots: heroAndGridSlots('left', 0.50, 2, 3) },
    {
      id: '7-tri-mosaic',
      name: '七三角几何',
      category: 'shaped',
      badge: '三角',
      slots: [...threeTrianglesInBox(0, 0, 1, 0.5), ...xFourTrianglesInBox(0, 0.5, 1, 1)],
    },
    {
      id: '7-flower-circle',
      name: '七圆花朵',
      category: 'shaped',
      badge: '圆形',
      slots: ringAroundCenterSlots(6, 'circle', 'circle', 0.32, 0.25),
    },
    {
      id: '7-flower-heart',
      name: '七心花环',
      category: 'shaped',
      badge: '心形',
      slots: ringAroundCenterSlots(6, 'heart', 'heart', 0.34, 0.25),
    },
    { id: '7-stars', name: '七星北斗', category: 'shaped', badge: '星形', slots: rowCountsSlots([2, 3, 2], 'star') },
    { id: '7-hexagons', name: '七彩蜂窝', category: 'shaped', badge: '六边', slots: rowCountsSlots([2, 3, 2], 'hexagon') },
  ],

  8: [
    { id: '8-2x4', name: '2×4 网格', category: 'classic', slots: gridSlots(2, 4, 'rect') },
    { id: '8-4x2', name: '4×2 网格', category: 'classic', slots: gridSlots(4, 2, 'rect') },
    { id: '8-2-4-2', name: '二四二对称', category: 'classic', slots: rowCountsSlots([2, 4, 2]) },
    {
      id: '8-l-hero',
      name: '一主七辅',
      category: 'classic',
      slots: [
        rectSlot(0, 0, 0.75, 0.75),
        rectSlot(0.75, 0, 0.25, 0.25),
        rectSlot(0.75, 0.25, 0.25, 0.25),
        rectSlot(0.75, 0.5, 0.25, 0.25),
        rectSlot(0, 0.75, 0.25, 0.25),
        rectSlot(0.25, 0.75, 0.25, 0.25),
        rectSlot(0.5, 0.75, 0.25, 0.25),
        rectSlot(0.75, 0.75, 0.25, 0.25),
      ],
    },
    { id: '8-tri-grid', name: '八角三角阵', category: 'shaped', badge: '三角', slots: diagonalSplitGrid(2, 2) },
    { id: '8-hearts', name: '八心甜蜜', category: 'shaped', badge: '心形', slots: gridSlots(4, 2, 'heart') },
    { id: '8-stars', name: '八星璀璨', category: 'shaped', badge: '星形', slots: gridSlots(4, 2, 'star') },
    { id: '8-circles', name: '八圆矩阵', category: 'shaped', badge: '圆形', slots: gridSlots(4, 2, 'circle') },
    { id: '8-heart-arc', name: '八图拼心环', category: 'shaped', badge: '心形', slots: heartArcSlots(8, 'heart', 0.22) },
  ],

  9: [
    { id: '9-3x3', name: '经典九宫格', category: 'classic', slots: gridSlots(3, 3, 'rect') },
    { id: '9-1-8', name: '一主八辅', category: 'classic', slots: heroAndGridSlots('top', 0.48, 4, 2) },
    { id: '9-left-hero', name: '左主右八', category: 'classic', slots: heroAndGridSlots('left', 0.48, 2, 4) },
    {
      id: '9-center-heart',
      name: '八宫+中心心',
      category: 'shaped',
      badge: '心形',
      slots: [
        rectSlot(0, 0, 1 / 3, 1 / 3),
        rectSlot(1 / 3, 0, 1 / 3, 1 / 3),
        rectSlot(2 / 3, 0, 1 / 3, 1 / 3),
        rectSlot(0, 1 / 3, 1 / 3, 1 / 3),
        rectSlot(2 / 3, 1 / 3, 1 / 3, 1 / 3),
        rectSlot(0, 2 / 3, 1 / 3, 1 / 3),
        rectSlot(1 / 3, 2 / 3, 1 / 3, 1 / 3),
        rectSlot(2 / 3, 2 / 3, 1 / 3, 1 / 3),
        rectSlot(0.31, 0.31, 0.38, 0.38, 'heart', { floating: true }),
      ],
    },
    { id: '9-hearts', name: '九心爱意', category: 'shaped', badge: '心形', slots: gridSlots(3, 3, 'heart') },
    { id: '9-stars', name: '九星矩阵', category: 'shaped', badge: '星形', slots: gridSlots(3, 3, 'star') },
    { id: '9-circles', name: '九圆波点', category: 'shaped', badge: '圆形', slots: gridSlots(3, 3, 'circle') },
    { id: '9-triangles', name: '九宫三角', category: 'shaped', badge: '三角', slots: gridSlots(3, 3, 'triangle') },
    { id: '9-hexagons', name: '九宫蜂窝', category: 'shaped', badge: '六边', slots: gridSlots(3, 3, 'hexagon') },
    { id: '9-diamonds', name: '九菱阵列', category: 'shaped', badge: '菱形', slots: gridSlots(3, 3, 'diamond') },
  ],

  10: [
    { id: '10-2x5', name: '2×5 网格', category: 'classic', slots: gridSlots(2, 5, 'rect') },
    { id: '10-5x2', name: '5×2 网格', category: 'classic', slots: gridSlots(5, 2, 'rect') },
    { id: '10-2332', name: '二三三二阶梯', category: 'classic', slots: rowCountsSlots([2, 3, 3, 2]) },
    { id: '10-top-hero', name: '上主九辅', category: 'classic', slots: heroAndGridSlots('top', 0.45, 3, 3) },
    { id: '10-tri-grid', name: '十三角拼阵', category: 'shaped', badge: '三角', slots: diagonalSplitGrid(5, 1) },
    { id: '10-hearts', name: '十心相随', category: 'shaped', badge: '心形', slots: rowCountsSlots([2, 3, 3, 2], 'heart') },
    { id: '10-stars', name: '十星银河', category: 'shaped', badge: '星形', slots: rowCountsSlots([2, 3, 3, 2], 'star') },
    { id: '10-circles', name: '十圆排列', category: 'shaped', badge: '圆形', slots: rowCountsSlots([2, 3, 3, 2], 'circle') },
    { id: '10-heart-arc', name: '十图心形环', category: 'shaped', badge: '心形', slots: heartArcSlots(10, 'heart', 0.19) },
  ],

  11: [
    { id: '11-344', name: '三四四网格', category: 'classic', slots: rowCountsSlots([3, 4, 4]) },
    { id: '11-2342', name: '二三四二对称', category: 'classic', slots: rowCountsSlots([2, 3, 4, 2]) },
    { id: '11-353', name: '三五三布局', category: 'classic', slots: rowCountsSlots([3, 5, 3]) },
    { id: '11-top-hero', name: '上主十辅', category: 'classic', slots: heroAndGridSlots('top', 0.44, 5, 2) },
    {
      id: '11-tri-mosaic',
      name: '十一三角几何',
      category: 'shaped',
      badge: '三角',
      slots: [
        ...threeTrianglesInBox(0, 0, 1, 1 / 3),
        ...xFourTrianglesInBox(0, 1 / 3, 1, 2 / 3),
        ...xFourTrianglesInBox(0, 2 / 3, 1, 1),
      ],
    },
    { id: '11-hearts', name: '十一心阵', category: 'shaped', badge: '心形', slots: rowCountsSlots([3, 5, 3], 'heart') },
    { id: '11-stars', name: '十一星阵', category: 'shaped', badge: '星形', slots: rowCountsSlots([3, 5, 3], 'star') },
    { id: '11-circles', name: '十一圆阵', category: 'shaped', badge: '圆形', slots: rowCountsSlots([3, 5, 3], 'circle') },
    { id: '11-hexagons', name: '十一蜂窝', category: 'shaped', badge: '六边', slots: rowCountsSlots([3, 5, 3], 'hexagon') },
  ],

  12: [
    { id: '12-3x4', name: '3×4 网格', category: 'classic', slots: gridSlots(3, 4, 'rect') },
    { id: '12-4x3', name: '4×3 网格', category: 'classic', slots: gridSlots(4, 3, 'rect') },
    { id: '12-2x6', name: '2×6 网格', category: 'classic', slots: gridSlots(2, 6, 'rect') },
    { id: '12-2-10', name: '双主十辅', category: 'classic', slots: rowCountsSlots([2, 5, 5]) },
    { id: '12-tri-split', name: '十二三角拼阵', category: 'shaped', badge: '三角', slots: diagonalSplitGrid(3, 2) },
    { id: '12-hearts', name: '十二心阵', category: 'shaped', badge: '心形', slots: gridSlots(3, 4, 'heart') },
    { id: '12-stars', name: '十二星阵', category: 'shaped', badge: '星形', slots: gridSlots(3, 4, 'star') },
    { id: '12-circles', name: '十二圆阵', category: 'shaped', badge: '圆形', slots: gridSlots(3, 4, 'circle') },
    { id: '12-hexagons', name: '十二蜂窝', category: 'shaped', badge: '六边', slots: gridSlots(3, 4, 'hexagon') },
    { id: '12-heart-arc', name: '十二图心形环', category: 'shaped', badge: '心形', slots: heartArcSlots(12, 'circle', 0.175) },
  ],
}

function buildThumbSlots(slots) {
  return slots.map((slot) => {
    const padPct = 3
    const left = (slot.x * 100).toFixed(2)
    const top = (slot.y * 100).toFixed(2)
    const width = (slot.w * 100).toFixed(2)
    const height = (slot.h * 100).toFixed(2)

    let innerStyle = 'width: 100%; height: 100%;'
    if (slot.shape === 'rect') {
      innerStyle += ' border-radius: 3rpx;'
    } else if (slot.shape === 'circle') {
      innerStyle += ' border-radius: 50%;'
    } else if (slot.shape === 'polygon' && slot.polygon && slot.polygon.length >= 3) {
      const polyStr = slot.polygon
        .map(([px, py]) => {
          const rx = ((px - slot.x) / Math.max(0.001, slot.w)) * 100
          const ry = ((py - slot.y) / Math.max(0.001, slot.h)) * 100
          return `${rx.toFixed(1)}% ${ry.toFixed(1)}%`
        })
        .join(', ')
      innerStyle += ` -webkit-clip-path: polygon(${polyStr}); clip-path: polygon(${polyStr});`
    } else if (SHAPE_CLIP_MAP[slot.shape]) {
      const clip = SHAPE_CLIP_MAP[slot.shape]
      innerStyle += ` -webkit-clip-path: ${clip}; clip-path: ${clip};`
    }

    return {
      boxStyle: `left: ${left}%; top: ${top}%; width: ${width}%; height: ${height}%; padding: ${padPct}%;`,
      innerStyle,
      floating: Boolean(slot.floating),
    }
  })
}

const PROCESSED_CACHE = {}

export function getLayoutsForCount(count) {
  const safeCount = Math.max(1, Math.min(12, Number(count) || 1))
  if (PROCESSED_CACHE[safeCount]) {
    return PROCESSED_CACHE[safeCount]
  }
  const list = (RAW_LAYOUTS_BY_COUNT[safeCount] || []).map((layout) => ({
    ...layout,
    count: safeCount,
    thumbSlots: buildThumbSlots(layout.slots),
  }))
  PROCESSED_CACHE[safeCount] = list
  return list
}
