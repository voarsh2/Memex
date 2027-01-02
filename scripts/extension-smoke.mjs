#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';

const execFileAsync = promisify(execFile);
const extensionDir = path.resolve(process.argv[2] ?? path.join(process.cwd(), 'extension'));
const skipPopup = process.argv.includes('--skip-popup');
const edgeCandidates = [
  process.env.EDGE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);
const edgePath = edgeCandidates.find((candidate) => fs.existsSync(candidate));
if (!edgePath) throw new Error(`Microsoft Edge not found. Tried: ${edgeCandidates.join(', ')}`);
if (!fs.existsSync(path.join(extensionDir, 'manifest.json'))) {
  throw new Error(`Unpacked extension manifest not found: ${extensionDir}`);
}
const manifest = JSON.parse(fs.readFileSync(path.join(extensionDir, 'manifest.json'), 'utf8'));
const workerPath = manifest.background?.service_worker;
const workerPathNormalized = workerPath?.replace(/^\/+/, '').replace(/\\/g, '/');
if (!workerPath) throw new Error('Manifest has no background.service_worker');

const evidenceRoot = path.join(process.cwd(), 'tmp', 'extension-smoke');
fs.mkdirSync(evidenceRoot, { recursive: true });
const runId = new Date().toISOString().replace(/[:.]/g, '-');
const runDir = path.join(evidenceRoot, runId);
fs.mkdirSync(runDir, { recursive: true });
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'memex-edge-smoke-'));

function normalizedUrlPath(url) {
  try {
    return decodeURIComponent(new URL(url).pathname.replace(/^\/+/, '')).replace(/\\/g, '/');
  } catch {
    return '';
  }
}
function isExpectedWorker(target) {
  return target?.type === 'service_worker' &&
    normalizedUrlPath(target.url) === workerPathNormalized;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });
}

async function waitForJson(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return await response.json();
      lastError = new Error(`${response.status} ${response.statusText}`);
    } catch (error) {
      lastError = error;
    }
    await delay(250);
  }
  throw new Error(`Timed out waiting for ${url}: ${lastError?.message ?? 'unknown error'}`);
}

