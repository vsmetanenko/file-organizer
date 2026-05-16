import { EventEmitter } from 'events';
import fs from 'fs/promises';
import path from 'path';
import { daysAgo } from './utils.js';
import { fatalFsError } from './errors.js';

export class Scanner extends EventEmitter {
  async scan(dir) {
    this.emit('scan-start', { directory: dir });

    const filePaths = await this.#collectFiles(dir);
    const total = filePaths.length;
    const now = Date.now();

    const result = {
      totalFiles: total,
      totalSize: 0,
      byExtension: new Map(),
      ageLast7: 0,
      ageLast30: 0,
      olderThan90: 0,
      largest: [],
      oldest: null,
    };

    for (let idx = 0; idx < total; idx++) {
      const fp = filePaths[idx];
      try {
        const info = await fs.stat(fp);
        const ext = path.extname(fp).toLowerCase() || '(no ext)';
        const age = daysAgo(info.mtime);

        result.totalSize += info.size;

        const extEntry = result.byExtension.get(ext) ?? { count: 0, totalSize: 0 };
        extEntry.count++;
        extEntry.totalSize += info.size;
        result.byExtension.set(ext, extEntry);

        if (age <= 7) result.ageLast7++;
        if (age <= 30) result.ageLast30++;
        if (age > 90) result.olderThan90++;

        result.largest.push({ path: fp, size: info.size });
        result.largest.sort((a, b) => b.size - a.size);
        if (result.largest.length > 3) result.largest.pop();

        if (!result.oldest || info.mtime < result.oldest.mtime) {
          result.oldest = { path: fp, mtime: info.mtime, daysOld: Math.round(age) };
        }

        this.emit('file-found', { path: fp, size: info.size, current: idx + 1, total });
      } catch (err) {
        console.error(`❌ Could not read file ${fp}: ${err.message}`);
      }
    }

    this.emit('scan-complete', result);
    return result;
  }

  async #collectFiles(dir) {
    try {
      const entries = await fs.readdir(dir, { recursive: true, withFileTypes: true });
      return entries
        .filter(e => e.isFile())
        .map(e => path.join(e.parentPath ?? e.path, e.name));
    } catch (err) {
      fatalFsError(err, dir);
    }
  }
}
