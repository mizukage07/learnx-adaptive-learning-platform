#!/usr/bin/env node

const { spawn } = require('child_process');
const path = require('path');

// Start the backend server
const backend = spawn('npx', ['tsx', 'server/index.ts'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: '3001' }
});

// Wait a moment for backend to start
setTimeout(() => {
  // Start the frontend server with correct port configuration
  const frontend = spawn('npx', ['vite', '--port', '5000', '--host', '0.0.0.0'], {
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