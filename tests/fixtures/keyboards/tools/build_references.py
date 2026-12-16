#!/usr/bin/env python3
"""Regenerate independent fixture and reference diagrams, not Keyviz renderers.

Inputs are pinned upstream files. Derived data in this fixture directory retains
the applicable upstream fixture license (see README and sources.json).
No downloads, no execution of TS, no third-party packages.
"""
from pathlib import Path
import json, re, math, html

ROOT = Path(__file__).resolve().parent.parent

def read(folder, name):
    return json.loads((ROOT / folder / name).read_text())

def write(folder, name, data):
    (ROOT / folder / name).write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")

def rect_el(i, x, y, w=1, h=1, label=None, address=None, **extra):
    k = {"id": str(i), "kind": "key", "pose": {"x": x, "y": y},
         "shape": {"type": "rect", "w": w, "h": h}}
    if label: k["legends"] = [{"text": label, "anchor": "center"}]
    if address is not None: k["address"] = address if isinstance(address,dict) else {"kind": "matrix", "row": address[0], "col": address[1]}
    k.update(extra)
    return k

def native(id, title, elements, meta, layout="default"):
    return {"schemaVersion":1,"id":id,"name":title,"units":"u","defaultLayout":layout,
            "layouts":[{"id":layout,"elements":elements}],"meta":{"notes":meta}}

def qmk(folder, layout):
    return [rect_el("k"+str(i), k["x"], k["y"], k.get("w",1), k.get("h",1), k.get("label"), k.get("matrix"), source={"index":i})
            for i,k in enumerate(read(folder,"qmk-keyboard.json")["layouts"][layout]["layout"])]

def encoder(elements, matrix):
    k = next(k for k in elements if k.get("address",{}).get("row")==matrix[0] and k.get("address",{}).get("col")==matrix[1])
    k["kind"]="encoder"
    k["shape"]={"type":"circle","radius":0.5,"center":{"x":0.5,"y":0.5}}
    k["encoder"]={"kind":"encoder","index":0}
    k["legends"]=[{"text":"Vol","anchor":"center"}]

ansi=qmk("wt60-d","LAYOUT_60_ansi")
iso=qmk("wt60-d","LAYOUT_60_iso")
# QMK models ISO Enter as a tall rectangle. VIA WT60-D explicitly supplies
# the additional 1.5u upper rectangle (x2=-0.25u).
enter=next(k for k in iso if k.get("address")=={"kind":"matrix","row":1,"col":13})
enter["shape"]={"type":"rect-union","rects":[{"x":0,"y":0,"w":1.25,"h":2},{"x":-0.25,"y":0,"w":1.5,"h":1}]}

# KLE fixtures independently formatted from the QMK row positions and VIA
# ISO Enter footprint. These are derived exchange fixtures, not vendor exports.
def kle_from_rows(elements):
    rows=[]
    for y in range(5):
        row=[]; x=0
        for k in sorted((k for k in elements if k["pose"]["y"]==y),key=lambda k:k["pose"]["x"]):
            sx=k["pose"]["x"]; s=k["shape"]
            if s["type"]=="rect":
                w,h=s["w"],s["h"]; props={}
            else:
                a,b=s["rects"];w,h=a["w"],a["h"];props={"x2":b["x"],"y2":b["y"],"w2":b["w"],"h2":b["h"]}
            if sx!=x: props["x"]=sx-x
            if w!=1: props["w"]=w
            if h!=1: props["h"]=h
            if props: row.append(props)
            row.append(k.get("legends",[{"text":""}])[0]["text"])
            x=sx+w
        rows.append(row)
    return rows
write("wt60-d","ansi-derived.kle.json",kle_from_rows(ansi))
write("wt60-d","iso-derived.kle.json",kle_from_rows(iso))

