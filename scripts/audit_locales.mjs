import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SRC_DIR = path.resolve(__dirname, '..', 'src');
const FR_LOCALE = path.resolve(__dirname, '..', 'src', 'locales', 'fr.json');
const EN_LOCALE = path.resolve(__dirname, '..', 'src', 'locales', 'en.json');

function extractLocKeys(fileContent) {
  const regex = /t\(["']([^"']+)["']\)/g;
  const keys = new Set();
  let match;
  while ((match = regex.exec(fileContent)) !== null) {
    keys.add(match[1]);
  }
  return keys;
}

function flattenObject(obj, prefix = '') {
  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      Object.assign(result, flattenObject(value, fullKey));
    } else {
      result[fullKey] = value;
    }
  }
  return result;
}

function keyToLabel(key) {
  // Convert camelCase or snake_case to readable label
  let text = key.replace(/_/g, ' ');
  text = text.replace(/([a-z])([A-Z])/g, '$1 $2');
  text = text.replace(/\b\w/g, c => c.toUpperCase());
  return text;
}

function generateFrEnLabels(key) {
  const label = keyToLabel(key);
  return {
    fr: label,
    en: label
  };
}

function readJson(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(content);
}

function writeJson(filePath, obj) {
  const content = JSON.stringify(obj, null, 2) + '\n';
  fs.writeFileSync(filePath, content, 'utf-8');
  // Validate JSON
  try {
    JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    return true;
  } catch (e) {
    console.error(`Invalid JSON after write for ${filePath}:`, e.message);
    return false;
  }
}

async function main() {
  // Read source files
  const sourceFiles = fs.readdirSync(SRC_DIR)
    .filter(f => f.endsWith('.ts') || f.endsWith('.tsx'))
    .map(f => path.join(SRC_DIR, f))
    .filter(fs.existsSync);

  // Actually, use glob-like recursive search
  const findFiles = (dir) => {
    const results = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        results.push(...findFiles(path.join(dir, entry.name)));
      } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        results.push(path.join(dir, entry.name));
      }
    }
    return results;
  };

  const allFiles = findFiles(SRC_DIR);
  console.log(`Found ${allFiles.length} TypeScript/TSX files`);

  // Extract all t("key") calls from source
  const usedKeys = new Set();
  for (const file of allFiles) {
    try {
      const content = fs.readFileSync(file, 'utf-8');
      const keys = extractLocKeys(content);
      for (const key of keys) {
        usedKeys.add(key);
      }
    } catch (e) {
      // skip
    }
  }
  console.log(`Found ${usedKeys.size} unique t("key") calls`);

  // Read current locales
  const frLocales = readJson(FR_LOCALE);
  const enLocales = readJson(EN_LOCALE);

  // Flatten locale structures to get all existing keys
  const frExisting = new Set(Object.keys(flattenObject(frLocales)));
  const enExisting = new Set(Object.keys(flattenObject(enLocales)));

  console.log(`FR locale has ${frExisting.size} keys, EN locale has ${enExisting.size} keys`);

  // Find missing keys from used keys
  const missingKeys = [...usedKeys].filter(k => !frExisting.has(k) || !enExisting.has(k));
  console.log(`Missing ${missingKeys.length} keys from locales`);

  // Also check for filters.* specifically
  const filterKeys = [...usedKeys].filter(k => k.startsWith('filters.'));
  console.log(`Filter keys used: ${filterKeys.length}`);
  filterKeys.forEach(k => console.log(`  - ${k}`));

  // Add missing keys to both locales
  let addedCount = 0;
  for (const key of missingKeys) {
    const labels = generateFrEnLabels(key);
    const isFilter = key.startsWith('filters.');

    // Add to fr.json
    if (!frExisting.has(key)) {
      const parts = key.split('.');
      let obj = frLocales;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!obj[parts[i]]) obj[parts[i]] = {};
        obj = obj[parts[i]];
      }
      obj[parts[parts.length - 1]] = labels.fr;
      frExisting.add(key);
      addedCount++;
    }

    // Add to en.json
    if (!enExisting.has(key)) {
      const parts = key.split('.');
      let obj = enLocales;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!obj[parts[i]]) obj[parts[i]] = {};
        obj = obj[parts[i]];
      }
      obj[parts[parts.length - 1]] = labels.en;
      enExisting.add(key);
      addedCount++;
    }
  }

  // Write updated locales
  writeJson(FR_LOCALE, frLocales);
  writeJson(EN_LOCALE, enLocales);

  console.log(`Added ${addedCount} missing keys to both locales`);
  console.log(`FR locale now has ${Object.keys(flattenObject(frLocales)).size} keys`);
  console.log(`EN locale now has ${Object.keys(flattenObject(enLocales)).size} keys`);
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});