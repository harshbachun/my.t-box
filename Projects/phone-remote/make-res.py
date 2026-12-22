"""Writes the widget layout and small drawables. The tap areas follow the key positions in Art.java (212 x 478)."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
NS = 'xmlns:android="http://schemas.android.com/apk/res/android"'


def write(path, text):
    path = os.path.join(HERE, 'res', path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n' + text)


def size(vertical, weight):          # a share of the parent, along the parent's direction
    a = ('0dp', 'match_parent') if not vertical else ('match_parent', '0dp')
    return f'android:layout_width="{a[0]}" android:layout_height="{a[1]}" android:layout_weight="{weight}"'


def key(name, weight, vertical=False):
    label = {'power': 'k_power'}.get(name, 'k_' + name)
    return f'<ImageView android:id="@+id/{name}" {size(vertical, weight)} android:background="@drawable/press" android:contentDescription="@string/{label}" />'


def gap(weight, vertical=False):     # widgets don't allow Space or View
    return f'<FrameLayout {size(vertical, weight)} />'


def row(weight, *cells):             # a row inside a vertical parent
    return f'<LinearLayout {size(True, weight)} android:orientation="horizontal" android:baselineAligned="false">' + ''.join(cells) + '</LinearLayout>'


def col(weight, *cells):             # a column inside a horizontal parent
    return f'<LinearLayout {size(False, weight)} android:orientation="vertical">' + ''.join(cells) + '</LinearLayout>'


rows = [
    gap(14, True),
    row(60, gap(12), key('power', 60), gap(68), key('assist', 60), gap(12)),
    row(56, gap(18), key('red', 44), key('blue', 44), key('yellow', 44), key('green', 44), gap(18)),
    row(60, gap(12), key('back', 60), gap(68), key('myt', 60), gap(12)),
    gap(12, True),
    row(44, gap(84), key('up', 44), gap(84)),
    row(76, gap(24), col(44, gap(16, True), key('left', 44, True), gap(16, True)), key('ok', 76),
        col(44, gap(16, True), key('right', 44, True), gap(16, True)), gap(24)),
    row(44, gap(84), key('down', 44), gap(84)),
    gap(12, True),
    row(100, gap(14), col(60, gap(11, True), key('voldown', 60, True), gap(29, True)), gap(2),
        col(60, gap(22, True), key('home', 60, True), gap(18, True)), gap(2),
        col(60, gap(11, True), key('volup', 60, True), gap(29, True)), gap(14)),
]
MATCH = 'android:layout_width="match_parent" android:layout_height="match_parent"'
write('layout/widget.xml', f'''<FrameLayout {NS} android:id="@+id/root" {MATCH}>
  <ImageView android:id="@+id/art" {MATCH} android:scaleType="fitXY" android:importantForAccessibility="no" />
  <LinearLayout {MATCH} android:orientation="vertical">
    ''' + '\n    '.join(rows) + f'''
  </LinearLayout>
  <LinearLayout {MATCH} android:orientation="vertical">
    {gap(454, True)}
    ''' + row(20, gap(48), f'<TextView android:id="@+id/note" {size(False, 116)} android:background="@drawable/note" android:gravity="center" android:maxLines="1" android:paddingLeft="6dp" android:paddingRight="6dp" android:textColor="#fff" android:autoSizeTextType="uniform" android:autoSizeMinTextSize="7sp" android:autoSizeMaxTextSize="12sp" android:visibility="invisible" />', gap(48)) + f'''
    {gap(4, True)}
  </LinearLayout>
</FrameLayout>
''')
write('drawable/note.xml', f'<shape {NS}><solid android:color="#b3202a" /><corners android:radius="20dp" /></shape>\n')
write('drawable/press.xml', f'''<ripple {NS} android:color="#55ffffff">
  <item android:id="@android:id/mask"><shape android:shape="oval"><solid android:color="#fff" /></shape></item>
</ripple>
''')
write('xml/widget_info.xml', f'''<appwidget-provider {NS}
    android:minWidth="180dp" android:minHeight="400dp" android:minResizeWidth="110dp" android:minResizeHeight="250dp"
    android:targetCellWidth="3" android:targetCellHeight="5" android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen" android:updatePeriodMillis="0"
    android:initialLayout="@layout/widget" android:previewImage="@drawable/icon" />
''')
write('drawable/icon.xml', f'''<adaptive-icon {NS}>
  <background android:drawable="@drawable/icon_back" />
  <foreground android:drawable="@drawable/icon_front" />
</adaptive-icon>
''')
write('drawable/icon_back.xml', f'<shape {NS}><gradient android:startColor="#151517" android:endColor="#2a2a2e" android:angle="90" /></shape>\n')
write('drawable/icon_front.xml', f'''<vector {NS} android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
  <path android:fillColor="#0c0c0e" android:strokeColor="#4a4a52" android:strokeWidth="1.5" android:pathData="M54,26a28,28 0,1 0,0.01 0z" />
  <path android:fillColor="#c4202b" android:pathData="M54,42a12,12 0,1 0,0.01 0z" />
  <path android:strokeColor="#f0f0f0" android:strokeWidth="2.5" android:strokeLineCap="round" android:strokeLineJoin="round"
      android:pathData="M50,36l4,-4l4,4M50,72l4,4l4,-4M36,50l-4,4l4,4M72,50l4,4l-4,4" />
</vector>
''')
print('resources written')
