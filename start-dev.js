#!/usr/bin/env node

import { spawn } from 'child_process';
import path from 'path';

// Start the backend server
const backend = spawn('npx', ['tsx', 'server/index.ts'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: '3001' }
});

// Wait a moment for backend to start
setTimeout(() => {
  // Start the frontend server with correct port configuration and allow all hosts
  const frontend = spawn('npx', ['vite', '--port', '5000', '--host', '0.0.0.0', '--allowed-hosts', 'all'], {
    stdio: 'inherit',
    env: { ...process.env }
  });

  frontend.on('close', (code) => {
    console.log('Frontend process exited with code', code);
    backend.kill();
  });
}, 2000);

backend.on('close', (code) => {
  console.log('Backend process exited with code', code);
});

// Handle process termination
process.on('SIGTERM', () => {
  backend.kill();
  process.exit(0);
});

process.on('SIGINT', () => {
  backend.kill();
  process.exit(0);
});