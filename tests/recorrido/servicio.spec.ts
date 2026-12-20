import { expect, test, type Browser, type Page } from "@playwright/test";
import { elegirDia, elegirHora, elegirSesion, enLista, PAGINA, pulsarEnDev, rellenar, codigo, titulo } from "./ayudas";

test.beforeEach(async ({ page }) => {
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
});

/** Otra persona, en su propio navegador. */
async function otra(browser: Browser) {
  return (await browser.newContext()).newPage();
}
async function conGoogle(page: Page, cuenta: string) {
  await page.getByRole("button", { name: "Continuar con Google" }).click();
  await page.getByRole("link", { name: cuenta, exact: true }).click();
}
async function comoAdmin(browser: Browser) {
  const admin = await otra(browser);
  await admin.goto("/admin");
  await conGoogle(admin, "admin@ejemplo.test");
  await expect(admin).toHaveURL(/\/admin$/);
  return admin;
}
async function invitar(admin: Page, nota: string) {
  await admin.getByLabel("Para quién es").fill(nota);
  await admin.getByRole("button", { name: "Crear invitación" }).click();
  return admin.getByRole("status").locator("p").last().innerText();
}

test("de la invitación a la primera sesión, sin tocar el estudio que ya había", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const admin = await comoAdmin(browser);
  await titulo(admin, "1 estudio");
  const enlace = await invitar(admin, "Nadia");

  const nadia = await otra(browser);
  await nadia.goto(enlace);
  await titulo(nadia, "Abre tu estudio en DPStudio");
  await conGoogle(nadia, "nuevo@gmail.test");
  await titulo(nadia, "Abre tu estudio");
  await expect(nadia.getByText("nuevo@gmail.test")).toBeVisible();
  // El nombre propone la dirección, y si está cogida lo dice sin borrar nada.
  await nadia.getByLabel("Nombre del estudio").fill("Mantotheplugg");
  await expect(nadia.getByText("/mantotheplugg")).toBeVisible();
  await nadia.getByLabel(/Acepto las/).check();
  await nadia.getByRole("button", { name: "Abrir mi estudio" }).click();
  await expect(nadia.getByText("Esa dirección ya la tiene otro estudio")).toBeVisible();
  await nadia.getByLabel("Nombre del estudio").fill("Estudio Ñandú");
  await expect(nadia.getByLabel("Dirección de tu página")).toHaveValue("estudio-nandu");
  await nadia.getByRole("button", { name: "Abrir mi estudio" }).click();

  // La puesta en marcha, hasta que deja de pedir cosas.
  await expect(nadia.getByText("Faltan 5 cosas")).toBeVisible();
  expect((await page.request.get("/estudio-nandu/huecos?minutos=120")).status()).toBe(503);
  await nadia.getByRole("button", { name: "Añadir una sesión" }).click();
  await nadia.getByLabel("Nombre de la sesión").fill("Voces");
  await nadia.getByLabel("Euros por hora").fill("50");
  for (const dia of ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"]) await nadia.getByLabel(dia, { exact: true }).press("Space");
  await nadia.getByLabel("Tu nombre").fill("Nadia");
  await nadia.getByLabel("Instagram", { exact: true }).fill("@nadia.estudio");
  await nadia.getByLabel(/^Dirección/).fill("Calle Mayor, 3");
  await nadia.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(nadia.getByText("Guardado.")).toBeVisible();
  await expect(nadia.getByText("Puesta en marcha")).toHaveCount(0);
  await expect(nadia.getByRole("link", { name: /\/estudio-nandu$/ })).toBeVisible();

  // Una clienta pide hora en el suyo.
  await page.goto("/Estudio-Nandu"); // Escrita con mayúsculas, también.
  await expect(page).toHaveURL(/\/estudio-nandu$/);
  await elegirSesion(page);
  await elegirDia(page, 3);
  await elegirHora(page, "16:00");
  await page.getByRole("button", { name: "Continuar" }).click();
  await rellenar(page, "Olga", "olga@cliente.test");
  await codigo(page, "olga@cliente.test");
  await titulo(page, "Solicitud enviada");
  await expect(page.getByRole("link", { name: "Reservar" })).toHaveAttribute("href", "/estudio-nandu#reservar");
  await nadia.goto("/panel");
  await expect(enLista(nadia, "Olga")).toContainText("Voces, 100 €");
  await nadia.getByRole("button", { name: "Aceptar", exact: true }).click();
  await expect(nadia.getByText("Aceptada: @olga")).toBeVisible();
  const reserva = (await enLista(nadia, "Olga").getAttribute("id"))!.replace("reserva-", "");

  // El otro productor no ve nada de esto, ni con la dirección exacta.
  const manto = await otra(browser);
  await manto.goto("/panel");
  await conGoogle(manto, "productor@ejemplo.test");
  await titulo(manto, "Nada por responder");
  await expect(enLista(manto, "Olga")).toHaveCount(0);
  expect((await manto.goto(`/panel/reservas/${reserva}`))!.status()).toBe(404);
  expect((await nadia.goto(`/panel/reservas/${reserva}`))!.status()).toBe(200);
  expect(await (await manto.request.get("/panel/datos")).text()).not.toContain("olga");
  expect(await (await nadia.request.get("/panel/datos")).text()).toContain("olga@cliente.test");
  // Ni puede administrar.
  expect((await manto.goto("/admin"))!.status()).toBe(404);

  // Quien administra ve que hay dos y que uno se usa, pero no quién ha pedido hora.
  await admin.goto("/admin");
  await titulo(admin, "2 estudios");
  await expect(admin.getByText(/En 30 días, 1 solicitud: 1 confirmada, 0 caducadas sin respuesta y 0 ausencias\./)).toBeVisible();
  expect(await admin.content()).not.toContain("olga");
  // Suspendido, no recibe solicitudes nuevas. La sesión de Olga sigue en pie.
  await admin.locator("section", { hasText: "Estudio Ñandú" }).getByRole("button", { name: "Suspender" }).click();
  await expect(admin.getByText("Suspendido desde el")).toBeVisible();
  expect((await page.request.get("/estudio-nandu/huecos?minutos=120")).status()).toBe(503);
  expect((await page.request.get(`${PAGINA}/huecos?minutos=120`)).status()).toBe(200);
  await page.reload();
  await titulo(page, "Sesión confirmada");
});

