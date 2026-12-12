import { expect, test, type Page } from "@playwright/test";

const PRODUCTOR = "productor@ejemplo.test";

test.beforeEach(async ({ page }) => {
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
});

async function pulsarEnDev(page: Page, boton: string, resultado: string) {
  await page.goto("/dev");
  await page.getByRole("button", { name: boton, exact: true }).click();
  await expect(page.getByText(resultado)).toBeVisible({ timeout: 90_000 });
}
const adelantar = (page: Page, texto: "1 hora" | "12 horas" | "1 día" | "3 días") =>
  pulsarEnDev(page, `Adelantar ${texto}`, texto === "1 hora" ? "Ha pasado una hora" : "Han pasado");

const mensaje = (page: Page, para: string, asunto: RegExp) =>
  page.locator(`article[data-para="${para}"]`).filter({ has: page.getByRole("heading", { name: asunto }) }).first();

/** Abre el botón de un email, como haría la persona. */
async function abrirEmail(page: Page, para: string, asunto: RegExp, boton: string) {
  await page.goto("/dev");
  const enlace = mensaje(page, para, asunto).getByRole("link", { name: boton });
  await page.goto((await enlace.getAttribute("href"))!);
}

/** Pide la sesión a partir del día `saltar` de los que tienen hueco. */
async function pedir(page: Page, nombre: string, saltar = 8) {
  const email = `${nombre.toLowerCase()}@cliente.test`;
  await page.goto("/");
  const libres = page.getByRole("group", { name: "Qué día" }).locator("button:enabled");
  await libres.nth(saltar).click();
  await page.getByRole("group", { name: "A qué hora empiezas" }).getByRole("button", { name: "16:00" }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await rellenar(page, nombre, email);
  await codigo(page, email);
  return email;
}
async function rellenar(page: Page, nombre: string, email: string) {
  await page.getByLabel("Nombre").fill(nombre);
  await page.getByLabel(/Usuario de Instagram/).fill(`@${nombre.toLowerCase()}`);
  await page.getByLabel(/^Email/).fill(email);
  await page.getByLabel("Qué quieres hacer").fill("Grabar dos temas");
  await page.getByRole("checkbox").check();
}
async function codigo(page: Page, email: string) {
  await page.getByRole("button", { name: "Recibir código por email" }).click();
  await expect(page.getByLabel("Código de 6 cifras")).toBeVisible();
  const buzon = await page.context().newPage();
  await buzon.goto("/dev");
  const asunto = await mensaje(buzon, email, /es tu código/).getByRole("heading").innerText();
  await buzon.close();
  await page.getByLabel("Código de 6 cifras").fill(asunto.slice(0, 6));
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
}

async function entrar(page: Page) {
  await page.goto("/panel");
  await page.getByLabel("Email del estudio").fill(PRODUCTOR);
  await page.getByRole("button", { name: "Recibir enlace" }).click();
  await expect(page.getByText("te llegará un enlace")).toBeVisible();
  await abrirEmail(page, PRODUCTOR, /enlace para entrar/, "Entrar");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/panel$/);
}
const titulo = (page: Page, t: string | RegExp) => expect(page.getByRole("heading", { level: 1, name: t })).toBeVisible();

test("1. confirmación directa, recordatorio y sesión realizada", async ({ page }) => {
  const email = await pedir(page, "Ana");
  await titulo(page, "Solicitud enviada");
  await entrar(page);
  await titulo(page, "Una solicitud espera tu respuesta");
  await page.getByRole("link", { name: /Ana/ }).click();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.getByText("Sesión confirmada.")).toBeVisible();
  for (let i = 0; i < 3; i++) await adelantar(page, "3 días");
  await abrirEmail(page, email, /Sigue en pie/, "Responder");
  await page.getByRole("button", { name: "Asistiré" }).click();
  await expect(page.getByText("Has confirmado que vienes")).toBeVisible();
  await adelantar(page, "3 días");
  await page.goto("/panel");
  await expect(page.getByText("Realizada")).toBeVisible();
});

