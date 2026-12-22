"""Checks the dashboard's behaviour on an Android EMULATOR with real key presses, reading its state line
(dumpsys activity mu.harsh.myt.mockup). It clears the app's settings, so it refuses anything but an emulator.

Usage: test-emulator.py [nav launch menu control move pins library settings home crash] [idle] [rescue]   (default: the first group)
Needs the stand-in apps (YouTube, Netflix, my.t, Google TV, test.appNN) that were made for these tests.
"""
import os
import re
import subprocess
import sys
import time

ADB = os.path.join(os.environ['LOCALAPPDATA'], 'Android', 'Sdk', 'platform-tools', 'adb.exe')
SERIAL, PKG = 'emulator-5554', 'mu.harsh.myt.mockup'
KEYS = dict(L=21, R=22, U=19, D=20, OK=23, B=4, HOME=3)
sh = subprocess.Popen([ADB, '-s', SERIAL, 'shell'], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                      stderr=subprocess.STDOUT, text=True, encoding='utf-8', bufsize=1)
fails, count = [], 0


def run(cmd):
    sh.stdin.write(cmd + '; echo @@END\n')
    sh.stdin.flush()
    out = []
    for line in sh.stdout:
        if line.strip() == '@@END':
            return ''.join(out)
        out.append(line)
    raise SystemExit('lost the emulator')


def state():
    """The state line of the screen in front (newer Androids keep a Home copy beside one opened as an app)."""
    found = [dict(p.split('=', 1) for p in m.split()) for m in re.findall(r'MYT (screen=.*)', run('dumpsys activity ' + PKG))]
    return next((s for s in found if s.get('running') == 'true'), found[0] if found else {})


def keys(text):
    """'R R OK' presses keys; 'hold' holds OK for 0.7 s."""
    for k in text.split():
        run('cmd input keyevent --duration 700 23' if k == 'hold' else 'cmd input keyevent %d' % KEYS[k])
    time.sleep(.12)


def front():
    m = re.search(r'topResumedActivity=\S+ \S+ (\S+)/', run('dumpsys activity activities | grep topResumedActivity'))
    return m.group(1) if m else ''


def wait(cond, secs=5):
    end = time.time() + secs
    while time.time() < end:
        if cond():
            return True
        time.sleep(.2)
    return False


def start(clear=True):
    run(('pm clear %s; ' if clear else 'am force-stop %s; ') % PKG + 'am start -n %s/.MainActivity' % PKG)
    wait(lambda: state().get('tiles') and state().get('running') == 'true')


def dash():
    """Back to the dashboard. Asks again if another app was still opening its screens."""
    time.sleep(.6)
    for _ in range(4):
        run('am start -n %s/.MainActivity' % PKG)
        if wait(lambda: front() == PKG and state().get('running') == 'true', 2):
            time.sleep(.3)
            if front() == PKG:
                return


def fail(text):
    fails.append(text)
    print('   ', text, '| in front:', front(), flush=True)


def check(what, **want):
    global count
    s = state()
    for k, v in want.items():
        count += 1
        if s.get(k) != str(v):
            fail('%s: %s is %s, expected %s' % (what, k, s.get(k), v))


def ok(what, cond):
    global count
    count += 1
    if not cond:
        fail(what)


