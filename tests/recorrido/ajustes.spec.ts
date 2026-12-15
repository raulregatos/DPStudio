import { expect, test, type Page } from "@playwright/test";
import { entrar, mensaje, pulsarEnDev, PRODUCTOR, PAGINA } from "./ayudas";

const guardar = async (page: Page) => {
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Guardado.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
};

test.beforeEach(async ({ page }) => {
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
  await entrar(page);
  await page.goto("/panel/ajustes");
});

test("un error no borra lo escrito, y los cambios llegan al cliente", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0); // Sin cambios, no estorba.
  await page.getByLabel(/^Dirección/).fill("Calle Nueva, 7");
  await page.getByLabel("Instagram", { exact: true }).fill("no vale esto");
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toBeInViewport();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Escribe tu usuario de Instagram")).toBeVisible();
  await expect(page.getByLabel(/^Dirección/)).toHaveValue("Calle Nueva, 7");
  await page.getByLabel("Instagram", { exact: true }).fill("@tu_estudio");
  await page.getByLabel("Sesión mínima").selectOption("3 horas");
  await page.getByRole("button", { name: "Añadir otra sesión" }).click();
  await page.getByLabel("Nombre de la sesión").last().fill("Mezcla");
  await page.getByLabel("Enlace en la portada").fill("Mis beats");
  await page.getByLabel("Adónde lleva").fill("ejemplo.com/beats");
  await guardar(page);

  await page.goto(PAGINA);
  await expect(page.getByText("3 horas", { exact: true })).toBeVisible();
  await expect(page.getByText("Mezcla", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Mis beats" })).toHaveAttribute("href", "https://ejemplo.com/beats");

  // Se deja todo como estaba.
  await page.goto("/panel/ajustes");
  await page.getByRole("button", { name: "Quitar Mezcla" }).click();
  await page.getByLabel("Sesión mínima").selectOption("2 horas");
  await page.getByLabel("Enlace en la portada").fill("");
  await page.getByLabel("Adónde lleva").fill("");
  await guardar(page);
  await page.reload();
  await expect(page.getByLabel("Nombre de la sesión")).toHaveCount(2);
});

