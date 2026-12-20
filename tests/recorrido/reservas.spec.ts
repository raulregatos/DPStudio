import { expect, test } from "@playwright/test";
import { desplegar, elegirDia, elegirHora, elegirSesion, enLista, PRODUCTOR, abrirEmail, adelantar, codigo, entrar, mensaje, pedir, pulsarEnDev, rellenar, titulo, PAGINA } from "./ayudas";

test.beforeEach(async ({ page }) => {
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
});

test("1. confirmación directa, recordatorio y sesión realizada", async ({ page }) => {
  const email = await pedir(page, "Ana");
  await titulo(page, "Solicitud enviada");
  await entrar(page);
  await titulo(page, "Una solicitud espera tu respuesta");
  await page.getByRole("button", { name: "Aceptar", exact: true }).click();
  await expect(page.getByText("Aceptada: @ana")).toBeVisible();
  await titulo(page, "Nada por responder");
  await desplegar(page, "Ana");
  await expect(page.getByText("Sesión confirmada.")).toBeVisible();
  for (let i = 0; i < 3; i++) await adelantar(page, "3 días");
  await abrirEmail(page, email, /Sigue en pie/, "Responder");
  await page.getByRole("button", { name: "Asistiré" }).click();
  await expect(page.getByText("Has confirmado que vienes")).toBeVisible();
  await adelantar(page, "3 días");
  await page.goto("/panel");
  await page.getByText("Últimos 30 días").click();
  await expect(enLista(page, "Ana")).toContainText("Realizada");
});

test("2. señal pagada, con aviso del cliente", async ({ page }) => {
  const email = await pedir(page, "Bea");
  await titulo(page, "Solicitud enviada");
  await entrar(page);
  await desplegar(page, "Bea");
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
  await desplegar(page, "Carla");
  await page.getByText("Pedir señal").first().click();
  await page.getByRole("button", { name: "Pedir señal" }).click();
  await expect(page.getByText("Le has pedido")).toBeVisible();
  await adelantar(page, "1 día");
  await expect(mensaje(page, email, /ha caducado/)).toContainText("La señal no llegó dentro del plazo");
  await page.goto("/panel"); // Sin email: la encuentra en su lista.
  await page.getByText("Últimos 30 días").click();
  await expect(enLista(page, "Carla")).toContainText("Caducada");
  await desplegar(page, "Carla");
  await page.getByText("Recuperar la reserva").click();
  await page.getByRole("button", { name: "Recuperar y confirmar" }).click();
  await expect(page.getByText("Sesión confirmada.")).toBeVisible();
});

test("4. el productor no responde", async ({ page }) => {
  const email = await pedir(page, "Dora");
  await titulo(page, "Solicitud enviada");
  await adelantar(page, "1 día");
  await abrirEmail(page, email, /ha caducado/, "Ver otros huecos");
  await titulo(page, "MANTOTHEPLUGG");
});

test("5. dos clientes quieren el mismo hueco", async ({ page, context }) => {
  // Eva llega hasta el código, pero Fina se adelanta.
  await page.goto(PAGINA);
  await elegirSesion(page);
  await elegirDia(page);
  await elegirHora(page, "16:00");
  await page.getByRole("button", { name: "Continuar" }).click();
  await rellenar(page, "Eva", "eva@cliente.test");
  const otra = await context.newPage();
  await pedir(otra, "Fina");
  await titulo(otra, "Solicitud enviada");
  await codigo(page, "eva@cliente.test");
  await expect(page.getByText("Ese hueco acaba de ocuparse")).toBeVisible();
  await expect(page.getByLabel("Hora", { exact: true })).toHaveText("Elige hora");
  await elegirHora(page, "12:00");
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
    await desplegar(page, nombre);
    await page.getByText("Proponer otra hora").click();
    await page.getByLabel("Empieza a las").fill("12:00");
    await page.getByRole("button", { name: "Proponer esta hora" }).click();
    await expect(page.getByText("Has propuesto esta hora")).toBeVisible();
    await abrirEmail(page, email, /te propone otra hora/, "Ver la propuesta");
    await expect(page.getByText("12:00 a 14:00")).toBeVisible();
    await page.getByRole("button", { name: boton }).click();
    await titulo(page, final);
  }
});

