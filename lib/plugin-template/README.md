# __NAME__

Plugin de DevBooster.

- `npm install` y `npm test`: dependencias y tests.
- `devbooster plugin test .`: comprueba que se puede instalar.
- `devbooster plugin install . --link`: lo instala desde esta carpeta.
- `devbooster __NAME__ hello mundo`: comando de ejemplo.

`src/main.ts` recibe la petición y responde; cada comando nuevo se añade allí y en `devbooster-plugin.json`.
