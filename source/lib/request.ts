export const extensionPattern = /\.(?:pdf|docx|xlsx|csv|png|jpe?g|webp)$/i;
export const fileLimit = 3;
export const byteLimit = 10 * 1024 * 1024;
export const accepts = ".pdf,.docx,.xlsx,.csv,.jpg,.jpeg,.png,.webp";
export function validateFiles(files: File[]) {
  if (files.length > fileLimit) return "tooMany";
  if (
    files.some(
      (f) => !f.size || !extensionPattern.test(f.name) || f.name.length > 220,
    )
  )
    return "badFile";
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
