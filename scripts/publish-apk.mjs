// Build the release APK on this computer and copy it to public/Plume.apk,
// so the live site serves the newest build at /Plume.apk.
//
// Run: npm run apk
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isWin = process.platform === "win32";

function run(command, args, cwd = root) {
  // Quote every part that has a space (the project folder may contain one).
  const line = [command, ...args]
    .map((part) => (/\s/.test(part) ? `"${part}"` : part))
    .join(" ");
  console.log(`\n$ ${line}`);
  execSync(line, { cwd, stdio: "inherit" });
}

try {
  run("npm", ["run", "typecheck"]);
  run("npm", ["run", "build"]);
  run("npx", ["cap", "sync", "android"]);

  const androidDir = path.join(root, "android");
  // The full path works even when the shell does not search the current
  // folder, which cmd.exe on Windows does not do for a fixed name.
  const gradle = isWin ? path.join(androidDir, "gradlew.bat") : "./gradlew";
  run(gradle, ["assembleRelease", "--no-daemon"], androidDir);

  const apk = path.join(root, "android", "app", "build", "outputs", "apk", "release", "app-release.apk");
  if (!existsSync(apk)) {
    console.error(`\nAPK not found: ${apk}`);
    process.exit(1);
  }

  const target = path.join(root, "public", "Plume.apk");
  copyFileSync(apk, target);
  const mb = (statSync(target).size / 1024 / 1024).toFixed(1);
  console.log(`\nCopied APK (${mb} MB) to public/Plume.apk`);

  console.log(`
Next, publish it:
  git add -f public/Plume.apk
  git commit -m "Update Android APK"
  git push

The live site then serves it at https://plume-xi-sable.vercel.app/Plume.apk
`);
} catch (error) {
  console.error(`\nAPK build failed: ${error.message}`);
  process.exit(1);
}
