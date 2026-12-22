// Starts the Express app. Unit tests import app.ts. Browser tests launch the compiled server.

import { app } from "./app.ts";

// Use the hosting platform port or the local development default.
const port = Number(process.env.PORT ?? 4000);

// Leave platform binding unchanged unless an explicit interface is requested.
app.listen({ port, host: process.env.API_HOST }, () => {
  console.log("Infarence API listening on port", port);
});
