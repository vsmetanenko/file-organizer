import { EventEmitter } from 'events';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { pipeline } from 'stream/promises';
import { fatalFsError, handleFsError } from './errors.js';

const FILE_CATEGORIES = {
  Documents: ['.pdf', '.docx', '.doc', '.txt', '.md', '.xlsx', '.pptx', '.odt', '.rtf', '.csv'],
  Images:    ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.bmp', '.tiff', '.ico'],
  Archives:  ['.zip', '.rar', '.tar', '.gz', '.7z', '.bz2', '.xz'],
  Code:      ['.js', '.ts', '.py', '.java', '.cpp', '.c', '.h', '.html', '.css', '.json', '.xml', '.sh', '.rb', '.go', '.rs', '.php'],
  Videos:    ['.mp4', '.avi', '.mkv', '.mov', '.webm', '.flv', '.wmv', '.m4v'],
  Other:     [],
};

const BIG_FILE = 10 * 1024 * 1024;

function pickCategory(ext) {
  const needle = ext.toLowerCase();
  for (const [cat, exts] of Object.entries(FILE_CATEGORIES)) {
    if (cat !== 'Other' && exts.includes(needle)) return cat;
  }
  return 'Other';
}

async function uniqueDestPath(dest) {
  const dir = path.dirname(dest);
  const ext = path.extname(dest);
  const base = path.basename(dest, ext);
  let n = 1;
  let candidate = dest;
  while (true) {
    try {
      await fsp.access(candidate);
      candidate = path.join(dir, `${base}(${n})${ext}`);
      n++;
    } catch {
      return candidate;
    }
  }
}

export class Organizer extends EventEmitter {
  async organize(srcDir, destDir) {
    this.emit('organize-start', { sourceDir: srcDir, targetDir: destDir });

    const filePaths = await this.#collectFiles(srcDir);

    const catDirs = {};
    for (const cat of Object.keys(FILE_CATEGORIES)) {
      const catPath = path.join(destDir, cat);
      try {
        await fsp.mkdir(catPath, { recursive: true });
        catDirs[cat] = catPath;
        this.emit('folder-created', { category: cat, categoryPath: catPath });
      } catch (err) {
        console.error(`❌ Could not create ${catPath}: ${err.message}`);
        process.exit(1);
      }
    }

    const total = filePaths.length;
    const tally = Object.fromEntries(Object.keys(FILE_CATEGORIES).map(c => [c, 0]));
    let copiedBytes = 0;

    for (let idx = 0; idx < total; idx++) {
      const src = filePaths[idx];
      const cat = pickCategory(path.extname(src));
      let dest = await uniqueDestPath(path.join(catDirs[cat], path.basename(src)));

      try {
        const info = await fsp.stat(src);

        this.emit('copy-start', { filePath: src, targetPath: dest, current: idx + 1, total });

        if (info.size >= BIG_FILE) {
          await pipeline(fs.createReadStream(src), fs.createWriteStream(dest));
        } else {
          await fsp.copyFile(src, dest);
        }

        tally[cat]++;
        copiedBytes += info.size;
        this.emit('copy-complete', { filePath: src, targetPath: dest, current: idx + 1, total });
      } catch (err) {
        handleFsError(err, src);
        this.emit('copy-error', { filePath: src, error: err });
      }
    }

    this.emit('organize-complete', { summary: tally, totalFiles: total, totalSize: copiedBytes });
    return { summary: tally, totalFiles: total, totalSize: copiedBytes };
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
