import {
  dateKey,
  monthKey,
  shiftDateKey,
  formatDateLabel,
  formatDateTime,
  formatTime,
  initialOf,
} from './format'

const DB_KEY = 'dog_checkin_db_v2'
const DEMO_USER_ID = 'wxid_demo_achai'
const BASE_POINTS = 1

function clientError(error) {
  return {
    code: 'CLIENT_EXCEPTION',
    message: error && error.message ? error.message : '数据读取失败，请重试',
  }
}

function readDb() {
  try {
    const value = wx.getStorageSync(DB_KEY)
    return value && typeof value === 'object' && value.users && value.records ? value : null
  } catch (error) {
    return null
  }
}

function writeDb(db) {
  try {
    wx.setStorageSync(DB_KEY, db)
    return null
  } catch (error) {
    return { code: 'STORAGE_WRITE_FAILED', message: '本地数据保存失败，请检查微信存储空间' }
  }
}

function createUserId() {
  return `wxid_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

function createUser(id, nickname, createdAt, patch = {}) {
  return {
    id,
    nickname,
    createdAt,
    points: 0,
    continuousDays: 0,
    totalCheckins: 0,
    lastCheckinDate: '',
    deviceId: '',
    deviceInfo: '',
    deviceBrand: '',
    deviceModel: '',
    deviceOsVersion: '',
    deviceStatus: '',
    isWechatBound: false,
    isDeviceBound: false,
    deviceUpdatedAt: '',
    authType: 'local',
    unionid: '',
    sessionKey: '',
    ...patch,
  }
}

/** 生成本地库，并放入一个示例用户，让「按小程序用户 ID 查询详情」可直接验证。 */
function seedDb() {
  const now = new Date()
  const today = dateKey(now)
  const currentId = createUserId()
  const db = {
    version: 1,
    currentUserId: currentId,
    users: {
      [currentId]: createUser(currentId, '本机用户', now.toISOString()),
    },
    records: [],
  }

  const demoAmounts = [1, 1, 1]
  const demoDates = [shiftDateKey(today, -3), shiftDateKey(today, -2), shiftDateKey(today, -1)]
  let balance = 0
  demoAmounts.forEach((amount, index) => {
    balance += amount
    db.records.unshift({
      id: `seed_${index}`,
      userId: DEMO_USER_ID,
      date: demoDates[index],
      amount,
      reason: '每日签到',
      streak: index + 1,
      balanceAfter: balance,
      createdAt: `${demoDates[index]}T08:30:00`,
    })
  })
  db.users[DEMO_USER_ID] = createUser(
    DEMO_USER_ID,
    '示例用户·阿柴',
    `${shiftDateKey(today, -3)}T08:00:00`,
    {
      points: balance,
      continuousDays: 3,
      totalCheckins: 3,
      lastCheckinDate: demoDates[2],
      deviceId: '9a8b7c6d5e4f3210',
    },
  )
  return db
}

/** 所有页面共用的初始化入口：库不存在时创建并落盘。 */
export function initDb() {
  try {
    const existing = readDb()
    if (existing && existing.users[existing.currentUserId]) {
      return { data: existing, error: null }
    }
    const db = seedDb()
    const error = writeDb(db)
    return error ? { data: null, error } : { data: db, error: null }
  } catch (error) {
    return { data: null, error: clientError(error) }
  }
}

function userSnapshot(user) {
  return {
    id: user.id,
    nickname: user.nickname,
    initial: initialOf(user.nickname),
    points: user.points,
    continuousDays: user.continuousDays,
    totalCheckins: user.totalCheckins,
    lastCheckinDate: user.lastCheckinDate,
    deviceId: user.deviceId || '',
    deviceInfo: user.deviceInfo || '',
    deviceBrand: user.deviceBrand || '',
    deviceModel: user.deviceModel || '',
    deviceOsVersion: user.deviceOsVersion || '',
    deviceStatus: user.deviceStatus || '',
    isWechatBound: Boolean(user.isWechatBound),
    isDeviceBound: Boolean(user.isDeviceBound),
    deviceUpdatedAtLabel: user.deviceUpdatedAt ? formatDateTime(user.deviceUpdatedAt) : '',
    authType: user.authType || 'local',
    isWechatAuth: user.authType === 'wechat',
    unionid: user.unionid || '',
    lastCheckinLabel: user.lastCheckinDate ? formatDateLabel(user.lastCheckinDate) : '暂无',
    joinedAtLabel: formatDateTime(user.createdAt),
  }
}

function recordSnapshot(record) {
  const timeLabel = record.hasExactTime === false ? '' : formatTime(record.createdAt)
  const metaParts = []
  if (timeLabel && timeLabel !== '--') {
    metaParts.push(`${timeLabel} 签到`)
  }
  if (record.streak) {
    metaParts.push(`连续 ${record.streak} 天`)
  }
  if (record.balanceAfter !== null && record.balanceAfter !== undefined) {
    metaParts.push(`余额 ${record.balanceAfter} 分`)
  }

  return {
    id: record.id,
    date: record.date,
    dateLabel: formatDateLabel(record.date),
    timeLabel: timeLabel || '--',
    reason: record.reason || '每日签到',
    amount: record.amount,
    amountText: `+${record.amount}`,
    balanceAfter: record.balanceAfter,
    streak: record.streak,
    metaText: metaParts.join(' · ') || '已完成签到',
  }
}

function ownRecords(db, userId) {
  return db.records.filter((record) => record.userId === userId)
}

/**
 * 每日自动签到。同一日历日只记一次；连续签到额外奖励。
 * 返回 { data, error }，不会 reject。
 */
export function autoDailyCheckin() {
  try {
    const boot = initDb()
    if (boot.error) return { data: null, error: boot.error }
    const db = boot.data
    const user = db.users[db.currentUserId]
    if (!user) {
      return { data: null, error: { code: 'USER_MISSING', message: '本地用户资料缺失，请重新进入小程序' } }
    }

    const today = dateKey()
    const records = ownRecords(db, user.id)
    const todayRecord = records.find((record) => record.date === today)
    if (todayRecord) {
      return {
        data: { already: true, amount: 0, user: userSnapshot(user), record: recordSnapshot(todayRecord) },
        error: null,
      }
    }

    const streak = user.lastCheckinDate === shiftDateKey(today, -1) ? user.continuousDays + 1 : 1
    const amount = BASE_POINTS
    const balanceAfter = user.points + amount
    const record = {
      id: `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      userId: user.id,
      date: today,
      amount,
      reason: '每日签到',
      streak,
      balanceAfter,
      createdAt: new Date().toISOString(),
    }

    user.points = balanceAfter
    user.continuousDays = streak
    user.totalCheckins += 1
    user.lastCheckinDate = today
    db.records.unshift(record)

    const error = writeDb(db)
    if (error) return { data: null, error }
    return {
      data: { already: false, amount, streak, user: userSnapshot(user), record: recordSnapshot(record) },
      error: null,
    }
  } catch (error) {
    return { data: null, error: clientError(error) }
  }
}

