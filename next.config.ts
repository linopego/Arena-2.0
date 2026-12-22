import type { NextConfig } from "next";

const config: NextConfig = {
  // La mappa si legge da file a ogni richiesta: va inclusa anche nel deploy.
  outputFileTracingIncludes: { "/*": ["./config/**/*"] },
};

export default config;
