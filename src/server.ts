import 'dotenv/config';

import { createProductionApp } from './bootstrap.js';
import { loadConfig } from './lib/config.js';

const config = loadConfig();
const port = config.port;
const { app } = await createProductionApp({
  config,
});

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