test("a medio configurar nadie puede pedir hora, y los ajustes dicen qué falta", async ({ page }) => {
  await expect(page.getByText("Puesta en marcha")).toHaveCount(0);
  await page.getByLabel(/^Dirección/).fill("");
  for (const dia of ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"]) await page.getByLabel(dia, { exact: true }).press("Space");
  await guardar(page);
  await expect(page.getByText("Faltan 2 cosas")).toBeVisible();
  await page.goto(PAGINA);
  await expect(page.getByText("Ahora mismo no se pueden pedir sesiones")).toBeVisible();
  await page.goto("/panel");
  await expect(page.getByText("falta terminar la puesta en marcha")).toBeVisible();

  await page.getByRole("link", { name: "Ir a Ajustes" }).click();
  await page.getByRole("link", { name: "Marca los días que abres" }).click();
  for (const dia of ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"]) await page.getByLabel(dia, { exact: true }).press("Space");
  await page.getByLabel(/^Dirección/).fill("Calle de ejemplo, 1");
  await guardar(page);
  await expect(page.getByText("Puesta en marcha")).toHaveCount(0);
  await page.goto(PAGINA);
  await expect(page.locator(".cal-zona")).toBeVisible();
});

test("la foto se reduce al elegirla y aparece en la portada", async ({ page }) => {
  // Una foto grande, hecha aquí mismo.
  const grande = await page.evaluate(() => {
    const l = document.createElement("canvas");
    [l.width, l.height] = [4000, 2400];
    const c = l.getContext("2d")!;
    c.fillStyle = "#c33";
    c.fillRect(0, 0, 4000, 2400);
    return l.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Elegir una foto").setInputFiles({ name: "estudio.png", mimeType: "image/png", buffer: Buffer.from(grande, "base64") });
  await expect(page.getByRole("application", { name: /Encuadre/ })).toBeVisible();
  await guardar(page);
  await expect(page.getByAltText("La foto que ven tus clientes")).toBeVisible();
  await page.goto(PAGINA);
  const foto = page.locator(".portada-foto");
  await expect(foto).toHaveAttribute("alt", /^Estudio de \S/);
  // Y con ella se hace la imagen que sale al compartir el enlace.
  const compartir = await page.request.get(`${PAGINA}/opengraph-image`);
  expect(compartir.status()).toBe(200);
  expect(compartir.headers()["content-type"]).toBe("image/png");
  const conFoto = await compartir.body();
  await expect(foto).toHaveAttribute("width", "1600");
  expect(await foto.evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBe(1600);
  await page.goto("/panel/ajustes");
  await page.getByRole("button", { name: "Quitar la foto" }).click();
  await guardar(page);
  await page.goto(PAGINA);
  await expect(page.locator(".portada-foto")).toHaveCount(0);
  // Sin foto, la imagen al compartir cambia: fondo negro con el nombre.
  const sinFoto = await (await page.request.get(`${PAGINA}/opengraph-image`)).body();
  expect(sinFoto.equals(conFoto)).toBe(false);
});

test("una foto vertical se encuadra con el dedo y sale lo que se ha elegido", async ({ page }) => {
  // Arriba roja, en medio verde y abajo azul.
  const alta = await page.evaluate(() => {
    const l = document.createElement("canvas");
    [l.width, l.height] = [1500, 2400];
    const c = l.getContext("2d")!;
    ["#f00", "#0f0", "#00f"].forEach((color, i) => {
      c.fillStyle = color;
      c.fillRect(0, i * 800, 1500, 800);
    });
    return l.toDataURL("image/png").split(",")[1];
  });
  const color = () =>
    page.locator(".portada-foto").evaluate(async (i: HTMLImageElement) => {
      await i.decode();
      const l = document.createElement("canvas");
      [l.width, l.height] = [i.naturalWidth, i.naturalHeight];
      const c = l.getContext("2d")!;
      c.drawImage(i, 0, 0);
      const en = (y: number) => {
        const [r, g, b] = c.getImageData(l.width / 2, y, 1, 1).data;
        return r > 200 ? "rojo" : g > 200 ? "verde" : b > 200 ? "azul" : "otro";
      };
      return { arriba: en(5), abajo: en(l.height - 6), formato: l.width / l.height };
    });
  await page.getByLabel(/^(Elegir una|Cambiar la) foto$/).setInputFiles({ name: "alta.png", mimeType: "image/png", buffer: Buffer.from(alta, "base64") });
  const marco = page.getByRole("application", { name: /Encuadre/ });
  await marco.scrollIntoViewIfNeeded();
  const caja = (await marco.boundingBox())!;
  const [x, y] = [caja.x + caja.width / 2, caja.y + caja.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 400, { steps: 8 }); // Más allá del borde: se queda en lo más alto.
  await page.mouse.up();
  await guardar(page);
  await page.goto(PAGINA);
  const vista = await color();
  expect(vista).toMatchObject({ arriba: "rojo", abajo: "rojo" });
  expect(vista.formato).toBeCloseTo(15 / 8, 2);

  // La que ya estaba también se puede ajustar.
  await page.goto("/panel/ajustes");
  await page.getByRole("button", { name: "Ajustar la foto" }).click();
  await page.getByLabel("Acercar").fill("2");
  await guardar(page);
  await page.goto(PAGINA);
  await expect(page.locator(".portada-foto")).toHaveAttribute("width", "750");
  await page.goto("/panel/ajustes");
  await page.getByRole("button", { name: "Quitar la foto" }).click();
  await guardar(page);
});

test("el email del panel solo cambia con el código que llega al nuevo", async ({ page, context }) => {
  const cambiar = async (email: string) => {
    await page.goto("/panel/ajustes");
    await page.locator("summary", { hasText: "Cambiar el email" }).click();
    await page.getByLabel("Email nuevo").fill(email);
    await page.getByRole("button", { name: "Enviar código" }).click();
    await expect(page.getByLabel("Código que ha llegado")).toBeVisible();
    const buzon = await context.newPage();
    await buzon.goto("/dev");
    const asunto = await mensaje(buzon, email, /es tu código/).getByRole("heading").innerText();
    await buzon.close();
    await page.getByLabel("Código que ha llegado").fill(asunto.slice(0, 6));
    await page.getByRole("button", { name: "Cambiar el email" }).click();
    await expect(page.getByText("La próxima vez entra con este email")).toBeVisible();
    await expect(page.getByText(email, { exact: true })).toBeVisible();
  };
  await cambiar("otro@ejemplo.test");
  await cambiar(PRODUCTOR);
});

test("los ajustes caben en cualquier pantalla", async ({ page }) => {
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
