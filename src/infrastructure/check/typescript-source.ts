// 002: RF-8.H1, RF-8.E1, RF-8.F1 (import forms), RF-13.H1 (syntax errors with their line), RF-13.S1 (hostile source). Shared by the import parser and the code analyzer (003 D1).
import type { ImportRef } from "../../domain/ports/ImportParser.js";

type TypeScript = typeof import("typescript");
type Node = import("typescript").Node;
type SourceFile = import("typescript").SourceFile;

export function parseSource(
  ts: TypeScript,
  file: string,
  text: string
):
  | { source: SourceFile; error?: undefined }
  | { source?: undefined; error: string } {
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
  return { source };
}

export function lineOf(source: SourceFile, node: Node): number {
  return source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
}

export function collectImports(
  ts: TypeScript,
  source: SourceFile
): ImportRef[] {
  const imports: ImportRef[] = [];
  const add = (node: Node, literal: Node | undefined) => {
    if (
      literal &&
      (ts.isStringLiteral(literal) ||
        ts.isNoSubstitutionTemplateLiteral(literal))
    ) {
      imports.push({ specifier: literal.text, line: lineOf(source, node) });
    }
  };
  const visit = (node: Node): void => {
    if (ts.isImportDeclaration(node)) add(node, node.moduleSpecifier);
    else if (ts.isExportDeclaration(node)) add(node, node.moduleSpecifier);
    else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    )
      add(node, node.moduleReference.expression);
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument))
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
  return imports;
}

export function describeFailure(error: unknown): string {
  return error instanceof RangeError
    ? "anidación demasiado profunda para analizar"
    : error instanceof Error
      ? error.message
      : String(error);
}
