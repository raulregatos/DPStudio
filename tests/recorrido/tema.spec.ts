import { expect, test, type Page } from "@playwright/test";
import { entrar, pulsarEnDev } from "./ayudas";

const fondo = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const CLARO = "rgb(255, 255, 255)";
const OSCURO = "rgb(18, 18, 18)";

test("el color sigue al dispositivo hasta que se elige otro, y entonces se recuerda", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 }); // En el móvil, el botón de desarrollo de Next.js lo tapa.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  expect(await fondo(page)).toBe(OSCURO);
  await page.getByRole("button", { name: "Modo claro" }).click();
  expect(await fondo(page)).toBe(CLARO);
  await page.reload();
  expect(await fondo(page)).toBe(CLARO);

  await page.emulateMedia({ colorScheme: "light" });
  await page.getByRole("button", { name: "Modo oscuro" }).click();
  await page.reload();
  expect(await fondo(page)).toBe(OSCURO);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#121212");

  // Vale también para el panel, que tiene su propio botón.
  await entrar(page);
  expect(await fondo(page)).toBe(OSCURO);
  await page.getByRole("button", { name: "Claro", exact: true }).click();
  expect(await fondo(page)).toBe(CLARO);
});

test("en oscuro, los textos se leen", async ({ page }) => {
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator(".cal-zona")).toBeVisible();
  const flojos = () =>
    page.evaluate(() => {
      const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
      const luz = ([r, g, b]: number[]) =>
        [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
      const malos: string[] = [];
      for (const e of document.querySelectorAll<HTMLElement>("body *")) {
        const propio = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
        if (!propio || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest(":disabled, .sr-only, option, nextjs-portal")) continue;
        let f: HTMLElement | null = e;
        while (f && (rgb(getComputedStyle(f).backgroundColor)[3] ?? 1) === 0) f = f.parentElement;
        const [a, b] = [luz(rgb(getComputedStyle(e).color)), luz(rgb(getComputedStyle(f ?? document.body).backgroundColor))];
        const contraste = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        if (contraste < 4.5) malos.push(`${e.textContent!.trim().slice(0, 30)} ${contraste.toFixed(1)}`);
      }
      return malos;
    });
  expect(await flojos()).toEqual([]);
  await page.getByRole("button", { name: "Empezar después" }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  expect(await flojos()).toEqual([]);
  await entrar(page);
  expect(await flojos()).toEqual([]);
  await page.goto("/panel/ajustes");
  expect(await flojos()).toEqual([]);
});
