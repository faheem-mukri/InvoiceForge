const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const srcRoot = path.resolve(__dirname, "..", "src");
const files = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      files.push(full);
    }
  }
}

walk(srcRoot);
for (const file of files) {
  execFileSync(process.execPath, ["--check", file], { stdio: "inherit" });
}
console.log(`Syntax checked ${files.length} backend JS files.`);
