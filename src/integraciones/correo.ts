export interface Mensaje {
  clave: string;
  para: string;
  asunto: string;
  cuerpo: string;
  botones: { texto: string; url: string }[];
}

export interface Correo {
  enviar(m: Mensaje): Promise<void>;
}

/** No envía nada: los mensajes se leen en el buzón de /dev. */
export class CorreoSimulado implements Correo {
  async enviar() {}
}
