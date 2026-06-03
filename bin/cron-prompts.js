#!/usr/bin/env node
'use strict';

/**
 * cron-prompts CLI
 *
 * Commands:
 *   run   [--config <path>]   Start the scheduler daemon (foreground)
 *   list  [--config <path>]   Show jobs and their next trigger times
 *   test  <name> [--config <path>]   Run a job immediately (one-shot)
 */

const path = require('path');
const { loadJobs }            = require('../lib/loader');
const { parseCron, matchesCron, nextTrigger } = require('../lib/cron-parser');
const { runJob }              = require('../lib/runner');

// ──────────────────────────────────────────────
//  Helpers
// ──────────────────────────────────────────────

function log(msg) {
  process.stdout.write(msg + '\n');
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const result = { command: null, jobName: null, config: 'jobs.json' };

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--config' || a === '-c') {
      result.config = args[++i] || 'jobs.json';
    } else if (!result.command) {
      result.command = a;
    } else if (!result.jobName) {
      result.jobName = a;
    }
  }
  return result;
}

function printUsage() {
  log(`
cron-prompts — zero-dependency cron scheduler for prompt tasks

Usage:
  cron-prompts run   [--config <path>]           Start scheduler daemon
  cron-prompts list  [--config <path>]           List jobs + next trigger
  cron-prompts test  <job-name> [--config <path>]  Run a job immediately

Options:
  --config, -c <path>   Path to jobs config file (default: jobs.json)
`.trim());
}

// ──────────────────────────────────────────────
//  Commands
// ──────────────────────────────────────────────

/** cron-prompts list */
function cmdList(configPath) {
  const jobs = loadJobs(configPath);
  const now = new Date();
  const pad = (s, n) => s.padEnd(n);

  log('');
  log(pad('NAME', 24) + pad('ENABLED', 10) + pad('SCHEDULE', 20) + 'NEXT TRIGGER');
  log('-'.repeat(80));

  for (const job of jobs) {
    let next = '—';
    if (job.enabled) {
      try {
        const d = nextTrigger(job.schedule, now);
        next = d ? d.toISOString().replace('T', ' ').slice(0, 16) : 'never';
      } catch (e) {
        next = `ERROR: ${e.message}`;
      }
    } else {
      next = 'disabled';
    }
    log(pad(job.name, 24) + pad(job.enabled ? 'yes' : 'no', 10) + pad(job.schedule, 20) + next);
  }
  log('');
}

/** cron-prompts test <name> */
async function cmdTest(configPath, jobName) {
  if (!jobName) {
    log('Error: "test" requires a job name. Example: cron-prompts test my-job');
    process.exit(1);
  }
  const jobs = loadJobs(configPath);
  const job = jobs.find(j => j.name === jobName);
  if (!job) {
    log(`Error: no job named "${jobName}". Run "cron-prompts list" to see available jobs.`);
    process.exit(1);
  }
  log(`Running job "${job.name}" immediately...`);
  await runJob(job, log);
}

/** cron-prompts run  — foreground daemon */
function cmdRun(configPath) {
  let jobs;
  try {
    jobs = loadJobs(configPath);
  } catch (e) {
    log(`Error loading config: ${e.message}`);
    process.exit(1);
  }

  const enabledJobs = jobs.filter(j => j.enabled);
  if (enabledJobs.length === 0) {
    log('No enabled jobs found. Exiting.');
    process.exit(0);
  }

  log(`[${new Date().toISOString()}] cron-prompts started — ${enabledJobs.length} job(s) active`);
  for (const j of enabledJobs) log(`  · ${j.name}  (${j.schedule})`);
  log('Press Ctrl+C to stop.\n');

  // Pre-parse all schedules; catch errors early
  const parsed = {};
  for (const job of enabledJobs) {
    try {
      parsed[job.name] = parseCron(job.schedule);
    } catch (e) {
      log(`Error parsing schedule for job "${job.name}": ${e.message}. Skipping.`);
    }
  }

  // Tick every minute, aligned to the start of the next whole minute
  let tickTimer;
  const tick = () => {
    const now = new Date();
    // Log tick at debug level (uncomment if you want verbose heartbeat)
    // log(`[${now.toISOString()}] tick`);

    for (const job of enabledJobs) {
      if (!parsed[job.name]) continue;
      if (matchesCron(parsed[job.name], now)) {
        // Fire and forget; errors are logged inside runJob
        runJob(job, log).catch(err => log(`Unhandled error in job "${job.name}": ${err.message}`));
      }
    }

    // Schedule next tick at the start of the following minute
    const ms = 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds());
    tickTimer = setTimeout(tick, ms);
  };

  // Align first tick to next minute boundary
  const now = new Date();
  const msToNextMinute = 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds());
  tickTimer = setTimeout(tick, msToNextMinute);

  // Graceful shutdown
  const shutdown = () => {
    clearTimeout(tickTimer);
    log(`\n[${new Date().toISOString()}] cron-prompts stopped.`);
    process.exit(0);
  };
  process.on('SIGINT',  shutdown);
  process.on('SIGTERM', shutdown);
}

// ──────────────────────────────────────────────
//  Entry point
// ──────────────────────────────────────────────

async function main() {
  const { command, jobName, config } = parseArgs(process.argv);
  const configPath = path.resolve(config);

  switch (command) {
    case 'run':
      cmdRun(configPath);
      break;
    case 'list':
      cmdList(configPath);
      break;
    case 'test':
      await cmdTest(configPath, jobName);
      break;
    case null:
    case undefined:
    case '--help':
    case '-h':
    case 'help':
      printUsage();
      break;
    default:
      log(`Unknown command: "${command}"`);
      printUsage();
      process.exit(1);
  }
}

main().catch(err => {
  log(`Fatal: ${err.message}`);
  process.exit(1);
});
