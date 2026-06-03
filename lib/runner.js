'use strict';

/**
 * Job runner: spawn a shell command with the prompt injected.
 * Uses child_process.spawn; no external deps.
 */

const { spawn } = require('child_process');
const os = require('os');

const isWindows = os.platform() === 'win32';

/**
 * Interpolate {{prompt}} placeholder in a command template.
 * @param {string} template   e.g. 'claude -p "{{prompt}}"'
 * @param {string} prompt
 * @returns {string}
 */
function interpolate(template, prompt) {
  // Escape double-quotes inside prompt to avoid shell injection when embedding in "..."
  const safe = prompt.replace(/"/g, '\\"');
  return template.replace(/\{\{prompt\}\}/g, safe);
}

/**
 * Run a job's command, injecting the prompt.
 * Returns a Promise that resolves with { code, signal }.
 *
 * @param {object} job   { name, run, prompt }
 * @param {function} log  log(message) callback
 * @returns {Promise<{ code: number|null, signal: string|null }>}
 */
function runJob(job, log) {
  const cmd = interpolate(job.run, job.prompt);
  const now = new Date().toISOString();
  log(`[${now}] JOB START  "${job.name}"  cmd: ${cmd}`);

  return new Promise((resolve) => {
    let proc;

    if (isWindows) {
      // On Windows spawn via cmd.exe so that shell builtins (echo, etc.) work
      proc = spawn('cmd.exe', ['/c', cmd], {
        stdio: ['ignore', 'inherit', 'inherit'],
      });
    } else {
      proc = spawn('/bin/sh', ['-c', cmd], {
        stdio: ['ignore', 'inherit', 'inherit'],
      });
    }

    proc.on('error', (err) => {
      log(`[${new Date().toISOString()}] JOB ERROR  "${job.name}"  ${err.message}`);
      resolve({ code: null, signal: null });
    });

    proc.on('close', (code, signal) => {
      log(`[${new Date().toISOString()}] JOB END    "${job.name}"  exit=${code ?? signal}`);
      resolve({ code, signal });
    });
  });
}

module.exports = { runJob, interpolate };