# A fixture-specific, axis-aligned Prophet reference reconstruction. This
# data is not a production VIA parser: it only handles the pinned rows and
# translations for one explicit choice combination. Retain raw input separately.
def prophet_wkl():
    packed=[];y=0
    for row in read("prophet","via-v3.json")["layouts"]["keymap"]:
        if not isinstance(row,list): continue
        x=0;prop={}
        for item in row:
            if isinstance(item,dict):
                assert not any(k in item for k in ("r","rx","ry"))
                x+=item.get("x",0);y+=item.get("y",0);prop.update(item);continue
            w,h=prop.get("w",1),prop.get("h",1)
            fields=item.split("\n"); matrix=fields[0]
            opt=tuple(map(int,fields[3].split(","))) if len(fields)>3 and fields[3] else None
            el=rect_el("p"+str(len(packed)),x,y,w,h,address=list(map(int,matrix.split(","))) if matrix else None)
            if prop.get("d"): el["kind"]="blocker"
            if "w2" in prop or "h2" in prop:
                el["shape"]={"type":"rect-union","rects":[{"x":0,"y":0,"w":w,"h":h},{"x":prop.get("x2",0),"y":prop.get("y2",0),"w":prop.get("w2",w),"h":prop.get("h2",h)}]}
            packed.append((opt,el));x+=w;prop={}
        y+=1
    def extent(items):
        return (min(k["pose"]["x"]+r.get("x",0) for k in items for r in k["shape"].get("rects",[k["shape"]])),
                min(k["pose"]["y"]+r.get("y",0) for k in items for r in k["shape"].get("rects",[k["shape"]])))
    choices={0:1,1:1,2:2,3:0,4:1}
    active=[k for opt,k in packed if opt is None]
    for group,choice in choices.items():
        default=[k for opt,k in packed if opt==(group,0)]
        selected=[k for opt,k in packed if opt==(group,choice)]
        x0,y0=extent(default);x1,y1=extent(selected)
        for k in selected: k["pose"]["x"]+=x0-x1;k["pose"]["y"]+=y0-y1
        active+=selected
    assert len(active)==60 and sum(k["kind"]=="blocker" for k in active)==2
    return active
prophet=prophet_wkl()
write("prophet","native-wkl-reference.json",native("prophet-wkl","Prophet WKL reference",prophet,
      "Derived from pinned VIA option choices 0:1, 1:1, 2:2, 3:0, 4:1 by axis-aligned group translation. 58 active matrix keys and two blockers. Validate against VIA before using as a golden; raw VIA JSON is authoritative."))
planck=qmk("planck-rev6","LAYOUT_planck_1x2uC")
lily=qmk("lily58","LAYOUT")
# Display decorations are intentionally approximate, not present in QMK.
for i,x in enumerate((6.3,9.2)):
    lily.append(rect_el("oled"+str(i),x,0.5,1,2,"OLED",kind="decal"))
write("lily58","native-display-overlay.json",native("lily58-overlay","Lily58 with illustrative OLED overlays",lily,"Derived from pinned QMK LAYOUT. Two illustrative display rectangles; not mechanical measurements or official metadata."))

# Bazecor Lens published coordinates are pre-transform and approximate rectangles.
# Parse literal coordinate arrays from the pinned text without executing it.
son=(ROOT/"sonsei/source-geometry.ts").read_text()
def ints(name):
    # Match simple const definitions (including optional TS type annotation).
    m=re.search(r"const "+name+r"[^=]*=\s*(\[.*?\])\s*(?:as const)?;",son,re.S)
    if not m: raise ValueError(name)
    value=re.sub(r"//[^\n]*","",m.group(1))
    return json.loads(re.sub(r",\s*\]","]",value))
xs=ints("X"); ys=ints("ROW_Y"); left=ints("LEFT_STAGGER"); right=ints("RIGHT_STAGGER")
scale=65 # nominal pitch inferred from Lens column/row spacing, not mm calibration
skeys=[]
def sonkey(index,led,x,y,side):
    # Keymap.jsx's two SVG group transformations; no per-thumb outlines
    # are specified in Lens. Keep actual key/LED identity independent.
    angle,pivot=(10,320) if side=="left" else (-10,960)
    k=rect_el("k"+str(index),x/scale,y/scale,57/scale,57/scale,str(index),group=side,
              address={"kind":"position","index":index,"layout":"sonsei"},
              source={"index":index,"rawId":"LED "+str(led)})
    k["pose"].update(angle=angle,pivot={"x":pivot/scale,"y":680/scale})
    skeys.append(k)
for row in range(4):
    for col in range(12):
        side="left" if col<6 else "right"; stagger=left[col] if col<6 else right[col-6]
        index=row*12+col
        sonkey(index,index,xs[col],ys[row][stagger],side)
