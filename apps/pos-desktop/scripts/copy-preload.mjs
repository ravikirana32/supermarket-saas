import {copyFile,mkdir} from "node:fs/promises";
await mkdir("dist",{recursive:true});
await copyFile("src/main/preload.cjs","dist/preload.cjs");
