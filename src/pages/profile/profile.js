import { getOverview, updateUserDevice } from '../../utils/store'
import { shortId } from '../../utils/format'
import { bindDeviceApi, unbindDevice } from '../../api'
import { ensureWechatLogin, getCachedOpenId } from '../../utils/auth'

Page({
  data: {
    viewState: 'loading',
    errorMessage: '',
    user: null,
    shortIdText: '',
    rawId: '',
    checkedToday: false,

    // 修改绑定设备弹窗
    showDeviceModal: false,
    inputDeviceId: '',
    isSubmitting: false,
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 })
    }
    this.load()
    ensureWechatLogin()
      .then(() => {
        this.load()
      })
      .catch(() => {})
  },

  load() {
    const overview = getOverview()
    if (overview.error || !overview.data) {
      this.setData({
        viewState: 'error',
        errorMessage: overview.error ? overview.error.message : '用户资料载入失败',
      })
      return
    }
    this.setData({
      viewState: 'ready',
      user: overview.data.user,
      rawId: overview.data.user.id,
      shortIdText: shortId(overview.data.user.id),
      checkedToday: overview.data.checkedToday,
    })
  },

  handleRetry() {
    this.load()
  },

  copyUserId() {
    const id = this.data.rawId || (this.data.user && this.data.user.id)
    if (!id) return
    wx.setClipboardData({
      data: id,
      success: () => {
        wx.showToast({
          title: '已复制用户ID',
          icon: 'success',
          duration: 1500,
        })
      },
    })
  },

  copyText(e) {
    const text = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.text) || ''
    if (!text) return
    wx.setClipboardData({
      data: text,
      success: () => {
        wx.showToast({
          title: '已复制',
          icon: 'success',
          duration: 1500,
        })
      },
    })
  },

  goCheckin() {
    wx.switchTab({ url: '/pages/index/index' })
  },

  openDeviceModal() {
    const currentDeviceId = (this.data.user && this.data.user.deviceId) || ''
    this.setData({
      showDeviceModal: true,
      inputDeviceId: currentDeviceId,
    })
  },

  closeDeviceModal() {
    if (this.data.isSubmitting) return
    this.setData({
      showDeviceModal: false,
    })
  },

  onDeviceInput(e) {
    this.setData({
      inputDeviceId: e.detail.value,
    })
  },

  clearDeviceInput() {
    this.setData({
      inputDeviceId: '',
    })
  },

  handleUnbindDevice() {
    let wechatId = getCachedOpenId() || this.data.rawId || (this.data.user && this.data.user.id)
    const currentDeviceId = this.data.user && this.data.user.deviceId
    if (!wechatId || !currentDeviceId) return

    wx.showModal({
      title: '解除绑定确认',
      content: `确定要解除当前设备 (${currentDeviceId}) 的绑定吗？`,
      confirmText: '确定解绑',
      confirmColor: '#e11d48',
      cancelText: '取消',
      success: async (result) => {
        if (result.confirm) {
          this.setData({ isSubmitting: true })
          try {
            if (!getCachedOpenId()) {
              await ensureWechatLogin()
              wechatId = getCachedOpenId() || wechatId
            }
            await unbindDevice({ wechatId, deviceId: currentDeviceId })
          } catch (e) {
            // 忽略远程接口异常，允许本地解绑生效
          }
          updateUserDevice(wechatId, '')
          this.setData({
            isSubmitting: false,
            showDeviceModal: false,
            inputDeviceId: '',
          })
          this.load()
          wx.showToast({
            title: '已解除绑定',
            icon: 'success',
            duration: 1500,
          })
        }
      },
    })
  },

  async handleBindDevice() {
    const deviceId = String(this.data.inputDeviceId || '').trim()
    const currentDeviceId = this.data.user && this.data.user.deviceId
    let wechatId = getCachedOpenId() || this.data.rawId || (this.data.user && this.data.user.id)

    if (!deviceId) {
      if (currentDeviceId) {
        this.handleUnbindDevice()
        return
      }
      wx.showToast({
        title: '请输入设备 ID',
        icon: 'none',
      })
      return
    }

    this.setData({ isSubmitting: true })

    try {
      if (!getCachedOpenId()) {
        await ensureWechatLogin()
        this.load()
        wechatId = getCachedOpenId()
      }
      if (!wechatId) {
        throw new Error('未获取到微信用户 openid')
      }

      await bindDeviceApi({ wechatId, deviceId })
      // 接口返回成功，持久化到本地数据存储
      updateUserDevice(wechatId, deviceId)
      this.setData({
        isSubmitting: false,
        showDeviceModal: false,
      })
      this.load()
      wx.showToast({
        title: '设备绑定成功',
        icon: 'success',
        duration: 2000,
      })
    } catch (err) {
      this.setData({ isSubmitting: false })
      wx.showModal({
        title: '绑定接口提示',
        content: `${err.message || '网络请求失败'}\n\n如需连接实际服务，请在 src/api/config.js 中配置正确的接口域名与 API Key。是否仍将设备 ID 保存至本地？`,
        confirmText: '保存本地',
        cancelText: '取消',
        success: (result) => {
          if (result.confirm) {
            updateUserDevice(wechatId, deviceId)
            this.setData({
              showDeviceModal: false,
            })
            this.load()
            wx.showToast({
              title: '已保存至本地',
              icon: 'success',
            })
          }
        },
      })
    }
  },
})
