import { makeApp } from './app'

const { app, router } = makeApp(window.location.href)
router.isReady().then(() => app.mount('#app'))
