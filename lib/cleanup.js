import { EventEmitter } from 'events';
import fsp from 'fs/promises';
import path from 'path';
import { daysAgo } from './utils.js';
import { fatalFsError } from './errors.js';

export class Cleanup extends EventEmitter {
  async run(dir, maxAgeDays, doDelete = false) {
    this.emit('cleanup-start', { directory: dir, olderThanDays: maxAgeDays, confirm: doDelete });

    const filePaths = await this.#collectFiles(dir);
    const candidates = [];

    for (const fp of filePaths) {
      try {
        const info = await fsp.stat(fp);
        const age = daysAgo(info.mtime);
        if (age > maxAgeDays) {
          const entry = { path: fp, size: info.size, daysOld: Math.round(age), mtime: info.mtime };
          candidates.push(entry);
          this.emit('file-found', { path: fp, size: info.size, daysOld: entry.daysOld });
        }
      } catch (err) {
        if (err.code !== 'EACCES') {
          console.error(`❌ Could not read ${fp}: ${err.message}`);
        }
      }
    }

    if (!doDelete) {
      this.emit('cleanup-complete', { toDelete: candidates, dryRun: true });
      return { toDelete: candidates, dryRun: true };
    }

    let removed = 0;
    let freedBytes = 0;
    const total = candidates.length;

    for (let idx = 0; idx < total; idx++) {
      const item = candidates[idx];
      try {
        await fsp.unlink(item.path);
        removed++;
        freedBytes += item.size;
        this.emit('file-deleted', { path: item.path, current: idx + 1, total });
      } catch (err) {
        if (err.code === 'EACCES') {
          console.error(`❌ Permission denied: ${item.path}`);
        } else if (err.code === 'ENOENT') {
          console.error(`❌ Already gone: ${item.path}`);
        } else {
          console.error(`❌ Could not delete ${item.path}: ${err.message}`);
        }
      }
    }

    this.emit('cleanup-complete', { deleted: removed, deletedSize: freedBytes, dryRun: false });
    return { toDelete: candidates, deleted: removed, dryRun: false };
  }

  async #collectFiles(dir) {
    try {
      const entries = await fsp.readdir(dir, { recursive: true, withFileTypes: true });
      return entries
        .filter(e => e.isFile())
        .map(e => path.join(e.parentPath ?? e.path, e.name));
    } catch (err) {
      fatalFsError(err, dir);
    }
  }
}
