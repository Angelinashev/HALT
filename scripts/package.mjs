// Пакує dist/ у zip для встановлення або Chrome Web Store.
import { ZipArchive } from "archiver";
import { createWriteStream, readFileSync } from "node:fs";
import { finished } from "node:stream/promises";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const file = `halt-v${version}.zip`;
const out = createWriteStream(file);
const zip = new ZipArchive({ zlib: { level: 9 } });
zip.pipe(out);
zip.directory("dist/", "halt");
await zip.finalize();
await finished(out);
console.log("Створено", file);
