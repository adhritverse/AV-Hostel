import { app } from './app';
import { config } from './config';
import { connectDatabase, disconnectDatabase } from './database';
import { CloudinaryLifecycleService } from './services/cloudinary-lifecycle.service';

async function startServer(): Promise<void> {
  // Connect to database before accepting normal application traffic
  try {
    await connectDatabase();
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown database error';
    console.error(`[${config.appName}] [FATAL] Database initialization failed during startup: ${errorMsg}`);
    process.exit(1);
  }

  CloudinaryLifecycleService.startCleanupWorker();

  const server = app.listen(config.port, () => {
    console.log(`[${config.appName}] Server started in ${config.nodeEnv} mode on port ${config.port}`);
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[FATAL] Port ${config.port} is already in use.`);
    } else {
      console.error(`[FATAL] Server startup error:`, err);
    }
    process.exit(1);
  });

  // Graceful shutdown handling
  let isShuttingDown = false;
  async function handleShutdown(signal: string): Promise<void> {
    if (isShuttingDown) return;
    isShuttingDown = true;

    console.log(`[${config.appName}] Received ${signal}. Shutting down gracefully...`);

    // Ensure shutdown does not hang indefinitely (10s force exit fallback)
    const forceExitTimeout = setTimeout(() => {
      console.error(`[${config.appName}] [FATAL] Graceful shutdown timed out after 10s. Forcing exit.`);
      process.exit(1);
    }, 10000);
    forceExitTimeout.unref();

    try {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) return reject(err);
          console.log(`[${config.appName}] HTTP server closed.`);
          resolve();
        });
      });

      CloudinaryLifecycleService.stopCleanupWorker();
      await disconnectDatabase();
      console.log(`[${config.appName}] Graceful shutdown completed.`);
      process.exit(0);
    } catch (err) {
      console.error(`[${config.appName}] Error during graceful shutdown:`, err);
      process.exit(1);
    }
  }

  process.on('SIGINT', () => {
    void handleShutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void handleShutdown('SIGTERM');
  });
}

// Only start the HTTP listener if not running in a serverless environment (e.g. Vercel)
if (!process.env.VERCEL) {
  void startServer();
}

export default app;
