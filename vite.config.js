import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'
import startBackend from './server/start-dev.cjs'

const platforms = ['h5', 'web', 'mp-weixin']

export default defineConfig({
  server: {
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/server/**']
    }
  },
  plugins: [
    uni(),
    {
      name: 'campus-deadline-backend',
      async configResolved(config) {
        const environment = process.env.NODE_ENV || config.mode
        if (environment === 'development' && platforms.includes(process.env.UNI_PLATFORM)) {
          await startBackend(config.logger)
        }
      }
    }
  ]
})
