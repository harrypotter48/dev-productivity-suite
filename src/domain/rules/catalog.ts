// 006: RF-15.H1, RF-15.E1 (list rules), RF-16.H1, RF-16.E1 (explain) — static documentation of the ten rule types.
export interface RuleKeyDoc {
  name: string;
  required: boolean;
  description: string;
}

export interface RuleTypeDoc {
  type: string;
  description: string;
  defaultSeverity: "blocker";
  keys: RuleKeyDoc[];
  example: string;
}

export const COMMON_KEYS: RuleKeyDoc[] = [
  {
    name: "id",
    required: true,
    description:
      "Identificador único de la regla; una capa más cercana con el mismo id la sustituye.",
  },
  {
    name: "severity",
    required: false,
    description:
      "blocker (por defecto), warn, info u off; bajarla exige reason.",
  },
  {
    name: "reason",
    required: false,
    description:
      "Por qué se rebaja o se apaga la regla; obligatorio con warn, info y off.",
  },
  {
    name: "until",
    required: false,
    description:
      "Fecha AAAA-MM-DD hasta la que dura la rebaja; vencida, solo genera un aviso.",
  },
  {
    name: "ignore",
    required: false,
    description:
      "Lista de { files, reason } que oculta hallazgos de la regla en esos archivos.",
  },
  {
    name: "message",
    required: false,
    description: "Sustituye el mensaje por defecto de los hallazgos.",
  },
  {
    name: "hint",
    required: false,
    description: "Sustituye la sugerencia por defecto.",
  },
  {
    name: "adr",
    required: false,
    description: "Enlace o id de la decisión que justifica la regla.",
  },
  {
    name: "tests",
    required: false,
    description:
      "Casos { name, files, expect } que ejecuta `devbooster test-rules`; `check` los ignora.",
  },
];

const key = (
  name: string,
  required: boolean,
  description: string
): RuleKeyDoc => ({ name, required, description });
const ENV_KEYS = (mirrorRequired: boolean): RuleKeyDoc[] => [
  key(
    "manifest",
    true,
    "Archivo del manifiesto de variables (una fila por variable, columnas separadas por delimiter)."
  ),
  key(
    "columns",
    true,
    "Nombres de las columnas del manifiesto; incluye name, required, phase, secret, placeholders y service."
  ),
  key("sourceDirs", true, "Directorios de código donde se leen las variables."),
  key(
    "environments",
    true,
    "Entornos con su Compose, su ejemplo y el mapeo de servicios."
  ),
  key("delimiter", false, "Separador de columnas; por defecto |."),
  key("applicationValues", false, "Valores válidos de la columna application."),
  key(
    "readers",
    false,
    "Llamadas que leen variables con un texto fijo (por ejemplo settings.get)."
  ),
  key("excludeDirs", false, "Carpetas que no se analizan."),
  key(
    "placeholderPrefixes",
    false,
    "Prefijos que marcan un valor de ejemplo como marcador."
  ),
  key(
    "detectSecretLikeValues",
    false,
    "Si se avisa de valores que parecen secretos reales; por defecto sí."
  ),
  key(
    "mirror",
    mirrorRequired,
    "Archivo y export que reflejan el manifiesto: { file, exportName }."
  ),
];
const ENV_EXAMPLE = (type: string) => `- id: ${type}
  type: ${type}
  manifest: config/variables.txt
  columns: [name, application, required, phase, secret, placeholders, service, aliases]
  sourceDirs: [src]
  environments:
    - { name: qa, compose: qa.yml, example: .env.qa.example, aliasesColumn: aliases, services: { api: backend-qa } }`;

