import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, cpSync, renameSync, rmSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {stripTypeScriptTypes} from 'node:module';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const engines = ['numeric', 'resources', 'concurrency'];
const target = process.argv[2];
if (target && ![...engines, 'web'].includes(target)) throw Error('Unknown build target');
mkdirSync('build', {recursive:true});
function compile(name) {
  const windows = process.platform === 'win32';
  const out = path.join('build', name + (windows ? '.exe' : ''));
  const tmp = out + '.tmp' + (windows ? '.exe' : '');
  const source = path.join('engine', name + '.cpp');
  let result;
  if (windows && !process.env.CXX) {
    const locator = path.join(process.env['ProgramFiles(x86)'], 'Microsoft Visual Studio', 'Installer', 'vswhere.exe');
    const vs = existsSync(locator) && spawnSync(locator, ['-latest','-products','*','-requires','Microsoft.VisualStudio.Component.VC.Tools.x86.x64','-property','installationPath'], {encoding:'utf8'}).stdout.trim();
    if (vs) {
      const vcvars = path.join(vs,'VC','Auxiliary','Build','vcvars64.bat');
      const command = 'call "' + vcvars + '" >nul && cl /nologo /EHsc /std:c++17 /utf-8 /O2 /Fo:build\\' + name + '.obj /Fe:' + tmp + ' ' + source;
      result = spawnSync(command, {shell:true,stdio:'inherit',windowsHide:true});
    }
  }
  result ??= spawnSync(process.env.CXX || 'g++', ['-std=c++17','-O2',source,'-o',tmp], {stdio:'inherit'});
  if (result.error || result.status !== 0) throw Error('C++17 build failed for ' + name + '. Install Visual Studio C++ Build Tools or set CXX to a C++17 compiler.');
  renameSync(tmp,out);
}
if (target !== 'web') for (const name of target ? [target] : engines) compile(name);
if (!target || target === 'web') {
  mkdirSync('dist', {recursive:true});
  cpSync('public','dist',{recursive:true});
  for (const name of readdirSync('src').filter(n=>n.endsWith('.ts'))) {
    const js = stripTypeScriptTypes(readFileSync(path.join('src',name),'utf8'), {mode:'strip'});
    writeFileSync(path.join('dist', name.replace(/\.ts$/,'.js')), js);
  }
  console.log('Browser assets built in dist');
}
