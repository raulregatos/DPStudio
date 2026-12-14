/**
 * El navegador que llevan dentro Instagram, Facebook, TikTok y otras aplicaciones. Google no deja entrar desde ahí: hay que
 * abrir la página en el de verdad.
 */
export function navegadorInterno(agente: string): boolean {
  if (/Instagram|FBAN|FBAV|FB_IAB|Barcelona|musical_ly|Bytedance|TikTok|Snapchat|LinkedInApp|\bLine\//i.test(agente)) return true;
  if (/Android.*; wv\)/.test(agente)) return true;
  // En iPhone, los de verdad se identifican todos con «Safari/».
  return /iPhone|iPad|iPod/.test(agente) && !/Safari\//.test(agente);
}