function buildStreakLadder(continuousDays, checkedToday) {
  const currentPos = checkedToday
    ? ((continuousDays - 1) % 7) + 1
    : (continuousDays % 7) + 1

  const days = []
  for (let i = 1; i <= 7; i++) {
    const points = BASE_POINTS
    let checked = false
    let isToday = false

    if (checkedToday) {
      checked = i <= currentPos
      isToday = i === currentPos
    } else {
      checked = i < currentPos
      isToday = i === currentPos
    }

    days.push({
      day: i,
      dayLabel: `第${i}天`,
      points,
      pointsText: `+${points}`,
      checked,
      isToday,
    })
  }
  return days
}

/** 首页概览：积分、连续天数、今日状态、最近三条记录、7天签到日历。 */
export function getOverview() {
  try {
    const boot = initDb()
    if (boot.error) return { data: null, error: boot.error }
    const db = boot.data
    const user = db.users[db.currentUserId]
    const today = dateKey()
    const records = ownRecords(db, user.id)
    const todayRecord = records.find((record) => record.date === today)
    const checkedToday = Boolean(todayRecord)
    const streakLadder = buildStreakLadder(user.continuousDays, checkedToday)

    return {
      data: {
        user: userSnapshot(user),
        today,
        checkedToday,
        todayAmount: todayRecord ? todayRecord.amount : 0,
        recent: records.slice(0, 3).map(recordSnapshot),
        streakLadder,
      },
      error: null,
    }
  } catch (error) {
    return { data: null, error: clientError(error) }
  }
}

/** 手动触发今日签到（与自动签到同逻辑，防重复） */
export function manualCheckin() {
  return autoDailyCheckin()
}

/** 重置本地数据库到初始种子状态（用于演示与测试） */
export function resetDb() {
  try {
    wx.removeStorageSync(DB_KEY)
    const boot = initDb()
    return boot
  } catch (error) {
    return { data: null, error: clientError(error) }
  }
}

