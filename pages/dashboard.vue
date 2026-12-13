<template>
  <view v-if="alias" class="shell">
    <view class="topline">
      <view class="title-block">
        <text class="heading">课业日程</text>
        <text class="muted account">{{ alias }}</text>
      </view>
      <button class="action" :disabled="leaving" @tap="confirmLogout">退出登录</button>
    </view>

    <view class="overview">
      <view class="overview-header">
        <text class="overview-title">本周到期</text>
        <text class="overview-period">{{ weekLabel }}</text>
      </view>
      <view class="stats">
        <view class="stat"><text class="stat-value">{{ hasLoaded ? stats.pending : '—' }}</text><text>待完成</text></view>
        <view class="stat"><text class="stat-value">{{ hasLoaded ? stats.done : '—' }}</text><text>已完成</text></view>
        <view class="stat"><text class="stat-value">{{ hasLoaded ? stats.overdue : '—' }}</text><text>已逾期</text></view>
      </view>
    </view>

    <view class="list-header">
      <text class="section-title">任务清单</text>
      <view class="list-actions">
        <button class="action" :disabled="loading || leaving" @tap="refresh">刷新</button>
        <button class="action primary" :disabled="leaving" @tap="openEditor()">新建任务</button>
      </view>
    </view>

    <view class="card filters">
      <input v-model="keyword" class="field" maxlength="60" placeholder="搜索任务或课程" />
      <view class="filter-row">
        <picker :range="courses" :value="courseIndex" @change="chooseCourse">
          <view class="field filter-select">{{ selectedCourse || '全部课程' }}<text>⌄</text></view>
        </picker>
        <picker :range="typeOptions" :value="typeIndex" @change="chooseType">
          <view class="field filter-select">{{ typeOptions[typeIndex] }}<text>⌄</text></view>
        </picker>
        <picker :range="statusOptions" :value="statusIndex" range-key="label" @change="chooseStatus">
          <view class="field filter-select">{{ statusOptions[statusIndex].label }}<text>⌄</text></view>
        </picker>
      </view>
    </view>

    <text v-if="error" class="message list-message">{{ error }}</text>
    <text v-if="loading && !hasLoaded" class="card list-message">正在读取任务…</text>
    <view v-else-if="hasLoaded && !visibleTasks.length" class="card empty">
      <text>{{ tasks.length ? '没有符合条件的任务' : '还没有任务' }}</text>
      <button v-if="tasks.length" class="action" @tap="resetFilters">清除筛选</button>
    </view>

    <view v-for="task in visibleTasks" :key="task._id" class="card task">
      <view class="task-top">
        <text class="task-type">{{ task.type }}</text>
        <text class="status" :class="task.status">{{ task.deadline }}</text>
      </view>
      <text class="task-title">{{ task.title }}</text>
      <text class="task-meta muted">{{ task.course }} · {{ task.date }} {{ task.time }}（北京时间）</text>
      <view class="task-actions">
        <button class="action" :disabled="leaving" @tap="openEditor(task._id)">查看与编辑</button>
        <button class="action" :disabled="!!changingId || loading || leaving" :loading="changingId === task._id" @tap="toggle(task)">
          {{ task.completed ? '恢复待办' : '标记完成' }}
        </button>
      </view>
    </view>
  </view>
</template>

<script>
import { call, getSession, logout, openLogin } from '../common/api.js'
import { currentWeek, dateParts, deadlineLabel, statusOf, types } from '../common/schedule.js'

const statusOptions = [
  { key: '', label: '全部状态' },
  { key: 'pending', label: '待完成' },
  { key: 'done', label: '已完成' },
  { key: 'overdue', label: '已逾期' }
]
const typeOptions = ['全部类型', ...types]

