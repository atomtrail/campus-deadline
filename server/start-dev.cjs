'use strict'

const { spawn } = require('node:child_process')
const { createHash } = require('node:crypto')
const { realpathSync } = require('node:fs')
const { get } = require('node:http')
const { join } = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')

const host = '127.0.0.1'
const port = 8787
const workspaceId = createHash('sha256').update(realpathSync(__dirname)).digest('hex')

function backendStatus() {
  return new Promise(resolve => {
    const request = get({ host, port, path: '/api/health', timeout: 700 }, response => {
      response.resume()
      const ours = response.statusCode === 200 && response.headers['x-campus-workspace'] === workspaceId
      resolve(ours ? 'ready' : 'occupied')
    })
    request.on('timeout', () => request.destroy())
    request.on('error', error => resolve(error.code === 'ECONNREFUSED' ? 'stopped' : 'occupied'))
  })
}

function occupiedPort() {
  return new Error('课业日程后端无法启动：8787 端口已有其他服务，请关闭占用该端口的服务后重试。')
}

module.exports = async function startBackend(logger) {
  const status = await backendStatus()
  if (status === 'ready') {
    logger.info('课业日程已连接本地后端：http://127.0.0.1:8787')
    return
  }
  if (status === 'occupied') throw occupiedPort()

  const executable = process.env.CAMPUS_NODE || 'node'
  const child = spawn(executable, [join(__dirname, 'server.cjs')], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    env: { ...process.env, CAMPUS_HOST: host, CAMPUS_PORT: String(port) }
  })
  let launchError
  child.on('error', error => { launchError = error })
  child.unref()

  const deadline = Date.now() + 5000
  while (Date.now() < deadline && !launchError) {
    const running = await backendStatus()
    if (running === 'ready') {
      logger.info('课业日程本地后端已就绪：http://127.0.0.1:8787')
      return
    }
    if (running === 'occupied') throw occupiedPort()
    await delay(150)
  }

  const detail = launchError ? '（' + launchError.message + '）' : ''
  throw new Error('课业日程后端启动失败。请确认 PATH 中的 Node.js 支持 node:sqlite，或手动运行 node server/server.cjs 查看错误。' + detail)
}
