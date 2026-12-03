// 003: RF-4.H1, RF-4.E1 (normalized names), RF-5.H1, RF-5.E1, RF-5.F1 (prologue directives), RF-6.E1 (exports), RF-8.H1, RF-8.E1, RF-8.F1 (code vs text), RF-15.S1 (hostile source), INV-3 (read, never execute).
import type {
  AnalysisResult,
  CodeAnalyzer,
  CodeFacts,
  ExportFact,
} from "../../domain/ports/CodeAnalyzer.js";

import {
  collectImports,
  describeFailure,
  lineOf,
  parseSource,
} from "./typescript-source.js";
import { loadTypeScript } from "./typescript.js";

type Node = import("typescript").Node;
type TypeScript = typeof import("typescript");

export class TypeScriptCodeAnalyzer implements CodeAnalyzer {
  async analyze(file: string, text: string): Promise<AnalysisResult> {
    const ts = await loadTypeScript();
    try {
      const parsed = parseSource(ts, file, text);
      if (parsed.error !== undefined) return { error: parsed.error };
      const source = parsed.source;
      const facts: CodeFacts = {
        directives: [],
        calls: [],
        news: [],
        members: [],
        exports: [],
        imports: collectImports(ts, source),
        envDestructures: [],
        stringCalls: [],
        exportedLiterals: [],
      };

      for (const statement of source.statements) {
        if (
          !ts.isExpressionStatement(statement) ||
          !ts.isStringLiteral(statement.expression)
        )
          break;
        facts.directives.push({
          // RF-5.H1: the raw text, so an escaped directive ("use\x20client") is not the directive.
          value: statement.expression.getText(source).slice(1, -1),
          line: lineOf(source, statement),
        });
      }

      // Memoized so long chains are linear; a deep chain still ends as a parse-error via RangeError (INV-5).
      const names = new Map<Node, string | undefined>();
      const chainName = (node: Node): string | undefined => {
        if (names.has(node)) return names.get(node);
        const name = computeName(node);
        names.set(node, name);
        return name;
      };
      const computeName = (node: Node): string | undefined => {
        if (ts.isIdentifier(node)) return node.text;
        if (ts.isMetaProperty(node)) {
          return `${node.keywordToken === ts.SyntaxKind.ImportKeyword ? "import" : "new"}.${node.name.text}`;
        }
        if (node.kind === ts.SyntaxKind.ThisKeyword) return "this";
        if (ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node))
          return chainName(node.expression);
        if (ts.isPropertyAccessExpression(node)) {
          const base = chainName(node.expression);
          return base === undefined ? undefined : `${base}.${node.name.text}`;
        }
        if (
          ts.isElementAccessExpression(node) &&
          (ts.isStringLiteral(node.argumentExpression) ||
            ts.isNoSubstitutionTemplateLiteral(node.argumentExpression))
        ) {
          const base = chainName(node.expression);
          return base === undefined
            ? undefined
            : `${base}.${node.argumentExpression.text}`;
        }
        return undefined;
      };

      const visit = (node: Node): void => {
        if (
          ts.isPropertyAccessExpression(node) ||
          ts.isElementAccessExpression(node)
        ) {
          const name = chainName(node);
          if (name !== undefined)
            facts.members.push({ name, line: lineOf(source, node) });
        } else if (ts.isCallExpression(node)) {
          const name = chainName(node.expression);
          if (name !== undefined) {
            facts.calls.push({ name, line: lineOf(source, node) });
            // RF-7.H1: a call with a fixed text as first argument (settings.get("A")) can read an environment variable.
            const first = node.arguments[0];
            if (
              first &&
              (ts.isStringLiteral(first) ||
                ts.isNoSubstitutionTemplateLiteral(first))
            ) {
              facts.stringCalls?.push({
                name,
                arg: first.text,
                line: lineOf(source, node),
              });
            }
          }
        } else if (ts.isVariableDeclaration(node)) {
          // RF-7.H1: const { A, B: c } = process.env reads A and B.
          if (
            node.initializer &&
            chainName(node.initializer) === "process.env" &&
            ts.isObjectBindingPattern(node.name)
          ) {
            for (const element of node.name.elements) {
              const key = element.propertyName ?? element.name;
              if (
                !element.dotDotDotToken &&
                (ts.isIdentifier(key) || ts.isStringLiteralLike(key))
              ) {
                facts.envDestructures?.push({
                  name: key.text,
                  line: lineOf(source, node),
                });
              }
            }
          }
        } else if (ts.isTaggedTemplateExpression(node)) {
          // RF-1.H1: a tagged template (console.log`x`) is a call.
          const name = chainName(node.tag);
          if (name !== undefined)
            facts.calls.push({ name, line: lineOf(source, node) });
        } else if (ts.isNewExpression(node)) {
          const name = chainName(node.expression);
          if (name !== undefined)
            facts.news.push({ name, line: lineOf(source, node) });
        }
        ts.forEachChild(node, visit);
      };
      visit(source);

      for (const statement of source.statements) {
        facts.exports.push(...exportsOf(ts, source, statement));
        // RF-10.H1: `export const X = "text"` is read as a literal, never evaluated.
        if (
          ts.isVariableStatement(statement) &&
          statement.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)
        ) {
          for (const declaration of statement.declarationList.declarations) {
            const init = declaration.initializer;
            if (
              ts.isIdentifier(declaration.name) &&
              init &&
              ts.isStringLiteralLike(init)
            ) {
              facts.exportedLiterals?.push({
                name: declaration.name.text,
                text: init.text,
              });
            }
          }
        }
      }
      return { facts };
    } catch (error) {
      return { error: describeFailure(error) };
    }
  }
}

function bindingNames(
  ts: TypeScript,
  name: import("typescript").BindingName
): string[] {
  if (ts.isIdentifier(name)) return [name.text];
  return name.elements.flatMap(element =>
    ts.isOmittedExpression(element) ? [] : bindingNames(ts, element.name)
  );
}

function exportsOf(
  ts: TypeScript,
  source: import("typescript").SourceFile,
  statement: import("typescript").Statement
): ExportFact[] {
  const line = lineOf(source, statement);
  if (ts.isExportDeclaration(statement)) {
    const clause = statement.exportClause;
    if (!clause) return [{ name: "*", line, kind: "star" }];
    if (ts.isNamespaceExport(clause))
      return [{ name: clause.name.text, line, kind: "star" }];
    return clause.elements.map(element => ({
      name: element.name.text,
      line: lineOf(source, element),
      kind:
        element.name.text === "default"
          ? ("default" as const)
          : ("named" as const),
    }));
  }
  if (ts.isExportAssignment(statement))
    return statement.isExportEquals
      ? []
      : [{ name: "default", line, kind: "default" }];
  const modifiers = ts.canHaveModifiers(statement)
    ? (ts.getModifiers(statement) ?? [])
    : [];
  if (!modifiers.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) return [];
  if (modifiers.some(m => m.kind === ts.SyntaxKind.DefaultKeyword))
    return [{ name: "default", line, kind: "default" }];
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.flatMap(declaration =>
      bindingNames(ts, declaration.name).map(name => ({
        name,
        line,
        kind: "named" as const,
      }))
    );
  }
  const named = statement as { name?: { text?: string } };
  return named.name?.text
    ? [{ name: named.name.text, line, kind: "named" }]
    : [];
}
