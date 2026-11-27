// Side-effect import: load .env.local / .env for scripts (Next loads these itself for the app).
for (const f of [".env.local", ".env"]) {
  try { process.loadEnvFile(f); } catch { /* optional */ }
}
