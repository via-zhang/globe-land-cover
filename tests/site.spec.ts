import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'

/** Has all six photos and a shared position. */
const WITH_PHOTOS = 25010

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)
const CORS = { 'access-control-allow-origin': '*' }

/** Stubs every outside service, and fails on page errors or blocked resources. */
const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = []
      page.on('pageerror', (error) => problems.push(error.message))
      page.on('console', (message) => {
        if (/content.security.policy/i.test(message.text())) problems.push(message.text())
      })
      await page.route('https://data.globe.gov/**', (route) =>
        route.fulfill({ body: PIXEL, contentType: 'image/png', headers: CORS }),
      )
      await page.route('https://planetarycomputer.microsoft.com/**', (route) =>
        route.fulfill({ json: { features: [] }, headers: CORS }),
      )
      await page.route('https://tiles.openfreemap.org/**', (route) =>
        route.fulfill({
          json: {
            version: 8,
            sources: {},
            layers: [{ id: 'background', type: 'background' }],
          },
          headers: CORS,
        }),
      )
      await use(problems)
      expect(problems).toEqual([])
    },
    { auto: true },
  ],
})

const panel = (page: Page) => page.getByRole('region', { name: 'Observation details' })

test('opens on the map with every control on screen', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.maplibregl-canvas')).toBeVisible()
  // A click that something else covers would fail.
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByText('Map key').click()

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBe(0)
})

test('a shared link opens its observation', async ({ page }) => {
  await page.goto(`/?fid=${WITH_PHOTOS}`)
  await expect(page.getByRole('heading', { level: 2 })).toContainText('2024')
  await expect(panel(page).getByRole('application')).toBeVisible()
})

test('the direction buttons and the 360° view stay in step', async ({ page }) => {
  await page.goto(`/?fid=${WITH_PHOTOS}`)
  const direction = (name: string) => page.getByRole('button', { name, exact: true })
  await direction('East').click()
  await expect(direction('East')).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('application').focus()
  for (let i = 0; i < 7; i += 1) await page.keyboard.press('ArrowRight')
  await expect(direction('South')).toHaveAttribute('aria-pressed', 'true')
})

test('opens as a globe and switches to a flat map', async ({ page, isMobile }) => {
  await page.goto('/')
  await expect(page.locator('.maplibregl-canvas')).toBeVisible()
  if (isMobile) await page.getByText('Map key').click()
  await page.getByRole('button', { name: 'Show as flat map' }).click()
  await page.getByRole('button', { name: 'Show as globe' }).click()
  await expect(page.getByRole('button', { name: 'Show as flat map' })).toBeVisible()
})

test('follows the system theme until one is picked, then remembers it', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Switch to light mode' }).click()
  await expect(html).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Switch to dark mode' })).toBeVisible()
  await expect(html).toHaveAttribute('data-theme', 'light')
})

test('Escape closes one thing at a time', async ({ page }) => {
  await page.goto(`/?fid=${WITH_PHOTOS}`)
  await panel(page).getByText(/View uncropped photos/).click()
  await panel(page).getByRole('listitem').getByRole('button').first().click()
  await expect(page.getByRole('dialog')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(panel(page)).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
})

test('filters narrow the list and survive a reload', async ({ page }) => {
  await page.goto('/?view=list')
  await page.getByRole('button', { name: /^Country/ }).click()
  await page.getByRole('searchbox').fill('ireland')
  await page.getByRole('button', { name: /^Ireland/ }).click()
  await expect(page.getByRole('status').filter({ hasText: ' of ' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('listitem').first()).toContainText('Ireland')

  await page.reload()
  await expect(page.getByRole('button', { name: /^Country/ })).toContainText('Ireland')
  await page.getByRole('main').getByRole('listitem').first().getByRole('button').click()
  await expect(panel(page)).toBeVisible()
})

test('falls back to the list without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith('webgl') ? null : (original as Function).call(this, type, ...rest)
    } as typeof original
  })
  await page.goto(`/?fid=${WITH_PHOTOS}`)
  await expect(page.getByText("can't draw the map")).toBeVisible()
  await expect(page.getByText("can't draw the 360° view")).toBeVisible()
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(100)
})

/** Clicks the middle of the map, where a shared link has centred its observation. */
async function expectPointAtCentre(page: Page) {
  // Closing sooner would leave the map nothing to centre on.
  await expect(page.locator('.maplibregl-canvas')).toBeVisible()
  await page.getByRole('button', { name: 'Close observation' }).click()
  await expect(panel(page)).toBeHidden()
  await expect(async () => {
    await page.locator('.maplibregl-canvas').click()
    await expect(panel(page)).toBeVisible({ timeout: 500 })
  }).toPass()
}

test('still shows observations when the background map is down', async ({ page, isMobile }) => {
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort())
  await page.goto(`/?fid=${WITH_PHOTOS}`)
  await expect(page.getByText('background map is unavailable')).toBeVisible()
  // On phones the link centres the point above the sheet instead.
  if (!isMobile) await expectPointAtCentre(page)
})

test('shows observations while background tiles are still loading', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the point is not centred on phones')
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.request().url().includes('/styles/')
      ? route.fulfill({
          json: {
            version: 8,
            sources: {
              openmaptiles: {
                type: 'vector',
                tiles: ['https://tiles.openfreemap.org/{z}/{x}/{y}.pbf'],
              },
            },
            layers: [
              { id: 'background', type: 'background' },
              { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water' },
            ],
          },
          headers: CORS,
        })
      : new Promise(() => {}),
  )
  await page.goto(`/?fid=${WITH_PHOTOS}`)
  await expect(panel(page)).toBeVisible()
  await expectPointAtCentre(page)
  await expect(page.getByText('background map is unavailable')).toBeHidden()
})

for (const [path, colorScheme] of [
  ['/', 'light'],
  ['/', 'dark'],
  [`/?fid=${WITH_PHOTOS}`, 'light'],
  [`/?fid=${WITH_PHOTOS}`, 'dark'],
  ['/?view=list', 'light'],
  ['/?view=list', 'dark'],
] as const) {
  test(`has no accessibility violations at ${path} in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await page.goto(path)
    await expect(page.getByRole('status').first()).toContainText('66,')
    if (path.includes('fid')) {
      await expect(page.getByText('Loading photos…')).toBeHidden()
      // Leaves the button both selected and hovered.
      await page.getByRole('button', { name: 'East', exact: true }).click()
    }
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html.slice(0, 120))])).toEqual([])
  })
}

test('published data carries no identities or exact positions', async ({ request }) => {
  for (const shard of ['0000', '0100', '0265']) {
    const records = await (await request.get(`/data/obs/${shard}.json`)).json()
    for (const record of records) {
      for (const column of ['Userid', 'SiteName', 'OrganizationName', 'GlobeTeams', 'MeasuredAt', 'MeasurementLatitude']) {
        expect(record).not.toHaveProperty(column)
      }
      expect(Number(record.lon.toFixed(2))).toBe(record.lon)
      expect(Number(record.lat.toFixed(2))).toBe(record.lat)
      expect(String(record.FieldNotes ?? '')).not.toMatch(/\d\.\d{3,}/)
    }
  }
})
