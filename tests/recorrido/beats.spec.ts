import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { entrar, pulsarEnDev, titulo, PAGINA } from "./ayudas";

const CONTROL = "http://localhost:3101/control";
const CARPETA = "https://drive.google.com/drive/folders/carpetaDeBeatsDePrueba?usp=sharing";
const bloquear = (request: APIRequestContext, si: boolean) => request.post(CONTROL, { data: { bloquearIncrustado: si } });

const guardar = async (page: Page) => {
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Guardado.")).toBeVisible();
};
/** Lo que está sonando de verdad: el audio avanza. */
const suena = (page: Page) =>
  expect.poll(() => page.locator("audio").evaluate((a: HTMLAudioElement) => !a.paused && a.currentTime > 0.2)).toBe(true);

test.beforeEach(async ({ page, request }) => {
  await bloquear(request, false);
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
  await entrar(page);
  await page.goto("/panel/ajustes");
});
test.afterAll(async ({ request }) => {
  await bloquear(request, false);
});

test("el productor pone su carpeta de Drive y sus clientes escuchan los beats sin salir de su página", async ({ page }) => {
  // Sin carpeta no hay pestaña.
  expect((await page.request.get(`${PAGINA}/beats`)).status()).toBe(404);

  const campo = page.getByLabel("Carpeta de beats en Google Drive (opcional)");
  await campo.fill("https://drive.google.com/drive/folders/carpetaPrivadaDePrueba");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Google no deja verla")).toBeVisible();
  await campo.fill(CARPETA);
  await guardar(page);
  await page.reload();
  await expect(page.getByText("Se ven 3 audios")).toBeVisible();

  // Desde su página: en la cabecera y en la portada.
  await page.goto(PAGINA);
  await page.getByRole("link", { name: "Escuchar beats" }).click();
  await titulo(page, /^Beats de /);
  // Del nombre del archivo salen el tempo y el tono; primero lo más nuevo, o por tempo.
  const titulos = page.locator(".beat-titulo");
  await expect(titulos).toHaveText(["Noche", "Mañana", "Tarde"]);
  await expect(page.getByRole("listitem").first()).toContainText("140");
  await expect(page.getByRole("listitem").first()).toContainText("Am");
  await page.getByRole("button", { name: "Por tempo" }).click();
  await expect(titulos).toHaveText(["Mañana", "Noche", "Tarde"]);
  await page.getByRole("button", { name: "Más nuevos" }).click();
  await expect(titulos).toHaveText(["Noche", "Mañana", "Tarde"]);
  await expect(page.getByRole("region", { name: "Reproductor" })).toHaveCount(0);

  await page.getByRole("button", { name: "Escuchar Noche" }).click();
  await suena(page);
  const reproductor = page.getByRole("region", { name: "Reproductor" });
  await expect(reproductor).toContainText("Noche");
  await expect(page.getByRole("button", { name: "Pausar Noche" })).toBeVisible();
  // Va directo a Google: la web no gasta nada.
  expect(await page.locator("audio").getAttribute("src")).toContain("/drive/v3/files/beatNocheDePrueba1?alt=media&key=");

  // Pausa y sigue.
  await reproductor.getByRole("button", { name: "Pausar" }).click();
  await expect(reproductor.getByRole("button", { name: "Escuchar" })).toBeVisible();
  await reproductor.getByRole("button", { name: "Escuchar" }).click();
  await suena(page);

  // La barra del reproductor: al tocarla cerca del final, salta hasta ahí. La línea del beat solo enseña.
  await expect(page.getByRole("slider")).toHaveCount(1);
  const avance = reproductor.getByRole("slider", { name: "Avanzar en Noche" });
  await expect(avance).toBeVisible();
  const caja = (await avance.boundingBox())!;
  await page.mouse.click(caja.x + caja.width * 0.9, caja.y + caja.height / 2);
  await expect.poll(() => avance.getAttribute("aria-valuenow").then(Number)).toBeGreaterThanOrEqual(85);

  // Al acabar, el siguiente.
  await expect(reproductor).toContainText("Mañana", { timeout: 10_000 });
  await suena(page);
  await reproductor.getByRole("button", { name: "Siguiente" }).click();
  await expect(reproductor).toContainText("Tarde");
  await expect(reproductor.getByRole("button", { name: "Siguiente" })).toBeDisabled();

  // La cabecera también lleva a la pestaña, y desde la pestaña se vuelve a reservar.
  await page.goto(PAGINA);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("banner").getByRole("link", { name: "Beats" }).click();
  await page.getByRole("link", { name: "Reservar una sesión" }).click();
  await expect(page).toHaveURL(new RegExp(`${PAGINA}#reservar$`));
});

test("si Google no deja escuchar desde otra web, la web hace de puente, y solo con sus beats", async ({ page, request }) => {
  await page.getByLabel("Carpeta de beats en Google Drive (opcional)").fill(CARPETA);
  await guardar(page);
  await bloquear(request, true);

  await page.goto(`${PAGINA}/beats`);
  const puente = page.waitForResponse((r) => r.url().includes(`${PAGINA}/beats/audio/beatTardeDePrueba1`));
  await page.getByRole("button", { name: "Escuchar Tarde" }).click();
  expect([200, 206]).toContain((await puente).status());
  await suena(page);
  // Los siguientes ya van por el puente desde el principio.
  await page.getByRole("button", { name: "Escuchar Noche" }).click();
  await suena(page);
  expect(await page.locator("audio").getAttribute("src")).toBe(`${PAGINA}/beats/audio/beatNocheDePrueba1`);

  // El puente no sirve nada que no esté en la carpeta del estudio.
  for (const id of ["notasDeLaCarpeta01", "otroArchivoCualquiera1", "..%2F..%2Fpanel"])
    expect((await page.request.get(`${PAGINA}/beats/audio/${id}`)).status(), id).toBe(404);
});

test("la pestaña y la cabecera caben en cualquier pantalla", async ({ page }) => {
  await page.getByLabel("Carpeta de beats en Google Drive (opcional)").fill(CARPETA);
  await guardar(page);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${PAGINA}/beats`);
    await page.getByRole("button", { name: "Escuchar Tarde" }).click();
    await expect(page.getByRole("region", { name: "Reproductor" })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}`).toBeLessThanOrEqual(0);
    // La cabecera de la página del estudio, con «Beats», tampoco se sale.
    await page.goto(PAGINA);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `portada ${width}`).toBeLessThanOrEqual(0);
  }
});
