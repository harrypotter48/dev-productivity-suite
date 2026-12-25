// 013: RF-10, RF-17, RF-21, RF-22 — Git of a new project, only inside its own folder.
export interface GitInitializer {
  isInsideRepository(target: string): Promise<boolean>;
  init(target: string, message: string, signal?: AbortSignal): Promise<void>;
  /** Removes the repository that `init` created in the new folder. */
  discard(target: string): Promise<void>;
}
