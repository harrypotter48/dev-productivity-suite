# 🚀 DevBooster

Una CLI moderna para crear proyectos a partir de plantillas con configuraciones opcionales, construida con arquitectura hexagonal y TypeScript.

## 🎯 Propósito

DevBooster te permite crear nuevos proyectos de forma rápida y consistente, con configuraciones predefinidas para CI/CD, linting, testing y despliegue. Ideal para equipos que quieren estandarizar el setup de proyectos.

## ✨ Características

- 🏗️ **Arquitectura Hexagonal**: Separación clara entre dominio, aplicación e infraestructura
- 📦 **Plantillas Modulares**: Sistema de plantillas extensible y configurable
- ⚙️ **Configuración Interactiva**: Preguntas paso a paso o archivos de configuración
- 🔧 **Configuraciones Automáticas**: CI/CD, linting, testing y despliegue
- 📋 **Validación de Esquemas**: Validación JSON/YAML con Ajv
- 🎨 **Interfaz Moderna**: CLI con colores y emojis para mejor UX

## 🏗️ Arquitectura

```
dev-productivity-suite/
├── src/
│   ├── domain/                  # Modelos y puertos
│   ├── application/             # Crear proyectos y listar plantillas
│   ├── infrastructure/          # CLI, catálogo y sistema de archivos
│   └── main.ts                   # Conecta los adaptadores
├── templates/                    # react, react-vite, react-next
├── addons/                       # eslint, prettier, github-actions
├── lib/commands/                 # code-context y git-compact
└── booster.schema.json
```

## 🚀 Instalación

```bash
# Clonar el repositorio
git clone <repository-url>
cd devbooster

# Instalar dependencias
yarn install --immutable

# Construir el proyecto
yarn build

# Instalar globalmente (opcional)
npm link
```

## 📖 Uso

### Modo Interactivo

Elige un directorio nuevo para el proyecto.

```bash
# Crear proyecto con preguntas interactivas
npx devbooster create project my-project

# O simplemente
npx devbooster create project
```

### Modo Configuración

```bash
# Crear proyecto desde archivo de configuración
npx devbooster create project --config booster.config.yaml

# O especificar plantilla
npx devbooster create project my-project --template react-next
```

### Uso sin preguntas

```sh
devbooster create project mi-app --config booster.config.yaml --yes
devbooster git compact diff HEAD
devbooster code context find createOrder src
```

`-y` y `--yes` aceptan la confirmación y requieren un archivo de configuración. `create project` rechaza destinos que ya tengan archivos y enlaces simbólicos. Los comandos de consulta usan Bash y Git o ripgrep, según el comando.

### Ayuda y compatibilidad

```bash
# Ayuda general y listado de plantillas
devbooster --help
devbooster create project --list-templates

# Validar archivo de configuración
npx devbooster validate booster.config.yaml
```

`init` y `list` siguen disponibles como alias. Rigorkit usa `supports` para detectar los comandos de consulta.

## 📄 Ejemplo de Configuración

```yaml
# booster.config.yaml
projectName: my-awesome-app
template: react-next

sections:
  cicd:
    enabled: true
    provider: github-actions
    deployOnPush: true

  linting:
    enabled: true
    tools: [eslint, prettier]

  testing:
    enabled: true
    framework: jest

  git:
    init: true
    firstCommitMessage: "Initial commit from DevBooster"

  deploy:
    enabled: true
    platform: vercel
```

## 📦 Plantillas Disponibles

| Plantilla | Base |
|---|---|
| `react` | React con módulos del navegador y sin bundler. Carga React desde esm.sh. |
| `react-vite` | React con JSX y Vite. |
| `react-next` | React, Next.js App Router, TypeScript y Tailwind. |

`basic-web` sigue funcionando como alias de `react-next`. Las bases y los
complementos se resuelven desde el paquete, incluso si se ejecuta desde otro
directorio.

Los complementos se seleccionan por las opciones de linting y CI del archivo
de configuración o del modo interactivo. Cada `addons/<id>/addon.json` indica
las plantillas compatibles, los archivos que aporta y las entradas que añade a
`package.json`. ESLint usa una variante para Next.js. Los conflictos con los
archivos de la plantilla o entre complementos se detectan antes de escribir.

## 🛠️ Tecnologías

- **TypeScript**: Tipado estático y mejor DX
- **Commander**: Framework CLI robusto
- **Prompts**: Interfaz interactiva elegante
- **Ajv**: Validación de esquemas JSON
- **fs-extra**: Operaciones de archivos mejoradas
- **Chalk**: Colores en la terminal

## 🔧 Desarrollo

```bash
# Instalar dependencias
npm install

# Modo desarrollo (watch)
npm run dev

# Construir
npm run build

# Linting
npm run lint

# Tests
npm test
```

## 📋 Scripts Disponibles

- `npm run build`: Compila TypeScript a JavaScript
- `npm run dev`: Modo desarrollo con watch
- `npm run start`: Ejecuta el CLI compilado
- `npm run lint`: Ejecuta ESLint
- `npm test`: Ejecuta tests

## 🏗️ Estructura de Plantillas

Cada plantilla debe seguir esta estructura:

```
templates/
└── template-name/
    ├── template.json          # Metadata de la plantilla
    └── files/                 # Archivos del proyecto
        ├── package.json
        ├── README.md
        └── ... (otros archivos)
```

### Ejemplo de `template.json`:

```json
{
  "name": "template-name",
  "description": "Descripción de la plantilla",
  "tech": ["nextjs", "typescript", "tailwind"],
  "defaultSections": {
    "cicd": { "enabled": true, "provider": "github-actions" },
    "linting": { "enabled": true, "tools": ["eslint", "prettier"] },
    "testing": { "enabled": false },
    "git": { "init": true },
    "deploy": { "enabled": false }
  }
}
```

## 🤝 Contribución

1. Fork el proyecto
2. Crea una rama para tu feature (`git checkout -b feature/AmazingFeature`)
3. Commit tus cambios (`git commit -m 'Add some AmazingFeature'`)
4. Push a la rama (`git push origin feature/AmazingFeature`)
5. Abre un Pull Request

## 📄 Licencia

Este proyecto está bajo la Licencia MIT. Ver el archivo `LICENSE` para más detalles.

## 🗺️ Roadmap

- [ ] Más plantillas (NestJS, React, Vue)
- [ ] Sistema de plugins
- [ ] Configuración de bases de datos
- [ ] Integración con servicios cloud
- [ ] Plantillas personalizadas por usuario
- [ ] Sistema de actualizaciones automáticas

## 📞 Soporte

Si tienes preguntas o problemas, por favor abre un issue en GitHub.

---

**DevBooster** - Acelera tu desarrollo con plantillas inteligentes 🚀
