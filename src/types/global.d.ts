declare module "chalk" {
  const chalk: {
    green: (text: string) => string;
    red: (text: string) => string;
    yellow: (text: string) => string;
    blue: (text: string) => string;
    gray: (text: string) => string;
    cyan: (text: string) => string;
    magenta: (text: string) => string;
    white: (text: string) => string;
    bold: (text: string) => string;
    dim: (text: string) => string;
  };
  export default chalk;
}

declare module "yaml" {
  const yaml: {
    parse: (text: string) => any;
    stringify: (obj: any) => string;
  };
  export default yaml;
}

declare module "prompts" {
  type Question = {
    type: "select" | "text" | "confirm" | "multiselect";
    name: string;
    message: string;
    initial?: string | boolean;
    choices?: Array<{
      title: string;
      value: string;
      description?: string;
      selected?: boolean;
    }>;
    validate?: (value: string) => boolean | string;
  };

  export default function prompts(
    questions: Question | Question[]
  ): Promise<Record<string, any>>;
}
