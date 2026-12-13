// Va el último: deja y quita una conexión que afecta a todo lo demás.
import { expect, test } from "@playwright/test";
import { entrar, pedir, pulsarEnDev, titulo } from "./ayudas";

const CONTROL = "http://localhost:3101/control";

test("Google Calendar: conectar, usar, perder el permiso y desconectar", async ({ page, request }) => {
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
  await entrar(page);
  const ajustes = () => page.goto("/panel/ajustes");
  const conectar = async (enGoogle: string) => {
    await page.getByRole("button", { name: /^(Conectar Google Calendar|Volver a conectar)$/ }).click();
    await page.getByRole("link", { name: enGoogle }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
  };

  await ajustes();
  await conectar("Cancelar");
  await expect(page.getByText("No has dado el permiso")).toBeVisible();
  await conectar("Desmarcar el permiso");
  await expect(page.getByText("Falta el permiso para ver y editar tus eventos")).toBeVisible();

  // Una vuelta que no empezó en este navegador no conecta nada.
  await page.goto("/panel/calendario/vuelta?code=bueno&state=inventado");
  await expect(page.getByText("La conexión ha caducado")).toBeVisible();

  await conectar("Permitir");
  await expect(page.getByText("Conectado a alex@gmail.test")).toBeVisible();
  await expect(page.getByText("La conexión ha caducado")).toHaveCount(0);

  await pedir(page, "Mara");
  await titulo(page, "Solicitud enviada");
  const vivos = async () => (await (await request.post(CONTROL, { data: {} })).json()).vivos;
  expect(await vivos()).toMatchObject([{ summary: "PENDIENTE · @mara · Grabación" }]);
  await page.goto("/dev");
  await expect(page.getByText("Está conectado Google Calendar de verdad")).toBeVisible();

  await request.post(CONTROL, { data: { retirar: true } });
  await page.goto("/");
  await expect(page.getByText("Ahora mismo no se pueden pedir sesiones")).toBeVisible();
  await ajustes();
  await expect(page.getByText("Google ha dejado de aceptar el permiso")).toBeVisible();
  await conectar("Permitir");
  await expect(page.getByText("Conectado a alex@gmail.test")).toBeVisible();

  // Vaciar los datos de prueba no deja restos en el calendario de verdad.
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
  expect(await vivos()).toEqual([]);

  await entrar(page);
  await ajustes();
  await page.locator("summary", { hasText: "Desconectar" }).click();
  await page.getByRole("button", { name: "Desconectar Google Calendar" }).click();
  await expect(page.getByRole("button", { name: "Conectar Google Calendar" })).toBeVisible();
});

test("Google Calendar: la vuelta exige haber entrado en el panel", async ({ page }) => {
  await page.goto("/panel/calendario/vuelta?code=bueno&state=x");
  await expect(page).toHaveURL(/\/panel\/entrar/);
  const r = await page.request.get("/panel/calendario/vuelta?code=bueno&state=x", { maxRedirects: 0 });
  expect(r.headers().location).toBe("/panel/ajustes");
});
