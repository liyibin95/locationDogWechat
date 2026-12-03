import { getOverview, listHistory, manualCheckin, syncMonthlyCheckinsFromServer } from '../../utils/store'
import {
  dateKey,
  monthKey,
  shiftMonthKey,
  formatDateLabel,
  formatMonthLabel,
  formatTime,
  formatToday,
  getDaysInMonth,
  getFirstWeekdayOfMonth,
} from '../../utils/format'
import { getDeviceCheckinsApi, increaseCheckinApi } from '../../api'
import { ensureWechatLogin, getCachedOpenId } from '../../utils/auth'

const WEEKDAY_HEADERS = ['日', '一', '二', '三', '四', '五', '六']

function pad2(value) {
  return String(value).padStart(2, '0')
}

Page({
  data: {
    viewState: 'loading',
    errorMessage: '',
    todayLabel: '',
    user: null,
    checkedToday: false,
    todayAmount: 0,
    recent: [],
    nextBonusText: '',
    showRuleModal: false,
    isCheckingIn: false,

    // 月度签到日历
    weekdays: WEEKDAY_HEADERS,
    currentMonth: '',
    displayMonth: '',
    calendarMonthLabel: '',
    canGoNextMonth: false,
    calendarLeadingBlanks: [],
    calendarDays: [],
    monthCheckedCount: 0,
    isCalendarLoading: false,
  },

  onLoad() {
    this.monthlyCache = {}
    this.hasInitializedServerHistory = false
    this.isInitializingServerHistory = false

    const curMonth = monthKey()
    this.setData({
      todayLabel: formatToday(),
      currentMonth: curMonth,
      displayMonth: curMonth,
      calendarMonthLabel: formatMonthLabel(curMonth),
      canGoNextMonth: false,
    })
  },

  async onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0 })
    }

    const curMonth = monthKey()
    if (this.data.currentMonth !== curMonth) {
      this.setData({
        currentMonth: curMonth,
        displayMonth: curMonth,
        calendarMonthLabel: formatMonthLabel(curMonth),
        canGoNextMonth: false,
      })
    }

    if (!this.hasInitializedServerHistory) {
      await this.initFirstEntry()
      return
    }

    const overview = this.load()
    if (getCachedOpenId()) {
      this.tryAutoCheckin(overview)
    }
  },

  async initFirstEntry() {
    if (this.isInitializingServerHistory) return
    this.isInitializingServerHistory = true
    this.setData({ viewState: 'loading', errorMessage: '' })

    try {
      try {
        await ensureWechatLogin()
      } catch (e) {
        // 若获取 openid 失败，继续尝试使用本地已绑定 deviceId 查询或降级本地数据
      }

      const curMonth = this.data.currentMonth || monthKey()
      const localOverview = getOverview()
      const localDeviceId =
        localOverview && localOverview.data && localOverview.data.user
          ? localOverview.data.user.deviceId
          : ''
      const wechatId = getCachedOpenId()

      if (wechatId || localDeviceId) {
        try {
          await this.fetchMonthlyCheckins(curMonth, {
            wechatId,
            deviceId: localDeviceId,
            syncToLocal: true,
          })
        } catch (e) {
          // 查询接口异常时降级使用本地存储数据展示
        }
      }

      this.hasInitializedServerHistory = true
      const overview = this.load()
      if (getCachedOpenId()) {
        this.tryAutoCheckin(overview)
      }
    } finally {
      this.isInitializingServerHistory = false
    }
  },

  async fetchMonthlyCheckins(targetMonth, { wechatId, deviceId, syncToLocal = false } = {}) {
    const overview = getOverview()
    const localUser = overview && overview.data ? overview.data.user : null
    const finalWechatId = wechatId || getCachedOpenId() || ''
    const finalDeviceId = deviceId || (localUser && localUser.deviceId) || ''

    if (!finalWechatId && !finalDeviceId) {
      return null
    }

    const query = { month: targetMonth || this.data.currentMonth || monthKey() }
    if (finalWechatId) query.wechatId = finalWechatId
    if (finalDeviceId) query.deviceId = finalDeviceId

    const result = await getDeviceCheckinsApi(query)
    if (!this.monthlyCache) this.monthlyCache = {}
    this.monthlyCache[query.month] = result

    if (syncToLocal) {
      syncMonthlyCheckinsFromServer(result, query.month)
    }

    return result
  },

  buildCalendarView(targetMonth) {
    const mKey = targetMonth || monthKey()
    const [year, month] = String(mKey).split('-').map(Number)
    const daysInMonth = getDaysInMonth(year, month)
    const leadingCount = getFirstWeekdayOfMonth(year, month)
    const calendarLeadingBlanks = Array.from({ length: leadingCount }, (_, idx) => idx)

    const today = dateKey()
    const curMonth = this.data.currentMonth || monthKey()
    const serverData = this.monthlyCache ? this.monthlyCache[mKey] : null

    const dayMap = {}
    if (serverData) {
      const serverDays = Array.isArray(serverData.days) ? serverData.days : []
      serverDays.forEach((item) => {
        if (item && item.date) {
          dayMap[item.date] = item
        }
      })

      const checkedDates = Array.isArray(serverData.checkedInDates) ? serverData.checkedInDates : []
      checkedDates.forEach((dateStr) => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) && dateStr.startsWith(`${mKey}-`)) {
          if (!dayMap[dateStr]) {
            dayMap[dateStr] = {
              date: dateStr,
              day: Number(dateStr.split('-')[2]),
              checkedIn: true,
              checkedInAt: null,
              pointsAdded: 1,
              reason: null,
            }
          } else if (!dayMap[dateStr].checkedIn) {
            dayMap[dateStr] = { ...dayMap[dateStr], checkedIn: true }
          }
        }
      })

      if (mKey === curMonth && serverData.todayCheckedIn) {
        const existingToday = dayMap[today] || {}
        dayMap[today] = {
          ...existingToday,
          date: today,
          day: Number(today.split('-')[2]),
          checkedIn: true,
          pointsAdded: typeof existingToday.pointsAdded === 'number' ? existingToday.pointsAdded : 1,
        }
      }
    } else {
      const historyRes = listHistory({ offset: 0, limit: 50 })
      const records =
        historyRes && historyRes.data && Array.isArray(historyRes.data.items)
          ? historyRes.data.items
          : []
      records.forEach((rec) => {
        if (rec && rec.date && String(rec.date).startsWith(`${mKey}-`)) {
          dayMap[rec.date] = {
            date: rec.date,
            day: Number(rec.date.split('-')[2]),
            checkedIn: true,
            checkedInAt: null,
            pointsAdded: rec.amount,
            reason: rec.reason,
          }
        }
      })
    }

    const calendarDays = []
    let monthCheckedCount = 0
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${pad2(month)}-${pad2(d)}`
      const info = dayMap[dateStr]
      const checkedIn = Boolean(info && info.checkedIn)
      if (checkedIn) monthCheckedCount += 1
      const pointsAdded =
        info && typeof info.pointsAdded === 'number' ? info.pointsAdded : checkedIn ? 1 : 0

      calendarDays.push({
        day: d,
        date: dateStr,
        checkedIn,
        isToday: dateStr === today,
        isFuture: dateStr > today,
        pointsAdded,
        checkedInAt: (info && info.checkedInAt) || null,
        reason: (info && info.reason) || (checkedIn ? '每日签到' : ''),
      })
    }

    return {
      calendarLeadingBlanks,
      calendarDays,
      monthCheckedCount,
      calendarMonthLabel: formatMonthLabel(mKey),
      canGoNextMonth: mKey < curMonth,
    }
  },

  refreshCalendarOnly(targetMonth) {
    const calendar = this.buildCalendarView(targetMonth)
    this.setData({
      displayMonth: targetMonth,
      ...calendar,
    })
  },

  load() {
    this.setData({ errorMessage: '' })
    const result = getOverview()
    if (result.error || !result.data) {
      this.setData({
        viewState: 'error',
        errorMessage: result.error ? result.error.message : '数据载入失败，请重试',
      })
      return null
    }

    const overview = result.data
    const continuous = overview.user ? overview.user.continuousDays : 0
    const nextText = overview.checkedToday
      ? `已连续签到 ${continuous} 天，明天签到可领 +1 积分`
      : '今日尚未签到，快点击签到领积分吧'

    const targetMonth = this.data.displayMonth || this.data.currentMonth || monthKey()
    const calendar = this.buildCalendarView(targetMonth)

    this.setData({
      viewState: 'ready',
      user: overview.user,
      checkedToday: overview.checkedToday,
      todayAmount: overview.todayAmount,
      recent: overview.recent,
      nextBonusText: nextText,
      todayLabel: formatToday(),
      ...calendar,
    })

    return overview
  },

  tryAutoCheckin(overview) {
    if (!overview || overview.checkedToday) return
    if (this.lastAutoCheckinDate === overview.today) return
    this.lastAutoCheckinDate = overview.today
    this.performCheckin({ isAuto: true })
  },

  handleDoCheckin() {
    this.performCheckin({ isAuto: false })
  },

  async performCheckin({ isAuto = false } = {}) {
    if (this.data.checkedToday) {
      if (!isAuto) {
        wx.showToast({
          title: '今日已完成签到',
          icon: 'success',
          duration: 1500,
        })
      }
      return
    }

    if (this.data.isCheckingIn) return

    this.setData({ isCheckingIn: true })
    wx.showLoading({ title: '正在签到...', mask: true })

    try {
      // 确保通过 wx.login + code2session 获取到真实微信 openid
      let wechatId = getCachedOpenId()
      if (!wechatId) {
        await ensureWechatLogin()
        this.load()
        wechatId = getCachedOpenId()
      }
      if (!wechatId) {
        throw new Error('未获取到微信用户 openid')
      }

      // 调用签到增加积分接口: GET /api/devices/increase?wechatId=xxx&reason=微信签到奖励
      await increaseCheckinApi({
        wechatId,
        reason: '微信签到奖励',
      })

      // 接口成功后同步更新本地打卡与积分数据
      const res = manualCheckin()
      wx.hideLoading()
      this.setData({ isCheckingIn: false })

      if (res && res.error) {
        wx.showToast({
          title: res.error.message || '本地数据保存失败',
          icon: 'none',
          duration: 2000,
        })
        return
      }

      const app = typeof getApp === 'function' ? getApp() : null
      if (app && app.globalData) {
        app.globalData.lastCheckinResult = res
      }

      try {
        wx.vibrateShort({ type: 'medium' })
      } catch (e) {}

      wx.showToast({
        title: res && res.data ? `签到成功 +${res.data.amount}分` : '签到成功',
        icon: 'success',
        duration: 2000,
      })

      const curMonth = this.data.currentMonth || monthKey()
      if (this.monthlyCache) {
        delete this.monthlyCache[curMonth]
      }
      this.load()

      // 后台拉取最新月度签到历史，保持日历与服务端数据一致
      this.fetchMonthlyCheckins(curMonth, { wechatId, syncToLocal: true })
        .then(() => {
          this.load()
        })
        .catch(() => {})
    } catch (err) {
      wx.hideLoading()
      this.setData({ isCheckingIn: false })

      // 接口请求失败时提供降级方案，提示并询问是否进行本地签到
      wx.showModal({
        title: '签到接口提示',
        content: `${err.message || '网络请求失败'}\n\n请求地址: GET /api/devices/increase\n是否仍完成本地签到打卡？`,
        confirmText: '本地签到',
        cancelText: '取消',
        success: (result) => {
          if (result.confirm) {
            const res = manualCheckin()
            if (res && res.error) {
              wx.showToast({
                title: res.error.message || '本地数据保存失败',
                icon: 'none',
                duration: 2000,
              })
              return
            }

            const app = typeof getApp === 'function' ? getApp() : null
            if (app && app.globalData) {
              app.globalData.lastCheckinResult = res
            }

            try {
              wx.vibrateShort({ type: 'medium' })
            } catch (e) {}

            wx.showToast({
              title: res && res.data ? `签到成功 +${res.data.amount}分` : '已完成本地签到',
              icon: 'success',
              duration: 2000,
            })

            const curMonth = this.data.currentMonth || monthKey()
            if (this.monthlyCache) {
              delete this.monthlyCache[curMonth]
            }
            this.load()
          }
        },
      })
    }
  },

  async handlePrevMonth() {
    if (this.data.isCalendarLoading) return
    const prevMonth = shiftMonthKey(this.data.displayMonth || monthKey(), -1)
    await this.switchCalendarMonth(prevMonth)
  },

  async handleNextMonth() {
    if (this.data.isCalendarLoading || !this.data.canGoNextMonth) return
    const nextMonth = shiftMonthKey(this.data.displayMonth || monthKey(), 1)
    if (nextMonth > this.data.currentMonth) return
    await this.switchCalendarMonth(nextMonth)
  },

  async switchCalendarMonth(targetMonth) {
    this.setData({
      displayMonth: targetMonth,
      calendarMonthLabel: formatMonthLabel(targetMonth),
      canGoNextMonth: targetMonth < this.data.currentMonth,
      isCalendarLoading: true,
    })

    if (!this.monthlyCache || !this.monthlyCache[targetMonth]) {
      try {
        await this.fetchMonthlyCheckins(targetMonth, {
          syncToLocal: targetMonth === this.data.currentMonth,
        })
      } catch (e) {
        wx.showToast({
          title: (e && e.message) || '查询签到历史失败',
          icon: 'none',
          duration: 1500,
        })
      }
    }

    this.setData({ isCalendarLoading: false })
    this.refreshCalendarOnly(targetMonth)
  },

  handleTapCalendarDay(e) {
    const date = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.date
    if (!date) return
    const dayItem = (this.data.calendarDays || []).find((item) => item.date === date)
    if (!dayItem) return

    if (dayItem.checkedIn) {
      const timeStr = dayItem.checkedInAt ? formatTime(dayItem.checkedInAt) : ''
      const timeText = timeStr && timeStr !== '--' ? ` (${timeStr})` : ''
      wx.showToast({
        title: `${formatDateLabel(date)} 已签到 +${dayItem.pointsAdded}分${timeText}`,
        icon: 'none',
        duration: 1800,
      })
    } else if (dayItem.isToday) {
      this.handleDoCheckin()
    } else if (!dayItem.isFuture) {
      wx.showToast({
        title: `${formatDateLabel(date)} 未签到`,
        icon: 'none',
        duration: 1200,
      })
    }
  },

  toggleRuleModal() {
    this.setData({
      showRuleModal: !this.data.showRuleModal,
    })
  },

  async handleRetry() {
    this.hasInitializedServerHistory = false
    if (this.monthlyCache) {
      this.monthlyCache = {}
    }
    await this.initFirstEntry()
  },
})
