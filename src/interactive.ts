import { intro, outro, text, select, multiselect, isCancel, cancel } from '@clack/prompts';
import chalk from 'chalk';
import { loadConfig, saveConfig } from './config.js';
import type { SearchOptions } from './api.js';

/**
 * Helper function to handle cancel events from Clack prompts.
 * If the user presses Ctrl+C or cancels a prompt, we clean up and exit.
 * Returns the non-symbol value to allow TypeScript to narrow the type.
 */
function handleCancel<T>(value: T | symbol): T {
  if (isCancel(value)) {
    cancel(chalk.red('Operation cancelled. Goodbye!'));
    process.exit(0);
  }
  return value as T;
}

/**
 * Converts a list of selected categories to a 3-bit binary string for the Wallhaven API.
 * e.g., ["general", "anime"] -> "110"
 * order: General (bit 1), Anime (bit 2), People (bit 3)
 */
function formatCategories(selections: string[]): string {
  const general = selections.includes('general') ? '1' : '0';
  const anime = selections.includes('anime') ? '1' : '0';
  const people = selections.includes('people') ? '1' : '0';
  return `${general}${anime}${people}`;
}

/**
 * Converts a list of selected purity levels to a 3-bit binary string for the Wallhaven API.
 * e.g., ["sfw"] -> "100"
 * order: SFW (bit 1), Sketchy (bit 2), NSFW (bit 3)
 */
function formatPurity(selections: string[]): string {
  const sfw = selections.includes('sfw') ? '1' : '0';
  const sketchy = selections.includes('sketchy') ? '1' : '0';
  const nsfw = selections.includes('nsfw') ? '1' : '0';
  return `${sfw}${sketchy}${nsfw}`;
}

/**
 * Runs the interactive step-by-step CLI prompt flow.
 * Returns parsed options, download limit, and target directory.
 */