test("2. señal pagada, con aviso del cliente", async ({ page }) => {
  const email = await pedir(page, "Bea");
  await titulo(page, "Solicitud enviada");
  await entrar(page);
  await page.getByRole("link", { name: /Bea/ }).click();
  await page.getByText("Pedir señal").first().click();
  await expect(page.getByLabel("Importe en euros")).toHaveValue("21"); // 30 % de 70 €
  await page.getByRole("button", { name: "Pedir señal" }).click();
  await expect(page.getByText("Le has pedido una señal de 21 €")).toBeVisible();
  await abrirEmail(page, email, /Falta la señal/, "Ya he pagado");
  await titulo(page, "Falta la señal"); // Abrir el enlace no cambia nada.
  await page.getByRole("button", { name: "Ya he pagado" }).click();
  await titulo(page, "Pago por comprobar");
  await adelantar(page, "3 días"); // Ya no caduca por falta de pago.
  await abrirEmail(page, PRODUCTOR, /dice que ha pagado/, "Ver y responder");
  await page.getByRole("button", { name: "Señal recibida" }).click();
  await expect(page.getByText("Señal de 21 € recibida")).toBeVisible();
});

test("3. señal vencida y recuperada", async ({ page }) => {
  const email = await pedir(page, "Carla");
  await titulo(page, "Solicitud enviada");
  await entrar(page);
  await page.getByRole("link", { name: /Carla/ }).click();
  await page.getByText("Pedir señal").first().click();
  await page.getByRole("button", { name: "Pedir señal" }).click();
  await expect(page.getByText("Le has pedido")).toBeVisible();
  await adelantar(page, "1 día");
  await expect(mensaje(page, email, /ha caducado/)).toContainText("La señal no llegó dentro del plazo");
  await abrirEmail(page, PRODUCTOR, /Ha caducado/, "Ver y responder");
  await page.getByText("Recuperar la reserva").click();
  await page.getByRole("button", { name: "Recuperar y confirmar" }).click();
  await expect(page.getByText("Sesión confirmada.")).toBeVisible();
});

test("4. el productor no responde", async ({ page }) => {
  const email = await pedir(page, "Dora");
  await titulo(page, "Solicitud enviada");
  await adelantar(page, "12 horas");
  await expect(mensaje(page, PRODUCTOR, /sigue esperando tu respuesta/)).toBeVisible();
  await adelantar(page, "12 horas");
  await abrirEmail(page, email, /ha caducado/, "Ver otros huecos");
  await titulo(page, /Pide hora/);
});

