const minute = 60 * 1000
const hour = 60 * minute
const day = 24 * hour
const chinaOffset = 8 * hour

export const types = ['作业', '考试']

function pad(value) {
  return String(value).padStart(2, '0')
}

export function dateParts(timestamp) {
  const civil = new Date(timestamp + chinaOffset)
  return {
    date: [civil.getUTCFullYear(), pad(civil.getUTCMonth() + 1), pad(civil.getUTCDate())].join('-'),
    time: [pad(civil.getUTCHours()), pad(civil.getUTCMinutes())].join(':')
  }
}

export function parseDeadline(date, time) {
  return new Date(date + 'T' + time + ':00+08:00').getTime()
}

export function currentWeek(now) {
  const civil = new Date(now + chinaOffset)
  const monday = Date.UTC(civil.getUTCFullYear(), civil.getUTCMonth(), civil.getUTCDate()) -
    ((civil.getUTCDay() + 6) % 7) * day - chinaOffset
  return { start: monday, end: monday + 7 * day }
}

export function statusOf(task, now) {
  if (task.completed) return 'done'
  return now >= task.dueAt ? 'overdue' : 'pending'
}

function durationText(milliseconds) {
  const minutes = Math.floor(milliseconds / minute)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)
  if (days) return days + '天' + (hours % 24 ? hours % 24 + '小时' : '')
  if (hours) return hours + '小时' + (minutes % 60 ? minutes % 60 + '分钟' : '')
  return minutes ? minutes + '分钟' : '不足 1 分钟'
}

export function deadlineLabel(task, now) {
  if (task.completed) return '已完成'
  const remaining = task.dueAt - now
  if (remaining === 0) return '已到截止时间'
  return remaining < 0 ? '已逾期 ' + durationText(-remaining) : '剩余 ' + durationText(remaining)
}
