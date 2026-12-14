import { expect, test } from "@playwright/test";
import { desplegar, enLista, entrar, pedir, pulsarEnDev, titulo, PAGINA } from "./ayudas";

test.beforeEach(async ({ page }) => {
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
});

test("el calendario y la lista del panel van juntos", async ({ page }) => {
  await pedir(page, "Olga");
  await titulo(page, "Solicitud enviada");
  // Un evento suyo a la misma hora, apuntado después.
  const id = new URL(page.url()).pathname.split("/")[2].split(".")[0];
  await entrar(page);
  const bloque = page.getByRole("button", { name: /^@olga, .*pendiente/ });
  await expect(bloque).toHaveCount(1);
  const fecha = await bloque.evaluate((b) => {
    const dias = [...document.querySelectorAll<HTMLElement>("[data-fecha]")];
    const x = b.getBoundingClientRect().left + 5;
    return dias.find((d) => d.getBoundingClientRect().left <= x && d.getBoundingClientRect().right > x)!.dataset.fecha!;
  });
  await page.goto("/dev");
  await page.getByLabel("Título").fill("Cita con el médico");
  await page.getByLabel("Día").fill(fecha);
  await page.getByLabel("Hora", { exact: true }).fill("17:00");
  await page.getByLabel("Horas", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Apuntar evento" }).click();
  await expect(page.getByText("Cita con el médico", { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/panel");
  // Se ve que está ocupado, y en ningún sitio qué es: ni siquiera viaja al navegador.
  await expect(page.locator(".cal-columnas .ocupado")).toHaveCount(1);
  expect(await (await page.request.get("/panel")).text()).not.toContain("médico");
  expect(await (await page.request.get(`/panel/reservas/${id}`)).text()).not.toContain("médico");
  expect(await (await page.request.get(`${PAGINA}/huecos?minutos=120`)).text()).not.toContain("médico");

  // Al pulsar el bloque se abre su solicitud; no se cambia de página.
  await page.getByRole("button", { name: /^@olga, / }).press("Enter");
  await expect(enLista(page, "Olga").locator(".agenda-resumen")).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("«Grabar dos temas»")).toBeInViewport();
  await expect(page).toHaveURL(/\/panel$/);
  // Al abrir en la lista, el calendario va a ese día.
  await page.reload();
  await expect(page.getByRole("button", { name: /^@olga, / })).not.toBeInViewport();
  await desplegar(page, "Olga");
  await expect(page.getByRole("button", { name: /^@olga, / })).toBeInViewport();

  // Se acepta sabiendo que coincide con otra cosa.
  await expect(enLista(page, "Olga")).toContainText("Ya tienes algo en tu calendario a esa hora.");
  await page.getByRole("button", { name: "Aceptar de todas formas" }).click();
  await expect(page.getByText("Aceptada: @olga")).toBeVisible();
  await expect(page.locator('.agenda-bloque[data-aspecto="firme"]', { hasText: "@olga" })).toHaveCount(1);
  await page.getByRole("link", { name: "Ver todo lo que ha pasado" }).click();
  await expect(page).toHaveURL(new RegExp(`/panel/reservas/${id}`));
  await expect(page.getByText("Confirmaste la sesión")).toBeVisible();
});

test("sin conexión con el calendario, el panel sigue funcionando", async ({ page }) => {
  await pedir(page, "Pia");
  await titulo(page, "Solicitud enviada");
  await entrar(page);
  await pulsarEnDev(page, "Simular una desconexión", "Calendario desconectado");
  await page.goto("/panel");
  await expect(page.getByText("Ahora no se ve tu Google Calendar")).toBeVisible();
  await expect(page.getByRole("button", { name: /^@pia, / })).toHaveCount(1);
  await pulsarEnDev(page, "Volver a conectar", "Calendario conectado");
});

test("el panel cabe en cualquier pantalla", async ({ page }) => {
  await pedir(page, "Queta");
  await titulo(page, "Solicitud enviada");
  await entrar(page);
  for (const width of [320, 375, 768, 1024, 1280, 1600]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const [lista, calendario] = [await page.locator(".agenda-pendientes").boundingBox(), await page.locator(".agenda-calendario").boundingBox()];
    if (width >= 1024) expect(calendario!.x + calendario!.width).toBeLessThanOrEqual(lista!.x + 1);
    else expect(lista!.y).toBeLessThan(calendario!.y);
  }
});