/** 按小程序用户 ID 查询用户详情；未找到时 data 为 null、error 为 null。 */
export function getUserDetail(rawId) {
  const id = String(rawId || '').trim()
  if (!id) {
    return { data: null, error: { code: 'INVALID_ID', message: '请输入小程序用户 ID' } }
  }
  try {
    const boot = initDb()
    if (boot.error) return { data: null, error: boot.error }
    const db = boot.data
    const user = db.users[id]
    if (!user) return { data: null, error: null }
    const records = ownRecords(db, id)
    return {
      data: {
        ...userSnapshot(user),
        isCurrentUser: id === db.currentUserId,
        recordsCount: records.length,
        lastRecordLabel: records.length ? formatDateLabel(records[0].date) : '暂无',
      },
      error: null,
    }
  } catch (error) {
    return { data: null, error: clientError(error) }
  }
}

/** 积分历史分页。 */
export function listHistory(options = {}) {
  const offset = Math.max(0, Number(options.offset) || 0)
  const limit = Math.max(1, Math.min(50, Number(options.limit) || 10))
  try {
    const boot = initDb()
    if (boot.error) return { data: null, error: boot.error }
    const db = boot.data
    const all = ownRecords(db, db.currentUserId)
    const items = all.slice(offset, offset + limit).map(recordSnapshot)
    return {
      data: { items, total: all.length, hasMore: offset + items.length < all.length },
      error: null,
    }
  } catch (error) {
    return { data: null, error: clientError(error) }
  }
}

/** 当前用户 ID 与示例用户 ID，用于查询页的一键填充。 */
export function getLookupHints() {
  try {
    const boot = initDb()
    if (boot.error) return { data: null, error: boot.error }
    return {
      data: { currentUserId: boot.data.currentUserId, demoUserId: DEMO_USER_ID },
      error: null,
    }
  } catch (error) {
    return { data: null, error: clientError(error) }
  }
}

/** 更新用户的绑定设备 ID */
export function updateUserDevice(userId, deviceId) {
  try {
    const boot = initDb()
    if (boot.error) return { data: null, error: boot.error }
    const db = boot.data
    const targetId = userId || db.currentUserId
    const user = db.users[targetId] || db.users[db.currentUserId]
    if (!user) {
      return { data: null, error: { code: 'USER_NOT_FOUND', message: '未找到该用户' } }
    }
    const nextDeviceId = String(deviceId || '').trim()
    user.deviceId = nextDeviceId
    user.isDeviceBound = Boolean(nextDeviceId)
    user.isWechatBound = Boolean(nextDeviceId)
    if (!nextDeviceId) {
      user.deviceInfo = ''
      user.deviceBrand = ''
      user.deviceModel = ''
      user.deviceOsVersion = ''
      user.deviceStatus = ''
      user.deviceUpdatedAt = ''
    }
    const error = writeDb(db)
    if (error) return { data: null, error }
    return { data: userSnapshot(user), error: null }
  } catch (error) {
    return { data: null, error: clientError(error) }
  }
}

/**
 * 将 /api/devices/client 接口返回的积分与设备绑定状态同步到本地存储。
 *
 * @param {Object} clientRes - getDeviceClientApi 返回的结果
 */
export function syncClientDeviceFromServer(clientRes) {
  try {
    const boot = initDb()
    if (boot.error) return { data: null, error: boot.error }
    const db = boot.data
    const user = db.users[db.currentUserId]
    if (!user) {
      return { data: null, error: { code: 'USER_MISSING', message: '本地用户资料缺失' } }
    }

    const registered = Boolean(clientRes && clientRes.registered)
    const info = clientRes && clientRes.data && typeof clientRes.data === 'object' ? clientRes.data : null

    if (registered && info) {
      if (info.points !== undefined && info.points !== null && !Number.isNaN(Number(info.points))) {
        user.points = Number(info.points)
      }

      const isWechatBound =
        info.isWechatBound !== undefined ? Boolean(info.isWechatBound) : Boolean(info.wechatId)
      const isDeviceBound =
        info.isDeviceBound !== undefined ? Boolean(info.isDeviceBound) : Boolean(info.deviceId)
      const boundDeviceId =
        isWechatBound && isDeviceBound && info.deviceId ? String(info.deviceId).trim() : ''

      user.isWechatBound = isWechatBound
      user.isDeviceBound = isDeviceBound
      user.deviceId = boundDeviceId
      user.deviceInfo = boundDeviceId ? String(info.deviceInfo || '').trim() : ''
      user.deviceBrand = boundDeviceId ? String(info.brand || '').trim() : ''
      user.deviceModel = boundDeviceId ? String(info.model || '').trim() : ''
      user.deviceOsVersion = boundDeviceId ? String(info.osVersion || '').trim() : ''
      user.deviceStatus = boundDeviceId ? String(info.status || '').trim() : ''
      user.deviceUpdatedAt = info.updatedAt || ''
      if (info.createdAt) {
        user.createdAt = info.createdAt
      }
    } else {
      user.isWechatBound = false
      user.isDeviceBound = false
      user.deviceId = ''
      user.deviceInfo = ''
      user.deviceBrand = ''
      user.deviceModel = ''
      user.deviceOsVersion = ''
      user.deviceStatus = ''
      user.deviceUpdatedAt = ''
    }

    const error = writeDb(db)
    if (error) return { data: null, error }
    return { data: userSnapshot(user), error: null }
  } catch (error) {
    return { data: null, error: clientError(error) }
  }
}

