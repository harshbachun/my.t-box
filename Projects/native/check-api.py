"""Fails if the compiled classes use an Android class, method or field newer than API 26 (the box's Android 8.0).

The build compiles against Android 16's library, which happily accepts newer calls; they would crash on the box.
Usage: check-api.py <classes dir> <api-versions.xml> <javap.exe>
"""
import glob
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

BOX = 26
classes, versions, javap = sys.argv[1:4]
api = {}
for c in ET.parse(versions).getroot().iter('class'):
    since = int(c.get('since', '1').split('.')[0])
    members = {m.get('name'): int(m.get('since', str(since)).split('.')[0]) for m in c if m.tag in ('method', 'field')}
    parents = [e.get('name') for e in c if e.tag in ('extends', 'implements')]
    api[c.get('name')] = (since, members, parents)


def since(cls, member):
    """The lowest API level that has this member, looking through the parents too."""
    if cls not in api:
        return None
    level, members, parents = api[cls]
    found = [max(level, members[member])] if member in members else []
    found += [max(level, s) for s in (since(p, member) for p in parents) if s is not None]
    return min(found) if found else None


files = glob.glob(classes + '/**/*.class', recursive=True)
text = subprocess.run([javap, '-c', '-p', *files], capture_output=True, text=True, check=True).stdout
bad, seen = set(), set()
for kind, ref in re.findall(r'// (Method|InterfaceMethod|Field|class) (\S+)', text):
    if kind == 'class':
        cls, member = ref.strip('"'), None
    else:
        cls, _, member = ref.partition('.')
        name, _, sig = member.partition(':')
        member = name.strip('"') + (sig if kind != 'Field' else '')
    if (cls, member) in seen or cls not in api:
        continue
    seen.add((cls, member))
    level = api[cls][0] if member is None else since(cls, member)
    if level is not None and level > BOX:
        bad.add('%s %s needs API %d' % (cls, member or '', level))
print('API check: %d Android references, %d too new for API %d' % (len(seen), len(bad), BOX))
print('\n'.join(sorted(bad)))
sys.exit(1 if bad else 0)
