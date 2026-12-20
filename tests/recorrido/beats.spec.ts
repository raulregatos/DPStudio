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
  await expect(titulos).toHaveText(["Noche Trap", "Mañana Dancehall", "Tarde"]);
  await expect(page.getByRole("listitem").first()).toContainText("140");
  await expect(page.getByRole("listitem").first()).toContainText("Am");
  await page.getByRole("button", { name: "Por tempo" }).click();
  await expect(titulos).toHaveText(["Mañana Dancehall", "Noche Trap", "Tarde"]);
  await page.getByRole("button", { name: "Más nuevos" }).click();
  await expect(titulos).toHaveText(["Noche Trap", "Mañana Dancehall", "Tarde"]);
  await expect(page.getByRole("region", { name: "Reproductor" })).toHaveCount(0);

  await page.getByRole("button", { name: "Escuchar Noche Trap" }).click();
  await suena(page);
  const reproductor = page.getByRole("region", { name: "Reproductor" });
  await expect(reproductor).toContainText("Noche");
  await expect(page.getByRole("button", { name: "Pausar Noche Trap" })).toBeVisible();
  // Va directo a Google: la web no gasta nada.
  expect(await page.locator("audio").getAttribute("src")).toContain("/drive/v3/files/beatNocheDePrueba1?alt=media&key=");

  // Pausa y sigue.
  await reproductor.getByRole("button", { name: "Pausar" }).click();
  await expect(reproductor.getByRole("button", { name: "Escuchar" })).toBeVisible();
  await reproductor.getByRole("button", { name: "Escuchar" }).click();
  await suena(page);

  // La barra del reproductor: al tocarla cerca del final, salta hasta ahí. La línea del beat solo enseña.
  await expect(page.getByRole("slider")).toHaveCount(1);
  const avance = reproductor.getByRole("slider", { name: "Avanzar en Noche Trap" });
  await expect(avance).toBeVisible();
  const caja = (await avance.boundingBox())!;
  await page.mouse.click(caja.x + caja.width * 0.9, caja.y + caja.height / 2);
  await expect.poll(() => avance.getAttribute("aria-valuenow").then(Number)).toBeGreaterThanOrEqual(85);

  // Al acabar, el siguiente.
  await expect(reproductor).toContainText("Mañana Dancehall", { timeout: 10_000 });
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

test("el productor elige cómo se llama su pestaña", async ({ page }) => {
  await page.getByLabel("Carpeta de beats en Google Drive (opcional)").fill(CARPETA);
  await page.getByLabel(/^Nombre de la pestaña de beats/).fill("Beats Manto");
  await guardar(page);
  await page.goto(PAGINA);
  await page.getByRole("link", { name: "Beats Manto" }).click();
  await titulo(page, "Beats Manto");
  // Se deja como estaba.
  await page.goto("/panel/ajustes");
  await page.getByLabel(/^Nombre de la pestaña de beats/).fill("");
  await guardar(page);
  await page.goto(PAGINA);
  await expect(page.getByRole("link", { name: "Escuchar beats" })).toBeVisible();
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
  await page.getByRole("button", { name: "Escuchar Noche Trap" }).click();
  await suena(page);
  expect(await page.locator("audio").getAttribute("src")).toBe(`${PAGINA}/beats/audio/beatNocheDePrueba1`);

  // El puente no sirve nada que no esté en la carpeta del estudio.
  for (const id of ["notasDeLaCarpeta01", "otroArchivoCualquiera1", "..%2F..%2Fpanel"])
    expect((await page.request.get(`${PAGINA}/beats/audio/${id}`)).status(), id).toBe(404);
});

test("los beats se filtran y se ordenan por tag, y el filtro va en el enlace", async ({ page }) => {
  await page.getByLabel("Carpeta de beats en Google Drive (opcional)").fill(CARPETA);
  await guardar(page);

  // Ajustes enseña cómo se lee cada archivo, y avisa de lo que no tiene tag.
  await page.reload();
  await page.getByText("Cómo se leen tus beats").click();
  await expect(page.getByText("1 beat no tiene tag")).toBeVisible();
  await expect(page.getByText("Noche Trap - 140 BPM - Am.mp3")).toBeVisible();

  await page.goto(`${PAGINA}/beats`);
  const tags = page.getByRole("group", { name: "Tag" });
  await expect(tags.getByRole("button")).toHaveText(["Todos 3", "Trap 1", "Dancehall 1"]);
  const titulos = page.locator(".beat-titulo");

  await tags.getByRole("button", { name: "Dancehall" }).click();
  await expect(titulos).toHaveText(["Mañana Dancehall"]);
  await expect(page).toHaveURL(/\/beats\?tag=dancehall$/);
  await expect(page.getByText("1 beat", { exact: true })).toBeVisible();

  // El enlace abre ya filtrado; uno que no es de la lista, o de un tag sin beats, no filtra nada.
  await page.reload();
  await expect(titulos).toHaveText(["Mañana Dancehall"]);
  await expect(tags.getByRole("button", { name: "Dancehall" })).toHaveAttribute("aria-pressed", "true");
  await page.goto(`${PAGINA}/beats?tag=bachata`);
  await expect(titulos).toHaveCount(3);
  await expect(tags.getByRole("button", { name: "Todos" })).toHaveAttribute("aria-pressed", "true");

  // Por tag: Trap, Dancehall y, al final, el que no tiene tag.
  await page.getByRole("button", { name: "Por tag" }).click();
  await expect(titulos).toHaveText(["Noche Trap", "Mañana Dancehall", "Tarde"]);

  // Lo que suena sigue sonando aunque el filtro lo deje fuera, y «Siguiente» sigue la lista que se ve.
  await page.getByRole("button", { name: "Escuchar Noche Trap" }).click();
  await suena(page);
  await tags.getByRole("button", { name: "Dancehall" }).click();
  await expect(titulos).toHaveText(["Mañana Dancehall"]);
  const reproductor = page.getByRole("region", { name: "Reproductor" });
  await expect(reproductor).toContainText("Noche Trap");
  await expect(reproductor.getByRole("button", { name: "Anterior" })).toBeDisabled();
  await reproductor.getByRole("button", { name: "Siguiente" }).click();
  await expect(reproductor).toContainText("Mañana Dancehall");
  await suena(page);

  // Los chips caben y se deslizan en un móvil estrecho.
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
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
