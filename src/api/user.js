import request from '../utils/request'

/**
 * 查询指定小程序用户详情及签到记录
 *
 * @param {string} userId - 小程序用户 ID (如 wxid_xxx)
 * @param {Object} [options] - 附加请求配置
 * @returns {Promise<any>}
 */
export function queryUserDetailApi(userId, options = {}) {
  return request.get(`/api/users/${encodeURIComponent(userId)}`, {}, options)
}

/**
 * 获取当前用户签到概览
 *
 * @param {string} userId - 用户 ID
 * @param {Object} [options]
 * @returns {Promise<any>}
 */
export function getCheckinOverviewApi(userId, options = {}) {
  return request.get('/api/checkin/overview', { userId }, options)
}

/**
 * 用户手动签到打卡 / 增加积分接口
 * 对应: GET /api/devices/increase?wechatId=xxx&reason=xxx
 *
 * @param {Object} params
 * @param {string} [params.wechatId] - 微信用户 ID
 * @param {string} [params.userId] - 兼容别名
 * @param {string} [params.reason='微信签到奖励'] - 签到说明
 * @param {Object} [options]
 * @returns {Promise<any>}
 */
export function doCheckinApi({ wechatId, userId, reason = '微信签到奖励' }, options = {}) {
  const finalWechatId = wechatId || userId
  return request.get('/api/devices/increase', { wechatId: finalWechatId, reason }, options)
}

/**
 * 微信登录凭证校验 (code 换取 openid / session_key / unionid)
 * 对应: POST /api/wechat/code2session
 *
 * @param {string} code - wx.login 获取的临时登录凭证 code
 * @param {Object} [options] - 附加请求配置
 * @returns {Promise<{ openid: string, session_key: string, unionid: string, errcode: number, errmsg: string, raw: any }>}
 */
export async function code2SessionApi(code, options = {}) {
  const res = await request.post('/api/wechat/code2session', { code }, options)
  const payload = (res && res.data && typeof res.data === 'object' ? res.data : res) || {}

  const openid = (res && res.openid) || payload.openid || ''
  const sessionKey = (res && res.session_key) || payload.session_key || ''
  const unionid = (res && res.unionid) || payload.unionid || ''
  const errcode = res && res.errcode !== undefined ? res.errcode : payload.errcode
  const errmsg = (res && res.errmsg) || payload.errmsg || ''

  if ((res && res.success === false) || (errcode !== undefined && errcode !== 0)) {
    const err = new Error(errmsg || (res && res.message) || '微信登录凭证校验失败')
    err.code = errcode
    err.response = res
    throw err
  }

  if (!openid) {
    const err = new Error('code2session 接口未返回 openid')
    err.response = res
    throw err
  }

  return {
    openid,
    session_key: sessionKey,
    unionid,
    errcode: errcode === undefined ? 0 : errcode,
    errmsg: errmsg || 'ok',
    raw: res,
  }
}
