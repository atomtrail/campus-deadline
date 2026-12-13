const sessionKey = 'campus-deadline.http-session.v1'
let endpoint = '/api/tasks'
// #ifdef MP-WEIXIN
endpoint = 'http://127.0.0.1:8787/api/tasks'
// #endif

export function getSession() {
  return uni.getStorageSync(sessionKey) || {}
}

export function saveSession(session) {
  uni.setStorageSync(sessionKey, session)
}

export function openLogin() {
  uni.reLaunch({ url: '/pages/auth' })
}

export async function call(action, data = {}) {
  const token = getSession().token
  const response = await new Promise((resolve, reject) => {
    const header = { 'Content-Type': 'application/json' }
    if (token) header.Authorization = 'Bearer ' + token
    uni.request({
      url: endpoint,
      method: 'POST',
      timeout: 10000,
      header,
      data: { action, data },
      success: resolve,
      fail: () => reject(new Error('无法连接后端，请确认服务已启动并检查接口地址'))
    })
  })

  if (getSession().token !== token) throw new Error('登录状态已变更')
  const result = response.data
  if (response.statusCode === 200 && result && result.ok) return result.data
  if (result && result.code === 'UNAUTHORIZED' && token) {
    uni.removeStorageSync(sessionKey)
    openLogin()
  }
  throw new Error((result && result.message) || '后端返回异常，请检查服务后重试')
}

export async function logout() {
  await call('logout')
  uni.removeStorageSync(sessionKey)
  openLogin()
}
