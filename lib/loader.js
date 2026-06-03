'use strict';

/**
 * Load and validate jobs from a JSON config file.
 * Supports .json and .jsonc (strips single-line and block comments before parsing).
 */

const fs = require('fs');
const path = require('path');

/**
 * Strip single-line (//) and block (/* … *\/) comments from a JSON string.
 * Simple regex-based approach — does NOT handle comments inside string values,
 * but that edge case is acceptable for a config file.
 */
function stripComments(src) {
  // Remove block comments first, then single-line comments
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

/**
 * Load jobs from a config file path.
 * @param {string} filePath
 * @returns {object[]}  array of validated job objects
 */
function loadJobs(filePath) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Config file not found: ${abs}`);
  }

  const raw = fs.readFileSync(abs, 'utf8');
  const clean = stripComments(raw);
  let data;
  try {
    data = JSON.parse(clean);
  } catch (e) {
    throw new Error(`Failed to parse config file "${abs}": ${e.message}`);
  }

  if (!Array.isArray(data)) {
    throw new Error(`Config file must export a JSON array of jobs.`);
  }

  return data.map((job, i) => validateJob(job, i));
}

/**
 * Validate a single job object. Returns a normalised job.
 */
function validateJob(job, index) {
  const id = job.name ? `"${job.name}"` : `#${index}`;
  const require = (field, type) => {
    if (job[field] === undefined || job[field] === null)
      throw new Error(`Job ${id} is missing required field "${field}"`);
    if (typeof job[field] !== type)
      throw new Error(`Job ${id} field "${field}" must be a ${type}`);
  };

  require('name',     'string');
  require('schedule', 'string');
  require('prompt',   'string');
  require('run',      'string');

  if (!job.run.includes('{{prompt}}')) {
    throw new Error(`Job "${job.name}": "run" must contain {{prompt}} placeholder`);
  }

  return {
    name:     job.name.trim(),
    schedule: job.schedule.trim(),
    prompt:   job.prompt,
    run:      job.run,
    enabled:  job.enabled !== false,  // default true
  };
}

module.exports = { loadJobs };
