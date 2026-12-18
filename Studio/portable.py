"""Build the standalone editor from the locked IDE dependencies and verified Windows runtime."""
import hashlib
import os
from pathlib import Path
import subprocess
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED

base = Path(__file__).resolve().parent
dev = base.parent / 'dev'
runtime = 'node-v22.24.0-win-x64'
# https://nodejs.org/dist/v22.24.0/SHASUMS256.txt
archive = Path(tempfile.gettempdir()) / (runtime + '.zip')
if hashlib.sha256(archive.read_bytes()).hexdigest() != '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366':
    raise ValueError('Check the Node.js Windows x64 archive in TEMP')
target = base.parent / 'ZanZarah-Studio-1.7.27.zip'
with tempfile.TemporaryDirectory() as work:
    stage = Path(work)
    for name in ('package.json','package-lock.json'):
        (stage/name).write_bytes((base/'IDE'/name).read_bytes())
    subprocess.run(['npm.cmd','ci','--ignore-scripts','--no-fund','--no-audit','--prefer-offline'],cwd=stage,check=True)
    for name in ('mcp.cjs','reference.js','tools.cjs','db.cjs','native.js','commands.json','language.js'):
        (stage/name).write_bytes((base/'IDE'/name).read_bytes())
    esbuild = dev/'node_modules/esbuild/bin/esbuild'
    subprocess.run(['node',esbuild,'mcp.cjs','--bundle','--platform=node','--target=node22',
                    '--outfile='+str(stage/'server.cjs')],cwd=stage,check=True)
    subprocess.run(['npm.cmd','run','build'],cwd=dev,check=True)
    dist=dev.parent/'dist'
    subprocess.run(['node',esbuild,'--bundle','--platform=node','--target=node22',
                    '--outfile='+str(stage/'assets.cjs')],input=b"export {scanAssets} from './local-assets.ts'",cwd=dev,check=True)
    compiler=Path(os.environ['SystemRoot'])/'Microsoft.NET/Framework/v4.0.30319/csc.exe'
    subprocess.run([compiler,'/nologo','/unsafe','/optimize+','/target:library','/out:'+str(stage/'ZanUI.dll'),'/r:System.Web.Extensions.dll','/resource:ModsActive.png','/resource:ModsIdle.png','Skin.cs','Layout.cs','Renderer.cs','Game.cs','Selection.cs','Layer.cs'],cwd=base,check=True)
    subprocess.run([compiler,'/nologo','/r:System.Web.Extensions.dll','/r:'+str(stage/'ZanUI.dll'),'/out:'+str(stage/'Viewport.exe'),'Viewport.cs'],cwd=base,check=True)
    subprocess.run(['cl','/nologo','/O2','/MT','/EHsc','/std:c++17',base/'Shadow7.cpp','/Fe:Shadow7.exe','/link','dxguid.lib','user32.lib'],cwd=stage,check=True)
    with ZipFile(archive) as node, ZipFile(stage/'Studio.zip','w',ZIP_DEFLATED,compresslevel=5) as z:
        z.write(stage/'Shadow7.exe','runtime/Shadow7.exe')
        for name in ('node.exe','LICENSE'):
            z.writestr('runtime/'+name,node.read(runtime+'/'+name))
        for name in ('ZanUI.dll','Viewport.exe','Scripts.md','Merge.md','Designer.md','Sample.json'):
            z.write((stage if name in ('ZanUI.dll','Viewport.exe') else base)/name,'runtime/'+name)
        z.write(base/'ModState.md','runtime/ModState.md')
        z.write(base/'Events.md','runtime/Events.md')
        z.write(base/'Tiralin-trial.zan.json','runtime/Tiralin-trial.zan.json')
        z.write(stage/'assets.cjs','runtime/IDE/assets.cjs')
        z.write(dist/'index.html','runtime/workspace/index.html')
        z.write(dist/'script-ide/index.html','runtime/workspace/embedded.html')
        for folder in ('assets','ocr'):
            for file in (dist/folder).iterdir():
                if file.is_file() and file.suffix in ('.js','.css','.gz','.ico'):
                    z.write(file,'runtime/workspace/'+folder+'/'+file.name)
        z.write(stage/'server.cjs','runtime/IDE/mcp.cjs')
        for f in (base/'IDE').iterdir():
            if f.name not in ('assets.cjs','profiler.html','launch.cjs','mcp.cjs','check.cjs','package.json','package-lock.json') and f.is_file() and f.suffix in ('.js','.cjs','.html','.css','.txt','.json') and '.test.' not in f.name:
                z.write(f,'runtime/IDE/'+f.name)
        z.write(dev/'editor/profiler.html','runtime/IDE/profiler.html')
        monitor = subprocess.check_output(['node','-e',"process.stdout.write(require('node:module').stripTypeScriptTypes(require('fs').readFileSync('profiler.ts','utf8')))"],cwd=dev)
        z.writestr('runtime/IDE/profiler.mjs',monitor)
        for f in (stage/'node_modules').rglob('*'):
            rel = f.relative_to(stage)
            if not f.is_file() or {'.bin','test','tests','__tests__'}.intersection(rel.parts): continue
            if '.test.' in f.name or f.suffix in ('.map','.ts','.cts','.mts'): continue
            if rel.parts[1]=='monaco-editor' and rel.parts[2]=='min' or rel.as_posix() in ('node_modules/jszip/dist/jszip.min.js','node_modules/markdown-it/dist/browser/markdown-it.umd.min.js'):
                z.write(f,'runtime/IDE/'+rel.as_posix())
        with (stage/'licenses.txt').open('wb') as notices:
            notices.write((dev.parent/'LICENSE.md').read_bytes())
            for modules,packages in [(dev.parent/'node_modules',('aframe','three')),
                                     (dev/'node_modules',('dockview','dockview-core','lucide','tesseract.js','tesseract.js-core'))]:
                for package in packages:
                    for license_file in sorted((modules/package).glob('LICEN*')):
                        if license_file.is_file():
                            notices.write(('\n\n'+package+'\n').encode()+license_file.read_bytes())
            for f in sorted((stage/'node_modules').rglob('*')):
                if f.is_file() and f.name.lower().startswith(('license','notice','thirdpartynotices','copyright')):
                    notices.write(('\n\n'+str(f.relative_to(stage))+'\n').encode()+f.read_bytes())
        z.write(stage/'licenses.txt','runtime/ThirdPartyNotices.txt')
    compiler=Path(os.environ['SystemRoot'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    subprocess.run([compiler,'/nologo','/target:winexe','/optimize+','/out:Studio.exe',
        '/r:System.Web.Extensions.dll',base/'PortableLauncher.cs'],cwd=stage,check=True)
    subprocess.run([compiler,'/nologo','/target:winexe','/optimize+','/out:StudioHost.exe',
        '/r:System.Web.Extensions.dll',base/'StudioHost.cs'],cwd=stage,check=True)
    with ZipFile(stage/'Studio.zip','a',ZIP_DEFLATED) as z:
        z.write(stage/'StudioHost.exe','runtime/StudioHost.exe')
        z.write(stage/'Studio.exe','Studio.exe')
    data=(stage/'Studio.zip').read_bytes()
    with ZipFile(stage/'Studio.zip') as check:
        if check.testzip(): raise ValueError('Damaged package')
        print(len(check.namelist()),len(data),hashlib.sha256(data).hexdigest())
    with tempfile.NamedTemporaryFile(dir=target.parent,delete=False) as t:
        temp=Path(t.name)
        t.write(data)
    try:
        if temp.read_bytes()!=data:raise ValueError('Incomplete Studio write')
        os.replace(temp,target)
    finally:temp.unlink(missing_ok=True)