const port = await freePort();
const browser = spawn(edgePath, [
  `--remote-debugging-port=${port}`,
  '--remote-debugging-address=127.0.0.1',
  `--user-data-dir=${profileDir}`,
  `--load-extension=${extensionDir}`,
  `--disable-extensions-except=${extensionDir}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-background-networking',
  '--disable-component-update',
  '--disable-default-apps',
  '--disable-sync',
  '--enable-logging=stderr',
  '--v=1',
  '--edge-skip-compat-layer-relaunch',
  'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });

const browserOutput = [];
const recordBrowserOutput = (stream, label) => {
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    const text = String(chunk);
    browserOutput.push(`[${label}] ${text}`);
  });
};
recordBrowserOutput(browser.stdout, 'stdout');
recordBrowserOutput(browser.stderr, 'stderr');

let ws;
const messages = new Map();
let nextId = 1;
const targets = new Map();
const sessions = new Map();
const events = [];
const errors = [];
const extensionErrors = [];
const attachedTargets = new Map();
const attachingTargets = new Map();
let extensionId = null;

function addEvent(type, data) {
  events.push({ at: new Date().toISOString(), type, ...data });
}
function addError(type, data) {
  const error = { at: new Date().toISOString(), type, ...data };
  errors.push(error);
  if (data.extensionTarget && type !== 'profile-cleanup-failed') extensionErrors.push(error);
}
function targetForSession(sessionId) {
  const targetId = sessions.get(sessionId)?.targetId;
  return targetId ? targets.get(targetId) : undefined;
}
function isMemexTarget(target) {
  return isExpectedWorker(target) ||
    (extensionId && target?.url?.startsWith(`chrome-extension://${extensionId}/`));
}
function send(method, params = {}, sessionId) {
  const id = nextId++;
  const message = { id, method, params };
  if (sessionId) message.sessionId = sessionId;
  return new Promise((resolve, reject) => {
    messages.set(id, { resolve, reject });
    ws.send(JSON.stringify(message));
    setTimeout(() => {
      if (messages.has(id)) {
        messages.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }
    }, 10000).unref();
  });
}

function handleMessage(raw) {
  const message = JSON.parse(raw.toString());
  if (message.id && messages.has(message.id)) {
    const pending = messages.get(message.id);
    messages.delete(message.id);
    if (message.error) pending.reject(new Error(`${message.error.code}: ${message.error.message}`));
    else pending.resolve(message.result);
    return;
  }
  if (message.method === 'Target.targetCreated') {
    const info = message.params.targetInfo;
    targets.set(info.targetId, info);
    addEvent('target-created', { target: info });
    if (isExpectedWorker(info) || (extensionId && isMemexTarget(info))) {
      attachTarget(info).catch((error) => addError('attach-failed', { message: error.message, target: info }));
    }
  } else if (message.method === 'Target.targetInfoChanged') {
    const info = message.params.targetInfo;
    targets.set(info.targetId, info);
    addEvent('target-info-changed', { target: info });
  } else if (message.method === 'Target.targetDestroyed') {
    addEvent('target-destroyed', message.params);
    targets.delete(message.params.targetId);
    attachedTargets.delete(message.params.targetId);
  } else if (message.method === 'Runtime.exceptionThrown') {
    const detail = message.params.exceptionDetails;
    const target = targetForSession(message.sessionId);
    addError('runtime-exception', { sessionId: message.sessionId, target, extensionTarget: isMemexTarget(target), text: detail.text, exception: detail.exception?.description, url: detail.url, lineNumber: detail.lineNumber, columnNumber: detail.columnNumber });
  } else if (message.method === 'Runtime.consoleAPICalled') {
    const args = (message.params.args ?? []).map((arg) => arg.value ?? arg.unserializableValue ?? arg.description ?? arg.type);
    const target = targetForSession(message.sessionId);
    addEvent('console', { sessionId: message.sessionId, target, extensionTarget: isMemexTarget(target), type: message.params.type, args });
  } else if (message.method === 'Log.entryAdded') {
    const entry = message.params.entry;
    const target = targetForSession(message.sessionId);
    const item = { sessionId: message.sessionId, target, extensionTarget: isMemexTarget(target), level: entry.level, source: entry.source, text: entry.text, url: entry.url, lineNumber: entry.lineNumber };
    if (entry.level === 'error' || entry.level === 'warning') addError('log-entry', item);
    else addEvent('log-entry', item);
  } else if (message.method === 'Runtime.executionContextCreated') {
    addEvent('execution-context-created', { sessionId: message.sessionId, context: message.params.context });
  }
}

async function attachTarget(info) {
  if (attachedTargets.has(info.targetId)) return attachedTargets.get(info.targetId).sessionId;
  if (attachingTargets.has(info.targetId)) return attachingTargets.get(info.targetId);

  const attachment = (async () => {
    const attached = await send('Target.attachToTarget', { targetId: info.targetId, flatten: true });
    const sessionId = attached.sessionId;
    sessions.set(sessionId, { targetId: info.targetId });
    attachedTargets.set(info.targetId, { sessionId, target: info });
    await send('Runtime.enable', {}, sessionId);
    await send('Log.enable', {}, sessionId);
    await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sessionId).catch(() => {});
    addEvent('target-attached', { target: info, sessionId });
    return sessionId;
  })();

  attachingTargets.set(info.targetId, attachment);
  try {
    return await attachment;
  } finally {
    attachingTargets.delete(info.targetId);
  }
}

async function evaluate(sessionId, expression, awaitPromise = true) {
  const result = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture: true }, sessionId);
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text ?? 'Runtime evaluation failed');
  return result.result?.value;
}

async function waitForTarget(targetId, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const target = targets.get(targetId);
    if (target) return target;
    await delay(100);
  }
  throw new Error(`Timed out waiting for target ${targetId}`);
}

async function readBootState(sessionId) {
  return evaluate(sessionId, `(() => {
    const state = {
      bgModules: Boolean(globalThis.bgModules),
      storageMan: Boolean(globalThis.storageMan),
      serverStorage: Boolean(globalThis.serverStorage),
      persistentStorageManager: Boolean(globalThis.persistentStorageManager),
      setStorageLoggingEnabled: typeof globalThis.setStorageLoggingEnabled === 'function',
      normalizeUrl: typeof globalThis.normalizeUrl === 'function',
    };
    return { ...state, complete: Object.values(state).every(Boolean) };
  })()`);
}

async function waitForBoot(sessionId, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  let state;
  while (Date.now() < deadline) {
    try {
      state = await readBootState(sessionId);
      if (state?.complete) return state;
    } catch {
      // The worker can be replaced while its startup promise is settling.
    }
    await delay(250);
  }
  return state ?? { complete: false };
}

