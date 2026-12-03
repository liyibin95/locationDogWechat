const UPNG = require('../../utils/vendor/upng.js')

const CNUM_OPTIONS = [
  { value: 32, label: '32 色', desc: '极限压缩' },
  { value: 64, label: '64 色', desc: '高压缩率' },
  { value: 128, label: '128 色', desc: '均衡推荐' },
  { value: 256, label: '256 色', desc: '高清常用' },
  { value: 0, label: '无损原色', desc: '不量化' },
]

const DIMENSION_OPTIONS = [
  { value: 0, label: '保持原尺寸' },
  { value: 1920, label: '最长边 1920' },
  { value: 1280, label: '最长边 1280' },
  { value: 800, label: '最长边 800' },
]

function formatBytes(bytes) {
  const num = Number(bytes) || 0
  if (num < 1024) {
    return `${num} B`
  }
  if (num < 1024 * 1024) {
    return `${(num / 1024).toFixed(1)} KB`
  }
  return `${(num / (1024 * 1024)).toFixed(2)} MB`
}

function calcTargetSize(origWidth, origHeight, maxDimension) {
  if (!origWidth || !origHeight) {
    return { width: 0, height: 0 }
  }
  if (!maxDimension || maxDimension <= 0 || (origWidth <= maxDimension && origHeight <= maxDimension)) {
    return { width: origWidth, height: origHeight }
  }
  const ratio = maxDimension / Math.max(origWidth, origHeight)
  return {
    width: Math.max(1, Math.round(origWidth * ratio)),
    height: Math.max(1, Math.round(origHeight * ratio)),
  }
}

function getFileSizeFallback(fs, filePath) {
  return new Promise((resolve) => {
    fs.getFileInfo({
      filePath,
      success: (res) => resolve(res.size || 0),
      fail: () => resolve(0),
    })
  })
}

function readFileAsArrayBuffer(fs, filePath) {
  return new Promise((resolve, reject) => {
    fs.readFile({
      filePath,
      success: (res) => {
        if (res.data instanceof ArrayBuffer) {
          resolve(res.data)
        } else {
          reject(new Error('读取文件未返回 ArrayBuffer'))
        }
      },
      fail: (err) => reject(new Error((err && err.errMsg) || '读取图片文件失败')),
    })
  })
}

function writeArrayBufferToFile(fs, filePath, arrayBuffer) {
  return new Promise((resolve, reject) => {
    fs.writeFile({
      filePath,
      data: arrayBuffer,
      success: () => resolve(filePath),
      fail: (err) => reject(new Error((err && err.errMsg) || '写入压缩图片失败')),
    })
  })
}

