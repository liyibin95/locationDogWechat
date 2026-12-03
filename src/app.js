import { initDb } from './utils/store'
import { ensureWechatLogin, getCachedOpenId } from './utils/auth'

App({
  globalData: {
    appName: '草海工具签到',
    lastCheckinResult: null,
    bootstrapError: '',
    wechatOpenId: '',
    wechatUnionId: '',
    wechatSessionKey: '',
    loginError: '',
  },

  onLaunch() {
    this.bootstrapDb()
    this.bootstrapWechatAuth()
  },

  onShow() {
    // 仅初始化本地数据库与微信登录态，实际每日签到在首页进入时调用接口并同步本地状态
    this.bootstrapDb()
    this.bootstrapWechatAuth()
  },

  bootstrapDb() {
    const result = initDb()
    this.globalData.bootstrapError = result.error ? result.error.message : ''
    this.globalData.wechatOpenId = getCachedOpenId()
  },

  bootstrapWechatAuth() {
    ensureWechatLogin().catch((err) => {
      this.globalData.loginError = (err && err.message) || '微信登录失败'
    })
  },
})
