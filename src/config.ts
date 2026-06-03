import os from 'os';
import path from 'path';
import fs from 'fs-extra';

// Define where we will store the configuration file: ~/.config/wallgrab/config.json
const CONFIG_DIR = path.join(os.homedir(), '.config', 'wallgrab');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

// Interface to represent the structure of our configuration
export interface WallgrabConfig {
  apiKey?: string;
  defaultDir: string;
}

// Default config values
const DEFAULT_CONFIG: WallgrabConfig = {
  apiKey: '',
  defaultDir: path.join(os.homedir(), 'wallpapers'),
};

/**
 * Loads configuration from ~/.config/wallgrab/config.json.
 * If the file doesn't exist, it creates it with default values.
 */
export async function loadConfig(): Promise<WallgrabConfig> {
  try {
    // Ensure the config directory exists
    await fs.ensureDir(CONFIG_DIR);

    // If file doesn't exist, save the default config
    if (!await fs.pathExists(CONFIG_FILE)) {
      await fs.writeJson(CONFIG_FILE, DEFAULT_CONFIG, { spaces: 2 });
      return DEFAULT_CONFIG;
    }

    // Read and parse config
    const config = await fs.readJson(CONFIG_FILE);
    return { ...DEFAULT_CONFIG, ...config };
  } catch (error) {
    // If anything fails, fallback to default config
    return DEFAULT_CONFIG;
  }
}

/**
 * Saves/updates configuration in ~/.config/wallgrab/config.json.
 */
export async function saveConfig(config: Partial<WallgrabConfig>): Promise<void> {
  try {
    await fs.ensureDir(CONFIG_DIR);
    
    // Load existing config to merge changes
    const existingConfig = await loadConfig();
    const updatedConfig = { ...existingConfig, ...config };

    // Write updated config back to file
    await fs.writeJson(CONFIG_FILE, updatedConfig, { spaces: 2 });
  } catch (error) {
    console.error('Failed to save configuration:', error);
  }
}