test("5. dos clientes quieren el mismo hueco", async ({ page, context }) => {
  // Eva llega hasta el código, pero Fina se adelanta.
  await page.goto("/");
  await page.getByRole("group", { name: "Qué día" }).locator("button:enabled").nth(8).click();
  await page.getByRole("group", { name: "A qué hora empiezas" }).getByRole("button", { name: "16:00" }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await rellenar(page, "Eva", "eva@cliente.test");
  const otra = await context.newPage();
  await pedir(otra, "Fina");
  await titulo(otra, "Solicitud enviada");
  await codigo(page, "eva@cliente.test");
  await expect(page.getByText("Ese hueco acaba de ocuparse")).toBeVisible();
  await expect(page.getByRole("button", { name: "16:00" })).toHaveCount(0);
  await page.getByRole("group", { name: "A qué hora empiezas" }).getByRole("button", { name: "12:00" }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByLabel("Nombre")).toHaveValue("Eva"); // No pierde lo escrito.
  await codigo(page, "eva@cliente.test");
  await titulo(page, "Solicitud enviada");
});

test("6. otra hora, aceptada y rechazada", async ({ page }) => {
  for (const [nombre, boton, final] of [
    ["Gala", "Aceptar esta hora", "Sesión confirmada"],
    ["Hebe", "No puedo a esa hora", "Has cancelado"],
  ] as const) {
    await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
    const email = await pedir(page, nombre);
    await titulo(page, "Solicitud enviada");
    await entrar(page);
    await page.getByRole("link", { name: new RegExp(nombre) }).click();
    await page.getByText("Proponer otra hora").click();
    await page.getByLabel("Empieza a las").fill("12:00");
    await page.getByRole("button", { name: "Proponer esta hora" }).click();
    await expect(page.getByText("Has propuesto esta hora")).toBeVisible();
    await abrirEmail(page, email, /te propone otra hora/, "Ver la propuesta");
    await expect(page.getByText("de 12:00 a 14:00")).toBeVisible();
    await page.getByRole("button", { name: boton }).click();
    await titulo(page, final);
  }
});

test("7. cancelación tardía: el cliente sabe antes que pierde la señal", async ({ page }) => {
  const email = await pedir(page, "Iris", 2);
  await titulo(page, "Solicitud enviada");
  await entrar(page);
  await page.getByRole("link", { name: /Iris/ }).click();
  await page.getByText("Pedir señal").first().click();
  await page.getByRole("button", { name: "Pedir señal" }).click();
  await page.getByRole("button", { name: "Señal recibida" }).click();
  await expect(page.getByText("Señal de 21 € recibida")).toBeVisible();
  // Avanza hasta quedar a menos de 48 horas.
  for (let i = 0; i < 8; i++) {
    await abrirEmail(page, email, /Sesión confirmada/, "Gestionar mi reserva");
    if (await page.getByText(/puede quedarse la señal/).count()) break;
    await adelantar(page, "12 horas");
  }
  await page.getByText("No puedo ir").click();
  await expect(page.getByText(/el estudio puede quedarse la señal de 21 €/)).toBeVisible();
  await page.getByRole("button", { name: "Cancelar la sesión" }).click();
  await titulo(page, "Has cancelado");
  await page.goto("/dev");
  await expect(mensaje(page, PRODUCTOR, /Cancelada la sesión de Iris/)).toContainText("Puedes quedarte la señal");
});

test("seguridad: sin sesión no hay panel, y un enlace manipulado no abre nada", async ({ page, browser }) => {
  const email = await pedir(page, "Julia");
  await titulo(page, "Solicitud enviada");
  const direccion = page.url();
  await page.goto("/dev");
  const ficha = (await mensaje(page, PRODUCTOR, /Julia pide sesión/).getByRole("link").getAttribute("href"))!;
  expect(email).toContain("julia");
  const limpio = await browser.newContext();
  const extrano = await limpio.newPage();
  for (const ruta of ["/panel", "/panel/ajustes", new URL(ficha).pathname]) {
    await extrano.goto(new URL(ruta, direccion).toString());
    await expect(extrano).toHaveURL(/\/panel\/entrar/);
  }
  expect((await extrano.goto(direccion.slice(0, -2) + "xx"))!.status()).toBe(404);
  await limpio.close();
});

test("seguridad: una acción del panel sin sesión se rechaza", async ({ page, context }) => {
  await pedir(page, "Katia");
  await titulo(page, "Solicitud enviada");
  await entrar(page);
  await page.getByRole("link", { name: /Katia/ }).click();
  await expect(page.getByRole("button", { name: "Confirmar", exact: true })).toBeVisible();
  await context.clearCookies(); // La página sigue abierta, pero ya no hay sesión.
  const ficha = page.url();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.getByText("Tu sesión ha terminado").or(page.getByText("Entra en tu panel"))).toBeVisible();
  await entrar(page);
  await page.goto(ficha);
  await expect(page.getByText("Responde antes del")).toBeVisible(); // No se confirmó.
});

test("el calendario manda: evento encima, evento borrado y desconexión", async ({ page }) => {
  await pedir(page, "Lara");
  await titulo(page, "Solicitud enviada");
  await page.goto("/dev");
  await page.getByRole("listitem").filter({ hasText: "Lara" }).getByRole("button", { name: "Borrar" }).click();
  await expect(mensaje(page, PRODUCTOR, /Has cambiado en el calendario/)).toBeVisible();
  await entrar(page);
  await page.getByRole("link", { name: /Lara/ }).click();
  await page.getByRole("button", { name: "Devolverlo a su sitio" }).click();
  await expect(page.getByText("Has borrado este evento")).toHaveCount(0);
  await pulsarEnDev(page, "Simular una desconexión", "Calendario desconectado");
  await page.goto("/");
  await expect(page.getByText("Ahora mismo no se pueden pedir sesiones")).toBeVisible();
  await pulsarEnDev(page, "Volver a conectar", "Calendario conectado");
});

test("ajustes: un error no borra lo escrito y los cambios llegan al cliente", async ({ page }) => {
  await entrar(page);
  await page.goto("/panel/ajustes");
  const recordatorio = page.getByLabel("Enviar el recordatorio");
  await recordatorio.fill("24");
  await page.getByRole("button", { name: "Guardar horario y plazos" }).click();
  await expect(page.getByText("El recordatorio debe salir antes")).toBeVisible();
  await expect(recordatorio).toHaveValue("24");
  await recordatorio.fill("72");
  await page.getByLabel("Duración mínima").fill("3");
  await page.getByRole("button", { name: "Guardar horario y plazos" }).click();
  await expect(page.getByText("Guardado.")).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("3 h", { exact: true })).toBeVisible();
  await page.goto("/panel/ajustes");
  await page.getByLabel("Duración mínima").fill("2");
  await page.getByRole("button", { name: "Guardar horario y plazos" }).click();
  await expect(page.getByText("Guardado.")).toBeVisible();
});