export async function runInteractive(): Promise<{
  options: SearchOptions;
  limit: number;
  downloadDir: string;
}> {
  // Load configuration for defaults (e.g. API key and default directory)
  const config = await loadConfig();

  intro(chalk.bold.bgCyan.black(' WALLGRAB - Wallhaven CLI Downloader '));

  // 1. Query Prompt
  const query = handleCancel(await text({
    message: 'Enter search query (tags, keywords, or leave empty):',
    placeholder: 'e.g. space, anime, nature, -person',
    defaultValue: '',
  }));

  // 2. Categories Prompt (Multi-select)
  const categoriesList = handleCancel(await multiselect({
    message: 'Select categories (spacebar to toggle):',
    options: [
      { value: 'general', label: 'General', hint: 'Default category' },
      { value: 'anime', label: 'Anime / Manga' },
      { value: 'people', label: 'People / Real life' },
    ],
    initialValues: ['general', 'anime', 'people'],
    required: true,
  }));
  const categories = formatCategories(categoriesList);

  // 3. Purity Prompt (Multi-select)
  const purityList = handleCancel(await multiselect({
    message: 'Select purity (SFW/Sketchy/NSFW):',
    options: [
      { value: 'sfw', label: 'SFW (Safe For Work)', hint: 'Clean wallpapers' },
      { value: 'sketchy', label: 'Sketchy', hint: 'Slightly suggestive' },
      { value: 'nsfw', label: 'NSFW (Not Safe For Work)', hint: 'Requires API key' },
    ],
    initialValues: ['sfw'],
    required: true,
  }));
  const purity = formatPurity(purityList);

  // 4. Sorting Prompt
  const sorting = handleCancel(await select({
    message: 'Select sorting method:',
    options: [
      { value: 'date_added', label: 'Date Added (Newest first)' },
      { value: 'relevance', label: 'Relevance (Best match)' },
      { value: 'random', label: 'Random' },
      { value: 'views', label: 'Most Views' },
      { value: 'favorites', label: 'Most Favorites' },
      { value: 'toplist', label: 'Top List' },
    ],
    initialValue: 'date_added',
  }));

  // 5. Conditional: Top Range Prompt (Only if Sorting is Top List)
  let topRange = '';
  if (sorting === 'toplist') {
    const range = handleCancel(await select({
      message: 'Select top list time range:',
      options: [
        { value: '1d', label: '1 Day' },
        { value: '3d', label: '3 Days' },
        { value: '1w', label: '1 Week' },
        { value: '1M', label: '1 Month' },
        { value: '3M', label: '3 Months' },
        { value: '6M', label: '6 Months' },
        { value: '1y', label: '1 Year' },
      ],
      initialValue: '1w',
    }));
    topRange = range;
  }

  // 6. Conditional: Seed Prompt (Only if Sorting is Random)
  let seed = '';
  if (sorting === 'random') {
    const seedInput = handleCancel(await text({
      message: 'Enter seed for random generation (optional):',
      placeholder: 'e.g. a8g9k, or leave blank',
      defaultValue: '',
    }));
    seed = seedInput;
  }

  // 7. Order Prompt
  const order = handleCancel(await select({
    message: 'Select sorting order:',
    options: [
      { value: 'desc', label: 'Descending (Newest/Highest first)' },
      { value: 'asc', label: 'Ascending (Oldest/Lowest first)' },
    ],
    initialValue: 'desc',
  }));

  // 8. Resolution Prompt (Preset + Custom input)
  const resolutionPreset = handleCancel(await select({
    message: 'Minimum resolution requirement:',
    options: [
      { value: 'skip', label: 'Any resolution' },
      { value: '1920x1080', label: '1080p (1920x1080) or higher' },
      { value: '2560x1440', label: '2K (2560x1440) or higher' },
      { value: '3840x2160', label: '4K (3840x2160) or higher' },
      { value: 'custom', label: 'Specify custom resolution' },
    ],
    initialValue: 'skip',
  }));

  let atleast = '';
  if (resolutionPreset === 'custom') {
    const customRes = handleCancel(await text({
      message: 'Enter custom minimum resolution:',
      placeholder: 'e.g. 2560x1080',
      validate: (value) => {
        if (!value || !/^\d+x\d+$/.test(value)) {
          return 'Resolution must be in the format: WIDTHxHEIGHT (e.g. 1920x1080)';
        }
      },
    }));
    atleast = customRes;
  } else if (resolutionPreset !== 'skip') {
    atleast = resolutionPreset;
  }

  // 9. Exact Resolutions Prompt (Optional)
  const resolutions = handleCancel(await text({
    message: 'Specify exact resolutions (optional, comma-separated):',
    placeholder: 'e.g. 1920x1080,1920x1200 or leave blank',
    defaultValue: '',
  }));

  // 10. Aspect Ratios Prompt (Optional)
  const ratios = handleCancel(await text({
    message: 'Specify aspect ratios (optional, comma-separated):',
    placeholder: 'e.g. 16x9,16x10 or leave blank',
    defaultValue: '',
  }));

  // 11. Colors Prompt (Optional)
  const colors = handleCancel(await text({
    message: 'Specify color hex codes (optional, comma-separated, without #):',
    placeholder: 'e.g. 660000,00ff00 or leave blank',
    defaultValue: '',
    validate: (value) => {
      if (value) {
        const parts = value.split(',').map(s => s.trim());
        for (const part of parts) {
          if (!/^[0-9a-fA-F]{6}$/.test(part)) {
            return `Invalid hex color: "${part}". Must be 6 characters without '#' (e.g. 660000)`;
          }
        }
      }
    },
  }));

  // 12. Page Prompt (Number)
  const pageInput = handleCancel(await text({
    message: 'Enter page number to fetch:',
    placeholder: '1',
    defaultValue: '1',
    validate: (value) => {
      if (!value) return 'Please enter a valid page number';
      const num = parseInt(value, 10);
      if (isNaN(num) || num <= 0) {
        return 'Please enter a valid positive number';
      }
    },
  }));
  const page = parseInt(pageInput, 10);

  // 13. Download Limit Prompt
  const limitInput = handleCancel(await text({
    message: 'Number of wallpapers to download:',
    placeholder: '10',
    defaultValue: '10',
    validate: (value) => {
      if (!value) return 'Please enter a number';
      const num = parseInt(value, 10);
      if (isNaN(num) || num < 0) {
        return 'Please enter a non-negative number (0 to download all items)';
      }
    },
  }));
  const limit = parseInt(limitInput, 10);

  // 14. Save Directory Prompt
  const downloadDir = handleCancel(await text({
    message: 'Save directory path:',
    placeholder: config.defaultDir,
    defaultValue: config.defaultDir,
  }));

  // 15. API Key management (If user requested NSFW purity or wants to save it)
  let apiKey = config.apiKey || '';
  const isNsfwSelected = purityList.includes('nsfw');
  
  if (isNsfwSelected && !apiKey) {
    const keyInput = handleCancel(await text({
      message: 'NSFW requires a Wallhaven API Key. Please enter it now:',
      placeholder: 'Your 32-character API key',
      validate: (value) => {
        if (!value) return 'API key is required for NSFW search';
      },
    }));
    apiKey = keyInput;
    
    // Save to configuration file
    await saveConfig({ apiKey });
  } else if (!apiKey) {
    const addKeyConfirm = handleCancel(await select({
      message: 'Would you like to provide a Wallhaven API Key for SFW/Sketchy high-rate limits? (Optional)',
      options: [
        { value: 'no', label: 'No, skip API Key' },
        { value: 'yes', label: 'Yes, enter API Key' },
      ],
      initialValue: 'no',
    }));

    if (addKeyConfirm === 'yes') {
      const keyInput = handleCancel(await text({
        message: 'Enter API Key:',
        placeholder: 'Your API key',
      }));
      if (keyInput) {
        apiKey = keyInput;
        await saveConfig({ apiKey });
      }
    }
  }

  // Update default folder path if it changed
  if (downloadDir !== config.defaultDir) {
    await saveConfig({ defaultDir: downloadDir });
  }

  outro(chalk.green('✓ Prompts collected. Fetching Wallhaven API...'));

  return {
    options: {
      query,
      categories,
      purity,
      sorting,
      order,
      topRange,
      atleast,
      resolutions,
      ratios,
      colors,
      page,
      seed,
      apiKey,
    },
    limit,
    downloadDir,
  };
}