export default {
  data() {
    return {
      alias: '',
      tasks: [],
      hasLoaded: false,
      loading: false,
      requestVersion: 0,
      error: '',
      leaving: false,
      changingId: '',
      keyword: '',
      selectedCourse: '',
      typeIndex: 0,
      statusIndex: 0,
      typeOptions,
      statusOptions,
      now: Date.now(),
      clock: null
    }
  },
  computed: {
    week() {
      return currentWeek(this.now)
    },
    weekLabel() {
      const start = dateParts(this.week.start).date.slice(5)
      const end = dateParts(this.week.end - 1).date.slice(5)
      return start + ' 至 ' + end
    },
    stats() {
      const counts = { pending: 0, done: 0, overdue: 0 }
      for (const task of this.tasks) {
        if (task.dueAt >= this.week.start && task.dueAt < this.week.end) {
          counts[statusOf(task, this.now)] += 1
        }
      }
      return counts
    },
    courses() {
      const names = Array.from(new Set(this.tasks.map(task => task.course))).sort()
      return ['全部课程', ...names]
    },
    courseIndex() {
      return this.selectedCourse ? Math.max(0, this.courses.indexOf(this.selectedCourse, 1)) : 0
    },
    visibleTasks() {
      const search = this.keyword.trim().toLowerCase()
      const type = this.typeIndex ? typeOptions[this.typeIndex] : ''
      const status = statusOptions[this.statusIndex].key
      return this.tasks
        .filter(task => (!this.selectedCourse || task.course === this.selectedCourse) &&
          (!type || task.type === type) &&
          (!status || statusOf(task, this.now) === status) &&
          (!search || task.title.toLowerCase().includes(search) || task.course.toLowerCase().includes(search)))
        .sort((first, second) => Number(first.completed) - Number(second.completed) ||
          first.dueAt - second.dueAt || first._id.localeCompare(second._id))
        .map(task => ({
          ...task,
          ...dateParts(task.dueAt),
          status: statusOf(task, this.now),
          deadline: deadlineLabel(task, this.now)
        }))
    }
  },
  onShow() {
    const session = getSession()
    if (!session.token) {
      openLogin()
      return
    }
    this.alias = session.alias
    this.now = Date.now()
    this.stopClock()
    this.clock = setInterval(() => { this.now = Date.now() }, 1000)
    this.refresh()
  },
  onHide() {
    this.stopClock()
  },
  onUnload() {
    this.requestVersion += 1
    this.stopClock()
  },
  async onPullDownRefresh() {
    try {
      if (!this.loading && !this.leaving && this.alias) await this.refresh()
    } finally {
      uni.stopPullDownRefresh()
    }
  },
  methods: {
    stopClock() {
      clearInterval(this.clock)
      this.clock = null
    },
    async refresh() {
      const version = ++this.requestVersion
      this.loading = true
      this.error = ''
      try {
        const items = []
        let cursor = ''
        do {
          const page = await call('list', { cursor })
          if (version !== this.requestVersion) return
          items.push(...page.items)
          cursor = page.next
        } while (cursor)
        this.tasks = items
        if (!items.some(task => task.course === this.selectedCourse)) this.selectedCourse = ''
        this.hasLoaded = true
      } catch (error) {
        if (version === this.requestVersion) this.error = error.message
      } finally {
        if (version === this.requestVersion) this.loading = false
      }
    },
    chooseCourse(event) {
      const index = Number(event.detail.value)
      this.selectedCourse = index ? this.courses[index] : ''
    },
    chooseType(event) {
      this.typeIndex = Number(event.detail.value)
    },
    chooseStatus(event) {
      this.statusIndex = Number(event.detail.value)
    },
    resetFilters() {
      this.keyword = ''
      this.selectedCourse = ''
      this.typeIndex = 0
      this.statusIndex = 0
    },
    openEditor(id) {
      const query = id ? '?id=' + encodeURIComponent(id) : ''
      uni.navigateTo({ url: '/pages/editor' + query })
    },
    async toggle(task) {
      if (this.changingId || this.loading || this.leaving) return
      this.changingId = task._id
      this.error = ''
      try {
        await call('setCompleted', { id: task._id, completed: !task.completed })
        const current = this.tasks.find(item => item._id === task._id)
        if (current) current.completed = !task.completed
        await this.refresh()
      } catch (error) {
        this.error = error.message
      } finally {
        this.changingId = ''
      }
    },
    confirmLogout() {
      uni.showModal({
        title: '退出登录',
        content: '退出后可以重新登录查看任务。',
        success: async ({ confirm }) => {
          if (!confirm || this.leaving) return
          this.leaving = true
          try {
            await logout()
          } catch (error) {
            this.error = error.message
          } finally {
            this.leaving = false
          }
        }
      })
    }
  }
}
</script>

<style scoped>
.topline, .overview-header, .list-header, .task-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.title-block { min-width: 0; }
.account { display: block; margin-top: 5px; overflow-wrap: anywhere; }
.overview { margin-top: 24px; padding: 20px; color: #fff; background: #263a78; border-radius: 18px; }
.overview-title { font-size: 17px; font-weight: 700; }
.overview-period { font-size: 12px; color: #e2e9ff; }
.stats { display: flex; margin-top: 18px; }
.stat { flex: 1; padding-left: 13px; border-left: 1px solid #6476ad; font-size: 13px; }
.stat:first-child { padding-left: 0; border-left: 0; }
.stat-value { display: block; font-size: 30px; line-height: 1.08; font-weight: 700; margin-bottom: 6px; }
.list-header { margin: 25px 0 11px; }
.section-title { font-size: 21px; font-weight: 750; }
.list-actions, .task-actions { display: flex; gap: 8px; }
.filters { padding: 11px; }
.filter-row { display: flex; gap: 6px; margin-top: 7px; flex-wrap: wrap; }
.filter-row picker { display: block; flex: 1 1 91px; min-width: 0; }
.filter-select { display: flex; gap: 4px; align-items: center; justify-content: space-between; font-size: 13px; overflow-wrap: anywhere; }
.task, .list-message, .empty { margin-top: 11px; }
.task { padding: 14px 16px; }
.task-type, .status { border-radius: 7px; padding: 3px 8px; font-size: 12px; }
.task-type { background: #edf0ff; color: #304691; }
.pending { background: #eef0f7; color: #3f4970; }
.overdue { background: #fff0ef; color: #93251e; }
.done { background: #eaf5ee; color: #176646; }
.task-title { display: block; margin-top: 8px; font-size: 18px; font-weight: 700; overflow-wrap: anywhere; }
.task-meta { display: block; margin: 3px 0 10px; overflow-wrap: anywhere; }
.task-actions { justify-content: flex-end; }
.task-actions .action { font-size: 13px; }
.empty { display: flex; flex-direction: column; align-items: center; gap: 10px; color: #5c677d; }
</style>
