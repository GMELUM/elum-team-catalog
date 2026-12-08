# Apps and partners catalog

Rebuild the catalog icons with Node.js 20.9 or newer:

```sh
npm install
npm run icons
```

Place PNG files in `source/apps/` or `source/partners/`, naming each file after
its catalog entry ID (for example, `source/apps/7798122.png` or
`source/partners/54848614.png`). The script creates 100 × 100 PNG icons at
quality 80, crops rectangular images to a centered square, and applies
`Squircle.svg` as an alpha mask with transparent corners. It stores each icon as
`data:image/png;base64,...` in the matching `apps[].icon` or
`partners[].icon` field in `catalog.json`.
PNG quality controls palette quantization; transparent corners are preserved.

For a new ID, the script appends an entry to the matching array with
`visible: false`, `new: false`, an empty `title`, transparent
`color: "00000000"`, and the generated icon. New partner entries also receive
the same fields as app entries. Numeric IDs are stored as numbers when they can
be represented exactly.

Catalog entries may also set an optional positive integer `position`. Apps and
partners are ordered by `position` ascending when present; entries without one
follow positioned entries and retain the default order (new entries first,
then higher IDs). For example, set `position: 1`, `2`, and `3` to order three
services explicitly. The icon generator preserves this field on existing entries.

Existing entries retain all fields except their icons. Entries without a
matching PNG are unchanged. Existing WebP files are ignored. The catalog is
replaced only after all PNG images have been processed successfully. Running
the script again with unchanged inputs does not rewrite it.
