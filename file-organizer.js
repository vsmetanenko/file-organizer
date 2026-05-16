import path from "path";
import { Scanner } from "./lib/scanner.js";
import { DuplicateFinder } from "./lib/duplicates.js";
import { Organizer } from "./lib/organizer.js";
import { Cleanup } from "./lib/cleanup.js";


function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function drawProgressBar(current, total, width = 20) {
  const percentage = total === 0 ? 1 : current / total;
  const filled = Math.round(percentage * width);
  const bar = "█".repeat(filled) + "░".repeat(width - filled);
  return `${bar} ${current}/${total}`;
}

function clearLine() {
  process.stdout.write("\r\x1b[K");
}

function toUnixPath(p) {
  return p.replace(/\\/g, "/");
}


async function cmdScan(directory) {
  const scanner = new Scanner();

  scanner.on("scan-start", ({ directory }) => {
    console.log(`\n📂 Scanning: ${directory}`);
  });

  scanner.on("file-found", ({ current, total }) => {
    clearLine();
    process.stdout.write(
      `Processing... ${drawProgressBar(current, total)} files`,
    );
  });

  scanner.on("scan-complete", (stats) => {
    clearLine();

    console.log("\n📊 Scan Results:");
    console.log("━".repeat(36));
    console.log(`Total files: ${stats.totalFiles}`);
    console.log(`Total size:  ${formatSize(stats.totalSize)}`);

    console.log("\nBy File Type:");
    const sorted = [...stats.byExtension.entries()].sort(
      (a, b) => b[1].totalSize - a[1].totalSize,
    );
    const topExts = sorted.slice(0, 5);
    const otherExts = sorted.slice(5);
    for (const [ext, data] of topExts) {
      console.log(
        `  ${ext.padEnd(10)} ${String(data.count).padStart(4)} files   ${formatSize(data.totalSize)}`,
      );
    }
    if (otherExts.length > 0) {
      const otherCount = otherExts.reduce((s, [, d]) => s + d.count, 0);
      const otherSize = otherExts.reduce((s, [, d]) => s + d.totalSize, 0);
      console.log(
        `  ${"(other)".padEnd(10)} ${String(otherCount).padStart(4)} files   ${formatSize(otherSize)}`,
      );
    }

    console.log("\nFile Age:");
    console.log(`  Last 7 days:    ${stats.ageLast7} files`);
    console.log(`  Last 30 days:   ${stats.ageLast30} files`);
    console.log(`  Older than 90:  ${stats.olderThan90} files`);

    console.log("\nLargest files:");
    stats.largest.forEach((f, i) => {
      console.log(
        `  ${i + 1}. ${path.basename(f.path).padEnd(30)} ${formatSize(f.size)}`,
      );
    });

    if (stats.oldest) {
      console.log(
        `\nOldest file: ${path.basename(stats.oldest.path)} (modified ${stats.oldest.daysOld} days ago)`,
      );
    }
    console.log();
  });

  await scanner.scan(directory);
}


async function cmdDuplicates(directory) {
  const finder = new DuplicateFinder();

  finder.on("find-start", ({ directory }) => {
    console.log(`\n🔍 Searching for duplicates in: ${directory}`);
  });

  finder.on("file-processed", ({ current, total }) => {
    clearLine();
    process.stdout.write(
      `Calculating hashes... ${drawProgressBar(current, total)} files`,
    );
  });

  finder.on("duplicates-found", ({ duplicates }) => {
    clearLine();

    const totalWasted = duplicates.reduce(
      (sum, g) => sum + g.size * (g.files.length - 1),
      0,
    );
    console.log(
      `\nFound ${duplicates.length} duplicate group${duplicates.length !== 1 ? "s" : ""} (${formatSize(totalWasted)} wasted):\n`,
    );

    for (let i = 0; i < duplicates.length; i++) {
      const group = duplicates[i];
      const wasted = group.size * (group.files.length - 1);
      console.log("━".repeat(36));
      console.log(
        `Group ${i + 1} (${group.files.length} copies, ${formatSize(group.size)} each):`,
      );
      console.log(`  SHA-256: ${group.hash.slice(0, 14)}...`);
      console.log();
      for (const file of group.files) {
        console.log(`  📄 ${file.path}`);
      }
      console.log();
      console.log(`  Wasted space: ${formatSize(wasted)}`);
      console.log();
    }

    console.log("━".repeat(36));
    console.log(`💾 Total wasted space: ${formatSize(totalWasted)}\n`);
  });

  await finder.find(directory);
}


async function cmdOrganize(sourceDir, targetDir) {
  const organizer = new Organizer();

  organizer.on("organize-start", ({ sourceDir, targetDir }) => {
    console.log(`\n📦 Organizing: ${sourceDir}`);
    console.log(`Target: ${targetDir}\n`);
    console.log("Creating folders...");
  });

  organizer.on("folder-created", ({ category }) => {
    console.log(`  ✓ ${category}/`);
  });

  organizer.on("copy-start", ({ current, total }) => {
    clearLine();
    process.stdout.write(`Copying files... ${drawProgressBar(current, total)}`);
  });

  organizer.on("organize-complete", ({ summary, totalFiles, totalSize }) => {
    clearLine();
    console.log("\n✅ Organization complete!\n");
    console.log("Summary:");
    for (const [category, count] of Object.entries(summary)) {
      if (count > 0) {
        console.log(
          `  ${category.padEnd(12)}: ${String(count).padStart(4)} files → Organized/${category}/`,
        );
      }
    }
    console.log(
      `\nTotal copied: ${totalFiles} files (${formatSize(totalSize)})\n`,
    );
  });

  await organizer.organize(sourceDir, targetDir);
}


