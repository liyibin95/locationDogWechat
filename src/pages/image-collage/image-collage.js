import {
  ASPECT_RATIOS,
  EXPORT_QUALITIES,
  BG_COLOR_PRESETS,
  getLayoutsForCount,
} from '../../utils/collage-layouts'
import {
  computeSlotGeometries,
  getImageDrawMetrics,
  hitTestSlot,
  renderCollage,
} from '../../utils/collage-renderer'

const MAX_IMAGES = 12

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val))
}

function getScreenInfo() {
  try {
    if (typeof wx.getWindowInfo === 'function') {
      const info = wx.getWindowInfo()
      return {
        windowWidth: info.windowWidth || 375,
        pixelRatio: Math.min(info.pixelRatio || 2, 3),
      }
    }
  } catch (e) {}
  try {
    const info = wx.getSystemInfoSync()
    return {
      windowWidth: info.windowWidth || 375,
      pixelRatio: Math.min(info.pixelRatio || 2, 3),
    }
  } catch (e) {}
  return { windowWidth: 375, pixelRatio: 2 }
}

function calcPreviewSize(ratioId, screenWidth) {
  const ratio = ASPECT_RATIOS.find((item) => item.id === ratioId) || ASPECT_RATIOS[0]
  const maxW = Math.min(screenWidth - 40, 350)
  const maxH = Math.min(340, Math.round(screenWidth * 0.88))
  const scale = Math.min(maxW / ratio.w, maxH / ratio.h)
  return {
    width: Math.max(120, Math.round(ratio.w * scale)),
    height: Math.max(120, Math.round(ratio.h * scale)),
  }
}

function calcExportSize(ratioId, qualityId) {
  const ratio = ASPECT_RATIOS.find((item) => item.id === ratioId) || ASPECT_RATIOS[0]
  const quality = EXPORT_QUALITIES.find((item) => item.id === qualityId) || EXPORT_QUALITIES[1]
  const maxSide = quality.size
  if (ratio.w >= ratio.h) {
    return {
      width: maxSide,
      height: Math.max(100, Math.round((maxSide * ratio.h) / ratio.w)),
    }
  }
  return {
    width: Math.max(100, Math.round((maxSide * ratio.w) / ratio.h)),
    height: maxSide,
  }
}

function getImageInfoPromise(src) {
  return new Promise((resolve) => {
    wx.getImageInfo({
      src,
      success: (info) =>
        resolve({
          path: src,
          width: info.width || 800,
          height: info.height || 800,
        }),
      fail: () =>
        resolve({
          path: src,
          width: 800,
          height: 800,
        }),
    })
  })
}

function loadCanvasImage(canvas, src) {
  return new Promise((resolve, reject) => {
    const img = canvas.createImage()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`加载图片失败: ${src}`))
    img.src = src
  })
}

