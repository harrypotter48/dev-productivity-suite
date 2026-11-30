// 002: RF-8.H1, RF-8.E1, RF-8.F1 (import forms), RF-7.S1 (comments and strings are not imports), RF-13.H1, RF-13.S1 (broken or hostile source).
import type {
  ImportParser,
  ImportRef,
  ParseResult,
} from "../../domain/ports/ImportParser.js";
import { loadTypeScript } from "./typescript.js";

export class TypeScriptImportParser implements ImportParser {
  async parse(file: string, text: string): Promise<ParseResult> {
    const ts = await loadTypeScript();
    try {
      const kind = /\.tsx$/.test(file)
        ? ts.ScriptKind.TSX
        : /\.jsx$/.test(file)
          ? ts.ScriptKind.JSX
          : /\.[cm]?js$/.test(file)
            ? ts.ScriptKind.JS
            : ts.ScriptKind.TS;
      const source = ts.createSourceFile(
        file,
        text,
        ts.ScriptTarget.Latest,
        false,
        kind
      );
      // parseDiagnostics is internal to typescript but stable; it lists syntax errors without a full program (plan D2).
      const diagnostics =
        (
          source as unknown as {
            parseDiagnostics?: import("typescript").Diagnostic[];
          }
        ).parseDiagnostics ?? [];
      if (diagnostics.length > 0) {
        const first = diagnostics[0];
        const line =
          source.getLineAndCharacterOfPosition(first.start ?? 0).line + 1;
        return {
          error: `sintaxis inválida en la línea ${line}: ${ts.flattenDiagnosticMessageText(first.messageText, " ")}`,
        };
      }

      const imports: ImportRef[] = [];
      const add = (
        node: import("typescript").Node,
        literal: import("typescript").Node | undefined
      ) => {
        if (
          literal &&
          (ts.isStringLiteral(literal) ||
            ts.isNoSubstitutionTemplateLiteral(literal))
        ) {
          imports.push({
            specifier: literal.text,
            line:
              source.getLineAndCharacterOfPosition(node.getStart(source)).line +
              1,
          });
        }
      };
      const visit = (node: import("typescript").Node): void => {
        if (ts.isImportDeclaration(node)) add(node, node.moduleSpecifier);
        else if (ts.isExportDeclaration(node)) add(node, node.moduleSpecifier);
        else if (
          ts.isImportEqualsDeclaration(node) &&
          ts.isExternalModuleReference(node.moduleReference)
        )
          add(node, node.moduleReference.expression);
        else if (
          ts.isImportTypeNode(node) &&
          ts.isLiteralTypeNode(node.argument)
        )
          add(node, node.argument.literal);
        else if (ts.isCallExpression(node) && node.arguments.length > 0) {
          const callee = node.expression;
          if (
            callee.kind === ts.SyntaxKind.ImportKeyword ||
            (ts.isIdentifier(callee) && callee.text === "require")
          )
            add(node, node.arguments[0]);
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
      return { imports };
    } catch (error) {
      return {
        error:
          error instanceof RangeError
            ? "anidación demasiado profunda para analizar"
            : error instanceof Error
              ? error.message
              : String(error),
      };
    }
  }
}
