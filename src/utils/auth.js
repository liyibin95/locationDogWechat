import { code2SessionApi } from '../api'
import { getWechatAuthState, syncWechatUser } from './store'

let inflightLoginPromise = null
let hasVerifiedInSession = false

/**
 * 调用 wx.login 获取临时登录凭证 code
 * @returns {Promise<string>}
 */
export function wxLogin() {
  return new Promise((resolve, reject) => {
    wx.login({
      success(res) {
        if (res && res.code) {
          resolve(res.code)
        } else {
          reject(new Error((res && res.errMsg) || 'wx.login 未返回有效 code'))
        }
      },
      fail(err) {
        reject(new Error((err && err.errMsg) || 'wx.login 调用失败'))
      },
    })
  })
}

/**
 * 获取本地已同步的真实微信 openid（未登录成功前返回空字符串）
 * @returns {string}
 */
export function getCachedOpenId() {
  const state = getWechatAuthState()
  return state.isWechatAuth ? state.openid : ''
}

/**
 * 确保已完成微信登录并拿到真实 openid。
 * 并发调用会复用同一个登录请求，避免重复调用 wx.login 与 code2session。
 *
 * @param {Object} [options]
 * @param {boolean} [options.force=false] - 是否强制重新调用 wx.login 刷新 session
 * @returns {Promise<{ openid: string, session_key: string, unionid: string, user?: any }>}
 */
export function ensureWechatLogin({ force = false } = {}) {
  if (!force && hasVerifiedInSession) {
    const cached = getWechatAuthState()
    if (cached.isWechatAuth && cached.openid) {
      return Promise.resolve({
        openid: cached.openid,
        session_key: cached.sessionKey,
        unionid: cached.unionid,
      })
    }
  }

  if (inflightLoginPromise && !force) {
    return inflightLoginPromise
  }

  const task = (async () => {
    const code = await wxLogin()
    const session = await code2SessionApi(code)
    const synced = syncWechatUser({
      openid: session.openid,
      sessionKey: session.session_key,
      unionid: session.unionid,
    })

    if (synced.error) {
      throw new Error(synced.error.message || '保存微信用户信息失败')
    }

    const app = typeof getApp === 'function' ? getApp() : null
    if (app && app.globalData) {
      app.globalData.wechatOpenId = session.openid
      app.globalData.wechatUnionId = session.unionid || ''
      app.globalData.wechatSessionKey = session.session_key || ''
      app.globalData.loginError = ''
    }

    hasVerifiedInSession = true
    return {
      openid: session.openid,
      session_key: session.session_key,
      unionid: session.unionid,
      user: synced.data,
    }
  })()

  inflightLoginPromise = task.finally(() => {
    if (inflightLoginPromise === task) {
      inflightLoginPromise = null
    }
  })

  return inflightLoginPromise
}