def nav():
    start()
    check('start', screen='main', zone='card', card='myt', cont='-')
    keys('L'); check('no wrap left', card='myt')
    keys('R R R R'); check('no wrap right', card='appletv')
    keys('U'); check('up', zone='set')
    keys('U R'); check('control center button', zone='ctl')
    keys('U R'); check('edges', zone='ctl'); keys('L'); check('back to settings', zone='set')
    keys('L'); check('net', zone='net')
    keys('R D'); check('down to the last card', zone='card', card='appletv')
    keys('D'); check('drawer keeps the column', zone='tile', tile=3)
    keys('R'); check('row end', tile=3)
    keys('D L D'); check('columns', tile=10)
    keys('U U U'); check('up closes the drawer', zone='card', card='appletv')
    n = len(state()['tiles'].split(','))
    keys('D' + ' D' * 12); check('bottom row', tile=3 + (n - 1 - 3) // 4 * 4)
    keys('B'); check('back closes the drawer', zone='card', card='appletv')
    names = state()['tiles'].split(',')
    ok('no own tile', PKG not in names)
    ok('library tile last', names[-1] == '')


def launch():
    start()
    keys('R OK'); ok('YouTube opens', wait(lambda: front() == 'com.google.android.youtube.tv'))
    dash(); check('continue appears', cont='youtube', card='youtube', zone='card', running='true')
    keys('L OK'); ok('my.t opens', wait(lambda: front() == 'com.skyworth.iptv'))
    dash(); keys('U'); check('continue focus', zone='cont', cont='myt')
    keys('OK'); ok('continue opens it', wait(lambda: front() == 'com.skyworth.iptv'))
    dash(); keys('D D D OK'); ok('tile opens', wait(lambda: front().startswith('test.app')))
    app = front()
    dash(); check('continue from a tile', cont=app)
    start(clear=False); check('kept after a restart', cont=app, card='myt')
    keys('U U L OK'); ok('network settings', wait(lambda: 'settings' in front()))
    dash(); keys('R OK'); ok('system settings', wait(lambda: 'settings' in front()))
    dash(); keys('D D B'); ok('back leaves an ordinary app', wait(lambda: front() != PKG))


def menu():
    start()
    keys('hold'); check('my.t menu', menu='Open'); keys('D'); check('my.t info', menu='App_info'); keys('D'); check('end', menu='App_info')
    keys('B'); check('closed', menu='-', zone='card')
    keys('R hold D'); check('unpin item', menu='Remove_from_main_row')
    keys('D'); check('move item', menu='Move'); keys('D'); check('info item', menu='App_info')
    keys('OK'); ok('app info opens', wait(lambda: 'settings' in front()))
    dash(); keys('D hold D'); check('pin item', menu='Add_to_main_row' if state()['tiles'].split(',')[1].startswith('test') else 'Remove_from_main_row')
    keys('D'); check('hide item', menu='Remove_from_All_apps')
    keys('B B'); check('back twice', menu='-', zone='card')
    keys('hold OK'); ok('Open in the menu', wait(lambda: front() == 'com.google.android.youtube.tv'))


def control():
    start()
    keys('U R OK'); check('opens', ctl='volume', screen='main')
    run('input keyevent 24 24 24'); time.sleep(1.2)      # room to go down: each run ends one step lower ('volume --set' is ignored)
    v = int(state()['vol'].rstrip('m'))
    keys('R'); check('louder', vol=v + 1, ctl='volume'); keys('L L'); check('quieter', vol=v - 1)
    keys('OK'); ok('muted', state()['vol'].endswith('m')); keys('OK'); check('unmuted', vol=v - 1)
    keys('D'); check('network', ctl='net'); keys('R'); check('bluetooth', ctl='bluetooth'); keys('R'); check('edge', ctl='bluetooth')
    keys('D'); check('column kept', ctl='wall'); keys('OK'); check('wallpaper', wall='glow'); keys('OK'); check('wallpaper blue', wall='blue'); keys('OK'); check('wallpaper back', wall='default')
    keys('L OK'); check('sounds off', ctl='sound', sound='false'); keys('OK'); check('sounds on', sound='true')
    keys('D'); check('last', ctl='dash'); keys('D'); check('end', ctl='dash')
    keys('OK'); check('dashboard settings', ctl='-', screen='settings', setting='clock'); keys('B'); check('back on the button', screen='main', zone='ctl')
    keys('OK B'); check('back closes', ctl='-', zone='ctl')
    keys('OK D OK'); ok('network settings', wait(lambda: 'settings' in front())); dash(); check('still open', ctl='net')
    keys('R OK'); ok('bluetooth settings', wait(lambda: front() not in (PKG, ''))); dash(); check('still open too', ctl='bluetooth')
    keys('B D'); check('to the row', zone='card')


def move():
    start()
    keys('R hold D D OK'); check('picked up', moving='youtube', menu='-')
    keys('L'); check('my.t stays first', row='myt,youtube,netflix,appletv')
    keys('R R R'); check('to the end', row='myt,netflix,appletv,youtube')
    keys('U D'); check('stays in the row', moving='youtube', zone='card')
    keys('L OK'); check('put down', moving='-', row='myt,netflix,youtube,appletv', card='youtube')
    start(clear=False); check('order kept', row='myt,netflix,youtube,appletv')


def pins():
    start()
    names = state()['tiles'].split(',')
    i, j = [n for n, a in enumerate(names) if a.startswith('test.app')][:2]
    ok('test apps in the first row', j < 4)
    keys('D' + ' R' * i + ' hold D OK'); check('pinned', row='myt,youtube,netflix,appletv,' + names[i], zone='tile')
    ok('message', 'added_to_the_main_row' in state()['toast'])
    keys('R' * 1 + ' hold D OK'); check('full', row='myt,youtube,netflix,appletv,' + names[i])
    ok('full message', 'main_row_is_full' in state()['toast'])
    keys('B R R R R'); check('fifth card', card=names[i])
    start(clear=False); check('pin kept', row='myt,youtube,netflix,appletv,' + names[i])
    run('pm disable-user --user 0 ' + names[i]); dash(); run('input keyevent 3'); time.sleep(1); dash()
    ok('app that is gone leaves the row', wait(lambda: state()['row'] == 'myt,youtube,netflix,appletv'))
    run('pm enable ' + names[i]); run('input keyevent 3'); time.sleep(1); dash()
    ok('and returns with its pin', wait(lambda: state()['row'].endswith(names[i])))
    keys('R R R R L L hold D OK'); s = state(); check('unpinned', row='myt,youtube,appletv,' + names[i], card='appletv')


def library():
    start()
    first, second = state()['tiles'].split(',')[:2]
    keys('D hold D D OK'); check('removed', gone=first, zone='tile', tile=0); ok('list shorter', state()['tiles'].startswith(second))
    keys('D D D D D D D R R R'); s = state()
    ok('last tile', s['tiles'].split(',')[int(s['tile'])] == '')
    keys('hold'); check('no menu on the library tile', menu='-', screen='library' if state()['screen'] == 'library' else 'main')
    if state()['screen'] != 'library':
        keys('OK')
    check('library', screen='library', lib=0)
    keys('OK'); check('added back', gone=''); ok('list whole', state()['tiles'].startswith(first))
    keys('R OK'); check('second removed', gone=second)
    keys('D D D D D D D D D D'); check('in the library', screen='library')
    keys('B'); check('back', screen='main', zone='tile')
    start(clear=False); check('kept', gone=second)


def settings():
    start()
    keys('U hold'); check('settings', screen='settings', setting='clock')
    keys('U OK'); check('clock 24', clock='24'); keys('OK'); check('clock 12', clock='12'); keys('OK'); check('clock system', clock='system')
    keys('D OK'); check('sound off', sound='false'); keys('OK'); check('sound on', sound='true')
    keys('D OK'); check('greeting off', greet='false'); keys('OK')
    keys('D OK'); check('stats page', screen='stats', stat='on')
    keys('OK D OK D D'); check('stats', stats='true/false/true/true', stat='storage'); keys('D'); check('end', stat='storage')
    keys('OK B'); check('back', screen='settings', setting='stats', stats='true/false/true/false')
    keys('D OK'); check('wall', wall='glow')
    keys('D OK'); check('frost', frost='true'); keys('OK')
    keys('D OK'); check('motion', motion='true'); keys('OK')
    keys('D OK OK OK'); check('cols', cols=7); keys('OK'); check('cols wrap', cols=4)
    keys('D OK'); check('order', screen='main', moving='youtube', card='youtube'); keys('B'); check('put down', moving='-')
    keys('U hold D D D D D D D D D')
    if state()['entry'] == 'true':                 # Android keeps this switch when the app's data is cleared
        keys('OK')
    keys('OK'); check('home on', setting='home', entry='true'); keys('OK'); check('home off', entry='false')
    keys('D OK'); check('library', screen='library'); keys('B D'); check('last row', setting='system')
    keys('D'); check('end of list', setting='system')
    keys('OK'); ok('system settings', wait(lambda: 'settings' in front()))
    dash(); check('still there', screen='settings'); keys('B'); check('main', screen='main', zone='set')
    start(clear=False); check('all kept', wall='glow', stats='true/false/true/false', cols=4, frost='false')


def be_home():
    """Settings > Use as Home screen, then choose it as Android would ask."""
    keys('U U hold' + ' D' * 9)
    if state().get('entry') == 'false':
        keys('OK')
    keys('B D')
    run('cmd role add-role-holder android.app.role.HOME ' + PKG)


def home():
    start()
    be_home()
    keys('HOME'); ok('Home opens the dashboard', wait(lambda: state().get('home') == 'true' and front() == PKG))
    keys('B'); time.sleep(.5); ok('Back stays', front() == PKG)
    keys('R D D HOME'); time.sleep(.4); check('Home from the drawer', zone='card', card='youtube')
    keys('hold HOME'); time.sleep(.4); check('Home closes a menu', menu='-', zone='card')
    keys('U hold HOME'); time.sleep(.4); check('Home from settings', screen='main', zone='card')
    keys('hold D D OK R HOME'); time.sleep(.4); check('Home puts a card down', moving='-', row='myt,netflix,youtube,appletv')
    keys('OK'); ok('app', wait(lambda: 'youtube' in front()))
    keys('HOME'); ok('Home from an app', wait(lambda: front() == PKG)); check('main row', zone='card', card='youtube', cont='youtube')
    run('cmd role add-role-holder android.app.role.HOME com.google.android.apps.nexuslauncher; pm clear ' + PKG)


def crash():
    start()
    be_home()
    keys('HOME'); wait(lambda: state().get('home') == 'true')
    run('am crash ' + PKG); time.sleep(1.5); ok('after a crash: the dashboard, or Android asks which Home', wait(lambda: front() in ('android', PKG)))
    start(); check('starts again', screen='main', card='myt')
    run('cmd role add-role-holder android.app.role.HOME com.google.android.apps.nexuslauncher')


def rescue():
    """Only with a build that is broken on purpose (it throws, or hangs, in onCreate)."""
    run('am start -a android.intent.action.MAIN -c android.intent.category.HOME -n %s/.HomeEntry' % PKG)
    ok('Google TV opens instead', wait(lambda: front() == 'com.google.android.tvlauncher', 16))


def idle():
    start()
    keys('R'); time.sleep(31); check('dock hides after 30 s', dock='hidden')
    keys('R'); check('a key only wakes it', dock='shown', card='youtube')
    keys('D'); time.sleep(31); check('the drawer stays', dock='shown', zone='tile')


if __name__ == '__main__':
    if 'qemu' not in run('getprop ro.boot.hardware.egl; getprop ro.kernel.qemu; getprop ro.boot.qemu; getprop ro.hardware') \
            and 'ranchu' not in run('getprop ro.hardware'):
        raise SystemExit('not an emulator')
    run('setprop debug.wm.disable_deprecated_target_sdk_dialog 1; logcat -c')      # Android 17's "older version" pop-up
    for name in sys.argv[1:] or ['nav', 'launch', 'menu', 'control', 'move', 'pins', 'library', 'settings', 'home', 'crash']:
        before, t = len(fails), time.time()
        globals()[name]()
        print('%-9s %s  %.0f s' % (name, 'ok' if len(fails) == before else 'FAILED', time.time() - t), flush=True)
    crashes = [x for x in run('logcat -d -s AndroidRuntime:E').splitlines() if 'FATAL' in x or 'Exception' in x]
    crashes = [x for x in crashes if 'shell-induced' not in x and 'CrashedByAdb' not in x]
    print('%d checks, %d failed' % (count, len(fails)))
    print('\n'.join(crashes[:8]))
    sys.exit(1 if fails else 0)
