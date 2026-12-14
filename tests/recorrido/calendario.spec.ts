import { expect, test, type Page } from "@playwright/test";
import { adelantar, elegirDia, elegirHora, fechas, pulsarEnDev, PAGINA } from "./ayudas";

const bloque = (page: Page) => page.getByTestId("sesion");
const dia = (page: Page) => page.getByLabel("Día", { exact: true });
const hora = (page: Page) => page.getByLabel("Hora", { exact: true });
const horaElegida = hora;

/** Centro de una hora en la columna visible número `col`. El estudio abre a las 11. */
async function punto(page: Page, col: number, h: number) {
  const zona = (await page.locator(".cal-zona").boundingBox())!;
  const tira = (await page.locator(".cal-tira").boundingBox())!;
  const ancho = (await page.locator(".cal-cabeceras > div").first().boundingBox())!.width;
  const alto = zona.height / 10;
  const izquierda = tira.x + (await page.locator(".cal-horas").boundingBox())!.width;
  return { x: izquierda + ancho * (col + 0.5), y: zona.y + (h - 11) * alto + 4 };
}
async function pulsar(page: Page, col: number, h: number) {
  const p = await punto(page, col, h);
  await page.mouse.click(p.x, p.y);
}
async function arrastrar(page: Page, desde: { x: number; y: number }, hasta: { x: number; y: number }, soltar = true) {
  await page.mouse.move(desde.x, desde.y);
  await page.mouse.down();
  await page.mouse.move(hasta.x, hasta.y, { steps: 12 });
  if (soltar) await page.mouse.up();
}
/** El bloque, ya quieto, está donde dice la hora de abajo. */
async function quietoEn(page: Page, col: number, h: number) {
  await expect(async () => {
    const p = await punto(page, col, h); // Dentro: la página puede estar moviéndose.
    const b = (await bloque(page).boundingBox())!;
    expect(Math.abs(b.y - (p.y - 4))).toBeLessThan(2);
    expect(Math.abs(b.x + b.width / 2 - p.x)).toBeLessThan(2);
  }).toPass({ timeout: 4000 });
}

async function abrir(page: Page) {
  await page.goto(PAGINA);
  await expect(page.locator(".cal-zona")).toBeVisible();
  // Arriba del todo: abajo lo taparía el resumen, que está fijo.
  await page.locator(".cal").evaluate((e) => e.scrollIntoView({ block: "start", behavior: "instant" }));
}

test.beforeEach(async ({ page }) => {
  await pulsarEnDev(page, "Vaciar los datos de prueba", "Todo vacío");
  await abrir(page);
  // Por la tarde, la antelación mínima ya ha cerrado parte del primer día. Se pasa a la noche para que esté entero.
  const franja = page.getByRole("button", { name: /Próximo hueco libre/ });
  await expect(franja).toBeVisible();
  if (!(await franja.innerText()).endsWith("11:00")) {
    await adelantar(page, "12 horas");
    await abrir(page);
    await expect(franja).toContainText("11:00");
  }
});

/** Apunta un evento en el segundo día que se ve y vuelve al calendario. */
async function ocupar(page: Page, desde: string, horas: number) {
  const fecha = (await fechas(page))[1];
  await page.goto("/dev");
  await page.getByLabel("Título").fill("Cita con el médico");
  await page.getByLabel("Día").fill(fecha);
  await page.getByLabel("Hora", { exact: true }).fill(desde);
  await page.getByLabel("Horas", { exact: true }).fill(String(horas));
  await page.getByRole("button", { name: "Apuntar evento" }).click();
  await expect(page.getByText("Cita con el médico", { exact: true })).toBeVisible();
  await abrir(page);
}

