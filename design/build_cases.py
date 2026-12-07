"""Author the Showcase case family in Blender. Run with --background --python."""
from pathlib import Path
from math import cos, sin, tau
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "public" / "cases"
WEB.mkdir(parents=True, exist_ok=True)
DIMENSIONS = {
    'square': (1.75, 1.65, 1.55),
    'tall': (1.36, 2.26, 1.34),
    'wide': (2.35, 1.32, 1.48),
    'round': (1.69, 1.75, 1.69),
}
DECK = .94
SEGMENTS = 72


def material(name, color, roughness, metal=0, transmission=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1-transmission*.75)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metal
    (shader.inputs.get('Transmission Weight') or shader.inputs['Transmission']).default_value = transmission
    shader.inputs['IOR'].default_value = 1.46
    return mat


def finish(obj, name, parent, surface, radius):
    obj.name = name
    obj.parent = parent
    obj.data.materials.append(surface)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if radius:
        if hasattr(obj.data, 'use_auto_smooth'):
            obj.data.use_auto_smooth = True
        bevel = obj.modifiers.new('Machined bevel', 'BEVEL')
        bevel.width = radius
        bevel.segments = 2
        bevel.limit_method = 'ANGLE'
        bevel.harden_normals = True
        normal = obj.modifiers.new('Weighted corner normals', 'WEIGHTED_NORMAL')
        normal.keep_sharp = True
    return obj


def cuboid(name, size, at, parent, surface, radius=.009):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    obj = bpy.context.object
    obj.dimensions = size
    finish(obj, name, parent, surface, radius)
    uv = obj.data.uv_layers.active.data
    for polygon in obj.data.polygons:
        normal = polygon.normal
        for index in polygon.loop_indices:
            x, y, z = obj.data.vertices[obj.data.loops[index].vertex_index].co
            if abs(normal.z) > .5:
                uv[index].uv = (x/size[0]+.5, -y/size[1]+.5)
            elif abs(normal.x) > .5:
                uv[index].uv = (y/size[1]+.5, z/size[2]+.5)
            else:
                uv[index].uv = (x/size[0]+.5, z/size[2]+.5)
    return obj


def cylinder(name, diameter, height, z, parent, surface, radius=.006):
    bpy.ops.mesh.primitive_cylinder_add(vertices=SEGMENTS, radius=diameter/2, depth=height,
                                       location=(0, 0, z))
    obj = bpy.context.object
    for polygon in obj.data.polygons:
        polygon.use_smooth = abs(polygon.normal.z) < .5
    return finish(obj, name, parent, surface, radius)


def ring(name, outer, inner, height, z, parent, surface, bevel=.0015):
    verts = [(radius*cos(tau*i/SEGMENTS), radius*sin(tau*i/SEGMENTS), level)
             for radius, level in [(outer, -height/2), (outer, height/2),
                                   (inner, height/2), (inner, -height/2)]
             for i in range(SEGMENTS)]
    faces = []
    for row in range(4):
        for i in range(SEGMENTS):
            j = (i+1) % SEGMENTS
            first, second = row*SEGMENTS, ((row+1)%4)*SEGMENTS
            faces.append((first+i, first+j, second+j, second+i))
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    obj.location.z = z
    for poly in data.polygons:
        poly.use_smooth = abs(poly.normal.z) < .5
    return finish(obj, name, parent, surface, bevel)


