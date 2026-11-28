export interface TemplateMetadata {
  name: string;
  description: string;
  tech: string[];
  defaultSections: {
    cicd: {
      enabled: boolean;
      provider?: string;
    };
    linting: {
      enabled: boolean;
      tools?: string[];
    };
    testing: {
      enabled: boolean;
      framework?: string;
    };
    git: {
      init: boolean;
      firstCommitMessage?: string;
    };
    deploy: {
      enabled: boolean;
      platform?: string;
    };
  };
}

export class Template {
  constructor(
    public readonly name: string,
    public readonly metadata: TemplateMetadata,
    public readonly filesPath: string
  ) {}

  get description(): string {
    return this.metadata.description;
  }

  get technologies(): string[] {
    return this.metadata.tech;
  }

  get defaultConfig() {
    return this.metadata.defaultSections;
  }

  hasTechnology(tech: string): boolean {
    return this.metadata.tech.includes(tech);
  }
}
