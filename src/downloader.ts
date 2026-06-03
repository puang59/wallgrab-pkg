import path from 'path';
import os from 'os';
import fs from 'fs-extra';
import ora from 'ora';
import chalk from 'chalk';
import { execa } from 'execa';
import type { Wallpaper } from './api.js';

/**
 * Resolves a file path, expanding the home directory tilde (~) if present.
 */
export function resolvePath(filepath: string): string {
  if (filepath.startsWith('~/')) {
    return path.join(os.homedir(), filepath.slice(2));
  }
  return path.resolve(filepath);
}

/**
 * Downloads a single wallpaper from a URL and saves it to the specified directory.
 */
async function downloadFile(url: string, destDir: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download: ${response.status} ${response.statusText}`);
  }

  // Extract the filename from the URL path (e.g. wallhaven-8o9q1y.png)
  const urlPath = new URL(url).pathname;
  const filename = path.basename(urlPath);
  const destPath = path.join(destDir, filename);

  // If the file already exists, we skip downloading it to save bandwidth and time
  if (await fs.pathExists(destPath)) {
    return `${filename} (already exists)`;
  }

  // Read response body as arrayBuffer and write to file using fs-extra
  const buffer = await response.arrayBuffer();
  await fs.writeFile(destPath, Buffer.from(buffer));

  return filename;
}

/**
 * Main download orchestrator.
 * Loops through wallpapers and downloads them up to the limit (threshold).
 * Updates terminal spinner dynamically for a great UX.
 */
export async function downloadWallpapers(
  wallpapers: Wallpaper[],
  targetDir: string,
  limit: number
): Promise<void> {
  const resolvedDir = resolvePath(targetDir);

  // Ensure the directory exists
  await fs.ensureDir(resolvedDir);

  // If limit is 0 or undefined, download all wallpapers in the search response
  const maxToDownload = limit > 0 ? Math.min(limit, wallpapers.length) : wallpapers.length;

  if (maxToDownload === 0) {
    console.log(chalk.yellow('\nNo wallpapers found to download.'));
    return;
  }

  console.log(chalk.cyan(`\nStarting download of ${maxToDownload} wallpaper(s) to: ${resolvedDir}`));

  // Initialize the ora spinner
  const spinner = ora().start();
  let downloadedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < maxToDownload; i++) {
    const wallpaper = wallpapers[i];
    if (!wallpaper) continue;

    const currentNum = i + 1;
    spinner.text = `Downloading ${currentNum}/${maxToDownload}: ${wallpaper.id}...`;

    try {
      const filename = await downloadFile(wallpaper.path, resolvedDir);
      if (filename.includes('(already exists)')) {
        skippedCount++;
      } else {
        downloadedCount++;
      }
    } catch (error) {
      failedCount++;
      // Log the warning but keep going so we don't abort other downloads
      spinner.warn(chalk.yellow(`Failed to download ${wallpaper.id}: ${(error as Error).message}`));
      // Restart the spinner for the next file
      spinner.start();
    }
  }

  // Stop the spinner and show the final summary
  spinner.stop();

  console.log('\n' + chalk.green('✔ Download complete!'));
  console.log(`- Downloaded: ${chalk.bold(downloadedCount)} new wallpaper(s)`);
  if (skippedCount > 0) {
    console.log(`- Skipped: ${chalk.bold(skippedCount)} (already existed)`);
  }
  if (failedCount > 0) {
    console.log(`- Failed: ${chalk.red(failedCount)}`);
  }

  // premium touch: open the downloads folder automatically using execa
  try {
    const isMac = os.platform() === 'darwin';
    if (isMac && (downloadedCount > 0 || skippedCount > 0)) {
      console.log(chalk.dim('\nOpening downloads folder...'));
      await execa('open', [resolvedDir]);
    }
  } catch (error) {
    // Ignore folder open errors silently to prevent CLI crashing
  }
}
