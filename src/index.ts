#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';
import { searchWallpapers } from './api.js';
import { downloadWallpapers } from './downloader.js';
import { runInteractive } from './interactive.js';
import { loadConfig } from './config.js';

// Setup Commander
const program = new Command();

program
  .name('wallgrab')
  .description('A CLI tool to search and download wallpapers from Wallhaven')
  .version('1.0.0')
  // Query options
  .option('-q, --query <query>', 'Search query tags (e.g., "space", "-people", "+anime +scenic")')
  .option('-c, --categories <categories>', 'Categories: 3-bit binary string (e.g. 100) or comma-separated names (general,anime,people)')
  .option('-p, --purity <purity>', 'Purity: 3-bit binary string (e.g. 110) or comma-separated names (sfw,sketchy,nsfw)')
  .option('-s, --sorting <sorting>', 'Sorting: date_added, relevance, random, views, favorites, toplist')
  .option('-o, --order <order>', 'Order: desc, asc')
  .option('-t, --top-range <range>', 'Top list range: 1d, 3d, 1w, 1M, 3M, 6M, 1y (only with sorting: toplist)')
  .option('-r, --resolution <resolution>', 'Minimum resolution requirement (e.g., 1920x1080)')
  .option('-l, --resolutions <resolutions>', 'Exact resolutions list, comma-separated (e.g., 1920x1080,1920x1200)')
  .option('-a, --ratios <ratios>', 'Aspect ratios list, comma-separated (e.g., 16x9,16x10)')
  .option('--colors <colors>', 'Color hex code or list, comma-separated, without # (e.g., 660000)')
  .option('--page <number>', 'Page number to fetch', '1')
  .option('--seed <seed>', 'Seed for random sorting')
  // Download options
  .option('-n, --limit <limit>', 'Number of wallpapers to download (0 for all)', '10')
  .option('-d, --dir <directory>', 'Download directory (defaults to ~/wallpapers)')
  .option('-k, --api-key <key>', 'Wallhaven API Key')
  // Interactive mode flag
  .option('-i, --interactive', 'Force interactive setup wizard');

/**
 * Parses categories into Wallhaven's 3-bit format ("100", "111", etc.).
 * Supports direct binary string or comma-separated names.
 */
function parseCategories(input: string | undefined): string | undefined {
  if (!input) return undefined;
  if (/^[01]{3}$/.test(input)) return input;

  const list = input.toLowerCase().split(',');
  const general = list.includes('general') ? '1' : '0';
  const anime = list.includes('anime') ? '1' : '0';
  const people = list.includes('people') ? '1' : '0';
  return `${general}${anime}${people}`;
}

/**
 * Parses purity into Wallhaven's 3-bit format ("100", "110", etc.).
 * Supports direct binary string or comma-separated names.
 */
function parsePurity(input: string | undefined): string | undefined {
  if (!input) return undefined;
  if (/^[01]{3}$/.test(input)) return input;

  const list = input.toLowerCase().split(',');
  const sfw = list.includes('sfw') ? '1' : '0';
  const sketchy = list.includes('sketchy') ? '1' : '0';
  const nsfw = list.includes('nsfw') ? '1' : '0';
  return `${sfw}${sketchy}${nsfw}`;
}

/**
 * Main command execution entrypoint.
 */
async function main() {
  // Parse command-line arguments
  program.parse(process.argv);
  const options = program.opts();

  // Load persistent configurations for default fallbacks
  const config = await loadConfig();

  // Determine if we should run in interactive mode:
  // - If the user explicitly passed the --interactive / -i flag
  // - OR if they ran the program without any custom CLI arguments
  const isInteractive = options.interactive || process.argv.length <= 2;

  let queryOptions;
  let downloadLimit;
  let saveDir;

  if (isInteractive) {
    // 1. Run Interactive Mode
    try {
      const interactiveResult = await runInteractive();
      queryOptions = interactiveResult.options;
      downloadLimit = interactiveResult.limit;
      saveDir = interactiveResult.downloadDir;
    } catch (err) {
      console.error(chalk.red('\nInteractive setup failed:'), err);
      process.exit(1);
    }
  } else {
    // 2. Direct CLI Command Mode
    // Map parsed commander options to api.ts SearchOptions format
    queryOptions = {
      query: options.query,
      categories: parseCategories(options.categories),
      purity: parsePurity(options.purity),
      sorting: options.sorting,
      order: options.order,
      topRange: options.topRange,
      atleast: options.resolution,
      resolutions: options.resolutions,
      ratios: options.ratios,
      colors: options.colors,
      page: parseInt(options.page, 10) || 1,
      seed: options.seed,
      apiKey: options.apiKey || config.apiKey, // fallback to saved API key
    };

    downloadLimit = parseInt(options.limit, 10);
    if (isNaN(downloadLimit) || downloadLimit < 0) {
      downloadLimit = 10; // default fallback
    }

    saveDir = options.dir || config.defaultDir;
  }

  // 3. Search and Download
  try {
    const apiResponse = await searchWallpapers(queryOptions);
    await downloadWallpapers(apiResponse.data, saveDir, downloadLimit);
  } catch (error) {
    console.error(chalk.red('\nError running wallgrab:'), (error as Error).message);
    process.exit(1);
  }
}

// Execute CLI
main();
