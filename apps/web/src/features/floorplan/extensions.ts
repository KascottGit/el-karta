import { devicesExtension } from '@/features/devices/extension';
import { furnishingExtension } from '@/features/furnishing/extension';
import { linkedExtension } from '@/features/linked/extension';
import { photosExtension } from '@/features/photos/extension';
import { powerExtension } from '@/features/power/extension';
import { searchExtension } from '@/features/search/extension';
import { suggestionsExtension } from '@/features/suggestions/extension';
import { aiImportExtension } from './ai-import/extension';
import { alignExtension } from './align/extension';
import { areasExtension } from './areas/extension';
import { backgroundExtension } from './background/extension';
import { baseExtension } from './canvas/base-extension';
import type { EditorExtension } from './canvas/extension';
import { devExtension } from './dev/extension';
import { gridExtension } from './grid/extension';
import { openingsExtension } from './openings/extension';
import { wallsExtension } from './walls/extension';

/** Every feature folder that adds tools, actions, handles, panels or canvas content, one line each. */
export const extensions: readonly EditorExtension[] = [
  baseExtension,
  areasExtension,
  wallsExtension,
  openingsExtension,
  devicesExtension,
  furnishingExtension,
  powerExtension,
  linkedExtension,
  searchExtension,
  backgroundExtension,
  alignExtension,
  photosExtension,
  gridExtension,
  suggestionsExtension,
  aiImportExtension,
  ...(import.meta.env.DEV ? [devExtension] : []),
];
