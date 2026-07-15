// Global test setup. With 100+ Mongoose models registered, building autoIndexes
// across every collection on each test-DB connect is the dominant cost in the
// per-file beforeAll hooks. Tests assert behaviour, not index enforcement, so we
// turn autoIndex off globally for the test run to keep setup fast and the suite
// reliably under its timeouts.
import mongoose from 'mongoose';

mongoose.set('autoIndex', false);
