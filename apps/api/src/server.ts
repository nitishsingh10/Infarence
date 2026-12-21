// Starts the Express app. Tests import app.ts directly so they can use isolated dependencies.

import { app } from "./app.ts";

// Use the hosting platform port or the local development default.
const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log("Infarence API listening on port", port));
