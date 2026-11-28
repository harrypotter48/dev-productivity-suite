import { Project, ProjectConfig } from "./Project";

describe("Project", () => {
  const mockConfig: ProjectConfig = {
    projectName: "test-project",
    template: "basic-web",
    sections: {
      cicd: {
        enabled: true,
        provider: "github-actions",
      },
      linting: {
        enabled: true,
        tools: ["eslint", "prettier"],
      },
      testing: {
        enabled: false,
      },
      git: {
        init: true,
        firstCommitMessage: "Initial commit",
      },
      deploy: {
        enabled: false,
      },
    },
  };

  it("should create a project with correct name", () => {
    const project = new Project(mockConfig, "/test/path");
    expect(project.name).toBe("test-project");
  });

  it("should return correct template", () => {
    const project = new Project(mockConfig, "/test/path");
    expect(project.template).toBe("basic-web");
  });

  it("should correctly check if section is enabled", () => {
    const project = new Project(mockConfig, "/test/path");
    expect(project.hasSection("cicd")).toBe(true);
    expect(project.hasSection("testing")).toBe(false);
    expect(project.hasSection("git")).toBe(true);
  });

  it("should return correct section config", () => {
    const project = new Project(mockConfig, "/test/path");
    const cicdConfig = project.getSectionConfig("cicd");
    expect(cicdConfig.enabled).toBe(true);
    expect(cicdConfig.provider).toBe("github-actions");
  });
});