async function waitForRenderedApp(sessionId, expectedHash, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let state;
  while (Date.now() < deadline) {
    try {
      state = await evaluate(sessionId, `(() => {
        const app = document.getElementById('app');
        const appText = app?.innerText?.trim() ?? '';
        const crashIndicators = [
          'The extension page has crashed.',
          'Error message:',
          'Uncaught ',
        ];
        const crashMessage = crashIndicators.find((indicator) => appText.includes(indicator)) ?? null;
        return {
          url: location.href,
          hash: location.hash,
          expectedHash: ${JSON.stringify(expectedHash)},
          routeMatched: location.hash === ${JSON.stringify(expectedHash)},
          readyState: document.readyState,
          title: document.title,
          hasApp: Boolean(app),
          appText,
          appTextLength: appText.length,
          bodyTextLength: document.body?.innerText?.trim().length ?? 0,
          crashed: Boolean(crashMessage),
          crashMessage,
        };
      })()`);
      if (
        state?.readyState === 'complete' &&
        state?.hasApp &&
        state?.appTextLength > 0 &&
        state?.routeMatched
      ) {
        return state;
      }
    } catch {
      // The document can still be loading or be replaced by the SPA router.
    }
    await delay(250);
  }
  return state ?? {
    expectedHash,
    routeMatched: false,
    readyState: 'unknown',
    hasApp: false,
    appText: '',
    appTextLength: 0,
    crashed: false,
    crashMessage: null,
  };
}

async function stopBrowser() {
  if (!browser.pid) return;
  if (process.platform === 'win32') {
    await execFileAsync('taskkill', ['/PID', String(browser.pid), '/T', '/F']).catch(() => {});
  } else {
    browser.kill('SIGTERM');
  }
  await delay(750);
}

