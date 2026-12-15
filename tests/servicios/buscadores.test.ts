import { beforeEach, describe, expect, it } from "vitest";
import { suspender } from "@/servicios/altas";
import { mapaDelSitio, PRIVADAS, reglasRobots } from "@/servicios/buscadores";
import { baseDe, type Base } from "@/servicios/contexto";
import { estudiosVisibles } from "@/servicios/pagina";
import { baseNueva, otroEstudio, PRIMERO } from "./base";

const WEB = "https://dpstudio.onrender.com";

describe("robots.txt", () => {
  it("deja leer la web, no lo privado, y dice dónde está el sitemap", () => {
    const r = reglasRobots(WEB);
    expect(r.rules).toEqual({ userAgent: "*", allow: "/", disallow: PRIVADAS });
    for (const privada of ["/panel", "/admin", "/r/", "/responder/", "/alta", "/entrar"]) expect(PRIVADAS).toContain(privada);
    expect(r.sitemap).toBe(`${WEB}/sitemap.xml`);
  });
});

describe("sitemap", () => {
  let base: Base;
  beforeEach(async () => {
    const db = await baseNueva();
    await otroEstudio(db, "lamusicademayo");
    base = await baseDe(db);
  });

  it("la portada, los textos legales y cada estudio que se puede ver; los suspendidos no", async () => {
    expect(mapaDelSitio(WEB, await estudiosVisibles(base)).map((e) => e.url)).toEqual([
      `${WEB}/`,
      `${WEB}/mantotheplugg`,
      `${WEB}/lamusicademayo`,
      `${WEB}/privacidad`,
      `${WEB}/condiciones`,
    ]);
    await suspender(base, PRIMERO, true);
    expect((await estudiosVisibles(base)).map((e) => e.slug)).toEqual(["lamusicademayo"]);
  });
});