for i,(x,y) in enumerate(ints("LEFT_THUMBS")): sonkey(48+i,48+i,x,y,"left")
for i,(x,y) in enumerate(ints("RIGHT_THUMBS")): sonkey(56+i,52+i,x,y,"right")
skeys.sort(key=lambda k:k["source"]["index"])
write("sonsei","native-approximate.json",native("dygma-sonsei","Dygma Sonsei – Bazecor diagram geometry",skeys,
      "Derived from Bazecor Lens geometry-sonsei.ts and Keymap.jsx group rotations. 65 pixels/u inferred pitch; 57px rectangular caps approximate special thumb profiles. Source indices 52–55 are empty, right thumbs 56–59. Not calibrated CAD geometry.",layout="sonsei"))

# Synthetic data tests the public factory backup's documented 10×60 shape
# without redistributing device ID, firmware configuration, keymaps or macros.
# All numeric values are generated test tokens, not real firmware keycodes.
raw=[str(1000+layer*60+slot) if slot not in range(52,56) else "0"
     for layer in range(10) for slot in range(60)]
names=[{"id":i,"name":f"Synthetic layer {i}"} for i in range(10)]
write("sonsei","backup-shape-synthetic.json",{"neuron":{"layers":names},
      "backup":[{"command":"keymap.custom","data":" ".join(raw)}]})
layers=[]
for i,layer in enumerate(names):
    bindings=[{"target":{"kind":"position","index":k["source"]["index"],"layout":"sonsei"},
               "raw":raw[i*60+k["source"]["index"]]} for k in skeys]
    layers.append({"id":str(layer["id"]),"name":layer["name"],"bindings":bindings})
write("sonsei","native-keymap-synthetic.json",{"schemaVersion":1,"layoutId":"dygma-sonsei","layers":layers})

zoom=qmk("zoom65","LAYOUT_65_ansi_blocker")
# QMK default LAYOUT_all's final top-row position is KC_MUTE and [0,14].
# QMK encodes the rotary module separately, not a circle in physical JSON.
encoder(zoom,(0,14))
write("zoom65","native-knob.json",native("zoom65-standard-knob","Zoom65 Standard – ANSI blocker with knob",zoom,
      "Derived from pinned QMK named layout. Circle and encoder index 0 added at top-right matrix [0,14], corroborated by default keymap's KC_MUTE and rotary metadata; knob diameter symbolic, not measured. Not equivalent to the older VIA matrix."))

macro=qmk("adafruit-macropad","LAYOUT")
encoder(macro,(0,2))
macro.append(rect_el("oled",0,0.2,1.8,0.6,"OLED",kind="decal"))
write("adafruit-macropad","native-knob-display.json",native("adafruit-macropad","Adafruit MacroPad RP2040 – encoder and OLED",macro,
      "Derived from QMK and VIA [0,2] explicit e0 push switch; OLED rectangle/knob diameter are illustrative."))

def outlines(k):
    s=k["shape"]
    if s["type"]=="rect": return [(0,0,s["w"],s["h"])]
    if s["type"]=="rect-union": return [(r["x"],r["y"],r["w"],r["h"]) for r in s["rects"]]
    if s["type"]=="circle":
        c=s["center"];r=s["radius"];return [(c["x"]-r,c["y"]-r,2*r,2*r)]
    raise ValueError(s)

def world(k,x,y):
    p=k["pose"];x+=p["x"];y+=p["y"];o=p.get("pivot",p)
    a=math.radians(p.get("angle",0));dx=x-o["x"];dy=y-o["y"]
    return (o["x"]+dx*math.cos(a)-dy*math.sin(a),o["y"]+dx*math.sin(a)+dy*math.cos(a))
def bounds(keys):
    points=[world(k,x+dx,y+dy) for k in keys for x,y,w,h in outlines(k) for dx,dy in [(0,0),(w,0),(0,h),(w,h)]]
    return min(x for x,y in points),min(y for x,y in points),max(x for x,y in points),max(y for x,y in points)