let result = 'unknown';
let indexedDb;
let bootState;
let popupTarget;
let popupState;
let outboxPersistence;
try {
  const version = await waitForJson(`http://127.0.0.1:${port}/json/version`);
  ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
  ws.on('message', handleMessage);
  await send('Target.setDiscoverTargets', { discover: true });
  const existing = await send('Target.getTargets');
  for (const info of existing.targetInfos) {
    targets.set(info.targetId, info);
    if (isExpectedWorker(info)) await attachTarget(info);
  }
  await delay(3000);

  const workerSessions = [...sessions.entries()]
    .map(([sessionId, { targetId }]) => ({ sessionId, target: targets.get(targetId) }))
    .filter(({ target }) => target?.type === 'service_worker' && isMemexTarget(target));
  const uniqueWorkerSessions = [...new Map(workerSessions.map((item) => [item.target.targetId, item])).values()];
  if (uniqueWorkerSessions.length === 0) {
    addError('no-service-worker', {
      message: 'No extension service_worker target appeared after launch.',
      extensionTargets: [...targets.values()].filter(isMemexTarget),
    });
    result = 'blocked-no-service-worker';
  } else {
    extensionId = new URL(uniqueWorkerSessions[0].target.url).hostname;
    for (const { sessionId, target } of uniqueWorkerSessions) {
      indexedDb = await evaluate(sessionId, `(() => {
        const api = indexedDB;
        if (!api) return { available: false, reason: 'indexedDB missing' };
        return new Promise((resolve) => {
          const list = typeof api.databases === 'function' ? api.databases() : Promise.resolve([]);
          list.then(async (databases) => {
            const databaseList = databases.map((db) => ({ name: db.name, version: db.version }));
            const product = databaseList.find((db) => db.name === 'memex');
            let productStores = null;

            if (product) {
              await new Promise((finish) => {
                const open = api.open('memex');
                open.onerror = () => finish();
                open.onsuccess = () => {
                  productStores = [...open.result.objectStoreNames];
                  open.result.close();
                  finish();
                };
              });
            }

            const probeName = '__memex_extension_smoke__' + Date.now();
            const probe = await new Promise((finish) => {
              const open = api.open(probeName, 1);
              open.onerror = () => finish({
                writeRead: false,
                reason: String(open.error || 'indexedDB.open failed'),
              });
              open.onupgradeneeded = () => {
                open.result.createObjectStore('smoke', { keyPath: 'id' });
              };
              open.onsuccess = () => {
                const db = open.result;
                const write = db.transaction('smoke', 'readwrite');
                write.objectStore('smoke').put({ id: 'probe', value: 'ok' });
                write.onerror = () => finish({
                  writeRead: false,
                  reason: String(write.error || 'indexedDB write failed'),
                });
                write.oncomplete = () => {
                  const read = db.transaction('smoke', 'readonly');
                  const request = read.objectStore('smoke').get('probe');
                  request.onerror = () => finish({
                    writeRead: false,
                    reason: String(request.error || 'indexedDB read failed'),
                  });
                  request.onsuccess = () => {
                    const writeRead = request.result?.value === 'ok';
                    db.close();
                    const cleanup = api.deleteDatabase(probeName);
                    cleanup.onsuccess = () => finish({ writeRead });
                    cleanup.onerror = () => finish({
                      writeRead,
                      cleanupError: String(cleanup.error || 'indexedDB cleanup failed'),
                    });
                  };
                };
              };
            });

            resolve({
              available: true,
              databases: databaseList,
              productDatabase: product ?? null,
              productStores,
              probe,
            });
          }).catch((error) => resolve({
            available: false,
            reason: String(error && error.message || error),
          }));
        });
      })()`);
      addEvent('indexeddb-inspection', { target, indexedDb });
      if (!indexedDb?.available) addError('indexeddb-unavailable', { target, indexedDb });

      bootState = await waitForBoot(sessionId);
      addEvent('boot-state', { target, bootState });
      if (!bootState?.complete) {
        addError('boot-incomplete', {
          target,
          message: 'The service worker exists, but background main() did not publish all boot globals.',
          bootState,
        });
      }

      const progressKey = `youtube:extension-smoke-${runId}`;
      const progressProbe = await evaluate(
        sessionId,
        `(async () => {
          const collection =
            globalThis.storageMan.registry.collections.consumptionProgress;
          if (!collection) return { collection: false };
          const progress = {
            kind: 'video',
            resourceKey: ${JSON.stringify(progressKey)},
            positionSeconds: 42,
            furthestSeconds: 75,
            durationSeconds: 120,
            completed: false,
            updatedAt: Date.now(),
          };
          await globalThis.bgModules.consumptionProgress.storage.setVideo(progress);
          const stored =
            await globalThis.bgModules.consumptionProgress.storage.getVideo({
              resourceKey: ${JSON.stringify(progressKey)},
            });
          await globalThis.bgModules.consumptionProgress.storage.delete({
            resourceKey: ${JSON.stringify(progressKey)},
          });
          const removed =
            await globalThis.bgModules.consumptionProgress.storage.getVideo({
              resourceKey: ${JSON.stringify(progressKey)},
            });
          return { collection: true, stored, removed };
        })()`,
      );
      const progressSmoke = {
        target,
        progressProbe,
        passed:
          progressProbe?.collection === true &&
          progressProbe?.stored?.resourceKey === progressKey &&
          progressProbe?.stored?.positionSeconds === 42 &&
          progressProbe?.removed == null,
      };
      addEvent('consumption-progress-smoke', progressSmoke);
      if (!progressSmoke.passed) {
        addError('consumption-progress-failed', {
          target,
          message:
            'The consumptionProgress collection could not be created, written, read, or deleted in the real extension.',
          progressProbe,
        });
      }
    }

    // Exercise the production storage and its sync queue. A unique
    // settings key keeps this probe isolated; the profile is disposable.
    const initialWorker = uniqueWorkerSessions[0];
    const outboxProbeKey = `@memex-extension-smoke/${runId}`;
    const outboxProbeValue = `persisted/${runId}`;
    const probeExpression = `(async () => {
        const key = ${JSON.stringify(outboxProbeKey)};
        const actions = await globalThis.storageMan.backend.dexieInstance
          .table('personalCloudAction').toArray();
        const queued = actions.find((row) => JSON.stringify(row.action).includes(key));
        const change = queued ? { sequence: queued.id } : null;
        const record = await globalThis.storageMan
          .collection('settings')
          .findObject({ key });
        return { change: change ?? null, record: record ?? null };
      })()`;
    // Changes are only queued once an account has been used, which gives the
    // device an ID. Nobody is signed in, so the queue keeps what it gets
    await evaluate(
      initialWorker.sessionId,
      `globalThis.bgModules.personalCloud.deviceId = 'smoke'; true`,
    );
    await evaluate(
      initialWorker.sessionId,
      `globalThis.storageMan.collection('settings').createObject(${JSON.stringify({ key: outboxProbeKey, value: outboxProbeValue })}).then(() => true)`,
    );
    const mutationResult = await evaluate(initialWorker.sessionId, probeExpression);
    if (!mutationResult?.change) {
      throw new Error('A watched write did not reach the sync queue');
    }

    await evaluate(
      initialWorker.sessionId,
      `(async () => {
        const db = globalThis.storageMan.backend.dexieInstance;
        db.close();
        await db.open();
        return true;
      })()`,
    );
    const closeReopenResult = await evaluate(initialWorker.sessionId, probeExpression);
    if (closeReopenResult?.record?.value !== outboxProbeValue || !closeReopenResult?.change) {
      throw new Error('Record or change lost after closing and reopening Dexie');
    }

    await evaluate(
      initialWorker.sessionId,
      `setTimeout(() => chrome.runtime.reload(), 50); true`,
      false,
    );
    const restartDeadline = Date.now() + 20000;
    let restartedWorker;
    let restartedBootState;
    while (Date.now() < restartDeadline) {
      restartedWorker = [...sessions.entries()]
        .map(([sessionId, { targetId }]) => ({
          sessionId,
          target: targets.get(targetId),
        }))
        .find(
          ({ sessionId, target }) =>
            target?.type === 'service_worker' &&
            isExpectedWorker(target) &&
            target.targetId !== initialWorker.target.targetId &&
            attachedTargets.has(target.targetId) &&
            sessionId,
        );
      if (restartedWorker) {
        restartedBootState = await waitForBoot(restartedWorker.sessionId, 1000)
        if (restartedBootState.complete) break;
      }
      await delay(200);
    }
    if (!restartedWorker) {
      throw new Error('Extension service worker did not restart after chrome.runtime.reload()');
    }
    if (!restartedBootState?.complete) {
      throw new Error(`The restarted worker did not finish starting: ${JSON.stringify(restartedBootState)}`);
    }

    const recoveredOutbox = await evaluate(restartedWorker.sessionId, probeExpression);
    outboxPersistence = {
      mutation: mutationResult,
      recoveredAfterCloseReopen: closeReopenResult,
      recoveredAfterWorkerRestart: recoveredOutbox,
      passed:
        recoveredOutbox?.record?.value === outboxProbeValue &&
        recoveredOutbox?.change?.sequence === mutationResult.change.sequence,
    };
    addEvent('outbox-persistence-smoke', {
      target: restartedWorker.target,
      outboxPersistence,
    });
    if (!outboxPersistence.passed) {
      addError('outbox-persistence-failed', {
        target: restartedWorker.target,
        message: 'The record or its queued change was not recovered after the worker restarted.',
        outboxPersistence,
      });
    }

    if (!skipPopup && manifest.action?.default_popup) {
      const created = await send('Target.createTarget', {
        url: `chrome-extension://${extensionId}/${manifest.action.default_popup.replace(/^\/+/, '')}`,
        background: false,
      });
      popupTarget = await waitForTarget(created.targetId);
      const popupSessionId = await attachTarget(popupTarget);
      popupState = await waitForRenderedApp(popupSessionId, '');
      addEvent('popup-smoke', {
        target: popupTarget,
        sessionId: popupSessionId,
        popupState,
      });
      if (
        !popupState?.hasApp ||
        popupState.readyState !== 'complete' ||
        popupState.appTextLength === 0 ||
        popupState.crashed
      ) {
        addError('popup-startup-failed', {
          target: popupTarget,
          message: 'Popup did not render application text without a crash screen.',
          popupState,
        });
      }
    }

    const blockingErrors = errors.filter((error) => error.type !== 'profile-cleanup-failed');
    result = blockingErrors.length
      ? 'worker-present-with-errors'
      : 'worker-present-no-captured-errors';
  }
} catch (error) {
  addError('cdp-attach-failed', { message: error.message, stack: error.stack });
  result = 'blocked-cdp-attach';
} finally {
  if (ws?.readyState === WebSocket.OPEN) ws.close();
  await stopBrowser();
  try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch (error) { addError('profile-cleanup-failed', { message: error.message }); }
}

const report = {
  result,
  skipPopup,
  extensionDir,
  manifestPath: path.join(extensionDir, 'manifest.json'),
  workerPath,
  extensionId,
  popupTarget,
  popupState,
  edgePath,
  port,
  runDir,
  targets: [...targets.values()],
  sessions: [...sessions.entries()].map(([sessionId, { targetId }]) => ({ sessionId, target: targets.get(targetId) })),
  errors,
  extensionErrors,
  indexedDb,
  bootState,
  outboxPersistence,
  events,
  browserOutput,
};
fs.writeFileSync(path.join(runDir, 'report.json'), JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(runDir, 'edge.log'), browserOutput.join(''));
const blockingErrors = errors.filter((error) => error.type !== 'profile-cleanup-failed');
console.log(JSON.stringify({ result, runDir, serviceWorkers: report.sessions.length, extensionErrors: extensionErrors.length, errors: errors.length, blockingErrors: blockingErrors.length, targets: report.targets.length }, null, 2));
console.log(`Evidence: ${runDir}`);
process.exitCode = blockingErrors.length === 0 && result === 'worker-present-no-captured-errors' ? 0 : 2;
