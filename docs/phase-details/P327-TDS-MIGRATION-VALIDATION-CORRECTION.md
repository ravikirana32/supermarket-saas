# P327 — Correct TDS migration and request validation

P327 corrects the P326 migration file so it only alters the TDS consistency constraint rather than repeating P325's add-column migration. The route now uses the same single-backslash digit expression as the other finance endpoints. This prevents duplicate-column migration failure and makes the TDS base validator accept numeric minor-unit strings.
