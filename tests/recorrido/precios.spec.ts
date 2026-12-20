import { expect, test, type Page } from "@playwright/test";
import { codigo, elegirDia, elegirHora, elegirSesion, enLista, entrar, mensaje, PAGINA, PRODUCTOR, pulsarEnDev, rellenar, titulo } from "./ayudas";

const guardar = async (page: Page) => {
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Guardado.")).toBeVisible();
};
/** Los ajustes se conservan entre recorridos: se deja todo como estaba. */
async function dejarComoEstaba(page: Page) {
  await page.goto("/panel/ajustes");
  const grabacion = page.getByRole("group", { name: "Grabación" });
  await grabacion.getByLabel("Cómo cobras").selectOption("Por hora");
  await grabacion.getByLabel("Euros por hora").fill("35");
  for (const quitar of await page.getByRole("button", { name: /^Quitar Mezcla/ }).all()) await quitar.click();
  await page.getByLabel("Sesión mínima").selectOption("2 horas");
  await guardar(page);
  await page.reload();
  await expect(page.getByLabel("Nombre del servicio")).toHaveCount(0);
}
const duracion = (page: Page) => page.getByRole("group", { name: "Cuánto tiempo" }).locator("output");

test.beforeEach(async ({ page }) => {
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
});

test("una sesión por bloque con mezcla y máster: el cliente ve el total y el productor lo que se ha añadido", async ({ page }) => {
  // Como Manto: 50 € las 2 primeras horas, 15 € cada hora más, y la mezcla a 50 €.
  await entrar(page);
  await page.goto("/panel/ajustes");
  const grabacion = page.getByRole("group", { name: "Grabación" });
  await grabacion.getByLabel("Cómo cobras").selectOption("Por bloque");
  await grabacion.getByLabel("Horas del bloque").fill("2");
  await grabacion.getByLabel("Precio del bloque en euros").fill("50");
  await grabacion.getByLabel("Euros por cada hora de más").fill("15");
  await page.getByRole("group", { name: "Grabación" }).getByRole("button", { name: "Añadir un servicio" }).click();
  await page.getByLabel("Nombre del servicio").fill("Mezcla y máster");
  await page.getByLabel("Precio del servicio en euros").fill("50");
  await page.getByLabel("Sesión mínima").selectOption("1 hora");
  await guardar(page);
  await page.reload();
  await expect(page.getByRole("group", { name: "Grabación" }).getByLabel("Cómo cobras")).toHaveValue("bloque");
  await expect(page.getByLabel("Nombre del servicio")).toHaveValue("Mezcla y máster");

  // El cliente: Producción se puede pedir de 1 hora; Grabación, no menos de 2.
  await page.goto(PAGINA);
  await expect(page.locator(".tipos")).toContainText(/2 h por 50\s€ · \+15\s€\/h/);
  // Se ve antes de elegir la hora, y solo en su sesión mientras está elegida.
  const mezcla = page.locator(".tipos").getByRole("checkbox", { name: /Mezcla y máster/ });
  // Al entrar no hay ninguna marcada, y sin elegir una no se puede seguir.
  const grabar = page.getByRole("radio", { name: /Grabación/ });
  const seguir = page.getByRole("button", { name: "Continuar" });
  await expect(page.locator(".tipo-sesion")).toHaveCount(2);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(mezcla).toHaveCount(0);
  await elegirDia(page);
  await elegirHora(page, "16:00");
  await expect(page.locator(".resumen")).toContainText("Sin elegir");
  await seguir.click();
  await expect(page.getByText("Elige qué sesión quieres.")).toBeVisible();
  await expect(page.locator(".tipo-sesion").first()).toBeInViewport();
  await expect(page.getByLabel("Nombre")).toHaveCount(0);
  await page.locator(".tipos label", { hasText: "Grabación" }).click();
  await expect(grabar).toBeChecked();
  await expect(page.getByText("Elige qué sesión quieres.")).toHaveCount(0);
  await expect(page.getByLabel("Hora", { exact: true })).toHaveText("16:00 a 18:00"); // No pierde la hora.
  await expect(mezcla).toBeVisible();
  await mezcla.check();
  await expect(page.locator(".tipo-sesion").first()).toContainText(/Grabación \+ Mezcla y máster\s*2 h por 100\s€/);
  await page.locator(".tipos label", { hasText: "Producción" }).click();
  await expect(mezcla).toHaveCount(0);
  await expect(page.locator(".tipos")).not.toContainText("Mezcla y máster");
  await expect(page.getByText("¿Solo quieres mezcla y máster?")).toHaveCount(0);
  await page.getByRole("button", { name: "Una hora menos" }).click();
  await expect(duracion(page)).toHaveText("1 hora");
  await page.locator(".tipos label", { hasText: "Grabación" }).click();
  await expect(mezcla).not.toBeChecked();
  await expect(duracion(page)).toHaveText("2 horas");
  await expect(page.getByRole("button", { name: "Una hora menos" })).toBeDisabled();
  await page.getByRole("button", { name: "Una hora más" }).click();
  await expect(duracion(page)).toHaveText("3 horas");
  await expect(page.getByText("¿Solo quieres mezcla y máster?")).toBeVisible();

  await elegirDia(page);
  await elegirHora(page, "16:00");
  await expect(page.locator(".resumen")).toContainText(/65\s€/);
  await mezcla.check();
  await expect(page.locator(".resumen")).toContainText(/115\s€/);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.locator(".sesion-elegida")).toContainText(/Grabación \+ Mezcla y máster, unos 115\s€/);
  await rellenar(page, "Ana", "ana@cliente.test");
  await codigo(page, "ana@cliente.test");
  await titulo(page, "Solicitud enviada");
  await expect(page.getByText("Grabación + Mezcla y máster.")).toBeVisible();

  // El productor lo ve en el email y en el panel.
  await page.goto("/dev");
  await expect(mensaje(page, PRODUCTOR, /Ana pide sesión/)).toContainText("Grabación + Mezcla y máster, @ana");
  await page.goto("/panel");
  await expect(enLista(page, "Ana")).toContainText(/Grabación \+ Mezcla y máster, 115\s€/);
  await dejarComoEstaba(page);
});

test("Ajustes y la página caben en un móvil pequeño con sesiones por bloque y extras", async ({ page }) => {
  await entrar(page);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/panel/ajustes");
  await page.getByRole("group", { name: "Grabación" }).getByLabel("Cómo cobras").selectOption("Por bloque");
  await page.getByRole("group", { name: "Grabación" }).getByLabel("Precio del bloque en euros").fill("50");
  await page.getByRole("group", { name: "Grabación" }).getByLabel("Euros por cada hora de más").fill("15");
  await page.getByRole("group", { name: "Grabación" }).getByRole("button", { name: "Añadir un servicio" }).click();
  await page.getByLabel("Nombre del servicio").fill("Mezcla y máster");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await guardar(page);
  await page.goto(PAGINA);
  await expect(page.locator(".tipos")).toContainText("Grabación");
  await elegirSesion(page);
  // Sin precio, la barra dice que falta sumarlo.
  await elegirDia(page);
  await elegirHora(page, "16:00");
  await page.locator(".tipos").getByRole("checkbox", { name: /Mezcla y máster.*a consultar/ }).check();
  await expect(page.locator(".resumen")).toContainText(/Sin lo «a consultar»\s*50\s€/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await dejarComoEstaba(page);
});