/** 读取当前本地已绑定的微信登录态 */
export function getWechatAuthState() {
  try {
    const boot = initDb()
    if (boot.error) return { openid: '', unionid: '', sessionKey: '', isWechatAuth: false }
    const db = boot.data
    const user = db.users[db.currentUserId]
    if (user && user.authType === 'wechat' && user.id) {
      return {
        openid: user.id,
        unionid: user.unionid || '',
        sessionKey: user.sessionKey || '',
        isWechatAuth: true,
      }
    }
    return { openid: '', unionid: '', sessionKey: '', isWechatAuth: false }
  } catch (error) {
    return { openid: '', unionid: '', sessionKey: '', isWechatAuth: false }
  }
}

/**
 * 将 wx.login + code2session 获取的真实 openid / session_key / unionid 同步到本地存储。
 * 若当前为旧版临时本地用户 ID，则自动将其历史签到记录与设备绑定迁移到真实 openid 下。
 */
export function syncWechatUser({ openid, sessionKey = '', unionid = '' }) {
  const nextOpenId = String(openid || '').trim()
  if (!nextOpenId) {
    return { data: null, error: { code: 'INVALID_OPENID', message: '无效的微信 openid' } }
  }

  try {
    const boot = initDb()
    if (boot.error) return { data: null, error: boot.error }
    const db = boot.data
    const prevId = db.currentUserId
    const prevUser = db.users[prevId]

    if (prevId === nextOpenId && prevUser) {
      prevUser.authType = 'wechat'
      if (sessionKey) prevUser.sessionKey = sessionKey
      if (unionid) prevUser.unionid = unionid
    } else if (db.users[nextOpenId]) {
      const targetUser = db.users[nextOpenId]
      targetUser.authType = 'wechat'
      if (sessionKey) targetUser.sessionKey = sessionKey
      if (unionid) targetUser.unionid = unionid
      db.currentUserId = nextOpenId
    } else if (prevUser && prevUser.authType !== 'wechat' && prevId !== DEMO_USER_ID) {
      db.users[nextOpenId] = {
        ...prevUser,
        id: nextOpenId,
        authType: 'wechat',
        sessionKey: sessionKey || '',
        unionid: unionid || '',
      }
      db.records.forEach((record) => {
        if (record.userId === prevId) {
          record.userId = nextOpenId
        }
      })
      delete db.users[prevId]
      db.currentUserId = nextOpenId
    } else {
      db.users[nextOpenId] = createUser(nextOpenId, '本机用户', new Date().toISOString(), {
        authType: 'wechat',
        sessionKey: sessionKey || '',
        unionid: unionid || '',
      })
      db.currentUserId = nextOpenId
    }

    const error = writeDb(db)
    if (error) return { data: null, error }
    return { data: userSnapshot(db.users[db.currentUserId]), error: null }
  } catch (error) {
    return { data: null, error: clientError(error) }
  }
}

/**
 * 将服务端按月查询到的签到历史同步到本地存储，作为签到日历与最近签到的真实数据源。
 *
 * @param {Object} serverData - getDeviceCheckinsApi 返回的对象
 * @param {string} [targetMonth] - 月份 YYYY-MM，默认当前月份
 */
