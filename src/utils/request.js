/**
 * 网络请求通用工具封装 (基于 wx.request)
 */
import { API_CONFIG } from '../api/config'

let activeRequestCount = 0

function showLoading(title = '加载中...') {
  if (activeRequestCount === 0) {
    wx.showLoading({ title, mask: true })
  }
  activeRequestCount++
}

function hideLoading() {
  if (activeRequestCount > 0) {
    activeRequestCount--
  }
  if (activeRequestCount === 0) {
    wx.hideLoading()
  }
}

/**
 * 核心请求方法
 * @param {Object} options 请求配置
 * @param {string} options.url 请求地址 (相对路径如 '/api/devices/bind' 或绝对路径)
 * @param {'GET'|'POST'|'PUT'|'DELETE'} [options.method='GET'] 请求方式
 * @param {Object} [options.data] 请求参数 / Body
 * @param {Object} [options.header] 自定义请求头
 * @param {number} [options.timeout] 超时时间 (毫秒)
 * @param {boolean} [options.showLoading=false] 是否显示加载中弹窗
 * @param {string} [options.loadingTitle='加载中...'] 加载中提示文案
 * @param {boolean} [options.showErrorToast=false] 是否在接口异常时自动弹 Toast 提示
 * @returns {Promise<any>}
 */
export function request(options = {}) {
  const {
    url = '',
    method = 'GET',
    data = {},
    header = {},
    timeout = API_CONFIG.timeout || 10000,
    showLoading: needLoading = false,
    loadingTitle = '加载中...',
    showErrorToast = false,
  } = options

  // 补全完整请求地址
  const fullUrl = /^https?:\/\//i.test(url)
    ? url
    : `${API_CONFIG.baseUrl.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`

  // 合并全局请求头
  const headers = {
    'Content-Type': 'application/json',
    ...(API_CONFIG.apiKey ? { 'x-api-key': API_CONFIG.apiKey } : {}),
    ...header,
  }

  if (needLoading) {
    showLoading(loadingTitle)
  }

  return new Promise((resolve, reject) => {
    wx.request({
      url: fullUrl,
      method: method.toUpperCase(),
      data,
      header: headers,
      timeout,
      success(res) {
        if (needLoading) hideLoading()

        // HTTP 状态码 200 ~ 299 认定为成功
        if (res.statusCode >= 200 && res.statusCode < 300) {
          const resData = res.data

          // 兼容处理通用业务响应体结构: { code: 0/200, data: ..., message: ... }
          if (
            resData &&
            typeof resData === 'object' &&
            resData.code !== undefined &&
            resData.code !== 0 &&
            resData.code !== 200
          ) {
            const bizError = new Error(resData.message || resData.msg || '业务请求失败')
            bizError.code = resData.code
            bizError.response = resData
            if (showErrorToast) {
              wx.showToast({ title: bizError.message, icon: 'none' })
            }
            return reject(bizError)
          }

          resolve(resData)
        } else {
          // 非 2xx 响应
          const errorMsg =
            (res.data && (res.data.message || res.data.msg || res.data.error)) ||
            `接口响应失败 (HTTP ${res.statusCode})`
          const err = new Error(errorMsg)
          err.statusCode = res.statusCode
          err.response = res.data
          if (showErrorToast) {
            wx.showToast({ title: errorMsg, icon: 'none' })
          }
          reject(err)
        }
      },
      fail(err) {
        if (needLoading) hideLoading()
        const errMsg = err.errMsg || '网络请求失败，请检查网络连接'
        const networkError = new Error(errMsg)
        if (showErrorToast) {
          wx.showToast({ title: errMsg, icon: 'none' })
        }
        reject(networkError)
      },
    })
  })
}

// 封装快捷语义化方法
request.get = (url, data = {}, options = {}) => {
  return request({ ...options, url, method: 'GET', data })
}

request.post = (url, data = {}, options = {}) => {
  return request({ ...options, url, method: 'POST', data })
}

request.put = (url, data = {}, options = {}) => {
  return request({ ...options, url, method: 'PUT', data })
}

request.delete = (url, data = {}, options = {}) => {
  return request({ ...options, url, method: 'DELETE', data })
}

export default request
