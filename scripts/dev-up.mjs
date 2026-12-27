// Fires up the development setup: Supabase, then the web app. See README in
// supabase/.
//
//   npm run dev:up                  start whatever is not running
//   npm run dev:up -- --restart     also restart Supabase, as a new function needs
//   npm run dev:up -- --watch       also rebuild the web app as files change
//
// Supabase runs where Docker does: on this machine, or on the machine named in
// dev-up.local.json ({ "ssh": "host", "dir": "/path/there" }), to which
// supabase/ is copied and whose ports are forwarded here
import { spawn, spawnSync } from 'child_process'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { connect } from 'net'

process.chdir(new URL('..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'))

const API = 54321
const DB = 54322
const SERVER_JSON = 'web/public/server.json'
const flags = new Set(process.argv.slice(2))
const remote = existsSync('dev-up.local.json')
    ? JSON.parse(readFileSync('dev-up.local.json', 'utf8'))
    : null
// Windows' own, which reads the same hosts as the terminal does
const windowsSsh = 'C:/Windows/System32/OpenSSH/'
const ssh = (name) =>
    process.platform === 'win32' ? `${windowsSsh}${name}.exe` : name

function run(command, args, options = {}) {
    const result = spawnSync(command, args, { stdio: 'inherit', ...options })
    if (result.status !== 0) {
        console.error(`Failed: ${command} ${args.join(' ')}`)
        process.exit(1)
    }
    return result
}

/** Runs a shell script where Supabase is, returning what it prints */
function there(script) {
    const [command, args, input] = remote
        ? [
              ssh('ssh'),
              ['-o', 'BatchMode=yes', remote.ssh, 'bash -s'],
              `cd '${remote.dir}' || exit 1\n${script}`,
          ]
        : [script, [], undefined]
    return run(command, args, {
        input,
        shell: !remote,
        stdio: ['pipe', 'pipe', 'inherit'],
        encoding: 'utf8',
    }).stdout
}

const listening = (port) =>
    new Promise((resolve) => {
        const socket = connect(port, '127.0.0.1')
        socket.on('connect', () => resolve(socket.end() && true))
        socket.on('error', () => resolve(false))
    })

console.log(`Supabase ${remote ? `on ${remote.ssh}` : 'here'}`)
if (remote) {
    run(ssh('scp'), [
        '-q',
        '-o',
        'BatchMode=yes',
        '-r',
        'supabase/functions',
        'supabase/migrations',
        'supabase/config.jsonc',
        `${remote.ssh}:${remote.dir}/supabase/`,
    ])
}
// Its output holds keys, so it is kept back
const quietly = 'npx supabase'
if (flags.has('--restart')) {
    there(`${quietly} stop`)
}
there(`${quietly} start`)
there(`${quietly} migration up`)

let tunnel
if (remote && !(await listening(API))) {
    console.log('Forwarding its ports')
    tunnel = spawn(
        ssh('ssh'),
        [
            '-N',
            '-o',
            'BatchMode=yes',
            '-o',
            'ExitOnForwardFailure=yes',
            '-L',
            `${API}:127.0.0.1:${API}`,
            ...((await listening(DB)) ? [] : ['-L', `${DB}:127.0.0.1:${DB}`]),
            remote.ssh,
        ],
        { stdio: 'inherit' },
    )
    process.on('exit', () => tunnel.kill())
    while (!(await listening(API))) {
        if (tunnel.exitCode !== null) {
            process.exit(1)
        }
        await new Promise((resolve) => setTimeout(resolve, 500))
    }
}

if (!existsSync(SERVER_JSON)) {
    // Only the publishable key is taken: the rest of the output is secret
    const status = there(`${quietly} status -o env`)
    const key = status.match(/^(?:PUBLISHABLE_KEY|ANON_KEY)="?([^"\s]+)/m)?.[1]
    if (!key) {
        console.error('Supabase gave no publishable key')
        process.exit(1)
    }
    const settings = { url: `http://localhost:${API}`, key }
    writeFileSync(SERVER_JSON, JSON.stringify(settings, null, 4) + '\n')
    console.log(`Wrote ${SERVER_JSON}`)
}

const vite = ['node_modules/vite/bin/vite.js']
const config = ['-c', 'web/vite.config.ts']
console.log('Building the web app')
run(process.execPath, [...vite, 'build', ...config])
const children = [
    spawn(process.execPath, [...vite, 'preview', ...config], {
        stdio: 'inherit',
    }),
]
if (flags.has('--watch')) {
    children.push(
        spawn(process.execPath, [...vite, 'build', ...config, '--watch'], {
            stdio: 'inherit',
        }),
    )
}
children[0].on('exit', (code) => process.exit(code ?? 0))
process.on('exit', () => children.forEach((child) => child.kill()))
process.on('SIGINT', () => process.exit(0))