export function syncMonthlyCheckinsFromServer(serverData, targetMonth = monthKey()) {
  try {
    const boot = initDb()
    if (boot.error) return { data: null, error: boot.error }
    const db = boot.data
    const user = db.users[db.currentUserId]
    if (!user) {
      return { data: null, error: { code: 'USER_MISSING', message: '本地用户资料缺失' } }
    }

    const today = dateKey()
    const currentMonth = monthKey()
    const mKey = targetMonth || currentMonth
    const days = Array.isArray(serverData && serverData.days) ? serverData.days : []
    const checkedInDates = Array.isArray(serverData && serverData.checkedInDates)
      ? serverData.checkedInDates
      : []

    if (typeof (serverData && serverData.points) === 'number') {
      user.points = serverData.points
    }

    // 收集该用户原有的本机记录（按日期索引，用于保留已有精确时间或余额等附加信息）
    const existingByDate = {}
    ownRecords(db, user.id).forEach((rec) => {
      if (rec && rec.date) {
        existingByDate[rec.date] = rec
      }
    })

    // 整理服务端返回的该月已签到日期
    const serverCheckedMap = {}
    days.forEach((item) => {
      if (item && item.date && item.checkedIn) {
        serverCheckedMap[item.date] = {
          date: item.date,
          amount: typeof item.pointsAdded === 'number' ? item.pointsAdded : BASE_POINTS,
          reason: item.reason || '每日签到',
          checkedInAt: item.checkedInAt || null,
        }
      }
    })

    checkedInDates.forEach((rawDate) => {
      const dateStr = String(rawDate || '').trim()
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) && dateStr.startsWith(`${mKey}-`) && !serverCheckedMap[dateStr]) {
        serverCheckedMap[dateStr] = {
          date: dateStr,
          amount: BASE_POINTS,
          reason: '每日签到',
          checkedInAt: null,
        }
      }
    })

    if (mKey === currentMonth && serverData && serverData.todayCheckedIn && !serverCheckedMap[today]) {
      const existingToday = existingByDate[today]
      serverCheckedMap[today] = {
        date: today,
        amount: existingToday ? existingToday.amount : BASE_POINTS,
        reason: (existingToday && existingToday.reason) || '每日签到',
        checkedInAt: (existingToday && existingToday.createdAt) || null,
      }
    }

    // 用服务端该月记录替换本地该月记录，保留其他月份记录
    const otherRecords = db.records.filter(
      (rec) => rec.userId !== user.id || !String(rec.date || '').startsWith(`${mKey}-`),
    )

    const monthRecords = Object.keys(serverCheckedMap)
      .sort()
      .map((dateStr) => {
        const srv = serverCheckedMap[dateStr]
        const prev = existingByDate[dateStr]
        const hasExactTime = Boolean(srv.checkedInAt) || Boolean(prev && prev.hasExactTime !== false)
        const createdAt =
          srv.checkedInAt ||
          (prev && prev.createdAt) ||
          `${dateStr}T00:00:00`

        return {
          id: (prev && prev.id) || `srv_${user.id}_${dateStr}`,
          userId: user.id,
          date: dateStr,
          amount: srv.amount,
          reason: srv.reason || (prev && prev.reason) || '每日签到',
          streak: 1,
          balanceAfter: prev && prev.balanceAfter !== undefined ? prev.balanceAfter : null,
          createdAt,
          hasExactTime,
        }
      })

    // 合并所有自身记录并按日期升序重算连续天数
    const userAllRecords = [
      ...otherRecords.filter((rec) => rec.userId === user.id),
      ...monthRecords,
    ].sort((a, b) => String(a.date).localeCompare(String(b.date)))

    let runningStreak = 0
    let prevDate = ''
    userAllRecords.forEach((rec) => {
      if (prevDate && shiftDateKey(prevDate, 1) === rec.date) {
        runningStreak += 1
      } else {
        runningStreak = 1
      }
      rec.streak = runningStreak
      prevDate = rec.date
    })

    const userRecordsDesc = userAllRecords.slice().reverse()
    const nonUserRecords = otherRecords.filter((rec) => rec.userId !== user.id)
    db.records = [...userRecordsDesc, ...nonUserRecords]

    // 更新用户统计字段
    const dateSet = new Set(userAllRecords.map((r) => r.date))
    let continuousDays = 0
    let cursor = dateSet.has(today) ? today : shiftDateKey(today, -1)
    while (dateSet.has(cursor)) {
      continuousDays += 1
      cursor = shiftDateKey(cursor, -1)
    }

    user.continuousDays = continuousDays
    user.totalCheckins = userAllRecords.length
    user.lastCheckinDate = userRecordsDesc.length ? userRecordsDesc[0].date : ''

    const error = writeDb(db)
    if (error) return { data: null, error }
    return { data: userSnapshot(user), error: null }
  } catch (error) {
    return { data: null, error: clientError(error) }
  }
}

export const POINTS_RULE = {
  base: BASE_POINTS,
}

