export interface ProjectConfig {
  projectName: string;
  template: string;
  sections: {
    cicd: {
      enabled: boolean;
      provider?: "github-actions" | "gitlab-ci" | "jenkins";
      deployOnPush?: boolean;
    };
    linting: {
      enabled: boolean;
      tools?: string[];
    };
    testing: {
      enabled: boolean;
      framework?: "jest" | "vitest" | "cypress";
    };
    typecheck?: { enabled: boolean };
    checks?: { enabled: boolean };
    git: {
      init: boolean;
      firstCommitMessage?: string;
    };
    deploy: {
      enabled: boolean;
      platform?: "vercel" | "netlify" | "heroku";
    };
  };
}

export class Project {
  constructor(
    public readonly config: ProjectConfig,
    public readonly targetPath: string
  ) {}

  get name(): string {
    return this.config.projectName;
  }

  get template(): string {
    return this.config.template;
  }

  hasSection(section: keyof ProjectConfig["sections"]): boolean {
    const sectionConfig = this.config.sections[section];
    // RF-9.H1: an absent optional section is off.
    if (!sectionConfig) return false;

    // Para secciones que tienen propiedad 'enabled'
    if ("enabled" in sectionConfig) {
      return sectionConfig.enabled ?? false;
    }

    // Para secciones que tienen propiedad 'init' (como git)
    if ("init" in sectionConfig) {
      return sectionConfig.init ?? false;
    }

    return false;
  }

  getSectionConfig<T extends keyof ProjectConfig["sections"]>(
    section: T
  ): ProjectConfig["sections"][T] {
    return this.config.sections[section];
  }
}