for (const [nombre, width] of [["móvil", 375], ["escritorio", 1280]] as const)
  test(`pulsar y arrastrar en ${nombre}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const dias = await fechas(page);
    await expect(page.getByRole("button", { name: "Continuar" })).toBeDisabled();

    await pulsar(page, 1, 12);
    await expect(horaElegida(page)).toHaveText("12:00 a 14:00");
    await expect(dia(page)).toHaveValue(dias[1]);
    await quietoEn(page, 1, 12);

    // Pulsar en otra zona la cambia.
    await pulsar(page, 2, 17);
    await expect(horaElegida(page)).toHaveText("17:00 a 19:00");
    await quietoEn(page, 2, 17);

    // A otro día y otra hora. Se suelta entre dos medias horas y encaja.
    const agarre = await punto(page, 2, 17.5);
    const destino = await punto(page, 0, 14.6);
    await arrastrar(page, agarre, destino, false);
    await expect(bloque(page)).toContainText("14:00 – 16:00"); // La hora cambia en directo.
    await page.mouse.up();
    await expect(dia(page)).toHaveValue(dias[0]);
    await expect(horaElegida(page)).toHaveText("14:00 a 16:00");
    await quietoEn(page, 0, 14);

    // Escape la devuelve a su sitio, y soltar después no hace nada.
    await arrastrar(page, await punto(page, 0, 14.5), await punto(page, 2, 18), false);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(horaElegida(page)).toHaveText("14:00 a 16:00");
    await quietoEn(page, 0, 14);
    await expect(page.getByRole("button", { name: "Continuar" })).toBeEnabled();
  });

test("lo ocupado se ve, no se puede elegir y no dice qué es", async ({ page }) => {
  await ocupar(page, "14:00", 3);
  await expect(page.locator(".ocupado", { hasText: "Ocupado" })).toHaveCount(1);
  const respuesta = await (await page.request.get(`${PAGINA}/huecos?minutos=120`)).text();
  expect(respuesta).toContain("ocupados");
  expect(respuesta).not.toContain("médico");

  await pulsar(page, 1, 15);
  await expect(page.getByText("Esa hora está ocupada")).toBeVisible();
  await expect(bloque(page)).toHaveCount(0);

  // Al soltar encima, va a la hora libre más próxima: media hora después de lo ocupado.
  await pulsar(page, 0, 18);
  await arrastrar(page, await punto(page, 0, 18.5), await punto(page, 1, 16.5));
  await expect(horaElegida(page)).toHaveText("17:30 a 19:30");
  await quietoEn(page, 1, 17.5);
});

test("un día completo se ve ocupado y no se ofrece", async ({ page }) => {
  await ocupar(page, "11:00", 10);
  const dias = await fechas(page);
  await dia(page).fill(dias[1]);
  await expect(page.getByText("Ese día no queda ningún hueco de 2 h. Elige otro.")).toBeVisible();
  await expect(dia(page)).toHaveValue(dias[0]);
  await pulsar(page, 0, 18);
  await arrastrar(page, await punto(page, 0, 18.5), await punto(page, 1, 14));
  await expect(page.getByText("Ese día no queda ningún hueco de 2 h")).toBeVisible();
  await expect(horaElegida(page)).toHaveText("18:00 a 20:00");
  await quietoEn(page, 0, 18);
});

test("arrastrar hasta el borde pasa a los días siguientes", async ({ page }) => {
  await pulsar(page, 1, 15);
  const antes = await dia(page).inputValue();
  const tira = (await page.locator(".cal-tira").boundingBox())!;
  const p = await punto(page, 1, 15.5);
  await arrastrar(page, p, { x: tira.x + tira.width - 6, y: p.y }, false);
  await expect(async () => expect(await page.locator(".cal-tira").evaluate((e) => e.scrollLeft)).toBeGreaterThan(300)).toPass();
  await page.mouse.up();
  const despues = await dia(page).inputValue();
  expect(Date.parse(despues) - Date.parse(antes)).toBeGreaterThan(2 * 86_400_000);
  await expect(horaElegida(page)).toHaveText("15:00 a 17:00");
  await expect(bloque(page)).toBeInViewport();
});

test("la duración cambia el bloque, y avisa si ya no cabe", async ({ page }) => {
  await pulsar(page, 0, 16);
  const alto = async () => Math.round((await bloque(page).boundingBox())!.height);
  const dos = await alto();
  await page.getByRole("button", { name: "Una hora más" }).click();
  await expect(horaElegida(page)).toHaveText("16:00 a 19:00");
  await expect(bloque(page)).toContainText("16:00 – 19:00");
  await expect.poll(alto).toBe(Math.round(dos * 1.5));
  await elegirHora(page, "18:00");
  await page.getByRole("button", { name: "Una hora más" }).click();
  await expect(page.getByText("A esa hora no caben 4 h. Elige otro hueco.")).toBeVisible();
  await expect(bloque(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continuar" })).toBeDisabled();
});

test("sin arrastrar: día, flechas y franja", async ({ page }) => {
  // Un día que no se ve: el calendario va hasta él.
  await elegirDia(page, 10);
  await elegirHora(page, "16:00");
  await expect(bloque(page)).toBeInViewport();
  // Al cambiar de día se conserva la hora si está libre.
  await elegirDia(page, 3);
  await expect(horaElegida(page)).toHaveText("16:00 a 18:00");
  await expect(bloque(page)).toBeInViewport();

  await page.getByRole("button", { name: "Días siguientes" }).press("Enter");
  await expect(bloque(page)).not.toBeInViewport();
  await page.getByRole("button", { name: /Próximo hueco libre/ }).click();
  await expect(dia(page)).toHaveValue((await fechas(page))[0]);
  await expect(bloque(page)).toBeInViewport();
});

test("las flechas de la hora mueven el bloque de media en media y saltan lo ocupado", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  const antes = page.getByRole("button", { name: "Empezar antes" });
  const despues = page.getByRole("button", { name: "Empezar después" });
  await expect(hora(page)).toHaveText("Elige hora");
  await expect(antes).toBeDisabled();
  await despues.click();
  await expect(hora(page)).toHaveText("11:00 a 13:00");
  await expect(antes).toBeDisabled();
  await quietoEn(page, 0, 11);
  // Pulsar rápido no pierde ninguna pulsación.
  for (let i = 0; i < 3; i++) await despues.click();
  await expect(hora(page)).toHaveText("12:30 a 14:30");
  await expect(bloque(page)).toContainText("12:30 – 14:30");
  await quietoEn(page, 0, 12.5);
  await antes.click();
  await quietoEn(page, 0, 12);
  // La última del día. El bloque sigue a la vista, por encima del resumen.
  await elegirHora(page, "19:00");
  await expect(despues).toBeDisabled();
  await quietoEn(page, 0, 19);
  const tapa = (await page.getByRole("region", { name: "Tu sesión", exact: true }).boundingBox())!;
  await expect(async () => {
    const b = (await bloque(page).boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.y + b.height).toBeLessThanOrEqual(tapa.y + 1);
  }).toPass({ timeout: 4000 });

  await ocupar(page, "14:00", 3);
  await pulsar(page, 1, 11.2);
  await expect(hora(page)).toHaveText("11:00 a 13:00");
  await despues.click();
  await expect(hora(page)).toHaveText("11:30 a 13:30");
  await despues.click();
  await expect(hora(page)).toHaveText("17:30 a 19:30"); // Media hora de margen antes y después.
  await quietoEn(page, 1, 17.5);
});

test("el día se elige en el calendario del navegador, que avisa si no se puede", async ({ page }) => {
  const dias = await fechas(page);
  await expect(dia(page)).toHaveAttribute("type", "date");
  await expect(dia(page)).toHaveAttribute("min", dias[0]);
  await expect(dia(page)).toHaveAttribute("max", dias.at(-1)!);
  // Pulsar en cualquier parte de la casilla lo abre.
  await dia(page).scrollIntoViewIfNeeded();
  await dia(page).click({ position: { x: 20, y: 10 } });
  await expect.poll(() => dia(page).evaluate((e) => e.matches(":open"))).toBe(true);
  await page.keyboard.press("Escape");

  await dia(page).fill(dias[8]);
  await expect(page.locator(`[data-fecha="${dias[8]}"]`)).toBeInViewport();
  // Un domingo: cerrado. Se queda el día que había.
  const domingo = new Date(`${dias[0]}T12:00:00Z`);
  do domingo.setUTCDate(domingo.getUTCDate() + 1);
  while (domingo.getUTCDay() !== 0);
  await dia(page).fill(domingo.toISOString().slice(0, 10));
  await expect(page.getByText("Ese día el estudio está cerrado. Elige otro.")).toBeVisible();
  await expect(dia(page)).toHaveValue(dias[8]);
  // Con el teclado, las flechas pasan al día de al lado.
  await dia(page).press("ArrowRight");
  await expect(dia(page)).toHaveValue(dias[9]);
  await dia(page).press("ArrowLeft");
  await expect(dia(page)).toHaveValue(dias[8]);
});

test("al avanzar, las líneas de los días no se juntan con la de las horas", async ({ page }) => {
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (let i = 0; i < 2; i++) {
      await page.getByRole("button", { name: "Días siguientes" }).click();
      const separacion = () =>
        page.evaluate(() => {
          const linea = document.querySelector(".cal-horas")!.getBoundingClientRect().right - 1;
          return Math.min(...[...document.querySelectorAll("[data-fecha]")].map((e) => Math.abs(e.getBoundingClientRect().left - linea)));
        });
      await expect.poll(separacion).toBeLessThan(0.1);
    }
  }
});

test.describe("con el dedo", () => {
  test.use({ hasTouch: true, isMobile: true });
  test("el dedo arrastra el bloque, y fuera de él desplaza la agenda", async ({ page, context }) => {
    const p = await punto(page, 0, 13);
    await page.touchscreen.tap(p.x, p.y);
    await expect(horaElegida(page)).toHaveText("13:00 a 15:00");
    await quietoEn(page, 0, 13);

    const cdp = await context.newCDPSession(page);
    const dedo = async (a: { x: number; y: number }, b: { x: number; y: number }) => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [a] });
      for (let i = 1; i <= 12; i++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: a.x + ((b.x - a.x) * i) / 12, y: a.y + ((b.y - a.y) * i) / 12 }] });
        await page.waitForTimeout(16);
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await dedo(await punto(page, 0, 13.5), await punto(page, 1, 16.5));
    await expect(horaElegida(page)).toHaveText("16:00 a 18:00");
    await quietoEn(page, 1, 16);

    const antes = await page.locator(".cal-tira").evaluate((e) => e.scrollLeft);
    await dedo(await punto(page, 2, 12), await punto(page, 0, 12));
    await expect.poll(() => page.locator(".cal-tira").evaluate((e) => e.scrollLeft)).toBeGreaterThan(antes + 50);
    await expect(horaElegida(page)).toHaveText("16:00 a 18:00");
  });
});

test("en el móvil, el bloque de abajo solo se fija al elegir hueco o para avisar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await abrir(page);
  const resumen = page.getByRole("region", { name: "Tu sesión", exact: true });
  const aviso = resumen.locator("[aria-live]");
  await expect(aviso).toHaveText("");
  await expect(resumen).not.toBeInViewport();

  await pulsar(page, 1, 13);
  await expect(horaElegida(page)).toHaveText("13:00 a 15:00");
  await expect(aviso).toHaveText("");
  await expect(page.getByRole("button", { name: "Continuar" })).toBeInViewport({ ratio: 1 });
  expect((await resumen.boundingBox())!.height).toBeLessThan(110);
  await expect(page.getByText(/Arrastra tu sesión|Pulsa un hueco/)).toHaveCount(0);

  // Sin hueco elegido, el motivo también tiene que verse.
  await ocupar(page, "13:00", 2);
  await pulsar(page, 1, 13.5);
  await expect(aviso).toHaveText("Esa hora está ocupada. Elige un hueco en blanco.");
  await expect(aviso).toBeInViewport({ ratio: 1 });
});

test("la duración queda centrada y nada se sale de la pantalla", async ({ page }) => {
  for (const width of [320, 375, 768, 900, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width < 896) continue;
    const d = (await page.getByRole("group", { name: "Cuánto tiempo" }).boundingBox())!;
    expect(Math.abs(d.x + d.width / 2 - width / 2)).toBeLessThan(1);
  }
});
