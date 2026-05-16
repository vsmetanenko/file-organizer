export function bytesToHuman(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

export function progressBar(done, total, width = 20) {
  const ratio = total === 0 ? 1 : done / total;
  const filled = Math.round(ratio * width);
  const bar = '█'.repeat(filled) + '░'.repeat(width - filled);
  return `${bar} ${done}/${total}`;
}

export function clearConsoleLine() {
  process.stdout.write('\r\x1b[K');
}

export function toUnix(p) {
  return p.replace(/\\/g, '/');
}

export function daysAgo(mtime) {
  return (Date.now() - mtime.getTime()) / (1000 * 60 * 60 * 24);
}
