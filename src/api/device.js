import request from '../utils/request'

/**
 * 签到增加积分/设备奖励接口
 * 对应: GET /api/devices/increase?wechatId=xxx&reason=xxx
 *
 * @param {Object} params
 * @param {string} params.wechatId - 微信小程序用户 ID
 * @param {string} [params.reason='微信签到奖励'] - 签到原因说明
 * @param {Object} [options] - 附加请求配置
 * @returns {Promise<any>}
 */
export function increaseCheckinApi({ wechatId, reason = '微信签到奖励' }, options = {}) {
  return request.get(
    '/api/devices/increase',
    {
      wechatId,
      reason,
    },
    options,
  )
}

/**
 * 按月查询微信每日签到历史记录
 * 对应: GET /api/devices/checkins
 *
 * @param {Object} params
 * @param {string} [params.wechatId] - 微信用户标识（兼容 wxId / openid）
 * @param {string} [params.deviceId] - 设备唯一标识（可选，用于反查绑定的 wechatId）
 * @param {string} [params.month] - 查询月份，格式 YYYY-MM（默认当前北京时间月份）
 * @param {number} [params.year] - 年份（可选，配合 month=12 使用）
 * @param {Object} [options] - 附加请求配置
 * @returns {Promise<{ points: number, todayCheckedIn: boolean, checkedInDates: string[], days: Array, raw: any }>}
 */
export async function getDeviceCheckinsApi({ wechatId, deviceId, month, year } = {}, options = {}) {
  const query = {}
  if (wechatId) query.wechatId = wechatId
  if (deviceId) query.deviceId = deviceId
  if (month !== undefined && month !== null && month !== '') query.month = month
  if (year !== undefined && year !== null && year !== '') query.year = year

  const res = await request.get('/api/devices/checkins', query, options)
  if (res && res.success === false) {
    const err = new Error(res.message || res.msg || '查询签到历史失败')
    err.response = res
    throw err
  }

  const payload = (res && res.data && typeof res.data === 'object' ? res.data : res) || {}
  return {
    points: Number(payload.points) || 0,
    todayCheckedIn: Boolean(payload.todayCheckedIn),
    checkedInDates: Array.isArray(payload.checkedInDates)
      ? payload.checkedInDates.map((d) => String(d || '').trim()).filter(Boolean)
      : [],
    days: Array.isArray(payload.days) ? payload.days : [],
    raw: res,
  }
}

export const getCheckinsApi = getDeviceCheckinsApi

/**
 * 绑定设备接口
 *
 * @param {Object} params
 * @param {string} params.wechatId - 微信小程序用户 ID
 * @param {string} params.deviceId - 待绑定的设备 ID
 * @param {string} [params.mode='byWechatId'] - 绑定模式
 * @param {Object} [options] - 附加请求配置 (如 showLoading, showErrorToast 等)
 * @returns {Promise<{ ok: boolean, data: any }>}
 */
export async function bindDevice({ wechatId, deviceId, mode = 'byWechatId' }, options = {}) {
  const res = await request.post(
    '/api/devices/bind',
    {
      mode,
      wechatId,
      deviceId,
    },
    options,
  )
  return { ok: true, data: res }
}

// 别名导出，保持与旧函数名称兼容
export const bindDeviceApi = bindDevice

/**
 * 解绑设备接口
 *
 * @param {Object} params
 * @param {string} params.wechatId
 * @param {string} params.deviceId
 * @param {Object} [options]
 * @returns {Promise<any>}
 */
export function unbindDevice({ wechatId, deviceId }, options = {}) {
  return request.post('/api/devices/unbind', { wechatId, deviceId }, options)
}

/**
 * 获取设备状态/详情接口
 *
 * @param {string} deviceId
 * @param {Object} [options]
 * @returns {Promise<any>}
 */
export function getDeviceDetail(deviceId, options = {}) {
  return request.get(`/api/devices/${encodeURIComponent(deviceId)}`, {}, options)
}

/**
 * 查询微信用户关联的客户端信息（积分与设备绑定数据）
 * 对应: GET /api/devices/client?wechatId=xxx
 *
 * @param {Object} params
 * @param {string} params.wechatId - 微信小程序用户 openid
 * @param {Object} [options] - 附加请求配置
 * @returns {Promise<{ success: boolean, registered: boolean, data: Object|null, raw: any }>}
 */
export async function getDeviceClientApi({ wechatId } = {}, options = {}) {
  const res = await request.get(
    '/api/devices/client',
    { wechatId },
    {
      ...options,
      header: {
        Accept: '*/*',
        ...(options.header || {}),
      },
    },
  )

  if (res && res.success === false) {
    const err = new Error(res.message || res.msg || '查询客户端信息失败')
    err.response = res
    throw err
  }

  return {
    success: res ? res.success !== false : true,
    registered: Boolean(res && res.registered),
    data: res && res.data && typeof res.data === 'object' ? res.data : null,
    raw: res,
  }
}
