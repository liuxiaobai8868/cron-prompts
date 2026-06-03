# cron-prompts

A cross-platform, zero-dependency Node.js cron scheduler that fires **prompt tasks** on a schedule.  
Point it at any LLM CLI, HTTP endpoint, or shell command — it handles the timing.

---

## Features

- **Zero npm dependencies** — pure Node.js 18+, runs anywhere Node does
- **Standard 5-field cron syntax** with `*`, `*/n`, ranges `a-b`, and comma lists
- **Three commands**: `run` (daemon), `list` (inspect next triggers), `test` (one-shot)
- **JSON / JSONC config** (`{{prompt}}` placeholder injection)
- **Graceful shutdown** on SIGINT / SIGTERM
- **Self-contained cron parser** with built-in self-test suite

---

## Quick Start

```bash
# 1. Clone / copy the directory
cd cron-prompts

# 2. Copy the example config to your working directory
cp examples/jobs.json jobs.json

# 3. Edit jobs.json to suit your needs, then:

# List jobs and their next trigger times
node bin/cron-prompts.js list

# Test a job immediately (without waiting for the schedule)
node bin/cron-prompts.js test hello-every-minute

# Start the daemon
node bin/cron-prompts.js run
```

### Global install (optional)

```bash
npm install -g .
cron-prompts list
cron-prompts run
```

---

## Configuration — `jobs.json`

```json
[
  {
    "name":     "daily-brief",
    "schedule": "0 9 * * 1-5",
    "prompt":   "Write a concise morning brief for a software team.",
    "run":      "claude -p \"{{prompt}}\"",
    "enabled":  true
  }
]
```

| Field      | Type    | Required | Description |
|------------|---------|----------|-------------|
| `name`     | string  | yes      | Unique job identifier |
| `schedule` | string  | yes      | 5-field cron expression (see below) |
| `prompt`   | string  | yes      | The prompt text to inject |
| `run`      | string  | yes      | Shell command template; must contain `{{prompt}}` |
| `enabled`  | boolean | no       | Default `true`; set `false` to pause a job |

The file may also use `.jsonc` extension — `//` and `/* */` comments are stripped before parsing.

---

## Cron Syntax

```
┌─────────── minute        (0–59)
│ ┌───────── hour          (0–23)
│ │ ┌─────── day-of-month  (1–31)
│ │ │ ┌───── month         (1–12)
│ │ │ │ ┌─── day-of-week   (0–6, 0=Sunday)
│ │ │ │ │
* * * * *
```

| Pattern     | Meaning |
|-------------|---------|
| `*`         | Every unit |
| `5`         | Exactly 5 |
| `1,3,5`     | 1, 3, and 5 |
| `1-5`       | 1 through 5 inclusive |
| `*/15`      | Every 15 units |
| `0-30/10`   | 0, 10, 20, 30 |

**Examples**

| Expression      | Fires at… |
|-----------------|-----------|
| `* * * * *`     | Every minute |
| `0 * * * *`     | Top of every hour |
| `0 9 * * 1-5`   | 09:00 Mon–Fri |
| `30 18 * * 5`   | 18:30 every Friday |
| `0 0 1 * *`     | Midnight on the 1st of each month |
| `*/5 * * * *`   | Every 5 minutes |

---

## Commands

### `run` — start the scheduler daemon

```bash
node bin/cron-prompts.js run [--config path/to/jobs.json]
```

Runs in the foreground. Each minute it checks which jobs are due and spawns their commands.  
Logs every trigger, output line, and exit code to stdout.  
Stop with **Ctrl+C**.

### `list` — inspect jobs

```bash
node bin/cron-prompts.js list [--config path/to/jobs.json]
```

Prints each job's name, enabled state, schedule, and next trigger timestamp.

### `test` — one-shot execution

```bash
node bin/cron-prompts.js test <job-name> [--config path/to/jobs.json]
```

Runs the named job immediately, regardless of schedule. Useful for verifying your `run` command and prompt before going live.

---

## `{{prompt}}` Placeholder

The `run` field is a shell command template. `{{prompt}}` is replaced with the job's prompt text before execution. Double-quotes inside the prompt are escaped (`\"`).

**Examples**

```json
"run": "echo {{prompt}}"
"run": "claude -p \"{{prompt}}\""
"run": "curl -s https://api.example.com/chat -d \"{\\\"q\\\": \\\"{{prompt}}\\\"}\""
```

For complex prompts or commands, consider writing a wrapper script and calling it:

```json
"run": "bash scripts/run-llm.sh \"{{prompt}}\""
```

---

## Running the self-test

```bash
node lib/cron-parser.js
# cron-parser self-test: all assertions passed.
```

Or via npm:

```bash
npm test
```

---

## License

MIT — Copyright (c) 2026 liuxiaobai

---

---

# cron-prompts（中文说明）

一个跨平台、零依赖的 Node.js 定时调度器，按 cron 表达式定时执行「提示词任务」——把 prompt 喂给任意 LLM CLI、HTTP 端点或 shell 命令。

## 快速上手

```bash
cd cron-prompts
cp examples/jobs.json jobs.json
# 编辑 jobs.json …

# 查看所有任务及下次触发时间
node bin/cron-prompts.js list

# 立即测试某个任务（不等调度时间）
node bin/cron-prompts.js test hello-every-minute

# 启动守护进程（前台运行，Ctrl+C 退出）
node bin/cron-prompts.js run
```

## 配置字段说明

| 字段       | 类型    | 必填 | 说明 |
|------------|---------|------|------|
| `name`     | string  | 是   | 任务唯一标识 |
| `schedule` | string  | 是   | 5 字段 cron 表达式 |
| `prompt`   | string  | 是   | 要注入的提示词 |
| `run`      | string  | 是   | 命令模板，必须含 `{{prompt}}` |
| `enabled`  | boolean | 否   | 默认 `true`，设为 `false` 暂停任务 |

## Cron 语法速查

```
分 时 日 月 周
*  *  *  *  *
```

- `*` 每个单位 · `5` 精确值 · `1,3,5` 枚举 · `1-5` 区间 · `*/15` 步进

## 命令说明

- `run` — 启动调度守护进程，每分钟检查到点任务并执行
- `list` — 列出所有任务及下次触发时间
- `test <名称>` — 立即执行指定任务，验证配置是否正确

## 自测

```bash
node lib/cron-parser.js
# cron-parser self-test: all assertions passed.
```
