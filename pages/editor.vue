<template>
  <view class="shell editor-shell">
    <text class="heading">{{ id ? '编辑任务' : '新建任务' }}</text>

    <view v-if="loading" class="card editor-card">
      <text class="muted">正在读取任务…</text>
    </view>
    <view v-else-if="!ready" class="card editor-card">
      <text v-if="error" class="message">{{ error }}</text>
      <button class="action" @tap="loadTask">重新加载</button>
    </view>
    <view v-else class="card editor-card">
      <view>
        <text class="label">任务标题</text>
        <input v-model="form.title" class="field" maxlength="60" placeholder="例如：完成移动应用开发期末报告" :disabled="busy" />
      </view>
      <view>
        <text class="label">课程</text>
        <input v-model="form.course" class="field" maxlength="30" placeholder="例如：移动应用开发" :disabled="busy" />
      </view>
      <view>
        <text class="label">类型</text>
        <picker :range="types" :value="typeIndex" :disabled="busy" @change="selectType">
          <view class="field">{{ form.type }} <text class="picker-arrow">⌄</text></view>
        </picker>
      </view>
      <view>
        <text class="label">截止时间（北京时间）</text>
        <view class="date-fields">
          <picker mode="date" :value="form.date || today" start="2000-01-01" end="2099-12-31" :disabled="busy" @change="form.date = $event.detail.value">
            <view class="field" :class="{ 'field-placeholder': !form.date }">{{ form.date || '选择日期' }}</view>
          </picker>
          <picker mode="time" :value="form.time || '18:00'" :disabled="busy" @change="form.time = $event.detail.value">
            <view class="field" :class="{ 'field-placeholder': !form.time }">{{ form.time || '选择时间' }}</view>
          </picker>
        </view>
      </view>
      <view>
        <text class="label">备注 <text class="muted">选填</text></text>
        <textarea v-model="form.notes" class="field notes" maxlength="300" placeholder="提交要求、考试地点等" :disabled="busy" />
      </view>
      <text v-if="error" class="message">{{ error }}</text>
      <view class="editor-actions">
        <button v-if="id" class="action danger" :disabled="busy" @tap="confirmDelete">删除任务</button>
        <button class="action primary save" :disabled="busy" :loading="busy" @tap="save">保存任务</button>
      </view>
    </view>
  </view>
</template>

<script>
import { call, getSession, openLogin } from '../common/api.js'
import { dateParts, parseDeadline, types } from '../common/schedule.js'

function leaveEditor() {
  const pages = getCurrentPages()
  if (pages.length > 1) {
    uni.navigateBack()
  } else {
    uni.reLaunch({ url: '/pages/dashboard' })
  }
}

export default {
  data() {
    return {
      id: '',
      requestId: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
      types,
      today: dateParts(Date.now()).date,
      form: { title: '', course: '', type: types[0], date: '', time: '', notes: '' },
      ready: false,
      loading: false,
      busy: false,
      error: ''
    }
  },
  computed: {
    typeIndex() {
      return this.types.indexOf(this.form.type)
    }
  },
  onLoad(options = {}) {
    if (!getSession().token) {
      openLogin()
      return
    }
    this.id = options.id || ''
    this.loadTask()
  },
  methods: {
    selectType(event) {
      this.form.type = this.types[Number(event.detail.value)]
    },
    async loadTask() {
      if (!this.id) {
        this.ready = true
        return
      }
      this.loading = true
      this.error = ''
      try {
        const task = await call('get', { id: this.id })
        this.form = {
          title: task.title,
          course: task.course,
          type: task.type,
          notes: task.notes || '',
          ...dateParts(task.dueAt)
        }
        this.ready = true
      } catch (error) {
        this.error = error.message
      } finally {
        this.loading = false
      }
    },
    async save() {
      if (this.busy) return
      const { title, course, type, date, time, notes } = this.form
      const dueAt = parseDeadline(date, time)
      if (!title.trim() || !course.trim() || !date || !time || !Number.isFinite(dueAt)) {
        this.error = '请填写标题、课程和有效的截止时间'
        return
      }
      this.busy = true
      this.error = ''
      const data = { title, course, type, dueAt, notes }
      try {
        if (this.id) {
          await call('update', { ...data, id: this.id })
        } else {
          await call('add', { ...data, requestId: this.requestId })
        }
        leaveEditor()
      } catch (error) {
        this.error = error.message
      } finally {
        this.busy = false
      }
    },
    confirmDelete() {
      if (this.busy) return
      uni.showModal({
        title: '删除任务',
        content: '确定删除这条任务？',
        confirmColor: '#93251e',
        success: ({ confirm }) => {
          if (confirm) this.deleteTask()
        }
      })
    },
    async deleteTask() {
      if (this.busy) return
      this.busy = true
      this.error = ''
      try {
        await call('delete', { id: this.id })
        leaveEditor()
      } catch (error) {
        this.error = error.message
      } finally {
        this.busy = false
      }
    }
  }
}
</script>

<style scoped>
.editor-shell { max-width: 620px; }
.editor-card { display: flex; flex-direction: column; gap: 17px; margin-top: 18px; }
.picker-arrow { float: right; }
.date-fields, .editor-actions { display: flex; gap: 10px; }
.date-fields picker { display: block; flex: 1; min-width: 0; }
.notes { height: 104px; }
.save { flex: 1; }
</style>
