import { describe, expect, it } from "vitest";
import { sumarHoras } from "@/dominio/plazos";
import { ESTADOS, REGLAS_INICIALES as R, type Estado } from "@/dominio/tipos";
import { accionAutomatica, AccionNoPermitida, aplicar, type Accion, type DatosReserva } from "@/dominio/transiciones";

const T0 = new Date("2027-01-11T09:00:00Z");
const en = (h: number) => sumarHoras(T0, h);

function reserva(c: Partial<DatosReserva> = {}): DatosReserva {
  return {
    estado: "solicitada", inicio: en(240), fin: en(243), plazoDesde: T0, venceEn: en(24),
    propuestaPendiente: false, propuestaSenal: null, senalImporte: null, senalDeclaradaEn: null,
    senalRecibidaEn: null, senalDestino: null, confirmadaEn: null, asistenciaEn: null,
    recordatorioEn: null, avisoSimpleEn: null,
    canceladaPor: null, tardia: false, motivo: null, causa: null, cancelacionGratisH: 48, ...c,
  };
}
const conf = (c: Partial<DatosReserva> = {}) =>
  reserva({ estado: "confirmada", venceEn: null, confirmadaEn: T0, ...c });
const haz = (r: DatosReserva, a: Accion, h = 1) => {
  const res = aplicar(r, a, en(h), R);
  return { r: { ...r, ...res.cambios }, avisos: res.avisos };
};
const prohibe = (r: DatosReserva, a: Accion, h = 1) =>
  expect(() => aplicar(r, a, en(h), R)).toThrow(AccionNoPermitida);

describe("solicitud", () => {
  it("se confirma", () => {
    const { r, avisos } = haz(reserva(), { tipo: "confirmar" });
    expect(r).toMatchObject({ estado: "confirmada", venceEn: null });
    expect(avisos).toEqual(["confirmada_cliente"]);
  });
  it("no admite nada cuando el plazo ha vencido, aunque la tarea no haya pasado", () => {
    prohibe(reserva(), { tipo: "confirmar" }, 24);
    prohibe(reserva(), { tipo: "cancelar", por: "cliente", motivo: null }, 25);
  });
  it("caduca solo al vencer", () => {
    prohibe(reserva(), { tipo: "caducar" }, 23);
    expect(haz(reserva(), { tipo: "caducar" }, 24).r).toMatchObject({ estado: "caducada", causa: "sin_respuesta" });
  });
});

describe("señal", () => {
  const espera = haz(reserva(), { tipo: "pedir_senal", importe: 3000 }).r;
  it("da 24 h o hasta 6 h antes de la sesión", () => {
    expect(espera.venceEn).toEqual(en(25));
    const cerca = haz(reserva({ inicio: en(26), fin: en(28), venceEn: en(14) }), { tipo: "pedir_senal", importe: 3000 }, 10).r;
    expect(cerca.venceEn).toEqual(en(20));
  });
  it("rechaza importes no válidos", () => {
    for (const importe of [0, -1, 1.5, NaN]) prohibe(reserva(), { tipo: "pedir_senal", importe });
  });
  it("se confirma al recibirla", () => {
    expect(haz(espera, { tipo: "senal_recibida" }, 5).r).toMatchObject({ estado: "confirmada", senalRecibidaEn: en(5) });
  });
  it("vence sin pago", () => {
    expect(haz(espera, { tipo: "caducar" }, 25).r.causa).toBe("senal_vencida");
  });
  it("«ya he pagado» guarda el hueco hasta 2 h antes", () => {
    const { r, avisos } = haz(espera, { tipo: "he_pagado" }, 20);
    expect(r.venceEn).toEqual(en(238));
    expect(avisos).toEqual(["pago_declarado_productor"]);
    prohibe(r, { tipo: "caducar" }, 30);
    prohibe(r, { tipo: "he_pagado" }, 21);
    expect(haz(r, { tipo: "caducar" }, 238).r.causa).toBe("pago_sin_comprobar");
  });
  it("«no me ha llegado» reabre el plazo, también muy cerca de la sesión", () => {
    const pagada = haz(espera, { tipo: "he_pagado" }, 20).r;
    expect(haz(pagada, { tipo: "senal_no_llegada" }, 30).r).toMatchObject({ senalDeclaradaEn: null, venceEn: en(54) });
    expect(haz(pagada, { tipo: "senal_no_llegada" }, 236).r.venceEn).toEqual(en(238));
    prohibe(espera, { tipo: "senal_no_llegada" });
  });
});

