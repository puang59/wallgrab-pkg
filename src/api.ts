// Interface representing the search parameters we can pass to the Wallhaven API
export interface SearchOptions {
  query?: string;
  categories?: string;   // 3-bit binary string (e.g., "111")
  purity?: string;       // 3-bit binary string (e.g., "110")
  sorting?: string;      // e.g. "date_added", "views", "toplist", etc.
  order?: string;        // "desc" or "asc"
  topRange?: string;     // "1d", "3d", "1w", etc.
  atleast?: string;      // "1920x1080"
  resolutions?: string;  // "1920x1080,1920x1200"
  ratios?: string;       // "16x9,16x10"
  colors?: string;       // Hex color code (e.g., "660000")
  page?: number;
  seed?: string;         // Seed for random sorting
  apiKey?: string;
}

// Interface for individual wallpaper metadata returned by the Wallhaven API
export interface Wallpaper {
  id: string;
  url: string;
  path: string;          // Direct URL to the full image
  file_type: string;     // e.g., "image/jpeg", "image/png"
  resolution: string;
  category: string;
  purity: string;
}

// Interface for the API response metadata
export interface ApiResponseMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

// Interface for the full API response
export interface ApiResponse {
  data: Wallpaper[];
  meta: ApiResponseMeta;
}

const BASE_URL = 'https://wallhaven.cc/api/v1/search';

/**
 * Searches wallpapers on Wallhaven using the provided options.
 * Constructs the query URL, performs the request, and returns the response.
 */
export async function searchWallpapers(options: SearchOptions): Promise<ApiResponse> {
  const url = new URL(BASE_URL);

  // Helper to add parameter only if it is present and not equal to "skip"
  const addParam = (key: string, value: string | number | undefined) => {
    if (value !== undefined && value !== null && value !== 'skip' && value !== '') {
      url.searchParams.append(key, String(value));
    }
  };

  // Map and append parameters to the URL
  addParam('q', options.query);
  addParam('categories', options.categories);
  addParam('purity', options.purity);
  addParam('sorting', options.sorting);
  addParam('order', options.order);
  
  // topRange is only valid when sorting is toplist
  if (options.sorting === 'toplist') {
    addParam('topRange', options.topRange);
  }
  
  addParam('atleast', options.atleast);
  addParam('resolutions', options.resolutions);
  addParam('ratios', options.ratios);
  addParam('colors', options.colors);
  addParam('page', options.page);
  
  // seed is only valid when sorting is random
  if (options.sorting === 'random') {
    addParam('seed', options.seed);
  }

  addParam('apikey', options.apiKey);

  // Debug output of constructed URL (helps users see what request is being made)
  // console.log(chalk.gray(`Constructed URL: ${url.toString()}`));

  // Perform the API call using native fetch
  const response = await fetch(url.toString());

  if (!response.ok) {
    throw new Error(`Wallhaven API returned error status: ${response.status} ${response.statusText}`);
  }

  const json = (await response.json()) as ApiResponse;

  // Validate the API response structure
  if (!json || !json.data) {
    throw new Error('Invalid API response format: "data" field is missing.');
  }

  return json;
}
