# IA vs IA · La Arena

PWA estática (GitHub Pages): pon a pelear varias IA gratis, 2 jueces las califican a ciegas y un fusionador mezcla lo mejor en UNA respuesta final.

- Modos: 1 vs 1, 2 vs 2, todas contra todas. Modo +18 con puerta de edad y filtro de líneas duras (solo adultos ficticios y consensuados).
- Modelos gratis: Groq (llaves en rotación), Gemini, OpenRouter `:free` (con tu llave opcional) y Pollinations (sin llave).
- Llaves: `keys.enc.json` va cifrado (AES-GCM + PBKDF2); la contraseña se pide una vez en el cel.
- Pruebas: `node tests/filtro.test.js && node tests/juez.test.js` y `python3 tools/e2e.py` (Playwright contra las APIs reales).
