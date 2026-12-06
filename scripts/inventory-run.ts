// npm run inventory: writes docs/INVENTORY.md from the source code and prints it.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inventory, inventoryMarkdown } from './inventory';

const md = inventoryMarkdown(inventory());
writeFileSync(join(process.cwd(), 'docs', 'INVENTORY.md'), md);
console.log(md);
