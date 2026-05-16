import { EventEmitter } from 'events';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fatalFsError } from './errors.js';

function hashFile(filePath) {
  return new Promise((resolve, reject) => {
    const hasher = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', chunk => hasher.update(chunk));
    stream.on('end', () => resolve(hasher.digest('hex')));
    stream.on('error', reject);
  });
}

export class DuplicateFinder extends EventEmitter {
  async find(dir) {
    this.emit('find-start', { directory: dir });

    const filePaths = await this.#collectFiles(dir);
    const total = filePaths.length;
    const buckets = new Map();

    for (let idx = 0; idx < total; idx++) {
      const fp = filePaths[idx];
      try {
        const info = await fsp.stat(fp);
        const digest = await hashFile(fp);

        const bucket = buckets.get(digest) ?? [];
        bucket.push({ path: fp, size: info.size });
        buckets.set(digest, bucket);

        this.emit('file-processed', { path: fp, current: idx + 1, total });
      } catch (err) {
        console.error(`❌ Could not process ${fp}: ${err.message}`);
      }
    }

    const groups = [];
    for (const [digest, items] of buckets) {
      if (items.length > 1) {
        groups.push({ hash: digest, files: items, size: items[0].size });
      }
    }

    this.emit('duplicates-found', { duplicates: groups });
    return groups;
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
