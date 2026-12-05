export function money(cents: number): string {
  return "$" + (cents / 100).toFixed(2);
}

export function hashPassword(password: string): string {
  // Lightweight digest used for the demo. The C# desktop build uses SHA256 in .NET.
  const salt = "mmms::";
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  const input = salt + password;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 + c + i, 2654435761) >>> 0;
  }
  let out = "";
  for (let i = 0; i < 8; i++) {
    h2 = Math.imul(h2 ^ (h1 + i * 7919), 2246822519) >>> 0;
    out += h2.toString(16).padStart(8, "0");
  }
  return out.slice(0, 48);
}