async function cmdCleanup(directory, olderThanDays, confirm) {
  const cleanup = new Cleanup();

  cleanup.on("cleanup-start", ({ directory, olderThanDays }) => {
    console.log(`\n🧹 Cleanup: ${directory}`);
    console.log(`Looking for files older than ${olderThanDays} days...\n`);
  });

  const foundFiles = [];

  cleanup.on("file-found", (file) => {
    foundFiles.push(file);
  });

  cleanup.on("file-deleted", ({ current, total }) => {
    clearLine();
    process.stdout.write(`Deleting... ${drawProgressBar(current, total)}`);
  });

  cleanup.on(
    "cleanup-complete",
    ({ toDelete, deleted, deletedSize, dryRun }) => {
      if (dryRun) {
        const files = toDelete;
        const totalSize = files.reduce((s, f) => s + f.size, 0);
        console.log(`Found ${files.length} files to delete:\n`);
        console.log("━".repeat(36));

        const shown = files.slice(0, 3);
        for (const f of shown) {
          const modDate = f.mtime.toISOString().slice(0, 10);
          console.log(`${path.basename(f.path)}`);
          console.log(`  Size: ${formatSize(f.size)}`);
          console.log(`  Modified: ${f.daysOld} days ago (${modDate})\n`);
        }
        if (files.length > 3) {
          console.log(`... (${files.length - 3} more files)`);
        }

        console.log("━".repeat(36));
        console.log(
          `\nTotal: ${files.length} files (${formatSize(totalSize)})\n`,
        );
        console.log("⚠️  DRY RUN MODE: No files were deleted.");
        console.log(
          "To actually delete these files, run with --confirm flag.\n",
        );
      } else {
        clearLine();
        console.log("\n✅ Cleanup complete!");
        console.log(
          `Deleted: ${deleted} files (${formatSize(deletedSize)} freed)\n`,
        );
      }
    },
  );

  if (confirm) {
    const preview = await cleanup.run(directory, olderThanDays, false);
    const files = preview.toDelete;
    if (files.length === 0) {
      console.log("No files found matching the criteria.\n");
      return;
    }
    const totalSize = files.reduce((s, f) => s + f.size, 0);
    console.log(`Found ${files.length} files to delete:\n`);
    console.log("━".repeat(36));
    for (const f of files.slice(0, 3)) {
      const modDate = f.mtime.toISOString().slice(0, 10);
      console.log(`${path.basename(f.path)}`);
      console.log(`  Size: ${formatSize(f.size)}`);
      console.log(`  Modified: ${f.daysOld} days ago (${modDate})\n`);
    }
    if (files.length > 3) console.log(`... (${files.length - 3} more files)`);
    console.log("━".repeat(36));
    console.log(
      `\n⚠️  DELETING ${files.length} files (${formatSize(totalSize)}). This action cannot be undone!\n`,
    );
    await cleanup.run(directory, olderThanDays, true);
  } else {
    await cleanup.run(directory, olderThanDays, false);
  }
}


const args = process.argv.slice(2);
const command = args[0];

if (!command) {
  console.log(`
file-organizer - CLI tool to manage your files

Usage:
  node file-organizer.js scan <directory>
  node file-organizer.js duplicates <directory>
  node file-organizer.js organize <source> --output <target>
  node file-organizer.js cleanup <directory> --older-than <days> [--confirm]
`);
  process.exit(0);
}

switch (command) {
  case "scan": {
    const dir = args[1];
    if (!dir) {
      console.error("❌ Usage: scan <directory>");
      process.exit(1);
    }
    await cmdScan(toUnixPath(path.resolve(dir)));
    break;
  }

  case "duplicates": {
    const dir = args[1];
    if (!dir) {
      console.error("❌ Usage: duplicates <directory>");
      process.exit(1);
    }
    await cmdDuplicates(toUnixPath(path.resolve(dir)));
    break;
  }

  case "organize": {
    const sourceDir = args[1];
    const outputIdx = args.indexOf("--output");
    const targetDir = outputIdx !== -1 ? args[outputIdx + 1] : null;
    if (!sourceDir || !targetDir) {
      console.error("❌ Usage: organize <source> --output <target>");
      process.exit(1);
    }
    await cmdOrganize(toUnixPath(path.resolve(sourceDir)), toUnixPath(path.resolve(targetDir)));
    break;
  }

  case "cleanup": {
    const dir = args[1];
    const olderIdx = args.indexOf("--older-than");
    const olderThanDays =
      olderIdx !== -1 ? parseInt(args[olderIdx + 1], 10) : null;
    const confirm = args.includes("--confirm");

    if (!dir || olderThanDays === null || isNaN(olderThanDays)) {
      console.error(
        "❌ Usage: cleanup <directory> --older-than <days> [--confirm]",
      );
      process.exit(1);
    }
    await cmdCleanup(toUnixPath(path.resolve(dir)), olderThanDays, confirm);
    break;
  }

  default:
    console.error(`❌ Unknown command: ${command}`);
    console.error("Available commands: scan, duplicates, organize, cleanup");
    process.exit(1);
}
