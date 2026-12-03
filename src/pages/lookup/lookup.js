import { getUserDetail, getLookupHints } from '../../utils/store'
import { shortId } from '../../utils/format'
import { ensureWechatLogin } from '../../utils/auth'

Page({
  data: {
    inputId: '',
    currentId: '',
    currentShortId: '',
    demoId: '',
    demoShortId: '',
    viewState: 'idle',
    errorMessage: '',
    detail: null,
  },

  onLoad(options) {
    this.loadHints()
    if (options && options.id) {
      this.setData({ inputId: options.id })
      this.handleQuery()
    }
  },

  onShow() {
    this.loadHints()
    ensureWechatLogin()
      .then(() => {
        this.loadHints()
      })
      .catch(() => {})
  },

  loadHints() {
    const result = getLookupHints()
    if (result.error || !result.data) {
      this.setData({
        viewState: 'error',
        errorMessage: result.error ? result.error.message : '本地数据不可用',
      })
      return
    }
    this.setData({
      currentId: result.data.currentUserId,
      currentShortId: shortId(result.data.currentUserId),
      demoId: result.data.demoUserId,
      demoShortId: shortId(result.data.demoUserId),
    })
    if (this.data.viewState === 'error') this.setData({ viewState: 'idle' })
  },

  onInput(event) {
    this.setData({ inputId: event.detail.value })
  },

  clearInput() {
    this.setData({ inputId: '', viewState: 'idle', detail: null })
  },

  fillId(event) {
    const id = event.currentTarget.dataset.id
    this.setData({ inputId: id })
    this.handleQuery()
  },

  handleQuery() {
    const id = String(this.data.inputId || '').trim()
    if (!id) {
      wx.showToast({
        title: '请输入小程序用户ID',
        icon: 'none',
      })
      this.setData({ viewState: 'error', errorMessage: '请输入小程序用户 ID', detail: null })
      return
    }
    this.setData({ viewState: 'loading', errorMessage: '', detail: null })
    const result = getUserDetail(id)
    if (result.error) {
      this.setData({ viewState: 'error', errorMessage: result.error.message })
      return
    }
    if (!result.data) {
      this.setData({ viewState: 'empty', detail: null })
      return
    }
    const detail = result.data
    this.setData({
      viewState: 'found',
      detail: {
        ...detail,
        shortIdText: shortId(detail.id),
        identityLabel: detail.isCurrentUser ? '当前本机登录用户' : '已认证小程序用户',
      },
    })
  },

  handleRetry() {
    this.setData({ viewState: 'idle', errorMessage: '' })
    this.loadHints()
  },

  goProfile() {
    wx.switchTab({ url: '/pages/profile/profile' })
  },
})

