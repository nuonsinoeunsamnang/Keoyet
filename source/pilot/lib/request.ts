// Every file is context, so any type is welcome. Each refusal needs a reason:
// programs could harm whoever opens them, and the limits are what one request
// can carry in the service's memory.
const program =
  /\.(?:exe|msi|bat|cmd|com|scr|ps1|vbs|js|jar|apk|app|dmg|pkg|sh|lnk|hta)$/i;
export const fileLimit = 20;
export const byteLimit = 25 * 1024 * 1024;
export function validateFiles(files: File[]) {
  if (files.length > fileLimit) return "tooMany";
  if (files.some((f) => !f.size)) return "empty";
  if (files.some((f) => program.test(f.name))) return "program";
  if (files.reduce((total, f) => total + f.size, 0) > byteLimit)
    return "tooLarge";
  return "";
}
export function validContact(raw: string) {
  const s = raw.trim();
  return (
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ||
    /^@[a-zA-Z0-9_]{4,32}$/.test(s) ||
    /^\+?[0-9]{7,15}$/.test(s.replace(/[\s().-]/g, ""))
  );
}
export const localDate = () =>
  new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
