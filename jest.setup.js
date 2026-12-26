// Node warns once per worker that VM modules are experimental, and prints it on a later turn of the
// event loop. Waiting one turn here keeps it out of the tests that read stderr.
await new Promise(resolve => setImmediate(resolve));
