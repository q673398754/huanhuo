import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { seedDemo } from './seed.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dbPath = process.env.DB_PATH || path.join(root, 'data', 'huanhuo.db');
if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });

const app = createApp({ dbPath, staticDir: path.join(root, 'dist') });
if (process.env.SEED === '1') seedDemo(app.locals.db);
const port = Number(process.env.PORT || 3000);

app.listen(port, () => {
  console.log(`换活已启动： http://localhost:${port}`);
});
