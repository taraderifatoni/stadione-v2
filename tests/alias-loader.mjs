import { existsSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

const src = path.resolve(process.cwd(), "src")

export function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const base = path.join(src, specifier.slice(2))
    for (const candidate of [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), base]) {
      if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context)
    }
  }
  // Relative TS imports used by source modules (extensionless).
  if (specifier.startsWith(".")) {
    const base = path.resolve(path.dirname(context.parentURL.replace("file://", "")), specifier)
    for (const candidate of [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
      if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context)
    }
  }
  return nextResolve(specifier, context)
}