test("7. fuera de plazo el cliente no cancela, y el productor lo hace a petición suya", async ({ page }) => {
  const email = await pedir(page, "Iris", 2);
  await titulo(page, "Solicitud enviada");
  await entrar(page);
  await desplegar(page, "Iris");
  await page.getByText("Pedir señal").first().click();
  await page.getByRole("button", { name: "Pedir señal" }).click();
  await page.getByRole("button", { name: "Señal recibida" }).click();
  await expect(page.getByText("Señal de 21 € recibida")).toBeVisible();
  // Avanza hasta quedar a menos de 48 horas.
  for (let i = 0; i < 8; i++) {
    await abrirEmail(page, email, /Sesión confirmada/, "Gestionar mi reserva");
    if (await page.getByText(/ya no se puede cancelar desde la web/).count()) break;
    await expect(page.getByText("No puedo ir")).toBeVisible();
    await adelantar(page, "12 horas");
  }
  await expect(page.getByText("la señal no se devuelve")).toBeVisible();
  await expect(page.getByText("No puedo ir")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /por Instagram/ })).toBeVisible();

  await page.goto("/panel");
  await desplegar(page, "Iris");
  await page.locator("summary", { hasText: /^Cancelar/ }).click();
  await page.getByLabel(/Me lo ha pedido el cliente fuera de plazo/).check();
  await page.getByRole("button", { name: "Cancelar la reserva" }).click();
  await page.getByText("Últimos 30 días").click();
  await expect(enLista(page, "Iris")).toContainText("Cancelada");
  await expect(enLista(page, "Iris")).toContainText("Puedes quedarte la señal de 21 €");
});

test("8. con poca antelación se avisa antes de pedir", async ({ page }) => {
  const antelacion = async (cual: string) => {
    await page.goto("/panel/ajustes");
    await page.getByLabel(/^Pueden pedirte hora hasta/).selectOption(cual);
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Guardado.")).toBeVisible();
  };
  await entrar(page);
  await antelacion("2 horas antes");
  await page.goto(PAGINA);
  await elegirSesion(page);
  await page.getByRole("button", { name: /Próximo hueco libre/ }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("ya no podrás cancelarla desde la web")).toBeVisible();
  await rellenar(page, "Petra", "petra@cliente.test");
  await codigo(page, "petra@cliente.test");
  await titulo(page, "Solicitud enviada");
  await expect(page.getByText("Cancelar la solicitud").first()).toBeVisible(); // Sin confirmar, puede retirarla.
  const suya = page.url();
  await page.goto("/panel");
  await page.getByRole("button", { name: "Aceptar", exact: true }).click();
  await expect(page.getByText("Aceptada: @petra")).toBeVisible();
  await page.goto(suya);
  await titulo(page, "Sesión confirmada");
  await expect(page.getByText(/ya no se puede cancelar desde la web/)).toBeVisible();
  await expect(page.getByText("No puedo ir")).toHaveCount(0);
  await antelacion("1 día antes");
  // Con tiempo de sobra no se dice nada.
  await page.goto(PAGINA);
  await elegirSesion(page);
  await elegirDia(page, 8);
  await elegirHora(page, "16:00");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByLabel("Nombre")).toBeVisible();
  await expect(page.getByText("ya no podrás cancelarla")).toHaveCount(0);
});

test("el botón atrás vuelve al paso anterior sin perder nada", async ({ page }) => {
  await page.goto(PAGINA);
  await page.getByRole("main").getByRole("link", { name: "Reservar" }).click(); // Deja una entrada propia en el historial.
  await elegirSesion(page);
  await elegirDia(page, 2);
  await elegirHora(page, "16:00");
  const hora = page.getByLabel("Hora", { exact: true });
  await page.getByRole("button", { name: "Continuar" }).click();
  await rellenar(page, "Nora", "nora@cliente.test");
  await page.getByRole("button", { name: "Recibir código por email" }).click();
  await expect(page.getByLabel("Código de 6 cifras")).toBeVisible();

  await page.goBack();
  await expect(page.getByLabel("Nombre")).toHaveValue("Nora");
  await expect(page.getByLabel(/^Email/)).toHaveValue("nora@cliente.test");
  await page.goBack();
  await expect(hora).toHaveText("16:00 a 18:00");

  // Los enlaces de la página hacen lo mismo, y después se puede terminar.
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByLabel("Nombre")).toHaveValue("Nora");
  await page.getByRole("banner").getByRole("link", { name: "Reservar" }).click();
  await expect(hora).toHaveText("16:00 a 18:00");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Cambiar el hueco" }).click();
  await expect(hora).toHaveText("16:00 a 18:00");
  await page.getByRole("button", { name: "Continuar" }).click();
  await codigo(page, "nora@cliente.test");
  await titulo(page, "Solicitud enviada");
});

