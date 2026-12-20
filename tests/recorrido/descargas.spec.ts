import { expect, test, type Page } from "@playwright/test";
import { adelantar, entrar, mensaje, PAGINA, PRODUCTOR, pulsarEnDev, titulo } from "./ayudas";

const CARPETA = "https://drive.google.com/drive/folders/carpetaDeBeatsDePrueba?usp=sharing";
const EMAIL = "ana@cliente.test";

async function ponerDescargas(page: Page, si: boolean) {
  await page.goto("/panel/ajustes");
  await page.getByLabel("Carpeta de beats en Google Drive (opcional)").fill(CARPETA);
  await page.getByLabel("Permitir descargas").setChecked(si);
  const boton = page.getByRole("button", { name: "Guardar cambios" });
  // Sin cambios, el botón no sale: ya estaba así.
  if (await boton.isVisible()) {
    await boton.click();
    await expect(page.getByText("Guardado.")).toBeVisible();
  }
}
const dialogo = (page: Page) => page.getByRole("dialog");
const noSeSale = async (page: Page, donde: string) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), donde).toBeLessThanOrEqual(0);

async function rellenar(page: Page) {
  const d = dialogo(page);
  await d.getByLabel("Nombre").fill("Ana");
  await d.getByLabel("Usuario de Instagram").fill("@ana.beats");
  await d.getByLabel(/^Email/).fill(EMAIL);
  await d.getByLabel(/Acepto las condiciones/).check();
  await d.getByRole("button", { name: "Recibir código por email" }).click();
  await expect(d.getByLabel("Código de 6 cifras")).toBeVisible();
}
async function ultimoCodigo(page: Page) {
  const buzon = await page.context().newPage();
  await buzon.goto("/dev");
  const asunto = await mensaje(buzon, EMAIL, /es tu código/).getByRole("heading").innerText();
  await buzon.close();
  return asunto.slice(0, 6);
}

test.beforeEach(async ({ page }) => {
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
  await entrar(page);
  await ponerDescargas(page, true);
});
// «Vaciar» conserva los ajustes: se deja como estaba. La sesión del panel sigue abierta.
test.afterEach(async ({ page }) => {
  await ponerDescargas(page, false);
});

