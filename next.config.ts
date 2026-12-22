import type { NextConfig } from "next";

// Vercel crea un indirizzo nuovo a ogni deploy, ma i file caricati restano legati
// all'indirizzo da cui sono stati caricati: l'app deve conoscere quello fisso.
const stableHost =
  process.env.VERCEL_ENV === "production"
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL
    : process.env.VERCEL_BRANCH_URL;

const config: NextConfig = { env: { STABLE_HOST: stableHost ?? "" } };

export default config;
