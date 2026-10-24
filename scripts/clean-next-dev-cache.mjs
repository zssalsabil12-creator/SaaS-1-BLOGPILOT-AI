import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const nextDirectory = path.join(projectRoot, '.next')

if (fs.existsSync(nextDirectory)) {
  fs.rmSync(nextDirectory, { recursive: true, force: true })
  console.log('Removed stale .next cache before starting the development server')
}
