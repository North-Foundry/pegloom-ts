/**
 * Output streams and working directory used by a CLI invocation.
 * Callers can supply these to run commands without writing to the terminal.
 */
export interface CliIo {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  readonly cwd: string;
}
