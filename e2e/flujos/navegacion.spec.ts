import { test, expect, type Page } from '@playwright/test'

// Fase 35b — comportamiento de navegación que depende del router (redirecciones, estado de la ruta, historial).
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:8092'
const ADMIN = 'superadmin@test.com'

const ruta = (page: Page) => {
  const u = new URL(page.url())
  return u.pathname + u.search
}

async function ingresar(page: Page) {
  await page.locator('input[type="email"]').fill(ADMIN)
  await page.locator('input[type="password"]').fill(ADMIN)
  await page.getByRole('button', { name: /iniciar sesión|login|sign in/i }).click()
  await expect(page).not.toHaveURL(/\/login/, { timeout: 15_000 })
}

function vigilarConsola(page: Page): string[] {
  const avisos: string[] = []
  page.on('pageerror', e => avisos.push(e.message))
  page.on('console', m => { if (/router|maximum update depth|throttling navigation/i.test(m.text())) avisos.push(m.text()) })
  return avisos
}

test('un enlace directo sin sesión vuelve a esa pantalla, con su búsqueda, tras ingresar', async ({ page }) => {
  const avisos = vigilarConsola(page)
  await page.goto(`${BASE}/compras/ordenes?origen=enlace`)
  await expect(page).toHaveURL(/\/login/)
  await ingresar(page)
  await expect.poll(() => ruta(page)).toBe('/compras/ordenes?origen=enlace')
  expect(avisos).toEqual([])
})

for (const destino of ['//example.com/x', '/\\example.com/x', 'https://example.com/x']) {
  test(`un destino externo en el estado del login se ignora: ${destino}`, async ({ page }) => {
    await page.goto(`${BASE}/login`)
    await page.evaluate(from => window.history.replaceState({ usr: { from }, key: 'e2e', idx: 0 }, ''), destino)
    await page.reload()
    await ingresar(page)
    await page.waitForLoadState('networkidle')
    expect(new URL(page.url()).origin).toBe(new URL(BASE).origin)
    expect(ruta(page)).not.toContain('example.com')
  })
}

test('atrás y adelante recorren el historial, y una ruta inexistente lleva al inicio sin bucles', async ({ page }) => {
  const avisos = vigilarConsola(page)
  await page.goto(`${BASE}/login`)
  await ingresar(page)
  await page.waitForLoadState('networkidle')
  const inicio = ruta(page)

  await page.goto(`${BASE}/compras/ordenes`)
  await page.goto(`${BASE}/bodega/inventario`)
  await page.goBack()
  await expect.poll(() => ruta(page)).toBe('/compras/ordenes')
  await page.goForward()
  await expect.poll(() => ruta(page)).toBe('/bodega/inventario')

  await page.goto(`${BASE}/esta-ruta/no-existe`)
  await expect.poll(() => ruta(page)).toBe(inicio)
  expect(avisos).toEqual([])
})
