#!/usr/bin/env node
/**
 * Publish this bundle to GitHub without a local git installation.
 *
 * It uploads every file as Git blobs, builds one commit, moves the branch, and
 * tags the release — the same objects `git push` would create.
 *
 * Usage:
 *   GITHUB_TOKEN=<token> node scripts/publish-github.mjs --dry-run
 *   GITHUB_TOKEN=<token> node scripts/publish-github.mjs
 *
 * Environment:
 *   GITHUB_TOKEN   required, fine-grained with Contents: Read and write on the repo
 *   GITHUB_OWNER   optional, defaults to the token's login
 *   GITHUB_REPO    optional, defaults to the package name
 *   GITHUB_BRANCH  optional, defaults to main
 *   GITHUB_MESSAGE optional, commit message
 *
 * The token is only read from the environment and never printed.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const dryRun = process.argv.includes('--dry-run')
const token = process.env.GITHUB_TOKEN || ''
const branch = process.env.GITHUB_BRANCH || 'main'
const repo = process.env.GITHUB_REPO || pkg.name
const tag = `v${pkg.version}`
const message = process.env.GITHUB_MESSAGE || `${pkg.name} ${pkg.version}`

const SKIP = new Set(['.git', 'node_modules', '.DS_Store', 'Thumbs.db'])

function listFiles(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) { out.push(...listFiles(full)); continue }
    if (!entry.isFile()) continue
    out.push(full)
  }
  return out
}

function toRepoPath(full) {
  return relative(root, full).split(sep).join('/')
}

function isBinary(buffer, path) {
  if (/\.(png|jpe?g|gif|webp|avif|ico|zip|pdf)$/i.test(path)) return true
  return buffer.includes(0)
}

async function request(method, path, body) {
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'content-type': 'application/json',
      'user-agent': 'dsh-review-notes-publish',
      'x-github-api-version': '2022-11-28',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  let value
  try { value = text === '' ? undefined : JSON.parse(text) } catch { value = text }
  if (!response.ok) {
    const detail = value && value.message ? value.message : String(value).slice(0, 200)
    const error = new Error(`${method} ${path} -> ${response.status} ${detail}`)
    error.status = response.status
    throw error
  }
  return value
}

/** Retry transient network failures and 5xx answers a few times. */
async function api(method, path, body) {
  let last
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      return await request(method, path, body)
    } catch (error) {
      last = error
      const retryable = error.status === undefined || error.status === 429 || error.status >= 500
      if (!retryable) throw error
      await new Promise((resolve) => { setTimeout(resolve, 500 * attempt) })
    }
  }
  throw last
}

async function main() {
  const files = listFiles(root)
  let plan = files.map((full) => {
    const repoPath = toRepoPath(full)
    const buffer = readFileSync(full)
    return { full, repoPath, buffer, binary: isBinary(buffer, repoPath), size: statSync(full).size }
  })

  console.log(`repository : ${repo}`)
  console.log(`branch     : ${branch}`)
  console.log(`tag        : ${tag}`)
  console.log(`files      : ${plan.length} (${plan.reduce((sum, f) => sum + f.size, 0)} bytes)`)
  for (const entry of plan) console.log(`  ${entry.repoPath}${entry.binary ? ' (binary)' : ''}`)

  if (dryRun) {
    console.log('\ndry run: nothing was sent')
    return
  }
  if (!token) {
    console.error('\nGITHUB_TOKEN is not set')
    process.exit(2)
  }

  const user = await api('GET', '/user')
  const owner = process.env.GITHUB_OWNER || user.login
  console.log(`\nowner      : ${owner}`)

  // Fill the OWNER placeholder before uploading, so the published commit is final.
  let edited = 0
  for (const name of ['package.json', 'LICENSE', 'README.md']) {
    const target = join(root, name)
    const text = readFileSync(target, 'utf8')
    if (!text.includes('OWNER')) continue
    writeFileSync(target, text.split('OWNER').join(owner))
    edited += 1
  }
  if (edited > 0) console.log(`placeholders: OWNER -> ${owner} in ${edited} file(s)`)
  plan = listFiles(root).map((full) => {
    const repoPath = toRepoPath(full)
    const buffer = readFileSync(full)
    return { full, repoPath, buffer, binary: isBinary(buffer, repoPath), size: buffer.length }
  })

  let repoExists = true
  try {
    await api('GET', `/repos/${owner}/${repo}`)
  } catch (error) {
    if (error.status !== 404) throw error
    repoExists = false
  }
  if (!repoExists) {
    console.log('creating repository…')
    await api('POST', '/user/repos', {
      name: repo,
      description: pkg.description,
      private: false,
      auto_init: false,
    })
  }

  // Base tree and parent commit, when the repository already has history.
  let baseTree
  let parent
  try {
    const ref = await api('GET', `/repos/${owner}/${repo}/git/ref/heads/${branch}`)
    parent = ref.object.sha
    const commit = await api('GET', `/repos/${owner}/${repo}/git/commits/${parent}`)
    baseTree = commit.tree.sha
  } catch (error) {
    if (error.status !== 404 && error.status !== 409) throw error
    console.log('empty repository: creating the first commit')
  }

  const tree = []
  for (const entry of plan) {
    const blob = await api('POST', `/repos/${owner}/${repo}/git/blobs`, {
      content: entry.buffer.toString('base64'),
      encoding: 'base64',
    })
    tree.push({ path: entry.repoPath, mode: '100644', type: 'blob', sha: blob.sha })
    process.stdout.write('.')
  }
  console.log(`\nblobs uploaded: ${tree.length}`)

  const newTree = await api('POST', `/repos/${owner}/${repo}/git/trees`, {
    ...(baseTree ? { base_tree: baseTree } : {}),
    tree,
  })
  const commit = await api('POST', `/repos/${owner}/${repo}/git/commits`, {
    message,
    tree: newTree.sha,
    ...(parent ? { parents: [parent] } : {}),
  })
  console.log(`commit     : ${commit.sha}`)

  if (parent) {
    await api('PATCH', `/repos/${owner}/${repo}/git/refs/heads/${branch}`, { sha: commit.sha, force: false })
  } else {
    await api('POST', `/repos/${owner}/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha: commit.sha })
  }

  try {
    await api('POST', `/repos/${owner}/${repo}/git/refs`, { ref: `refs/tags/${tag}`, sha: commit.sha })
    console.log(`tag        : ${tag}`)
  } catch (error) {
    if (error.status !== 422) throw error
    console.log(`tag        : ${tag} already exists, left as is`)
  }

  try {
    await api('PUT', `/repos/${owner}/${repo}/topics`, { names: ['dsh-plugin', 'deepseek-harness', 'review'] })
    console.log('topics     : dsh-plugin, deepseek-harness, review')
  } catch (error) {
    console.log(`topics     : skipped (${error.status === 404 ? 'no permission' : error.message})`)
  }

  console.log('\ninstall spec:')
  console.log(`  git+https://github.com/${owner}/${repo}.git#${commit.sha}`)
  console.log(`\nrepository   : https://github.com/${owner}/${repo}`)
}

main().catch((error) => {
  console.error(`\nfailed: ${error.message}`)
  if (error.status === 401) console.error('the token was rejected; recreate it and check its scopes')
  if (error.status === 403) console.error('the token lacks Contents: Read and write on this repository')
  if (error.status === 404) console.error('the repository was not found and could not be created; create it by hand, then rerun')
  process.exit(1)
})
