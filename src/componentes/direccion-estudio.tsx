"use client";

import { useState } from "react";
import { aSlug } from "@/dominio/servicio";

/** El nombre propone la dirección, hasta que la escriba a mano. */
export function DireccionDeEstudio({ dominio }: { dominio: string }) {
  const [nombre, setNombre] = useState("");
  const [propia, setPropia] = useState<string | null>(null);
  const slug = propia ?? aSlug(nombre);
  return (
    <>
      <label className="grid gap-1.5">
        <span className="font-semibold">Nombre del estudio</span>
        <input className="campo" name="estudio" maxLength={80} required value={nombre} onChange={(e) => setNombre(e.target.value)} />
      </label>
      <label className="grid gap-1.5">
        <span className="font-semibold">Dirección de tu página</span>
        <input
          className="campo"
          name="slug"
          maxLength={40}
          required
          autoCapitalize="none"
          spellCheck={false}
          value={slug}
          onChange={(e) => setPropia(e.target.value)}
          onBlur={(e) => setPropia(propia === null || !e.target.value ? null : aSlug(e.target.value))}
        />
        <span className="text-base break-all text-tenue">
          {dominio}/{aSlug(slug) || "tu-estudio"}
        </span>
        <span className="text-base text-tenue">Es la que pondrás en tu bio de Instagram. Después no se puede cambiar.</span>
      </label>
    </>
  );
}
