import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Las pruebas usan otra carpeta para poder correr con la web abierta.
  distDir: process.env.CARPETA_NEXT || ".next",
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Los enlaces privados llevan la clave en la dirección: no debe salir del sitio.
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          // Que no salga en los buscadores. Quitar al abrirla a clientes de verdad.
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Que el navegador entre siempre por https, aunque alguien escriba http. En el equipo no: allí es http.
          ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=63072000" }] : []),
        ],
      },
      {
        // Al escuchar un beat, Google tiene que saber que es esta web: la clave solo vale aquí. La dirección no lleva nada privado.
        source: "/:estudio/beats",
        headers: [{ key: "Referrer-Policy", value: "strict-origin" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
