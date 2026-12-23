// 012: RF-2.F2, RF-18.F1, RF-18.S1, INV-4.
import yaml from "yaml";

// The ambient declaration of "yaml" only exposes parse(text); parseDocument exists in the real library.
const library = yaml as unknown as {
  parseDocument(
    text: string,
    options: object
  ): {
    errors: unknown[];
    warnings: unknown[];
    toJS(options: object): unknown;
  };
};

/**
 * Parsed value of a YAML document, or undefined when it has errors or warnings.
 * Nothing is printed: parser messages quote the source text.
 */
export function parseYaml(text: string): unknown {
  try {
    const document = library.parseDocument(text, {
      prettyErrors: false,
      logLevel: "silent",
    });
    if (document.errors.length > 0 || document.warnings.length > 0) {
      return undefined;
    }
    return document.toJS({ maxAliasCount: 50 });
  } catch {
    return undefined;
  }
}