Page({
  data: {
    cnumOptions: CNUM_OPTIONS,
    dimensionOptions: DIMENSION_OPTIONS,
    cnum: 256,
    maxDimension: 1920,
    original: null,
    targetWidth: 0,
    targetHeight: 0,
    canvasWidth: 1,
    canvasHeight: 1,
    compressed: null,
    isCompressing: false,
    errorMessage: '',
  },

  onUnload() {
    this.cleanupTempOutput()
  },

  cleanupTempOutput() {
    if (!this._lastOutputPath) return
    const pathToRemove = this._lastOutputPath
    this._lastOutputPath = ''
    try {
      const fs = wx.getFileSystemManager()
      fs.unlink({
        filePath: pathToRemove,
        fail: () => {},
      })
    } catch (e) {}
  },

  handleChooseImage() {
    if (this.data.isCompressing) return
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['original'],
      success: async (res) => {
        const file = res.tempFiles && res.tempFiles[0]
        if (!file || !file.tempFilePath) return

        const filePath = file.tempFilePath
        const fs = wx.getFileSystemManager()
        let fileSize = Number(file.size) || 0
        if (!fileSize) {
          fileSize = await getFileSizeFallback(fs, filePath)
        }

        wx.getImageInfo({
          src: filePath,
          success: (info) => {
            this.cleanupTempOutput()
            const origWidth = info.width || 0
            const origHeight = info.height || 0
            const imgType = String(info.type || 'image').toLowerCase()
            const target = calcTargetSize(origWidth, origHeight, this.data.maxDimension)

            this.setData({
              original: {
                path: filePath,
                width: origWidth,
                height: origHeight,
                size: fileSize,
                sizeText: formatBytes(fileSize),
                type: imgType,
                typeUpper: imgType.toUpperCase(),
              },
              targetWidth: target.width,
              targetHeight: target.height,
              canvasWidth: target.width || 1,
              canvasHeight: target.height || 1,
              compressed: null,
              errorMessage: '',
            })
          },
          fail: () => {
            wx.showToast({
              title: '读取图片信息失败',
              icon: 'none',
            })
          },
        })
      },
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.indexOf('cancel') !== -1) return
        wx.showToast({
          title: '选择图片失败',
          icon: 'none',
        })
      },
    })
  },

  handleSelectCnum(e) {
    if (this.data.isCompressing) return
    const cnum = Number(e.currentTarget.dataset.value)
    if (Number.isNaN(cnum)) return
    this.setData({
      cnum,
      errorMessage: '',
    })
  },

  handleSelectDimension(e) {
    if (this.data.isCompressing) return
    const maxDimension = Number(e.currentTarget.dataset.value)
    if (Number.isNaN(maxDimension)) return

    const original = this.data.original
    const target = original
      ? calcTargetSize(original.width, original.height, maxDimension)
      : { width: 0, height: 0 }

    this.setData({
      maxDimension,
      targetWidth: target.width,
      targetHeight: target.height,
      canvasWidth: target.width || 1,
      canvasHeight: target.height || 1,
      errorMessage: '',
    })
  },

  async extractRgbaViaUpng(fs, filePath, expectedWidth, expectedHeight) {
    const buffer = await readFileAsArrayBuffer(fs, filePath)
    const decoded = UPNG.decode(buffer)
    if (!decoded || decoded.width !== expectedWidth || decoded.height !== expectedHeight) {
      throw new Error('PNG 尺寸不匹配，回退至 Canvas 解码')
    }
    const rgbaFrames = UPNG.toRGBA8(decoded)
    if (!rgbaFrames || !rgbaFrames.length || !rgbaFrames[0]) {
      throw new Error('PNG 像素解码为空')
    }
    const rgbaBuffer = rgbaFrames[0]
    if (rgbaBuffer.byteLength !== expectedWidth * expectedHeight * 4) {
      throw new Error('PNG 像素缓冲区长度异常')
    }
    return rgbaBuffer
  },

  extractRgbaViaCanvas(filePath, targetWidth, targetHeight) {
    return new Promise((resolve, reject) => {
      this.setData(
        {
          canvasWidth: targetWidth,
          canvasHeight: targetHeight,
        },
        () => {
          wx.createSelectorQuery()
            .in(this)
            .select('#compressCanvas')
            .fields({ node: true, size: true })
            .exec((res) => {
              const canvas = res && res[0] && res[0].node
              if (!canvas) {
                reject(new Error('无法获取离屏 Canvas 节点'))
                return
              }
              const ctx = canvas.getContext('2d')
              if (!ctx) {
                reject(new Error('无法创建 Canvas 2D 上下文'))
                return
              }

              canvas.width = targetWidth
              canvas.height = targetHeight
              ctx.clearRect(0, 0, targetWidth, targetHeight)

              const img = canvas.createImage()
              img.onload = () => {
                try {
                  ctx.drawImage(img, 0, 0, targetWidth, targetHeight)
                  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight)
                  const raw = imageData.data
                  const rgbaBuffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
                  if (rgbaBuffer.byteLength !== targetWidth * targetHeight * 4) {
                    reject(new Error('Canvas 提取的像素缓冲区大小异常'))
                    return
                  }
                  resolve(rgbaBuffer)
                } catch (err) {
                  reject(new Error((err && err.message) || 'Canvas 绘制或提取像素失败'))
                }
              }
              img.onerror = () => {
                reject(new Error('图片加载到 Canvas 失败'))
              }
              img.src = filePath
            })
        }
      )
    })
  },

  handleCompress() {
    const { original, targetWidth, targetHeight, cnum, isCompressing } = this.data
    if (!original || !original.path) {
      wx.showToast({
        title: '请先选择图片',
        icon: 'none',
      })
      return
    }
    if (isCompressing || !targetWidth || !targetHeight) return

    this.setData({
      isCompressing: true,
      errorMessage: '',
    })
    wx.showLoading({
      title: '正在本地压缩...',
      mask: true,
    })

    // 留出渲染时间让加载弹窗先行显示，再执行同步 CPU 压缩
    setTimeout(async () => {
      try {
        const fs = wx.getFileSystemManager()
        const canDirectDecodePng =
          original.type === 'png' &&
          targetWidth === original.width &&
          targetHeight === original.height

        let rgbaBuffer = null
        if (canDirectDecodePng) {
          try {
            rgbaBuffer = await this.extractRgbaViaUpng(fs, original.path, targetWidth, targetHeight)
          } catch (e) {
            rgbaBuffer = null
          }
        }

        if (!rgbaBuffer) {
          rgbaBuffer = await this.extractRgbaViaCanvas(original.path, targetWidth, targetHeight)
        }

        const startAt = Date.now()
        const encodedRaw = UPNG.encode([rgbaBuffer], targetWidth, targetHeight, cnum)
        const elapsedMs = Math.max(1, Date.now() - startAt)

        const encodedBuffer =
          encodedRaw instanceof ArrayBuffer
            ? encodedRaw
            : encodedRaw.buffer.slice(encodedRaw.byteOffset, encodedRaw.byteOffset + encodedRaw.byteLength)

        const outputPath = `${wx.env.USER_DATA_PATH}/upng_out_${Date.now()}.png`
        await writeArrayBufferToFile(fs, outputPath, encodedBuffer)

        this.cleanupTempOutput()
        this._lastOutputPath = outputPath

        const compressedSize = encodedBuffer.byteLength
        const origSize = original.size || 0
        const diffBytes = origSize - compressedSize
        const isSmaller = diffBytes > 0
        let diffPercentText = '0%'
        if (origSize > 0) {
          const pct = Math.abs((diffBytes / origSize) * 100).toFixed(1)
          diffPercentText = isSmaller ? `-${pct}%` : `+${pct}%`
        }

        wx.hideLoading()
        try {
          wx.vibrateShort({ type: 'light' })
        } catch (e) {}

        this.setData({
          isCompressing: false,
          compressed: {
            path: outputPath,
            width: targetWidth,
            height: targetHeight,
            size: compressedSize,
            sizeText: formatBytes(compressedSize),
            savedText: isSmaller ? `节省 ${formatBytes(diffBytes)}` : `增加 ${formatBytes(Math.abs(diffBytes))}`,
            diffPercentText,
            isSmaller,
            elapsedMs,
            cnum,
            cnumLabel: cnum === 0 ? '无损原色' : `${cnum} 色`,
          },
        })
      } catch (err) {
        wx.hideLoading()
        const msg = (err && err.message) || '图片压缩失败，请更换图片或减小尺寸重试'
        this.setData({
          isCompressing: false,
          errorMessage: msg,
        })
        wx.showToast({
          title: '压缩失败',
          icon: 'none',
        })
      }
    }, 50)
  },

  handlePreview(e) {
    const target = e.currentTarget.dataset.target
    const { original, compressed } = this.data
    if (!original) return

    const urls = [original.path]
    if (compressed && compressed.path) {
      urls.push(compressed.path)
    }

    const current = target === 'compressed' && compressed ? compressed.path : original.path
    wx.previewImage({
      current,
      urls,
    })
  },

  handleSaveToAlbum() {
    const { compressed } = this.data
    if (!compressed || !compressed.path) return

    wx.saveImageToPhotosAlbum({
      filePath: compressed.path,
      success: () => {
        wx.showToast({
          title: '已保存到相册',
          icon: 'success',
          duration: 1800,
        })
      },
      fail: (err) => {
        const errMsg = (err && err.errMsg) || ''
        if (errMsg.indexOf('cancel') !== -1) return
        if (errMsg.indexOf('auth deny') !== -1 || errMsg.indexOf('auth denied') !== -1 || errMsg.indexOf('authorize') !== -1) {
          wx.showModal({
            title: '需要相册权限',
            content: '请在设置中开启「保存到相册」权限，以便保存压缩后的图片。',
            confirmText: '去设置',
            cancelText: '取消',
            success: (modalRes) => {
              if (modalRes.confirm) {
                wx.openSetting({
                  success: (settingRes) => {
                    if (settingRes.authSetting && settingRes.authSetting['scope.writePhotosAlbum']) {
                      this.handleSaveToAlbum()
                    }
                  },
                })
              }
            },
          })
          return
        }
        wx.showToast({
          title: '保存失败，请重试',
          icon: 'none',
        })
      },
    })
  },
})
