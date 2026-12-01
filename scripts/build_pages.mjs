/**
 * GitHub Pages 배포용 묶음 만들기
 *   dist/              웹 버전 (index.html + assets)
 *   dist/offline.html  파일 1개짜리 버전 (내려받아 두 번 누르면 인터넷 없이도 열림 — 자료는 그 브라우저에 저장)
 */
import { execSync } from "node:child_process";
import { copyFileSync, statSync } from "node:fs";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });
run("npx vite build");
run("npx vite build --mode single");
copyFileSync("dist-single/index.html", "dist/offline.html");
const kb = (f) => `${Math.round(statSync(f).size / 1024).toLocaleString()}KB`;
console.log(`\n✅ dist/ 준비 완료 — offline.html ${kb("dist/offline.html")}`);
