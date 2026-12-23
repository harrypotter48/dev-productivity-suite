export type Scope = "trabajo" | "personal";

export interface Access {
  scope?: Scope;
  includePersonal: boolean;
}

export type Area = "comun" | "trabajo" | "personal" | "privada" | "excluida";

/** Area of a vault-relative path ("/" separated). Scaffolding: 012-brain T2. */
export function classify(_path: string): Area {
  return "excluida";
}

/** Whether a note may be listed, read or named. Scaffolding: 012-brain T2. */
export function isReadable(_path: string, _access: Access): boolean {
  return false;
}
