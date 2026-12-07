import { writeUtf8File } from '../node/files';

/**
 * Encodes a payload as JSON and appends a newline.
 * Writes to the destination file when supplied and to standard output otherwise.
 */
export async function writePayload(
  payload: unknown,
  outputPath: string | undefined,
  stdout: (text: string) => void,
  encode = (document: unknown) => JSON.stringify(document, null, 2),
): Promise<void> {
  const json = `${encode(payload)}\n`;
  if (outputPath === undefined) {
    stdout(json);
  } else {
    await writeUtf8File(outputPath, json);
  }
}