test("una invitación vale una vez, y sin ella no se abre nada", async ({ browser }) => {
  const admin = await comoAdmin(browser);
  const enlace = await invitar(admin, "Nadia");
  const nadia = await otra(browser);
  await nadia.goto(enlace);
  await conGoogle(nadia, "nuevo@gmail.test");
  await nadia.getByLabel("Nombre del estudio").fill("Nadia");
  await nadia.getByLabel(/Acepto las/).check();
  await nadia.getByRole("button", { name: "Abrir mi estudio" }).click();
  await expect(nadia).toHaveURL(/\/panel\/ajustes$/);

  const intruso = await otra(browser);
  await intruso.goto(enlace);
  await titulo(intruso, "Esta invitación ya no vale");
  await intruso.goto("/alta");
  await titulo(intruso, "Vuelve a abrir tu invitación");
  await intruso.goto("/panel");
  await conGoogle(intruso, "otro@gmail.test");
  await expect(intruso.getByText("hace falta una invitación")).toBeVisible();
  await intruso.getByRole("button", { name: "Continuar con Google" }).click();
  await intruso.getByRole("link", { name: "sincomprobar@gmail.test" }).click();
  await expect(intruso.getByText("no tiene el email comprobado")).toBeVisible();
  // Una vuelta que no empezó en este navegador no abre nada.
  await intruso.goto("/entrar/vuelta?code=x&state=y");
  await expect(intruso.getByText("La entrada ha caducado")).toBeVisible();

  // Cerrar el estudio lo borra todo, y la dirección deja de existir.
  await nadia.locator("summary", { hasText: "cerrar el estudio" }).click();
  await nadia.getByLabel(/Para confirmarlo/).fill("nadia");
  await nadia.getByRole("button", { name: "Cerrar el estudio y borrarlo todo" }).click();
  await expect(nadia).toHaveURL(/\/$/);
  expect((await nadia.goto("/nadia"))!.status()).toBe(404);
});

test("un estudio se traspasa a la cuenta de su dueño", async ({ browser }) => {
  const admin = await comoAdmin(browser);
  await admin.locator("summary", { hasText: "Traspasar" }).click();
  await admin.getByRole("button", { name: "Crear enlace de traspaso" }).click();
  const enlace = await admin.getByRole("status").locator("p").last().innerText();
  const manto = await otra(browser);
  await manto.goto(enlace);
  await titulo(manto, "Quédate con MANTOTHEPLUGG");
  await conGoogle(manto, "otro@gmail.test");
  await manto.getByLabel(/Acepto las/).check();
  await manto.getByRole("button", { name: "Quedarme con el estudio" }).click();
  await expect(manto).toHaveURL(/\/panel\/ajustes$/);
  await expect(manto.getByText("Recibes los avisos en otro@gmail.test")).toBeVisible();
  // Se devuelve a su cuenta, como lo esperan las demás pruebas.
  await admin.reload();
  await admin.locator("summary", { hasText: "Traspasar" }).click();
  await admin.getByRole("button", { name: "Crear enlace de traspaso" }).click();
  const vuelta = await otra(browser);
  await vuelta.goto(await admin.getByRole("status").locator("p").last().innerText());
  await conGoogle(vuelta, "productor@ejemplo.test");
  await vuelta.getByLabel(/Acepto las/).check();
  await vuelta.getByRole("button", { name: "Quedarme con el estudio" }).click();
  await expect(vuelta.getByText("Recibes los avisos en productor@ejemplo.test")).toBeVisible();
});

test("dentro de Instagram no se intenta entrar con Google: se explica cómo salir", async ({ browser, page }) => {
  const instagram = await (
    await browser.newContext({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22C152 Instagram 361.0.0.35.82" })
  ).newPage();
  const enlace = await invitar(await comoAdmin(browser), "Nadia");
  for (const ruta of [enlace, "/", "/panel/entrar"]) {
    await instagram.goto(ruta);
    await expect(instagram.getByText("Abre esta página en Safari o Chrome")).toBeVisible();
    await expect(instagram.getByRole("button", { name: "Continuar con Google" })).toHaveCount(0);
    await expect(instagram.locator(".select-all")).toHaveText(instagram.url());
  }
  // A los clientes no les afecta.
  await instagram.goto(PAGINA);
  await expect(instagram.locator(".cal-zona")).toBeVisible();
  expect(await (await page.request.get("/api/salud")).json()).toEqual({ ok: true, correos: true, tareas: true, sinFallos: true });
});

test("la portada, las condiciones y la privacidad caben en cualquier pantalla", async ({ page }) => {
  for (const ruta of ["/", "/condiciones", "/privacidad", `${PAGINA}/privacidad`, "/panel/entrar"])
    for (const width of [320, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(ruta);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${ruta} ${width}`).toBeLessThanOrEqual(width);
    }
  expect((await page.goto("/no-existe"))!.status()).toBe(404);
});
