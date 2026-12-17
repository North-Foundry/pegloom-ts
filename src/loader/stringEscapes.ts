/**
 * Decodes backslash escapes in grammar string literals, including control
 * characters and hexadecimal and octal escapes.
 *
 * Mirrors PHP stripcslashes: octal escapes wrap to one byte, and the backslash
 * before an otherwise unknown character is removed while the character stays.
 */
export function decodeStringEscapes(value: string): string {
  return value.replace(
    /\\(?:([\\"'])|([abfnrtv])|x([\da-fA-F]{1,2})|([0-7]{1,3})|([\s\S]))/g,
    (
      _match,
      escaped: string | undefined,
      control: string | undefined,
      hex: string | undefined,
      octal: string | undefined,
      other: string | undefined,
    ) => {
      if (escaped !== undefined) {
        return escaped;
      }
      if (control !== undefined) {
        return {
          a: '\x07',
          b: '\b',
          f: '\f',
          n: '\n',
          r: '\r',
          t: '\t',
          v: '\x0b',
        }[control]!;
      }
      if (hex !== undefined) {
        return String.fromCharCode(Number.parseInt(hex, 16));
      }
      if (octal !== undefined) {
        return String.fromCharCode(Number.parseInt(octal, 8) & 0xff);
      }
      return other ?? '';
    },
  );
}
