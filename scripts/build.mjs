// Builds the site into _site: every tool, plus an index page listing them.
import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const site = path.join(root, "_site");
const REPOSITORY = "https://github.com/laukondrup/tools";

const git = (...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" });

const escapeHtml = (value) =>
  value.replace(
    /[&<>"]/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character],
  );

/** Text in the tools' HTML is already escaped, so escaping again would show. */
const decodeHtml = (value) =>
  value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();

function findTag(html, name, attribute, pattern) {
  for (const [tag] of html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))) {
    const attributes = Object.fromEntries(
      [...tag.matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(
        (match) => [match[1].toLowerCase(), match[2] ?? match[3]],
      ),
    );
    if (pattern.test(attributes[attribute] ?? "")) return attributes;
  }
  return {};
}

async function readTool(file) {
  const isFolder = file.endsWith("/index.html");
  const slug = isFolder ? path.dirname(file) : path.basename(file, ".html");
  const html = await readFile(path.join(root, file), "utf8");
  const title = /<title[^>]*>([^<]+)<\/title>/i.exec(html)?.[1];
  const icon = findTag(html, "link", "rel", /(^|\s)icon(\s|$)/i).href;
  const added = git("log", "--diff-filter=A", "--format=%aI", "--", file)
    .trim()
    .split("\n")
    .at(-1);
  return {
    slug,
    href: isFolder ? `${slug}/` : file,
    title: title ? decodeHtml(title) : slug,
    description: decodeHtml(
      findTag(html, "meta", "name", /^description$/i).content ?? "",
    ),
    icon:
      icon && isFolder && !/^([a-z]+:|\/)/i.test(icon)
        ? path.posix.join(slug, decodeHtml(icon))
        : decodeHtml(icon ?? ""),
    // A tool that isn't committed yet is the newest one.
    added: added ? new Date(added) : new Date(),
  };
}

/** A tool is name/index.html, or a single name.html next to this README. */
export async function findTools() {
  const files = git("ls-files", "--cached", "--others", "--exclude-standard")
    .split("\n")
    .filter((file) => /^(?!scripts\/)[^/.][^/]*(\/index)?\.html$/.test(file))
    .filter((file) => file !== "index.html");
  const tools = await Promise.all(files.map(readTool));
  return tools.sort(
    (left, right) =>
      right.added - left.added || left.title.localeCompare(right.title),
  );
}

function card(tool) {
  const added = new Intl.DateTimeFormat("en-GB", {
    month: "short",
    year: "numeric",
  }).format(tool.added);
  const search = `${tool.title} ${tool.slug} ${tool.description}`.toLowerCase();
  const icon = tool.icon
    ? `<img src="${escapeHtml(tool.icon)}" alt="" width="22" height="22">`
    : "";
  return `<li data-search="${escapeHtml(search)}">
  <div class="preview"><span>${escapeHtml(tool.title)}</span><img src="previews/${encodeURIComponent(tool.slug)}.jpg" alt="" onerror="this.remove()"></div>
  <h2>${icon}<a href="${escapeHtml(tool.href)}">${escapeHtml(tool.title)}</a></h2>
  ${tool.description ? `<p>${escapeHtml(tool.description)}</p>` : ""}
  <p class="soft">Added ${added}</p>
</li>`;
}

async function main() {
  const tools = await findTools();
  await rm(site, { recursive: true, force: true });
  await mkdir(site);

  const published = git(
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
  )
    .split("\n")
    .filter((file) =>
      file.includes("/")
        ? !/^(\.|scripts\/)/.test(file)
        : /\.(html|svg|png)$/.test(file),
    );
  for (const file of published) {
    await cp(path.join(root, file), path.join(site, file));
  }

  const template = await readFile(
    path.join(root, "scripts/index.template.html"),
    "utf8",
  );
  await writeFile(
    path.join(site, "index.html"),
    template
      .replaceAll("{{repository}}", REPOSITORY)
      .replace("{{tools}}", () => tools.map(card).join("\n")),
  );
  console.log(
    `Built ${tools.length} tools: ${tools.map((t) => t.slug).join(", ")}`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
