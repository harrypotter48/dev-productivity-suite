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
devbooster/
├── src/
│   ├── domain/                    # Entidades y reglas de negocio
│   │   ├── entities/             # Project, Template
│   │   └── repositories/         # Interfaces de repositorios
│   ├── application/              # Casos de uso y servicios
│   │   └── services/             # Lógica de aplicación
│   ├── infrastructure/           # Implementaciones concretas
│   │   ├── cli/                  # Interfaz CLI (Commander)
│   │   ├── fs/                   # Generador de proyectos
│   │   └── templates/            # Repositorio de plantillas
│   └── main.ts                   # Punto de entrada
├── templates/                    # Plantillas disponibles
│   └── basic-web/               # Plantilla Next.js + Tailwind
├── booster.schema.json          # Esquema de validación
└── package.json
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
npx devbooster init my-project

# O simplemente
npx devbooster init
```

### Modo Configuración

```bash
# Crear proyecto desde archivo de configuración
npx devbooster init --config booster.config.yaml

```

### Otros Comandos

```bash
# Listar plantillas disponibles
npx devbooster list

# Validar archivo de configuración
npx devbooster validate booster.config.yaml
```

## 📄 Ejemplo de Configuración

```yaml
# booster.config.yaml
projectName: my-awesome-app
template: basic-web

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

### `basic-web`

- **Tecnologías**: Next.js + TypeScript + Tailwind CSS
- **Características**: App Router, configuración completa de desarrollo
- **Configuración por defecto**: CI/CD con GitHub Actions, ESLint + Prettier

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