def draw(keys):
    result=[]
    for k in keys:
        p=k["pose"]; o=p.get("pivot",p); a=p.get("angle",0)
        t=f'rotate({a} {o["x"]} {o["y"]}) translate({p["x"]} {p["y"]})'
        kind=k["kind"];s=k["shape"];fill={"key":"#dfe7ef","encoder":"#abc7df","decal":"#c7d2df","blocker":"#53647a"}[kind]
        rects=outlines(k)
        result.append(f'<g transform="{t}">')
        if kind=="encoder":
            result.append(f'<circle cx="{s["center"]["x"]}" cy="{s["center"]["y"]}" r="{s["radius"]-0.035}" fill="{fill}" stroke="#63778d" stroke-width=".025"/>')
        elif s["type"]=="rect-union":
            # Only the ISO fixture is rendered here: merged L polygon, no seam.
            result.append('<path d="M-.25 0 H1.25 V2 H0 V1 H-.25 Z" fill="#dfe7ef" stroke="#63778d" stroke-width=".025" stroke-linejoin="round"/>')
        else:
            for x,y,w,h in rects:
                gap=0.035 if kind=="key" else 0
                result.append(f'<rect x="{x+gap}" y="{y+gap}" width="{w-2*gap}" height="{h-2*gap}" rx=".08" fill="{fill}" stroke="#63778d" stroke-width=".025"/>')
        label=k.get("legends",[{}])[0].get("text")
        if not label and kind=="key" and k.get("address",{}).get("kind")=="matrix":
            addr=k["address"];label=f'{addr["row"]},{addr["col"]}'
        if label:
            x,y,w,h=rects[0]
            fs=min(.20, .75*w/max(1,len(label))+.02)
            result.append(f'<text x="{x+w/2}" y="{y+h/2}" font-size="{fs}" text-anchor="middle" dominant-baseline="central" fill="#21354a">{html.escape(label)}</text>')
        result.append('</g>')
    return "".join(result)

cases=[
 ("wt60-d","ansi-reference.svg","WT60-D · ANSI","QMK layout, 61 switches",ansi),
 ("wt60-d","iso-reference.svg","WT60-D · ISO","QMK + explicit VIA Enter outline, 62 switches",iso),
 ("prophet","reference.svg","Prophet · WKL","VIA choice reconstruction: 58 switches + 2 blockers",prophet),
 ("planck-rev6","reference.svg","Planck rev6 · MIT","QMK center 2u spacebar, 47 switches",planck),
 ("lily58","reference.svg","Lily58 rev1","QMK, 58 switches; OLED positions illustrative",lily),
 ("sonsei","reference.svg","Dygma Sonsei","Bazecor diagram, 56 rectangular caps; thumb contours approximate",skeys),
 ("zoom65","reference.svg","Zoom65 Standard · rotary","QMK ANSI blocker, 66 keys + 1 encoder with push",zoom),
 ("adafruit-macropad","reference.svg","Adafruit MacroPad RP2040","12 switches + 1 encoder; OLED placement illustrative",macro)]
def svg_doc(body,w,h):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" font-family="system-ui, sans-serif">{body}</svg>\n'
# White background for reliable previews in GitHub and converts.
def tile(title,note,keys,w,h):
    x0,y0,x1,y1=bounds(keys); scale=min((w-44)/(x1-x0),(h-95)/(y1-y0))
    tx=w/2-(x1+x0)*scale/2; ty=65+(h-88)/2-(y1+y0)*scale/2
    return (f'<rect width="{w}" height="{h}" rx="12" fill="#f6f8fb" stroke="#d2dce6"/>'
            f'<text x="20" y="30" font-size="18" font-weight="bold" fill="#132939">{html.escape(title)}</text>'
            f'<text x="20" y="51" font-size="11" fill="#43576a">{html.escape(note)}</text>'
            f'<g transform="translate({tx} {ty}) scale({scale})">{draw(keys)}</g>')
for folder,name,title,note,keys in cases: (ROOT/folder/name).write_text(svg_doc(tile(title,note,keys,720,290),720,290))
w,h=1448,4*298+48
body='<rect width="100%" height="100%" fill="#ffffff"/><text x="12" y="30" font-size="24" font-weight="bold" fill="#132939">Keyviz real-keyboard reference set</text>'
for i,(_,_,title,note,keys) in enumerate(cases):
    body+=f'<g transform="translate({(i%2)*724} {44+(i//2)*298})">'+tile(title,note,keys,720,290)+'</g>'
(ROOT/"reference-sheet.svg").write_text(svg_doc(body,w,h))
assert len(skeys)==56 and set(k["source"]["index"] for k in skeys)==set(range(60))-set(range(52,56))
assert len(ansi)==61 and len(iso)==62 and len(planck)==47 and len(lily)==60 and len(zoom)==67 and len(macro)==14
print("Generated 5 native geometry fixtures, one synthetic native keymap and backup-shaped fixture, two KLE fixtures, eight SVG diagrams and contact sheet.")
