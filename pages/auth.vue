<template>
  <view class="shell auth-shell">
    <view class="auth-title">
      <text class="heading">课业日程</text>
      <text class="muted">记录作业和考试，在两端查看同一份任务。</text>
    </view>

    <view class="card auth-form">
      <text class="form-title">{{ registering ? '注册账号' : '账号登录' }}</text>
      <view class="form-item">
        <text class="label">账号</text>
        <input v-model="alias" class="field" maxlength="24" placeholder="3–24 位字母、数字、下划线或连字符" :disabled="busy" />
      </view>
      <view class="form-item">
        <text class="label">密码</text>
        <input v-model="password" class="field" password maxlength="64" placeholder="8–64 个字符" :disabled="busy" @confirm="submit" />
      </view>
      <text v-if="error" class="message">{{ error }}</text>
      <text v-if="notice" class="success">{{ notice }}</text>
      <button class="action primary" :disabled="busy" :loading="busy" @tap="submit">{{ registering ? '注册' : '登录' }}</button>
      <button class="action" :disabled="busy" @tap="changeMode">{{ registering ? '返回登录' : '注册新账号' }}</button>
    </view>
  </view>
</template>

<script>
import { call, getSession, saveSession } from '../common/api.js'

function openDashboard() {
  uni.reLaunch({ url: '/pages/dashboard' })
}

export default {
  data() {
    return { alias: '', password: '', registering: false, busy: false, error: '', notice: '' }
  },
  onLoad() {
    if (getSession().token) openDashboard()
  },
  methods: {
    changeMode() {
      this.registering = !this.registering
      this.password = ''
      this.error = ''
      this.notice = ''
    },
    async submit() {
      if (this.busy) return
      this.error = ''
      this.notice = ''
      const alias = this.alias.trim().toLowerCase()
      if (!/^[a-z0-9_-]{3,24}$/.test(alias) || this.password.length < 8 || this.password.length > 64) {
        this.error = '请按输入框提示填写账号和密码'
        return
      }
      const credentials = { alias, password: this.password }
      this.busy = true
      try {
        if (this.registering) {
          await call('register', credentials)
          this.registering = false
          this.alias = alias
          this.password = ''
          this.notice = '注册成功，请使用新账号登录。'
        } else {
          saveSession(await call('login', credentials))
          openDashboard()
        }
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
.auth-shell { max-width: 460px; padding-top: 56px; }
.auth-title { margin-bottom: 24px; }
.auth-title .muted { display: block; margin-top: 10px; }
.auth-form { display: flex; flex-direction: column; gap: 14px; }
.form-title { font-size: 19px; font-weight: 700; }
.success { color: #176646; }
</style>
