import { expect, type Page } from "@playwright/test";

export const PRODUCTOR = "productor@ejemplo.test";
/** La página del estudio de ejemplo. */
export const PAGINA = "/mantotheplugg";

export async function pulsarEnDev(page: Page, boton: string, resultado: string) {
  await page.goto("/dev");
  await page.getByRole("button", { name: boton, exact: true }).click();
  await expect(page.getByText(resultado)).toBeVisible({ timeout: 90_000 });
}
export const adelantar = (page: Page, texto: "1 hora" | "12 horas" | "1 día" | "3 días") =>
  pulsarEnDev(page, `Adelantar ${texto}`, texto === "1 hora" ? "Ha pasado una hora" : "Han pasado");

export const mensaje = (page: Page, para: string, asunto: RegExp) =>
  page.locator(`article[data-para="${para}"]`).filter({ has: page.getByRole("heading", { name: asunto }) }).first();

/** Abre el botón de un email, como haría la persona. */
export async function abrirEmail(page: Page, para: string, asunto: RegExp, boton: string) {
  await page.goto("/dev");
  const enlace = mensaje(page, para, asunto).getByRole("link", { name: boton });
  await page.goto((await enlace.getAttribute("href"))!);
}

/** Las fechas que enseña el calendario, en orden. */
export async function fechas(page: Page) {
  await expect(page.locator("[data-fecha]").first()).toBeAttached();
  return page.locator("[data-fecha]").evaluateAll((e) => e.map((x) => (x as HTMLElement).dataset.fecha!));
}
/** Elige el día número `saltar` de los que abre el estudio. */
export async function elegirDia(page: Page, saltar = 8) {
  await page.getByLabel("Día", { exact: true }).fill((await fechas(page))[saltar]);
}
/** Llega a la hora de inicio con las flechas, como haría la persona. */
export async function elegirHora(page: Page, hora: string) {
  const puesta = page.getByLabel("Hora", { exact: true });
  const minutos = (t: string) => Number(t.split(":")[0]) * 60 + Number(t.split(":")[1]);
  for (let i = 0; i < 30; i++) {
    const texto = await puesta.innerText();
    if (texto.startsWith(`${hora} a`)) return;
    const atras = /^\d/.test(texto) && minutos(texto.split(" ")[0]) > minutos(hora);
    await page.getByRole("button", { name: atras ? "Empezar antes" : "Empezar después" }).click();
    await expect(puesta).not.toHaveText(texto);
  }
  throw new Error(`No se llega a las ${hora}`);
}

/** Ninguna sale marcada: elige la primera de la lista. */
export const elegirSesion = (page: Page) => page.locator(".tipo-sesion").first().click();

/** Pide la sesión a partir del día `saltar` de los que tienen hueco. */
export async function pedir(page: Page, nombre: string, saltar = 8) {
  const email = `${nombre.toLowerCase()}@cliente.test`;
  await page.goto(PAGINA);
  await elegirSesion(page);
  await elegirDia(page, saltar);
  await elegirHora(page, "16:00");
  await page.getByRole("button", { name: "Continuar" }).click();
  await rellenar(page, nombre, email);
  await codigo(page, email);
  return email;
}
export async function rellenar(page: Page, nombre: string, email: string, mensaje = "Grabar dos temas") {
  await page.getByLabel("Nombre").fill(nombre);
  await page.getByLabel(/Usuario de Instagram/).fill(`@${nombre.toLowerCase()}`);
  await page.getByLabel(/^Email/).fill(email);
  if (mensaje) await page.getByLabel(/^Mensaje para/).fill(mensaje);
}
export async function codigo(page: Page, email: string) {
  await page.getByRole("button", { name: "Recibir código por email" }).click();
  await expect(page.getByLabel("Código de 6 cifras")).toBeVisible();
  const buzon = await page.context().newPage();
  await buzon.goto("/dev");
  const asunto = await mensaje(buzon, email, /es tu código/).getByRole("heading").innerText();
  await buzon.close();
  await page.getByLabel("Código de 6 cifras").fill(asunto.slice(0, 6));
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
}

/** La reserva de alguien en la lista del panel. */
export const enLista = (page: Page, quien: string) => page.locator(".agenda-fila").filter({ hasText: quien });
export async function desplegar(page: Page, quien: string) {
  const boton = enLista(page, quien).locator(".agenda-resumen");
  await boton.click();
  await expect(boton).toHaveAttribute("aria-expanded", "true");
}

export async function entrar(page: Page) {
  await page.goto("/panel");
  await page.locator("summary", { hasText: "Entrar con un enlace por email" }).click();
  await page.getByLabel("Email del estudio").fill(PRODUCTOR);
  await page.getByRole("button", { name: "Recibir enlace" }).click();
  await expect(page.getByText("te llegará un enlace")).toBeVisible();
  await abrirEmail(page, PRODUCTOR, /enlace para entrar/, "Entrar");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/panel$/);
}
export const titulo = (page: Page, t: string | RegExp) => expect(page.getByRole("heading", { level: 1, name: t })).toBeVisible();