test("responder desde el email, sin entrar en el panel", async ({ page, browser }) => {
  const email = await pedir(page, "Nora");
  await titulo(page, "Solicitud enviada");
  const delCliente = new URL(page.url());
  await page.goto("/dev");
  const enlace = (await mensaje(page, PRODUCTOR, /Nora pide sesión/).getByRole("link").getAttribute("href"))!;
  const limpio = await browser.newContext(); // Un móvil en el que nunca ha entrado.
  const movil = await limpio.newPage();

  // El enlace del cliente no sirve para confirmarse a sí mismo.
  expect((await movil.goto(delCliente.href.replace("/r/", "/responder/")))!.status()).toBe(404);

  await movil.goto(enlace);
  await movil.reload(); // Abrirlo no cambia nada.
  await expect(movil.getByText("Responde antes del")).toBeVisible();
  await expect(movil.getByRole("link", { name: "@nora" })).toBeVisible();
  await movil.getByRole("button", { name: "Aceptar", exact: true }).click();
  await expect(movil.getByText("Sesión confirmada.")).toBeVisible();
  // Ya resuelta, no enseña los datos del cliente ni deja cancelar.
  await expect(movil.getByRole("link", { name: "@nora" })).toHaveCount(0);
  await expect(movil.getByText("Cancelar")).toHaveCount(0);
  await movil.getByRole("link", { name: "Abrir en el panel" }).click();
  await expect(movil).toHaveURL(/\/panel\/entrar/);
  await limpio.close();
  await page.goto("/dev");
  await expect(mensaje(page, email, /Sesión confirmada/)).toBeVisible();
});

test("seguridad: sin sesión no hay panel, y un enlace manipulado no abre nada", async ({ page, browser }) => {
  const email = await pedir(page, "Julia");
  await titulo(page, "Solicitud enviada");
  const direccion = page.url();
  await page.goto("/dev");
  const ficha = `/panel/reservas/${new URL(direccion).pathname.split("/")[2].split(".")[0]}`;
  expect(email).toContain("julia");
  const limpio = await browser.newContext();
  const extrano = await limpio.newPage();
  for (const ruta of ["/panel", "/panel/ajustes", ficha]) {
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
  await desplegar(page, "Katia");
  await expect(page.getByRole("button", { name: "Aceptar", exact: true })).toBeVisible();
  await context.clearCookies(); // La página sigue abierta, pero ya no hay sesión.
  await page.getByRole("button", { name: "Aceptar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Entra en tu panel" })).toBeVisible();
  await entrar(page);
  await titulo(page, "Una solicitud espera tu respuesta"); // No se confirmó.
});

test("el calendario manda: evento encima, evento borrado y desconexión", async ({ page }) => {
  await pedir(page, "Lara");
  await titulo(page, "Solicitud enviada");
  await page.goto("/dev");
  await page.getByRole("listitem").filter({ hasText: "Lara" }).getByRole("button", { name: "Borrar" }).click();
  await entrar(page);
  await desplegar(page, "Lara");
  await page.getByRole("button", { name: "Devolverlo a su sitio" }).click();
  await expect(page.getByText("Has borrado este evento")).toHaveCount(0);
  await pulsarEnDev(page, "Simular una desconexión", "Calendario desconectado");
  await page.goto(PAGINA);
  await expect(page.getByText("Ahora mismo no se pueden pedir sesiones")).toBeVisible();
  await pulsarEnDev(page, "Volver a conectar", "Calendario conectado");
});
