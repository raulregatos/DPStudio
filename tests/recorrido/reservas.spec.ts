import { expect, test } from "@playwright/test";
import { elegirDia, PRODUCTOR, abrirEmail, adelantar, codigo, entrar, mensaje, pedir, pulsarEnDev, rellenar, titulo } from "./ayudas";

test.beforeEach(async ({ page }) => {
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
});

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
  await abrirEmail(page, PRODUCTOR, /Ha caducado/, "Ver la reserva");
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
  await elegirDia(page);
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
  await expect(page.getByText("el estudio puede quedarse la señal de 21 €")).toBeVisible();
  await page.getByRole("button", { name: "Cancelar la sesión" }).click();
  await titulo(page, "Has cancelado");
  await page.goto("/dev");
  await expect(mensaje(page, PRODUCTOR, /Cancelada la sesión de Iris/)).toContainText("Puedes quedarte la señal");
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
  await movil.getByRole("button", { name: "Confirmar", exact: true }).click();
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
  await page.getByRole("link", { name: /Katia/ }).click();
  await expect(page.getByRole("button", { name: "Confirmar", exact: true })).toBeVisible();
  await context.clearCookies(); // La página sigue abierta, pero ya no hay sesión.
  const ficha = page.url();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Entra en tu panel" })).toBeVisible();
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

test("el selector de días avisa de los completos, pasa de página y no conserva una hora que ya no cabe", async ({ page }) => {
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
  await page.goto("/dev");
  const dia = new Date(`${await page.getByLabel("Día").inputValue()}T12:00:00Z`);
  do dia.setUTCDate(dia.getUTCDate() + 1);
  while (dia.getUTCDay() === 0); // Los domingos cierra.
  await page.getByLabel("Día").fill(dia.toISOString().slice(0, 10));
  await page.getByLabel("Hora", { exact: true }).fill("11:00");
  await page.getByLabel("Horas", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Apuntar evento" }).click();
  await expect(page.getByText("Dentista", { exact: true })).toBeVisible();

  await page.goto("/");
  const dias = page.getByRole("group", { name: "Qué día" });
  const horas = page.getByRole("group", { name: "A qué hora empiezas" });
  const completo = dias.getByRole("button", { name: /sin hueco/ });
  await expect(completo).toHaveCount(1);
  await expect(completo).toBeDisabled();
  await expect(dias.getByRole("button")).toHaveCount(6);

  // Con el teclado, en otra página.
  const primera = await dias.getByRole("button").first().getAttribute("aria-label");
  await page.getByRole("button", { name: "Días siguientes" }).press("Enter");
  await expect(dias.getByRole("button").first()).not.toHaveAttribute("aria-label", primera!);
  await dias.getByRole("button").nth(2).press("Enter");
  await expect(dias.getByRole("button").nth(2)).toHaveAttribute("aria-pressed", "true");
  await horas.getByRole("button", { name: "19:00" }).press("Enter");
  await expect(page.getByText("de 19:00 a 21:00")).toBeVisible();

  // Tres horas desde las 19:00 pasan del cierre: sigue el día, pero no la hora.
  await page.getByRole("button", { name: "Una hora más" }).click();
  await expect(horas.getByRole("button", { name: "19:00" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continuar" })).toBeDisabled();
  await expect(dias.locator('[aria-pressed="true"]')).toHaveCount(1);
});