export const RULE_CATALOG: RuleTypeDoc[] = [
  {
    type: "file-naming",
    description:
      "Los archivos bajo include deben tener un nombre que cumpla alguno de los patrones.",
    defaultSeverity: "blocker",
    keys: [
      key("include", true, "Patrones de ruta de los archivos que se evalúan."),
      key(
        "patterns",
        true,
        "Patrones del nombre del archivo (por ejemplo *.hook.ts)."
      ),
      key("exclude", false, "Patrones de ruta que no se evalúan."),
    ],
    example:
      '- id: hooks-naming\n  type: file-naming\n  include: ["src/hooks/**"]\n  patterns: ["*.hook.ts"]',
  },
  {
    type: "folder-structure",
    description:
      "Las carpetas que coinciden con folders deben contener los archivos o subcarpetas de require.",
    defaultSeverity: "blocker",
    keys: [
      key("folders", true, "Patrones de las carpetas que se evalúan."),
      key(
        "require",
        true,
        "Nombres exactos obligatorios; una barra final indica una subcarpeta."
      ),
      key("exclude", false, "Carpetas que no se evalúan."),
    ],
    example:
      '- id: feature-shape\n  type: folder-structure\n  folders: ["src/features/*"]\n  require: ["index.ts", "components/"]',
  },
  {
    type: "import-boundaries",
    description:
      "Los archivos de from no pueden importar nada que coincida con to (rutas del repo o paquetes).",
    defaultSeverity: "blocker",
    keys: [
      key("from", true, "Archivos de origen."),
      key("to", true, "Destinos prohibidos: rutas o paquetes."),
      key("except", false, "Orígenes o destinos exentos."),
      key("exclude", false, "Orígenes que no se evalúan."),
    ],
    example:
      '- id: domain-pure\n  type: import-boundaries\n  from: ["src/domain/**"]\n  to: ["src/infrastructure/**", "axios"]',
  },
  {
    type: "forbidden-code",
    description:
      "Prohíbe llamadas, new, accesos, directivas o exports concretos en los archivos de include.",
    defaultSeverity: "blocker",
    keys: [
      key("include", true, "Archivos que se analizan."),
      key(
        "forbid",
        true,
        "Mapa con call, new, member, directive y export (star o default)."
      ),
      key("exclude", false, "Archivos que no se analizan."),
    ],
    example:
      '- id: no-console\n  type: forbidden-code\n  include: ["src/**"]\n  forbid:\n    call: ["console.*"]',
  },
  {
    type: "required-code",
    description:
      "Exige directiva, exports con un formato, imports o llamadas en los archivos de include.",
    defaultSeverity: "blocker",
    keys: [
      key("include", true, "Archivos que se analizan."),
      key(
        "require",
        true,
        "Mapa con directive, exports (convención o glob), import y call."
      ),
      key("exclude", false, "Archivos que no se analizan."),
    ],
    example:
      '- id: hooks-client\n  type: required-code\n  include: ["src/hooks/**"]\n  require:\n    directive: "use client"',
  },
  {
    type: "workspace-deps",
    description:
      "Cada paquete debe declarar los paquetes internos del workspace que importa.",
    defaultSeverity: "blocker",
    keys: [
      key(
        "packageGroups",
        true,
        "Directorios cuyos subdirectorios con package.json son paquetes."
      ),
      key(
        "internalPrefixes",
        false,
        "Prefijos que marcan un import como interno."
      ),
      key(
        "sourceDirs",
        false,
        "Directorios de código de cada paquete; por defecto src y app."
      ),
      key("excludeDirs", false, "Carpetas que no se analizan."),
    ],
    example:
      '- id: ws-deps\n  type: workspace-deps\n  packageGroups: ["apps", "libs"]',
  },
  {
    type: "env-declared",
    description:
      "Toda variable de entorno que lee el código debe estar declarada en el manifiesto, y las filas del manifiesto deben ser válidas.",
    defaultSeverity: "blocker",
    keys: ENV_KEYS(false),
    example: ENV_EXAMPLE("env-declared"),
  },
  {
    type: "env-mirror",
    description:
      "El texto exportado por el espejo debe ser igual al del manifiesto.",
    defaultSeverity: "blocker",
    keys: ENV_KEYS(true),
    example: `${ENV_EXAMPLE("env-mirror")}\n  mirror: { file: generated.ts, exportName: VARIABLES }`,
  },
  {
    type: "env-delivery",
    description:
      "Cada variable requerida debe llegar al servicio de Compose y estar documentada en el ejemplo.",
    defaultSeverity: "blocker",
    keys: ENV_KEYS(false),
    example: ENV_EXAMPLE("env-delivery"),
  },
  {
    type: "env-secrets",
    description:
      "Los valores del archivo de ejemplo no deben parecer secretos reales.",
    defaultSeverity: "blocker",
    keys: ENV_KEYS(false),
    example: ENV_EXAMPLE("env-secrets"),
  },
  {
    type: "cdk-template",
    description:
      "Sintetiza la app CDK del proyecto y revisa su template: comodines y administradores de IAM, y el tamaño de cada stack. Ejecuta el comando de síntesis del propio proyecto y no admite tests en memoria.",
    defaultSeverity: "blocker",
    keys: [
      key(
        "synth",
        false,
        "Comando de síntesis; por defecto `npx cdk synth --quiet` (se le añade --output a una carpeta temporal)."
      ),
      key(
        "timeout",
        false,
        "Segundos máximos de la síntesis (180 por defecto)."
      ),
      key(
        "stack-warn",
        false,
        "Recursos por stack desde los que avisa (400 por defecto)."
      ),
      key(
        "stack-block",
        false,
        "Recursos por stack desde los que bloquea (480 por defecto)."
      ),
      key(
        "allow",
        false,
        "Lista de { action, resource, reason } que exceptúa un permiso; el reason es obligatorio."
      ),
    ],
    example:
      '- id: cdk-safety\n  type: cdk-template\n  timeout: 180\n  stack-warn: 400\n  stack-block: 480\n  allow:\n    - action: "xray:PutTraceSegments"\n      resource: "*"\n      reason: X-Ray no admite recursos específicos',
  },
];
