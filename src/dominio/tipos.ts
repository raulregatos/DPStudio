export const ESTADOS = [
  "solicitada",
  "esperando_senal",
  "confirmada",
  "realizada",
  "no_presentado",
  "rechazada",
  "caducada",
  "cancelada",
] as const;
export type Estado = (typeof ESTADOS)[number];

/** Estados que ocupan el hueco. La restricción de la base de datos usa esta misma lista. */
export const ESTADOS_QUE_BLOQUEAN: Estado[] = ["solicitada", "esperando_senal", "confirmada"];

/** Estados que aún necesitan una respuesta del productor o del cliente. */
export const ESTADOS_PENDIENTES: Estado[] = ["solicitada", "esperando_senal"];

export interface Franja {
  desde: string; // "HH:mm"
  hasta: string; // "HH:mm", admite "24:00"
}

/** Claves 1 (lunes) a 7 (domingo). `null` es día cerrado. */
export type Horario = Record<"1" | "2" | "3" | "4" | "5" | "6" | "7", Franja | null>;

export interface Reglas {
  zona: string;
  horario: Horario;
  duracionMinH: number;
  duracionMaxH: number;
  margenMin: number;
  antelacionMinH: number;
  antelacionMaxDias: number;
  plazoRespuestaH: number;
  limiteRespuestaH: number;
  plazoSenalH: number;
  limiteSenalH: number;
  porcentajeSenal: number;
  cancelacionGratisH: number;
  recordatorioH: number;
  maxPendientes: number;
  conservacionMeses: number;
}

const diario: Franja = { desde: "11:00", hasta: "21:00" };

/** Sección 5.1 de docs/definicion-producto.md. Son supuestos: todos se cambian en ajustes. */
export const REGLAS_INICIALES: Reglas = {
  zona: "Europe/Madrid",
  horario: { 1: diario, 2: diario, 3: diario, 4: diario, 5: diario, 6: diario, 7: null },
  duracionMinH: 2,
  duracionMaxH: 8,
  margenMin: 30,
  antelacionMinH: 24,
  antelacionMaxDias: 60,
  plazoRespuestaH: 24,
  limiteRespuestaH: 12,
  plazoSenalH: 24,
  limiteSenalH: 6,
  porcentajeSenal: 30,
  cancelacionGratisH: 48,
  recordatorioH: 72,
  maxPendientes: 1,
  conservacionMeses: 12,
};

/** Las reglas que decide el productor, con lo que puede elegir en Ajustes. */
export const OPCIONES = {
  duracionMinH: [[1, "1 hora"], [2, "2 horas"], [3, "3 horas"], [4, "4 horas"]],
  margenMin: [[0, "Nada"], [15, "15 minutos"], [30, "Media hora"], [60, "1 hora"]],
  antelacionMinH: [[12, "12 horas antes"], [24, "1 día antes"], [48, "2 días antes"], [72, "3 días antes"], [168, "1 semana antes"]],
  cancelacionGratisH: [[24, "24 horas antes"], [48, "48 horas antes"], [72, "72 horas antes"]],
  duracionMaxH: [[4, "4 horas"], [6, "6 horas"], [8, "8 horas"], [10, "10 horas"], [12, "12 horas"]],
  antelacionMaxDias: [[15, "15 días"], [30, "1 mes"], [60, "2 meses"], [90, "3 meses"]],
  plazoRespuestaH: [[12, "12 horas"], [24, "1 día"], [48, "2 días"], [72, "3 días"]],
} as const satisfies Partial<Record<keyof Reglas, readonly (readonly [number, string])[]>>;
export type Regla = keyof typeof OPCIONES;

/** Deduce el resto de plazos de los que elige el productor, de modo que siempre encajen entre sí. */
export function completarReglas(r: Pick<Reglas, Regla | "zona" | "horario">): Reglas {
  const limiteRespuestaH = Math.min(12, Math.max(4, Math.floor(r.antelacionMinH / 2)));
  return {
    ...r,
    duracionMaxH: Math.max(r.duracionMaxH, r.duracionMinH),
    limiteRespuestaH,
    plazoSenalH: REGLAS_INICIALES.plazoSenalH,
    limiteSenalH: Math.max(3, Math.floor(limiteRespuestaH / 2)),
    porcentajeSenal: REGLAS_INICIALES.porcentajeSenal,
    // Un día antes de que venza la cancelación: a tiempo de avisar sin perder nada.
    recordatorioH: r.cancelacionGratisH + 24,
    maxPendientes: REGLAS_INICIALES.maxPendientes,
    conservacionMeses: REGLAS_INICIALES.conservacionMeses,
  };
}

/** Combinaciones de reglas que dejarían plazos imposibles. Devuelve mensajes para el productor. */
export function problemasDeReglas(r: Reglas): string[] {
  const p: string[] = [];
  if (r.duracionMaxH < r.duracionMinH) p.push("La duración máxima no puede ser menor que la mínima.");
  if (r.limiteRespuestaH >= r.antelacionMinH)
    p.push("La antelación mínima debe ser mayor que el límite de respuesta antes de la sesión.");
  if (r.limiteSenalH >= r.limiteRespuestaH)
    p.push("El límite para pagar la señal debe quedar más cerca de la sesión que el límite de respuesta.");
  if (r.limiteSenalH <= HORAS_LIMITE_RECLAMACION)
    p.push(`El límite para pagar la señal debe ser de más de ${HORAS_LIMITE_RECLAMACION} horas.`);
  if (r.recordatorioH <= r.cancelacionGratisH)
    p.push("El recordatorio debe salir antes de que venza la cancelación con devolución.");
  for (const f of Object.values(r.horario))
    if (f && f.desde >= f.hasta) {
      p.push("En cada día abierto, la hora de cierre debe ser posterior a la de apertura.");
      break;
    }
  return p;
}

/** Si el cliente dice que ha pagado, el hueco se guarda hasta estas horas antes de la sesión. */
export const HORAS_LIMITE_RECLAMACION = 2;
/** Aviso simple para reservas confirmadas con poca antelación. */
export const HORAS_AVISO_SIMPLE = 24;
/** Margen para marcar una ausencia después de la sesión. */
export const DIAS_PARA_MARCAR_AUSENCIA = 7;
