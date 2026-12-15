import { expect, test } from "@playwright/test";
import { PAGINA } from "./ayudas";

/** Ancho y alto de un PNG, de su cabecera. */
const medidas = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];

test("al compartir el enlace de un estudio sale su imagen, su nombre y una descripción", async ({ page, request }) => {
  await page.goto(PAGINA);
  const meta = (p: string) => page.locator(`meta[property="${p}"], meta[name="${p}"]`).first().getAttribute("content");
  expect(await meta("og:title")).toMatch(/^Reservar en /);
  expect(await meta("og:description")).toMatch(/^Elige un hueco libre y pide hora en /);
  expect(await meta("og:site_name")).toBe("DPStudio");
  expect(await meta("twitter:card")).toBe("summary_large_image");
  // Con la dirección completa: las apps de mensajes no saben de dónde viene.
  const imagen = (await meta("og:image"))!;
  expect(imagen).toMatch(new RegExp(`^http://localhost:\\d+${PAGINA}/opengraph-image`));
  expect(await meta("og:image:width")).toBe("1200");

  const r = await request.get(new URL(imagen).pathname + new URL(imagen).search);
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toBe("image/png");
  expect(medidas(await r.body())).toEqual([1200, 630]);

  // La portada de la web tiene la suya.
  await page.goto("/");
  expect(await meta("og:image")).toMatch(/^http:\/\/localhost:\d+\/opengraph-image/);
  // Un estudio que no existe no tiene imagen.
  expect((await request.get("/noexiste-xyz/opengraph-image")).status()).toBe(404);
});

test("la web tiene su icono, robots.txt y sitemap", async ({ page, request }) => {
  for (const [ruta, tipo] of [
    ["/favicon.ico", "image/x-icon"],
    ["/icon", "image/png"],
    ["/apple-icon", "image/png"],
    ["/robots.txt", "text/plain"],
    ["/sitemap.xml", "application/xml"],
  ]) {
    const r = await request.get(ruta);
    expect(r.status(), ruta).toBe(200);
    expect(r.headers()["content-type"], ruta).toContain(tipo);
  }
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /panel");
  expect(await (await request.get("/sitemap.xml")).text()).toContain(`${PAGINA}</loc>`);

  await page.goto(PAGINA);
  await expect(page.locator('link[rel="icon"]').first()).toBeAttached();
  await expect(page.locator('link[rel="apple-touch-icon"]')).toBeAttached();
  // En el equipo es http: la cabecera que obliga a https solo va en la web publicada.
  const r = await request.get(PAGINA);
  expect(r.headers()["strict-transport-security"]).toBeUndefined();
});
