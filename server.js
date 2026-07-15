// ===== CONVENE BACKEND: server.js =====
// Connects to Mongo and starts the app. Binds to 0.0.0.0 so an iPhone on the
// same wifi can reach it at http://<your-mac-LAN-IP>:4000.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import app from './app.js';

dotenv.config();

const PORT = process.env.PORT || 4000;
// Separate DB on the same local mongod that researxr uses.
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/convene';

mongoose
  .connect(MONGO_URI)
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Convene API running on http://0.0.0.0:${PORT}`);
      console.log('From your iPhone (same wifi) use your Mac LAN IP, e.g. http://192.168.1.11:4000');
    });
  })
  .catch((err) => {
    console.error('MongoDB connection failed', err);
    process.exit(1);
  });
