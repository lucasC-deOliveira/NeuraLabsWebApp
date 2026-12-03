const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const ResEdit = require("resedit");

const electronPath = require("electron");
const originalElectronPath = `${electronPath}.neuralabs-original`;

if (process.platform === "win32") {
  if (!fs.existsSync(originalElectronPath)) fs.copyFileSync(electronPath, originalElectronPath);
  const executable = ResEdit.NtExecutable.from(fs.readFileSync(originalElectronPath));
  const resources = ResEdit.NtExecutableResource.from(executable);
  const icon = ResEdit.Data.IconFile.from(fs.readFileSync(path.resolve("build/icon.ico")));
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    resources.entries,
    1,
    1033,
    icon.icons.map((item) => item.data),
  );
  resources.outputResource(executable);
  fs.writeFileSync(electronPath, Buffer.from(executable.generate()));
}

const appProcess = spawn(electronPath, ["."], {
  cwd: path.resolve(__dirname, ".."),
  stdio: "inherit",
});
appProcess.on("exit", (code) => { process.exitCode = code ?? 0; });