def empty(name, parent=None, at=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = at
    obj.empty_display_size = .11
    return obj


def build(shape, w, h, d):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    case = empty('Showcase')
    case['width'], case['height'], case['depth'] = w, h, d
    case['deckHeight'], case['pedestalHeight'] = DECK, .88
    case['interiorWidth'], case['interiorDepth'] = w-.032, d-.032
    case['interiorHeight'] = h-.023
    case['shape'] = shape
    empty('DeckAnchor', case, (0, 0, DECK))
    empty('ArtworkAnchor', case, (0, 0, DECK+.005))
    empty('InteriorCeiling', case, (0, 0, DECK+h-.023))

    lacquer = material('Matte lacquer', (.68,.65,.59), .73)
    lining = material('Deck lining', (.43,.40,.34), .84)
    aluminum = material('Brushed champagne anodized aluminum', (.24,.19,.13), .36, .73)
    gasket = material('Charcoal glazing seal', (.045,.042,.038), .85)
    glass = material('Low iron safety glass', (.85,.98,.94), .11, transmission=.96)
    edge = material('Polished low iron edges', (.27,.48,.41), .24, .18)
    riser_material = material('Riser stone finish', (.47,.42,.35), .76)

    def slab(name, width, depth, thickness, z, mat, radius=.009):
        if shape == 'round':
            return cylinder(name, width, thickness, z, case, mat, radius)
        return cuboid(name, (width, depth, thickness), (0,0,z), case, mat, radius)

    slab('Metal_ShadowPlinth', w-.115, d-.115, .065, .0325, gasket, .009)
    slab('PedestalBody', w, d, .819, .4715, lacquer, .016)
    slab('Metal_Reveal', w+.005, d+.005, .014, .887, aluminum, .003)
    slab('DeckTop', w+.012, d+.012, .046, DECK-.023, lining)
    cap_bottom = DECK+h-.022
    if shape == 'round':
        ring('Frame_LowerSeat', w/2+.003, w/2-.021, .018, DECK+.008, case, aluminum)
        ring('Glass_CurvedWall', w/2-.003, w/2-.015, h-.033,
             DECK+.012+(h-.033)/2, case, glass)
        ring('Edge_TopRing', w/2-.001, w/2-.016, .009, cap_bottom+.001, case, edge)
        cylinder('Glass_Top', w-.006, .014, cap_bottom+.012, case, glass, .0025)
        ring('Join_SiliconeSeam', w/2, w/2-.018, .005, DECK+.019, case, gasket, .0007)
    else:
        for sign, name in [(-1,'Back'),(1,'Front')]:
            cuboid('Frame_Seat'+name, (w,.019,.015), (0,sign*(d/2-.008),DECK+.004), case, aluminum,.002)
            cuboid('Glass_'+name, (w-.014,.012,h-.025),
                   (0,sign*(d/2-.008),DECK+.005+(h-.025)/2), case, glass,.002)
            cuboid('Edge_Top'+name, (w-.02,.006,.006),
                   (0,sign*(d/2-.005),cap_bottom+.007), case, edge,.001)
        for sign, name in [(-1,'Left'),(1,'Right')]:
            cuboid('Frame_Seat'+name, (.019,d-.033,.015), (sign*(w/2-.008),0,DECK+.004), case, aluminum,.002)
            cuboid('Glass_'+name, (.012,d-.03,h-.025),
                   (sign*(w/2-.008),0,DECK+.005+(h-.025)/2), case, glass,.002)
            cuboid('Edge_Top'+name, (.006,d-.016,.006),
                   (sign*(w/2-.005),0,cap_bottom+.007), case, edge,.001)
            for back, suffix in [(-1,'Back'),(1,'Front')]:
                x, y = sign*(w/2-.007), back*(d/2-.007)
                cuboid('Join_'+name+suffix, (.006,.006,h-.028),
                       (x,y,DECK+(h-.028)/2), case, edge,.001)
                cuboid('Metal_Clip'+name+suffix, (.031,.031,.035),
                       (x,y,DECK+.013), case, aluminum,.004)
        cuboid('Glass_Top', (w-.01,d-.01,.016), (0,0,cap_bottom+.014), case, glass,.002)
    riser = empty('OptionalRiser', case, (0,0,DECK))
    cuboid('Riser_Base', (.89,.87,.10), (0,0,.05), riser, gasket,.009)
    cuboid('Riser_Body', (1,1,.90), (0,0,.55), riser, riser_material,.026)

    bpy.context.scene.unit_settings.system = 'METRIC'
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [case,*case.children_recursive]:
        if obj not in [riser,*riser.children_recursive]:
            obj.select_set(True)
    bpy.context.view_layer.objects.active = case
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                view = area.spaces.active.region_3d
                view.view_distance = 5.6
                view.view_location = (0,0,(DECK+h)/2)
                view.view_rotation = Vector((5,-8,4)).to_track_quat('Z','Y')

    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'design'/f'{shape}.blend'), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(WEB/f'{shape}.glb'), export_format='GLB',
                              export_extras=True, export_apply=True, export_cameras=False,
                              export_lights=False, export_yup=True)


for key, dimensions in DIMENSIONS.items():
    build(key, *dimensions)