test("el artista dice quién es una vez, descarga de un toque y el productor lo ve", async ({ page }) => {
  await page.goto(`${PAGINA}/beats`);
  // Escuchar sigue sin pedir nada.
  await page.getByRole("button", { name: "Escuchar Tarde" }).click();
  await expect(page.getByRole("button", { name: "Pausar Tarde" })).toBeVisible();
  await expect(dialogo(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Descargar Noche Trap" }).click();
  await expect(dialogo(page).getByText("Para publicarlo, háblalo antes con")).toBeVisible();
  // Sin aceptar las condiciones no se manda el código.
  await dialogo(page).getByLabel("Nombre").fill("Ana");
  await dialogo(page).getByRole("button", { name: "Recibir código por email" }).click();
  await expect(dialogo(page).getByLabel("Código de 6 cifras")).toHaveCount(0);
  await rellenar(page);

  const codigo = await ultimoCodigo(page);
  await dialogo(page).getByLabel("Código de 6 cifras").fill(codigo === "000000" ? "000001" : "000000");
  await dialogo(page).getByRole("button", { name: "Descargar", exact: true }).click();
  await expect(dialogo(page).getByText("El código no es correcto")).toBeVisible();

  await dialogo(page).getByLabel("Código de 6 cifras").fill(codigo);
  const primera = page.waitForEvent("download");
  await dialogo(page).getByRole("button", { name: "Descargar", exact: true }).click();
  expect((await primera).suggestedFilename()).toBe("Noche Trap - 140 BPM - Am.mp3");
  await expect(dialogo(page)).toHaveCount(0);
  await expect(page.getByText("Descargas como @ana.beats")).toBeVisible();
  // La página sigue donde estaba, con lo que sonaba.
  await expect(page).toHaveURL(new RegExp(`${PAGINA}/beats$`));
  await expect(page.getByRole("region", { name: "Reproductor" })).toBeVisible();

  // Las siguientes, también al volver otro día, son de un toque.
  await page.reload();
  const segunda = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar Tarde" }).click();
  expect((await segunda).suggestedFilename()).toBe("Tarde.mp3");
  await expect(dialogo(page)).toHaveCount(0);

  // Sin cobertura lo dice, y la página sigue ahí.
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "Descargar Mañana Dancehall" }).click();
  await expect(dialogo(page).getByText("Revisa tu conexión")).toBeVisible();
  await page.context().setOffline(false);
  await dialogo(page).getByRole("button", { name: "Cerrar" }).click();
  await expect(page.getByRole("button", { name: "Escuchar Tarde" })).toBeVisible();

  // Otra persona con el mismo móvil.
  await page.getByRole("button", { name: "No soy yo" }).click();
  await expect(page.getByText("Descargas como")).toHaveCount(0);
  await page.getByRole("button", { name: "Descargar Tarde" }).click();
  await expect(dialogo(page).getByLabel("Nombre")).toBeVisible();
  await dialogo(page).getByRole("button", { name: "Cerrar" }).click();
  await expect(dialogo(page)).toHaveCount(0);

  // El productor, en su panel.
  await page.goto("/panel");
  await page.getByRole("link", { name: "Descargas" }).click();
  await titulo(page, "Descargas de tus beats");
  const filas = page.getByRole("main").getByRole("listitem");
  await expect(filas).toHaveCount(2);
  await expect(filas.first()).toContainText("Tarde");
  await expect(filas.last()).toContainText("Noche Trap");
  await expect(filas.last()).toContainText(EMAIL);
  await expect(filas.last().getByRole("link", { name: "@ana.beats" })).toHaveAttribute("href", "https://ig.me/m/ana.beats");

  // Y un solo email al día.
  await adelantar(page, "1 día");
  await expect(mensaje(page, PRODUCTOR, /2 descargas nuevas/)).toContainText("Ana (@ana.beats): Noche Trap, Tarde");
  await expect(page.getByRole("heading", { name: /descargas? nuevas?/ })).toHaveCount(1);
});

test("apagadas, no hay botón", async ({ page }) => {
  await page.goto(`${PAGINA}/privacidad`);
  await expect(page.getByText("Si descargas beats, guarda")).toBeVisible();
  await ponerDescargas(page, false);
  await page.goto(`${PAGINA}/beats`);
  await expect(page.getByRole("button", { name: "Escuchar Tarde" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Descargar/ })).toHaveCount(0);
  await page.goto("/panel/descargas");
  await expect(page.getByText("Ahora nadie puede descargarlos")).toBeVisible();
});

test("dentro de Instagram avisa de salir antes de pedir ningún dato", async ({ browser }) => {
  const contexto = await browser.newContext({
    viewport: { width: 375, height: 812 },
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 380.0.0.0",
  });
  const page = await contexto.newPage();
  await page.goto(`${PAGINA}/beats`);
  await page.getByRole("button", { name: "Descargar Tarde" }).click();
  await expect(dialogo(page).getByText("Abre esta página en Safari o Chrome")).toBeVisible();
  await expect(dialogo(page).getByRole("textbox")).toHaveCount(0);
  await contexto.close();
});

test("la lista con descargas, el formulario y el panel caben en cualquier pantalla", async ({ page }) => {
  for (const width of [320, 375, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`${PAGINA}/beats`);
    await noSeSale(page, `lista ${width}`);
    await page.getByRole("button", { name: "Descargar Noche Trap" }).click();
    await expect(dialogo(page).getByRole("button", { name: "Recibir código por email" })).toBeVisible();
    await noSeSale(page, `formulario ${width}`);
    await page.keyboard.press("Escape");
    await expect(dialogo(page)).toHaveCount(0);
    await page.goto("/panel/descargas");
    await noSeSale(page, `panel ${width}`);
  }
});
