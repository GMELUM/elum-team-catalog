import { randomUUID } from 'node:crypto';
import { readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('.', import.meta.url));
const catalogPath = join(root, 'catalog.json');
const sourcePath = join(root, 'source');
const maskPath = join(root, 'Squircle.svg');
const iconSize = 100;
const iconQuality = 80;

async function main() {
    const original = await readFile(catalogPath, 'utf8');
    const catalog = JSON.parse(original);
    const catalogs = [
        { name: 'apps', folder: 'apps', defaults: {} },
        { name: 'partners', folder: 'partners', defaults: {} },
    ];
    const updates = [];
    const created = [];
    const mask = await sharp(maskPath)
        .resize(iconSize, iconSize)
        .png()
        .toBuffer();

    for (const { name, folder, defaults } of catalogs) {
        if (!Array.isArray(catalog[name])) {
            throw new Error(`catalog.json must contain a ${name} array.`);
        }
        const entries = new Map();
        for (const entry of catalog[name]) {
            if (!entry || !['number', 'string'].includes(typeof entry.id)) {
                throw new Error(`Every ${name} entry must have a numeric or string id.`);
            }
            const id = String(entry.id);
            if (entries.has(id)) {
                throw new Error(`Duplicate ${name} id: ${id}.`);
            }
            entries.set(id, entry);
        }

        const directory = join(sourcePath, folder);
        const files = (await readdir(directory, { withFileTypes: true }))
            .filter((entry) => entry.isFile() && /\.png$/i.test(entry.name))
            .map((entry) => entry.name)
            .sort();
        const ids = new Set();

        for (const filename of files) {
            const id = filename.slice(0, -4);
            if (ids.has(id)) {
                throw new Error(`Multiple PNG files for ${name} id: ${id}.`);
            }
            ids.add(id);
            const entry = entries.get(id);

            const input = await readFile(join(directory, filename));
            if ((await sharp(input).metadata()).format !== 'png') {
                throw new Error(`${folder}/${filename} is not a PNG image.`);
            }
            const png = await sharp(input)
                .resize(iconSize, iconSize, { fit: 'cover', position: 'centre' })
                .ensureAlpha()
                .composite([{ input: mask, blend: 'dest-in' }])
                .png({ quality: iconQuality, palette: true, compressionLevel: 9, adaptiveFiltering: true })
                .toBuffer();
            const icon = `data:image/png;base64,${png.toString('base64')}`;
            if (!entry) {
                const numericId = Number(id);
                const newEntry = {
                    id: Number.isSafeInteger(numericId) && String(numericId) === id ? numericId : id,
                    title: '',
                    color: '00000000',
                    new: false,
                    visible: false,
                    ...defaults,
                    icon,
                };
                catalog[name].push(newEntry);
                entries.set(id, newEntry);
                created.push(`${name}/${id}`);
            } else if (entry.icon !== icon) {
                entry.icon = icon;
                updates.push(`${name}/${id}`);
            }
        }
    }

    if (updates.length === 0 && created.length === 0) {
        console.log('No icon changes.');
        return;
    }

    // Finish every image before replacing the catalog, so an error cannot
    // leave it partially updated. Preserve the existing indentation and EOL.
    const indent = original.match(/^[\t ]+(?=")/m)?.[0] ?? '    ';
    const eol = original.includes('\r\n') ? '\r\n' : '\n';
    const trailingEol = original.endsWith('\n') ? eol : '';
    const output = JSON.stringify(catalog, null, indent).replace(/\n/g, eol) + trailingEol;
    const temporaryPath = join(root, `.catalog-${randomUUID()}.tmp`);
    const { mode } = await stat(catalogPath);
    await writeFile(temporaryPath, output, { flag: 'wx', mode });
    try {
        if (await readFile(catalogPath, 'utf8') !== original) {
            throw new Error('catalog.json changed during processing; run the script again.');
        }
        await rename(temporaryPath, catalogPath);
    } finally {
        await rm(temporaryPath, { force: true });
    }
    if (created.length > 0) {
        console.log(`Created catalog entries with visible=false: ${created.join(', ')}.`);
    }
    if (updates.length > 0) {
        console.log(`Updated ${updates.length} icon(s): ${updates.join(', ')}.`);
    }
}

main().catch((error) => {
    console.error(`Failed to update icons: ${error.message}`);
    process.exitCode = 1;
});
