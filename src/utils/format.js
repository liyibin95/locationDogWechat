function pad2(value) {
  return String(value).padStart(2, '0')
}

/** 本地日历日，格式 YYYY-MM-DD。签到按「设备所在日历日」去重。 */
export function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/** 本地月份，格式 YYYY-MM。 */
export function monthKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`
}

/** 在 YYYY-MM 上加减月份。 */
export function shiftMonthKey(mKey, deltaMonths) {
  const [year, month] = String(mKey || monthKey()).split('-').map(Number)
  const date = new Date(year, (month || 1) - 1 + deltaMonths, 1)
  return monthKey(date)
}

export function formatMonthLabel(mKey) {
  const parts = String(mKey || '').split('-')
  if (parts.length !== 2) return mKey || '--'
  return `${Number(parts[0])}年${Number(parts[1])}月`
}

export function getDaysInMonth(year, month) {
  return new Date(Number(year), Number(month), 0).getDate()
}

export function getFirstWeekdayOfMonth(year, month) {
  return new Date(Number(year), Number(month) - 1, 1).getDay()
}

/** 在 YYYY-MM-DD 上加减天数，避免 UTC/本地时区换算带来的错日。 */
export function shiftDateKey(key, deltaDays) {
  const [year, month, day] = String(key).split('-').map(Number)
  const date = new Date(year, month - 1, day + deltaDays)
  return dateKey(date)
}

export function formatDateLabel(key) {
  const parts = String(key || '').split('-')
  if (parts.length !== 3) return key || '--'
  return `${Number(parts[1])}月${Number(parts[2])}日`
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function formatToday(date = new Date()) {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAYS[date.getDay()]}`
}

export function formatDateTime(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '--'
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

export function formatTime(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '--'
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

export function shortId(id) {
  const text = String(id || '')
  return text.length > 14 ? `${text.slice(0, 8)}...${text.slice(-4)}` : text
}

export function initialOf(nickname) {
  const text = String(nickname || '').trim()
  return text ? Array.from(text)[0] : '?'
}
