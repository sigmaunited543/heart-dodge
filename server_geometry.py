import math
from config import DATA
WIDTH, HEIGHT, STRIDE, RADIUS = (DATA[k] for k in ("MAIN_W", "ZH", "STRIDE", "COAST_R"))
DOCKS, ISLANDS, ZONES, SPAWN, BOUNDS = (DATA[k] for k in ("DOCKS", "ISLANDS", "ZONES", "SPAWN", "WORLD_BOUNDS"))
def clamp(n, low, high):
    return min(high, max(low, n))


def number(value, default=0.0):
    return float(value) if type(value) in (float, int) and math.isfinite(value) else default


def integer(value, low, high, default=0):
    return int(clamp(number(value, default), low, high))


def distance(a, b):
    return math.hypot(a["x"] - b["x"], a["y"] - b["y"])


def angle_to(a, b):
    return math.atan2(b["y"] - a["y"], b["x"] - a["x"])


def angle_diff(a, b):
    return math.atan2(math.sin(a - b), math.cos(a - b))


def mainland(x, y):
    if not (0 <= x <= WIDTH and 0 <= y <= HEIGHT):
        return False
    return math.hypot(x-clamp(x, RADIUS, WIDTH-RADIUS), y-clamp(y, RADIUS, HEIGHT-RADIUS)) <= RADIUS


def island_at(x, y):
    return next((i for i in ISLANDS if ((x-i["x"])/i["rx"])**2+((y-i["y"])/i["ry"])**2 <= 1), None)


def surface(x, y):
    if mainland(x, y):
        return "mainland"
    island = island_at(x, y)
    return island["id"] if island else "sea"


def zone_at(x, y):
    if mainland(x, y):
        return int(clamp(x//STRIDE, 0, 3))
    island = island_at(x, y)
    return island["zone"] if island else -1


def land(x, y):
    return surface(x, y) != "sea"


def safe(x, y):
    z = zone_at(x, y)
    return mainland(x, y) and (math.hypot(x-(z*STRIDE+400), y-600)<280 or any(math.hypot(x-d["x"], y-d["y"])<155 for d in DOCKS))


def walkable(x, y, sailing=False):
    if sailing:
        return BOUNDS["left"]+30 < x < BOUNDS["right"]-30 and BOUNDS["top"]+30 < y < BOUNDS["bottom"]-30 and all(not land(a,b) for a,b in ((x-18,y),(x+18,y),(x,y-18),(x,y+18)))
    if not all(land(a,b) for a,b in ((x-12,y),(x+12,y),(x,y-12),(x,y+12))):
        return False
    return not any(z*STRIDE+288 < x < z*STRIDE+512 and 343 < y < 512 for z in range(4))


def move(e, angle, speed, dt):
    dx,dy=math.cos(angle)*speed*dt,math.sin(angle)*speed*dt
    if walkable(e["x"]+dx,e["y"]): e["x"]+=dx
    if walkable(e["x"],e["y"]+dy): e["y"]+=dy


def segment_hit(x,y,nx,ny,e,radius):
    dx,dy=nx-x,ny-y
    den=dx*dx+dy*dy
    t=clamp(((e["x"]-x)*dx+(e["y"]-y)*dy)/den,0,1) if den else 0
    return t if math.hypot(x+dx*t-e["x"],y+dy*t-e["y"]) <= radius else None


