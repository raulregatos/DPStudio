import { expect, it } from "vitest";
import { navegadorInterno } from "@/dominio/navegador";
import { HORA, plazoReclamacion, plazoRespuesta, plazoSenal, sumarHoras } from "@/dominio/plazos";
import { OPCIONES, REGLAS_INICIALES } from "@/dominio/tipos";

const T0 = new Date("2027-01-11T09:00:00Z");
const en = (h: number) => sumarHoras(T0, h);
const horas = (d: Date) => (d.getTime() - T0.getTime()) / HORA;

it.each([[1, 0.5], [2, 1], [3, 1.5], [6, 3], [12, 6], [24, 12], [30, 18], [36, 24], [240, 24]])("pedida para dentro de %s h, hay %s h para responder", (antes, plazo) => {
  expect(horas(plazoRespuesta(T0, en(antes), REGLAS_INICIALES))).toBe(plazo);
});

it("ningún plazo vence antes de empezar ni después de la sesión", () => {
  for (const [plazoRespuestaH] of OPCIONES.plazoRespuestaH)
    for (const antes of [0.5, 1, 2, 3, 5, 6, 12, 24, 100]) {
      const r = { ...REGLAS_INICIALES, plazoRespuestaH };
      for (const p of [plazoRespuesta(T0, en(antes), r), plazoSenal(T0, en(antes), r), plazoReclamacion(T0, en(antes))]) {
        expect(p > T0).toBe(true);
        expect(p < en(antes)).toBe(true);
      }
    }
});

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9";
it.each([
  ["Instagram en iPhone", `${IOS} Mobile/22C152 Instagram 361.0.0.35.82 (iPhone17,1; iOS 18_2; es_ES)`, true],
  ["Instagram en Android", `${ANDROID} Build/AP4A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Instagram 361.0.0.46.88 Android`, true],
  ["Facebook", `${IOS} Mobile/22C152 [FBAN/FBIOS;FBAV/491.0]`, true],
  ["TikTok", `${IOS} Mobile/22C152 musical_ly_37.8.0 BytedanceWebview/d8a21c6`, true],
  ["otra aplicación en iPhone", `${IOS} Mobile/22C152`, true],
  ["Safari", `${IOS} Version/18.2 Mobile/15E148 Safari/604.1`, false],
  ["Chrome en iPhone", `${IOS} CriOS/131.0.6778.154 Mobile/15E148 Safari/604.1`, false],
  ["Chrome en Android", `${ANDROID}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36`, false],
  ["Samsung Internet", `${ANDROID}) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0 Mobile Safari/537.36`, false],
  ["Safari en Mac", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15", false],
  ["Edge en Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0", false],
])("reconoce %s", (_, agente, interno) => expect(navegadorInterno(agente)).toBe(interno));
