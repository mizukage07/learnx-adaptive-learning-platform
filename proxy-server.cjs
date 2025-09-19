#!/usr/bin/env node

const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const { spawn } = require('child_process');

const app = express();
const PORT = 5000;

// Start the backend server
console.log('Starting backend server...');
const backend = spawn('npx', ['tsx', 'server/index.ts'], {
  stdio: 'pipe',
  env: { ...process.env, PORT: '3001' }
});

backend.stdout.on('data', (data) => {
  console.log(`Backend: ${data}`);
});

backend.stderr.on('data', (data) => {
  console.error(`Backend Error: ${data}`);
});

// Start the frontend server
console.log('Starting frontend server...');
const frontend = spawn('npx', ['vite', '--port', '8080', '--host', '0.0.0.0'], {
  stdio: 'pipe',
  env: { ...process.env }
});

frontend.stdout.on('data', (data) => {
  console.log(`Frontend: ${data}`);
});

frontend.stderr.on('data', (data) => {
  console.error(`Frontend Error: ${data}`);
});

// Proxy API calls to backend
app.use('/api', createProxyMiddleware({
  target: 'http://localhost:3001',
  changeOrigin: true
}));

// Proxy everything else to frontend
app.use('/', createProxyMiddleware({
  target: 'http://localhost:8080',
  changeOrigin: true,
  ws: true // Enable WebSocket proxy for HMR
}));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Proxy server running on port ${PORT}`);
  console.log(`Frontend proxied from localhost:8080`);
  console.log(`Backend API proxied from localhost:3001`);
});

// Handle process termination
process.on('SIGTERM', () => {
  backend.kill();
  frontend.kill();
  process.exit(0);
});

process.on('SIGINT', () => {
  backend.kill(); 
  frontend.kill();
  process.exit(0);
});