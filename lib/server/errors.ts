export class ServerConfigError extends Error {
  readonly code: string;

  constructor(message: string, code = "not-configured") {
    super(message);
    this.name = "ServerConfigError";
    this.code = code;
  }
}