describe("otra hora", () => {
  const propuesta: Accion = { tipo: "proponer", inicio: en(300), fin: en(303), senal: null };
  it("mueve el bloqueo y espera al cliente", () => {
    const { r } = haz(reserva(), propuesta);
    expect(r).toMatchObject({ estado: "solicitada", inicio: en(300), propuestaPendiente: true, venceEn: en(25) });
    prohibe(r, { tipo: "confirmar" }, 2);
    prohibe(r, { tipo: "pedir_senal", importe: 100 }, 2);
  });
  it("aceptada: confirma o pide la señal", () => {
    expect(haz(haz(reserva(), propuesta).r, { tipo: "aceptar_propuesta" }, 2).r.estado).toBe("confirmada");
    const conSenal = haz(reserva(), { ...propuesta, senal: 5000 } as Accion).r;
    expect(haz(conSenal, { tipo: "aceptar_propuesta" }, 2).r).toMatchObject({
      estado: "esperando_senal", senalImporte: 5000, propuestaSenal: null,
    });
  });
  it("rechazada cancela, y sin respuesta caduca", () => {
    const r = haz(reserva(), propuesta).r;
    expect(haz(r, { tipo: "rechazar_propuesta" }, 2).r.estado).toBe("cancelada");
    expect(haz(r, { tipo: "caducar" }, 25).r.causa).toBe("propuesta_sin_respuesta");
  });
  it("debe ser distinta y estar al menos a 24 h", () => {
    prohibe(reserva(), { tipo: "proponer", inicio: en(20), fin: en(22), senal: null });
    prohibe(reserva(), { tipo: "proponer", inicio: en(240), fin: en(243), senal: null });
  });
});

describe("cancelación", () => {
  const pagada = conf({ senalRecibidaEn: T0, senalImporte: 3000 });
  const cliente: Accion = { tipo: "cancelar", por: "cliente", motivo: null };
  it("el cliente puede hasta 48 h antes, y después no", () => {
    expect(haz(pagada, cliente, 192).r).toMatchObject({ senalDestino: "devolver", tardia: false });
    prohibe(pagada, cliente, 192.1);
    // Sin confirmar, siempre puede retirarla.
    expect(haz(reserva({ venceEn: en(239) }), cliente, 238).r).toMatchObject({ estado: "cancelada", tardia: false });
  });
  it("si se lo pide al productor fuera de plazo, cuenta como suya", () => {
    const aPeticion: Accion = { tipo: "cancelar", por: "productor", motivo: null, aPeticion: true };
    const { r, avisos } = haz(pagada, aPeticion, 200);
    expect(r).toMatchObject({ canceladaPor: "cliente", senalDestino: "conservar", tardia: true });
    expect(avisos).toEqual(["cancelada_cliente"]);
    expect(haz(pagada, aPeticion, 100).r).toMatchObject({ senalDestino: "devolver", tardia: false });
  });
  it("si cancela el productor, siempre se devuelve", () => {
    expect(haz(pagada, { ...cliente, por: "productor" }, 239).r).toMatchObject({ senalDestino: "devolver", tardia: false });
  });
  it("solo avisa a la otra parte", () => {
    expect(aplicar(pagada, cliente, en(1), R).avisos).toEqual(["cancelada_productor"]);
    expect(aplicar(pagada, { ...cliente, por: "productor" }, en(1), R).avisos).toEqual(["cancelada_cliente"]);
  });
  it("no se puede con la sesión empezada", () => prohibe(pagada, cliente, 240));
});

describe("avisos automáticos", () => {
  it("recuerda a las 72 h, una vez", () => {
    expect(accionAutomatica(conf(), en(167), R)).toBeNull();
    expect(accionAutomatica(conf(), en(168), R)).toEqual({ tipo: "recordar" });
    const r = haz(conf(), { tipo: "recordar" }, 168).r;
    expect(accionAutomatica(r, en(192), R)).toBeNull();
  });
  it("con menos de 72 h solo hay un aviso simple 24 h antes", () => {
    const r = conf({ confirmadaEn: en(190) });
    expect(accionAutomatica(r, en(200), R)).toBeNull();
    expect(accionAutomatica(r, en(216), R)).toEqual({ tipo: "aviso_simple" });
    expect(accionAutomatica(haz(r, { tipo: "aviso_simple" }, 216).r, en(217), R)).toBeNull();
    expect(accionAutomatica(conf({ confirmadaEn: en(220) }), en(221), R)).toBeNull();
  });
});

describe("después de la sesión", () => {
  it("pasa a realizada y permite marcar la ausencia durante 7 días", () => {
    const r = haz(conf(), { tipo: "realizar" }, 243).r;
    expect(r.estado).toBe("realizada");
    expect(haz(r, { tipo: "no_presentado" }, 243 + 168).r.estado).toBe("no_presentado");
    prohibe(r, { tipo: "no_presentado" }, 243 + 169);
    prohibe(conf(), { tipo: "no_presentado" }, 239);
  });
});

it("cada acción solo funciona en sus estados", () => {
  const permitidos: [Accion, Estado[]][] = [
    [{ tipo: "confirmar" }, ["solicitada"]],
    [{ tipo: "pedir_senal", importe: 1 }, ["solicitada"]],
    [{ tipo: "proponer", inicio: en(300), fin: en(302), senal: null }, ["solicitada"]],
    [{ tipo: "rechazar", motivo: null }, ["solicitada"]],
    [{ tipo: "senal_recibida" }, ["esperando_senal"]],
    [{ tipo: "he_pagado" }, ["esperando_senal"]],
    [{ tipo: "cancelar", por: "cliente", motivo: null }, ["solicitada", "esperando_senal", "confirmada"]],
  ];
  for (const [accion, validos] of permitidos)
    for (const estado of ESTADOS) {
      const r = reserva({ estado });
      if (validos.includes(estado)) expect(() => aplicar(r, accion, en(1), R)).not.toThrow();
      else prohibe(r, accion);
    }
});
