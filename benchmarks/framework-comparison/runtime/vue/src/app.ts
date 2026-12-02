import { createSSRApp, defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, createWebHistory, RouterView } from 'vue-router'
import BooksPage from './BooksPage.vue'

const LoginPage = defineComponent({
  setup: () => () => h('main', { 'data-testid': 'login' }, [h('h1', 'Sign in required')]),
})

export function makeApp(url: string, server = false) {
  const canRead = !new URL(url, 'http://fixture.local').searchParams.has('deny')
  const router = createRouter({
    history: server ? createMemoryHistory() : createWebHistory(),
    routes: [
      { path: '/', redirect: '/books' },
      { path: '/books', component: BooksPage },
      { path: '/login', component: LoginPage },
    ],
  })
  router.beforeEach((to) => {
    if (to.path === '/books' && (to.query.deny !== undefined || !canRead)) return { path: '/login' }
  })
  const app = createSSRApp(defineComponent({ setup: () => () => h(RouterView) }))
  app.use(router)
  return { app, router }
}