Page({
  data: {
    maxImages: MAX_IMAGES,
    aspectRatios: ASPECT_RATIOS,
    exportQualities: EXPORT_QUALITIES,
    bgColorPresets: BG_COLOR_PRESETS,

    images: [],
    activeTab: 'layout', // layout | style | ratio
    layoutCategory: 'all', // all | classic | shaped
    availableLayouts: [],
    filteredLayouts: [],
    selectedLayoutId: '',

    aspectRatioId: '1:1',
    exportQualityId: 'high',
    bgColor: '#ffffff',
    customHexInput: '',
    outerPadding: 18,
    innerGap: 14,
    borderRadius: 16,

    previewWidth: 300,
    previewHeight: 300,
    exportWidth: 1800,
    exportHeight: 1800,

    activeSlotIndex: -1,
    activeSlotScaleText: '1.0x',
    swapSourceIndex: -1,
    isExporting: false,
    lastExportPath: '',
  },

  onLoad() {
    const screen = getScreenInfo()
    this._screenWidth = screen.windowWidth
    this._dpr = screen.pixelRatio
    this._previewImageCache = {}
    this._lastGeometries = []
    this._touchState = null

    const preview = calcPreviewSize(this.data.aspectRatioId, this._screenWidth)
    const exp = calcExportSize(this.data.aspectRatioId, this.data.exportQualityId)
    this.setData({
      previewWidth: preview.width,
      previewHeight: preview.height,
      exportWidth: exp.width,
      exportHeight: exp.height,
    })
  },

  onUnload() {
    this.cleanupTempExport()
    this._previewCanvas = null
    this._previewCtx = null
    this._previewImageCache = {}
  },

  cleanupTempExport() {
    if (!this._lastTempPath) return
    const p = this._lastTempPath
    this._lastTempPath = ''
    try {
      wx.getFileSystemManager().unlink({ filePath: p, fail: () => {} })
    } catch (e) {}
  },

  getCurrentLayout() {
    const { availableLayouts, selectedLayoutId } = this.data
    return (
      availableLayouts.find((item) => item.id === selectedLayoutId) ||
      availableLayouts[0] ||
      null
    )
  },

  syncLayoutsForCount(count, preferredCategory) {
    if (!count || count < 1) {
      this.setData({
        availableLayouts: [],
        filteredLayouts: [],
        selectedLayoutId: '',
        activeSlotIndex: -1,
        swapSourceIndex: -1,
      })
      return
    }

    const all = getLayoutsForCount(count)
    const cat = preferredCategory || this.data.layoutCategory || 'all'
    const filtered = cat === 'all' ? all : all.filter((item) => item.category === cat)
    const finalFiltered = filtered.length ? filtered : all
    const currentStillExists = finalFiltered.some((item) => item.id === this.data.selectedLayoutId)
    const nextLayoutId = currentStillExists ? this.data.selectedLayoutId : finalFiltered[0].id

    this.setData(
      {
        availableLayouts: all,
        filteredLayouts: finalFiltered,
        selectedLayoutId: nextLayoutId,
      },
      () => {
        this.initAndDrawPreview()
      }
    )
  },

  handleAddImages() {
    if (this.data.isExporting) return
    const remain = MAX_IMAGES - this.data.images.length
    if (remain <= 0) {
      wx.showToast({ title: `最多支持 ${MAX_IMAGES} 张图片`, icon: 'none' })
      return
    }

    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['original'],
      success: async (res) => {
        const files = (res.tempFiles || []).filter((f) => f && f.tempFilePath)
        if (!files.length) return

        wx.showLoading({ title: '读取图片中...', mask: true })
        try {
          const infos = await Promise.all(files.map((f) => getImageInfoPromise(f.tempFilePath)))
          const appended = infos.map((info) => ({
            path: info.path,
            width: info.width,
            height: info.height,
            scale: 1,
            offsetX: 0,
            offsetY: 0,
          }))
          const nextImages = this.data.images.concat(appended).slice(0, MAX_IMAGES)
          const wasEmpty = this.data.images.length === 0
          if (wasEmpty) {
            this._previewCanvas = null
            this._previewCtx = null
          }

          this.setData(
            {
              images: nextImages,
              activeSlotIndex: wasEmpty ? 0 : this.data.activeSlotIndex,
              activeSlotScaleText: '1.0x',
              swapSourceIndex: -1,
            },
            () => {
              wx.hideLoading()
              this.syncLayoutsForCount(nextImages.length)
            }
          )
        } catch (e) {
          wx.hideLoading()
          wx.showToast({ title: '读取图片失败', icon: 'none' })
        }
      },
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.indexOf('cancel') !== -1) return
        wx.showToast({ title: '选择图片失败', icon: 'none' })
      },
    })
  },

  handleClearImages() {
    if (!this.data.images.length) return
    wx.showModal({
      title: '清空图片',
      content: '确定要清空当前已选的所有图片吗？',
      confirmText: '清空',
      confirmColor: '#e11d48',
      success: (res) => {
        if (!res.confirm) return
        this._previewCanvas = null
        this._previewCtx = null
        this._previewImageCache = {}
        this._lastGeometries = []
        this.setData({
          images: [],
          availableLayouts: [],
          filteredLayouts: [],
          selectedLayoutId: '',
          activeSlotIndex: -1,
          swapSourceIndex: -1,
        })
      },
    })
  },

  handleRemoveImage(e) {
    const idx = Number(e.currentTarget.dataset.index)
    if (Number.isNaN(idx) || idx < 0 || idx >= this.data.images.length) return
    const nextImages = this.data.images.filter((_, i) => i !== idx)
    if (nextImages.length === 0) {
      this._previewCanvas = null
      this._previewCtx = null
      this._previewImageCache = {}
      this._lastGeometries = []
    }

    let nextActive = this.data.activeSlotIndex
    if (nextImages.length === 0) {
      nextActive = -1
    } else if (nextActive >= nextImages.length) {
      nextActive = nextImages.length - 1
    }
    const activeItem = nextActive >= 0 ? nextImages[nextActive] : null

    this.setData(
      {
        images: nextImages,
        activeSlotIndex: nextActive,
        activeSlotScaleText: activeItem ? `${(activeItem.scale || 1).toFixed(1)}x` : '1.0x',
        swapSourceIndex: -1,
      },
      () => {
        this.syncLayoutsForCount(nextImages.length)
      }
    )
  },

  handleSelectThumb(e) {
    const idx = Number(e.currentTarget.dataset.index)
    if (Number.isNaN(idx) || idx < 0 || idx >= this.data.images.length) return

    if (this.data.swapSourceIndex >= 0) {
      if (this.data.swapSourceIndex !== idx) {
        this.performSwap(this.data.swapSourceIndex, idx)
      } else {
        this.setData({ swapSourceIndex: -1 }, () => this.drawPreviewImmediate())
      }
      return
    }

    const item = this.data.images[idx]
    this.setData(
      {
        activeSlotIndex: idx,
        activeSlotScaleText: `${(item.scale || 1).toFixed(1)}x`,
      },
      () => this.drawPreviewImmediate()
    )
  },

  performSwap(idxA, idxB) {
    const next = this.data.images.slice()
    const temp = next[idxA]
    next[idxA] = next[idxB]
    next[idxB] = temp
    const activeItem = next[idxB]

    this.setData(
      {
        images: next,
        swapSourceIndex: -1,
        activeSlotIndex: idxB,
        activeSlotScaleText: activeItem ? `${(activeItem.scale || 1).toFixed(1)}x` : '1.0x',
      },
      () => {
        this.drawPreviewImmediate()
      }
    )
  },

  handleSwitchTab(e) {
    const tab = e.currentTarget.dataset.tab
    if (!tab || tab === this.data.activeTab) return
    this.setData({ activeTab: tab })
  },

  handleSelectCategory(e) {
    const cat = e.currentTarget.dataset.category
    if (!cat || cat === this.data.layoutCategory) return
    const all = this.data.availableLayouts
    const filtered = cat === 'all' ? all : all.filter((item) => item.category === cat)
    const finalFiltered = filtered.length ? filtered : all
    const currentStillExists = finalFiltered.some((item) => item.id === this.data.selectedLayoutId)
    const nextId = currentStillExists ? this.data.selectedLayoutId : (finalFiltered[0] && finalFiltered[0].id) || ''

    this.setData(
      {
        layoutCategory: cat,
        filteredLayouts: finalFiltered,
        selectedLayoutId: nextId,
      },
      () => this.drawPreviewImmediate()
    )
  },

  handleSelectLayout(e) {
    const id = e.currentTarget.dataset.id
    if (!id || id === this.data.selectedLayoutId) return
    this.setData({ selectedLayoutId: id }, () => {
      this.drawPreviewImmediate()
    })
  },

  handleSelectAspectRatio(e) {
    const id = e.currentTarget.dataset.id
    if (!id || id === this.data.aspectRatioId) return
    const preview = calcPreviewSize(id, this._screenWidth || 375)
    const exp = calcExportSize(id, this.data.exportQualityId)
    this.setData(
      {
        aspectRatioId: id,
        previewWidth: preview.width,
        previewHeight: preview.height,
        exportWidth: exp.width,
        exportHeight: exp.height,
      },
      () => {
        this.initAndDrawPreview(true)
      }
    )
  },

  handleSelectQuality(e) {
    const id = e.currentTarget.dataset.id
    if (!id || id === this.data.exportQualityId) return
    const exp = calcExportSize(this.data.aspectRatioId, id)
    this.setData({
      exportQualityId: id,
      exportWidth: exp.width,
      exportHeight: exp.height,
    })
  },

  handleSelectBgColor(e) {
    const color = e.currentTarget.dataset.color
    if (!color) return
    this.setData(
      {
        bgColor: color,
        customHexInput: color === 'transparent' ? '' : color,
      },
      () => this.drawPreviewImmediate()
    )
  },

  handleCustomHexInput(e) {
    this.setData({ customHexInput: e.detail.value || '' })
  },

  handleApplyCustomHex() {
    let val = String(this.data.customHexInput || '').trim()
    if (!val) return
    if (!val.startsWith('#')) {
      val = `#${val}`
    }
    if (!/^#[0-9a-fA-F]{6}$/.test(val) && !/^#[0-9a-fA-F]{3}$/.test(val)) {
      wx.showToast({ title: '请输入有效的 16 进制颜色，如 #FF6E30', icon: 'none' })
      return
    }
    this.setData(
      {
        bgColor: val.toLowerCase(),
        customHexInput: val.toLowerCase(),
      },
      () => this.drawPreviewImmediate()
    )
  },

  handleOuterPaddingChange(e) {
    const val = Number(e.detail.value)
    if (Number.isNaN(val)) return
    this.setData({ outerPadding: val }, () => this.drawPreviewImmediate())
  },

  handleInnerGapChange(e) {
    const val = Number(e.detail.value)
    if (Number.isNaN(val)) return
    this.setData({ innerGap: val }, () => this.drawPreviewImmediate())
  },

  handleBorderRadiusChange(e) {
    const val = Number(e.detail.value)
    if (Number.isNaN(val)) return
    this.setData({ borderRadius: val }, () => this.drawPreviewImmediate())
  },

  handleResetStyle() {
    this.setData(
      {
        bgColor: '#ffffff',
        customHexInput: '#ffffff',
        outerPadding: 18,
        innerGap: 14,
        borderRadius: 16,
      },
      () => this.drawPreviewImmediate()
    )
  },

  // 槽位操作
  handleStartSwap() {
    if (this.data.images.length < 2 || this.data.activeSlotIndex < 0) return
    this.setData(
      { swapSourceIndex: this.data.activeSlotIndex },
      () => this.drawPreviewImmediate()
    )
  },

  handleCancelSwap() {
    this.setData({ swapSourceIndex: -1 }, () => this.drawPreviewImmediate())
  },

  handleZoomSlot(e) {
    const delta = Number(e.currentTarget.dataset.delta) || 0
    const idx = this.data.activeSlotIndex
    if (idx < 0 || !this.data.images[idx]) return
    const curr = this.data.images[idx].scale || 1
    const nextScale = Number(clamp(curr + delta, 1, 3.2).toFixed(2))
    this.setData(
      {
        [`images[${idx}].scale`]: nextScale,
        activeSlotScaleText: `${nextScale.toFixed(1)}x`,
      },
      () => this.drawPreviewImmediate()
    )
  },

  handleResetSlotCrop() {
    const idx = this.data.activeSlotIndex
    if (idx < 0 || !this.data.images[idx]) return
    this.setData(
      {
        [`images[${idx}].scale`]: 1,
        [`images[${idx}].offsetX`]: 0,
        [`images[${idx}].offsetY`]: 0,
        activeSlotScaleText: '1.0x',
      },
      () => this.drawPreviewImmediate()
    )
  },

  handleReplaceSlotImage() {
    const idx = this.data.activeSlotIndex
    if (idx < 0 || !this.data.images[idx]) return
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['original'],
      success: async (res) => {
        const file = res.tempFiles && res.tempFiles[0]
        if (!file || !file.tempFilePath) return
        const info = await getImageInfoPromise(file.tempFilePath)
        const nextItem = {
          path: info.path,
          width: info.width,
          height: info.height,
          scale: 1,
          offsetX: 0,
          offsetY: 0,
        }
        this.setData(
          {
            [`images[${idx}]`]: nextItem,
            activeSlotScaleText: '1.0x',
          },
          () => this.initAndDrawPreview()
        )
      },
    })
  },

  handleShuffleOrder() {
    const imgs = this.data.images.slice()
    if (imgs.length < 2) return
    for (let i = imgs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const t = imgs[i]
      imgs[i] = imgs[j]
      imgs[j] = t
    }
    this.setData({ images: imgs, swapSourceIndex: -1 }, () => {
      this.drawPreviewImmediate()
    })
  },

  // 画布初始化与渲染
  initAndDrawPreview(forceResize = false) {
    if (!this.data.images.length) return

    const ensureCanvas = () => {
      if (this._previewCanvas && this._previewCtx && !forceResize) {
        this.preloadAndDrawPreview()
        return
      }

      wx.createSelectorQuery()
        .in(this)
        .select('#previewCanvas')
        .fields({ node: true, size: true, rect: true })
        .exec((res) => {
          const item = res && res[0]
          const canvas = item && item.node
          if (!canvas) return
          const ctx = canvas.getContext('2d')
          if (!ctx) return

          const dpr = this._dpr || 2
          const cssW = this.data.previewWidth
          const cssH = this.data.previewHeight

          if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
            canvas.width = cssW * dpr
            canvas.height = cssH * dpr
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

          this._previewCanvas = canvas
          this._previewCtx = ctx
          this._canvasRect = {
            left: item.left || 0,
            top: item.top || 0,
          }
          this.preloadAndDrawPreview()
        })
    }

    ensureCanvas()
  },

  async preloadAndDrawPreview() {
    if (!this._previewCanvas || !this._previewCtx) return
    const images = this.data.images
    const missing = images.filter((img) => img && img.path && !this._previewImageCache[img.path])

    // 先用已有缓存绘制一帧保证响应迅速
    this.drawPreviewImmediate()

    if (missing.length) {
      await Promise.all(
        missing.map(async (item) => {
          try {
            const loaded = await loadCanvasImage(this._previewCanvas, item.path)
            this._previewImageCache[item.path] = loaded
          } catch (e) {}
        })
      )
      this.drawPreviewImmediate()
    }
  },

  drawPreviewImmediate(overrideImages) {
    if (!this._previewCtx) return
    const layout = this.getCurrentLayout()
    if (!layout) return

    const {
      previewWidth,
      previewHeight,
      images,
      bgColor,
      outerPadding,
      innerGap,
      borderRadius,
      activeSlotIndex,
      swapSourceIndex,
    } = this.data

    this._lastGeometries = renderCollage(this._previewCtx, previewWidth, previewHeight, {
      layout,
      images: overrideImages || images,
      imageCache: this._previewImageCache,
      bgColor,
      outerPadding,
      innerGap,
      borderRadius,
      activeSlotIndex,
      swapSourceIndex,
      isExport: false,
    })
  },

  // 触摸交互：点击选槽位 / 交换位置 / 拖拽调整构图
  getTouchCanvasPoint(touch) {
    if (!touch) return null
    if (typeof touch.x === 'number' && typeof touch.y === 'number') {
      return { x: touch.x, y: touch.y }
    }
    const rect = this._canvasRect || { left: 0, top: 0 }
    return {
      x: (touch.clientX || 0) - rect.left,
      y: (touch.clientY || 0) - rect.top,
    }
  },

  handleCanvasTouchStart(e) {
    const touch = e.touches && e.touches[0]
    const pt = this.getTouchCanvasPoint(touch)
    if (!pt) return

    const slotIdx = hitTestSlot(this._lastGeometries, pt.x, pt.y)
    const item = slotIdx >= 0 ? this.data.images[slotIdx] : null

    this._liveImages = this.data.images.map((it) => ({ ...it }))
    this._touchState = {
      startX: pt.x,
      startY: pt.y,
      lastX: pt.x,
      lastY: pt.y,
      moved: false,
      slotIdx,
      startOffsetX: item ? item.offsetX || 0 : 0,
      startOffsetY: item ? item.offsetY || 0 : 0,
    }
  },

  handleCanvasTouchMove(e) {
    const state = this._touchState
    if (!state) return
    const touch = e.touches && e.touches[0]
    const pt = this.getTouchCanvasPoint(touch)
    if (!pt) return

    const totalDx = pt.x - state.startX
    const totalDy = pt.y - state.startY
    if (Math.hypot(totalDx, totalDy) > 5) {
      state.moved = true
    }

    if (!state.moved || state.slotIdx < 0 || this.data.swapSourceIndex >= 0) {
      return
    }

    const geom = this._lastGeometries[state.slotIdx]
    const liveItem = this._liveImages && this._liveImages[state.slotIdx]
    if (!geom || !liveItem) return

    const cached = this._previewImageCache[liveItem.path]
    const m = getImageDrawMetrics(
      liveItem.width || (cached && cached.width) || 800,
      liveItem.height || (cached && cached.height) || 800,
      geom.drawBox,
      liveItem
    )

    liveItem.offsetX =
      m.maxOffsetX > 0.5 ? clamp(state.startOffsetX + totalDx / m.maxOffsetX, -1, 1) : 0
    liveItem.offsetY =
      m.maxOffsetY > 0.5 ? clamp(state.startOffsetY + totalDy / m.maxOffsetY, -1, 1) : 0

    this.drawPreviewImmediate(this._liveImages)
  },

  handleCanvasTouchEnd() {
    const state = this._touchState
    this._touchState = null
    if (!state) return

    if (state.moved) {
      if (state.slotIdx >= 0 && this._liveImages && this._liveImages[state.slotIdx]) {
        const updated = this._liveImages[state.slotIdx]
        this.setData({
          [`images[${state.slotIdx}].offsetX`]: updated.offsetX,
          [`images[${state.slotIdx}].offsetY`]: updated.offsetY,
          activeSlotIndex: state.slotIdx,
          activeSlotScaleText: `${(updated.scale || 1).toFixed(1)}x`,
        })
      }
      this._liveImages = null
      return
    }

    this._liveImages = null
    const tappedIdx = state.slotIdx
    if (tappedIdx < 0) {
      this.setData(
        { activeSlotIndex: -1, swapSourceIndex: -1 },
        () => this.drawPreviewImmediate()
      )
      return
    }

    if (this.data.swapSourceIndex >= 0) {
      if (this.data.swapSourceIndex !== tappedIdx) {
        this.performSwap(this.data.swapSourceIndex, tappedIdx)
      } else {
        this.setData({ swapSourceIndex: -1 }, () => this.drawPreviewImmediate())
      }
      return
    }

    const tappedItem = this.data.images[tappedIdx]
    this.setData(
      {
        activeSlotIndex: tappedIdx,
        activeSlotScaleText: tappedItem ? `${(tappedItem.scale || 1).toFixed(1)}x` : '1.0x',
      },
      () => this.drawPreviewImmediate()
    )
  },

  // 高清离屏渲染导出
  generateExportImage() {
    return new Promise((resolve, reject) => {
      const layout = this.getCurrentLayout()
      if (!layout || !this.data.images.length) {
        reject(new Error('请先选择图片'))
        return
      }

      const exp = calcExportSize(this.data.aspectRatioId, this.data.exportQualityId)
      const exportW = exp.width
      const exportH = exp.height

      this.setData(
        {
          exportWidth: exportW,
          exportHeight: exportH,
        },
        () => {
          wx.createSelectorQuery()
            .in(this)
            .select('#exportCanvas')
            .fields({ node: true, size: true })
            .exec(async (res) => {
              const canvas = res && res[0] && res[0].node
              if (!canvas) {
                reject(new Error('无法获取导出画布'))
                return
              }
              const ctx = canvas.getContext('2d')
              if (!ctx) {
                reject(new Error('无法创建导出画布上下文'))
                return
              }

              canvas.width = exportW
              canvas.height = exportH
              ctx.setTransform(1, 0, 0, 1, 0, 0)

              try {
                const exportCache = {}
                await Promise.all(
                  this.data.images.map(async (item) => {
                    if (item && item.path && !exportCache[item.path]) {
                      exportCache[item.path] = await loadCanvasImage(canvas, item.path)
                    }
                  })
                )

                renderCollage(ctx, exportW, exportH, {
                  layout,
                  images: this.data.images,
                  imageCache: exportCache,
                  bgColor: this.data.bgColor,
                  outerPadding: this.data.outerPadding,
                  innerGap: this.data.innerGap,
                  borderRadius: this.data.borderRadius,
                  isExport: true,
                })

                setTimeout(() => {
                  const fileType = this.data.bgColor === 'transparent' ? 'png' : 'jpg'
                  wx.canvasToTempFilePath({
                    canvas,
                    x: 0,
                    y: 0,
                    width: exportW,
                    height: exportH,
                    destWidth: exportW,
                    destHeight: exportH,
                    fileType,
                    quality: 0.92,
                    success: (out) => {
                      if (out && out.tempFilePath) {
                        resolve(out.tempFilePath)
                      } else {
                        reject(new Error('生成拼图文件失败'))
                      }
                    },
                    fail: (err) => {
                      reject(new Error((err && err.errMsg) || '导出画布失败'))
                    },
                  })
                }, 40)
              } catch (err) {
                reject(err)
              }
            })
        }
      )
    })
  },

  async handlePreviewExport() {
    if (this.data.isExporting || !this.data.images.length) return
    this.setData({ isExporting: true })
    wx.showLoading({ title: '正在生成高清图...', mask: true })
    try {
      const tempPath = await this.generateExportImage()
      this.cleanupTempExport()
      this._lastTempPath = tempPath
      wx.hideLoading()
      this.setData({ isExporting: false, lastExportPath: tempPath })
      wx.previewImage({
        current: tempPath,
        urls: [tempPath],
      })
    } catch (err) {
      wx.hideLoading()
      this.setData({ isExporting: false })
      wx.showToast({ title: (err && err.message) || '生成失败', icon: 'none' })
    }
  },

  async handleSaveToAlbum() {
    if (this.data.isExporting || !this.data.images.length) return
    this.setData({ isExporting: true })
    wx.showLoading({ title: '正在合成拼图...', mask: true })
    try {
      const tempPath = await this.generateExportImage()
      this.cleanupTempExport()
      this._lastTempPath = tempPath
      wx.hideLoading()
      this.setData({ isExporting: false, lastExportPath: tempPath })

      wx.saveImageToPhotosAlbum({
        filePath: tempPath,
        success: () => {
          try {
            wx.vibrateShort({ type: 'light' })
          } catch (e) {}
          wx.showToast({ title: '拼图已保存到相册', icon: 'success', duration: 1800 })
        },
        fail: (err) => {
          const errMsg = (err && err.errMsg) || ''
          if (errMsg.indexOf('cancel') !== -1) return
          if (
            errMsg.indexOf('auth deny') !== -1 ||
            errMsg.indexOf('auth denied') !== -1 ||
            errMsg.indexOf('authorize') !== -1
          ) {
            wx.showModal({
              title: '需要相册权限',
              content: '请在设置中开启「保存到相册」权限，以便保存生成的拼图。',
              confirmText: '去设置',
              cancelText: '取消',
              success: (modalRes) => {
                if (modalRes.confirm) {
                  wx.openSetting({
                    success: (settingRes) => {
                      if (settingRes.authSetting && settingRes.authSetting['scope.writePhotosAlbum']) {
                        wx.saveImageToPhotosAlbum({ filePath: tempPath })
                      }
                    },
                  })
                }
              },
            })
            return
          }
          wx.showToast({ title: '保存失败，请重试', icon: 'none' })
        },
      })
    } catch (err) {
      wx.hideLoading()
      this.setData({ isExporting: false })
      wx.showToast({ title: (err && err.message) || '合成失败', icon: 'none' })
    }
  },
})
