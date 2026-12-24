#!/usr/bin/env python3
"""Structural validation of collected files, not implementation conformance."""
from pathlib import Path
import json,hashlib,xml.etree.ElementTree as ET
root=Path(__file__).resolve().parent.parent
load=lambda p:json.loads(p.read_text())
sources=load(root/'sources.json')
catalog = load(root/'catalog/sources.json')
profiles = load(root.parents[2]/'site/boards.json')
for folder, records in [(root, sources), (root/'catalog', catalog)]:
    for source in records:
        data = (folder/source['file']).read_bytes()
        assert hashlib.sha256(data).hexdigest() == source['sha256'], source['file']
        blob = b'blob ' + str(len(data)).encode() + b'\0' + data
        assert hashlib.sha1(blob).hexdigest() == source['blobSha'], source['file']
        assert (root/source['licenseFile']).is_file(), source['file']

# Catalog references remain separate from the eight fixture cases.
assert len(catalog) == 4 and {s['sourceId'] for s in catalog} == {
    'qmk-eon75', 'via-eon75', 'qmk-wt65-f', 'via-wt65-f'
}
for source in catalog:
    record = profiles['sources'][source['sourceId']]
    url = f"https://github.com/{source['repository']}/blob/{source['revision']}/{source['sourcePath']}"
    assert record['url'] == source['sourceUrl'] == url
    assert record['blobSha'] == source['blobSha']
    layouts = load(root/'catalog'/source['file'])['layouts']
    ref = source['reference']
    if 'qmkLayout' in ref:
        keys = layouts[ref['qmkLayout']]['layout']
        assert len(keys) == len({tuple(key['matrix']) for key in keys}) == ref['records']
    else:
        assert len(layouts['keymap']) == ref['rows']
        assert len(layouts.get('labels', [])) == ref['optionGroups']

for case in load(root/'cases.json')['cases']:
    d=root/case['folder']; expect=case['expected']
    for f in case['files']: assert (d/f).exists(), f
    ET.parse(d/case['reference'])
    if 'qmkLayout' in case:
        kl=load(d/'qmk-keyboard.json')['layouts'][case['qmkLayout']]['layout']
        n=expect.get('activeSwitchesIncludingPush',expect.get('activeSwitches'))
        assert len(kl)==n,case['id']
    if 'viaChoices' in case:
        rows=load(d/'via-v3.json')['layouts']['keymap']; ks=[]
        for row in rows:
            if not isinstance(row,list):continue
            decal=False
            for entry in row:
                if isinstance(entry,dict):decal=entry.get('d',decal);continue
                fields=entry.split('\n')
                opt=fields[3] if len(fields)>3 else ''
                if opt:
                    group,choice=opt.split(',')
                    if case['viaChoices'].get(group,0)!=int(choice):decal=False;continue
                ks.append((fields[0],decal));decal=False
        assert sum(bool(a) and not d for a,d in ks)==expect['activeSwitches'],case['id']
        assert sum(d for _,d in ks)==expect.get('blockers',0),case['id']
for p in root.glob('*/*.json'):load(p)
for p in root.glob('*/*.svg'):ET.parse(p)
son=load(root/'sonsei/native-approximate.json')['layouts'][0]['elements']
idx={k['address']['index'] for k in son}
assert idx==set(range(60))-set(range(52,56))
km=load(root/'sonsei/native-keymap-synthetic.json')
assert len(km['layers'])==10
assert len(load(root/'sonsei/backup-shape-synthetic.json')['backup'][0]['data'].split())==600
assert all({b['target']['index'] for b in l['bindings']}==idx for l in km['layers'])
for folder,fn,n,addr in [('zoom65','native-knob.json',67,(0,14)),('adafruit-macropad','native-knob-display.json',13,(0,2))]:
    els=load(root/folder/fn)['layouts'][0]['elements'];active=[k for k in els if k['kind'] in ('key','encoder')]
    enc=[k for k in els if k['kind']=='encoder']
    assert len(active)==n and len(enc)==1
    assert (enc[0]['address']['row'],enc[0]['address']['col'])==addr and enc[0]['encoder']['index']==0
ET.parse(root/'reference-sheet.svg')
assert (root/'reference-sheet.png').read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
print(f'Verified {len(sources)} fixture and {len(catalog)} catalog upstream files byte-for-byte, eight case records, JSON/SVG validity, counts and Sonsei/encoder identities.')
